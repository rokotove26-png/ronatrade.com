import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,existsSync,statSync,createReadStream,mkdirSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
// Entirely synthetic, local-only browser fixture. Optional screenshots via QA_SCREENSHOT_DIR.
const shotDir=process.env.QA_SCREENSHOT_DIR;
if(shotDir)mkdirSync(shotDir,{recursive:true});
const shot=(page,name)=>shotDir?page.screenshot({path:resolve(shotDir,name)}):Promise.resolve();
const roots=resolve('dist/assets/portal-ecosystem-v2'),prefix='/assets/portal-ecosystem-v2/';
const html=readFileSync('dist/portal/admin.html','utf8'),csp=readFileSync('functions/portal/admin.js','utf8').match(/const ADMIN_CSP="([^"]+)"/)?.[1];assert.ok(csp);
const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.woff':'font/woff','.woff2':'font/woff2','.json':'application/json','.wasm':'application/wasm'};
const clients=['Тестовая компания Альфа','Тестовая компания Бета'].map((legal_name,i)=>({client_id:'QA-C'+(i+1),legal_name,lifecycle_state:'ACTIVE',registration_country:'KG',profile:{},agents:[],contracts:[],deals:[],applications:[],users:[]}));
const agents=[{id:'00000000-0000-4000-8000-000000000001',agent_id:'QA-A1',name:'Тестовый агент',kind:'INDIVIDUAL',country:'KG',signed:true,profile_revision:'test',clients:[],profile:{},kyc_state:'PASSED'}];
const now=new Date().toISOString(),fp='a'.repeat(64),resumeFp='b'.repeat(64);let accepted=false,suspended=false,clear=false,acceptedCalls=0,suspendCalls=0,resumeCalls=0,multi=false,otherAccepted=false,agentSuspended=false;const fpC='c'.repeat(64),extraClient={...clients[0],client_id:'QA-C3',legal_name:'Тестовая компания Гамма'};
const checks={ENFORCEMENT:{status:'UNAVAILABLE',sourceUrl:null,coverage:'PARTIAL',identityMatch:'UNCERTAIN',observedAt:now},DEFENDANT_CASE:{status:'UNAVAILABLE',sourceUrl:null,coverage:'PARTIAL',identityMatch:'UNCERTAIN',observedAt:now}};
function projection(){const status=clear?'CLEAR':'INCOMPLETE',item={kind:'client',id:'QA-C2',status,checkedAt:now,findings:[],issueFingerprint:clear?null:fp,review:{status,fresh:true,identityState:'CURRENT',checks,reasonCodes:{ENFORCEMENT:'CONFLICTING_OPEN_SIGNALS',DEFENDANT_CASE:'OFFICIAL_SOURCE_UNAVAILABLE'}},acceptance:accepted&&!suspended?{acceptedAt:now,issueFingerprint:fp}:null,suspension:suspended?{state:'SUSPENDED',decidedAt:now}:null,resumeFingerprint:suspended&&clear?resumeFp:null};
return {checkedAt:now,companies:{status,checkedAt:now},agents:{status:'CLEAR',checkedAt:now},items:[{kind:'client',id:'QA-C1',status:'CLEAR',checkedAt:now,findings:[]},item,...(multi?[{...item,id:'QA-C3',status:'INCOMPLETE',issueFingerprint:fpC,review:{...item.review,status:'INCOMPLETE'},acceptance:otherAccepted?{acceptedAt:now,issueFingerprint:fpC}:null,suspension:null,resumeFingerprint:null}]:[]),{kind:'agent',id:agents[0].id,status:agentSuspended?'INCOMPLETE':'CLEAR',checkedAt:now,findings:[],...(agentSuspended?{review:{status:'INCOMPLETE',fresh:true,identityState:'CURRENT',checks},suspension:{state:'SUSPENDED',decidedAt:now},issueFingerprint:'d'.repeat(64)}:{})}]};}
const json=(res,data)=>{res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify({ok:true,data}));};
const server=createServer(async(req,res)=>{const u=new URL(req.url,'http://127.0.0.1');
 if(u.pathname==='/portal/admin'){res.writeHead(200,{'content-type':'text/html','content-security-policy':csp});return res.end(html);}
 if(u.pathname==='/portal/admin-authority/companies/register')return json(res,{clients:multi?[...clients,extraClient]:clients});
 if(u.pathname==='/portal/admin-authority/agents/cards')return json(res,{agents});
 if(u.pathname==='/portal/admin-authority/companies/risk-monitor')return json(res,projection());
 if(req.method==='POST'&&u.pathname.startsWith('/portal/admin-authority/companies/risk-monitor/')){
  let raw='';for await(const chunk of req)raw+=chunk;const b=JSON.parse(raw);assert.equal(b.kind,'client');assert.ok(['QA-C2','QA-C3'].includes(b.id));assert.equal(b.confirm,true);
  const a=u.pathname.split('/').at(-1);assert.equal(b.issueFingerprint,a==='resume'?resumeFp:b.id==='QA-C3'?fpC:fp);
  if(a==='accept'){acceptedCalls++;await new Promise(r=>setTimeout(r,350));if(b.id==='QA-C3')otherAccepted=true;else accepted=true;}else if(a==='suspend'){suspendCalls++;suspended=true;}else if(a==='resume'){resumeCalls++;suspended=false;}else throw Error('unexpected action');return json(res,{ok:true});}
 if(u.pathname.startsWith(prefix)){const f=resolve(roots,decodeURIComponent(u.pathname.slice(prefix.length)));if(f.startsWith(roots+sep)&&existsSync(f)&&statSync(f).isFile()){res.writeHead(200,{'content-type':mime[extname(f)]||'application/octet-stream'});return createReadStream(f).pipe(res);}}
 res.writeHead(404);res.end();});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{}),headless:true,args:['--no-sandbox']});
