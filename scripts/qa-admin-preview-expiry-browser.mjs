import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createServer} from 'node:http';
import path from 'node:path';
import {chromium} from 'playwright';
import {onRequest as gateway} from '../functions/portal/api/[[path]].js';
const TAB='44444444-4444-4444-8444-444444444444';
const source=await fs.readFile('functions/portal/[[path]].js','utf8');
const bridge=new Function(source.slice(source.indexOf('function impersonationReturnBridge('),source.indexOf('async function requireRealClientContext('))+'\nreturn impersonationReturnBridge')();
const A={client_id:'QA-A',contract_id:'CON-A',legal_name:'Synthetic A'};
const originalFetch=globalThis.fetch;
let state='active',cooperationCalls=0,lateCalls=0;
globalThis.fetch=async(url,init={})=>{
 const u=new URL(String(url)),h=new Headers(init.headers);
 if(u.pathname.endsWith('/cooperation-status')){
  cooperationCalls++;
  assert.equal(h.get('x-rona-impersonation-tab'),TAB);
  assert.equal(h.get('x-rona-admin-impersonation-token'),'QA_OPAQUE');
  if(state==='expired')lateCalls++;
  if(state==='transient')return Response.json({ok:false,code:'COOPERATION_SCOPE_UNAVAILABLE'},{status:503});
  if(state==='replaced')return Response.json({ok:false,code:'PORTAL_ACCESS_DENIED'},{status:401});
  return Response.json({ok:true,data:u.pathname.includes('/client/')?{client_id:A.client_id,contract_id:A.contract_id,suspended:false}:{agent_person_id:'QA_AGENT',suspended:false}});
 }
 throw Error('unexpected upstream in synthetic test');
};
const send=(res,json,code=200)=>{res.writeHead(code,{'content-type':'application/json'});res.end(JSON.stringify(json))};
const srv=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1');
 if(['/portal/client','/portal/agent','/portal/admin'].includes(u.pathname)){
  try{let html=await fs.readFile('dist'+u.pathname+'.html','utf8');
   if(u.pathname!=='/portal/admin')html=html.replace(/<head>/i,'<head>'+bridge(u.pathname.endsWith('/agent')?'agents':'companies',TAB));
   res.setHeader('content-type','text/html');return res.end(html);
  }catch(e){return send(res,{error:String(e)},500)}
 }
 if(u.pathname.startsWith('/portal/api/')){
  if(u.pathname.endsWith('/cooperation-status')){
   const h=new Headers(req.headers);h.delete('referer');h.delete('origin');
   if(state==='expired')h.set('cookie','rona_portal_at=QA_ACCESS');
   else h.set('cookie','rona_portal_at=QA_ACCESS; rona_admin_imp=QA_OPAQUE');
   const r=await gateway({request:new Request('https://ronaoil.com'+req.url,{headers:h})});
   res.writeHead(r.status,Object.fromEntries(r.headers));return res.end(await r.text());
  }
  if(u.pathname.endsWith('/client/bootstrap'))return send(res,{ok:true,data:{contexts:[A]}});
  if(u.pathname.endsWith('/agent/bootstrap'))return send(res,{ok:true,data:{agentPersonId:'QA_AGENT',displayAlias:'Synthetic agent',directoryStatus:'READY',directoryClients:[]}});
  if(u.pathname.endsWith('/client/context'))return send(res,{ok:true,data:{projection_contract:'ADMIN_CLIENT_SERVER_V1',contract:A,applications:[],deals:[],documents:[],payments:[],prices:[]}});
  return send(res,{ok:false},404);
 }
 if(u.pathname.startsWith('/assets/portal-ecosystem-v2/')){try{const file='dist'+u.pathname,types={'.js':'text/javascript','.css':'text/css','.webp':'image/webp','.woff2':'font/woff2'};res.setHeader('content-type',types[path.extname(file)]||'application/octet-stream');return res.end(await fs.readFile(file));}catch{}}
 res.statusCode=404;res.end('{}');
});
await new Promise(r=>srv.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+srv.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-webgl']});
try {
 for(const [role,view,terminal] of [['agent','agents','expired'],['client','companies','expired'],['agent','agents','replaced']]){
  state='active';console.log('checking',role,terminal);const p=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});await p.routeWebSocket('**/*',ws=>ws.close());
  await p.goto(base+'/portal/'+role+'?impSession='+TAB);await p.waitForFunction(()=>document.body.dataset.cooperation==='active');
  assert.equal(await p.locator('#ronaReturnAdmin').count(),1);
  // A transient backend outage is not an expiry and cannot grant access.
  state='transient';await p.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await p.waitForFunction(()=>document.body.dataset.cooperation==='error');
  assert.equal(await p.locator('main').evaluate(el=>el.inert),true);
  assert.equal(new URL(p.url()).pathname,'/portal/'+role);
  state='active';await p.locator('#cooperation-retry').click();
  await p.waitForFunction(()=>document.body.dataset.cooperation==='active');
  state=terminal;await p.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await p.waitForURL(u=>u.pathname==='/portal/admin'&&u.searchParams.get('accessView')===view);
  await p.locator('#T').waitFor();
  await p.waitForFunction(()=>document.querySelector('#T')?.textContent.includes('Сеанс просмотра завершён'));
  assert.equal(await p.locator('body').getAttribute('data-role'),'admin');
  assert.equal(new URL(p.url()).searchParams.has('impSession'),false);
  await p.close();
 }
 assert.equal(lateCalls,0,'cookie expiry never reaches upstream');
 assert.ok(cooperationCalls>=10);
 console.log('ADMIN_PREVIEW_EXPIRY_BROWSER=PASS both roles, retryable outage, stale replaced preview, safe owner reentry, no downstream access after cookie expiry');
} finally {await browser.close();await new Promise(r=>srv.close(r));globalThis.fetch=originalFetch}
