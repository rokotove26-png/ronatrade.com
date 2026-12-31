import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequest as api } from '../functions/portal/api/[[path]].js';
import { onRequest as fallback } from '../functions/portal/[[path]].js';
import { onRequest as owner } from '../functions/portal/owner-api.js';
import { onRequest as clientBootstrap } from '../functions/portal/api/v1/client/bootstrap.js';
import { onRequest as clientContext } from '../functions/portal/api/v1/client/context.js';
import { onRequest as clientMarket } from '../functions/portal/api/v1/client/market-intelligence.js';
import { onRequestGet as clientApplications } from '../functions/portal/api/v1/client/applications-projection.js';
const TAB='44444444-4444-4444-8444-444444444444';
const COOKIE='rona_portal_at=QA_ACCESS';
function req(path,cookie=COOKIE,tab=TAB){
 const h=new Headers({cookie});if(tab)h.set('x-rona-impersonation-tab',tab);
 return {request:new Request('https://ronaoil.com'+path,{headers:h})};
}
const statusRoutes=['/portal/api/v1/client/cooperation-status?clientId=QA&contractId=QA','/portal/api/v1/agent/cooperation-status'];
test('expired preview cookie cannot fall through as admin or as any ordinary role',async()=>{
 const original=globalThis.fetch; let calls=0;globalThis.fetch=async()=>{calls++;return new Response('{}')};
 try{
  for(const [handler,path] of [...statusRoutes.flatMap(p=>[[api,p],[fallback,p]]),
   [api,'/portal/api/v1/events'],[owner,'/portal/owner-api?path=/agent/bootstrap'],[owner,'/portal/owner-api?path=/client/bootstrap'],
   [clientBootstrap,'/portal/api/v1/client/bootstrap'],[clientContext,'/portal/api/v1/client/context?clientId=QA&contractId=QA'],
   [clientMarket,'/portal/api/v1/client/market-intelligence'],[clientApplications,'/portal/api/v1/client/applications-projection?clientId=QA&contractId=QA']]){
    const r=await handler(req(path));assert.equal(r.status,409,path);assert.equal(r.headers.get('x-rona-impersonation-ended'),'1',path);
    assert.equal((await r.json()).code,'IMPERSONATION_SESSION_INVALID',path);
    assert.equal(r.headers.has('set-cookie'),false,path);
  }
  assert.equal(calls,0,'must not dispatch any stale-context request');
 }finally{globalThis.fetch=original}
});
test('both current cooperation paths keep exact preview scope and distinguish transient errors',async()=>{
 const original=globalThis.fetch;let mode='active',expectedRole='client';
 globalThis.fetch=async(url,init)=>{
  const h=new Headers(init.headers);
  assert.equal(h.get('authorization'),'Bearer QA_ACCESS');assert.equal(h.get('x-rona-admin-impersonation-token'),'QA_OPAQUE');assert.equal(h.get('x-rona-impersonation-tab'),TAB);
  const status=mode==='invalid'?401:mode==='transient'?503:200;
  return new Response(JSON.stringify(status===200?{ok:true,data:expectedRole==='client'?{client_id:'QA',contract_id:'QA',suspended:false}:{agent_person_id:'QA',suspended:false}}:{ok:false}),{status,headers:{'content-type':'application/json'}});
 };
 try{
  for(const p of statusRoutes){expectedRole=p.includes('/client/')?'client':'agent';for(const m of ['active','transient','invalid']){mode=m;const r=await api(req(p,COOKIE+'; rona_admin_imp=QA_OPAQUE'));assert.equal(r.status,m==='active'?200:m==='transient'?503:409);assert.equal(r.headers.get('x-rona-impersonation-ended'),m==='invalid'?'1':null);assert.equal(r.headers.has('set-cookie'),false);}}
 }finally{globalThis.fetch=original}
});
test('ordinary client or agent session remains independent of preview transport',async()=>{
 const original=globalThis.fetch;let calls=0;globalThis.fetch=async(url,init)=>{calls++;const h=new Headers(init.headers);assert.equal(h.get('x-rona-admin-impersonation-token'),null);assert.equal(h.get('x-rona-impersonation-tab'),null);return new Response(JSON.stringify({ok:true,data:String(url).includes('/client/')?{client_id:'QA',contract_id:'QA',suspended:false}:{agent_person_id:'QA',suspended:false}}),{status:200,headers:{'content-type':'application/json'}})};
 try{for(const p of statusRoutes){const r=await api(req(p,COOKIE,''));assert.equal(r.status,200);assert.equal(r.headers.get('x-rona-impersonation-ended'),null);}assert.equal(calls,2);}finally{globalThis.fetch=original}
});
