import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const qa=process.env.AI_TEST_DB;
test('real PostgreSQL event signal: default deny, private config, one-time claim, state isolation, fail-open and TTL cascade',{skip:!qa},async()=>{
 if(!/^(?:postgresql|postgres):\/\/[^@]+@(?:127\.0\.0\.1|localhost):5432\/qa$/.test(qa))throw Error('TEST_DATABASE_MUST_BE_LOCAL_QA');
 const {default:postgres}=await import('postgres');const sql=postgres(qa,{prepare:false,max:1});
 try{
  // Independent synthetic database run. No production service or mail call.
  await sql.unsafe("create schema private; create schema portal_private; create role anon; create role authenticated; create table portal_private.document_ai_requests_v1(id uuid primary key default gen_random_uuid(),status text not null,expires_at timestamptz not null default now()+interval '60 minutes');");
  await sql.unsafe(fs.readFileSync(new URL('../supabase/migrations/20261229133500_document_ai_wake_v1.sql',import.meta.url),'utf8'));
  const request=async()=> (await sql`insert into portal_private.document_ai_requests_v1(status) values('UPLOADING') returning id`)[0].id;
  const finalize=id=>sql`update portal_private.document_ai_requests_v1 set status='PENDING' where id=${id}`;
  const count=id=>sql`select count(*)::int n from portal_private.document_ai_wake_signals_v1 where request_id=${id}`;
  const prepare=id=>sql`select portal_private.document_ai_wake_prepare_v1(${id}::uuid) ok`;
  const claim=id=>sql`select * from portal_private.document_ai_wake_claim_v1(${id}::uuid)`;
  const disabled=await request();await finalize(disabled);assert.equal((await count(disabled))[0].n,0);assert.equal((await prepare(disabled))[0].ok,false);
  for(const role of ['anon','authenticated']){
   const x=(await sql`select has_table_privilege(${role},'private.document_ai_wake_config_v1','select') cfg,has_table_privilege(${role},'portal_private.document_ai_wake_signals_v1','select') signals,has_function_privilege(${role},'portal_private.document_ai_wake_claim_v1(uuid)','execute') claim`)[0];
   assert.deepEqual(x,{cfg:false,signals:false,claim:false});
  }
  await assert.rejects(sql`update private.document_ai_wake_config_v1 set enabled=true,recipient='bad header\nBcc: other@example.invalid'`,/check constraint/i);
  await sql`update private.document_ai_wake_config_v1 set enabled=true,recipient='wake@example.invalid'`;
  const pending=await request();await finalize(pending);await finalize(pending);assert.equal((await count(pending))[0].n,1);
  assert.equal((await claim(pending)).length,0);
  assert.equal((await prepare(pending))[0].ok,true);assert.equal((await prepare(pending))[0].ok,false);
  assert.equal((await claim(pending))[0].recipient,'wake@example.invalid');assert.equal((await claim(pending)).length,0);
  assert.equal((await sql`select portal_private.document_ai_wake_finish_v1(${pending}::uuid,true) ok`)[0].ok,true);
  assert.equal((await claim(pending)).length,0);
  const state=(await sql`select state from portal_private.document_ai_wake_signals_v1 where request_id=${pending}`)[0].state;assert.equal(state,'SENT');
  const gone=await request();await finalize(gone);await prepare(gone);await sql`update portal_private.document_ai_requests_v1 set status='CANCELLED' where id=${gone}`;assert.equal((await claim(gone)).length,0);
  const expired=await request();await finalize(expired);await sql`update portal_private.document_ai_requests_v1 set expires_at=now()-interval '1 second' where id=${expired}`;assert.equal((await prepare(expired))[0].ok,false);
  const failed=await request();await finalize(failed);await prepare(failed);assert.equal((await sql`select portal_private.document_ai_wake_dispatch_failed_v1(${failed}::uuid) ok`)[0].ok,true);assert.equal((await claim(failed)).length,0);
  await sql`delete from portal_private.document_ai_requests_v1 where id=${pending}`;assert.equal((await count(pending))[0].n,0);
  const failOpen=await request();
  // Inject an insertion failure without removing or invoking outbound services.
  await sql.unsafe("alter table portal_private.document_ai_wake_signals_v1 add constraint injected_failure check(state<>'QUEUED') not valid");
  await finalize(failOpen);assert.equal((await sql`select status from portal_private.document_ai_requests_v1 where id=${failOpen}`)[0].status,'PENDING');assert.equal((await count(failOpen))[0].n,0);
 }finally{await sql.end()}
});
