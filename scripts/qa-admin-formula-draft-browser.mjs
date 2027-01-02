import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,existsSync,statSync,mkdirSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
import {nativeMarketFixture} from '../tests/fixtures/market-terminal-synthetic-v1.mjs';
const root=resolve(process.env.QA_ASSET_ROOT||'dist/assets/portal-ecosystem-v2'),prefix='/assets/portal-ecosystem-v2/';
const html=readFileSync(process.env.QA_ADMIN_HTML||'dist/portal/admin.html','utf8');
const csp=readFileSync(process.env.QA_ADMIN_ROUTER||'functions/portal/admin.js','utf8').match(/const ADMIN_CSP="([^"]+)"/)?.[1];assert.ok(csp);
const override=process.env.QA_ASSET_OVERRIDE?resolve(process.env.QA_ASSET_OVERRIDE):null;
const mime={'.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.woff':'font/woff','.woff2':'font/woff2','.json':'application/json','.wasm':'application/wasm'};
const draft={id:'11111111-1111-4111-8111-111111111111',revision:1,status:'DRAFT',createdAt:'2030-01-01T00:00:00Z',product:'QA PRODUCT',producer:'QA PRODUCER',supplier:'QA INTERNAL <script>NOT HTML</script>',currency:'USD',unit:'TONNE',transport:'RAIL',minimumWagons:1,originCountryCode:'US',destinationCountryCode:'CA',destination:'QA DESTINATION',border:'QA BORDER',basis:'DAP',formula:{indexCode:'QA_INDEX1',purchasePremium:'12.345678',salePremium:'23.456789',pricingDateBasis:'SHIPMENT_DATE'},fixedPrice:null,paymentDeadlineBankingDays:null,validFrom:'2030-01-01',validTo:'2030-01-31',buyerPayments:[{advancePercent:20,balancePercent:80,balanceTrigger:'DAP_DELIVERY'},{advancePercent:0,balancePercent:100,balanceTrigger:'DAP_DELIVERY'}],supplierPayment:{advancePercent:20,balancePercent:80,balanceTrigger:null},qualityPassportRegistryId:null,sourceReference:null,sourceDate:null};
const road={...draft,id:'22222222-2222-4222-8222-222222222222',transport:'ROAD',minimumWagons:null,product:'QA ROAD',formula:{...draft.formula,salePremium:'-1.000000'}};
const fixed={...draft,id:'33333333-3333-4333-8333-333333333333',product:'QA FIXED',formula:null,fixedPrice:'555.25',supplier:null,border:null,supplierPayment:null,paymentDeadlineBankingDays:3,procurement:{supplier:'QA PRIVATE FIXED SUPPLIER',basis:'FCA',destination:'QA ORIGIN',priceUsd:'125.50',settledPriceRub:'9876.54',settlementDate:'2030-01-01',payment:{advancePercent:100,balancePercent:0,balanceTrigger:'PREPAYMENT'},deadlineBankingDays:4,sourceReference:'QA SOURCE'},buyerPayments:[{advancePercent:100,balancePercent:0,balanceTrigger:'PREPAYMENT'}]};
let responseMode='ok',calls=[];
let qaVersion=1,qaPubVersion=1;
const server=createServer((req,res)=>{const u=new URL(req.url,'http://127.0.0.1');
 if(u.pathname==='/portal/admin'){res.writeHead(200,{'Content-Type':'text/html','Content-Security-Policy':csp});return res.end(html);}
 if(u.pathname===prefix+'ecosystem-stage.js'&&process.env.QA_STAGE_OVERRIDE){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end(readFileSync(process.env.QA_STAGE_OVERRIDE));}
 if(u.pathname.startsWith(prefix)){const rel=u.pathname.slice(prefix.length),p0=override?resolve(override,rel):null,p=p0&&p0.startsWith(override+sep)&&existsSync(p0)&&statSync(p0).isFile()?p0:resolve(root,rel);if((p.startsWith(root+sep)||(override&&p.startsWith(override+sep)))&&existsSync(p)&&statSync(p).isFile()){res.writeHead(200,{'Content-Type':mime[extname(p)]||'application/octet-stream'});return res.end(readFileSync(p));}}
 if(u.pathname.startsWith('/portal/'))calls.push({path:u.pathname,method:req.method});
 if(u.pathname==='/portal/api/v1/admin/bootstrap'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(JSON.stringify({ok:true,data:{application_business_contract:'RONA_APPLICATION_BUSINESS_V2',applications:[]}}));}
 // The already released market terminal is a read-only public reference source.
 if(u.pathname==='/portal/market-native-v1'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(JSON.stringify(nativeMarketFixture(new Date())));}
 if(u.pathname==='/portal/admin-authority/prices/versions'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(JSON.stringify({ok:true,data:{source:'FORMULA_PRICE_VERSIONS_V1',prices:{version:qaVersion,updatedAt:'2030-01-01T00:00:00Z'},publications:{version:qaPubVersion,updatedAt:'2030-01-01T00:00:00Z'}}}));}
 if(u.pathname==='/portal/admin-authority/prices/formula-monitor'){
  const mode=responseMode,send=()=>{res.writeHead(mode==='error'?503:200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(mode==='error'?{ok:false}:{ok:true,data:{source:'FORMULA_DRAFT_MONITOR_V1',asOf:'2030-07-01',items:mode==='empty'?[]:[draft,fixed,road],monitors:mode==='empty'?{}:{[draft.id]:{kind:'NO_INDEX',points:[]},[fixed.id]:{kind:'FIXED_LEVEL',currentValue:fixed.fixedPrice,points:[]},[road.id]:{kind:'NO_INDEX',points:[]}}}}));};
  if(mode==='delay')return setTimeout(send,300);return send();
 }
 res.writeHead(404);res.end();
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{}),headless:true,args:['--no-sandbox']});
try {
 for(const [width,height,lang] of [[1440,900,'ru'],[1024,768,'en'],[390,844,'zh']]){
  responseMode='ok';qaVersion=qaPubVersion=1;const before=calls.length,page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'}),errors=[];
  await page.addInitScript(()=>{class MockWebSocket{constructor(){this.readyState=1;setTimeout(()=>this.onopen?.(),0);}send(x){const m=JSON.parse(x);if(m.event==='phx_join')setTimeout(()=>this.onmessage?.({data:JSON.stringify({topic:m.topic,event:'phx_reply',ref:m.ref,payload:{status:'ok'}})}),0);}close(){this.readyState=3;}}window.WebSocket=MockWebSocket;});
  page.on('pageerror',e=>errors.push(String(e)));await page.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin===origin?r.continue():r.abort('blockedbyclient'));await page.routeWebSocket('**/*',ws=>ws.close());await page.goto(origin+'/portal/admin?page=prices&lang='+lang);
  await page.locator('.offers tbody button').waitFor();
  assert.equal(await page.locator('.offers tbody tr').count(),1);
  assert.match(await page.locator('.offers').innerText(),/QA_INDEX1 \+ 23\.456789/);
  assert.doesNotMatch(await page.locator('.terms').innerText(),/QA INTERNAL|12\.345678/);
  const procurement=page.locator('[data-price-internal]');
  assert.equal(await procurement.evaluate(el=>el.open),false);
  await procurement.locator('summary').click();
  assert.match(await procurement.innerText(),/QA INTERNAL <script>NOT HTML<\/script>/);
  assert.equal(await procurement.locator('script').count(),0);
  assert.match(await procurement.innerText(),/12\.345678/);
  await procurement.locator('summary').click();
  for(const key of ['period','publication'])assert.equal(await page.locator('.price-value-'+key).evaluate(el=>getComputedStyle(el).color),'rgb(237, 243, 251)');assert.equal(await page.locator('.price-value-publication').innerText(),({ru:'Нет',en:'No',zh:'否'})[lang]);assert.equal(await page.locator('.price-value-publication').evaluate(el=>el.previousElementSibling.textContent),({ru:'Опубликовано',en:'Published',zh:'已发布'})[lang]);
  assert.match(await page.locator('[data-price-passport]').evaluate(el=>getComputedStyle(el).backgroundImage),/linear-gradient/);
  assert.equal(await page.locator('.price-value-period').innerText(),({ru:'Январь 2030 г.',en:'January 2030',zh:'2030年1月'})[lang]);
  assert.equal(await page.locator('.price-value-payment').innerText(),({ru:'Опция',en:'Option',zh:'可选'})[lang]);assert.match(await page.locator('.price-value-payment').getAttribute('title'),/20\/80/);assert.equal(await page.locator('.terms dt').count(),3);
  assert.equal(await page.locator('[data-price-publish]').isDisabled(),true);
  assert.equal(await page.locator('.thead .last b').innerText(),'—');assert.match(await page.locator('.plot').getAttribute('aria-label'),/Нет подтверждённых|No confirmed|无已确认/);
  await page.locator('.goods button').filter({hasText:'QA FIXED'}).click();assert.match(await page.locator('.offers').innerText(),/555\.25/);assert.match(await page.locator('.terms').innerText(),/100% (предоплата|prepayment|预付款)/);assert.equal(await page.locator('.thead .last .prices-native-num').getAttribute('data-price-value'),'555.25');assert.equal(await procurement.evaluate(el=>el.open),false);await procurement.locator('summary').click();assert.match(await procurement.innerText(),/QA PRIVATE FIXED SUPPLIER/);assert.match(await procurement.innerText(),/125\.50 USD\/t/);assert.match(await procurement.innerText(),/9876\.54 RUB\/t/);assert.match(await procurement.innerText(),/FCA QA ORIGIN/);assert.match(await procurement.innerText(),/100% (предоплата|prepayment|预付款)/);assert.doesNotMatch(await procurement.locator('summary').innerText(),/только владельцу|owner only|仅所有者/);await procurement.locator('summary').click();
  await page.locator('#R .rona-native-monitor[data-status=ready]').waitFor();
  const metrics=await page.evaluate(()=>({classes:['.via','.goods','.lands','.offers','.facts.terms','.term','.thead','.cmp','.plot'].every(s=>document.querySelector(s)),overflow:document.documentElement.scrollWidth>innerWidth,right:document.querySelector('#R').childElementCount,monitor:document.querySelectorAll('#R .rona-native-monitor').length}));
  assert.deepEqual(metrics,{classes:true,overflow:false,right:1,monitor:1});
  assert.equal(await page.locator('.via button').count(),2);await page.locator('.via button').nth(1).click();
  assert.match(await page.locator('.offers').innerText(),/QA_INDEX1 − 1\.000000/);
  if(process.env.QA_SCREENSHOT_DIR){mkdirSync(process.env.QA_SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:resolve(process.env.QA_SCREENSHOT_DIR,'formula-draft-'+width+'.png')});}
  const expectApplications=async()=>{await page.locator('body[data-lens="apps"][data-admin-requests-native="true"][data-admin-requests-state="ready"]').waitFor();assert.equal(await page.locator('#S').count(),1);assert.equal(await page.locator('#L [data-i]').count(),0);assert.equal(await page.locator('#R').isVisible(),false);assert.equal(await page.locator('.hold,.offers').count(),0);};
  await page.locator('#N [data-go="apps"]').click();await expectApplications();
  responseMode='empty';qaVersion++;await page.evaluate(()=>window.dispatchEvent(new CustomEvent('rona:formula-price-changed')));await page.locator('#N [data-go="prices"]').click();await page.locator('.price-unbound').filter({hasText:/Черновиков пока нет|No drafts yet|暂无草稿/}).waitFor();assert.equal(await page.locator('[data-price-publish]').isDisabled(),true);
  await page.locator('#N [data-go="apps"]').click();responseMode='error';qaVersion++;await page.evaluate(()=>window.dispatchEvent(new CustomEvent('rona:formula-price-changed')));await page.locator('#N [data-go="prices"]').click();await page.locator('.price-unbound').filter({hasText:/Не удалось обновить|Unable to refresh|无法刷新/}).waitFor();
  await page.locator('#N [data-go="apps"]').click();responseMode='delay';qaVersion++;await page.evaluate(()=>window.dispatchEvent(new CustomEvent('rona:formula-price-changed')));const delayedRead=page.waitForRequest(r=>r.method()==='GET'&&new URL(r.url()).pathname==='/portal/admin-authority/prices/formula-monitor');await page.locator('#N [data-go="prices"]').click();await delayedRead;await page.locator('#N [data-go="apps"]').click();await page.waitForTimeout(420);await expectApplications();
  assert.ok(calls.slice(before).every(x=>['/portal/admin-authority/prices/formula-monitor','/portal/admin-authority/prices/publication-preview','/portal/admin-authority/prices/versions','/portal/market-native-v1','/portal/api/v1/admin/bootstrap'].includes(x.path)&&x.method==='GET'),JSON.stringify(calls.slice(before)));assert.ok(calls.slice(before).some(x=>x.path==='/portal/api/v1/admin/bootstrap'&&x.method==='GET'));assert.deepEqual(errors,[]);
  await page.close();console.log('ADMIN_PRIVATE_FORMULA_DRAFT_BROWSER_PASS',width,height,lang);
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
