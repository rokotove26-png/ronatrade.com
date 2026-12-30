import test from 'node:test';
import assert from 'node:assert/strict';
import {createApplicationBusinessHandler} from '../../supabase/functions/_shared/client-application-business-v2/handler.mjs';
const uuid='00000000-0000-4000-8000-000000000001';
const payload={clientId:'SYNTH',contractId:'SYNTH-01',idempotencyKey:'qa-intent',applicationDetails:{v:'rail'}};
const sql=async()=>{throw new Error('COOPERATION_SUSPENDED (private detail must not leave the server)')};sql.json=v=>v;
for(const imp of [false,true])test(`safe cooperation suspension response, ${imp?'impersonated':'ordinary'} client`,async()=>{
 const ctx={auth:uuid,sid:uuid,user:uuid,roles:['CLIENT'],...(imp?{impersonation:{id:uuid,effectiveRole:'CLIENT'},actorUser:uuid,actorAuth:uuid}:{})};
 const handler=createApplicationBusinessHandler(()=>{throw Error('delegate must not run')},{sql,authenticate:async()=>ctx,apiRoute:u=>u.pathname});
 const r=await handler(new Request('https://ronaoil.com/v1/client/applications',{method:'POST',headers:{'content-type':'application/json','x-idempotency-key':'qa-intent'},body:JSON.stringify(payload)}));
 assert.equal(r.status,409);assert.deepEqual(await r.json(),{ok:false,code:'COOPERATION_SUSPENDED',message:'Сотрудничество приостановлено'});
});
