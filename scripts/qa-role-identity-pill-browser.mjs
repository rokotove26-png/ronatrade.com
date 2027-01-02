import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
const edge=await fs.readFile('functions/portal/[[path]].js','utf8'),bridge=new Function(edge.slice(edge.indexOf('function impersonationReturnBridge('),edge.indexOf('async function requireRealClientContext('))+'\nreturn impersonationReturnBridge')();
const tab='44444444-4444-4444-8444-444444444444',longName='Synthetic authorized counterparty with a long full identity for precise responsive layout';
const names={client:longName+' client',agent:longName+' agent'},ctx={client_id:'QA-CLIENT',contract_id:'QA-CONTRACT',legal_name:names.client};
const seen=[];
const send=(res,json,code=200)=>{res.writeHead(code,{'content-type':'application/json'});res.end(JSON.stringify(json))};
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1');
 if(req.method!=='GET'){seen.push({method:req.method,path:u.pathname});return send(res,{ok:false},405);}
 if(['/portal/client','/portal/agent'].includes(u.pathname)){
  let html=await fs.readFile('dist'+u.pathname+'.html','utf8');
  if(u.searchParams.get('impSession')===tab)html=html.replace(/<head>/i,'<head>'+bridge(u.pathname.endsWith('/agent')?'agents':'companies',tab));
  res.setHeader('content-type','text/html');return res.end(html);
 }
 if(u.pathname.startsWith('/portal/api/v1/')){
  seen.push({method:req.method,path:u.pathname,imp:req.headers['x-rona-impersonation-tab']});
  if(u.pathname.endsWith('/client/bootstrap'))return send(res,{ok:true,data:{contexts:[ctx],selected_context:ctx}});
  if(u.pathname.endsWith('/client/cooperation-status'))return send(res,{ok:true,data:{client_id:ctx.client_id,contract_id:ctx.contract_id,suspended:false}});
  if(u.pathname.endsWith('/client/context'))return send(res,{ok:true,data:{projection_contract:'ADMIN_CLIENT_SERVER_V1',contract:ctx,applications:[],deals:[],documents:[],payments:[],prices:[]}});
  if(u.pathname.endsWith('/agent/bootstrap'))return send(res,{ok:true,data:{agentPersonId:'QA-AGENT',displayAlias:names.agent,directoryStatus:'READY',directoryClients:[]}});
  if(u.pathname.endsWith('/agent/cooperation-status'))return send(res,{ok:true,data:{agent_person_id:'QA-AGENT',suspended:false}});
  if(u.pathname.endsWith('/published-prices-versions'))return send(res,{ok:true,data:{publications:1,assets:1}});
  if(u.pathname.endsWith('/published-prices-monitor'))return send(res,{ok:true,data:{source:'FORMULA_PRICE_PUBLISHED_MONITOR_V1',asOf:'2030-01-01',publishedAt:null,items:[],versions:{publications:1,assets:1}}});
  return send(res,{ok:false},404);
 }
 if(u.pathname.startsWith('/assets/portal-ecosystem-v2/')&&!u.pathname.includes('..')){try{const file='dist'+u.pathname,types={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.woff2':'font/woff2'};res.setHeader('content-type',types[path.extname(file)]||'application/octet-stream');return res.end(await fs.readFile(file));}catch{}}
 return send(res,{ok:false},404);
});await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--disable-dev-shm-usage','--disable-webgl','--no-sandbox']});
const errors=[];
const lenses={client:['mon','prices','apps','msgs','stats','news','firms'],agent:['mon','people','prices','econ','reward','stats','news','msgs']};
async function nativeGo(p,k){await p.waitForFunction(()=>window.RONA_MONITOR_NAV_V1?.mounted?.settled);for(let turn=0;turn<15&&!await p.locator('#N [data-go='+k+'].c').count();turn++){await p.locator('.nav9 [data-roll="1"]').click();await p.waitForFunction(()=>window.RONA_MONITOR_NAV_V1.mounted.settled);}await p.locator('#N [data-go='+k+'].c').click();await p.waitForFunction(k=>document.body.dataset.lens===k,k);}
async function previewHeaderReachability(page){
 const header=page.locator('.top');await header.evaluate(e=>{e.scrollLeft=0;document.activeElement?.blur();});
 const focus=()=>page.evaluate(()=>{const e=document.activeElement,r=e.getBoundingClientRect();return {id:e.id,language:e.matches('.tongue>button'),visible:r.left>=-1&&r.right<=innerWidth+1&&r.width>0,doc:document.documentElement.scrollLeft}});
 await page.locator('#back').focus();let f=await focus();assert.equal(f.id,'back');assert.ok(f.visible&&f.doc===0);
 for(const id of ['language','ronaReturnAdmin','exit']){await page.keyboard.press('Tab');f=await focus();assert.ok((id==='language'?f.language:f.id===id)&&f.visible&&f.doc===0,JSON.stringify(f));}
 await header.evaluate(e=>{e.scrollLeft=0;document.activeElement?.blur();});const cdp=await page.context().newCDPSession(page);try{await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:250,y:8}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:160,y:8}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:70,y:8}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForFunction(()=>document.querySelector('.top').scrollLeft>0&&document.documentElement.scrollLeft===0);}finally{await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});await cdp.detach();}
 await header.evaluate(e=>{e.scrollLeft=0;e.scrollTop=0;});console.log('NARROW_PREVIEW_HEADER_KEYBOARD_TOUCH_PASS');
}
async function geometry(page,role,view,preview,lens){
 await page.mouse.move(0,0);await page.evaluate(()=>window.scrollTo(0,0));
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 await page.waitForFunction(()=>parseFloat(document.body.style.getPropertyValue('--portal-identity-min-top'))>0);
 const proof=await page.evaluate(()=>{
  const rect=s=>document.querySelector(s).getBoundingClientRect(),pill=rect('body>.firm'),nav=rect('#N'),who=rect('.top .who'),logo=rect('.top .logo'),main=document.querySelector('main'),style=getComputedStyle(main),xs=[...main.children].filter(x=>x.firstElementChild&&x.getClientRects().length).map(x=>x.getBoundingClientRect().top);
  const overlaps=(a,b)=>a.left<b.right&&a.right>b.left;
  const nativeEmptyMarket=innerWidth<=900&&document.body.dataset.lens==='prices'&&document.body.dataset.pricesSourceHeader==='true'&&document.body.dataset.state==='price-native-empty';const edge=nativeEmptyMarket?rect('.top').bottom:Math.max(who.bottom,overlaps(pill,nav)?nav.bottom:0,overlaps(pill,logo)?logo.bottom:0);
  // Price/other mobile canvas sections reserve additional logical drawing room;
  // measure the CSS logical section edge before that extra canvas reservation.
  const probe=document.createElement('div');probe.style.cssText='position:fixed;visibility:hidden;pointer-events:none;width:0;height:var(--portal-content-top)';document.body.append(probe);const logical=probe.getBoundingClientRect().height;probe.remove();
  const actualSection=main.getBoundingClientRect().top+parseFloat(style.paddingTop);
  const boundary=nativeEmptyMarket?actualSection:innerWidth>900?Math.max(actualSection,xs.length?Math.min(...xs):actualSection):logical;
  const key=document.querySelector('body>.firm'),span=key.querySelector('#firm');
  return {top:pill.top,bottom:pill.bottom,left:pill.left,right:pill.right,edge,boundary,upper:pill.top-edge,lower:boundary-pill.bottom,hit:document.elementFromPoint(pill.left+pill.width/2,pill.top+pill.height/2)?.closest('body>.firm')===key,headerRight:who.right,overflow:document.documentElement.scrollWidth>innerWidth+1,height:pill.height,width:pill.width,label:span.textContent,title:key.title,action:key.dataset.go,position:getComputedStyle(key).position,actualSection,headerChildren:[...document.querySelector('.top .who').children].map(e=>[e.id,String(e.className),e.textContent.trim().slice(0,40),e.getBoundingClientRect().width,e.getBoundingClientRect().right,getComputedStyle(e).paddingInlineStart,getComputedStyle(e).paddingInlineEnd]),headerLayout:document.body.dataset.topNavLayout};
 });
 assert.ok(proof.upper>=7&&proof.lower>=7&&Math.abs(proof.upper-proof.lower)<=1.5,JSON.stringify({role,view,preview,lens,proof}));
 assert.ok(proof.hit&&proof.right<=view.width-8&&proof.left>=8&&!proof.overflow&&proof.position==='fixed',JSON.stringify({role,view,preview,lens,proof}));
 if(view.width<=900){assert.equal(proof.headerLayout,'stacked');assert.ok(proof.actualSection>=proof.bottom-1,JSON.stringify({role,view,preview,lens,proof}));}else if(view.width>=1366)assert.equal(proof.headerLayout,'inline',JSON.stringify({role,view,preview,lens,proof}));
 assert.equal(proof.label,names[role]);assert.equal(proof.title,names[role]);assert.equal(proof.action,role==='client'?'firms':'me');
 return proof;
}
try{
 for(const role of Object.keys(lenses).filter(r=>!process.env.QA_ROLE_IDENTITY_ROLE||r===process.env.QA_ROLE_IDENTITY_ROLE))for(const view of [{width:1440,height:900},{width:1366,height:768},{width:390,height:844}].filter(v=>!process.env.QA_ROLE_IDENTITY_WIDTH||String(v.width)===process.env.QA_ROLE_IDENTITY_WIDTH))for(const preview of [false,true]){
  const page=await browser.newPage({viewport:view,reducedMotion:'reduce'});page.on('pageerror',e=>errors.push(String(e)));
  await page.routeWebSocket('**/*',ws=>ws.close());await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await page.goto(origin+'/portal/'+role+(preview?'?impSession='+tab+'&lang='+(process.env.QA_IDENTITY_LANG||'ru'):'?lang='+(process.env.QA_IDENTITY_LANG||'ru')),{waitUntil:'domcontentloaded'});
  await page.locator('body[data-cooperation=active]').waitFor();await page.locator('#firm').filter({hasText:names[role]}).waitFor({state:'attached'});await page.evaluate(()=>document.fonts.ready);
  assert.equal(await page.locator('#ronaReturnAdmin').count(),preview?1:0);if(preview){assert.equal(await page.locator('#ronaReturnAdmin').textContent(),({ru:'Админ',en:'Admin',zh:'管理'}[process.env.QA_IDENTITY_LANG||'ru']));assert.ok(await page.locator('#ronaReturnAdmin').getAttribute('aria-label'));}
  let min=Infinity,max=0;
  for(const lens of lenses[role]){
   if(await page.locator('body').getAttribute('data-lens')!==lens)await nativeGo(page,lens);
   if(lens==='mon'){await page.locator('body[data-monitoring-native=true]').waitFor();assert.equal(await page.locator('body>.firm:visible').count(),0,'only Monitor intentionally hides duplicate identity');assert.equal(await page.locator('#firm').textContent(),names[role]);assert.equal(await page.evaluate(()=>{const n=document.querySelector('body>.firm');n?.focus();return document.activeElement===n;}),false);continue;}
   if(role==='client'&&lens==='apps'){const identity=page.locator('.top>#O.mine');await identity.waitFor({state:'attached'});assert.equal(await identity.locator('#firm').textContent(),names[role]);assert.equal(await identity.getAttribute('title'),names[role]);assert.equal(await identity.getAttribute('data-go'),'firms');if(view.width>900){assert.equal(await identity.isVisible(),true);const proof=await identity.evaluate(e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,hit:e.contains(document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2)),overflow:document.documentElement.scrollWidth>innerWidth};});assert.ok(proof.left>=0&&proof.right<=view.width&&proof.hit&&!proof.overflow,JSON.stringify(proof));await identity.click();await page.locator('body[data-lens=firms]').waitFor();await nativeGo(page,'apps');}else assert.equal(await identity.isVisible(),false,'original native Requests mobile identity source is hidden');assert.ok(await page.evaluate(()=>window.RONA_CLIENT_CONTEXT.getCurrentContext()),'native identity layout must not discard selected company');continue;}
   const proof=await geometry(page,role,view,preview,lens);if(lens==='prices'&&preview&&view.width<=390)await previewHeaderReachability(page);min=Math.min(min,proof.upper,proof.lower);max=Math.max(max,Math.abs(proof.upper-proof.lower));
   if(lens==='prices'&&process.env.SCREENSHOT_DIR){await fs.mkdir(process.env.SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:path.join(process.env.SCREENSHOT_DIR,role+'-'+view.width+'-'+preview+'.png'),animations:'disabled'});}
  }
  await page.locator('body>.firm').click();await page.locator('body[data-lens="'+(role==='client'?'firms':'me')+'"]').waitFor();
  await geometry(page,role,view,preview,role==='client'?'firms':'me');if(role==='agent'&&view.width<=900){const pass=await page.locator('.passes').evaluate(e=>{const r=e.getBoundingClientRect(),card=e.querySelector('.pass').getBoundingClientRect(),old=e.scrollLeft;e.scrollLeft=e.scrollWidth;const end=e.scrollLeft;e.scrollLeft=old;return {width:r.width,card:card.width,scrollWidth:e.scrollWidth,end,overflow:document.documentElement.scrollWidth>innerWidth+1}});assert.ok(pass.card===652&&pass.scrollWidth>pass.width&&pass.end>0&&!pass.overflow,JSON.stringify(pass));console.log('AGENT_PASSPORT_SCROLL_EXACT',JSON.stringify(pass));}
  console.log('ROLE_IDENTITY_PILL_EXACT_GAP_PASS',role,view.width,view.height,preview?'preview':'normal',lenses[role].length+1,'minimum gap',min.toFixed(2),'maximum asymmetry',max.toFixed(2));
  await page.close();
 }
 assert.deepEqual(errors,[]);assert.ok(seen.length>0&&seen.every(x=>x.method==='GET'));assert.ok(seen.some(x=>x.imp===tab));console.log('ROLE_IDENTITY_PILL_AUTHORITY_AND_NO_MUTATION_PASS');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
