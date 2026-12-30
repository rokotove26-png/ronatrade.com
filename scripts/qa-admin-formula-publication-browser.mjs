import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,existsSync,statSync,mkdirSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
const root=resolve(process.env.QA_ASSET_ROOT||'dist/assets/portal-ecosystem-v2'),prefix='/assets/portal-ecosystem-v2/';
const html=readFileSync(process.env.QA_ADMIN_HTML||'dist/portal/admin.html','utf8');
const csp=readFileSync(process.env.QA_ADMIN_ROUTER||'functions/portal/admin.js','utf8').match(/const ADMIN_CSP="([^"]+)"/)?.[1];assert.ok(csp);
const override=process.env.QA_ASSET_OVERRIDE?resolve(process.env.QA_ASSET_OVERRIDE):null;
const mime={'.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.woff':'font/woff','.woff2':'font/woff2','.json':'application/json','.wasm':'application/wasm'};
const draft={id:'11111111-1111-4111-8111-111111111111',revision:1,status:'DRAFT',createdAt:'2030-01-01T00:00:00Z',product:'QA PRODUCT',producer:'QA PRODUCER',supplier:'QA INTERNAL <script>NOT HTML</script>',currency:'USD',unit:'TONNE',transport:'RAIL',minimumWagons:1,originCountryCode:'US',destinationCountryCode:'CA',destination:'QA DESTINATION',border:'QA BORDER',basis:'DAP',formula:{indexCode:'QA_INDEX1',purchasePremium:'12.345678',salePremium:'23.456789',pricingDateBasis:'SHIPMENT_DATE'},fixedPrice:null,paymentDeadlineBankingDays:null,validFrom:'2030-01-01',validTo:'2030-01-31',buyerPayments:[{advancePercent:20,balancePercent:80,balanceTrigger:'DAP_DELIVERY'},{advancePercent:0,balancePercent:100,balanceTrigger:'DAP_DELIVERY'}],supplierPayment:{advancePercent:20,balancePercent:80,balanceTrigger:null},qualityPassportRegistryId:null,sourceReference:null,sourceDate:null};
const road={...draft,id:'22222222-2222-4222-8222-222222222222',transport:'ROAD',minimumWagons:null,product:'QA ROAD',formula:{...draft.formula,salePremium:'-1.000000'}};
const fixed={...draft,id:'33333333-3333-4333-8333-333333333333',product:'QA FIXED',formula:null,fixedPrice:'555.25',supplier:null,border:null,supplierPayment:null,paymentDeadlineBankingDays:3,buyerPayments:[{advancePercent:100,balancePercent:0,balanceTrigger:'PREPAYMENT'}]};
const fp='a'.repeat(64),fp2='b'.repeat(64),publishedAt='2030-01-02T03:04:05.123456+00:00';
const sale=row=>{const {id,revision,status,createdAt,supplier,supplierPayment,sourceDate,sourceReference,qualityPassportRegistryId,...fields}=row;return {...fields,formula:row.formula?{indexCode:row.formula.indexCode,salePremium:row.formula.salePremium,pricingDateBasis:row.formula.pricingDateBasis}:null};};
let mode='ready',currentFp=fp,committed=false,posts=[],gets=0;
const server=createServer((req,res)=>{const u=new URL(req.url,'http://127.0.0.1');
 if(u.pathname==='/portal/admin'){res.writeHead(200,{'Content-Type':'text/html','Content-Security-Policy':csp});return res.end(html);}
 if(u.pathname===prefix+'ecosystem-stage.js'&&process.env.QA_STAGE_OVERRIDE){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end(readFileSync(process.env.QA_STAGE_OVERRIDE));}
 if(u.pathname.startsWith(prefix)){const rel=u.pathname.slice(prefix.length),p0=override?resolve(override,rel):null,p=p0&&p0.startsWith(override+sep)&&existsSync(p0)&&statSync(p0).isFile()?p0:resolve(root,rel);if((p.startsWith(root+sep)||(override&&p.startsWith(override+sep)))&&existsSync(p)&&statSync(p).isFile()){res.writeHead(200,{'Content-Type':mime[extname(p)]||'application/octet-stream'});return res.end(readFileSync(p));}}
 const json=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
 if(u.pathname==='/portal/admin-authority/prices/formula-monitor')return json(200,{ok:true,data:{source:'FORMULA_DRAFT_MONITOR_V1',asOf:'2030-01-01',items:[draft,fixed],monitors:{[draft.id]:{kind:'NO_INDEX',points:[]},[fixed.id]:{kind:'FIXED_LEVEL',currentValue:fixed.fixedPrice,points:[]}}}});
 if(u.pathname==='/portal/admin-authority/prices/publication-preview'){gets++;if(mode==='denied')return json(403,{ok:false});const items=mode==='empty'?[]:[sale(draft),sale(fixed)];if(mode==='extra')items[0].supplier='FORBIDDEN';return json(200,{ok:true,data:{source:'FORMULA_PRICE_PUBLICATION_PREVIEW_V1',items,fingerprint:currentFp,audience:['CLIENT','AGENT'],publishedAt:committed?publishedAt:null,alreadyPublished:committed}});}
 if(u.pathname==='/portal/admin-authority/prices/publish'&&req.method==='POST'){let buf='';req.on('data',x=>buf+=x);req.on('end',()=>{posts.push(JSON.parse(buf));committed=true;setTimeout(()=>json(200,{ok:true,data:{source:'FORMULA_PRICE_PUBLICATION_V1',itemCount:2,publishedAt,alreadyPublished:false}}),80);});return;}
 res.writeHead(404);res.end();
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{}),headless:true,args:['--no-sandbox']});
try{for(const [width,height,lang] of [[1440,900,'ru'],[1024,768,'en'],[390,844,'zh']]){
  const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'}),errors=[];const before=posts.length;mode='ready';currentFp=fp;committed=false;
  await page.addInitScript(()=>{class MockWebSocket{constructor(){this.readyState=1;setTimeout(()=>this.onopen?.(),0);}send(x){const m=JSON.parse(x);if(m.event==='phx_join')setTimeout(()=>this.onmessage?.({data:JSON.stringify({topic:m.topic,event:'phx_reply',ref:m.ref,payload:{status:'ok'}})}),0);}close(){this.readyState=3;}}window.WebSocket=MockWebSocket;});
  page.on('pageerror',e=>errors.push(String(e)));await page.goto(origin+'/portal/admin?page=prices&lang='+lang);const publish=page.locator('[data-price-publish]'),modal=page.locator('#box.price-publication'),launch=()=>publish.click(),confirm=()=>modal.locator('button.key.r'),cancel=()=>modal.locator('button.key:not(.r)'),ready=()=>page.locator('[data-price-publish]:enabled').waitFor();await ready();
  const passport=page.locator('[data-price-passport]');assert.match(await publish.evaluate(el=>getComputedStyle(el).backgroundImage),/linear-gradient/);assert.notEqual(await publish.evaluate(el=>getComputedStyle(el).backgroundImage),await passport.evaluate(el=>getComputedStyle(el).backgroundImage));
  await publish.evaluate(el=>el.click());assert.equal(await modal.count(),0);await launch();assert.equal(await modal.isVisible(),true);assert.match(await modal.innerText(),/QA INDEX|QA_INDEX1/);assert.match(await modal.innerText(),/QA PRODUCT/);assert.match(await modal.innerText(),/QA FIXED/);assert.doesNotMatch(await modal.innerText(),/QA INTERNAL|12\.345678/);assert.equal(await modal.locator('select').count(),0);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  if(process.env.QA_SCREENSHOT_DIR){mkdirSync(process.env.QA_SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:resolve(process.env.QA_SCREENSHOT_DIR,'price-publication-'+width+'.png')});}
  await cancel().click();assert.equal(await modal.count(),0);await launch();await page.keyboard.press('Escape');assert.equal(await modal.count(),0);assert.equal(posts.length,before);
  await launch();currentFp=fp2;await confirm().click();await modal.locator('button.key.r:disabled').waitFor();await modal.locator('button.key:not(.r):enabled').waitFor();assert.equal(posts.length,before);await cancel().click();
  const signal=()=>page.evaluate(()=>window.dispatchEvent(new CustomEvent('rona:formula-price-changed')));
  mode='denied';await signal();await page.locator('[data-price-publication-status]').filter({hasText:/Не удалось|Unable|无法/}).waitFor();assert.equal(await publish.isDisabled(),true);
  mode='extra';await signal();await page.waitForTimeout(300);assert.equal(await publish.isDisabled(),true);
  mode='empty';await signal();await page.locator('[data-price-publication-status]').filter({hasText:/Нет цен|No prices|没有可发布/}).waitFor();assert.equal(await publish.isDisabled(),true);
  mode='ready';await signal();await ready();await launch();await signal();await modal.waitFor({state:'detached'});assert.equal(posts.length,before);await ready();
  await launch();await confirm().evaluate(el=>el.click());assert.equal(posts.length,before);await confirm().click();await modal.waitFor({state:'detached'});assert.equal(posts.length,before+1);assert.deepEqual(posts.at(-1),{fingerprint:fp2,confirm:true,audience:['CLIENT','AGENT']});await page.locator('[data-price-publication-status]').filter({hasText:/опубликованы|published|已发布/}).waitFor();assert.equal(await publish.isDisabled(),true);assert.match(await page.locator('.terms').innerText(),/2030-01-02T03:04:05/);
  const count=gets;await page.waitForTimeout(350);assert.ok(gets<=count+1);assert.deepEqual(errors,[]);await page.close();console.log('ADMIN_PRICE_PUBLICATION_BROWSER_PASS',width,height,lang);
}}finally{await browser.close();await new Promise(r=>server.close(r));}
