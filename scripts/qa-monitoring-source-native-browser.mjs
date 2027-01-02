import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const reference=process.env.QA_MONITOR_ORIGINAL;
if(!reference)throw Error('QA_MONITOR_ORIGINAL must point to local approved reference');
const native=path.resolve('portal-src/ecosystem-v2/assets/monitoring-native-v1');
const mimes={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.woff2':'font/woff2'};
const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'),[kind,role,...parts]=u.pathname.split('/').filter(Boolean);
 if(!['original','native'].includes(kind)||!['admin','client','agent'].includes(role)||parts.some(p=>p==='..'))throw Error('path');
 let f=path.join(reference,role,...parts),body;
 if(kind==='native'&&parts.join('/')==='monitoring.html'){
  body=(await fs.readFile(f,'utf8')).replace('assets/mon.js','assets/mon-native.js').replace('</body>',`<script>window.MON_TEST=RONA_MONITORING_NATIVE_V1.mount({data:window.MN_DEMO,mode:new URLSearchParams(location.search).get('demo')||'full',assetDir:'assets/',canAction:()=>true,onAction:async a=>a.action==='draft'?{draft:structuredClone(window.MN_DEMO.drafts.find(d=>d.req===a.requestId))}:null});</script></body>`);
 }else if(kind==='native'&&parts[0]==='assets'&&parts[1]==='mon-native.js'){f=path.join(native,'mon-native.js');body=(await fs.readFile(f,'utf8')).replace("window.RONA_MONITOR_WORLD?.","window.RONA_WORLD?.");}
 else body=await fs.readFile(f);
 res.writeHead(200,{'content-type':mimes[path.extname(f)]||'application/octet-stream'});res.end(body);
 }catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
const SHA_MODE=process.env.QA_MONITOR_MOTION==='1';
const selectors=['#L','#R','#V','#B','#E','#L .head','#L .tot','#L .list','#R .body','#B .views','#Q','#M:not([hidden]) .sheet','#M:not([hidden]) .two','#M:not([hidden]) .fs','#M:not([hidden]) .fx'];
const collect=page=>page.evaluate(sel=>Object.fromEntries(sel.map(s=>{const n=document.querySelector(s);if(!n||n.hidden)return [s,null];const r=n.getBoundingClientRect(),c=getComputedStyle(n);return [s,[r.x,r.y,r.width,r.height,c.fontSize,c.color,c.backgroundImage,c.padding,c.gap,c.borderRadius]];})),selectors);
try{for(const role of (process.env.QA_MONITOR_ROLES||'admin,client,agent').split(','))for(const width of (process.env.QA_MONITOR_WIDTHS||'1920,1366,390').split(',').map(Number)){
 const context=await browser.newContext({viewport:{width,height:width>900?900:844},reducedMotion:SHA_MODE?'no-preference':'reduce'});await context.route('**/*',r=>new URL(r.request().url()).origin===origin&&r.request().method()==='GET'?r.continue():r.abort());
 if(SHA_MODE){
  // One actual GPU scene at a time, to avoid competing software-renderer contexts.
  const metrics=[];
  for(const [kind,key] of [['original','RONA_MON'],['native','MON_TEST']]){
   const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
   await page.goto(`${origin}/${kind}/${role}/monitoring.html?demo=full`,{waitUntil:'domcontentloaded'});
   await page.waitForFunction(k=>window[k]?.O&&document.querySelector('#O').classList.contains('on'),key,{timeout:45000,polling:250});
   const first=await page.locator('#O').screenshot({timeout:45000});await page.waitForTimeout(500);const second=await page.locator('#O').screenshot({timeout:45000});assert.notDeepEqual(first,second,'native radar animation must change actual rendered frames');
   await page.waitForFunction(k=>window[k]?.G,key,{timeout:45000,polling:250});await page.locator('#L .list [data-i]').first().click({timeout:45000});
   await page.waitForFunction(k=>window[k]?.G&&document.querySelector('#G').classList.contains('on'),key,{timeout:45000,polling:250});
   const camera=await page.evaluate(k=>{const c=window[k].G.cam;return {x:c.x,z:c.z,d:c.d,p:c.p,y:c.y};},key);assert.ok(Object.values(camera).every(Number.isFinite));
   const a=await page.locator('#G').screenshot({timeout:45000});await page.waitForTimeout(500);const b=await page.locator('#G').screenshot({timeout:45000});assert.notDeepEqual(a,b,'native world must change actual rendered frames');assert.deepEqual(errors,[]);
   metrics.push({kind,camera});await page.close();console.log('MON_SOURCE_MOTION_PASS',role,width,kind);
  }
  await context.close();continue;
 }
 const a=await context.newPage(),b=await context.newPage(),errors=[];for(const p of [a,b])p.on('pageerror',e=>errors.push(String(e)));
 for(const mode of (SHA_MODE?['full']:['full','none','load','error'])){
  for(const [p,k] of [[a,'original'],[b,'native']]){await p.goto(`${origin}/${k}/${role}/monitoring.html?demo=${mode}`);await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(100);}
  assert.deepEqual(await collect(a),await collect(b),role+' '+width+' '+mode);
  if(SHA_MODE&&mode==='full'){for(const [page,key] of [[a,'RONA_MON'],[b,'MON_TEST']]){await page.waitForFunction(k=>window[k]?.O&&window[k]?.rest,key,{timeout:30000});const scene=await page.locator('#O').screenshot();await page.waitForTimeout(300);const next=await page.locator('#O').screenshot();assert.notDeepEqual(scene,next,'native radar must animate');}}
  if(mode==='full'){await a.locator('#L .list [data-i]').first().click();await b.locator('#L .list [data-i]').first().click();assert.deepEqual(await collect(a),await collect(b),role+' '+width+' selected');
  if(SHA_MODE){for(const [page,key] of [[a,'RONA_MON'],[b,'MON_TEST']]){await page.waitForFunction(k=>window[k]?.G&&window[k]?.rest,key,{timeout:30000});const c=await page.evaluate(k=>{const a=window[k].G.cam;return{x:a.x,z:a.z,d:a.d,p:a.p,y:a.y};},key);assert.ok(Object.values(c).every(Number.isFinite));const first=await page.locator('#G').screenshot();await page.waitForTimeout(300);const second=await page.locator('#G').screenshot();assert.notDeepEqual(first,second,'native world must animate');}}for(const tab of role==='agent'?['docs','terms']:['pay','docs','terms']){await a.locator('[data-tab='+tab+']').click();await b.locator('[data-tab='+tab+']').click();assert.deepEqual(await collect(a),await collect(b),role+' '+width+' '+tab);}
  if(role==='admin'){for(const page of [a,b])await page.locator('#L [data-do=all]').click();if(await a.locator('#L [data-do=draft]').count()){for(const page of [a,b]){await page.locator('#L [data-do=draft]').first().click();await page.locator('#M:not([hidden]) .sheet').waitFor();}assert.deepEqual(await collect(a),await collect(b),role+' '+width+' exact draft');}}
 }
 }
 assert.deepEqual(errors,[]);await context.close();console.log('MON_SOURCE_GEOMETRY_PASS',role,width);
}}finally{await browser.close();await new Promise(r=>server.close(r));}
