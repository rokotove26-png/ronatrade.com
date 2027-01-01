import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,existsSync,statSync,createReadStream} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
// All fixtures are synthetic, local and never use production authentication or records.
const roots=resolve('dist/assets/portal-ecosystem-v2'),prefix='/assets/portal-ecosystem-v2/';
const html=readFileSync('dist/portal/admin.html','utf8'),csp=readFileSync('functions/portal/admin.js','utf8').match(/const ADMIN_CSP="([^"]+)"/)?.[1];assert.ok(csp);
const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.woff':'font/woff','.woff2':'font/woff2','.json':'application/json','.wasm':'application/wasm'};
const names=['Альфа','Бета','Гамма','Delta','Echo','Zulu Risk'];
const clients=names.map((legal_name,i)=>({client_id:'QA-C'+(i+1),legal_name,lifecycle_state:'ACTIVE',registration_country:i===5?'ZZ':'KG',profile:[2,3,4].includes(i)?{logoAvailable:true}:{},agents:[],contracts:[],deals:[],applications:[],users:[]}));
const agents=names.slice(0,3).concat('Zulu Agent Risk').map((name,i)=>({id:'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),agent_id:'QA-A'+(i+1),name,kind:'INDIVIDUAL',country:i===3?'ZZ':'KG',signed:true,profile_revision:'test',clients:[],profile:{},kyc_state:'PASSED'}));
const draftClient={...clients[0],client_id:'QA-DRAFT',legal_name:'Draft company',lifecycle_state:'DRAFT'};const riskAgentId=agents.at(-1).id;const draftAgent={...agents[0],id:'00000000-0000-4000-8000-000000000099',agent_id:'QA-DRAFT-AGENT',name:'Draft agent',signed:false};
const now=new Date().toISOString(),stale=new Date(Date.now()-48*3600000).toISOString();let phase='mixed',riskReads=0;
const finding={kind:'ENFORCEMENT',label:'Synthetic verified public-list match',sourceUrl:'https://example.com/public-list?private=not-shown#fragment',observedAt:now};
function riskProjection(){const items=[...clients.filter(c=>c.lifecycle_state==='ACTIVE').map(c=>({kind:'client',id:c.client_id,status:'CLEAR',checkedAt:now,findings:[]})),...agents.filter(a=>a.signed===true).map(a=>({kind:'agent',id:a.id,status:'CLEAR',checkedAt:now,findings:[]}))];const cRisk=items.find(x=>x.id==='QA-C6'),aRisk=items.find(x=>x.id===riskAgentId);if(phase==='mixed'||phase==='both'||phase==='retained'){Object.assign(cRisk,{status:'RISK',findings:[finding]});}if(phase==='retained'){cRisk.checkedAt=stale;cRisk.findings=[{...finding,observedAt:stale}];}if(phase==='both')Object.assign(aRisk,{status:'RISK',findings:[finding]});if(phase==='incomplete'){items[0].checkedAt=stale;items[1].status='INCOMPLETE';items.pop();}if(phase==='drafts'){items.push({kind:'client',id:draftClient.client_id,status:'INCOMPLETE',checkedAt:null,findings:[]},{kind:'agent',id:draftAgent.id,status:'PENDING',checkedAt:null,findings:[]});}return {checkedAt:now,companies:{status:phase==='mixed'||phase==='both'||phase==='retained'?'RISK':phase==='incomplete'||phase==='drafts'?'INCOMPLETE':'CLEAR',checkedAt:phase==='retained'?stale:phase==='drafts'?null:now},agents:{status:phase==='both'?'RISK':phase==='incomplete'||phase==='drafts'?'INCOMPLETE':'CLEAR',checkedAt:phase==='drafts'?null:now},items};}
const json=(res,data)=>{res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify({ok:true,data}));};
const server=createServer((req,res)=>{const u=new URL(req.url,'http://127.0.0.1');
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
let browser;try{
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
 for(const viewport of [{width:1920,height:1080},{width:1440,height:850},{width:390,height:560}].filter(v=>process.env.QA_VIEWPORT?String(v.width)===process.env.QA_VIEWPORT:v.width!==1440)){
  const page=await browser.newPage({viewport,reducedMotion:'no-preference'});page.setDefaultTimeout(20000);const errors=[];page.on('pageerror',e=>errors.push(String(e)));await page.routeWebSocket('wss://sxawrwzeobaqwwmlkzws.supabase.co/**',ws=>ws.close());await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());await page.goto(origin+'/portal/admin?page=people');
  const cp=page.locator('#L .risk-monitor'),ap=page.locator('#R .risk-monitor'),clientPlus=page.locator('#L .registry-head [data-cr="new"]'),agentPlus=page.locator('#R .registry-head [data-ar="new"]');
  await cp.locator('.risk-monitor-state').filter({hasText:'Обнаружен риск'}).waitFor();await ap.locator('.risk-monitor-state').filter({hasText:'Рисков нет'}).waitFor();assert.equal(await clientPlus.getAttribute('aria-label'),'Новая компания');assert.equal(await agentPlus.getAttribute('aria-label'),'Новый агент');assert.equal(await page.locator('#L > .keys [data-cr="new"],#R > .keys [data-ar="new"]').count(),0);
  const reveal=async(kind,id)=>{const sel=kind==='client'?'[data-company="'+id+'"]':'[data-ar-card="'+id+'"]';const target=page.locator('.drw '+sel);if(!await target.count()){const boxes=page.locator('[data-stack="'+kind+'"] [data-registry-toggle]');const index=await boxes.evaluateAll((es,id)=>es.findIndex(e=>JSON.parse(e.dataset.registryDrawer).includes(id)),id);assert.ok(index>=0,'record must belong to a real drawer');await boxes.nth(index).click();await target.waitFor();}return target;};
  await reveal('client','QA-C5');await page.locator('[data-company="QA-C5"] .company-logo.logo-ready.logo-paper img').waitFor();
  for(const id of ['QA-C3','QA-C4']){await reveal('client',id);await page.locator('[data-company="'+id+'"] .company-logo.logo-ready img').waitFor();assert.equal(await page.locator('[data-company="'+id+'"] .company-logo.logo-paper').count(),0,'non-paper mark retained');}

  await reveal('client','QA-C5');
  const polish=await page.evaluate(()=>{
    const counts=[...document.querySelectorAll('.drw>header :is(.cnt9,.agent-count9)')].map(e=>{const s=getComputedStyle(e);return {text:e.textContent,fontSize:s.fontSize,fontFamily:s.fontFamily,fontWeight:s.fontWeight,lineHeight:s.lineHeight,marginTop:s.marginTop};});
    const img=document.querySelector('[data-company="QA-C5"] .company-logo img'),box=img.parentElement.getBoundingClientRect(),r=img.getBoundingClientRect(),style=getComputedStyle(img),bodyStyle=getComputedStyle(document.body),main=document.querySelector('main'),mainStyle=getComputedStyle(main);
    const headerBottom=document.querySelector('.top').getBoundingClientRect().bottom,navBottom=document.querySelector('.dock').getBoundingClientRect().bottom;
    return {counts,logo:{top:r.top-box.top,left:r.left-box.left,width:Math.abs(r.width-box.width),height:Math.abs(r.height-box.height),fit:style.objectFit},gap:main.getBoundingClientRect().top+parseFloat(mainStyle.paddingTop)-Math.max(headerBottom,navBottom)};
  });
  assert.equal(polish.counts.length,2);assert.match(polish.counts[0].text,/6/);assert.match(polish.counts[1].text,/4/);
  const {text:companyText,...companyFont}=polish.counts[0],{text:agentText,...agentFont}=polish.counts[1];assert.deepEqual(companyFont,agentFont);
  assert.ok([polish.logo.top,polish.logo.left,polish.logo.width,polish.logo.height].every(v=>Math.abs(v)<1));assert.equal(polish.logo.fit,'contain');
  assert.equal(await page.locator('[data-company="QA-C5"] .company-logo').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(253, 253, 253)');
  assert.ok(Math.abs(polish.gap)<=1,'native header/main boundary: '+polish.gap);console.log('REGISTRY_POLISH',JSON.stringify(polish));
  const geom=await page.evaluate(()=>{const dock=document.querySelector('.dock').getBoundingClientRect();return{dockBottom:dock.bottom,viewportBottom:innerHeight,width:innerWidth,scrollWidth:document.documentElement.scrollWidth,panels:[...document.querySelectorAll('.registry-head')].map(head=>{const b=head.querySelector('.plus'),r=b.getBoundingClientRect(),h=head.getBoundingClientRect(),title=head.querySelector('div').getBoundingClientRect(),rail=head.parentElement.getBoundingClientRect(),monitor=head.parentElement.querySelector('.risk-monitor').getBoundingClientRect(),flow=head.parentElement.querySelector('.scope').getBoundingClientRect();return{button:{left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height,clip:getComputedStyle(b).clipPath,radius:getComputedStyle(b).borderRadius},head:{left:h.left,right:h.right,top:h.top,bottom:h.bottom},titleRight:title.right,railTop:rail.top,railBottom:rail.bottom,monitorTop:monitor.top,monitorBottom:monitor.bottom,flowHeight:flow.height,flowWidth:flow.width};})}});assert.equal(geom.panels.length,2);assert.ok(geom.scrollWidth<=geom.width+1);for(const g of geom.panels){assert.ok(Math.abs(g.button.width-g.button.height)<1);assert.ok(g.button.width>=30&&g.button.width<=40);assert.ok(g.button.left>=g.titleRight-1);assert.ok(g.button.right<=g.head.right+1&&g.button.top>=g.head.top-1&&g.button.bottom<=g.head.bottom+1);assert.equal(g.button.clip,'none');assert.ok(parseFloat(g.button.radius)>=10&&parseFloat(g.button.radius)<=15);assert.ok(g.flowHeight>=30&&g.flowWidth>50);if(viewport.width>=1181&&viewport.height>=1000){assert.ok(g.monitorBottom<=g.railBottom+1);assert.ok(g.monitorTop>=geom.dockBottom);assert.ok(g.railBottom<geom.viewportBottom);}}
  assert.equal(await page.locator('.risk-flow-label,.risk-code-flow,.risk-monitor-icon,.risk-radar').count(),0);assert.equal(await cp.locator('.risk-ledger-row').count(),6);assert.equal(await ap.locator('.risk-ledger-row').count(),4);assert.equal(await cp.locator('.risk-ledger-pending').count(),12);assert.equal(await ap.locator('.risk-ledger-pending').count(),8);const before=riskReads;await new Promise(r=>setTimeout(r,700));assert.equal(riskReads,before);console.log('REGISTRY_VISUAL_GEOMETRY',JSON.stringify({viewport,...geom}));
  if(process.env.QA_SCREENSHOT_DIR&&viewport.width>=1181){await page.screenshot({path:process.env.QA_SCREENSHOT_DIR+'/registry-visual-'+viewport.width+'.png',timeout:60000});}
  await page.emulateMedia({reducedMotion:'reduce'});for(const panel of [cp,ap])assert.ok((await panel.locator('.risk-ledger-row').evaluateAll(es=>es.map(e=>getComputedStyle(e).animationName))).every(x=>x==='none'));
  // Ordinary manual drafts were never suspended by the existing workflow.
  // Check real keyboard/click create and discard without changing that contract.
  await clientPlus.focus();await page.keyboard.press('Enter');await page.locator('#company-create').waitFor();await page.locator('#company-create [name=legalName]').fill('Visual synthetic draft company');await page.locator('[data-cr="discard-draft"]').click();await clientPlus.waitFor();assert.equal(await clientPlus.getAttribute('aria-label'),'Новая компания');
  await agentPlus.focus();await page.keyboard.press('Enter');await page.locator('#agent-card-create').waitFor();await page.locator('#agent-card-create [name=name]').fill('Visual synthetic draft agent');await page.locator('[data-ar="discard-create"]').click();await agentPlus.waitFor();assert.equal(await agentPlus.getAttribute('aria-label'),'Новый агент');await page.emulateMedia({reducedMotion:'no-preference'});
  // Leaving the filing section during a transition must cancel the previous
  // document snapshot and remove registry-only layout; no legacy placeholder
  // may be inserted into a live section, even before its request resolves.
  await reveal('client','QA-C5');await page.evaluate(()=>{
    document.querySelector('[data-company="QA-C5"]').click();
    document.querySelector('#N [data-go="stats"]').click();
    if(document.body.dataset.sub||document.querySelector('.client-file-controls,.agent-file-controls,.agent-side'))throw Error('STALE_REGISTRY_LAYOUT');
    if(document.querySelector('#C').textContent.includes('Раздел подготовлен'))throw Error('LEGACY_SECTION_LAYER');
    if(document.querySelector('.filing-reg,.dossier-card'))throw Error('STALE_REGISTRY_CONTENT');
  });
  await page.locator('#N [data-go="people"]').click();await page.locator('.drw>header .agent-count9').waitFor();
  assert.equal(await page.locator('.drw>header .agent-count9').innerText(),'Всего агентов: 4');
  await page.evaluate(()=>{
    const before=document.querySelector('#C').firstElementChild;
    document.querySelector('#N [data-go="people"]').click();
    if(document.querySelector('#C').firstElementChild!==before)throw Error('ACTIVE_SECTION_REMOUNT');
  });
  await page.emulateMedia({reducedMotion:'reduce'});
  await reveal('client','QA-C5');await page.locator('[data-company="QA-C5"]').first().click();await page.locator('.dossier-card .company-logo.logo-ready.logo-paper img').waitFor();
  const dossierLogo=await page.locator('.dossier-card .company-logo').evaluate(e=>{const b=e.getBoundingClientRect(),img=e.querySelector('img'),r=img.getBoundingClientRect(),css=getComputedStyle(e);return{square:Math.abs(b.width-b.height),full:[Math.abs(b.width-r.width),Math.abs(b.height-r.height),Math.abs(b.left-r.left),Math.abs(b.top-r.top)],paper:css.backgroundColor,fit:getComputedStyle(img).objectFit,natural:[img.naturalWidth,img.naturalHeight]};});
  assert.ok(dossierLogo.square<1&&dossierLogo.full.every(n=>n<1));assert.equal(dossierLogo.paper,'rgb(253, 253, 253)');assert.equal(dossierLogo.fit,'contain');assert.deepEqual(dossierLogo.natural,[170,183]);console.log('DOSSIER_LOGO_MATTE',JSON.stringify(dossierLogo));
  assert.deepEqual(errors,[]);console.log('REGISTRY_VISUAL_VIEWPORT_PASS',viewport.width);await page.close();
 }
 console.log('REGISTRY_VISUAL_REAL_BROWSER=PASS');
}catch(e){console.error('REGISTRY_VISUAL_BROWSER_FAILURE',e);throw e;}finally{server.closeAllConnections?.();await browser?.close();await new Promise(r=>server.close(r));}
