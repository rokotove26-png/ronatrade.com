import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,existsSync,statSync,createReadStream} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
// All fixtures are synthetic, local and never use production authentication or records.
const roots=resolve('dist/assets/portal-ecosystem-v2'),prefix='/assets/portal-ecosystem-v2/';
const html=readFileSync('dist/portal/admin.html','utf8'),csp=readFileSync('functions/portal/admin.js','utf8').match(/const ADMIN_CSP="([^"]+)"/)?.[1];assert.ok(csp);
const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.woff':'font/woff','.woff2':'font/woff2','.json':'application/json','.wasm':'application/wasm'};
const names=['Горный поток Демо','Орион Демо','ALTAIR DEMO','BLUE LAGOON DEMO','SILK ROUTE DEMO LOGISTICS LLC','VLAD DEMO'];
const clients=names.map((legal_name,i)=>({client_id:'QA-C'+(i+1),legal_name,lifecycle_state:'ACTIVE',registration_country:i===5?'ZZ':'KG',profile:[2,3,4].includes(i)?{logoAvailable:true}:{},agents:[],contracts:[],deals:[],applications:[],users:[]}));
const agents=names.slice(0,3).concat('Zulu Agent Risk').map((name,i)=>({id:'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),agent_id:'QA-A'+(i+1),name,kind:'INDIVIDUAL',country:i===3?'ZZ':'KG',signed:true,profile_revision:'test',clients:[],profile:{},kyc_state:'PASSED'}));
const draftClient={...clients[0],client_id:'QA-DRAFT',legal_name:'Draft company',lifecycle_state:'DRAFT'};const riskAgentId=agents.at(-1).id;const draftAgent={...agents[0],id:'00000000-0000-4000-8000-000000000099',agent_id:'QA-DRAFT-AGENT',name:'Draft agent',signed:false};
const now=new Date().toISOString(),stale=new Date(Date.now()-48*3600000).toISOString();let phase='mixed',riskReads=0;
const finding={kind:'ENFORCEMENT',label:'Synthetic verified public-list match',sourceUrl:'https://example.com/public-list?private=not-shown#fragment',observedAt:now};
function riskProjection(){const items=[...clients.filter(c=>c.lifecycle_state==='ACTIVE').map(c=>({kind:'client',id:c.client_id,status:'CLEAR',checkedAt:now,findings:[]})),...agents.filter(a=>a.signed===true).map(a=>({kind:'agent',id:a.id,status:'CLEAR',checkedAt:now,findings:[]}))];const cRisk=items.find(x=>x.id==='QA-C6'),aRisk=items.find(x=>x.id===riskAgentId);if(phase==='mixed'||phase==='both'||phase==='retained'){Object.assign(cRisk,{status:'RISK',findings:[finding]});}if(phase==='retained'){cRisk.checkedAt=stale;cRisk.findings=[{...finding,observedAt:stale}];}if(phase==='both')Object.assign(aRisk,{status:'RISK',findings:[finding]});if(phase==='incomplete'){items[0].checkedAt=stale;items[1].status='INCOMPLETE';items.pop();}if(phase==='drafts'){items.push({kind:'client',id:draftClient.client_id,status:'INCOMPLETE',checkedAt:null,findings:[]},{kind:'agent',id:draftAgent.id,status:'PENDING',checkedAt:null,findings:[]});}return {checkedAt:now,companies:{status:phase==='mixed'||phase==='both'||phase==='retained'?'RISK':phase==='incomplete'||phase==='drafts'?'INCOMPLETE':'CLEAR',checkedAt:phase==='retained'?stale:phase==='drafts'?null:now},agents:{status:phase==='both'?'RISK':phase==='incomplete'||phase==='drafts'?'INCOMPLETE':'CLEAR',checkedAt:phase==='drafts'?null:now},items};}
const json=(res,data)=>{res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify({ok:true,data}));};
const server=createServer((req,res)=>{if(req.method!=='GET'){res.writeHead(405);return res.end();}const u=new URL(req.url,'http://127.0.0.1');
 if(u.pathname==='/portal/admin'){res.writeHead(200,{'content-type':'text/html','content-security-policy':csp});return res.end(html);}
 if(u.pathname==='/portal/admin-authority/companies/register')return json(res,{clients:phase==='drafts'?[...clients,draftClient]:clients});
 if(u.pathname==='/portal/admin-authority/companies/QA-C4/logo'){res.writeHead(200,{'content-type':'image/svg+xml'});return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><circle cx="50" cy="50" r="32" fill="#ed8131"/></svg>');}
 if(u.pathname==='/portal/admin-authority/companies/QA-C3/logo'){res.writeHead(200,{'content-type':'image/svg+xml'});return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="#1e3a8a"/><circle cx="50" cy="50" r="32" fill="#eda831"/></svg>');}
 if(u.pathname==='/portal/admin-authority/companies/QA-C5/logo'){res.writeHead(200,{'content-type':'image/svg+xml'});return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="170" height="183"><rect width="170" height="183" fill="#fdfdfd"/><path d="M85 2C70 36 27 82 29 120A56 56 0 0 0 142 120C142 77 104 44 85 2Z" fill="#58a7c7"/></svg>');}
 if(u.pathname==='/portal/admin-authority/agents/cards')return json(res,{agents:phase==='drafts'?[...agents,draftAgent]:agents});
 if(u.pathname==='/portal/admin-authority/companies/risk-monitor'){riskReads++;if(phase==='down'){res.writeHead(503,{'content-type':'application/json'});return res.end(JSON.stringify({ok:false,code:'RISK_MONITOR_UNAVAILABLE'}));}return json(res,riskProjection());}
 if(u.pathname.startsWith(prefix)){const f=resolve(roots,decodeURIComponent(u.pathname.slice(prefix.length)));if(f.startsWith(roots+sep)&&existsSync(f)&&statSync(f).isFile()){res.writeHead(200,{'content-type':mime[extname(f)]||'application/octet-stream'});return createReadStream(f).pipe(res);}}
 res.writeHead(404);res.end();});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
let browser;
const screenshotDir=process.env.QA_SCREENSHOT_DIR;
try {
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const results=[];
 for(const viewport of [{width:1366,height:768},{width:1920,height:1080},{width:390,height:844}]){
  const page=await browser.newPage({viewport,reducedMotion:'reduce'});page.setDefaultTimeout(15000);
  await page.addInitScript(()=>{
   window.__headerPaints=[];
   let frames=0;function capture(){
    const nav=document.querySelector('#N'),header=document.querySelector('.top');
    if(header&&nav){const visible=getComputedStyle(nav).visibility!=='hidden'&&nav.getBoundingClientRect().width>0;
     window.__headerPaints.push({headerCount:document.querySelectorAll('header.top').length,navCount:document.querySelectorAll('#N').length,visible,layout:document.body.dataset.topNavLayout,items:nav.children.length});}
    if(++frames<60)requestAnimationFrame(capture);
   }requestAnimationFrame(capture);
  });
  await page.routeWebSocket('**/*',ws=>ws.close());
  await page.route('**/*',r=>r.request().url().startsWith(origin+'/')&&r.request().method()==='GET'?r.continue():r.abort());
  await page.goto(origin+'/portal/admin?page=home&lang=ru');await page.locator('#N [data-go="home"]').waitFor();await page.evaluate(()=>document.fonts.ready);
  const links=await page.locator('#N button').evaluateAll(ns=>ns.map(n=>n.dataset.go));assert.equal(links.length,12);
  await page.waitForFunction(()=>window.__headerPaints.some(x=>x.visible));
  const paints=await page.evaluate(()=>window.__headerPaints);
  assert.ok(paints.every(x=>x.headerCount===1&&x.navCount===1&&(!x.visible||(x.layout&&x.items===12))),JSON.stringify(paints));
  for(const section of links){
   await page.locator('#N [data-go="'+section+'"]').click();await page.waitForFunction(k=>document.body.dataset.lens===k,section);await page.waitForTimeout(140);
   const g=await page.evaluate(()=>{
    const rect=n=>{const r=n?.getBoundingClientRect();return r&&{left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};
    const nav=document.querySelector('#N'),logo=document.querySelector('.top .logo'),who=document.querySelector('.top .who'),main=document.querySelector('main');
    const actions=[...who.children].filter(e=>e.getClientRects().length).map(e=>({label:e.textContent.trim(),...rect(e)}));
    return {section:document.body.dataset.lens,nav:rect(nav),logo:rect(logo),who:rect(who),actions,layout:document.body.dataset.topNavLayout,scrollWidth:document.documentElement.scrollWidth,innerWidth,navScroll:nav.scrollWidth,navClient:nav.clientWidth,padTop:parseFloat(getComputedStyle(main).paddingTop),mainTop:rect(main).top,active:[...nav.querySelectorAll('[aria-current=page]')].map(e=>e.dataset.go),labels:[...nav.querySelectorAll('button span')].map(e=>({t:e.textContent,w:rect(e).width,font:getComputedStyle(e).fontSize}))}
   });
   assert.equal(g.active.length,1,section);assert.equal(g.active[0],section);
   assert.ok(g.logo.left>=0&&g.who.right<=g.innerWidth+1&&g.nav.right<=g.innerWidth+1,JSON.stringify(g));
   assert.ok(g.logo.width>=100&&g.actions.every(x=>x.width>0&&x.height>0),'visible actions');
   if(viewport.width>900){
    assert.equal(g.layout,'inline',JSON.stringify(g));
    assert.ok(g.nav.left>=g.logo.right+8&&g.nav.right<=g.who.left-8,JSON.stringify(g));
    assert.ok(Math.abs((g.nav.top+g.nav.bottom)-(g.logo.top+g.logo.bottom))<2,JSON.stringify(g));
    assert.ok(g.navScroll<=g.navClient+1,JSON.stringify(g));
    assert.ok(g.labels.every(x=>x.w>20&&parseFloat(x.font)>=12),JSON.stringify(g.labels));
    assert.ok(g.padTop>=Math.max(g.nav.bottom,g.logo.bottom,g.who.bottom)-g.mainTop,JSON.stringify(g));
   }else{
    assert.equal(g.layout,'stacked');assert.ok(g.nav.top>=Math.max(g.logo.bottom,g.who.bottom)+4,JSON.stringify(g));
    assert.ok(g.scrollWidth<=g.innerWidth+1,JSON.stringify(g));
   }
   for(let i=1;i<g.actions.length;i++)assert.ok(g.actions[i].left>=g.actions[i-1].right-1,'controls must not overlap');
   results.push({viewport:viewport.width,section,layout:g.layout,navWidth:g.nav.width,navHeight:g.nav.height,left:g.nav.left,right:g.nav.right,logoWidth:g.logo.width,controlsWidth:g.who.width,marginLeft:g.nav.left-g.logo.right,marginRight:g.who.left-g.nav.right});
   if(section==='people'){
    // Restore nav leading edge after mobile scrolling so the screenshot shows
    // opening controls. Use the same real registry shell and synthetic records.
    await page.locator('#L .risk-monitor').waitFor();
    await page.evaluate(()=>{document.querySelector('#N').scrollLeft=0;});await page.mouse.move(1,1);await page.waitForTimeout(200);
    if(screenshotDir)await page.screenshot({path:screenshotDir+'/RONA_Шапка_'+viewport.width+'.png',timeout:30000});
   }
  }
  await page.locator('#back').click();await page.waitForFunction(()=>document.body.dataset.lens==='stats');await page.locator('.tongue>.key').click();await page.locator('.tongue>div:not([hidden])').waitFor();
  await page.locator('.tongue>.key').click();assert.equal(await page.locator('.tongue>.key').getAttribute('aria-expanded'),'false');
  await page.locator('#exit').focus();assert.equal(await page.locator('#exit').evaluate(e=>e===document.activeElement),true);
  if(viewport.width===1920){
   for(const [w,h,mode] of [[1366,768,'inline'],[390,844,'stacked'],[1920,1080,'inline']]){
    await page.setViewportSize({width:w,height:h});
    await page.waitForFunction(m=>document.body.dataset.topNavLayout===m,mode);await page.waitForTimeout(100);
    const safe=await page.evaluate(()=>{const n=document.querySelector('#N').getBoundingClientRect(),l=document.querySelector('.top .logo').getBoundingClientRect(),w=document.querySelector('.top .who').getBoundingClientRect();return document.body.dataset.topNavLayout==='inline'?n.left>=l.right+8&&n.right<=w.left-8:n.top>=Math.max(l.bottom,w.bottom)+4});
    assert.ok(safe,'responsive resize must retain safe geometry');
   }
  }
  await page.close();
 }
 console.log('ADMIN_HEADER_PREVIEW_PASS',JSON.stringify(results));
}finally{await browser?.close();await new Promise(r=>server.close(r));}
