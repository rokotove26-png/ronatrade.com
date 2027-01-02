import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
import {nativeMarketFixture} from '../tests/fixtures/market-terminal-synthetic-v1.mjs';
const roleClient={client_id:'QA-A',contract_id:'CON-A',legal_name:'Synthetic A'},pub='2030-01-01T10:00:00.123456+00:00',asOf='2030-01-01',versions={publications:1,assets:1};
const row={product:'QA FIXED',producer:'QA MAKER',originCountryCode:'BY',destinationCountryCode:'UZ',destination:'QA STATION',border:null,basis:'DAP',currency:'USD',unit:'TONNE',transport:'RAIL',minimumWagons:1,formula:null,fixedPrice:'731.125',validFrom:asOf,validTo:'2030-01-30',buyerPayments:[{advancePercent:100,balancePercent:0,balanceTrigger:'PREPAYMENT'}],paymentDeadlineBankingDays:null,availability:'CURRENT'};
const {availability,...sale}=row;
const id='11111111-1111-4111-8111-111111111111',admin={...sale,id,revision:1,status:'DRAFT',createdAt:'2030-01-01T00:00:00Z',supplier:'QA INTERNAL',supplierPayment:{advancePercent:100,balancePercent:0,balanceTrigger:'PREPAYMENT'},qualityPassportRegistryId:null,sourceReference:null,sourceDate:null};
const model={kind:'FIXED_LEVEL',currentValue:row.fixedPrice,points:[]};
let posts=0,mode='published';
// Default CI exercises the actual previously missed legacy #enter animation and slow font/source path.
const firstMotion=process.env.QA_PRICE_REDUCED!=='1',enterHash=process.env.QA_PRICE_NO_ENTER_HASH!=='1';
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1'),send=(data,status=200)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
 if(req.method!=='GET'){posts++;return send({},405);}
 if(['/portal/admin','/portal/client','/portal/agent'].includes(u.pathname)){res.writeHead(200,{'Content-Type':'text/html'});return res.end(await fs.readFile('dist'+u.pathname+'.html'));}
 if(u.pathname.startsWith('/assets/portal-ecosystem-v2/')&&!u.pathname.includes('..')){try{const file='dist'+u.pathname,data=await fs.readFile(file);res.writeHead(200,{'Content-Type':({'.js':'text/javascript','.css':'text/css','.webp':'image/webp','.woff':'font/woff','.woff2':'font/woff2','.wasm':'application/wasm'}[path.extname(file)]||'application/octet-stream')});return res.end(data);}catch{}}
 if(u.pathname==='/portal/market-native-v1'){if(enterHash)await pause(1500);return send(nativeMarketFixture(new Date()));}
 if(u.pathname.endsWith('/admin-authority/prices/versions')){await pause(300);return send({ok:true,data:{source:'FORMULA_PRICE_VERSIONS_V1',prices:{version:1,updatedAt:pub},publications:{version:1,updatedAt:pub}}});}
 if(u.pathname.endsWith('/admin-authority/prices/formula-monitor')){await pause(500);return send({ok:true,data:{source:'FORMULA_DRAFT_MONITOR_V1',asOf,items:[admin],monitors:{[id]:model}}});}
 if(u.pathname.endsWith('/admin-authority/prices/publication-preview'))return send({ok:true,data:{source:'FORMULA_PRICE_PUBLICATION_PREVIEW_V1',items:[sale],fingerprint:'a'.repeat(64),audience:['CLIENT','AGENT'],publishedAt:pub,alreadyPublished:true}});
 if(u.pathname.endsWith('/client/bootstrap')){await pause(300);return send({ok:true,data:{contexts:[roleClient],selected_context:roleClient}});}
 if(u.pathname.endsWith('/client/context'))return send({ok:true,data:{projection_contract:'ADMIN_CLIENT_SERVER_V1',contract:roleClient,applications:[],deals:[],documents:[],payments:[],prices:[]}});
 if(u.pathname.endsWith('/client/cooperation-status'))return send({ok:true,data:{client_id:roleClient.client_id,contract_id:roleClient.contract_id,suspended:mode==='suspended'}});
 if(u.pathname.endsWith('/agent/bootstrap')){await pause(300);return send({ok:true,data:{agentPersonId:'AGENT-QA',displayAlias:'Synthetic Agent',directoryStatus:'READY',directoryClients:[]}});}
 if(u.pathname.endsWith('/agent/cooperation-status'))return send({ok:true,data:{agent_person_id:'AGENT-QA',suspended:mode==='suspended'}});
 if(u.pathname.endsWith('/published-prices-versions'))return send({ok:true,data:versions});
 if(u.pathname.endsWith('/published-prices-monitor')){await pause(600);return send({ok:true,data:{source:'FORMULA_PRICE_PUBLISHED_MONITOR_V1',publishedAt:mode==='empty'?null:pub,asOf,versions,items:mode==='empty'?[]:[{offer:row,passportKey:null,monitor:model}]}});}
 if(u.pathname.endsWith('/commercial-proposals'))return send({ok:true,data:{source:'AGENT_CP_LIST_V1',publishedAt:pub,items:[]}});
 return send({},404);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-webgl']});
