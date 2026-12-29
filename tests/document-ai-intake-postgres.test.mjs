import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {documentAiIntake,AI_PART} from '../supabase/functions/rona-admin-client-authority/document-ai-intake.mjs';
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222';
const p=(path,body={})=>new Request('https://localhost'+path,{method:'POST',body:JSON.stringify(body)});
const g=path=>new Request('https://localhost'+path);
const qa=process.env.AI_TEST_DB;
test('real PostgreSQL migration + private upload → worker lease → AI result → raw purge', {skip:!qa},async()=>{
 if(!/^(?:postgresql|postgres):\/\/[^@]+@(?:127\.0\.0\.1|localhost):5432\/qa$/.test(qa))throw Error('TEST_DATABASE_MUST_BE_LOCAL_QA');
 const {default:postgres}=await import('postgres');const sql=postgres(qa,{prepare:false,max:1});
 try{
  // Test database only. Supabase equivalents: role, schema, cron. Stub records exact cleanup command; no production access.
  await sql.unsafe("create schema portal_private; create schema cron; create role anon; create role authenticated; create table cron.job(name text,schedule text,command text); create function cron.schedule(text,text,text) returns bigint language sql as $$insert into cron.job values($1,$2,$3); select 1::bigint$$; grant usage on schema portal_private to anon,authenticated");
  const migration=fs.readFileSync(new URL('../supabase/migrations/20261229085000_document_ai_intake_v1.sql',import.meta.url),'utf8');await sql.unsafe(migration);
  assert.equal((await sql`select command from cron.job where name='document-ai-intake-cleanup-v1'`)[0].command,'select portal_private.document_ai_cleanup_v1();');
  const dbctx={user:a},f=Buffer.concat([Buffer.from('%PDF-1.7'),Buffer.alloc(AI_PART,65)]),name='synthetic.pdf',manifest={kind:'agent',files:[{filename:name,mime:'application/pdf',bytes:f.length,sha256:createHash('sha256').update(f).digest('hex')}]};
  const start=await documentAiIntake(sql,dbctx,p('/document-ai',manifest),'/document-ai'),id=start.requestId,path='/document-ai/'+id;
  assert.equal(start.status,'UPLOADING');
  await assert.rejects(documentAiIntake(sql,{user:b},g(path),path),/AI_REQUEST_NOT_FOUND/);
  await assert.rejects(documentAiIntake(sql,dbctx,p(path+'/finalize'),path+'/finalize'),/AI_FILE_INTEGRITY_FAILED/);
  for(let off=0,part=0;off<f.length;off+=AI_PART,part++){
   const body={ordinal:0,part,payload:f.subarray(off,off+AI_PART).toString('base64')};
   await documentAiIntake(sql,dbctx,p(path+'/chunk',body),path+'/chunk');
   await documentAiIntake(sql,dbctx,p(path+'/chunk',body),path+'/chunk'); // idempotent exact replay
  }
  assert.equal((await documentAiIntake(sql,dbctx,p(path+'/finalize'),path+'/finalize')).status,'PENDING');
  const claimed=(await sql`select * from portal_private.document_ai_claim_v1()`)[0];
  assert.equal(claimed.id,id);assert.equal(claimed.kind,'agent');assert.ok(claimed.lease_token);
  const token=claimed.lease_token,wrong='55555555-5555-4555-8555-555555555555';
  assert.equal((await sql`select * from portal_private.document_ai_manifest_v1(${id}::uuid,${wrong}::uuid)`).length,0);
  assert.equal((await sql`select * from portal_private.document_ai_chunk_batch_v1(${id}::uuid,${wrong}::uuid,0,0,2)`).length,0);
  assert.equal((await sql`select * from portal_private.document_ai_chunk_batch_v1(${id}::uuid,${token}::uuid,0,0,5)`).length,0);
  const meta=(await sql`select * from portal_private.document_ai_manifest_v1(${id}::uuid,${token}::uuid)`)[0];assert.equal(meta.parts,2);
  const batch=(await sql`select * from portal_private.document_ai_chunk_batch_v1(${id}::uuid,${token}::uuid,0,0,2)`)[0];assert.equal(batch.parts,2);assert.deepEqual(Buffer.from(batch.b64,'base64'),f);
  const c={v:'Synthetic Pte Ltd',from:name,locator:'Стр. 1',sure:true,method:'ai'},result={fields:{name:c},conflicts:{},contractNumber:null,contractNumberConflict:false,kit:[],failures:[],partyKind:'LEGAL_ENTITY'};
  const finish=(token,status,result)=>sql`select portal_private.document_ai_finish_v1(${id}::uuid,${token}::uuid,${status},${sql.json(result)}::jsonb) ok`;
  assert.equal((await finish(wrong,'COMPLETE',result))[0].ok,false);
  await assert.rejects(finish(token,'COMPLETE',{...result,fields:{signed:c}}),/INVALID_AI_RESULT/);
  await assert.rejects(finish(token,'COMPLETE',{...result,fields:{name:{...c,from:'unrelated.pdf'}}}),/INVALID_AI_RESULT/);
  assert.equal((await finish(token,'COMPLETE',result))[0].ok,true);
  assert.equal((await sql`select count(*)::int n from portal_private.document_ai_chunks_v1 where request_id=${id}`)[0].n,0);
  assert.equal((await documentAiIntake(sql,dbctx,g(path),path)).result.fields.name.v,c.v);
  assert.equal((await finish(token,'COMPLETE',result))[0].ok,false);
  for(const role of ['anon','authenticated']){
    const result=await sql`select has_table_privilege(${role},'portal_private.document_ai_chunks_v1','select') as can_select,has_function_privilege(${role},'portal_private.document_ai_claim_v1()','execute') as can_claim`;
    assert.equal(result[0].can_select,false);assert.equal(result[0].can_claim,false);
  }
  // Cancel immediately scrubs raw bytes and invalidates lease; expired records entirely deleted.
  const second=await documentAiIntake(sql,dbctx,p('/document-ai',manifest),'/document-ai'),sid=second.requestId,spath='/document-ai/'+sid;
  await documentAiIntake(sql,dbctx,p(spath+'/chunk',{ordinal:0,part:0,payload:f.subarray(0,AI_PART).toString('base64')}),spath+'/chunk');
  await documentAiIntake(sql,dbctx,p(spath+'/cancel'),spath+'/cancel');
  assert.equal((await sql`select count(*)::int n from portal_private.document_ai_chunks_v1 where request_id=${sid}`)[0].n,0);
  await sql`update portal_private.document_ai_requests_v1 set expires_at=now()-interval '1 second' where id=${id}`;
  await sql`select portal_private.document_ai_cleanup_v1()`;
  assert.equal((await sql`select count(*)::int n from portal_private.document_ai_requests_v1 where id=${id}`)[0].n,0);
  // Crash recovery: first lease may be retried, second expiry forces raw purge.
  const third=await documentAiIntake(sql,dbctx,p('/document-ai',manifest),'/document-ai'),tid=third.requestId,tpath='/document-ai/'+tid;
  for(let off=0,part=0;off<f.length;off+=AI_PART,part++)await documentAiIntake(sql,dbctx,p(tpath+'/chunk',{ordinal:0,part,payload:f.subarray(off,off+AI_PART).toString('base64')}),tpath+'/chunk');
  await documentAiIntake(sql,dbctx,p(tpath+'/finalize'),tpath+'/finalize');
  const first=(await sql`select * from portal_private.document_ai_claim_v1()`)[0];assert.equal(first.id,tid);
  await sql`update portal_private.document_ai_requests_v1 set lease_until=now()-interval '1 second' where id=${tid}`;
  const retry=(await sql`select * from portal_private.document_ai_claim_v1()`)[0];assert.equal(retry.id,tid);assert.notEqual(first.lease_token,retry.lease_token);
  assert.equal((await sql`select * from portal_private.document_ai_manifest_v1(${tid}::uuid,${first.lease_token}::uuid)`).length,0);
  await sql`update portal_private.document_ai_requests_v1 set lease_until=now()-interval '1 second' where id=${tid}`;
  await sql`select portal_private.document_ai_cleanup_v1()`;
  assert.equal((await documentAiIntake(sql,dbctx,g(tpath),tpath)).status,'FAILED');
  assert.equal((await sql`select count(*)::int n from portal_private.document_ai_chunks_v1 where request_id=${tid}`)[0].n,0);
 }finally{await sql.end()}
});
