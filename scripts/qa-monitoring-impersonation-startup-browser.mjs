import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createServer} from 'node:http';
import path from 'node:path';
import {chromium} from 'playwright';
import {onRequest as gateway} from '../functions/portal/api/[[path]].js';
import {onRequest as monitoring} from '../functions/portal/monitoring-v1.js';
import {onRequest as bootstrap} from '../functions/portal/api/v1/client/bootstrap.js';
import {onRequest as context} from '../functions/portal/api/v1/client/context.js';
const TAB='44444444-4444-4444-8444-444444444444';
const source=await fs.readFile('functions/portal/[[path]].js','utf8');
const bridge=new Function(source.slice(source.indexOf('function impersonationReturnBridge('),source.indexOf('async function requireRealClientContext('))+'\nreturn impersonationReturnBridge')();
const company={client_id:'QA-C',contract_id:'QA-K',legal_name:'Synthetic company'},scope={clientId:company.client_id,contractId:company.contract_id};
const client={projection_contract:'ADMIN_CLIENT_SERVER_V1',contract:company,applications:[],deals:[],documents:[],payments:[]};
let mode='preview',revoked=false,legacyCalls=0,nativeCalls=0,refreshes=0,monitorReads=0;const actualFetch=globalThis.fetch, json=(body,status=200)=>Response.json(body,{status}),ok=data=>json({ok:true,data}),deny=()=>json({ok:false,code:'PORTAL_ACCESS_DENIED'},401);
// Simulate only the remote services' exact authorization contracts. The deployed
// legacy documents Edge authenticates actor CLIENT only and ignores preview headers.
// All Pages browser gateways, composition handler and startup bridge are real.
globalThis.fetch=async(url,init={})=>{
 const u=new URL(String(url)),p=u.pathname,h=new Headers(init.headers),preview=mode==='preview';
 if(p==='/auth/v1/token'){refreshes++;return json({access_token:'QA_REFRESHED_ACCESS',refresh_token:'QA_REFRESHED_REFRESH',expires_in:3600});}
 if(p.endsWith('/portal_client_recent_event_results_v1'))return json([]);
 assert.equal(init.method||'GET','GET','no business mutation');
 if(preview){if(h.get('x-rona-admin-impersonation-token')!=='QA_OPAQUE'||h.get('x-rona-impersonation-tab')!==TAB)return deny();}else{assert.equal(h.get('x-rona-admin-impersonation-token'),null);assert.equal(h.get('x-rona-impersonation-tab'),null);}
 if(revoked)return deny();
 if(p.endsWith('/client/bootstrap')&&p.includes('rona-owner-acceptance'))return ok({applications:[]});
 if(p.endsWith('/client/bootstrap'))return ok({contexts:[company],selected_context:company,admin_entity_preview:preview});
 if(p.endsWith('/client/context'))return ok(client);
 if(p.endsWith('/client/cooperation-status'))return ok({...company,suspended:false});
 if(p.endsWith('/client/rail-canonical'))return ok({});
 if(p.endsWith('/client/deal-documents/state')){legacyCalls++;assert.ok(p.includes('rona-temp-upload-order-20260816'));return preview?deny():json({ok:true,deals:[]});}
 if(p.endsWith('/client/monitoring/operations/QA-C/QA-K')){nativeCalls++;return ok({contract:'RONA_MONITORING_OPERATION_READ_V1',role:'client',scope,deals:[]});}
 throw Error('unexpected synthetic upstream '+p);
};
const send=(res,body,status=200)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(body));};
const srv=createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1');
 if(['/portal/client','/portal/admin'].includes(u.pathname)){let html=await fs.readFile('dist'+u.pathname+'.html','utf8');if(u.pathname==='/portal/client'&&mode==='preview')html=html.replace(/<head>/i,'<head>'+bridge('companies',TAB));res.setHeader('content-type','text/html');return res.end(html);}
 const h=new Headers(req.headers);h.delete('origin');h.delete('referer');h.set('cookie','rona_portal_at=QA_ACCESS; rona_portal_rt=QA_REFRESH'+(mode==='preview'?'; rona_admin_imp=QA_OPAQUE':''));
 const c={request:new Request('https://ronaoil.com'+req.url,{headers:h})};let r;
 if(u.pathname==='/portal/monitoring-v1'){monitorReads++;r=await monitoring(c);}
 else if(u.pathname==='/portal/api/v1/client/bootstrap')r=await bootstrap(c);
 else if(u.pathname==='/portal/api/v1/client/context')r=await context(c);
 else if(u.pathname==='/portal/api/v1/client/cooperation-status')r=await gateway(c);
 else if(u.pathname.startsWith('/portal/api/'))return send(res,{ok:false},404);
 if(r){res.writeHead(r.status,Object.fromEntries(r.headers));return res.end(await r.text());}
 if(u.pathname.startsWith('/assets/portal-ecosystem-v2/')){const types={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.woff2':'font/woff2'};res.setHeader('content-type',types[path.extname(u.pathname)]||'application/octet-stream');return res.end(await fs.readFile('dist'+u.pathname));}
 return send(res,{ok:false},404);
 }catch(e){console.error(e.message);return send(res,{ok:false},500);}});
