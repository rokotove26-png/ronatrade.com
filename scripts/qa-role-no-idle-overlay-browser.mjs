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
const reduced=process.env.QA_NO_IDLE_REDUCED_MOTION==='1';
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-webgl']});
async function until(p,fn,arg){const end=Date.now()+15000;while(Date.now()<end){if(await p.evaluate(fn,arg))return;await new Promise(r=>setTimeout(r,80));}throw Error('timed out waiting for real role state');}
const errors=[];
async function assertNoOverlay(p){assert.equal(await p.evaluate(()=>!window.RONA_IDLE&&!window.RONA_IDLE_LOGO&&!document.body.dataset.ronaIdle&&!document.querySelector('.rona-idle')),true);}
async function setup(role,viewport,touch=false){
 suspended=false;
 const p=await browser.newPage({viewport,hasTouch:touch,isMobile:touch,reducedMotion:reduced?'reduce':'no-preference'});p.on('pageerror',e=>errors.push(String(e)));
 await p.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
 await p.clock.install();await p.goto(origin+'/portal/'+role+'?idle=1&lang='+(role==='agent'?'zh':role==='client'?'en':'ru'));
 await until(p,role=>document.body.dataset.lens&&(role==='admin'||document.body.dataset.cooperation==='active'),role);
 await p.waitForTimeout(300);
 await p.evaluate(()=>{window.__under=0;const b=document.createElement('button');b.id='qa-under';b.style.cssText='position:fixed;left:20px;bottom:15px;z-index:10000';b.textContent='Synthetic control';b.onclick=()=>window.__under++;document.body.append(b);});
 await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now()+1000)));
 return p;
}
const advance=(p,ms)=>p.clock.fastForward(ms);
// A virtual jump can cross a scheduled fetch and its timeout together.
// Resolve the real scoped status through the normal check, never force state.
async function settledCooperation(p,want){
 for(let retry=0;retry<5;retry++){
  if(await p.evaluate(()=>document.body.dataset.cooperation)===want)return;
  await p.evaluate(()=>RONA_COOPERATION.check());await new Promise(r=>setTimeout(r,80));
 }
 assert.equal(await p.evaluate(()=>document.body.dataset.cooperation),want);
}
const ensureActive=(p,role)=>role==='admin'?Promise.resolve():settledCooperation(p,'active');
try{
 for(const [role,viewport,touch] of [['admin',{width:1440,height:900},false],['client',{width:1366,height:768},false],['agent',{width:390,height:844},true]]){
  const p=await setup(role,viewport,touch);const lens=await p.locator('body').getAttribute('data-lens');
  const click=async()=>{const r=await p.locator('#qa-under').boundingBox();if(touch)await p.touchscreen.tap(r.x+r.width/2,r.y+r.height/2);else await p.mouse.click(r.x+r.width/2,r.y+r.height/2);};
  // Cross the old boundary without input: nothing activates and the first click
  // must reach the intended control, not be consumed by an invisible overlay.
  await assertNoOverlay(p);await advance(p,299000);await assertNoOverlay(p);await advance(p,11000);await assertNoOverlay(p);await ensureActive(p,role);
  assert.equal(await p.locator('body').getAttribute('data-lens'),lens);const n=await p.evaluate(()=>window.__under);await click();assert.equal(await p.evaluate(()=>window.__under),n+1);
  await advance(p,650000);await assertNoOverlay(p);await ensureActive(p,role);if(!touch)await p.mouse.move(350,350);await p.locator('#qa-under').focus();await p.keyboard.press('Enter');assert.equal(await p.evaluate(()=>window.__under),n+2);
  await p.setViewportSize({width:viewport.width-16,height:viewport.height-10});await advance(p,500);await assertNoOverlay(p);assert.equal(await p.locator('body').getAttribute('data-lens'),lens);
  // Real signals still produce action badges and can clear them after delivery.
  if(role!=='admin'){
   await p.evaluate(()=>RONA_EVENT({id:'routine',sec:'deals',text:'Routine data update',read:true,act:false,hot:false}));await assertNoOverlay(p);
   await p.evaluate(()=>RONA_EVENT({id:'attention',sec:'deals',text:'Synthetic action required',read:false,act:true,hot:true}));
   assert.equal(await p.locator('#N [data-go="deals"] .bd.act.hot').count(),1);await assertNoOverlay(p);
   await p.evaluate(()=>RONA_EVENTS([{id:'attention',sec:'deals',text:'Synthetic action required',read:false,act:true,hot:true}]));assert.equal(await p.locator('#N [data-go="deals"] .bd.act.hot').count(),1);
   await p.evaluate(()=>RONA_EVENT_DONE('attention'));assert.equal(await p.locator('#N [data-go="deals"] .bd').count(),0);
   // Visual deletion must not affect the actual cooperation restriction.
   suspended=true;await settledCooperation(p,'suspended');
   assert.equal(await p.locator('#cooperation-lock').isVisible(),true);assert.equal(await p.locator('#cooperation-lock').getAttribute('aria-label'),'EXCOMMUNICADO');assert.equal(await p.locator('#qa-under').evaluate(e=>e.inert),true);
   await advance(p,350000);await assertNoOverlay(p);await settledCooperation(p,'suspended');assert.equal(await p.locator('#cooperation-lock').isVisible(),true);
   suspended=false;await settledCooperation(p,'active');assert.equal(await p.locator('#cooperation-lock').isVisible(),false);await click();assert.equal(await p.evaluate(()=>window.__under),n+3);
  }
  await assertNoOverlay(p);console.log('NO_IDLE_VISUAL_ROLE_PASS',role,viewport,reduced?'reduced-motion':'normal-motion');await p.close();
 }
 assert.deepEqual(errors,[]);assert.ok(paths.every(([method])=>method==='GET'));assert.ok(paths.every(([,url])=>!url.includes('rona-idle')));console.log('RONA_NO_IDLE_OVERLAY_ALL_ROLES=PASS');
}finally{await browser.close();server.closeAllConnections();server.close();}