async function open(role,width,height,first='prices'){
 const p=await browser.newPage({viewport:{width,height},reducedMotion:firstMotion?'no-preference':'reduce'}),errors=[];
 p.on('pageerror',e=>errors.push(String(e)));
 await p.route('**/*',async r=>{if(!r.request().url().startsWith(origin+'/')||r.request().method()!=='GET')return r.abort();if(firstMotion&&r.request().resourceType()==='font')await pause(1200);return r.continue();});await p.routeWebSocket('**/*',s=>s.close());
 await p.addInitScript(()=>{
  window.__single={bad:[],frames:0,waiting:0};
  const set=Object.getOwnPropertyDescriptor(Element.prototype,'innerHTML');Object.defineProperty(Element.prototype,'innerHTML',{...set,set(h){
   const b=document.body;
   if(b?.dataset.lens==='prices'&&['L','C','R'].includes(this.id)&&typeof h==='string'){
    if(/data-q=|agent-price-empty/.test(h)||/class="(?:hold|bones|glyph)"/.test(h))__single.bad.push('legacy mount '+this.id+': '+h.slice(0,100));
   }return set.set.call(this,h);
  }});
  function paint(){
   const b=document.body;if(b&&document.documentElement.dataset.pricesBoot==='true'&&b.dataset.lens!=='prices'){const nav=document.querySelector('#N');if(nav?.childElementCount&&getComputedStyle(nav).visibility!=='hidden')__single.bad.push('old navigation before font ready');}
   if(b?.dataset.lens==='prices'&&window.RONA_PRICES_DESIGN_V1){
    if([...b.querySelectorAll('#N,#L,#C,#R,#fx,#pins')].some(n=>['lit','show','in'].includes(getComputedStyle(n).animationName)))__single.bad.push('legacy html.in entrance animation');
    const c=document.querySelector('#C'),nav=document.querySelector('#N');
    __single.frames++;if(b.querySelector('#L .bones,#C .hold,#C .glyph,[data-q]'))__single.bad.push('old visible DOM');if(b.dataset.role!=='admin'&&b.dataset.state==='price-published'&&[...b.querySelectorAll('#L,#C')].some(n=>n.classList.contains('in')))__single.bad.push('legacy reveal animation on native content');if(!c?.querySelector('.term')||b.dataset.role==='admin'&&!b.querySelector('[data-price-already-published]'))__single.waiting++;
    if(nav?.parentElement?.tagName!=='HEADER'||!b.hasAttribute('data-prices-source-header'))__single.bad.push('old header');
    if(!getComputedStyle(b).backgroundImage.includes('prices-hall-design-v1.webp'))__single.bad.push('old background');
    for(const n of b.querySelectorAll(':scope > :is(#bg,#map,#gl,.veil)')){const s=getComputedStyle(n);if(s.visibility!=='hidden'&&s.display!=='none')__single.bad.push('visible old canvas '+n.id);}
    if(c?.querySelector('.term:not(.published-terminal)')&&b.dataset.role!=='admin')__single.bad.push('legacy chart');
   }requestAnimationFrame(paint);
  }requestAnimationFrame(paint);
 });
 await p.goto(origin+'/portal/'+role+'?page='+first+'&lang=ru'+(enterHash?'#enter':''));return {p,errors};
}
try{
 if(process.env.QA_MARKET_LABEL_ONLY){
  const labels={ru:'Рынок',en:'Market',zh:'市场'};
  for(const role of ['admin','client','agent'])for(const [width,height] of [[1366,768],[390,844]]){
   mode='published';const {p,errors}=await open(role,width,height);
   for(const lang of ['ru','en','zh','ru']){
    const htmlLang=lang==='zh'?'zh-CN':lang;
    if(await p.locator('html').getAttribute('lang')!==htmlLang){await p.locator('.tongue>button').click();await p.locator(`.tongue [data-l="${lang}"]`).click();await p.waitForFunction(l=>document.documentElement.lang===l,htmlLang);}
    await p.locator(role==='admin'?'[data-price-already-published]':'body[data-state=price-published] .published-terminal').waitFor();
    const nav=p.locator('#N [data-go=prices]');assert.equal(await nav.count(),1);assert.equal(await nav.getAttribute('title'),labels[lang]);assert.equal((await nav.locator('span').textContent()).trim(),labels[lang]);assert.equal((await p.locator('#L .head h1').textContent()).trim(),labels[lang]);assert.equal(await p.locator('body').getAttribute('data-lens'),'prices');assert.equal(await p.locator('#N [aria-current=page]').getAttribute('data-go'),'prices');
    await p.locator('#R>.rona-native-monitor[data-status=ready]').waitFor();const geometry=await p.evaluate(()=>{const n=document.querySelector('#R>.rona-native-monitor'),r=n.getBoundingClientRect();return{height:r.height,overflow:document.documentElement.scrollWidth>innerWidth+1,source:document.body.dataset.pricesSourceHeader};});assert.equal(geometry.overflow,false);assert.equal(geometry.source,'true');assert.ok(geometry.height>0);if(width===1366)assert.ok(Math.abs(geometry.height-60.8125)<=1,JSON.stringify(geometry));
    console.log('MARKET_TITLE_PASS',role,width,lang,geometry.height);
   }
   assert.deepEqual(errors,[]);await p.close();
  }
  assert.equal(posts,0);
 }else{
 for(const role of ['admin','client','agent'])for(const [width,height] of [[1366,768],[390,844]]){
  mode='published';const {p,errors}=await open(role,width,height);
  if(role==='admin')await p.locator('[data-price-already-published]').waitFor();else await p.locator('body[data-state=price-published] .published-terminal').waitFor();
  await p.waitForTimeout(100);
  await p.locator('#N [data-go=home]').click();await p.locator('body[data-lens=home]').waitFor();assert.equal(await p.locator('body[data-prices-source-header]').count(),0);
  await p.locator('#N [data-go=prices]').click();await p.locator(role==='admin'?'#C .term':'body[data-state=price-published] .published-terminal').waitFor();
  await p.waitForTimeout(100);const data=await p.evaluate(()=>__single);assert.ok(data.frames>0&&data.waiting>0,JSON.stringify(data));assert.deepEqual(data.bad,[]);assert.deepEqual(errors,[]);console.log('SINGLE_NATIVE_PRICE_LAYER_PASS',role,width,data.frames,data.waiting);await p.close();
 }
 for(const role of ['client','agent']){
  mode='empty';const {p,errors}=await open(role,390,844);
  await p.locator('body[data-state=price-native-empty] .published-terminal').waitFor();assert.match(await p.locator('.price-unbound').textContent(),/Прайс ещё не опубликован/);assert.equal(await p.locator('#L .market button:enabled,#L .via button:enabled,#C .term button:enabled,#L [data-published-passport]:enabled,#L [data-agent-cp-prepare]:enabled,#L [data-agent-cp]:enabled,#L .published-request-action:enabled').count(),0);assert.equal(await p.locator('#pins .price').count(),0);assert.deepEqual(await p.evaluate(()=>__single.bad),[]);assert.deepEqual(errors,[]);await p.close();console.log('SINGLE_NATIVE_PRICE_EMPTY_PASS',role);
  mode='suspended';const locked=await open(role,390,844);await locked.p.locator('body[data-cooperation=suspended] #cooperation-lock').waitFor();assert.equal(await locked.p.locator('main').evaluate(el=>el.inert),true);assert.equal(await locked.p.locator('#N').evaluate(el=>el.inert),true);assert.equal(await locked.p.locator('.term').count(),0);assert.deepEqual(locked.errors,[]);await locked.p.close();console.log('SINGLE_NATIVE_PRICE_LOCK_PASS',role);
 }
 assert.equal(posts,0);
 }
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
