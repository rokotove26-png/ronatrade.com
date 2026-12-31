import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
const A={client_id:'QA-A',contract_id:'CON-A',legal_name:'Synthetic A'};
const paths=[]; let suspended=false;
const send=(res,json,code=200)=>{res.writeHead(code,{'content-type':'application/json'});res.end(JSON.stringify(json));};
const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1');paths.push([req.method,u.pathname]);if(req.method!=='GET')return send(res,{ok:false},405);
 if(/^\/portal\/(admin|client|agent)$/.test(u.pathname)){res.writeHead(200,{'content-type':'text/html','content-security-policy':"default-src 'self' data: blob:;script-src 'self' 'unsafe-inline';style-src 'self' 'unsafe-inline';img-src 'self' data: blob:;connect-src 'self';font-src 'self' data:"});return res.end(await fs.readFile('dist'+u.pathname+'.html'));}
 if(u.pathname==='/portal/api/v1/client/bootstrap')return send(res,{ok:true,data:{contexts:[A],selected_context:A}});
 if(u.pathname==='/portal/api/v1/client/cooperation-status')return send(res,{ok:true,data:{client_id:A.client_id,contract_id:A.contract_id,suspended}});
 if(u.pathname==='/portal/api/v1/client/context')return send(res,{ok:true,data:{projection_contract:'ADMIN_CLIENT_SERVER_V1',contract:A,applications:[],deals:[],documents:[],payments:[],prices:[]}});
 if(u.pathname==='/portal/api/v1/agent/bootstrap')return send(res,{ok:true,data:{agentPersonId:'AGENT-QA',displayAlias:'Synthetic agent',directoryStatus:'READY',directoryClients:[]}});
 if(u.pathname==='/portal/api/v1/agent/cooperation-status')return send(res,{ok:true,data:{agent_person_id:'AGENT-QA',suspended}});
 if(u.pathname.startsWith('/assets/portal-ecosystem-v2/')&&!u.pathname.includes('..')){try{const file='dist'+u.pathname;res.writeHead(200,{'content-type':mime[path.extname(file)]||'application/octet-stream'});return res.end(await fs.readFile(file));}catch{}}
 return send(res,{ok:false},404);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const webgl=['1','reduce'].includes(process.env.QA_IDLE_WEBGL),reducedWebgl=process.env.QA_IDLE_WEBGL==='reduce';
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage',...(webgl?['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']:['--disable-webgl'])]});
async function until(p,fn,arg){const end=Date.now()+15000;while(Date.now()<end){if(await p.evaluate(fn,arg))return;await new Promise(r=>setTimeout(r,80));}throw Error('timed out waiting for real role state');}
const errors=[];const state=p=>p.evaluate(()=>window.RONA_IDLE.state.on);
const expectState=async(p,on)=>{assert.equal(await state(p),on);};
async function setup(role,viewport,touch=false){
 suspended=false;
 const p=await browser.newPage({viewport,hasTouch:touch,isMobile:touch,reducedMotion:webgl&&!reducedWebgl?'no-preference':'reduce'});p.on('pageerror',e=>errors.push(String(e)));
 await p.addInitScript(()=>{window.__idleBackdropDraws=0;window.__idleWebglDraws=0;const draw=WebGL2RenderingContext.prototype.drawArrays;WebGL2RenderingContext.prototype.drawArrays=function(...args){if(this.canvas.closest('.rona-idle'))window.__idleWebglDraws++;return draw.apply(this,args);};const clear=CanvasRenderingContext2D.prototype.clearRect;CanvasRenderingContext2D.prototype.clearRect=function(...args){if(this.canvas.id==='fx')window.__idleBackdropDraws++;return clear.apply(this,args);};});
 await p.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
 await p.clock.install();await p.goto(origin+'/portal/'+role+'?idle=1&lang='+(role==='agent'?'zh':role==='client'?'en':'ru'));
 await until(p,role=>!!window.RONA_IDLE&&(role==='admin'||document.body.dataset.cooperation==='active'),role);
 await p.waitForTimeout(300);
 await p.evaluate(()=>{window.__under=0;const b=document.createElement('button');b.id='qa-under';b.style.cssText='position:fixed;left:20px;bottom:15px;z-index:10000';b.textContent='Synthetic control';b.onclick=()=>window.__under++;document.body.append(b);});
 await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now()+1000)));
 // Actual elapsed inactivity must be independent of wall-clock rollover or a clock correction.
 const wall=await p.evaluate(()=>Date.now()),mono=await p.evaluate(()=>performance.now());
 await p.clock.setSystemTime(new Date(wall+86400000));
 await advance(p,1000);assert.ok(Math.abs((await p.evaluate(()=>performance.now())-mono)-1000)<2000,'monotonic clock did not jump by a day');await expectState(p,0);
 await p.clock.setSystemTime(new Date(wall-86400000));await advance(p,1000);await expectState(p,0);

 return p;
}
async function advance(p,ms){await p.clock.fastForward(ms);}
async function sleeping(p){
 // One genuine click on a synthetic test control anchors the inactivity clock.
 const b=await p.locator('#qa-under').boundingBox();await p.mouse.click(b.x+b.width/2,b.y+b.height/2);
 await advance(p,299000);await expectState(p,0);await advance(p,1000);await until(p,()=>window.RONA_IDLE.state.on===1);
 assert.equal(await p.locator('.rona-idle').count(),1);assert.equal(await p.evaluate(()=>RONA_IDLE.state.wait),300000);assert.equal(await p.evaluate(()=>document.body.dataset.ronaIdle),'on');
 assert.equal(await p.locator('.rona-idle').evaluate(e=>{const r=e.getBoundingClientRect();return r.width===innerWidth&&r.height===innerHeight;}),true);
 if(!webgl)assert.equal(await p.evaluate(()=>RONA_IDLE.state.broken),true);
}
try{
 if(webgl){
  const p=await setup('admin',{width:1440,height:900});await sleeping(p);
  await p.waitForTimeout(1200);await advance(p,9000);await p.waitForTimeout(150);
  assert.equal(await p.evaluate(()=>RONA_IDLE.state.broken),false,'WebGL must render rather than fall back');
  assert.equal(await p.locator('.rona-idle.ri-flat').count(),0);
  assert.ok(await p.locator('.rona-idle canvas').evaluate(c=>c.width>=600&&c.height>=400));
  if(reducedWebgl){
   await advance(p,5000);const before=await p.evaluate(()=>window.__idleWebglDraws),oldWidth=await p.locator('.rona-idle canvas').evaluate(c=>c.width);
   await p.setViewportSize({width:1320,height:840});await advance(p,500);
   assert.notEqual(await p.locator('.rona-idle canvas').evaluate(c=>c.width),oldWidth,'drawing buffer resized');
   assert.ok(await p.evaluate(()=>window.__idleWebglDraws)>before,'static reduced-motion WebGL repaints immediately on resize');
   await expectState(p,1);
  }
  if(process.env.SCREENSHOT_DIR){await fs.mkdir(process.env.SCREENSHOT_DIR,{recursive:true});await p.screenshot({path:process.env.SCREENSHOT_DIR+'/idle-webgl.png'});}
  await p.mouse.move(500,500);await p.mouse.move(540,540);await advance(p,2000);await expectState(p,0);await p.close();
 }else for(const [role,viewport,touch] of [['admin',{width:1440,height:900},false],['client',{width:1366,height:768},false],['agent',{width:390,height:844},true]]){
  const p=await setup(role,viewport,touch);const lens=await p.locator('body').getAttribute('data-lens');await sleeping(p);
  assert.match(await p.locator('.rona-idle').getAttribute('aria-label'),role==='admin'?/Кабинет ждёт/:role==='client'?/Your cabinet/:/系统正在等候/);
  const c=await p.evaluate(()=>window.__under),box=await p.locator('#qa-under').boundingBox();await p.mouse.click(box.x+box.width/2,box.y+box.height/2);
  assert.equal(await p.evaluate(()=>window.__under),c,'wake click must never activate underlying control');await advance(p,500);await expectState(p,0);assert.equal(await p.locator('body').getAttribute('data-lens'),lens);
  await sleeping(p);if(role==='admin'){await p.setViewportSize({width:1400,height:840});await advance(p,200);}
  const beforeEscape=await p.evaluate(()=>window.__idleBackdropDraws);await p.keyboard.press('Escape');await advance(p,500);await expectState(p,0);
  if(role==='admin')assert.ok(await p.evaluate(()=>window.__idleBackdropDraws)>beforeEscape,'reduced-motion backdrop repaints on Escape after idle resize');
  await sleeping(p);if(touch)await p.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);else{await p.mouse.move(300,300);await p.mouse.move(330,330);}await advance(p,500);await expectState(p,0);
  await sleeping(p);if(role==='admin'){await p.setViewportSize({width:1440,height:900});await advance(p,200);}
  const beforeAttention=await p.evaluate(()=>window.__idleBackdropDraws);
  if(role==='admin'){await p.evaluate(()=>{const n=document.createElement('div');n.setAttribute('role','alert');n.textContent='Synthetic important event';document.body.append(n);});}
  else {await p.evaluate(()=>{RONA_EVENT({id:'routine',sec:'deals',text:'Routine data update',read:true,act:false,hot:false});});await expectState(p,1);await p.evaluate(()=>{RONA_EVENT({id:'attention',sec:'deals',text:'Synthetic action required',read:false,act:true,hot:false});});}
  await expectState(p,0);if(role==='admin'){await advance(p,200);assert.ok(await p.evaluate(()=>window.__idleBackdropDraws)>beforeAttention,'reduced-motion backdrop repaints on attention after idle resize');}
  if(role!=='admin'){await sleeping(p);await p.evaluate(()=>RONA_EVENTS([{id:'attention',sec:'deals',text:'Synthetic action required',read:false,act:true,hot:false}]));await expectState(p,1);await p.evaluate(()=>RONA_IDLE.attention());}
  // Explicit hold during user work (even after five minutes) and new idle period after ending.
  await p.evaluate(()=>RONA_IDLE.hold(true));await advance(p,350000);await expectState(p,0);await p.evaluate(()=>RONA_IDLE.hold(false));await advance(p,299000);await expectState(p,0);
  if(role!=='admin'){await sleeping(p);suspended=true;await p.evaluate(()=>RONA_COOPERATION.check());await until(p,()=>document.body.dataset.cooperation==='suspended');await expectState(p,0);await advance(p,350000);await expectState(p,0);}
  assert.equal(await p.locator('.rona-idle').count(),0);
  console.log('IDLE_ROLE_PASS',role,viewport);await p.close();
 }
 assert.deepEqual(errors,[]);assert.ok(paths.every(([method])=>method==='GET'));console.log('RONA_IDLE_SCREEN_ALL_ROLES=PASS');
}finally{await browser.close();server.closeAllConnections();server.close();}
