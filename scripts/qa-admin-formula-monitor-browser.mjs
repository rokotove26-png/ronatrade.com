import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,existsSync,statSync,mkdirSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
import {marketFixture} from '../tests/fixtures/market-terminal-synthetic-v1.mjs';
const root=resolve(process.env.QA_ASSET_ROOT||'dist/assets/portal-ecosystem-v2'),prefix='/assets/portal-ecosystem-v2/';
const override=process.env.QA_ASSET_OVERRIDE?resolve(process.env.QA_ASSET_OVERRIDE):null;
const html=readFileSync(process.env.QA_ADMIN_HTML||'dist/portal/admin.html','utf8');
const csp=readFileSync(process.env.QA_ADMIN_ROUTER||'functions/portal/admin.js','utf8').match(/const ADMIN_CSP="([^"]+)"/)?.[1];assert.ok(csp);
const mime={'.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.woff':'font/woff','.woff2':'font/woff2','.json':'application/json','.wasm':'application/wasm'};
const draft={id:'11111111-1111-4111-8111-111111111111',revision:1,status:'DRAFT',createdAt:'2030-01-01T00:00:00Z',product:'QA FORMULA PRODUCT',producer:'QA PRODUCER',supplier:'QA INTERNAL',currency:'USD',unit:'TONNE',transport:'RAIL',minimumWagons:1,originCountryCode:'US',destinationCountryCode:'CA',destination:'QA DESTINATION',border:'QA BORDER',basis:'DAP',formula:{indexCode:'AAWZA00',purchasePremium:'12.345678',salePremium:'23.456789',pricingDateBasis:'SHIPMENT_DATE'},fixedPrice:null,paymentDeadlineBankingDays:null,validFrom:'2030-01-01',validTo:'2030-01-31',buyerPayments:[{advancePercent:20,balancePercent:80,balanceTrigger:'DAP_DELIVERY'},{advancePercent:0,balancePercent:100,balanceTrigger:'DAP_DELIVERY'}],supplierPayment:{advancePercent:20,balancePercent:80,balanceTrigger:null},qualityPassportRegistryId:null,sourceReference:null,sourceDate:null};
const fixed={...draft,id:'22222222-2222-4222-8222-222222222222',product:'QA FIXED PRODUCT',formula:null,fixedPrice:'555.123456'};
const points=Array.from({length:25},(_,i)=>({date:new Date(Date.UTC(2030,0,1+i*7)).toISOString().slice(0,10),indexValue:String(100+i),value:String(123+i)+'.456789'}));
let fixedValue=fixed.fixedPrice,calls=0,all=[];
let qaVersion=1,qaPubVersion=1,markerFails=false,monitorFails=false,markerCalls=0;
const server=createServer((req,res)=>{const u=new URL(req.url,'http://127.0.0.1');
 if(u.pathname==='/portal/admin'){res.writeHead(200,{'Content-Type':'text/html','Content-Security-Policy':csp});return res.end(html);}
 if(u.pathname.startsWith(prefix)){const rel=u.pathname.slice(prefix.length),p0=override?resolve(override,rel):null,p=p0&&p0.startsWith(override+sep)&&existsSync(p0)&&statSync(p0).isFile()?p0:resolve(root,rel);if((p.startsWith(root+sep)||(override&&p.startsWith(override+sep)))&&existsSync(p)&&statSync(p).isFile()){res.writeHead(200,{'Content-Type':mime[extname(p)]||'application/octet-stream'});return res.end(readFileSync(p));}}
 if(u.pathname.startsWith('/portal/'))all.push({path:u.pathname,method:req.method});
 if(u.pathname==='/portal/market-terminal-v4'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(JSON.stringify(marketFixture(new Date())));}
 if(u.pathname==='/portal/admin-authority/prices/versions'&&req.method==='GET'){markerCalls++;if(markerFails){markerFails=false;res.writeHead(503,{'Content-Type':'application/json'});return res.end('{\"ok\":false}');}res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(JSON.stringify({ok:true,data:{source:'FORMULA_PRICE_VERSIONS_V1',prices:{version:qaVersion,updatedAt:'2030-01-01T00:00:00Z'},publications:{version:qaPubVersion,updatedAt:'2030-01-01T00:00:00Z'}}}));}
 if(u.pathname==='/portal/admin-authority/prices/formula-monitor'){calls++;if(monitorFails){monitorFails=false;res.writeHead(503,{'Content-Type':'application/json'});return res.end('{\"ok\":false}');}res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(JSON.stringify({ok:true,data:{source:'FORMULA_DRAFT_MONITOR_V1',asOf:'2030-07-01',items:[draft,{...fixed,fixedPrice:fixedValue}],monitors:{[draft.id]:{kind:'FORMULA_HISTORY',indexCode:'AAWZA00',pricingDateBasis:'SHIPMENT_DATE',historicalSales:false,ohlc:false,premium:draft.formula.salePremium,points},[fixed.id]:{kind:'FIXED_LEVEL',currentValue:fixedValue,points:[]}}}}));}
 res.writeHead(404);res.end();
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{}),headless:true,args:['--no-sandbox']});
try {
 for(const [width,height,lang] of [[1440,900,'ru'],[1024,768,'en'],[390,844,'zh']]){
  fixedValue=fixed.fixedPrice;qaVersion=qaPubVersion=1;markerFails=true;monitorFails=false;const beforeMarker=markerCalls,before=calls,page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'}),errors=[];
  await page.addInitScript(()=>{const counts=Object.create(null),record=(ctx,kind)=>{if(ctx.canvas?.id!=='fx')return;const style=String(kind==='stroke'?ctx.strokeStyle:ctx.fillStyle).replace(/\s/g,'');const k=kind+':'+style;counts[k]=(counts[k]||0)+1;};for(const kind of ['stroke','fillRect']){const fn=CanvasRenderingContext2D.prototype[kind];CanvasRenderingContext2D.prototype[kind]=function(...args){record(this,kind);return fn.apply(this,args);};}window.__qaPriceCanvas=counts;window.__qaResetPriceCanvas=()=>{for(const k of Object.keys(counts))delete counts[k];};});
  await page.addInitScript(()=>{class MockWebSocket{constructor(){this.readyState=1;window.__qaPriceSocket=this;setTimeout(()=>this.onopen?.(),0);}send(x){const m=JSON.parse(x);if(m.event==='phx_join'){this.topic=m.topic;this.filter=m.payload.config.postgres_changes[0].filter;setTimeout(()=>this.onmessage?.({data:JSON.stringify({topic:m.topic,event:'phx_reply',ref:m.ref,payload:{status:'ok'}})}),0);}}close(){this.closed=true;this.readyState=3;}}
   window.WebSocket=MockWebSocket;window.__qaPriceSignal=(domain,version)=>{const w=window.__qaPriceSocket;w?.onmessage?.({data:JSON.stringify({topic:w.topic,event:'postgres_changes',payload:{data:{record:{domain,version}}}})});};});
  page.on('pageerror',e=>errors.push(String(e)));await page.goto(origin+'/portal/admin?page=prices&lang='+lang);
  await page.locator('.price-unbound').filter({hasText:/Не удалось обновить монитор|Unable to refresh monitor|无法刷新监测/}).waitFor();
  assert.equal(markerCalls,beforeMarker+1);assert.equal(calls,before);
  await page.locator('#N [data-go="apps"]').click();await page.locator('.hold').waitFor();
  await page.locator('#N [data-go="prices"]').click();await page.locator('.offers tbody button').waitFor();assert.equal(markerCalls,beforeMarker+2);
  await page.locator('.last b').filter({hasText:/^147\.456789$/}).waitFor({state:'visible'});
  assert.equal(calls,before+1);assert.equal(await page.evaluate(()=>window.__qaPriceSocket.filter),'domain=eq.PRICES');
  assert.match(await page.locator('.plot').getAttribute('aria-label'),/не цены продаж RONA|not RONA sales prices|非 RONA/);assert.match(await page.locator('.cmp .seg:first-child button').nth(1).innerText(),/не продажи|not sales|非销售/);
  assert.equal(await page.locator('.pin.price.p0.sel b').innerText(),'147.456789');
  assert.ok(await page.locator('.last b').evaluate(el=>parseFloat(getComputedStyle(el).fontSize))>=30);
  assert.equal(await page.locator('.cmp .seg:last-child button').first().isDisabled(),true);
  assert.equal(await page.locator('.cmp .seg:last-child button').last().isDisabled(),false);
  await page.evaluate(()=>window.__qaResetPriceCanvas());
  await page.locator('.thead .seg button').nth(2).click();assert.equal(await page.locator('.thead .seg button').nth(2).getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('.thead dl dd').first().innerText(),'123.456789');
  assert.equal(await page.locator('.cmp .avg').isVisible(),false);assert.doesNotMatch(await page.locator('.cmp').innerText(),/Среднее за 20|20-observation|20次观测均值/);for(let i=0;i<50;i++){if(await page.evaluate(()=>window.__qaPriceCanvas['stroke:#ff6e5d']>0||window.__qaPriceCanvas['stroke:rgb(255,110,93)']>0))break;await page.waitForTimeout(20);}const canvasAudit=await page.evaluate(()=>({...window.__qaPriceCanvas}));assert.equal(canvasAudit['stroke:rgba(255,206,120,0.92)']||0,0,'MA20 must have no actual gold stroke');assert.ok(canvasAudit['stroke:#ff6e5d']||canvasAudit['stroke:rgb(255,110,93)'],'real red price series must remain');if(width>900){assert.ok(canvasAudit['stroke:rgba(176,206,248,0.55)'],'navigator remains');assert.ok(canvasAudit['fillRect:rgba(72,214,150,0.68)']||canvasAudit['fillRect:rgba(255,88,74,0.68)'],'actual observation changes strip remains');}console.log('MA20_REMOVED_CANVAS_PASS','admin',width);
  await page.locator('#R .rm-shell[data-status=ready]').waitFor();await page.evaluate(()=>window.scrollTo(0,0));const metrics=await page.evaluate(()=>{const main=document.querySelector('main'),nav=document.querySelector('#N');return {classes:['.via','.goods','.lands','.offers','.facts.terms','.term','.thead','.cmp','.plot'].every(s=>document.querySelector(s)),overflow:document.documentElement.scrollWidth>innerWidth,gap:main.getBoundingClientRect().top+parseFloat(getComputedStyle(main).paddingTop)-nav.getBoundingClientRect().bottom,right:document.querySelector('#R').childElementCount,monitor:document.querySelectorAll('#R .rm-shell').length};});
  assert.equal(metrics.classes,true);assert.equal(metrics.overflow,false);assert.equal(metrics.right,1);assert.equal(metrics.monitor,1);assert.ok(metrics.gap>=26,JSON.stringify(metrics));
  if(width>900){const b=await page.locator('.plot').boundingBox();await page.mouse.move(b.x+b.width*.5,b.y+b.height*.4);await page.locator('.tipc.on').waitFor({state:'visible'});assert.match(await page.locator('.tipc.on').innerText(),/AAWZA00/);}
  if(process.env.QA_SCREENSHOT_DIR){mkdirSync(process.env.QA_SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:resolve(process.env.QA_SCREENSHOT_DIR,'formula-monitor-'+width+'.png')});}
  await page.locator('.goods button').filter({hasText:'QA FIXED PRODUCT'}).click();assert.equal(await page.locator('.last b').innerText(),fixedValue);assert.match(await page.locator('.plot').getAttribute('aria-label'),/555\.123456/);assert.equal(await page.locator('.thead dl dd').first().innerText(),'—');assert.equal(await page.locator('.pin.price.p0.sel b').innerText(),fixedValue);assert.match(await page.locator('.cmp .avg').textContent(),/Фиксированный уровень|Fixed offer level|固定报价/);if(width>1240)assert.equal(await page.locator('.cmp .avg').isVisible(),true);
  if(width>900){const b=await page.locator('.plot').boundingBox();await page.mouse.move(b.x+b.width*.5,b.y+b.height*.45);await page.locator('.tipc.on').waitFor({state:'visible'});assert.match(await page.locator('.tipc.on').innerText(),/2030-01-01 — 2030-01-31/);}
  if(process.env.QA_SCREENSHOT_DIR)await page.screenshot({path:resolve(process.env.QA_SCREENSHOT_DIR,'fixed-monitor-'+width+'.png')});
  fixedValue='556.123456';qaVersion=2;await page.evaluate(()=>{window.__qaPriceSignal('REGISTRY',100);window.__qaPriceSignal('PRICES',2);window.__qaPriceSignal('PRICES',2);});
  await page.locator('.last b').filter({hasText:/^556\.123456$/}).waitFor({state:'visible'});assert.equal(calls,before+2);assert.equal(await page.locator('.goods button').filter({hasText:'QA FIXED PRODUCT'}).getAttribute('aria-pressed'),'true');
  const stable=calls;await page.evaluate(()=>window.__qaPriceSignal('PRICES',2));await page.waitForTimeout(300);assert.equal(calls,stable);
  // Advance wall-clock timers past the rejected 15s poll period, but no API reads.
  if(page.clock){await page.clock.install();await page.clock.fastForward(16000);assert.equal(calls,stable);}
  await page.locator('#N [data-go="apps"]').click();await page.locator('.hold').waitFor();assert.equal(await page.locator('.offers').count(),0);
  assert.notEqual(await page.evaluate(()=>window.__qaPriceSocket.closed),true);
  await page.locator('#N [data-go="prices"]').click();await page.locator('.last b').filter({hasText:/^556\.123456$/}).waitFor();assert.equal(calls,stable);
  await page.locator('#N [data-go="apps"]').click();await page.locator('.hold').waitFor();fixedValue='557.123456';qaVersion=3;const markerBefore=markerCalls;await page.evaluate(()=>window.__qaPriceSignal('PRICES',3));
  // Offscreen source events verify the lightweight owner marker and notify;
  // the heavy formula monitor is intentionally deferred until actual entry.
  const badge=page.locator('#N [data-go="prices"] .section-event-dot');await badge.waitFor({state:'visible'});assert.equal(markerCalls,markerBefore+1);assert.equal(calls,stable);assert.equal(await page.locator('.offers').count(),0);
  await page.locator('#N [data-go="prices"]').click();await page.locator('.last b').filter({hasText:/^557\.123456$/}).waitFor();assert.equal(calls,stable+1);assert.equal(await badge.count(),0);
  // Monitor failure on an actual version advance; reopening retries even if the socket stays healthy.
  monitorFails=true;fixedValue='558.123456';qaVersion=4;const beforeRetry=calls;
  await page.evaluate(()=>window.__qaPriceSignal('PRICES',4));await page.locator('.price-unbound').filter({hasText:/Не удалось обновить монитор|Unable to refresh monitor|无法刷新监测/}).waitFor();assert.equal(calls,beforeRetry+1);
  await page.locator('#N [data-go="apps"]').click();await page.locator('.hold').waitFor();await page.locator('#N [data-go="prices"]').click();
  await page.locator('.goods button').filter({hasText:'QA FIXED PRODUCT'}).click();await page.locator('.last b').filter({hasText:/^558\.123456$/}).waitFor();assert.equal(calls,beforeRetry+2);
  // A selected Prices tab hidden by the browser must not read the full monitor
  // until it is visible; a second focus event cannot duplicate the resumed read.
  const hiddenBefore=calls,hiddenMarker=markerCalls;await page.evaluate(()=>{let hidden=true;Object.defineProperties(document,{hidden:{configurable:true,get:()=>hidden},visibilityState:{configurable:true,get:()=>hidden?'hidden':'visible'}});window.__qaSetHidden=v=>{hidden=v;document.dispatchEvent(new Event('visibilitychange'));};window.__qaSetHidden(true);});
  fixedValue='559.123456';qaVersion=5;await page.evaluate(()=>window.__qaPriceSignal('PRICES',5));for(let n=0;n<100&&markerCalls===hiddenMarker;n++)await page.waitForTimeout(20);assert.equal(markerCalls,hiddenMarker+1);await page.waitForTimeout(350);assert.equal(calls,hiddenBefore,'hidden selected section must not fetch monitor');assert.equal(await page.locator('.last b').innerText(),'558.123456');
  await page.evaluate(()=>{window.__qaSetHidden(false);window.dispatchEvent(new Event('focus'));window.dispatchEvent(new Event('focus'));});await page.locator('.last b').filter({hasText:/^559\.123456$/}).waitFor();await page.waitForTimeout(200);assert.equal(calls,hiddenBefore+1,'resume same selected section reads current monitor exactly once');assert.equal(markerCalls,hiddenMarker+1,'duplicate visibility/focus cannot issue new marker verification');
  assert.deepEqual(errors,[]);await page.close();console.log('ADMIN_PRIVATE_FORMULA_MONITOR_BROWSER_PASS',width,height,lang);
 }
 // Cross-section event subscriptions reconcile the current registry at login.
 // Only these two bounded authority baseline reads join the original GET-only allowlist.
 const registryBaseline=['/portal/admin-authority/companies/register','/portal/admin-authority/companies/risk-monitor'];
 assert.ok(all.every(x=>['/portal/admin-authority/prices/formula-monitor','/portal/admin-authority/prices/publication-preview','/portal/admin-authority/prices/versions','/portal/market-terminal-v4',...registryBaseline].includes(x.path)&&x.method==='GET'),JSON.stringify(all));
 for(const path of registryBaseline)assert.equal(all.filter(x=>x.path===path).length,3,'one initial registry baseline per tested session: '+path);
}finally{await browser.close();await new Promise(r=>server.close(r));}
