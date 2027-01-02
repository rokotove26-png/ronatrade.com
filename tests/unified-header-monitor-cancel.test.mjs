import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequest as portal} from '../functions/portal/api/[[path]].js';
import {onRequest as owner} from '../functions/portal/owner-api.js';
import {onRequest as clientContext} from '../functions/portal/api/v1/client/context.js';
import {createMonitoringReadHandler} from '../functions/portal/monitoring-v1.js';

const TAB='44444444-4444-4444-8444-444444444444';
const scope={clientId:'QA-C',contractId:'QA-K'};
const cookie='rona_portal_at=QA_ACCESS; rona_portal_rt=QA_REFRESH; rona_admin_imp=QA_OPAQUE';
const base='https://ronaoil.com';
const paths=[
 ['generic',portal,'/portal/api/v1/client/cooperation-status?clientId=QA-C&contractId=QA-K'],
 ['owner',owner,'/portal/owner-api?path=%2Fclient%2Fmonitoring%2Foperations%2FQA-C%2FQA-K'],
 ['context',clientContext,'/portal/api/v1/client/context?clientId=QA-C&contractId=QA-K'],
];
const request=(path,signal,preview=true)=>new Request(base+path,{method:'GET',signal,headers:{cookie:preview?cookie:'rona_portal_at=QA_ACCESS; rona_portal_rt=QA_REFRESH',...(preview?{'x-rona-impersonation-tab':TAB}:{})}});
const restore=async (mock,run)=>{const f=globalThis.fetch;globalThis.fetch=mock;try{return await run();}finally{globalThis.fetch=f;}};
const reply=(value,status=200)=>Response.json(value,{status});
const accessOk={ok:true,data:{client_id:scope.clientId,contract_id:scope.contractId,suspended:false,contract:{client_id:scope.clientId,contract_id:scope.contractId,legal_name:'Synthetic company'},applications:[]}};
for(const [name,handler,path] of paths){
 test(name+' trusted Monitoring GET already aborted before any network call, even if refresh cookie available',async()=>{
  const abort=new AbortController();abort.abort();let calls=0;
  await restore(async()=>{calls++;throw Error('unexpected network');},async()=>{
   let response;try{response=await handler({request:request(path,abort.signal),monitoringReadSignal:true});}catch(e){assert.equal(e.name,'AbortError');}
   if(response){assert.equal(response.headers.get('set-cookie'),null);assert.equal(response.headers.get('x-rona-impersonation-ended'),null);}
   assert.equal(calls,0);
  });
 });
 test(name+' trusted Monitoring GET detached while waiting for 401: late response cannot refresh or clear session',async()=>{
  const abort=new AbortController(),calls=[];let release;
  await restore((url,init)=>{calls.push({url:String(url),signal:init.signal});assert.ok(init.signal instanceof AbortSignal);return new Promise(r=>release=r);},async()=>{
   const p=handler({request:request(path,abort.signal),monitoringReadSignal:true});for(let i=0;i<30&&!release;i++)await new Promise(r=>setTimeout(r,0));assert.ok(release);assert.equal(calls.length,1);abort.abort();assert.equal(calls[0].signal.aborted,true);release(reply({ok:false,code:'PORTAL_ACCESS_DENIED'},401));let response;try{response=await p;}catch(e){assert.equal(e.name,'AbortError');}if(response){assert.equal(response.headers.get('set-cookie'),null);assert.equal(response.headers.get('x-rona-impersonation-ended'),null);}assert.equal(calls.length,1,'no refresh or fallback started after cancellation');
  });
 });
 test(name+' cancellation during already-started refresh aborts its transport and cannot continue with replacement token',async()=>{
  const abort=new AbortController(),calls=[];let release;
  await restore(async(url,init)=>{const u=new URL(String(url));calls.push({path:u.pathname,signal:init.signal});if(u.pathname.endsWith('/auth/v1/token'))return new Promise(r=>release=r);return reply({ok:false,code:'PORTAL_ACCESS_DENIED'},401);},async()=>{
   const p=handler({request:request(path,abort.signal),monitoringReadSignal:true});for(let i=0;i<30&&!release;i++)await new Promise(r=>setTimeout(r,0));assert.ok(release);assert.equal(calls.length,2);assert.equal(calls[1].path.endsWith('/auth/v1/token'),true);abort.abort();assert.equal(calls[1].signal.aborted,true);release(reply({access_token:'QA_NEXT',refresh_token:'QA_NEXT_REFRESH',expires_in:3600}));let response;try{response=await p;}catch(e){assert.equal(e.name,'AbortError');}if(response){assert.equal(response.headers.get('set-cookie'),null);assert.equal(response.headers.get('x-rona-impersonation-ended'),null);}assert.equal(calls.length,2,'no new upstream read with replacement token after detach; no upstream rollback is claimed');
  });
 });
 test(name+' ordinary active non-aborted Monitoring GET keeps exact existing refresh and target scope',async()=>{
  const abort=new AbortController(),calls=[];let n=0;
  await restore(async(url,init)=>{const u=new URL(String(url)),h=new Headers(init.headers);calls.push({path:u.pathname,headers:h,signal:init.signal});assert.ok(init.signal instanceof AbortSignal&&!init.signal.aborted);if(u.pathname.endsWith('/auth/v1/token'))return reply({access_token:'QA_NEXT',refresh_token:'QA_NEXT_REFRESH',expires_in:3600});if(++n===1)return reply({ok:false,code:'PORTAL_ACCESS_DENIED'},401);return reply(accessOk);},async()=>{
   const r=await handler({request:request(path,abort.signal),monitoringReadSignal:true});assert.equal(r.status,200);assert.ok(r.headers.get('set-cookie')?.includes('QA_NEXT'));assert.equal(r.headers.get('x-rona-impersonation-ended'),null);
   assert.equal(calls.filter(x=>x.path.endsWith('/auth/v1/token')).length,1);for(const q of calls.filter(x=>!x.path.endsWith('/auth/v1/token'))){assert.equal(q.headers.get('x-rona-admin-impersonation-token'),'QA_OPAQUE');assert.equal(q.headers.get('x-rona-impersonation-tab'),TAB);}
   assert.equal(calls.filter(x=>!x.path.endsWith('/auth/v1/token')).at(-1).headers.get('authorization'),'Bearer QA_NEXT');
  });
 });
}
test('owner Monitoring detached during retryable upstream 503 never starts fallback or second retry',async()=>{
 const ac=new AbortController(),seen=[];let release;
 await restore((url,init)=>{seen.push({url:String(url),signal:init.signal});return new Promise(r=>release=r);},async()=>{
  const p=owner({request:request('/portal/owner-api?path=%2Fadmin%2Fdeals-current-v4',ac.signal,false),monitoringReadSignal:true});for(let i=0;i<30&&!release;i++)await new Promise(r=>setTimeout(r,0));assert.ok(release);ac.abort();release(reply({ok:false,code:'PGRST002'},503));await assert.rejects(p,e=>e.name==='AbortError');assert.equal(seen.length,1);
 });
});
test('aggregate Monitoring abort discards previously accumulated delegated cookies and never propagates preview-ended',async()=>{
 const ac=new AbortController(),seen=[];let release;
 const first=async c=>{seen.push(c);assert.equal(c.monitoringReadSignal,true);return new Response(JSON.stringify({ok:true,data:{client_id:scope.clientId,contract_id:scope.contractId,suspended:false}}),{status:200,headers:{'content-type':'application/json','set-cookie':'rona_portal_rt=PREVIOUS_ROTATED; Path=/portal; HttpOnly'}});};
 const delayed=async c=>{seen.push(c);assert.equal(c.monitoringReadSignal,true);return new Promise(r=>release=r);};
 const h=createMonitoringReadHandler({portal:first,clientContext:delayed,owner:delayed});
 const p=h({request:request('/portal/monitoring-v1?role=client&clientId=QA-C&contractId=QA-K',ac.signal)});
 for(let i=0;i<30&&!release;i++)await new Promise(r=>setTimeout(r,0));assert.ok(release);ac.abort();release(new Response(JSON.stringify({ok:false,code:'IMPERSONATION_SESSION_INVALID'}),{status:409,headers:{'x-rona-impersonation-ended':'1','set-cookie':'rona_portal_at=; Max-Age=0; Path=/portal'}}));const r=await p;
 assert.equal(r.status,499);assert.equal((await r.json()).code,'MONITORING_READ_ABORTED');assert.equal(r.headers.get('set-cookie'),null);assert.equal(r.headers.get('x-rona-impersonation-ended'),null);assert.equal(seen.length,2);
});
test('unrelated direct non-Monitoring request does not acquire special cancellation policy',async()=>{
 let call;
 await restore(async(url,init)=>{call=init;return reply(accessOk);},async()=>{
  const r=await portal({request:request('/portal/api/v1/client/cooperation-status?clientId=QA-C&contractId=QA-K',new AbortController().signal)});assert.equal(r.status,200);assert.equal(call.signal,undefined);
 });
});

