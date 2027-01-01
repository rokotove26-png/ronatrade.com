import {referenceFixture,assertReferenceGraph,installLpgRingProbe} from '../tests/fixtures/lpg-reference-browser-qa.mjs';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,existsSync,statSync,mkdirSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
import {checkMarketCarousel} from '../tests/fixtures/market-terminal-carousel-qa.mjs';
import {installNativeMotionProbe,assertNativeMotion,nativeMarketMetrics} from '../tests/fixtures/prices-native-motion-qa.mjs';
import {nativeMarketFixture} from '../tests/fixtures/market-terminal-synthetic-v1.mjs';
const root=resolve(process.env.QA_ASSET_ROOT||'dist/assets/portal-ecosystem-v2'),prefix='/assets/portal-ecosystem-v2/';
const override=process.env.QA_ASSET_OVERRIDE?resolve(process.env.QA_ASSET_OVERRIDE):null;
const html=readFileSync(process.env.QA_ADMIN_HTML||'dist/portal/admin.html','utf8');
const csp=readFileSync(process.env.QA_ADMIN_ROUTER||'functions/portal/admin.js','utf8').match(/const ADMIN_CSP="([^"]+)"/)?.[1];assert.ok(csp);
const mime={'.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.woff':'font/woff','.woff2':'font/woff2','.json':'application/json','.wasm':'application/wasm'};
const draft={id:'11111111-1111-4111-8111-111111111111',revision:1,status:'DRAFT',createdAt:'2030-01-01T00:00:00Z',product:'QA FORMULA PRODUCT',producer:'QA PRODUCER',supplier:'QA INTERNAL',currency:'USD',unit:'TONNE',transport:'RAIL',minimumWagons:1,originCountryCode:'US',destinationCountryCode:'CA',destination:'QA DESTINATION',border:'QA BORDER',basis:'DAP',formula:{indexCode:'AAWZA00',purchasePremium:'12.345678',salePremium:'23.456789',pricingDateBasis:'SHIPMENT_DATE'},fixedPrice:null,paymentDeadlineBankingDays:null,validFrom:'2030-01-01',validTo:'2030-01-31',buyerPayments:[{advancePercent:20,balancePercent:80,balanceTrigger:'DAP_DELIVERY'},{advancePercent:0,balancePercent:100,balanceTrigger:'DAP_DELIVERY'}],supplierPayment:{advancePercent:20,balancePercent:80,balanceTrigger:null},qualityPassportRegistryId:null,sourceReference:null,sourceDate:null};
const fixed={...draft,id:'22222222-2222-4222-8222-222222222222',product:process.env.QA_LPG_REFERENCE_ONLY?'СУГ (СПБТ)':'QA FIXED PRODUCT',formula:null,fixedPrice:'555.123456'};
const points=Array.from({length:25},(_,i)=>({date:new Date(Date.UTC(2030,0,1+i*7)).toISOString().slice(0,10),indexValue:String(100+i),value:String(123+i)+'.456789'}));
let fixedValue=fixed.fixedPrice,calls=0,all=[];
let qaVersion=1,qaPubVersion=1,markerFails=false,monitorFails=false,markerCalls=0;
let referenceVersion=1,referenceForecastFx=45000;
const server=createServer((req,res)=>{const u=new URL(req.url,'http://127.0.0.1');
 if(u.pathname==='/portal/admin'){res.writeHead(200,{'Content-Type':'text/html','Content-Security-Policy':csp});return res.end(html);}
 if(u.pathname.startsWith(prefix)){const rel=u.pathname.slice(prefix.length),p0=override?resolve(override,rel):null,p=p0&&p0.startsWith(override+sep)&&existsSync(p0)&&statSync(p0).isFile()?p0:resolve(root,rel);if((p.startsWith(root+sep)||(override&&p.startsWith(override+sep)))&&existsSync(p)&&statSync(p).isFile()){res.writeHead(200,{'Content-Type':mime[extname(p)]||'application/octet-stream'});return res.end(readFileSync(p));}}
 if(u.pathname.startsWith('/portal/'))all.push({path:u.pathname,method:req.method});
 if(u.pathname==='/portal/market-native-v1'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(JSON.stringify(nativeMarketFixture(new Date())));}
 if(u.pathname==='/portal/admin-authority/prices/versions'&&req.method==='GET'){markerCalls++;if(markerFails){markerFails=false;res.writeHead(503,{'Content-Type':'application/json'});return res.end('{\"ok\":false}');}res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(JSON.stringify({ok:true,data:{source:'FORMULA_PRICE_VERSIONS_V1',prices:{version:qaVersion,updatedAt:'2030-01-01T00:00:00Z'},publications:{version:qaPubVersion,updatedAt:'2030-01-01T00:00:00Z'}}}));}
 if(u.pathname==='/portal/admin-authority/prices/lpg-market-reference'&&req.method==='GET'&&process.env.QA_LPG_REFERENCE_ONLY){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(JSON.stringify({ok:true,data:referenceFixture(referenceForecastFx),referenceVersion}));}
 if(u.pathname==='/portal/admin-authority/prices/publication-preview'&&req.method==='GET'&&process.env.QA_LPG_REFERENCE_ONLY){const sales=r=>Object.fromEntries(['product','producer','originCountryCode','destinationCountryCode','destination','border','basis','currency','unit','transport','minimumWagons','formula','fixedPrice','validFrom','validTo','buyerPayments','paymentDeadlineBankingDays'].map(k=>[k,r[k]]));res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify({ok:true,data:{source:'FORMULA_PRICE_PUBLICATION_PREVIEW_V1',items:[sales({...fixed,fixedPrice:fixedValue})],fingerprint:'a'.repeat(64),audience:['CLIENT','AGENT'],publishedAt:'2030-01-01T00:00:00Z',alreadyPublished:true}}));}
 if(u.pathname==='/portal/admin-authority/prices/formula-monitor'){calls++;if(monitorFails){monitorFails=false;res.writeHead(503,{'Content-Type':'application/json'});return res.end('{\"ok\":false}');}res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(JSON.stringify({ok:true,data:{source:'FORMULA_DRAFT_MONITOR_V1',asOf:process.env.QA_LPG_REFERENCE_ONLY?'2030-01-01':'2030-07-01',items:[draft,{...fixed,fixedPrice:fixedValue}],monitors:{[draft.id]:{kind:'FORMULA_HISTORY',indexCode:'AAWZA00',pricingDateBasis:'SHIPMENT_DATE',historicalSales:false,ohlc:false,premium:draft.formula.salePremium,points:process.env.QA_LPG_REFERENCE_ONLY?points.filter(p=>p.date<='2030-01-01'):points},[fixed.id]:{kind:'FIXED_LEVEL',currentValue:fixedValue,points:[]}}}}));}
 res.writeHead(404);res.end();
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{}),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-webgl']});
if(process.env.QA_LPG_REFERENCE_ONLY){
 try{for(const [width,height] of [[1366,768],[390,844]].filter(([w])=>!process.env.QA_ADMIN_PRICE_WIDTH||w===Number(process.env.QA_ADMIN_PRICE_WIDTH))){
  referenceVersion=1;referenceForecastFx=45000;const p=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'}),errors=[];
  p.on('pageerror',e=>errors.push(String(e)));await installLpgRingProbe(p);
  await p.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await p.addInitScript(()=>{class MockWebSocket{constructor(){this.readyState=1;window.__qaLpgSocket=this;setTimeout(()=>this.onopen?.(),0);}send(x){const m=JSON.parse(x);if(m.event==='phx_join'){this.topic=m.topic;setTimeout(()=>this.onmessage?.({data:JSON.stringify({topic:m.topic,event:'phx_reply',ref:m.ref,payload:{status:'ok'}})}),0);}}close(){this.readyState=3;}}window.WebSocket=MockWebSocket;window.__qaLpgEmit=()=>{const w=window.__qaLpgSocket;w?.onmessage?.({data:JSON.stringify({topic:w.topic,event:'postgres_changes',payload:{data:{record:{domain:'LPG_REFERENCE_PUBLICATIONS',version:2}}}})});};});
  await p.goto(origin+'/portal/admin?page=prices&lang=ru');await p.locator('#R>.rona-native-monitor[data-status=ready]').waitFor();
  await p.locator('.goods button').filter({hasText:'СУГ (СПБТ)'}).click();
  await assertReferenceGraph(p,{sale:fixedValue,admin:true,readCount:()=>all.filter(x=>x.path.endsWith('/lpg-market-reference')).length,heavyCount:()=>calls,emit:()=>{referenceVersion=2;return p.evaluate(()=>__qaLpgEmit());}});
  await p.locator('.goods button').filter({hasText:'QA FORMULA PRODUCT'}).click();await p.locator('.lpg-reference-chart').waitFor({state:'detached'});assert.equal(await p.locator('[data-lpg-reference-toggle=true]').isVisible(),false);
  assert.deepEqual(errors,[]);await p.close();console.log('LPG_REFERENCE_BROWSER_PASS admin',width,height);
  // Admin has a 1.2s HTTP fallback if initial WebSocket ACK is pending.
  // Test that a publication during that gap is picked up even if the
  // initial scoped reference has already rendered and no notice arrived.
  referenceVersion=1;referenceForecastFx=45000;const firstReads=all.filter(x=>x.path.endsWith('/lpg-market-reference')).length,first=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'}),firstErrors=[];
  first.on('pageerror',e=>firstErrors.push(String(e)));await first.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await first.addInitScript(()=>{const sockets=[],held=[];window.__qaHoldLpgJoin=true;window.__qaHeldLpgJoins=()=>held.length;window.__qaReleaseLpgJoin=()=>{window.__qaHoldLpgJoin=false;held.splice(0).forEach(f=>f());};window.__qaDisconnectLpg=()=>sockets.filter(w=>w.readyState===1&&w.topic==='realtime:rona-price-monitor-updates').forEach(w=>w.close());class WS{constructor(){this.readyState=1;sockets.push(this);setTimeout(()=>this.onopen?.(),0);}send(x){const m=JSON.parse(x);if(m.event==='phx_join'){this.topic=m.topic;const accept=()=>{if(this.readyState===1)this.onmessage?.({data:JSON.stringify({topic:m.topic,event:'phx_reply',ref:m.ref,payload:{status:'ok'}})});};if(window.__qaHoldLpgJoin&&m.topic==='realtime:rona-price-monitor-updates')held.push(accept);else setTimeout(accept,0);}}close(){this.readyState=3;this.onclose?.();}}window.WebSocket=WS;});
  await first.goto(origin+'/portal/admin?page=prices&lang=ru');await first.locator('.goods button').filter({hasText:'СУГ (СПБТ)'}).click();await first.locator('.lpg-reference-chart').waitFor();
  const waitObs=async(fn,arg)=>{for(let i=0;i<200;i++){if(await first.evaluate(fn,arg))return;await first.waitForTimeout(50);}assert.fail('Admin delayed ACK did not reconcile');};
  await waitObs(()=>__qaHeldLpgJoins()===1);const lpgReads=()=>all.filter(x=>x.path.endsWith('/lpg-market-reference')).length,firstHeavy=calls;
  assert.equal(lpgReads(),firstReads+1);assert.match(await first.locator('#C .plot').getAttribute('aria-label'),new RegExp('Прогноз.*'+referenceFixture().forecast.valueUsdT+' USD'));
  referenceVersion=2;referenceForecastFx=47000;const newForecast=referenceFixture(referenceForecastFx).forecast.valueUsdT;
  await first.evaluate(()=>__qaReleaseLpgJoin());await waitObs(value=>document.querySelector('#C .plot')?.getAttribute('aria-label')?.includes(value+' USD'),String(newForecast));assert.equal(lpgReads(),firstReads+2);assert.equal(calls,firstHeavy);
  await first.evaluate(()=>{__qaHoldLpgJoin=true;__qaDisconnectLpg();});await waitObs(()=>__qaHeldLpgJoins()===1);assert.equal(lpgReads(),firstReads+2);
  referenceVersion=3;referenceForecastFx=49000;const nextForecast=referenceFixture(referenceForecastFx).forecast.valueUsdT;await first.evaluate(()=>__qaReleaseLpgJoin());await waitObs(value=>document.querySelector('#C .plot')?.getAttribute('aria-label')?.includes(value+' USD'),String(nextForecast));assert.equal(lpgReads(),firstReads+3);assert.equal(calls,firstHeavy);
  assert.deepEqual(firstErrors,[]);await first.close();console.log('LPG_REFERENCE_INITIAL_AND_RECONNECT_ACK_GAP_PASS admin',width,newForecast,nextForecast);

 }assert.ok(all.every(x=>x.method==='GET'));}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
 process.exit(0);
}
if(process.env.QA_ADMIN_NATIVE_ONLY){
 try{for(const [width,height] of [[1366,768],[1024,768],[390,844]].filter(([w])=>!process.env.QA_ADMIN_PRICE_WIDTH||w===Number(process.env.QA_ADMIN_PRICE_WIDTH))){
  markerFails=false;monitorFails=false;const motion=process.env.QA_ADMIN_NATIVE_MOTION&&width>900,page=await browser.newPage({viewport:{width,height},reducedMotion:motion?'no-preference':'reduce'}),errors=[];if(motion)await installNativeMotionProbe(page);await installLpgRingProbe(page);
  await page.addInitScript(()=>{class MockWebSocket{constructor(){this.readyState=1;setTimeout(()=>this.onopen?.(),0);}send(x){const m=JSON.parse(x);if(m.event==='phx_join')setTimeout(()=>this.onmessage?.({data:JSON.stringify({topic:m.topic,event:'phx_reply',ref:m.ref,payload:{status:'ok'}})}),0);}close(){this.closed=true;this.readyState=3;}}window.WebSocket=MockWebSocket;});
  page.on('pageerror',e=>errors.push(String(e)));await page.goto(origin+'/portal/admin?page=prices&lang=ru');await page.locator('#R>.rona-native-monitor[data-status=ready]').waitFor();await checkMarketCarousel(page,{role:'admin',width,height,dir:process.env.QA_SCREENSHOT_DIR});await page.locator('.goods button').filter({hasText:'QA FIXED PRODUCT'}).waitFor();assert.ok(await page.evaluate(()=>window.__qaLpgRingCalls>0));assert.deepEqual(await page.evaluate(()=>window.__qaLpgRing),[],'unpublished admin drafts cannot enter the selling ring');assert.equal(await page.evaluate(()=>window.__qaLpgRingMarketInput),false);if(process.env.QA_SCREENSHOT_DIR)await page.screenshot({path:resolve(process.env.QA_SCREENSHOT_DIR,'admin-native-full-'+width+'.png'),fullPage:true,timeout:60000});
  if(motion){await assertNativeMotion(page,{role:'admin-actual-history'});await page.evaluate(()=>__qaResetNativeMotion());await page.locator('.goods button').filter({hasText:'QA FIXED PRODUCT'}).click();await assertNativeMotion(page,{role:'admin-fixed'});}
  console.log('NATIVE_ADMIN_ENTRY_PASS',width,height,JSON.stringify(await nativeMarketMetrics(page,'#R>.rona-native-monitor')));assert.deepEqual(errors,[]);await page.close();
 }}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
 process.exit(0);
}
const registryBaseline=['/portal/admin-authority/companies/register','/portal/admin-authority/companies/risk-monitor'];
try {
 for(const [width,height,lang] of [[1440,900,'ru'],[1024,768,'en'],[390,844,'zh']]){
  const registryReads=path=>all.filter(x=>x.path===path).length,registryBefore=Object.fromEntries(registryBaseline.map(path=>[path,registryReads(path)]));
  const assertRegistryReads=async(page,expected)=>{for(let n=0;n<100;n++){if(registryBaseline.every(path=>registryReads(path)>=registryBefore[path]+expected))break;await page.waitForTimeout(25);}for(const path of registryBaseline)assert.equal(registryReads(path),registryBefore[path]+expected,'exact authority baseline/rejoin '+path);};
  fixedValue=fixed.fixedPrice;qaVersion=qaPubVersion=1;markerFails=true;monitorFails=false;const beforeMarker=markerCalls,before=calls,page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'}),errors=[];
  await page.addInitScript(()=>{const counts=Object.create(null),record=(ctx,kind)=>{if(ctx.canvas?.id!=='fx'&&!(typeof OffscreenCanvas==='function'&&ctx.canvas instanceof OffscreenCanvas))return;const style=String(kind==='stroke'?ctx.strokeStyle:ctx.fillStyle).replace(/\s/g,'');const k=kind+':'+style;counts[k]=(counts[k]||0)+1;};for(const proto of [CanvasRenderingContext2D.prototype,...(typeof OffscreenCanvasRenderingContext2D==='function'?[OffscreenCanvasRenderingContext2D.prototype]:[])])for(const kind of ['stroke','fillRect']){const fn=proto[kind];proto[kind]=function(...args){record(this,kind);return fn.apply(this,args);};}window.__qaPriceCanvas=counts;window.__qaResetPriceCanvas=()=>{for(const k of Object.keys(counts))delete counts[k];};});
  await page.addInitScript(()=>{window.__qaRegistryJoins=0;class MockWebSocket{constructor(){this.readyState=1;setTimeout(()=>this.onopen?.(),0);}send(x){const m=JSON.parse(x);if(m.event==='phx_join'){this.topic=m.topic;this.filter=m.payload.config.postgres_changes[0].filter;if(m.topic==='realtime:rona-price-monitor-updates')window.__qaPriceSocket=this;else if(m.topic==='realtime:rona-risk-registry-updates')window.__qaRegistryJoins++;setTimeout(()=>this.onmessage?.({data:JSON.stringify({topic:m.topic,event:'phx_reply',ref:m.ref,payload:{status:'ok'}})}),0);}}close(){this.closed=true;this.readyState=3;}}
   window.WebSocket=MockWebSocket;window.__qaPriceSignal=(domain,version)=>{const w=window.__qaPriceSocket;w?.onmessage?.({data:JSON.stringify({topic:w.topic,event:'postgres_changes',payload:{data:{record:{domain,version}}}})});};});
  page.on('pageerror',e=>errors.push(String(e)));await page.goto(origin+'/portal/admin?page=prices&lang='+lang);
  await page.locator('.price-unbound').filter({hasText:/Не удалось обновить монитор|Unable to refresh monitor|无法刷新监测/}).waitFor();
  assert.equal(markerCalls,beforeMarker+1);assert.equal(calls,before);
  await page.locator('#N [data-go="apps"]').click();await page.locator('.hold').waitFor();
  await page.locator('#N [data-go="prices"]').click();await page.locator('.offers tbody button').waitFor();assert.equal(markerCalls,beforeMarker+2);
  await page.locator('.last .prices-native-num[data-price-value="147.456789"]').waitFor({state:'visible'});
  assert.equal(calls,before+1);assert.equal(await page.evaluate(()=>window.__qaPriceSocket.filter),'domain=eq.PRICES');
  assert.match(await page.locator('.plot').getAttribute('aria-label'),/не цены продаж RONA|not RONA sales prices|非 RONA/);assert.match(await page.locator('.cmp .seg:first-child button').nth(1).innerText(),/не продажи|not sales|非销售/);
  assert.equal(await page.locator('.pin.price.p0.sel b').innerText(),'147.456789');
  assert.ok(await page.locator('.last .prices-native-num').evaluate(el=>parseFloat(getComputedStyle(el).fontSize))>=30);
  assert.equal(await page.locator('.cmp .seg:last-child button').first().isDisabled(),true);
  assert.equal(await page.locator('.cmp .seg:last-child button').last().isDisabled(),false);
  await page.evaluate(()=>window.__qaResetPriceCanvas());
  await page.locator('.thead .seg button').nth(2).click();assert.equal(await page.locator('.thead .seg button').nth(2).getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('.thead dl dd').first().innerText(),'123.456789');
  assert.equal(await page.locator('.cmp .avg').isVisible(),false);assert.doesNotMatch(await page.locator('.cmp').innerText(),/Среднее за 20|20-observation|20次观测均值/);for(let i=0;i<50;i++){if(await page.evaluate(()=>window.__qaPriceCanvas['stroke:rgba(255,90,72,0.9)']>0))break;await page.waitForTimeout(20);}const canvasAudit=await page.evaluate(()=>({...window.__qaPriceCanvas}));assert.equal(canvasAudit['stroke:rgba(255,206,120,0.92)']||0,0,'MA20 must have no actual gold stroke');assert.ok(canvasAudit['stroke:rgba(255,90,72,0.9)'],'real red price series must remain');if(width>900){assert.ok(canvasAudit['stroke:rgba(176,206,248,0.55)'],'navigator remains');if((await page.locator('.plot').boundingBox()).height>=330)assert.ok(canvasAudit['fillRect:rgba(72,214,150,0.68)']||canvasAudit['fillRect:rgba(255,88,74,0.68)'],'actual observation changes strip remains');}console.log('MA20_REMOVED_CANVAS_PASS','admin',width);
  await page.locator('#R .rona-native-monitor[data-status=ready]').waitFor();await page.evaluate(()=>window.scrollTo(0,0));const metrics=await page.evaluate(()=>{const main=document.querySelector('main'),nav=document.querySelector('#N');return {classes:['.via','.goods','.lands','.offers','.facts.terms','.term','.thead','.cmp','.plot'].every(s=>document.querySelector(s)),overflow:document.documentElement.scrollWidth>innerWidth,gap:main.getBoundingClientRect().top+parseFloat(getComputedStyle(main).paddingTop)-nav.getBoundingClientRect().bottom,right:document.querySelector('#R').childElementCount,monitor:document.querySelectorAll('#R .rona-native-monitor').length};});
  assert.equal(metrics.classes,true);assert.equal(metrics.overflow,false);assert.equal(metrics.right,1);assert.equal(metrics.monitor,1);assert.ok(metrics.gap>=7,JSON.stringify(metrics));
  if(width>900){const b=await page.locator('.plot').boundingBox();await page.mouse.move(b.x+b.width*.5,b.y+b.height*.4);await page.locator('.tipc.on').waitFor({state:'visible'});assert.match(await page.locator('.tipc.on').innerText(),/AAWZA00/);}
  if(process.env.QA_SCREENSHOT_DIR){mkdirSync(process.env.QA_SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:resolve(process.env.QA_SCREENSHOT_DIR,'formula-monitor-'+width+'.png')});}
  await page.locator('.goods button').filter({hasText:'QA FIXED PRODUCT'}).click();assert.equal(await page.locator('.last .prices-native-num').getAttribute('data-price-value'),fixedValue);assert.match(await page.locator('.plot').getAttribute('aria-label'),/555\.123456/);assert.equal(await page.locator('.thead dl dd').first().innerText(),'—');assert.equal(await page.locator('.pin.price.p0.sel b').innerText(),fixedValue);assert.match(await page.locator('.cmp .avg').textContent(),/Фиксированный уровень|Fixed offer level|固定报价/);if(width>1240)assert.equal(await page.locator('.cmp .avg').isVisible(),true);
  if(width>900){const b=await page.locator('.plot').boundingBox();await page.mouse.move(b.x+b.width*.5,b.y+b.height*.45);await page.locator('.tipc.on').waitFor({state:'visible'});assert.match(await page.locator('.tipc.on').innerText(),/2030-01-01 — 2030-01-31/);}
  if(process.env.QA_SCREENSHOT_DIR)await page.screenshot({path:resolve(process.env.QA_SCREENSHOT_DIR,'fixed-monitor-'+width+'.png')});
  fixedValue='556.123456';qaVersion=2;await page.evaluate(()=>{window.__qaPriceSignal('REGISTRY',100);window.__qaPriceSignal('PRICES',2);window.__qaPriceSignal('PRICES',2);});
  await page.locator('.last .prices-native-num[data-price-value="556.123456"]').waitFor({state:'visible'});assert.equal(calls,before+2);assert.equal(await page.locator('.goods button').filter({hasText:'QA FIXED PRODUCT'}).getAttribute('aria-pressed'),'true');
  const stable=calls;await page.evaluate(()=>window.__qaPriceSignal('PRICES',2));await page.waitForTimeout(300);assert.equal(calls,stable);
  // Advance wall-clock timers past the rejected 15s poll period, but no API reads.
  if(page.clock){await page.clock.install();await page.clock.fastForward(16000);assert.equal(calls,stable);}
  await page.locator('#N [data-go="apps"]').click();await page.locator('.hold').waitFor();assert.equal(await page.locator('.offers').count(),0);
  assert.notEqual(await page.evaluate(()=>window.__qaPriceSocket.closed),true);
  await page.locator('#N [data-go="prices"]').click();await page.locator('.last .prices-native-num[data-price-value="556.123456"]').waitFor();assert.equal(calls,stable);
  await page.locator('#N [data-go="apps"]').click();await page.locator('.hold').waitFor();fixedValue='557.123456';qaVersion=3;const markerBefore=markerCalls;await page.evaluate(()=>window.__qaPriceSignal('PRICES',3));
  // Offscreen source events verify the lightweight owner marker and notify;
  // the heavy formula monitor is intentionally deferred until actual entry.
  const badge=page.locator('#N [data-go="prices"] .section-event-dot');await badge.waitFor({state:'visible'});assert.equal(markerCalls,markerBefore+1);assert.equal(calls,stable);assert.equal(await page.locator('.offers').count(),0);
  await page.locator('#N [data-go="prices"]').click();await page.locator('.last .prices-native-num[data-price-value="557.123456"]').waitFor();assert.equal(calls,stable+1);assert.equal(await badge.count(),0);
  // Monitor failure on an actual version advance; reopening retries even if the socket stays healthy.
  monitorFails=true;fixedValue='558.123456';qaVersion=4;const beforeRetry=calls;
  await page.evaluate(()=>window.__qaPriceSignal('PRICES',4));await page.locator('.price-unbound').filter({hasText:/Не удалось обновить монитор|Unable to refresh monitor|无法刷新监测/}).waitFor();assert.equal(calls,beforeRetry+1);
  await page.locator('#N [data-go="apps"]').click();await page.locator('.hold').waitFor();await page.locator('#N [data-go="prices"]').click();
  await page.locator('.goods button').filter({hasText:'QA FIXED PRODUCT'}).click();await page.locator('.last .prices-native-num[data-price-value="558.123456"]').waitFor();assert.equal(calls,beforeRetry+2);
  // A selected Prices tab hidden by the browser must not read the full monitor
  // until it is visible; a second focus event cannot duplicate the resumed read.
  await assertRegistryReads(page,1);assert.equal(await page.evaluate(()=>__qaRegistryJoins),1);const hiddenBefore=calls,hiddenMarker=markerCalls;await page.evaluate(()=>{let hidden=true;Object.defineProperties(document,{hidden:{configurable:true,get:()=>hidden},visibilityState:{configurable:true,get:()=>hidden?'hidden':'visible'}});window.__qaSetHidden=v=>{hidden=v;document.dispatchEvent(new Event('visibilitychange'));};window.__qaSetHidden(true);});
  fixedValue='559.123456';qaVersion=5;await page.evaluate(()=>window.__qaPriceSignal('PRICES',5));for(let n=0;n<100&&markerCalls===hiddenMarker;n++)await page.waitForTimeout(20);assert.equal(markerCalls,hiddenMarker+1);await page.waitForTimeout(350);assert.equal(calls,hiddenBefore,'hidden selected section must not fetch monitor');await assertRegistryReads(page,1);assert.equal(await page.evaluate(()=>__qaRegistryJoins),1,'no registry rejoin while hidden');assert.equal(await page.locator('.last .prices-native-num').getAttribute('data-price-value'),'558.123456');
  await page.evaluate(()=>{window.__qaSetHidden(false);window.dispatchEvent(new Event('focus'));window.dispatchEvent(new Event('focus'));});await page.locator('.last .prices-native-num[data-price-value="559.123456"]').waitFor();await page.waitForTimeout(200);assert.equal(calls,hiddenBefore+1,'resume same selected section reads current monitor exactly once');assert.equal(markerCalls,hiddenMarker+1,'duplicate visibility/focus cannot issue new marker verification');await assertRegistryReads(page,2);assert.equal(await page.evaluate(()=>__qaRegistryJoins),2,'one genuine registry rejoin');assert.equal(calls,hiddenBefore+1);assert.equal(markerCalls,hiddenMarker+1);console.log('ADMIN_REGISTRY_INITIAL_REJOIN_EXACT_PASS',width,height);
  assert.deepEqual(errors,[]);await page.close();console.log('ADMIN_PRIVATE_FORMULA_MONITOR_BROWSER_PASS',width,height,lang);
 }
 // Each session deliberately hides and resumes the browser: the registry
 // subscription reconnects and reconciles exactly once, in addition to its
 // initial baseline. No other authority reads are permitted.
 assert.ok(all.every(x=>['/portal/admin-authority/prices/formula-monitor','/portal/admin-authority/prices/publication-preview','/portal/admin-authority/prices/versions','/portal/market-native-v1',...registryBaseline].includes(x.path)&&x.method==='GET'),JSON.stringify(all));
 for(const path of registryBaseline)assert.equal(all.filter(x=>x.path===path).length,6,'one initial and one reconnect registry baseline per tested session: '+path);
}finally{await browser.close();await new Promise(r=>server.close(r));}
