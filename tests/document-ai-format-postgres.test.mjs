import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const qa=process.env.AI_TEST_DB;
test('real PostgreSQL migration: source-bound DOCX/XLSX metadata and agent website, no document authority', {skip:!qa},async()=>{
 if(!/^(?:postgresql|postgres):\/\/[^@]+@(?:127\.0\.0\.1|localhost):5432\/qa$/.test(qa))throw Error('TEST_DATABASE_MUST_BE_LOCAL_QA');
 const {default:postgres}=await import('postgres');const sql=postgres(qa,{prepare:false,max:1});
 try{
  // Isolated fixture schema; no production DB or credentials.
  await sql.unsafe("create schema portal_private; create schema cron; create role anon; create role authenticated; create table cron.job(name text,schedule text,command text); create function cron.schedule(text,text,text) returns bigint language sql as $$insert into cron.job values($1,$2,$3); select 1::bigint$$;");
  await sql.unsafe(fs.readFileSync(new URL('../supabase/migrations/20261229085000_document_ai_intake_v1.sql',import.meta.url),'utf8'));
  await sql.unsafe(fs.readFileSync(new URL('../supabase/migrations/20261229141000_document_ai_format_metadata_v1.sql',import.meta.url),'utf8'));
  const owner='11111111-1111-4111-8111-111111111111',wrong='22222222-2222-4222-8222-222222222222';
  for(const [kind,mime,name] of [['agent','application/vnd.openxmlformats-officedocument.wordprocessingml.document','synthetic.docx'],['client','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','synthetic.xlsx']]){
   const id=(await sql`insert into portal_private.document_ai_requests_v1(requested_by,kind,status) values(${owner},${kind},'PENDING') returning id`)[0].id;
   await sql`insert into portal_private.document_ai_files_v1(request_id,ordinal,filename,mime,bytes,sha256) values(${id},0,${name},${mime},4,${'a'.repeat(64)})`;
   await sql`insert into portal_private.document_ai_chunks_v1(request_id,ordinal,part,payload) values(${id},0,0,decode('504b0304','hex'))`;
   const lease=(await sql`select * from portal_private.document_ai_claim_v1()`)[0];assert.equal(lease.id,id);
   const v=x=>({v:x,from:name,locator:kind==='agent'?'DOCX':'sheet1',sure:true,method:'ai'});
   const result={fields:{[kind==='agent'?'name':'legalName']:v('Synthetic Company LLC'),website:v('https://company.example.invalid')},conflicts:{},contractNumber:v('SYNTH-01'),contractNumberConflict:false,kit:[],failures:[],...(kind==='agent'?{partyKind:'LEGAL_ENTITY'}:{})};
   const finish=(token,data)=>sql`select portal_private.document_ai_finish_v1(${id}::uuid,${token}::uuid,'COMPLETE',${sql.json(data)}::jsonb) ok`;
   assert.equal((await finish(wrong,result))[0].ok,false);
   await assert.rejects(finish(lease.lease_token,{...result,contractNumber:{...result.contractNumber,from:'unrelated.pdf'}}),/INVALID_AI_RESULT/);
   await assert.rejects(finish(lease.lease_token,{...result,fields:{...result.fields,signed:v('true')}}),/INVALID_AI_RESULT/);
   assert.equal((await finish(lease.lease_token,result))[0].ok,true);
   const stored=(await sql`select status,result from portal_private.document_ai_requests_v1 where id=${id}`)[0];
   assert.equal(stored.status,'COMPLETE');assert.equal(stored.result.contractNumber.from,name);assert.equal(stored.result.fields.website.v,'https://company.example.invalid');
   assert.equal((await sql`select count(*)::int n from portal_private.document_ai_chunks_v1 where request_id=${id}`)[0].n,0);
  }
  for(const role of ['anon','authenticated'])assert.equal((await sql`select has_function_privilege(${role},'portal_private.document_ai_finish_v1(uuid,uuid,text,jsonb)','execute') ok`)[0].ok,false);
 }finally{await sql.end()}
});