const cashReq=(signal,body={from:null,to:null})=>new Request(base+'/portal/owner-api?path=%2Fadmin%2Fcash-source',{method:'POST',signal,headers:{origin:base,'content-type':'application/json',cookie:'rona_portal_at=QA_ACCESS; rona_portal_rt=QA_REFRESH'},body:JSON.stringify(body)});
test('Cash exact guarded read-only POST pre-abort skips network and emits no cookies',async()=>{
 const ac=new AbortController();ac.abort();let calls=0;
 await restore(async()=>{calls++;throw Error('unexpected network');},async()=>{let r;try{r=await owner({request:cashReq(ac.signal)});}catch(e){assert.equal(e.name,'AbortError');}if(r){assert.equal(r.headers.get('set-cookie'),null);assert.equal(r.headers.get('x-rona-impersonation-ended'),null);}assert.equal(calls,0);});
});
test('Cash exact guarded read-only POST detached delayed401 is aborted and cannot refresh or retry',async()=>{
 const ac=new AbortController(),calls=[];let release;
 await restore((url,init)=>{calls.push({path:new URL(String(url)).pathname,signal:init.signal});assert.ok(init.signal instanceof AbortSignal);return new Promise(r=>release=r);},async()=>{const p=owner({request:cashReq(ac.signal)});for(let i=0;i<30&&!release;i++)await new Promise(r=>setTimeout(r,0));assert.ok(release);assert.match(calls[0].path,/rona_admin_cash_source_projection_v1$/);ac.abort();assert.equal(calls[0].signal.aborted,true);release(reply({message:'JWT expired'},401));let r;try{r=await p;}catch(e){assert.equal(e.name,'AbortError');}if(r){assert.equal(r.headers.get('set-cookie'),null);assert.equal(r.headers.get('x-rona-impersonation-ended'),null);}assert.equal(calls.length,1);});
});
test('Cash exact read detached during accepted refresh transport does not continue with replacement token',async()=>{
 const ac=new AbortController(),calls=[];let release;
 await restore(async(url,init)=>{const u=new URL(String(url));calls.push({path:u.pathname,signal:init.signal});if(u.pathname.endsWith('/auth/v1/token'))return new Promise(r=>release=r);return reply({message:'JWT expired'},401);},async()=>{const p=owner({request:cashReq(ac.signal)});for(let i=0;i<30&&!release;i++)await new Promise(r=>setTimeout(r,0));assert.ok(release);assert.equal(calls.length,2);ac.abort();assert.equal(calls[1].signal.aborted,true);release(reply({access_token:'QA_NEXT',refresh_token:'QA_NEXT_REFRESH',expires_in:3600}));let r;try{r=await p;}catch(e){assert.equal(e.name,'AbortError');}if(r){assert.equal(r.headers.get('set-cookie'),null);assert.equal(r.headers.get('x-rona-impersonation-ended'),null);}assert.equal(calls.length,2,'no new read or cookie after abandoned refresh; no server rollback claimed');});
});
test('Cash exact nonaborted ordinary read preserves existing source RPC, parameters, refresh and cookies',async()=>{
 const ac=new AbortController(),calls=[];let n=0;
 await restore(async(url,init)=>{const u=new URL(String(url));calls.push({path:u.pathname,signal:init.signal,headers:new Headers(init.headers),body:JSON.parse(init.body)});assert.ok(init.signal instanceof AbortSignal&&!init.signal.aborted);if(u.pathname.endsWith('/auth/v1/token'))return reply({access_token:'QA_NEXT',refresh_token:'QA_NEXT_REFRESH',expires_in:3600});if(++n===1)return reply({message:'JWT expired'},401);return reply({source:'SYNTHETIC_CASH',operations:[]});},async()=>{const r=await owner({request:cashReq(ac.signal,{from:'2031-02-01',to:'2031-02-02'})});assert.equal(r.status,200);assert.ok(r.headers.get('set-cookie')?.includes('QA_NEXT'));assert.equal(r.headers.get('x-rona-impersonation-ended'),null);assert.equal(calls.length,3);for(const q of [calls[0],calls[2]]){assert.match(q.path,/rona_admin_cash_source_projection_v1$/);assert.deepEqual(q.body,{p_from:'2031-02-01',p_to:'2031-02-02'});}assert.equal(calls[2].headers.get('authorization'),'Bearer QA_NEXT');});
});
test('unrelated owner mutation POST never acquires the Cash read-only cancellation behavior (synthetic only)',async()=>{
 let call;const ac=new AbortController();const body={expectedRevision:0,expectedEventId:null,idempotencyKey:'44444444-4444-4444-8444-444444444444',action:'GU12',payload:{number:'QA',date:'2031-02-01'},confirm:true};const r=new Request(base+'/portal/owner-api?path=%2Fadmin%2Fmonitoring%2Fdeals%2FDEAL-2031-001%2Foperations%2Fattest',{method:'POST',signal:ac.signal,headers:{origin:base,'content-type':'application/json',cookie:'rona_portal_at=QA_ACCESS'},body:JSON.stringify(body)});
 await restore(async(url,init)=>{call={url:String(url),signal:init.signal};return reply({ok:true});},async()=>{const out=await owner({request:r});assert.equal(out.status,200);assert.match(call.url,/owner_monitoring_operation_attest_v1$/);assert.equal(call.signal,undefined);});
});
