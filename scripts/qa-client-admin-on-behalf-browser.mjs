// Actual emitted Client page and real gateway handler, with synthetic auth and
// SQL fixture only. No external URL, network credential or business record.
// QA_LOW_GPU=1 proves route/actions/label geometry without WebGL; it does not
// certify animation. The independent PG17 regression runs actual private SQL.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
import {createApplicationBusinessHandler} from '../supabase/functions/_shared/client-application-business-v2/handler.mjs';
import {safeRequestResponse} from '../functions/portal/client-published-offer-projection-v1.js';
import {id,responseRow,scope} from '../tests/fixtures/client-request-response-ui-fixture.mjs';
import {capabilities,saleData} from '../tests/fixtures/client-request-live-authority-fixture.mjs';

const root=resolve('dist'),html=await readFile(root+'/portal/client.html','utf8'),types={'.html':'text/html;charset=utf-8','.js':'text/javascript','.css':'text/css','.mjs':'text/javascript','.webp':'image/webp','.woff2':'font/woff2'};
const A={client_id:scope.clientId,contract_id:scope.contractId,legal_name:'QA Company',current_external_contract_number:'RN-QA',contract_status:'ACTIVE'},tab=id(90),actor=id(91),auth=id(92),session=id(93);
let state;
function nativeRow(opts){const row=responseRow(opts);if(process.env.QA_NO_PLAN)return row;row.quantity_tonnes='68';for(const t of ['terms','originalTerms'])row.request_response[t].quantityTonnes='68';row.alternative_inquiry_request={planning:{source:'OWNER_APPROVED_VEHICLE_PLANNING_V1',versionId:id(110),normSourceSha256:'c'.repeat(64),productClass:'GASOLINE',transport:'RAIL',requestedTonnes:55.125,submissionTonnes:68,planningTonnesPerVehicle:34,planningCapacityTonnes:68,plannedVehicleCount:2,planningOnly:true,actualLoadConfirmed:false}};return row;}
const send=(res,json,status=200)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(json));};
const handler=createApplicationBusinessHandler(()=>{throw Error('UNEXPECTED_DELEGATE')},{apiRoute:u=>u.pathname,authenticate:async req=>{
 if(req.headers.get('x-rona-impersonation-tab')!==tab||state.revoked)return null;
 return {user:state.mode==='ADMIN_ENTITY'?actor:id(1),auth,sid:session,actorUser:actor,actorAuth:auth,roles:['CLIENT'],actorRoles:['ADMIN'],impersonation:{id:tab,subjectMode:state.mode,readOnly:state.mode==='ADMIN_ENTITY',effectiveRole:'CLIENT',effectiveUserId:state.mode==='ADMIN_ENTITY'?actor:id(1),targetClientKey:id(94),targetAgentPersonKey:null}};
},sql:async(strings,...args)=>{
 const q=strings.join('?');
 if(q.includes('client_request_capabilities_current_prices_v1')){const cap=capabilities(true,false,false,true,false,1,false,false);cap.actions.directClientCounterResponse=false;return [{data:cap}];}
 assert.match(q,/client_request_admin_on_behalf_response_v1/);
 assert.deepEqual(args.slice(0,5),[actor,auth,session,state.mode==='ADMIN_ENTITY'?actor:id(1),tab]);
 const b=JSON.parse(args[5]),row=state.rows.find(r=>r.application_id===b.applicationId),r=row?.request_response;
 assert.equal(b.clientId,scope.clientId);assert.equal(b.contractId,scope.contractId);
 assert.equal(b.expectedTermsSha256,r.termsSha256);assert.equal(b.expectedEventId,r.eventId);assert.equal(b.expectedRevision,r.revision);
 assert.ok(['ADMIN_ON_BEHALF_ACCEPT','ADMIN_ON_BEHALF_DECLINE'].includes(b.action));
 state.calls.push(b);const accept=b.action==='ADMIN_ON_BEHALF_ACCEPT',next={eventId:id(100+state.calls.length),revision:r.revision+1,state:accept?'RESOURCE_PENDING':'CLOSED',termsSha256:r.termsSha256,nonbindingWorkflow:true,dealAuthorized:false};
 Object.assign(r,{revision:next.revision,eventId:next.eventId,state:next.state,termsAgreed:accept,closed:!accept,clientConsent:accept?{kind:'ADMIN_ON_BEHALF',revision:next.revision,eventId:next.eventId,termsSha256:next.termsSha256,at:'2031-02-01T10:00:00Z'}:null});
 safeRequestResponse(row);if(!accept)state.rows=state.rows.filter(x=>x!==row);
 return [{receipt:next}];
}});
const server=createServer(async(req,res)=>{try{
 const u=new URL(req.url,origin);if(u.origin!==origin||req.headers.host!==new URL(origin).host||req.headers.authorization||req.headers.cookie||req.headers.apikey||req.headers.origin&&req.headers.origin!==origin)return send(res,{ok:false},403);
 if(u.pathname==='/portal/client'){res.setHeader('content-type',types['.html']);return res.end(html);}
 if(u.pathname.startsWith('/portal/api/')){
  const ctx=u.searchParams.get('clientId')===A.client_id&&u.searchParams.get('contractId')===A.contract_id;
  if(u.pathname.endsWith('/request-capabilities')||u.pathname.endsWith('/request-response')){
   let body='';for await(const part of req)body+=part;if(req.headers.origin&&req.headers.origin!==origin)return send(res,{ok:false},403);const headers=new Headers(req.headers);headers.delete('origin');const r=await handler(new Request(u.origin+u.pathname.replace('/portal/api','')+u.search,{method:req.method,headers,...(req.method==='POST'?{body}: {})}));return send(res,await r.json(),r.status);
  }
  if(req.method!=='GET'||req.headers['x-rona-impersonation-tab']!==tab)return send(res,{ok:false},403);
  if(u.pathname.endsWith('/bootstrap'))return send(res,{ok:true,data:{contexts:[A],admin_entity_preview:state.mode==='ADMIN_ENTITY',company_directory:[{...A,source:'AUTHORITATIVE_AUTHORIZED_CONTEXT_DIRECTORY_DB',documents_predicate:'CURRENT_EFFECTIVE_CONTRACTUAL_ONLY',deals_total:0,documents_total:0,applications_total:state.rows.length}],company_directory_source:'AUTHORITATIVE_AUTHORIZED_CONTEXT_DIRECTORY_DB',company_directory_documents_predicate:'CURRENT_EFFECTIVE_CONTRACTUAL_ONLY'}});
  if(u.pathname.endsWith('/cooperation-status'))return ctx?send(res,{ok:true,data:{client_id:A.client_id,contract_id:A.contract_id,suspended:false}}):send(res,{ok:false},403);
  if(u.pathname.endsWith('/published-prices'))return ctx?send(res,{ok:true,data:saleData}):send(res,{ok:false},403);
  if(u.pathname.endsWith('/context'))return ctx?send(res,{ok:true,data:{projection_contract:'ADMIN_CLIENT_SERVER_V1',contract:A,applications:state.rows,deals:[],documents:[],payments:[],prices:[]}}):send(res,{ok:false},403);
  return send(res,{ok:false},404);
 }
 if(req.method!=='GET')return send(res,{ok:false},405);
 const p=resolve(root,'.'+u.pathname);if(!p.startsWith(root+sep)){res.writeHead(404);return res.end();}
 res.setHeader('content-type',types[extname(p)]||'application/octet-stream');res.end(await readFile(p));
}catch(e){console.error('QA server',e.message);if(!res.headersSent)res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/tmp/chromium',headless:true,args:[...(process.env.QA_SINGLE_PROCESS?['--single-process','--no-zygote']:[]),...(process.env.QA_LOW_GPU?['--disable-gpu','--disable-webgl','--disable-webgl2']:[]),'--no-sandbox','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--proxy-server=direct://','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu-compositing']});
try {
 for(const mode of (process.env.QA_MODE?[process.env.QA_MODE]:['PORTAL_USER','ADMIN_ENTITY']))for(const [width,height] of (process.env.QA_WIDTH?[[Number(process.env.QA_WIDTH),Number(process.env.QA_HEIGHT||768)]]:[[1366,768],[390,844]])){
  for(const action of (process.env.QA_ACTION?[process.env.QA_ACTION]:['accept','decline'])){
   state={mode,rows:[nativeRow({formula:action==='accept'})],calls:[],revoked:false};const p=await browser.newPage({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'}),errors=[],requests=[];
   p.on('pageerror',e=>errors.push(String(e)));p.on('request',r=>{if(r.url().includes('request-capabilities'))requests.push(r.url())});
   await p.route('**/*',r=>{const q=r.request(),u=new URL(q.url());return u.origin===origin&&(q.method()==='GET'||q.method()==='POST'&&u.pathname==='/portal/api/v1/client/applications/request-response')?r.continue():r.abort();});await p.routeWebSocket('**/*',ws=>ws.close());
   await p.goto(origin+'/portal/client?page=apps&impSession='+tab);
   const selector=process.env.QA_NO_PLAN?'#R [data-rq-response=CLIENT_'+(action==='accept'?'ACCEPT':'DECLINE')+']':'#R [data-do='+(action==='accept'?'yes':'no')+']',button=p.locator(selector);
   await button.waitFor({timeout:20000});await p.waitForFunction(s=>document.querySelector(s)?.disabled===false,selector);
   assert.ok(requests.some(r=>new URL(r).searchParams.get('adminCounterResponse')==='ADMIN_ON_BEHALF_V1'));
   const network=p.waitForResponse(r=>r.url().endsWith('/request-response'));
   await button.click();const receipt=await network;assert.equal(receipt.status(),200);
   if(action==='accept'){
    await p.waitForFunction(()=>document.querySelector('#R')?.textContent.includes('Согласовано администратором'));
    assert.equal(state.rows[0].request_response.clientConsent.kind,'ADMIN_ON_BEHALF');
    const fit=await p.locator('#R .deal span').evaluateAll(nodes=>nodes.filter(n=>n.textContent.includes('Согласовано администратором')).every(n=>{const b=n.closest('.deal').getBoundingClientRect(),r=new Range();r.selectNodeContents(n);return [...r.getClientRects()].every(x=>x.left>=b.left-1&&x.right<=b.right+1);}));
    assert.equal(fit,true,'truthful label must fit existing geometry');
   }else{
    await p.waitForFunction(()=>document.querySelectorAll('#L [data-i],#L [data-rq-row]').length===0);
    assert.equal(state.rows.length,0);
   }
   assert.equal(state.calls.length,1);assert.equal(state.calls[0].action,action==='accept'?'ADMIN_ON_BEHALF_ACCEPT':'ADMIN_ON_BEHALF_DECLINE');assert.deepEqual(errors,[]);
   console.log('ADMIN_ON_BEHALF_ACTUAL_STAGE_PASS',mode,width,height,process.env.QA_NO_PLAN?'fallback':'native',action,process.env.QA_LOW_GPU?'WEBGL_DISABLED':'FULL_RENDER');await p.close();
  }
 }
} finally {await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
