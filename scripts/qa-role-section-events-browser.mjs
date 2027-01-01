import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,existsSync,statSync,createReadStream} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
const root=resolve('dist/assets/portal-ecosystem-v2'),prefix='/assets/portal-ecosystem-v2/';
const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.woff2':'font/woff2'};
const C={client_id:'QA-C',contract_id:'QA-CON',legal_name:'Synthetic scoped client'};
const agentId='00000000-0000-4000-8000-000000000001';let agentName='Synthetic agent before access';const agentCard={id:agentId,agent_id:'QA-AGENT-CARD',kind:'INDIVIDUAL',country:'KG',signed:true,contract_number:'QA-CON',kyc_state:'PASSED',clients:[],profile:{email:'qa@example.invalid'},users:[],access_actions:['create']};
const card={...C,registration_country:'KG',lifecycle_state:'ACTIVE',profile:{},agents:[],contracts:[],deals:[],applications:[],users:[]};let name=card.legal_name,regRead=0,agentRead=0,riskRead=0,adminVersions=0,clientVersions=0,adminMonitor=0,roleMonitor=0,adminVersion=1,pubVersion=1,suspended=false,risk='CLEAR';const now=new Date().toISOString();
const json=(res,data,code=200)=>{res.writeHead(code,{'content-type':'application/json'});res.end(JSON.stringify(code===200?{ok:true,data}:{ok:false}));};
const server=createServer((req,res)=>{const u=new URL(req.url,'http://127.0.0.1');if(req.method!=='GET')return json(res,null,405);
 if(/^\/portal\/(admin|client|agent)$/.test(u.pathname)){res.writeHead(200,{'content-type':'text/html'});return res.end(readFileSync('dist'+u.pathname+'.html'));}
 if(u.pathname==='/portal/admin-authority/companies/register'){regRead++;return json(res,{clients:[{...card,legal_name:name}]});}
 if(u.pathname==='/portal/admin-authority/agents/cards'){agentRead++;return json(res,{agents:[{...agentCard,name:agentName}]});}
 if(u.pathname==='/portal/admin-authority/companies/risk-monitor'){riskRead++;return json(res,{checkedAt:now,companies:{status:risk,checkedAt:now},agents:{status:'CLEAR',checkedAt:now},items:[{kind:'client',id:C.client_id,status:risk,checkedAt:now,findings:risk==='RISK'?[{kind:'ENFORCEMENT',label:'Synthetic finding',sourceUrl:'https://example.invalid/risk',observedAt:now}]:[]},{kind:'agent',id:agentId,status:'CLEAR',checkedAt:now,findings:[]}]});}
 if(u.pathname==='/portal/admin-authority/prices/versions'){adminVersions++;return json(res,{source:'FORMULA_PRICE_VERSIONS_V1',prices:{version:adminVersion,updatedAt:now},publications:{version:pubVersion,updatedAt:now}});}
 if(u.pathname==='/portal/admin-authority/prices/formula-monitor'){adminMonitor++;return json(res,{source:'FORMULA_DRAFT_MONITOR_V1',asOf:now.slice(0,10),items:[],monitors:{}});}
 if(u.pathname==='/portal/api/v1/client/bootstrap')return json(res,{contexts:[C],selected_context:C});
 const directScope=u.searchParams.get('clientId')===C.client_id&&u.searchParams.get('contractId')===C.contract_id;
 if(u.pathname==='/portal/api/v1/client/cooperation-status')return directScope?json(res,{client_id:C.client_id,contract_id:C.contract_id,suspended}):json(res,null,403);
 if(u.pathname==='/portal/api/v1/client/context')return directScope?json(res,{projection_contract:'ADMIN_CLIENT_SERVER_V1',contract:C,applications:[],deals:[],documents:[],payments:[],prices:[]}):json(res,null,403);
 if(u.pathname==='/portal/api/v1/agent/bootstrap')return json(res,{agentPersonId:'QA-AGENT',displayAlias:'Synthetic agent',directoryStatus:'READY',directoryClients:[]});
 if(u.pathname==='/portal/api/v1/agent/cooperation-status')return json(res,{agent_person_id:'QA-AGENT',suspended});
 if(u.pathname==='/portal/api/v1/agent/commercial-proposals')return json(res,{source:'AGENT_CP_LIST_V1',publishedAt:null,items:[]});
 if(u.pathname.endsWith('/published-prices-versions')){clientVersions++;return suspended||u.pathname.includes('/client/')&&!directScope?json(res,null,403):json(res,{publications:pubVersion,assets:1});}
 if(u.pathname.endsWith('/published-prices-monitor')){roleMonitor++;return suspended?json(res,null,403):json(res,{source:'FORMULA_PRICE_PUBLISHED_MONITOR_V1',publishedAt:'2026-12-31T12:00:00.123456+00:00',asOf:now.slice(0,10),versions:{publications:pubVersion,assets:1},items:[]});}
 if(u.pathname.startsWith(prefix)){const f=resolve(root,decodeURIComponent(u.pathname.slice(prefix.length)));if(f.startsWith(root+sep)&&existsSync(f)&&statSync(f).isFile()){res.writeHead(200,{'content-type':mime[extname(f)]||'application/octet-stream'});return createReadStream(f).pipe(res);}}
 res.writeHead(404);res.end();});await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const wait=async(fn,label)=>{for(let n=0;n<100;n++){if(await fn())return;await new Promise(r=>setTimeout(r,80));}throw Error('timeout '+label)};
