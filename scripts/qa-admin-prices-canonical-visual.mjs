import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,existsSync,statSync,mkdirSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
import {checkMarketCarousel} from '../tests/fixtures/market-terminal-carousel-qa.mjs';
import {nativeMarketFixture} from '../tests/fixtures/market-terminal-synthetic-v1.mjs';
const root=resolve(process.env.QA_ASSET_ROOT||'dist/assets/portal-ecosystem-v2'),prefix='/assets/portal-ecosystem-v2/';
const html=readFileSync(process.env.QA_ADMIN_HTML||'dist/portal/admin.html','utf8');
const csp=readFileSync(process.env.QA_ADMIN_ROUTER||'functions/portal/admin.js','utf8').match(/const ADMIN_CSP="([^"]+)"/)?.[1];assert.ok(csp);
const override=process.env.QA_ASSET_OVERRIDE?resolve(process.env.QA_ASSET_OVERRIDE):null;
const mime={'.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.woff':'font/woff','.woff2':'font/woff2','.json':'application/json','.wasm':'application/wasm'};
let api=0;
let qaVersion=1,qaPubVersion=1;
const server=createServer(async(req,res)=>{const u=new URL(req.url,'http://127.0.0.1');
 if(u.pathname==='/portal/admin'){res.writeHead(200,{'Content-Type':'text/html','Content-Security-Policy':csp});return res.end(html);}
 if(u.pathname.startsWith(prefix)){const rel=u.pathname.slice(prefix.length),p0=override?resolve(override,rel):null,p=p0&&p0.startsWith(override+sep)&&existsSync(p0)&&statSync(p0).isFile()?p0:resolve(root,rel);if((p.startsWith(root+sep)||(override&&p.startsWith(override+sep)))&&existsSync(p)&&statSync(p).isFile()){res.writeHead(200,{'Content-Type':mime[extname(p)]||'application/octet-stream'});return res.end(readFileSync(p));}}
 if(u.pathname==='/portal/market-native-v1'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(JSON.stringify(nativeMarketFixture(new Date())))}
 if(u.pathname==='/portal/admin-authority/prices/versions'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(JSON.stringify({ok:true,data:{source:'FORMULA_PRICE_VERSIONS_V1',prices:{version:qaVersion,updatedAt:'2030-01-01T00:00:00Z'},publications:{version:qaPubVersion,updatedAt:'2030-01-01T00:00:00Z'}}}));}
 if(u.pathname==='/portal/admin-authority/prices/formula-monitor'&&req.method==='GET'){api++;res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify({ok:true,data:{source:'FORMULA_DRAFT_MONITOR_V1',asOf:'2030-07-01',items:[],monitors:{}}}));}
 if(u.pathname==='/portal/api/v1/admin/bootstrap'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(JSON.stringify({ok:true,data:{application_business_contract:'RONA_APPLICATION_BUSINESS_V2',applications:[]}}));}
 if(u.pathname.startsWith('/portal/'))throw Error('UNEXPECTED_BUSINESS_ROUTE '+u.pathname);
 res.writeHead(404);res.end();
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{}),headless:true,args:['--no-sandbox']});
try {
 for(const [width,height,lang] of [[1440,900,'ru'],[1024,768,'en'],[390,844,'zh']]){
  const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});const errors=[],requests=[];
  await page.addInitScript(()=>{class MockWebSocket{constructor(){this.readyState=1;setTimeout(()=>this.onopen?.(),0);}send(x){const m=JSON.parse(x);if(m.event==='phx_join')setTimeout(()=>this.onmessage?.({data:JSON.stringify({topic:m.topic,event:'phx_reply',ref:m.ref,payload:{status:'ok'}})}),0);}close(){this.readyState=3;}}window.WebSocket=MockWebSocket;});
  // Native monitor uses only its local public-reference fixture; external provider requests are blocked.
  await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());await page.routeWebSocket('**/*',ws=>ws.close());
  page.on('pageerror',e=>errors.push(String(e)));page.on('request',r=>{if(r.url().includes('/portal/')&&!r.isNavigationRequest())requests.push(r.url());});
  await page.goto(origin+'/portal/admin?page=prices&lang='+lang);
  await page.locator('.mid .term .plot').waitFor({state:'attached'});
  await page.evaluate(()=>document.fonts.ready);await page.locator('.price-unbound').filter({hasText:/Черновиков пока нет|No drafts yet|暂无草稿/}).waitFor();
  await checkMarketCarousel(page,{role:'admin',width,height,lang,dir:process.env.QA_SCREENSHOT_DIR});
  const a=await page.evaluate(()=>{const q=s=>document.querySelector(s),box=s=>{const r=q(s).getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};const probe=document.createElement('i');probe.style.cssText='position:absolute;visibility:hidden;pointer-events:none;padding-top:var(--portal-content-top)';document.body.append(probe);const portalTop=parseFloat(getComputedStyle(probe).paddingTop);probe.remove();return {
   state:document.body.dataset.state,held:document.body.classList.contains('held'),count:document.querySelectorAll('main button').length,
   enabled:document.querySelectorAll('main button:not(:disabled):not([data-market-slide])').length,all:document.querySelector('.rm-price-tile').innerText+document.querySelector('#C').innerText,
   l:box('#L'),c:box('#C'),n:box('#N'),plot:box('.plot'),fx:box('#fx'),overflow:document.documentElement.scrollWidth>innerWidth,
   pad:parseFloat(getComputedStyle(q('main')).paddingTop),margin:parseFloat(getComputedStyle(q('main')).marginTop),rem:parseFloat(getComputedStyle(document.body).getPropertyValue('--prices-rem')),ringBottom:parseFloat(getComputedStyle(document.body).getPropertyValue('--prices-ring-bottom')),portalTop,right:q('#R').childElementCount,
   marketCount:document.querySelectorAll('#R > .rona-native-monitor').length,oldMap:getComputedStyle(q('#bg')).display,oldVeil:getComputedStyle(q('.veil')).display,classes:['.via','.goods','.lands','.offers','.facts.terms','.term','.thead','.cmp','.plot'].every(s=>q(s))
  }});
  assert.equal(a.state,'setup');assert.equal(a.held,false);assert.equal(a.enabled,0);assert.ok(a.count>=10);assert.ok(a.classes);assert.equal(a.right,1);assert.equal(a.marketCount,1);assert.equal(a.oldMap,'none');assert.equal(a.oldVeil,'none');assert.equal(a.overflow,false);
  assert.match(a.all,/Черновиков пока нет|No drafts yet|暂无草稿/);assert.doesNotMatch(a.all,/\b\d{3,}\b|Завод [1-4]|DEMO-|QA-SOURCE/);assert.equal(await page.locator('#pins .pin').count(),0);
  if(width>900){assert.ok(a.l.top>=a.n.bottom&&Math.abs(a.l.top-a.c.top)<3,JSON.stringify(a));assert.ok(a.plot.width>100&&a.plot.height>100,JSON.stringify(a));}
  else {assert.ok(Number.isFinite(a.ringBottom)&&Number.isFinite(a.rem)&&Math.abs(a.pad)<=.75&&Math.abs(a.margin-4.6*a.rem)<=.75&&a.l.top>=Math.max(a.n.bottom+12,a.ringBottom-1),JSON.stringify(a));assert.ok(a.c.top>=a.l.bottom&&a.plot.height>100,JSON.stringify(a));assert.ok(a.fx.height>=height-2,JSON.stringify(a));}
  assert.deepEqual(errors,[]);const businessRequests=requests.filter(u=>!u.endsWith('/portal/market-native-v1'));assert.equal(businessRequests.length,2);assert.ok(businessRequests[0].endsWith('/portal/admin-authority/prices/versions'));assert.ok(businessRequests[1].endsWith('/portal/admin-authority/prices/formula-monitor'));assert.equal(requests.filter(u=>u.endsWith('/portal/market-native-v1')).length,1);
  if(process.env.QA_SCREENSHOT_DIR){mkdirSync(process.env.QA_SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:resolve(process.env.QA_SCREENSHOT_DIR,'prices-'+width+'.png')});}
  await page.locator('#N [data-go="apps"]').click();await page.locator('body[data-lens="apps"][data-admin-requests-native="true"][data-admin-requests-state="ready"]').waitFor();assert.equal(await page.locator('#S').count(),1);assert.equal(await page.locator('#L [data-i]').count(),0);assert.equal(await page.locator('#R').isVisible(),false);assert.equal(await page.locator('.hold,.offers,.term,.rona-native-monitor').count(),0);assert.equal(await page.locator('header.top #N').count(),1);assert.equal(requests.filter(u=>u.endsWith('/portal/api/v1/admin/bootstrap')).length,1);
  await page.locator('#N [data-go="prices"]').click();await page.locator('.term').waitFor({state:'attached'});await page.locator('.price-unbound').filter({hasText:/Черновиков пока нет|No drafts yet|暂无草稿/}).waitFor();assert.equal(await page.locator('main button:not(:disabled):not([data-market-slide])').count(),0);assert.equal(requests.filter(u=>!u.endsWith('/portal/market-native-v1')&&!u.endsWith('/portal/api/v1/admin/bootstrap')).length,2);assert.equal(requests.filter(u=>u.endsWith('/portal/api/v1/admin/bootstrap')).length,1);assert.equal(requests.filter(u=>u.endsWith('/portal/market-native-v1')).length,2);assert.deepEqual(errors,[]);
  await page.close();
  console.log('ADMIN_PRICES_CANONICAL_VISUAL_PASS',width,height,lang);
 }
 assert.equal(api,3);
} finally {await browser.close();await new Promise(r=>server.close(r));}
