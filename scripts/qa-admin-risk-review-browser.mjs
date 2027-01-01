import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,existsSync,statSync,createReadStream,mkdirSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
// Entirely synthetic, local-only browser fixture. Optional screenshots via QA_SCREENSHOT_DIR.
const shotDir=process.env.QA_SCREENSHOT_DIR;
if(shotDir)mkdirSync(shotDir,{recursive:true});
const shot=(page,name)=>shotDir?page.screenshot({path:resolve(shotDir,name)}):Promise.resolve();
async function roundStamp(page,card){
 const stamp=card.locator('.risk-excommunicado-stamp');
 assert.equal(await stamp.count(),1);
 assert.equal(await stamp.locator('textPath').textContent(),'RONA TRADE');
 assert.equal(await stamp.locator('.stamp-main-title').textContent(),'EXCOMMUNICADO');
 assert.equal(await stamp.locator('circle').count(),3);
 const result=await page.waitForFunction(()=>{const n=document.querySelector('.dossier-card .risk-excommunicado-stamp');if(!n||!n.isConnected||n.clientWidth<=0)return null;const box=n.getBoundingClientRect(),card=n.closest('.dossier-card').getBoundingClientRect(),style=getComputedStyle(n);if(card.width<=0||style.pointerEvents!=='none')return null;return{square:Math.abs(box.width-box.height)<1,pointer:style.pointerEvents,width:n.clientWidth,cardWidth:card.width,opacity:Number(style.opacity),center:Math.abs((box.left+box.right-card.left-card.right)/2)}});const geometry=await result.jsonValue();
 assert.ok(geometry.square&&geometry.pointer==='none'&&geometry.width>=Math.min(geometry.cardWidth*.7,520)&&geometry.opacity<.65&&geometry.center<2,JSON.stringify(geometry));
 const footer=card.locator('.counterparty-card-footer');
 assert.equal(await footer.locator('.risk-footer-resume').count(),1);
 assert.equal(await footer.locator('.counterparty-delete').count(),1);
 assert.equal(await footer.locator('.risk-footer-resume').isDisabled(),false);
 assert.match(await footer.innerText(),/Снять санкции/);
 assert.doesNotMatch(await footer.innerText(),/Исходные сведения|рисках сохранятся/);
 const first=await page.waitForFunction(()=>{const f=document.querySelector('.dossier-card .counterparty-card-footer'),a=f?.querySelector('.risk-footer-resume'),b=f?.querySelector('.counterparty-delete');if(!a||!b)return null;const x=a.getBoundingClientRect(),y=b.getBoundingClientRect();return x.height>0&&y.height>0?{height1:x.height,height2:y.height,top1:x.top,top2:y.top,bottom1:x.bottom,bottom2:y.bottom,gap:y.left-x.right}:null});
 const row=await first.jsonValue();assert.ok(Math.abs(row.height1-row.height2)<1&&Math.abs(row.top1-row.top2)<1&&Math.abs(row.bottom1-row.bottom2)<1&&row.gap>=6,JSON.stringify(row));console.log('SANCTIONS_AND_DELETE_ALIGNED',row);
 console.log('ROUND_EXCOMMUNICADO_SEAL',geometry);
}
const roots=resolve('dist/assets/portal-ecosystem-v2'),prefix='/assets/portal-ecosystem-v2/';
const html=readFileSync('dist/portal/admin.html','utf8'),csp=readFileSync('functions/portal/admin.js','utf8').match(/const ADMIN_CSP="([^"]+)"/)?.[1];assert.ok(csp);
const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.woff':'font/woff','.woff2':'font/woff2','.json':'application/json','.wasm':'application/wasm'};
const clients=['Тестовая компания Альфа','Тестовая компания Бета'].map((legal_name,i)=>({client_id:'QA-C'+(i+1),legal_name,lifecycle_state:'ACTIVE',registration_country:'KG',profile:{},agents:[],contracts:[],deals:[],applications:[],users:[]}));
const agents=[{id:'00000000-0000-4000-8000-000000000001',agent_id:'QA-A1',name:'Тестовый агент',kind:'INDIVIDUAL',country:'KG',signed:true,profile_revision:'test',clients:[],profile:{},kyc_state:'PASSED'}];
const now=new Date().toISOString(),fp='a'.repeat(64),resumeFp='b'.repeat(64);let acceptHold=null,accepted=false,suspended=false,clear=false,acceptedCalls=0,suspendCalls=0,resumeCalls=0,multi=false,otherAccepted=false,agentSuspended=false,agentRisk=false,activeRisk=false,agentResumeCalls=0;const agentResumeFp='e'.repeat(64),fpC='c'.repeat(64),extraClient={...clients[0],client_id:'QA-C3',legal_name:'Тестовая компания Гамма'};
let manualMode=false,manualCalls=0;const manualClientFp='f'.repeat(64),manualAgentFp='1'.repeat(64);
const checks={ENFORCEMENT:{status:'UNAVAILABLE',sourceUrl:null,coverage:'PARTIAL',identityMatch:'UNCERTAIN',observedAt:now},DEFENDANT_CASE:{status:'UNAVAILABLE',sourceUrl:null,coverage:'PARTIAL',identityMatch:'UNCERTAIN',observedAt:now}};
function projection(){const status=clear?'CLEAR':activeRisk?'RISK':'INCOMPLETE',item={kind:'client',id:'QA-C2',status,checkedAt:now,findings:activeRisk?[{kind:'ENFORCEMENT',label:'Подтверждённая тестовая запись',sourceUrl:'https://example.test/record',observedAt:now}]:[],issueFingerprint:clear?null:fp,review:{status,fresh:true,identityState:'CURRENT',checks,reasonCodes:{ENFORCEMENT:'CONFLICTING_OPEN_SIGNALS',DEFENDANT_CASE:'OFFICIAL_SOURCE_UNAVAILABLE'}},acceptance:accepted&&!suspended?{acceptedAt:now,issueFingerprint:fp}:null,suspension:suspended?{state:'SUSPENDED',decidedAt:now}:null,resumeFingerprint:suspended?resumeFp:null,manualSuspendFingerprint:manualMode&&!suspended?manualClientFp:null};
return {checkedAt:now,companies:{status:suspended?(multi?'INCOMPLETE':'CLEAR'):status,checkedAt:now,activeTotal:(multi?3:2)-(suspended?1:0),suspendedTotal:suspended?1:0},agents:{status:agentSuspended?'NO_ACTIVE':manualMode?'PENDING':agentRisk?'INCOMPLETE':'CLEAR',checkedAt:agentSuspended||manualMode?null:now,activeTotal:agentSuspended?0:1,suspendedTotal:agentSuspended?1:0},items:[{kind:'client',id:'QA-C1',status:'CLEAR',checkedAt:now,findings:[]},item,...(multi?[{...item,id:'QA-C3',status:'INCOMPLETE',issueFingerprint:fpC,review:{...item.review,status:'INCOMPLETE'},acceptance:otherAccepted?{acceptedAt:now,issueFingerprint:fpC}:null,suspension:null,resumeFingerprint:null}]:[]),{kind:'agent',id:agents[0].id,status:manualMode?'PENDING':agentRisk?'INCOMPLETE':'CLEAR',checkedAt:manualMode?null:now,findings:[],...((agentRisk||manualMode)?{review:{status:manualMode?'PENDING':'INCOMPLETE',fresh:!manualMode,identityState:manualMode?'NO_CURRENT_OBSERVATION':'CURRENT',checks:manualMode?{}:checks},manualSuspendFingerprint:manualMode&&!agentSuspended?manualAgentFp:null,suspension:agentSuspended?{state:'SUSPENDED',decidedAt:now}:null,issueFingerprint:'d'.repeat(64),resumeFingerprint:agentSuspended?agentResumeFp:null}:{})}]};}
const json=(res,data)=>{res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify({ok:true,data}));};
const server=createServer(async(req,res)=>{const u=new URL(req.url,'http://127.0.0.1');
 if(u.pathname==='/portal/admin'){res.writeHead(200,{'content-type':'text/html','content-security-policy':csp});return res.end(html);}
 if(u.pathname==='/portal/admin-authority/companies/register')return json(res,{clients:multi?[...clients,extraClient]:clients});
 if(u.pathname==='/portal/admin-authority/agents/cards')return json(res,{agents});
 if(u.pathname==='/portal/admin-authority/companies/risk-monitor')return json(res,projection());
 if(req.method==='POST'&&u.pathname.startsWith('/portal/admin-authority/companies/risk-monitor/')){
  let raw='';for await(const chunk of req)raw+=chunk;const b=JSON.parse(raw);assert.ok(['client','agent'].includes(b.kind));assert.ok(b.kind==='client'?['QA-C2','QA-C3'].includes(b.id):b.id===agents[0].id);assert.equal(b.confirm,true);
  const a=u.pathname.split('/').at(-1);if(a==='manual-suspend'){assert.equal(manualMode,true);assert.equal(b.kind==='client'?b.id==='QA-C2':b.id===agents[0].id,true);assert.equal(b.issueFingerprint,b.kind==='client'?manualClientFp:manualAgentFp);manualCalls++;if(b.kind==='client'){assert.equal(suspended,false);suspended=true;accepted=false;}else{assert.equal(agentSuspended,false);agentSuspended=true;}return json(res,{ok:true});}assert.equal(b.issueFingerprint,b.kind==='agent'?agentResumeFp:a==='resume'?resumeFp:b.id==='QA-C3'?fpC:fp);if(b.kind==='agent'){assert.equal(a,'resume');assert.ok(agentSuspended);agentResumeCalls++;agentSuspended=false;return json(res,{ok:true});}
  if(a==='accept'){acceptedCalls++;if(b.id==='QA-C3'&&acceptHold)await acceptHold;else await new Promise(r=>setTimeout(r,350));if(b.id==='QA-C3')otherAccepted=true;else accepted=true;}else if(a==='suspend'){suspendCalls++;suspended=true;accepted=false;}else if(a==='resume'){resumeCalls++;suspended=false;}else throw Error('unexpected action');return json(res,{ok:true});}
 if(u.pathname.startsWith(prefix)){const f=resolve(roots,decodeURIComponent(u.pathname.slice(prefix.length)));if(f.startsWith(roots+sep)&&existsSync(f)&&statSync(f).isFile()){res.writeHead(200,{'content-type':mime[extname(f)]||'application/octet-stream'});return createReadStream(f).pipe(res);}}
 res.writeHead(404);res.end();});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{}),headless:true,args:['--no-sandbox']});