async function open(role){const page=await browser.newPage({viewport:{width:1366,height:768},reducedMotion:'reduce'}),sockets=new Map(),errors=[];page.on('pageerror',e=>errors.push(String(e)));await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());await page.routeWebSocket('**/*',ws=>ws.onMessage(m=>{const j=JSON.parse(String(m));if(j.event==='phx_join'){sockets.set(j.topic,ws);ws.send(JSON.stringify({topic:j.topic,event:'phx_reply',ref:j.ref,payload:{status:'ok'}}));}}));await page.goto(origin+'/portal/'+role+'?page=home',{waitUntil:'domcontentloaded'});return {page,errors,emit(topic,domain,version){assert.ok(sockets.has(topic),topic);sockets.get(topic).send(JSON.stringify({topic,event:'postgres_changes',payload:{data:{record:{domain,version}}}}));},joined:topic=>sockets.has(topic)};}
const registry='realtime:rona-risk-registry-updates',adminPrice='realtime:rona-price-monitor-updates',rolePrice='realtime:rona-price-publication-updates';
const badge=(p,sec)=>p.locator('#N [data-go="'+sec+'"] .section-event-dot');
try{
 const a=await open('admin');await wait(()=>riskRead>=1&&adminVersions>=1,'admin authenticated baseline');await a.page.waitForTimeout(500);assert.equal(await badge(a.page,'people').count(),0);assert.equal(await badge(a.page,'prices').count(),0);assert.equal(adminMonitor,0,'no heavy initial price read');
 const base=regRead; a.emit(registry,'FINANCE',2);await a.page.waitForTimeout(400);assert.equal(regRead,base);a.emit(registry,'REGISTRY',3);await wait(()=>regRead>base,'same registry private read');await a.page.waitForTimeout(350);assert.equal(await badge(a.page,'people').count(),0,'same exact scoped projection is not an event');
 name='Synthetic changed legal name';risk='RISK';a.emit(registry,'REGISTRY',4);await badge(a.page,'people').waitFor();await a.page.locator('#N [data-go=people]').click();await a.page.locator('[data-company="QA-C"]').filter({hasText:name}).waitFor();assert.equal(await badge(a.page,'people').count(),0);
 // The actual agent access form must own its pending input. A remote event
 // arriving during the modal is queued and does not issue another read/paint.
 await a.page.locator('[data-ar-card="'+agentId+'"]').click();const access=a.page.locator('[data-ar="access-create"]');await access.click();const form=a.page.locator('dialog.agent-access-dialog[open]');await form.locator('[name=login]').fill('pending-qa-login');
 const holdCounts=[regRead,agentRead,riskRead];agentName='Synthetic agent after external event';a.emit(registry,'REGISTRY',5);await a.page.waitForTimeout(600);assert.deepEqual([regRead,agentRead,riskRead],holdCounts,'open access action defers all background registry reads');assert.equal(await form.locator('[name=login]').inputValue(),'pending-qa-login');await form.locator('[data-cancel]').click();await a.page.locator('.agent-dossier h1').filter({hasText:agentName}).waitFor();await a.page.waitForTimeout(500);
 // A request already in flight must also be discarded if modal opens before
 // its response. The actual post-dialog current read, not stale reply, paints.
 let release,seenHeld;const held=new Promise(r=>seenHeld=r),gate=new Promise(r=>release=r);let once=true;const route=async r=>{if(!once)return r.continue();once=false;const response=await r.fetch();seenHeld();await gate;return r.fulfill({response});};await a.page.route('**/agents/cards',route);
 agentName='Synthetic agent intermediate';a.emit(registry,'REGISTRY',6);await held;await access.click();await form.locator('[name=login]').fill('second-pending-qa-login');release();await a.page.waitForTimeout(500);assert.equal(await form.locator('[name=login]').inputValue(),'second-pending-qa-login');assert.match(await a.page.locator('.agent-dossier h1').textContent(),/after external event/);await a.page.unroute('**/agents/cards',route);agentName='Synthetic agent final authoritative';await form.locator('[data-cancel]').click();await a.page.locator('.agent-dossier h1').filter({hasText:agentName}).waitFor();console.log('REGISTRY_ACCESS_MODAL_DEFERRED_AND_STALE_REPLY_DISCARDED_PASS');
 await a.page.locator('#N [data-go=home]').click();
 // A profile/link-only mutation has no REGISTRY marker. An intentional reentry
 // must still fetch current authoritative cards with the same connected socket.
 const beforeReturn=[regRead,agentRead];name='Synthetic current profile without marker';agentName='Synthetic current link without marker';assert.ok(a.joined(registry));
 await a.page.locator('#N [data-go=people]').click();await a.page.locator('[data-company="QA-C"]').filter({hasText:name}).waitFor();await a.page.locator('[data-ar-card="'+agentId+'"]').filter({hasText:agentName}).waitFor();assert.ok(regRead>beforeReturn[0]&&agentRead>beforeReturn[1]);await a.page.locator('#N [data-go=home]').click();console.log('REGISTRY_CONNECTED_REENTRY_WITHOUT_MARKER_PASS');
 // Actual owner-only versions, not the public revision hint, cause the mark.
 assert.ok(a.joined(adminPrice));a.emit(adminPrice,'PRICES',2);await a.page.waitForTimeout(500);assert.equal(await badge(a.page,'prices').count(),0);adminVersion=3;a.emit(adminPrice,'PRICES',3);await badge(a.page,'prices').waitFor();assert.equal(adminMonitor,0);await a.page.locator('#N [data-go=prices]').click();await wait(()=>adminMonitor===1,'deferred admin price read');assert.equal(await badge(a.page,'prices').count(),0);assert.deepEqual(a.errors,[]);await a.page.close();
 for(const role of ['client','agent']){
  const before=clientVersions,monitorBefore=roleMonitor,b=await open(role);await wait(()=>clientVersions>before,role+' scoped first-home marker');await wait(()=>b.joined(rolePrice),role+' socket joined');await b.page.waitForTimeout(200);assert.equal(await badge(b.page,'prices').count(),0);assert.equal(roleMonitor,monitorBefore);
  b.emit(rolePrice,'PRICE_PUBLICATIONS',pubVersion+1);await b.page.waitForTimeout(300);assert.equal(await badge(b.page,'prices').count(),0,'unconfirmed global hint cannot notify');pubVersion+=2;b.emit(rolePrice,'PRICE_PUBLICATIONS',pubVersion);await badge(b.page,'prices').waitFor();assert.equal(roleMonitor,monitorBefore);await b.page.locator('#N [data-go=prices]').click();await wait(()=>roleMonitor>monitorBefore,role+' deferred actual price read');assert.equal(await badge(b.page,'prices').count(),0);assert.deepEqual(b.errors,[]);await b.page.close();
 }
 console.log('ROLE_SECTION_EVENTS_FIRST_LOGIN_SCOPE_DIFF_PASS');
}finally{await browser.close();server.closeAllConnections();server.close();}