try{
 for(const viewport of [{width:1440,height:720},{width:1440,height:900}]){
  accepted=false;suspended=false;clear=false;multi=false;otherAccepted=false;agentSuspended=false;acceptedCalls=suspendCalls=resumeCalls=0;
  const page=await browser.newPage({viewport,reducedMotion:'reduce'});page.setDefaultTimeout(15000);const errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('dialog',d=>d.accept());
  await page.routeWebSocket('**/*',ws=>ws.close());await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());await page.goto(origin+'/portal/admin?page=people');
  const panel=page.locator('#L .risk-monitor'),target=page.locator('[data-company="QA-C2"].filing-card');await target.locator('.risk-incomplete-badge').waitFor();
  await panel.locator('[data-risk-details]').click();let dialog=page.locator('#risk-monitor-dialog');await dialog.waitFor();assert.match(await dialog.innerText(),/Открытые сведения противоречат/);assert.match(await dialog.innerText(),/Официальный источник недоступен/);
  const geom=await dialog.evaluate(e=>{const r=e.getBoundingClientRect();return {height:r.height,top:r.top,bottom:r.bottom,width:r.width,viewport:innerHeight}});assert.ok(geom.bottom<=viewport.height&&geom.top>=0);console.log('MODAL_GEOMETRY',viewport,geom);
  await shot(page,'modal-'+viewport.height+'.png');
  await dialog.locator('[data-risk-action="accept"]').evaluate(b=>b.click());assert.equal(acceptedCalls,0);
  await dialog.locator('[data-risk-action="accept"]').click();await dialog.getByText('Риски приняты',{exact:false}).first().waitFor();assert.equal(acceptedCalls,1);assert.match(await dialog.innerText(),/Проверка неполная/);
  await shot(page,'accepted-'+viewport.height+'.png');
  await dialog.locator('[data-risk-open-id="QA-C2"]').click();await page.locator('.risk-header-accepted').waitFor();
  assert.match(await page.locator('.dossier-card .dh').innerText(),/Активен/);assert.match(await page.locator('.r8.risk-accepted').innerText(),/Риски приняты/);
  await shot(page,'accepted-card-'+viewport.height+'.png');
  await page.evaluate(()=>window.RONA_CLIENT_REGISTER.enter());await target.locator('.risk-accepted-badge').waitFor();await page.waitForLoadState('networkidle');await target.locator('.risk-accepted-badge').click();dialog=page.locator('#risk-monitor-dialog');
  let finishHeldGet,markHeldGet;const heldGet=new Promise(r=>markHeldGet=r),releaseHeldGet=new Promise(r=>finishHeldGet=r);let held=false;const delayFirstProjection=async(route)=>{if(!suspended||held)return route.continue();held=true;markHeldGet();await releaseHeldGet;await route.continue();};await page.route('**/companies/risk-monitor',delayFirstProjection);
  const [suspendResponse]=await Promise.all([page.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/companies/risk-monitor/suspend')),dialog.locator('[data-risk-action="suspend"]').click()]);assert.equal(suspendResponse.status(),200);await heldGet;
  try{await page.evaluate(()=>window.RONA_CLIENT_REGISTER.enter());await target.locator('.risk-suspended-badge').waitFor();await dialog.getByText('Сотрудничество приостановлено',{exact:false}).first().waitFor();}finally{finishHeldGet();await page.unroute('**/companies/risk-monitor',delayFirstProjection);}assert.equal(suspendCalls,1);
  await dialog.locator('[data-risk-open-id="QA-C2"]').click();await page.locator('.risk-excommunicado-stamp').waitFor();await page.locator('.risk-header-suspended').waitFor();assert.match(await page.locator('.dossier-card .dh').innerText(),/Активен/);assert.match(await page.locator('.r8.risk-suspended').innerText(),/Сотрудничество приостановлено/);assert.equal(await page.locator('.r8.risk-suspended>.lamp').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(255, 98, 109)');assert.match(await page.locator('.risk-dossier-block').innerText(),/Сотрудничество приостановлено/);
  await shot(page,'suspended-'+viewport.height+'.png');
  clear=true;await page.evaluate(()=>window.RONA_CLIENT_REGISTER.enter());await target.locator('.risk-suspended-badge').waitFor();await page.waitForLoadState('networkidle');await target.locator('.risk-suspended-badge').click();dialog=page.locator('#risk-monitor-dialog');const [resumeResponse]=await Promise.all([page.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/companies/risk-monitor/resume')),dialog.locator('[data-risk-action="resume"]').click()]);assert.equal(resumeResponse.status(),200);await panel.locator('.risk-monitor-state').filter({hasText:'Явных рисков не найдено'}).waitFor();assert.equal(resumeCalls,1);if(await dialog.isVisible())await dialog.locator('[data-risk-close]').click();
  // Several unresolved cards: no ambiguous bulk action; choose the specific second card.
  multi=true;accepted=false;clear=false;await page.evaluate(()=>window.RONA_CLIENT_REGISTER.enter());await page.locator('[data-company="QA-C3"].filing-card .risk-incomplete-badge').waitFor();
  await panel.locator('[data-risk-details]').click();dialog=page.locator('#risk-monitor-dialog');assert.equal(await dialog.locator('footer [data-risk-action="accept"]').count(),0);
  assert.equal(await dialog.locator('.risk-detail-item [data-risk-action="accept"]').count(),2);await dialog.locator('[data-risk-action="accept"][data-risk-accept-id="QA-C3"]').click();assert.ok(await dialog.locator('[data-risk-action="accept"][data-risk-accept-id="QA-C2"]').isDisabled());await dialog.locator('[data-risk-action="accept"][data-risk-accept-id="QA-C2"]').evaluate(b=>b.click());await dialog.locator('.risk-detail-item').filter({hasText:'Тестовая компания Гамма'}).getByText('Риски приняты',{exact:false}).first().waitFor();assert.equal(acceptedCalls,2);
  assert.equal(otherAccepted,true);assert.equal(accepted,false);assert.equal(await dialog.locator('[data-risk-action="accept"][data-risk-accept-id="QA-C2"]').count(),1);
  await shot(page,'multi-'+viewport.height+'.png');
  await dialog.locator('[data-risk-close]').click();await dialog.waitFor({state:'detached'});
  // Same indicators for agent dossiers without changing signed/KYC authority.
  agentSuspended=true;await page.evaluate(()=>window.RONA_CLIENT_REGISTER.enter());const agentCard=page.locator('.agent-filing .filing-card');await agentCard.locator('.risk-suspended-badge').waitFor();await agentCard.click();await page.locator('.agent-dossier .risk-header-suspended').waitFor();assert.match(await page.locator('.agent-dossier .dh').innerText(),/Подписан/);assert.match(await page.locator('.r8.risk-suspended').innerText(),/Сотрудничество приостановлено/);assert.equal(await page.locator('.r8.risk-suspended>.lamp').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(255, 98, 109)');
  await shot(page,'suspended-agent-'+viewport.height+'.png');
  assert.deepEqual(errors,[]);await page.close();
 }
 console.log('SYNTHETIC_BROWSER_RISK_ACCEPTANCE_PASS');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
