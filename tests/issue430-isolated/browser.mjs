import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import postgres from 'postgres';
import {chromium} from 'playwright';
// No environment token or production endpoint is used. Refuse non-loopback DBs
// and refuse any external fetch. The browser likewise permits only loopback.
const dbUrl=String(process.env.ISSUE430_TEST_DATABASE_URL||'');
const dbTarget=new URL(dbUrl);assert.equal(dbTarget.hostname,'127.0.0.1');assert.equal(dbTarget.pathname,'/issue430_qa');
const db=postgres(dbUrl,{prepare:false,max:2});
assert.match((await db`select version() as version`)[0].version,/PostgreSQL 17\./);
assert.equal((await db`select current_database() as name`)[0].name,'issue430_qa');
assert.equal((await db`select to_regnamespace('portal_private') as existing`)[0].existing,null,'empty disposable DB required');
await db.unsafe(await readFile(new URL('./fixture.sql',import.meta.url),'utf8'));
const suspensionMigration=await readFile('supabase/migrations/20261230134500_risk_monitor_acceptance_v5.sql','utf8');
const suspensionStart=suspensionMigration.indexOf('create function portal_private.risk_monitor_company_suspended_v1('), suspensionEnd=suspensionMigration.indexOf('revoke all on function portal_private.risk_monitor_company_suspended_v1',suspensionStart);
assert.ok(suspensionStart>=0&&suspensionEnd>suspensionStart);
await db.unsafe(suspensionMigration.slice(suspensionStart,suspensionEnd));
// Actual invoice eligibility SQL is required by the current document projection,
// even for legacy documents. The synthetic relation is deliberately empty.
const invoiceMigration=await readFile('supabase/migrations/20270102063000_monitoring_invoice_upload_send_v1.sql','utf8');
const invoiceStart=invoiceMigration.indexOf('CREATE FUNCTION portal_private.monitoring_invoice_registered_deal_v1('),invoiceEnd=invoiceMigration.indexOf('REVOKE ALL ON FUNCTION portal_private.monitoring_invoice_registered_deal_v1',invoiceStart);
assert.ok(invoiceStart>=0&&invoiceEnd>invoiceStart);
await db.unsafe(invoiceMigration.slice(invoiceStart,invoiceEnd));

