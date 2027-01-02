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
 if(u.pathname==='/portal/api/session/authority'){const role=req.headers.referer?.includes('/portal/agent')?'agent':'client';seen.push({method:req.method,path:u.pathname,imp:req.headers['x-rona-impersonation-tab']});return send(res,{ok:true,authority:'PORTAL_SESSION_AUTHORITY_V1',session:{state:'ACTIVE'},user:{roles:[role.toUpperCase()],display_name:names[role]}});}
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
 await header.evaluate(e=>{e.scrollLeft=0;document.activeElement?.blur();});const shouldScroll=await header.evaluate(e=>e.scrollWidth>e.clientWidth),cdp=await page.context().newCDPSession(page);try{await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:250,y:8}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:160,y:8}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:70,y:8}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});if(shouldScroll)await page.waitForFunction(()=>document.querySelector('.top').scrollLeft>0&&document.documentElement.scrollLeft===0);else assert.equal(await page.evaluate(()=>document.documentElement.scrollLeft),0);}finally{await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});await cdp.detach();}
 await header.evaluate(e=>{e.scrollLeft=0;e.scrollTop=0;});console.log('NARROW_PREVIEW_HEADER_KEYBOARD_TOUCH_PASS');
}
async function geometry(page,role,view,preview,lens){
 await page.mouse.move(0,0);await page.evaluate(()=>window.scrollTo(0,0));await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const key=page.locator('.me9 .me');await key.waitFor();await page.waitForFunction(n=>document.querySelector('.me9 .me b')?.textContent===n,names[role]);
 const proof=await key.evaluate(e=>{const r=e.getBoundingClientRect(),tab=e.parentNode.getBoundingClientRect(),nav=document.querySelector('#N').getBoundingClientRect(),label=e.querySelector('b'),b=label.getBoundingClientRect(),s=getComputedStyle(label),main=document.querySelector('main'),m=main.getBoundingClientRect(),ms=getComputedStyle(main);return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,tabTop:tab.top,tabBottom:tab.bottom,tabLeft:tab.left,tabRight:tab.right,navTop:nav.top,navBottom:nav.bottom,headerBottom:document.querySelector('.top').getBoundingClientRect().bottom,label:label.textContent,title:e.title,ellipsis:s.textOverflow,labelLeft:b.left,labelRight:b.right,overflow:document.documentElement.scrollWidth>innerWidth+1,contentTop:m.top+parseFloat(ms.paddingTop),height:tab.height,headerLayout:document.body.dataset.topNavLayout};});
 const detail=JSON.stringify({role,view,preview,lens,proof});assert.equal(proof.label,names[role],detail);assert.equal(proof.title,names[role],detail);assert.equal(proof.ellipsis,'ellipsis',detail);assert.ok(proof.left>=-1&&proof.right<=view.width+1&&proof.labelLeft>=proof.left-1&&proof.labelRight<=proof.right+1&&!proof.overflow,detail);assert.ok(Math.abs(proof.tabBottom-proof.navTop)<1&&proof.contentTop>=Math.max(proof.navBottom,proof.headerBottom)-2,detail);
 assert.equal(await page.locator('body>.firm:visible,.top>#O.mine:visible').count(),0,'no duplicate old identity pill');await key.click();await page.locator('.mep:not([hidden])').waitFor();assert.ok((await page.locator('.mep dl').innerText()).includes(names[role]));assert.equal(await page.locator('.mep [data-profile]').count(),role==='agent'?1:0);await page.keyboard.press('Escape');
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
   if(lens==='mon')await page.locator('body[data-monitoring-native=true]').waitFor();
   if(role==='client'&&lens==='apps'){const identity=page.locator('.top>#O.mine');await identity.waitFor({state:'attached'});assert.equal(await identity.locator('#firm').textContent(),names[role]);assert.equal(await identity.getAttribute('title'),names[role]);assert.equal(await identity.getAttribute('data-go'),'firms');assert.equal(await identity.isVisible(),false,'duplicate source company control is replaced by common label');assert.ok(await page.evaluate(()=>window.RONA_CLIENT_CONTEXT.getCurrentContext()),'native identity layout must not discard selected company');}
   const proof=await geometry(page,role,view,preview,lens);if(lens==='prices'&&preview&&view.width<=390)await previewHeaderReachability(page);min=Math.min(min,proof.height);max=Math.max(max,proof.height);
   if(lens==='prices'&&process.env.SCREENSHOT_DIR){await fs.mkdir(process.env.SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:path.join(process.env.SCREENSHOT_DIR,role+'-'+view.width+'-'+preview+'.png'),animations:'disabled'});}
  }
  if(role==='client')await nativeGo(page,'firms');else{await page.locator('.me9 .me').click();await page.locator('.mep [data-profile]').click();}await page.locator('body[data-lens="'+(role==='client'?'firms':'me')+'"]').waitFor();
  await geometry(page,role,view,preview,role==='client'?'firms':'me');if(role==='agent'&&view.width<=900){const pass=await page.locator('.passes').evaluate(e=>{const r=e.getBoundingClientRect(),card=e.querySelector('.pass').getBoundingClientRect(),old=e.scrollLeft;e.scrollLeft=e.scrollWidth;const end=e.scrollLeft;e.scrollLeft=old;return {width:r.width,card:card.width,scrollWidth:e.scrollWidth,end,overflow:document.documentElement.scrollWidth>innerWidth+1}});assert.ok(pass.card===652&&pass.scrollWidth>pass.width&&pass.end>0&&!pass.overflow,JSON.stringify(pass));console.log('AGENT_PASSPORT_SCROLL_EXACT',JSON.stringify(pass));}
  console.log('ROLE_IDENTITY_COMMON_TAB_EXACT_PASS',role,view.width,view.height,preview?'preview':'normal',lenses[role].length+1,'minimum tab height',min.toFixed(2),'maximum tab height',max.toFixed(2));
  await page.close();
 }
 assert.deepEqual(errors,[]);assert.ok(seen.length>0&&seen.every(x=>x.method==='GET'));assert.ok(seen.some(x=>x.imp===tab));console.log('ROLE_IDENTITY_PILL_AUTHORITY_AND_NO_MUTATION_PASS');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