try{
 for(const viewport of [{width:1440,height:720},{width:1440,height:900},{width:1024,height:768}].filter(v=>!process.env.QA_VIEWPORT_HEIGHT||v.height===Number(process.env.QA_VIEWPORT_HEIGHT))){
  manualMode=false;manualCalls=0;accepted=false;suspended=false;clear=false;multi=false;otherAccepted=false;agentSuspended=false;agentRisk=false;activeRisk=false;agentResumeCalls=0;acceptedCalls=suspendCalls=resumeCalls=0;
  const page=await browser.newPage({viewport,reducedMotion:'reduce'});page.setDefaultTimeout(15000);const errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('dialog',d=>{errors.push('Unexpected native dialog: '+d.type());void d.dismiss();});
  // The fixture purposely uses live refresh code. A stale enabled footer can
  // survive while loadRiskMonitor has marked authority pending; the real
  // decision guard must reject a click at that time. Wait for the actual
  // register/projection GET lifecycle, including the 300ms refresh debounce,
  // before making the one trusted user action. No request or click retries.
  const riskReads=new Set();let riskActivity=performance.now(),riskEpoch=0;
  const relevantRead=r=>r.method()==='GET'&&['/companies/register','/agents/cards','/companies/risk-monitor'].some(s=>new URL(r.url()).pathname.endsWith(s));
  page.on('request',r=>{if(relevantRead(r)){riskReads.add(r);riskActivity=performance.now();riskEpoch++;}});
  const endRiskRead=r=>{if(riskReads.delete(r)){riskActivity=performance.now();riskEpoch++;}};
  page.on('requestfinished',endRiskRead);page.on('requestfailed',endRiskRead);
  const settleRiskReads=async()=>{
   const deadline=performance.now()+15000;
   while(performance.now()<deadline){
    const epoch=riskEpoch;
    // This browser-side timer advances the same timer queue as the
    // real risk refresh debounce; do not rely on load-state networkidle.
    const ms=Math.max(0,350-(performance.now()-riskActivity));
    if(riskReads.size||ms>0){await page.evaluate(delay=>new Promise(r=>setTimeout(r,delay)),riskReads.size?25:Math.min(ms,350));continue;}
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    if(!riskReads.size&&riskEpoch===epoch)return;
   }
   assert.fail('Risk fixture did not settle before trusted decision; pending='+riskReads.size);
  };
  const stableRiskClick=async(selector,position)=>{
   const a=page.locator(selector),deadline=performance.now()+15000;
   let ready=false;
   while(performance.now()<deadline&&!ready){
    await settleRiskReads();const epoch=riskEpoch;
    await a.waitFor({state:'visible'});await a.scrollIntoViewIfNeeded();
    ready=await page.waitForFunction(async selector=>{
     const n=document.querySelector(selector);const bounds=el=>{const r=el.getBoundingClientRect();return [r.x,r.y,r.width,r.height]};
     if(!n?.isConnected||n.disabled)return false;
     const before=bounds(n);if(before[2]<=0||before[3]<=0)return false;
     await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
     if(n!==document.querySelector(selector)||!n.isConnected||n.disabled)return false;
     const after=bounds(n);if(after.some((v,i)=>Math.abs(v-before[i])>.5))return false;
     const [x,y,w,h]=after;return n.contains(document.elementFromPoint(x+w/2,y+h/2));
    },selector,{timeout:15000}).then(h=>h.jsonValue());
    ready=ready&&!riskReads.size&&riskEpoch===epoch;
   }
   assert.equal(ready,true,'exact decision center unobstructed with settled fixture projection');
   await a.click(position?{position}:{}); // exactly one real trusted click
  };
  const stableFooterClick=(action,token,position)=>stableRiskClick(`.counterparty-card-footer [data-risk-action="${action}"][data-risk-accept-fingerprint="${token}"]`,position);
  const brandedDecision=async(trigger,yes=true,escape=false)=>{await settleRiskReads();await trigger();const m=page.locator('#box.counterparty-sanction-dialog');await m.waitFor();assert.equal(await m.locator('[data-sanction-confirm]').count(),1);assert.equal(await m.locator('[data-sanction-cancel]').count(),1);assert.match(await m.locator('.counterparty-retirement-name').innerText(),/Тестов/);const confirm=m.locator('[data-sanction-confirm]');const color=await confirm.evaluate(n=>getComputedStyle(n).color);assert.equal(color,(await confirm.innerText())==='EXCOMMUNICADO'?'rgb(255, 210, 212)':'rgb(180, 255, 207)');assert.equal(await m.locator('[data-sanction-cancel]').evaluate(n=>document.activeElement===n),true);if(yes){await settleRiskReads();await confirm.click();}else if(escape)await page.keyboard.press('Escape');else await m.locator('[data-sanction-cancel]').click();await m.waitFor({state:'detached'});};
  await page.routeWebSocket('**/*',ws=>ws.close());await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());await page.goto(origin+'/portal/admin?page=people');
  const isGet=(r,suffix)=>r.request().method()==='GET'&&new URL(r.url()).pathname.endsWith(suffix);
  const enterDirs=async()=>{const p=['/companies/register','/agents/cards'].map(x=>page.waitForResponse(r=>isGet(r,x)&&r.status()===200));await page.evaluate(()=>window.RONA_CLIENT_REGISTER.enter());await Promise.all(p);};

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
  await page.evaluate(()=>window.RONA_CLIENT_REGISTER.enter());await target.locator('.risk-accepted-badge').waitFor();await page.waitForLoadState('networkidle');const acceptedBadge=target.locator('.risk-accepted-badge');await acceptedBadge.scrollIntoViewIfNeeded();const beforeHover=await acceptedBadge.boundingBox();await acceptedBadge.hover();const afterHover=await acceptedBadge.boundingBox();assert.ok(Math.abs(beforeHover.y-afterHover.y)<=.75,'reduced-motion risk badge must remain a stable click target');await acceptedBadge.click();dialog=page.locator('#risk-monitor-dialog');await dialog.waitFor();
  let finishHeldGet,markHeldGet,finishHeldDelivery;const heldGet=new Promise(r=>markHeldGet=r),releaseHeldGet=new Promise(r=>finishHeldGet=r),heldDelivery=new Promise(r=>finishHeldDelivery=r);let held=false,heldRequest;
  const delayFirstProjection=async(route)=>{if(!suspended||held)return route.continue();held=true;heldRequest=route.request();const frozen=await route.fetch();const body=await frozen.json();assert.equal(body.data.items.find(x=>x.kind==='client'&&x.id==='QA-C2').suspension.state,'SUSPENDED');markHeldGet();await releaseHeldGet;try{await route.fulfill({response:frozen});}finally{finishHeldDelivery();}};
  await page.route('**/companies/risk-monitor',delayFirstProjection);
  const [suspendResponse]=await Promise.all([page.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/companies/risk-monitor/suspend')),brandedDecision(()=>dialog.locator('[data-risk-action="suspend"]').click())]);assert.equal(suspendResponse.status(),200);await heldGet;
  const seenDirs=new Set(),freshRequests=new Set();const observeDir=r=>{for(const suffix of ['/companies/register','/agents/cards'])if(isGet(r,suffix)&&r.status()===200)seenDirs.add(suffix);};const observeFresh=r=>{if(seenDirs.size===2&&r!==heldRequest&&r.method()==='GET'&&new URL(r.url()).pathname.endsWith('/companies/risk-monitor'))freshRequests.add(r);};page.on('response',observeDir);page.on('request',observeFresh);const freshProjection=page.waitForResponse(r=>freshRequests.has(r.request())&&r.status()===200);
  try{await enterDirs();const early=await Promise.race([freshProjection.then(()=>true),new Promise(r=>setTimeout(()=>r(false),300))]);if(early){await target.locator('.risk-suspended-badge').waitFor();await dialog.getByText('Сотрудничество приостановлено',{exact:false}).first().waitFor();}}finally{finishHeldGet();await heldDelivery;await page.unroute('**/companies/risk-monitor',delayFirstProjection);}
  try{await freshProjection;assert.equal(seenDirs.size,2);assert.ok(freshRequests.size>=1);await target.locator('.risk-suspended-badge').waitFor();await dialog.getByText('Сотрудничество приостановлено',{exact:false}).first().waitFor();}finally{page.off('response',observeDir);page.off('request',observeFresh);}
  assert.equal(suspendCalls,1);await panel.locator('.risk-monitor-state').filter({hasText:'Рисков нет'}).waitFor();assert.match(await panel.locator('.risk-coverage').innerText(),/1 \/ 1/);assert.match(await dialog.locator('[data-risk-open-id="QA-C2"]').innerText(),/Сотрудничество приостановлено —/);
  await dialog.locator('[data-risk-open-id="QA-C2"]').click();await page.locator('.risk-excommunicado-stamp').waitFor();await page.locator('.risk-header-suspended').waitFor();assert.match(await page.locator('.dossier-card .dh').innerText(),/Активен/);assert.match(await page.locator('.r8.risk-suspended').innerText(),/Приостановлено/);{const state=page.locator('.r8.risk-suspended .risk-side-suspended');await state.waitFor();let stateColor='';for(let attempt=0;attempt<100;attempt++){stateColor=await state.evaluate(e=>e.isConnected?getComputedStyle(e).color:'').catch(()=> '');if(stateColor==='rgb(255, 122, 107)')break;await page.waitForTimeout(50);}assert.equal(stateColor,'rgb(255, 122, 107)');assert.equal(await state.innerText(),'Приостановлено');assert.equal(await state.getAttribute('title'),'Сотрудничество приостановлено');assert.equal(await state.evaluate(e=>getComputedStyle(e).whiteSpace),'nowrap');}assert.match(await page.locator('.risk-dossier-block').innerText(),/Сотрудничество приостановлено/);
  await roundStamp(page,page.locator('.dossier-card'));await shot(page,'suspended-'+viewport.height+'.png');
  clear=viewport.height===768;activeRisk=viewport.height===900;await page.evaluate(()=>window.RONA_CLIENT_REGISTER.enter());await target.locator('.risk-suspended-badge').waitFor();await page.waitForLoadState('networkidle');await target.locator('.risk-suspended-badge').click();dialog=page.locator('#risk-monitor-dialog');assert.ok(await dialog.locator('[data-risk-action="resume"]').isEnabled());await dialog.locator('[data-risk-open-id="QA-C2"]').click();const resume=page.locator('.counterparty-card-footer [data-risk-action="resume"]');await resume.waitFor();assert.ok(await resume.isEnabled());assert.equal(await resume.getAttribute('data-risk-accept-fingerprint'),resumeFp);await resume.click({trial:true});let centerHit=false;for(let attempt=0;attempt<40&&!centerHit;attempt++){centerHit=await page.evaluate(()=>{const n=document.querySelector('.counterparty-card-footer [data-risk-action="resume"]');if(!n?.isConnected)return false;n.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});const r=n.getBoundingClientRect();return n.isConnected&&r.width>0&&r.height>0&&n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));});if(!centerHit)await page.waitForTimeout(50);}assert.equal(centerHit,true,'resume footer button center must remain unobstructed after layout settles');await shot(page,'resume-footer-'+viewport.height+'.png');if(shotDir)await page.locator('.counterparty-card-footer').screenshot({path:resolve(shotDir,'resume-footer-row-'+viewport.height+'.png')});await resume.evaluate(n=>n.click());assert.equal(resumeCalls,0);await brandedDecision(()=>stableFooterClick('resume',resumeFp),false);assert.equal(resumeCalls,0);const [resumeResponse]=await Promise.all([page.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/companies/risk-monitor/resume')),brandedDecision(()=>stableFooterClick('resume',resumeFp))]);assert.equal(resumeResponse.status(),200);await page.locator('.risk-excommunicado-stamp').waitFor({state:'detached'});assert.equal(resumeCalls,1);assert.equal(await page.locator('.risk-footer-resume').count(),0);assert.equal(await page.locator('.risk-review-accepted').count(),0);assert.match(await page.locator('.risk-detail-status').innerText(),clear?/Явных рисков не найдено/:activeRisk?/Обнаружен риск/:/Проверка неполная/);await enterDirs();await target.waitFor();await page.waitForLoadState('networkidle');console.log('MANUAL_RESUME_WITH_RISK_PRESERVED',clear?'CLEAR':activeRisk?'RISK':'INCOMPLETE');
  // Several unresolved cards: no ambiguous bulk action; choose the specific second card.
  multi=true;accepted=false;clear=false;activeRisk=false;
  // The new directory identity must be bound before acting on its risk.
  // A rendered badge alone can precede the authoritative projection.
  const multiDirs=new Set(),multiRiskRequests=new Set(),multiDir=r=>{for(const suffix of ['/companies/register','/agents/cards'])if(isGet(r,suffix)&&r.status()===200)multiDirs.add(suffix);},multiRisk=r=>{if(multiDirs.size===2&&r.method()==='GET'&&new URL(r.url()).pathname.endsWith('/companies/risk-monitor'))multiRiskRequests.add(r);};
  page.on('response',multiDir);page.on('request',multiRisk);const multiProjection=page.waitForResponse(r=>multiRiskRequests.has(r.request())&&r.status()===200);
  try{await enterDirs();await multiProjection;assert.equal(multiDirs.size,2);}finally{page.off('response',multiDir);page.off('request',multiRisk);}
  await page.locator('[data-company="QA-C3"].filing-card .risk-incomplete-badge').waitFor();await page.waitForLoadState('networkidle');
  await panel.locator('[data-risk-details]').click();dialog=page.locator('#risk-monitor-dialog');assert.equal(await dialog.locator('footer [data-risk-action="accept"]').count(),0);
  const c3=dialog.locator('[data-risk-action="accept"][data-risk-accept-id="QA-C3"]'),c2=dialog.locator('[data-risk-action="accept"][data-risk-accept-id="QA-C2"]');
  assert.equal(await dialog.locator('.risk-detail-item [data-risk-action="accept"]').count(),2);assert.equal(await c3.getAttribute('data-risk-accept-fingerprint'),fpC);assert.equal(await c2.getAttribute('data-risk-accept-fingerprint'),fp);
  let releaseAccept;acceptHold=new Promise(r=>releaseAccept=r);try{
   const [started]=await Promise.all([page.waitForRequest(r=>r.method()==='POST'&&r.url().endsWith('/companies/risk-monitor/accept')&&r.postDataJSON()?.id==='QA-C3'),stableRiskClick(`#risk-monitor-dialog [data-risk-action="accept"][data-risk-accept-id="QA-C3"][data-risk-accept-fingerprint="${fpC}"]`)]);
   assert.deepEqual(started.postDataJSON(),{kind:'client',id:'QA-C3',issueFingerprint:fpC,confirm:true});for(let i=0;i<100&&acceptedCalls<2;i++)await page.waitForTimeout(20);assert.equal(acceptedCalls,2);
   assert.ok(await c3.isDisabled());assert.ok(await c2.isDisabled());await c2.evaluate(b=>b.click());assert.equal(acceptedCalls,2,'other risk cannot be accepted during held exact POST');
  }finally{releaseAccept();acceptHold=null;}await dialog.locator('.risk-detail-item').filter({hasText:'Тестовая компания Гамма'}).getByText('Риски приняты',{exact:false}).first().waitFor();assert.equal(acceptedCalls,2);
  assert.equal(otherAccepted,true);assert.equal(accepted,false);assert.equal(await dialog.locator('[data-risk-action="accept"][data-risk-accept-id="QA-C2"]').count(),1);
  await shot(page,'multi-'+viewport.height+'.png');
  await dialog.locator('[data-risk-close]').click();await dialog.waitFor({state:'detached'});
  // Same indicators for agent dossiers without changing signed/KYC authority.
  agentSuspended=true;agentRisk=true;await page.evaluate(()=>window.RONA_CLIENT_REGISTER.enter());const agentCard=page.locator('.agent-filing .filing-card');await agentCard.locator('.risk-suspended-badge').waitFor();await agentCard.click();await page.locator('.agent-dossier .risk-header-suspended').waitFor();assert.match(await page.locator('.agent-dossier .dh').innerText(),/Подписан/);assert.match(await page.locator('.r8.risk-suspended').innerText(),/Приостановлено/);{const state=page.locator('.r8.risk-suspended .risk-side-suspended');await state.waitFor();let stateColor='';for(let attempt=0;attempt<100;attempt++){stateColor=await state.evaluate(e=>e.isConnected?getComputedStyle(e).color:'').catch(()=> '');if(stateColor==='rgb(255, 122, 107)')break;await page.waitForTimeout(50);}assert.equal(stateColor,'rgb(255, 122, 107)');assert.equal(await state.innerText(),'Приостановлено');assert.equal(await state.getAttribute('title'),'Сотрудничество приостановлено');assert.equal(await state.evaluate(e=>getComputedStyle(e).whiteSpace),'nowrap');}
  await roundStamp(page,page.locator('.agent-dossier'));await shot(page,'suspended-agent-'+viewport.height+'.png');
 const agentResume=page.locator('.agent-dossier .counterparty-card-footer [data-risk-action="resume"]');assert.equal(await agentResume.getAttribute('data-risk-accept-fingerprint'),agentResumeFp);await agentResume.click({trial:true});await shot(page,'resume-agent-footer-'+viewport.height+'.png');if(shotDir)await page.locator('.agent-dossier .counterparty-card-footer').screenshot({path:resolve(shotDir,'resume-agent-footer-row-'+viewport.height+'.png')});
 const [ar]=await Promise.all([page.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/companies/risk-monitor/resume')),brandedDecision(()=>stableFooterClick('resume',agentResumeFp))]);assert.equal(ar.status(),200);await page.locator('.risk-excommunicado-stamp').waitFor({state:'detached'});assert.equal(agentResumeCalls,1);assert.match(await page.locator('.risk-detail-status').innerText(),/Проверка неполная/);assert.equal(await page.locator('.risk-footer-resume').count(),0);
  await page.waitForLoadState('networkidle');manualMode=true;clear=true;activeRisk=false;multi=false;accepted=false;otherAccepted=false;agentRisk=false;agentSuspended=false;
  const slot=async(action,label,rgb,token)=>{const a=page.locator('.counterparty-card-footer [data-risk-action="'+action+'"]');await a.waitFor();let g=null;for(let i=0;i<60&&!g;i++){g=await page.evaluate(({action,label,rgb,token})=>{const f=document.querySelector('.dossier-card .counterparty-card-footer'),a=f?.querySelector('[data-risk-action="'+action+'"]'),d=f?.querySelector('.counterparty-delete');if(!a?.isConnected||!d?.isConnected||a.disabled||a.textContent!==label||a.dataset.riskAcceptFingerprint!==token||getComputedStyle(a).color!==rgb)return null;const p=a.getBoundingClientRect(),q=d.getBoundingClientRect(),rem=parseFloat(getComputedStyle(document.documentElement).fontSize),ref=document.createElement('span');ref.textContent='EXCOMMUNICADO';ref.style.cssText='position:absolute;visibility:hidden;white-space:nowrap;font:var(--w-name) .94rem/1 var(--d);letter-spacing:.06em;padding:0 1.15rem';document.body.append(ref);const expectedW=ref.getBoundingClientRect().width;ref.remove();return p.width>0&&p.height>0?{w:p.width,h:p.height,expectedW,expectedH:2.55*rem,delta:Math.abs(p.bottom-q.bottom),gap:q.left-p.right,count:document.querySelectorAll('.dossier-card [data-risk-action="manual-suspend"],.dossier-card [data-risk-action="resume"]').length}:null;},{action,label,rgb,token});if(!g)await page.waitForTimeout(50);}assert.ok(g,action+' exact visible control');assert.equal(g.count,1);console.log('NATIVE_ACTION_SLOT',action,g);assert.ok(Math.abs(g.w-g.expectedW)<=.8,JSON.stringify(g));assert.ok(Math.abs(g.h-g.expectedH)<=.8,JSON.stringify(g));assert.ok(g.delta<=1&&g.gap>=8,JSON.stringify(g));return {a,g};};
  const clickDecision=(action,token)=>stableFooterClick(action,token);
  const sameSlot=(a,b)=>{assert.ok(Math.abs(a.w-b.w)<=.8);assert.ok(Math.abs(a.h-b.h)<=.8);assert.ok(Math.abs(a.gap-b.gap)<=1);};
  for(const kind of ['client','agent']){
   await page.waitForLoadState('networkidle');await enterDirs();const tile=kind==='client'?target:agentCard;await tile.waitFor();await tile.click();
   const token=kind==='client'?manualClientFp:manualAgentFp,resToken=kind==='client'?resumeFp:agentResumeFp,rawStatus=kind==='client'?/Явных рисков не найдено/:/Ожидает проверки/;
   const red=await slot('manual-suspend','EXCOMMUNICADO','rgb(255, 157, 146)',token);assert.equal(await page.locator('.risk-excommunicado-stamp').count(),0);assert.match(await page.locator('.risk-detail-status').innerText(),rawStatus);
   const before=manualCalls;await page.evaluate(()=>document.querySelector('.counterparty-card-footer [data-risk-action="manual-suspend"]').click());assert.equal(manualCalls,before);await clickDecision('manual-suspend',token);const confirmModal=page.locator('#box.counterparty-sanction-dialog');await confirmModal.waitFor();await confirmModal.locator('[data-sanction-confirm]').evaluate(b=>b.click());assert.equal(manualCalls,before);assert.ok(await confirmModal.isVisible());await page.keyboard.press('Escape');await confirmModal.waitFor({state:'detached'});assert.equal(manualCalls,before);await clickDecision('manual-suspend',token);await confirmModal.waitFor();assert.equal(await page.evaluate(()=>window.RONA_CLIENT_REGISTER.back()),true);await confirmModal.waitFor({state:'detached'});assert.equal(manualCalls,before);await brandedDecision(()=>clickDecision('manual-suspend',token),false);assert.equal(manualCalls,before);
   const [m]=await Promise.all([page.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/companies/risk-monitor/manual-suspend')),brandedDecision(()=>clickDecision('manual-suspend',token))]);assert.equal(m.status(),200);assert.equal(manualCalls,before+1);await page.locator('.risk-excommunicado-stamp').waitFor();
   const green=await slot('resume','Снять санкции','rgb(180, 255, 207)',resToken);sameSlot(green.g,red.g);assert.match(await page.locator('.risk-detail-status').innerText(),rawStatus);assert.equal(await page.locator('.risk-review-accepted').count(),0);
   const [rr]=await Promise.all([page.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/companies/risk-monitor/resume')),brandedDecision(()=>clickDecision('resume',resToken))]);assert.equal(rr.status(),200);await page.locator('.risk-excommunicado-stamp').waitFor({state:'detached'});const again=await slot('manual-suspend','EXCOMMUNICADO','rgb(255, 157, 146)',token);sameSlot(again.g,red.g);assert.match(await page.locator('.risk-detail-status').innerText(),rawStatus);assert.equal(await page.locator('.risk-review-accepted').count(),0);
   console.log('MANUAL_EXCOMMUNICADO_TOGGLE_PASS',kind,viewport);
  }
  assert.deepEqual(errors,[]);await page.close();
 }
 console.log('SYNTHETIC_BROWSER_RISK_ACCEPTANCE_PASS');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