await new Promise(r=>srv.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+srv.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-webgl']});
try{
 for(const actor of ['preview','direct']){mode=actor;revoked=false;legacyCalls=0;nativeCalls=0;monitorReads=0;refreshes=0;const p=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});await p.routeWebSocket('**/*',ws=>ws.close());
  const response=p.waitForResponse(r=>new URL(r.url()).pathname==='/portal/monitoring-v1');await p.goto(base+'/portal/client'+(actor==='preview'?'?impSession='+TAB:''));const result=await response;
  const payload=await result.json();assert.equal(result.status(),200,JSON.stringify(payload));assert.equal(result.headers()['x-rona-impersonation-ended'],undefined);assert.deepEqual(payload.data.scope,scope);assert.deepEqual(payload.data.deals,[]);await p.waitForFunction(()=>document.body.dataset.cooperation==='active');assert.equal(new URL(p.url()).pathname,'/portal/client');assert.equal(await p.locator('#ronaReturnAdmin').count(),actor==='preview'?1:0);assert.equal(legacyCalls,actor==='preview'?0:1);assert.equal(nativeCalls,1);assert.equal(refreshes,0);
  if(actor==='preview'){revoked=true;await p.evaluate(()=>window.dispatchEvent(new Event('focus')));await p.waitForURL(u=>u.pathname==='/portal/admin'&&u.searchParams.get('impersonationEnded')==='1');assert.equal(legacyCalls,0);}
  await p.close();console.log('MONITOR_INITIAL_CLIENT_STARTUP_PASS',actor);
 }
 mode='preview';revoked=false;legacyCalls=0;nativeCalls=0;
 const check=async({tab=TAB,cookie='rona_portal_at=QA_ACCESS; rona_admin_imp=QA_OPAQUE',contractId=scope.contractId,status,ended})=>{const r=await monitoring({request:new Request('https://ronaoil.com/portal/monitoring-v1?'+new URLSearchParams({role:'client',clientId:scope.clientId,contractId}),{headers:{cookie,'x-rona-impersonation-tab':tab}})});assert.equal(r.status,status);assert.equal(r.headers.get('x-rona-impersonation-ended'),ended);assert.equal((await r.json()).ok,false);};
 await check({cookie:'rona_portal_at=QA_ACCESS',status:409,ended:'1'});
 await check({tab:'55555555-5555-4555-8555-555555555555',status:409,ended:'1'});
 await check({contractId:'QA-FOREIGN',status:403,ended:null});
 assert.equal(legacyCalls,0);assert.equal(nativeCalls,0);
 console.log('MONITOR_PREVIEW_STALE_FOREIGN_AND_WRONG_CONTRACT_DENIAL_PASS');
}finally{await browser.close();await new Promise(r=>srv.close(r));globalThis.fetch=actualFetch;}