const {monitoringCompanyCounts}=await import('../../supabase/functions/rona-portal-api/monitoring-company-metric-v1.mjs');
const {readClientCooperationStatus}=await import('../../supabase/functions/rona-portal-api/cooperation-status-v1.mjs');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const jwt=n=>[Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url'),Buffer.from(JSON.stringify({sub:id(100+n),session_id:id(200+n),exp:Math.floor(Date.now()/1000)+3600})).toString('base64url'),'SYNTHETIC_LOCAL_SIGNATURE'].join('.');
const tokenA=jwt(1),tokenC=jwt(2);const tokens=new Map([[tokenA,id(101)],[tokenC,id(102)]]);
const dist=resolve('dist');const html=await readFile(dist+'/portal/client.html','utf8');assert.match(html,/data-rona-visual-canon="ecosystem-v2"/);
const nativeFetch=globalThis.fetch;let server,origin,router,middleware,bootstrapRoute,contextRoute,gatewayRoute,shared,bootstrapFn,contextFn,directoryHandler;
let bootstrapFailureOnce=false,delayB=0;const apiLog=[];
const json=(value,status=200)=>Response.json(value,{status,headers:{'cache-control':'no-store'}});
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.json':'application/json','.png':'image/png'};
// The production auth helper calls a local synthetic GoTrue-compatible provider
// which recognizes only the two ephemeral test session strings. Session and
// company/deal/document access are then resolved by actual PostgreSQL queries.
server=createServer(async(req,res)=>{try{
 const u=new URL(req.url,origin),request=new Request(u,{method:req.method,headers:req.headers});let out;
 if(u.pathname==='/auth/v1/user'){const user=tokens.get(String(req.headers.authorization||'').replace(/^Bearer /,''));out=user?json({id:user,aud:'authenticated',role:'authenticated',email:'synthetic@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}):json({message:'invalid local session'},401);}
 else if(u.pathname==='/portal/client'){out=await middleware({request,next:()=>router({request,next:()=>new Response(html,{headers:{'content-type':mime['.html']}})})});}
 else if(u.pathname==='/portal/api/v1/client/bootstrap'){if(bootstrapFailureOnce){out=json({ok:false,code:'SYNTHETIC_RETRY'},503);}else out=await bootstrapRoute({request});}
 else if(u.pathname==='/portal/api/v1/client/context')out=await contextRoute({request});
 else if(u.pathname==='/portal/api/v1/client/cooperation-status')out=await gatewayRoute({request});
 else if(u.pathname.startsWith('/assets/')){const f=resolve(dist,u.pathname.slice(1));assert.ok(f.startsWith(dist+sep));out=new Response(await readFile(f),{headers:{'content-type':mime[extname(f)]||'application/octet-stream'}});}
 else if(u.pathname==='/portal/login')out=new Response('Synthetic login required',{status:401,headers:{'content-type':'text/plain'}});
 else out=json({ok:false,code:'SYNTHETIC_NOT_IMPLEMENTED'},404);
 res.writeHead(out.status,Object.fromEntries(out.headers));res.end(Buffer.from(await out.arrayBuffer()));
 }catch(error){console.error('ISOLATED_HANDLER_ERROR',error.message);if(!res.headersSent)res.writeHead(500);res.end('SYNTHETIC_HANDLER_FAILURE');}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
// Node hosts the exact current TS modules. Deno's ordinary serve wrapper is
// retained as a function composer (no external listener); only the runtime
// environment adapter is synthetic. No secrets or real tokens are supplied.
const env={SUPABASE_DB_URL:dbUrl,SUPABASE_URL:origin,SUPABASE_ANON_KEY:'synthetic-local-publishable'};
globalThis.Deno={env:{get:k=>env[k]},serve:(first,second)=>typeof first==='function'?first:second};
// Minimal Pages HTML stream transformer supporting the actual head/body
// injections; this fixture does not emulate auth or any response projection.
globalThis.HTMLRewriter=class{handlers=[];on(s,h){this.handlers.push([s,h]);return this}transform(r){const handlers=this.handlers;return new Response(new ReadableStream({async start(c){let s=await r.text();for(const [selector,h] of handlers){let before='',after='';h.element({prepend(v){before+=v},append(v){after+=v}});s=s.replace(new RegExp('<'+selector+'(?:\\s[^>]*)?>','i'),m=>m+before).replace(new RegExp('</'+selector+'>','i'),m=>after+m)}c.enqueue(Buffer.from(s));c.close()}}),{status:r.status,statusText:r.statusText,headers:r.headers})}};
try{
 // Execute the current directory routine's exact query and mapping against
 // PostgreSQL. The module also imports a production-only remote Edge runtime;
 // isolate only the bounded routine, without copying or rewriting its SQL.
 const source=await readFile('supabase/functions/rona-portal-api/bootstrap.ts','utf8');
 const begin=source.indexOf('async function authoritativeCompanyDirectory('),end=source.indexOf('const nativeServe:any',begin);assert.ok(begin>=0&&end>begin);
 const routine=source.slice(begin,end).replace('(contexts:any[]):Promise<any[]>','(contexts)').replaceAll('ctx:any','ctx').replaceAll('index:number','index').replaceAll('row:any','row').replaceAll('x:any','x');
 const directory=new Function('enrichmentSql','DIRECTORY_SOURCE','DOCUMENTS_PREDICATE',routine+';return authoritativeCompanyDirectory;')(db,'AUTHORITATIVE_AUTHORIZED_CONTEXT_DIRECTORY_DB','CURRENT_EFFECTIVE_CONTRACTUAL_ONLY');
 // Use the actual current outer Edge's exact scoped count attachment, not a
 // fabricated company row or duplicated eligibility rule.
 const enrichStart=source.indexOf('payload.data.company_directory=directory.map('),enrichEnd=source.indexOf('payload.data.company_directory_source=',enrichStart);assert.ok(enrichStart>=0&&enrichEnd>enrichStart);
 const enrich=new Function('directory','contexts','const payload={data:{}};'+source.slice(enrichStart,enrichEnd).replaceAll('row:any','row').replaceAll('i:number','i')+'return payload.data.company_directory;');

 shared=await import('../../supabase/functions/rona-portal-api/shared.ts');
 ({clientBootstrap:bootstrapFn}=await import('../../supabase/functions/rona-portal-api/client.ts'));
 ({clientContext:contextFn}=await import('../../supabase/functions/rona-portal-api/phase5d.ts'));
 directoryHandler=async request=>{const c=await shared.authenticate(request);if(!c||!c.roles.includes('CLIENT'))return json({ok:false},401);const data=await bootstrapFn(c),counts=await monitoringCompanyCounts(db,c,data.contexts);assert.ok(Array.isArray(counts));data.contexts=data.contexts.map((row,i)=>({...row,monitoring_deals_total:counts[i]}));return json({ok:true,data:{...data,company_directory:enrich(await directory(data.contexts),data.contexts),company_directory_source:'AUTHORITATIVE_AUTHORIZED_CONTEXT_DIRECTORY_DB',company_directory_documents_predicate:'CURRENT_EFFECTIVE_CONTRACTUAL_ONLY'}});};
 globalThis.fetch=async (input,init)=>{
  const u=new URL(typeof input==='string'||input instanceof URL?String(input):input.url);
  if(u.origin===origin)return nativeFetch(input,init);
  // Pages uses a fixed public project *address* in code; intercept before I/O,
  // dispatch solely to the local DB/current function imports, never the network.
  if(u.hostname!=='sxawrwzeobaqwwmlkzws.supabase.co')throw Error('OUTBOUND_NETWORK_FORBIDDEN');
  const request=new Request(origin+u.pathname+u.search,{method:init?.method||'GET',headers:init?.headers});
  if(u.pathname.endsWith('/session/authority')){const c=await shared.authenticate(request);return c?json({ok:true,authority:'PORTAL_SESSION_AUTHORITY_V1',user:{roles:c.roles}}):json({ok:false},401);}
  if(u.pathname.endsWith('/v1/client/bootstrap'))return directoryHandler(request);
  if(u.pathname.endsWith('/v1/client/cooperation-status')){
   const c=await shared.authenticate(request);if(!c||!c.roles.includes('CLIENT'))return json({ok:false},401);
   const data=await readClientCooperationStatus(db,c,u.searchParams.get('clientId'),u.searchParams.get('contractId'));
   return data?json({ok:true,data}):json({ok:false,code:'COOPERATION_SCOPE_UNAVAILABLE'},404);
  }
  if(u.pathname.endsWith('/v1/client/context')){
   const c=await shared.authenticate(request);if(!c)return json({ok:false},401);
   const clientId=u.searchParams.get('clientId'),contractId=u.searchParams.get('contractId');
   try{const data=await contextFn(c,clientId,contractId);if(data.contract?.client_id===clientId&&data.contract?.contract_id===contractId){const counts=await monitoringCompanyCounts(db,c,[data.contract]);assert.ok(Array.isArray(counts));data.monitoring_deals_total=counts[0];}apiLog.push({clientId,contractId,payments:data.payments.map(p=>p.payment_id),deals:data.deals.map(d=>d.deal_id)});if(clientId==='QA-B'&&delayB)await new Promise(r=>setTimeout(r,delayB));return json({ok:true,data:{...data,projection_contract:'ADMIN_CLIENT_SERVER_V1'}});}
   catch(e){if(e.code==='CONTEXT_NOT_FOUND')return json({ok:false,code:'CONTEXT_NOT_FOUND'},404);throw e;}
  }
  if(u.pathname.endsWith('/portal_client_recent_event_results_v1'))return json([]);
  if(u.pathname.endsWith('/rona-owner-acceptance/client/bootstrap'))return json({ok:false},403);
  throw Error('SYNTHETIC_ROUTE_NOT_ALLOWED');
 };
 ({onRequest:router}=await import('../../functions/portal/[[path]].js'));
 ({onRequest:middleware}=await import('../../functions/portal/_middleware.js'));
 ({onRequest:bootstrapRoute}=await import('../../functions/portal/api/v1/client/bootstrap.js'));
 ({onRequest:contextRoute}=await import('../../functions/portal/api/v1/client/context.js'));
 ({onRequest:gatewayRoute}=await import('../../functions/portal/api/[[path]].js'));
 const browser=await chromium.launch({...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{}),headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const unauth=await nativeFetch(origin+'/portal/api/v1/client/context?clientId=QA-A&contractId=QA-CONTRACT-A');assert.equal(unauth.status,401);
  const missing=await nativeFetch(origin+'/portal/client',{redirect:'manual'});assert.equal(missing.status,303);assert.match(missing.headers.get('location'),/\/portal\/login/);
  const ctx=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  await ctx.addCookies([{name:'rona_portal_at',value:tokenA,url:origin+'/portal',httpOnly:true,sameSite:'Lax'}]);
  await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  if(ctx.routeWebSocket)await ctx.routeWebSocket('**/*',ws=>ws.close());
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  // CSP is the actual production policy: do not use waitForFunction (string eval).
  const poll=async(fn,arg)=>{for(let i=0;i<200;i++){const value=await page.evaluate(fn,arg);if(value)return value;await page.waitForTimeout(50);}throw Error('ISSUE430_CURRENT_BROWSER_STATE_TIMEOUT');};
  const ready=async()=>{await page.locator('#N [data-go="firms"]').click();await page.locator('#L .cf-firms button').first().waitFor();assert.equal(await page.locator('#L .cf-firms button').count(),2);assert.equal(await page.locator('.pass,.passes').count(),0);await poll(()=>window.RONA_CLIENT_FIRMS_VIEW?.shown.length===2);assert.equal(await page.evaluate(()=>window.RONA_CLIENT_CONTEXT.getAuthorizedContexts().map(c=>c.client_id).join(',')),'QA-A,QA-B');};
  await page.goto(origin+'/portal/client',{waitUntil:'domcontentloaded'});await ready();
  const select=async i=>{await page.locator(`#L [data-x="open:${i}"]`).click();await page.locator('[data-x="use"]').click();await poll(i=>window.RONA_CLIENT_CONTEXT.getCurrentContext()?.client_id===['QA-A','QA-B'][i],i);await poll(i=>window.RONA_CLIENT_FIRMS_VIEW?.working===i&&window.RONA_CLIENT_FIRMS_VIEW.selected===i&&document.querySelector('#L .cf-firms [aria-current=true]')?.getAttribute('data-x')==='open:'+i,i);};
  await select(0);const boot=await page.evaluate(async()=>await (await fetch('/portal/api/v1/client/bootstrap')).json());assert.equal(boot.data.company_directory_source,'AUTHORITATIVE_AUTHORIZED_CONTEXT_DIRECTORY_DB');assert.deepEqual(boot.data.company_directory.map(d=>[d.client_id,d.applications_total,d.deals_total,d.monitoring_deals_total,d.documents_total]),[['QA-A',1,1,0,3],['QA-B',2,1,0,2]]);
  const metrics=await poll(()=>{const dl=document.querySelector('#R .cf-facts');if(!dl)return false;const m=Object.fromEntries([...dl.querySelectorAll('dt')].map(dt=>[dt.textContent,dt.nextElementSibling.textContent]));return m['Сделок']==='0'&&m['Документов']==='3'?m:false;});assert.equal(metrics['Сделок'],'0');assert.equal(metrics['Документов'],'3');
  // Read the current selected card geometry and identity in the same frame;
  // reactive directory repaint can replace a node between locator calls.
  const selectedRect=async(clientId)=>{return await poll(id=>{const view=window.RONA_CLIENT_FIRMS_VIEW,scene=document.querySelector('#client-firms-scene'),el=document.querySelector('#L .cf-firms [aria-current=true]');if(window.RONA_CLIENT_CONTEXT.getCurrentContext()?.client_id!==id||!view?.active||!scene?.isConnected||scene.hidden||!el?.isConnected||view.selected!==view.working)return false;const card=view.shown.find(x=>x.i===view.working);const h=card?.hull;if(h?.length!==4||Math.abs(card.x)>.01||card.use<.99)return false;const xs=h.map(x=>x[0]),ys=h.map(x=>x[1]),width=Math.max(...xs)-Math.min(...xs),height=Math.max(...ys)-Math.min(...ys);return width>0&&height>0?{width,height}:false;},clientId);};
  const rect=await selectedRect('QA-A');assert.ok(rect.width>0&&rect.height>0);await select(1);await select(0);const same=await selectedRect('QA-A');assert.ok(Math.abs(rect.width-same.width)<1.5&&Math.abs(rect.height-same.height)<1.5);
  // Delay B while concurrently returning to A; the actual current renderer
  // must not paint B after the switch, and financial objects never cross scope.
  delayB=800;const bBefore=apiLog.filter(x=>x.clientId==='QA-B').length;await page.evaluate(()=>{void window.RONA_CLIENT_CONTEXT.select('QA-B','QA-CONTRACT-B');});for(let i=0;i<80&&apiLog.filter(x=>x.clientId==='QA-B').length===bBefore;i++)await new Promise(r=>setTimeout(r,25));assert.ok(apiLog.filter(x=>x.clientId==='QA-B').length>bBefore,'B request reached actual PostgreSQL before A switch');await page.evaluate(()=>{void window.RONA_CLIENT_CONTEXT.select('QA-A','QA-CONTRACT-A');});await page.waitForTimeout(900);assert.equal(await page.evaluate(()=>window.RONA_CLIENT_CONTEXT.getCurrentContext().client_id),'QA-A');assert.match(await page.locator('#R h1').innerText(),/QA Company A/);delayB=0;
  const statusScoped=async(c,k)=>page.evaluate(async({c,k})=>{const r=await fetch('/portal/api/v1/client/cooperation-status?'+new URLSearchParams({clientId:c,contractId:k}));return {status:r.status,body:await r.json()}},{c,k});
  assert.deepEqual((await statusScoped('QA-A','QA-CONTRACT-A')).body,{ok:true,data:{client_id:'QA-A',contract_id:'QA-CONTRACT-A',suspended:false}});
  assert.equal((await statusScoped('QA-C','QA-CONTRACT-C')).status,404);
  assert.equal((await statusScoped('QA-A','QA-CONTRACT-B')).status,404);
  const scoped=async(c,k)=>page.evaluate(async({c,k})=>{const r=await fetch('/portal/api/v1/client/context?'+new URLSearchParams({clientId:c,contractId:k}));return {status:r.status,body:await r.json()}},{c,k});
  for(const s of ['A','B','A']){const r=await scoped('QA-'+s,'QA-CONTRACT-'+s);assert.equal(r.status,200);assert.deepEqual(r.body.data.payments.map(p=>p.payment_id),['QA-PAY-'+s]);assert.deepEqual(r.body.data.deals.map(p=>p.deal_id),['QA-DEAL-'+s]);assert.equal(r.body.data.contract.client_id,'QA-'+s);assert.doesNotMatch(JSON.stringify(r.body),/QA-PAY-C|QA-DEAL-C/);}
  assert.equal((await scoped('QA-C','QA-CONTRACT-C')).status,404);assert.equal((await scoped('QA-A','QA-CONTRACT-B')).status,404);
  const foreign=async(s)=>nativeFetch(origin+'/portal/api/v1/client/context?clientId=QA-'+s+'&contractId=QA-CONTRACT-'+s,{headers:{cookie:'rona_portal_at='+tokenC}});const foreignOwn=await foreign('C');assert.equal(foreignOwn.status,200);assert.deepEqual((await foreignOwn.json()).data.payments.map(p=>p.payment_id),['QA-PAY-C']);assert.equal((await foreign('A')).status,404);
  console.log('ISSUE430_AUTHENTICATED_POSTGRES_A_B_A_AUTHORITY_FINANCIAL_ISOLATION=PASS');
  await page.reload({waitUntil:'domcontentloaded'});await ready();console.log('ISSUE430_HARD_REFRESH=PASS');
  bootstrapFailureOnce=true;await page.reload({waitUntil:'domcontentloaded'});await page.locator('#cooperation-retry').waitFor();bootstrapFailureOnce=false;await page.locator('#cooperation-retry').click();await ready();console.log('ISSUE430_DELAYED_RECOVERY=PASS');
  assert.deepEqual(errors,[]);
  // Session stop/cleanup is real DB revocation of the exact ephemeral local
  // session. The same browser cookie cannot continue fetching any context.
  await db`delete from auth.sessions where id=${id(201)}::uuid`;assert.equal((await scoped('QA-A','QA-CONTRACT-A')).status,401);await ctx.close();
  console.log('ISSUE430_LOCAL_SESSION_CLEANUP=PASS');
  console.log('ISSUE430_ISOLATED_POSTGRES_BROWSER=PASS');
 }finally{await browser.close()}
}finally{globalThis.fetch=nativeFetch;server.closeAllConnections();await new Promise(r=>server.close(r));await shared?.sql?.end({timeout:1});await db.end({timeout:1});}
