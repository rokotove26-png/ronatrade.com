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
const clients=names.map((legal_name,i)=>({client_id:'QA-C'+(i+1),legal_name,lifecycle_state:'ACTIVE',registration_country:i===5?'ZZ':'KG',profile:i===4?{logoAvailable:true}:{},agents:[],contracts:[],deals:[],applications:[],users:[]}));
const agents=names.slice(0,3).concat('Zulu Agent Risk').map((name,i)=>({id:'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),agent_id:'QA-A'+(i+1),agent_person_id:'QA-P'+(i+1),name,kind:'INDIVIDUAL',country:i===3?'ZZ':'KG',signed:true,profile_revision:'test',clients:[],profile:{},kyc_state:'PASSED'}));
const draftClient={...clients[0],client_id:'QA-DRAFT',legal_name:'Draft company',lifecycle_state:'DRAFT'};const riskAgentId=agents.at(-1).id;const draftAgent={...agents[0],id:'00000000-0000-4000-8000-000000000099',agent_id:'QA-DRAFT-AGENT',name:'Draft agent',signed:false};
const now=new Date().toISOString(),stale=new Date(Date.now()-48*3600000).toISOString();let phase='mixed',riskReads=0;
const finding={kind:'ENFORCEMENT',label:'Synthetic verified public-list match',sourceUrl:'https://example.com/public-list?private=not-shown#fragment',observedAt:now};
function riskProjection(){const items=[...clients.filter(c=>c.lifecycle_state==='ACTIVE').map(c=>({kind:'client',id:c.client_id,status:'CLEAR',checkedAt:now,findings:[]})),...agents.filter(a=>a.signed===true).map(a=>({kind:'agent',id:a.id,status:'CLEAR',checkedAt:now,findings:[]}))];const cRisk=items.find(x=>x.id==='QA-C6'),aRisk=items.find(x=>x.id===riskAgentId);if(phase==='mixed'||phase==='both'||phase==='retained'){Object.assign(cRisk,{status:'RISK',findings:[finding]});}if(phase==='retained'){cRisk.checkedAt=stale;cRisk.findings=[{...finding,observedAt:stale}];}if(phase==='both')Object.assign(aRisk,{status:'RISK',findings:[finding]});if(phase==='incomplete'){items[0].checkedAt=stale;items[1].status='INCOMPLETE';items.pop();}if(phase==='drafts'){items.push({kind:'client',id:draftClient.client_id,status:'INCOMPLETE',checkedAt:null,findings:[]},{kind:'agent',id:draftAgent.id,status:'PENDING',checkedAt:null,findings:[]});}return {checkedAt:now,companies:{status:phase==='mixed'||phase==='both'||phase==='retained'?'RISK':phase==='incomplete'||phase==='drafts'?'INCOMPLETE':'CLEAR',checkedAt:phase==='retained'?stale:phase==='drafts'?null:now},agents:{status:phase==='both'?'RISK':phase==='incomplete'||phase==='drafts'?'INCOMPLETE':'CLEAR',checkedAt:phase==='drafts'?null:now},items};}
const retired=new Set(),requests=[],previewNonces=new Map();
const json=(res,data)=>{res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify({ok:true,data}));};
const server=createServer((req,res)=>{const u=new URL(req.url,'http://127.0.0.1');
 if(u.pathname==='/portal/admin'){res.writeHead(200,{'content-type':'text/html','content-security-policy':csp});return res.end(html);}
 if(u.pathname==='/portal/admin-authority/companies/register')return json(res,{clients:(phase==='drafts'?[...clients,draftClient]:clients).filter(c=>!retired.has(c.client_id))});
 if(u.pathname==='/portal/admin-authority/companies/QA-C5/logo'){res.writeHead(200,{'content-type':'image/svg+xml'});return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="white"/><circle cx="50" cy="50" r="32" fill="#58a7c7"/></svg>');}
 if(u.pathname==='/portal/admin-authority/agents/cards')return json(res,{agents:(phase==='drafts'?[...agents,draftAgent]:agents).filter(a=>!retired.has(a.agent_person_id))});
 const retirement=u.pathname.match(/^\/portal\/admin-authority\/retirement\/(company|agent)\/([^/]+)\/(preview|execute)$/);
 if(retirement&&req.method==='POST'){
  const [,kind,id,action]=retirement;
  let body='';req.on('data',x=>body+=x);req.on('end',()=>{
   const p=JSON.parse(body||'{}');requests.push({kind,id,action,body:p});
   const deny=code=>{res.writeHead(409,{'content-type':'application/json'});res.end(JSON.stringify({ok:false,code}));};
   if(action==='preview'){
    if(id==='QA-C1')return deny('ACTIVE_DEALS_DECISION_REQUIRED');
    const operationId='synthetic-'+id,confirmationNonce='test-nonce-'+id;previewNonces.set(id,{operationId,confirmationNonce});
    return json(res,{operationId,confirmationNonce,preview:{entityType:kind.toUpperCase(),entityPublicId:id,impact:{clientBindings:1,agentAssignments:0,agentBindings:0,companyAssignments:1}}});
   }
   const expected=previewNonces.get(id);
   if(!expected||p.operationId!==expected.operationId||p.confirmationNonce!==expected.confirmationNonce)return deny('RETIREMENT_CONFIRMATION_INVALID');
   if(id==='QA-P2')return deny('RETIREMENT_PREFLIGHT_STALE');
   retired.add(id);return json(res,{status:'COMPLETED',retired:true});
  });return;
 }
 if(u.pathname==='/portal/admin-authority/companies/risk-monitor'){riskReads++;if(phase==='down'){res.writeHead(503,{'content-type':'application/json'});return res.end(JSON.stringify({ok:false,code:'RISK_MONITOR_UNAVAILABLE'}));}return json(res,riskProjection());}
 if(u.pathname.startsWith(prefix)){const f=resolve(roots,decodeURIComponent(u.pathname.slice(prefix.length)));if(f.startsWith(roots+sep)&&existsSync(f)&&statSync(f).isFile()){res.writeHead(200,{'content-type':mime[extname(f)]||'application/octet-stream'});return createReadStream(f).pipe(res);}}
 res.writeHead(404);res.end();});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
let browser;try{
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
 for(const viewport of [{width:1920,height:1080},{width:390,height:844}]){
  retired.clear();requests.length=0;previewNonces.clear();
  const page=await browser.newPage({viewport,reducedMotion:'reduce'});page.setDefaultTimeout(20000);const errors=[];page.on('pageerror',e=>errors.push(String(e)));await page.routeWebSocket('wss://sxawrwzeobaqwwmlkzws.supabase.co/**',ws=>ws.close());await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());await page.goto(origin+'/portal/admin?page=people');
  const dialog=page.locator('.counterparty-retirement-dialog'),confirm=dialog.locator('[type=submit]'),cancel=dialog.locator('[data-cr-cancel]');
  const reveal=async(kind,id)=>{const sel=kind==='client'?'[data-company="'+id+'"]':'[data-ar-card="'+id+'"]';const target=page.locator('.drw '+sel);if(!await target.count()){const boxes=page.locator('[data-stack="'+kind+'"] [data-registry-toggle]');const index=await boxes.evaluateAll((es,id)=>es.findIndex(e=>JSON.parse(e.dataset.registryDrawer).includes(id)),id);assert.ok(index>=0,'record must belong to a real drawer');await boxes.nth(index).click();await target.waitFor();}return target;};const openCompany=async(id)=>{await reveal('client',id);await page.locator('[data-company="'+id+'"]').first().click();await page.locator('.dossier-card [data-cr="delete-counterparty"]').waitFor();};
  const openAgent=async(id)=>{await reveal('agent',id);await page.locator('[data-ar-card="'+id+'"]').first().click();await page.locator('.agent-dossier [data-ar="delete-counterparty"]').waitFor();};
  const button=page.locator('.dossier-card .counterparty-delete');
  await page.locator('.filing-caption .agent-count9').filter({hasText:'Всего агентов: 4'}).waitFor();
  assert.equal(await button.count(),0,'delete only on an open dossier');
  await openCompany('QA-C1');await button.click();await dialog.getByText('Удаление заблокировано',{exact:false}).waitFor();assert.equal(await confirm.isEnabled(),false);await cancel.click();assert.equal(requests.filter(x=>x.action==='execute').length,0);
  await page.locator('#back').click();
  await openCompany('QA-C5');const geometry=await button.evaluate(e=>{const b=e.getBoundingClientRect(),f=e.parentElement.getBoundingClientRect(),a=e.closest('article').getBoundingClientRect();return {right:Math.abs(b.right-f.right),footerIsLast:e.parentElement===e.closest('article').lastElementChild,within:b.right<=a.right+1,padding:getComputedStyle(e).backgroundImage};});
  assert.ok(geometry.right<1&&geometry.within&&geometry.footerIsLast);assert.match(geometry.padding,/linear-gradient/);
  await button.click();await dialog.getByText('Пользовательские привязки:',{exact:false}).waitFor();assert.equal(await confirm.isEnabled(),true);await cancel.click();assert.equal(requests.filter(x=>x.action==='execute').length,0);
  await button.click();await dialog.getByText('Пользовательские привязки:',{exact:false}).waitFor();await confirm.click();await page.locator('.filing-reg .cnt9').filter({hasText:'Всего компаний: 5'}).waitFor();assert.equal(await page.locator('[data-stack="client"] [data-registry-toggle]').evaluateAll(es=>es.some(e=>JSON.parse(e.dataset.registryDrawer).includes('QA-C5'))),false);assert.equal(await page.locator('[data-stack="client"] [data-registry-toggle]').evaluateAll(es=>es.some(e=>JSON.parse(e.dataset.registryDrawer).includes('QA-C4'))),true);
  await openAgent(agents[1].id);await button.click();await dialog.getByText('Доступы агента:',{exact:false}).waitFor();await confirm.click();await dialog.getByText('Данные изменились',{exact:false}).waitFor();await cancel.click();assert.equal(retired.has('QA-P2'),false);await page.locator('#back').click();
  await openAgent(agents[0].id);await button.click();await dialog.getByText('Доступы агента:',{exact:false}).waitFor();await confirm.click();await page.locator('.agent-count9').filter({hasText:'Всего агентов: 3'}).waitFor();assert.equal(await page.locator('[data-ar-card="'+agents[0].id+'"]').count(),0);assert.equal(await page.locator('[data-ar-card="'+agents[1].id+'"]').count(),1);
  assert.deepEqual(requests.filter(x=>x.action==='execute').map(x=>[x.kind,x.id]),[['company','QA-C5'],['agent','QA-P2'],['agent','QA-P1']]);assert.deepEqual(errors,[]);console.log('COUNTERPARTY_RETIREMENT_BROWSER_PASS',viewport.width,JSON.stringify({deleted:[...retired],attempts:requests.length}));await page.close();
 }
 console.log('COUNTERPARTY_RETIREMENT_REAL_BROWSER=PASS');
}finally{server.closeAllConnections?.();await browser?.close();await new Promise(r=>server.close(r));}
