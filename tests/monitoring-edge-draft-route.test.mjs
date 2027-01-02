import test from 'node:test';import assert from 'node:assert/strict';import {onRequest} from '../functions/portal/api/[[path]].js';
// Explicit in-process edge forwarding test. Every fetch is replaced; no network or credentials.
test('Monitoring draft endpoints use exact existing protected production-slot dispatcher, body and idempotency preserved',async()=>{
 const original=globalThis.fetch,calls=[],origin='http://127.0.0.1:12345';
 const b={applicationId:'QA-C-IN-2031-001',expectedRevision:3,expectedEventId:'90000000-0000-4000-8000-000000000007',expectedTermsSha256:'a'.repeat(64)};
 globalThis.fetch=async (target,init)=>{const u=new URL(String(target));assert.ok(['/functions/v1/rona-portal-api/v1/admin/monitoring/deal-draft','/functions/v1/rona-portal-api/v1/admin/monitoring/deal-draft/save','/functions/v1/rona-portal-api/v1/admin/monitoring/deal-draft/register'].includes(u.pathname));assert.equal(init.method,'POST');assert.equal(new Headers(init.headers).get('authorization'),'Bearer QA-SYNTHETIC');calls.push({path:u.pathname,body:JSON.parse(new TextDecoder().decode(init.body)),key:new Headers(init.headers).get('x-idempotency-key')});return Response.json({ok:true,result:{draft:{applicationId:b.applicationId},plan:null,actions:{save:true,register:false}}});};
 try{
  const path='/portal/api/v1/admin/monitoring/deal-draft';
  const read=await onRequest({request:new Request(origin+path,{method:'POST',headers:{origin,'content-type':'application/json',cookie:'rona_portal_at=QA-SYNTHETIC'},body:JSON.stringify(b)})});
  assert.equal(read.status,200);assert.deepEqual(calls[0].body,b);assert.equal(calls[0].key,null);
  const save={...b,expectedDraftRevision:0,expectedDraftEventId:null,contractId:'QA-CTR',plannedLoadingDate:'2031-02-01',plannedArrivalDate:'2031-02-04',idempotencyKey:'QA-IDEM'};
  const r=await onRequest({request:new Request(origin+path+'/save',{method:'POST',headers:{origin,'content-type':'application/json',cookie:'rona_portal_at=QA-SYNTHETIC','x-idempotency-key':save.idempotencyKey},body:JSON.stringify(save)})});
  assert.equal(r.status,200);assert.deepEqual(calls[1].body,save);assert.equal(calls[1].key,save.idempotencyKey);
  const register={...save,expectedDraftRevision:1,expectedDraftEventId:'90000000-0000-4000-8000-000000000009',idempotencyKey:'QA-REG'};const rr=await onRequest({request:new Request(origin+path+'/register',{method:'POST',headers:{origin,'content-type':'application/json',cookie:'rona_portal_at=QA-SYNTHETIC','x-idempotency-key':register.idempotencyKey},body:JSON.stringify(register)})});assert.equal(rr.status,200);assert.deepEqual(calls[2].body,register);assert.equal(calls[2].key,register.idempotencyKey);
  const denied=await onRequest({request:new Request(origin+path,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(b)})});
  assert.equal(denied.status,401);assert.equal(calls.length,3);
 }finally{globalThis.fetch=original;}
});
