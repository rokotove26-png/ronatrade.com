import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {PGlite} from '@electric-sql/pglite';
const base=new URL('../',import.meta.url),file=p=>readFileSync(new URL(p,base),'utf8');
const migration=file('supabase/migrations/20261229175700_risk_monitor_private_v1.sql');
const touch="CREATE OR REPLACE FUNCTION portal_private.rona_admin_operations_touch_v1()\n RETURNS trigger\n LANGUAGE plpgsql\n SECURITY DEFINER\n SET search_path TO 'pg_catalog', 'public', 'portal_private'\nAS $function$\ndeclare\n  v_domain text := coalesce(nullif(TG_ARGV[0],''),'OPERATIONS');\n  v_old_status text;\n  v_new_status text;\nbegin\n  if TG_TABLE_NAME='staff_tasks' then\n    if TG_OP='INSERT' then\n      v_new_status := upper(coalesce(new.status::text,''));\n      if v_new_status in ('COMPLETED','CLOSED','REJECTED','CANCELLED','CANCELED','DONE') then\n        return new;\n      end if;\n    elsif TG_OP='DELETE' then\n      v_old_status := upper(coalesce(old.status::text,''));\n      if v_old_status in ('COMPLETED','CLOSED','REJECTED','CANCELLED','CANCELED','DONE') then\n        return old;\n      end if;\n    elsif TG_OP='UPDATE' then\n      v_old_status := upper(coalesce(old.status::text,''));\n      v_new_status := upper(coalesce(new.status::text,''));\n      if v_old_status in ('COMPLETED','CLOSED','REJECTED','CANCELLED','CANCELED','DONE')\n         and v_new_status in ('COMPLETED','CLOSED','REJECTED','CANCELLED','CANCELED','DONE') then\n        return new;\n      end if;\n      if (to_jsonb(new) - array['updated_at','source_timestamp']::text[])\n         is not distinct from\n         (to_jsonb(old) - array['updated_at','source_timestamp']::text[]) then\n        return new;\n      end if;\n    end if;\n  elsif TG_TABLE_NAME='rail_deal_route_assignments_v1' and TG_OP='UPDATE' then\n    if (to_jsonb(new) - array['resolved_at','refreshed_at']::text[])\n       is not distinct from\n       (to_jsonb(old) - array['resolved_at','refreshed_at']::text[]) then\n      return new;\n    end if;\n  elsif TG_OP='UPDATE' and new is not distinct from old then\n    return new;\n  end if;\n\n  if current_setting('rona.operations_signal_'||lower(v_domain),true)='1' then\n    return case when TG_OP='DELETE' then old else new end;\n  end if;\n\n  perform set_config('rona.operations_signal_'||lower(v_domain),'1',true);\n\n  update public.rona_admin_operations_invalidation_v1\n     set version=version+1,\n         updated_at=clock_timestamp()\n   where domain=v_domain;\n\n  return case when TG_OP='DELETE' then old else new end;\nend\n$function$\n;\n\nrevoke all on function portal_private.rona_admin_operations_touch_v1()\nfrom public, anon, authenticated;\n\n";
const correction=file('supabase/migrations/20261229181000_risk_monitor_observation_order_v2.sql');
const id='11111111-1111-4111-8111-111111111111',draftId='11111111-1111-4111-8111-111111111112',agent='22222222-2222-4222-8222-222222222222',person='33333333-3333-4333-8333-333333333333';
const sourceE='https://fssp.gov.ru/iss/ip',sourceC='https://kad.arbitr.ru/Card/abc-123';
const setup=async()=>{const db=new PGlite();await db.exec(`create role anon;create role authenticated;create role service_role;create schema portal_private;grant usage on schema portal_private to anon,authenticated,service_role;
create table portal_private.clients(id uuid primary key,client_id text,legal_name text,tax_identifier text,registration_identifier text,registration_country text,lifecycle_state text,authority_state text);
create table portal_private.client_card_profiles(client_key uuid references portal_private.clients(id));
create table portal_private.agent_persons(id uuid primary key,full_name text,tax_identifier text,lifecycle_state text,authority_state text);
create table portal_private.agent_legal_entities(id uuid primary key,legal_name text,tax_identifier text,registration_identifier text,lifecycle_state text,authority_state text);
create table portal_private.agent_card_profiles_v1(id uuid primary key,agent_person_key uuid references portal_private.agent_persons,agent_legal_entity_key uuid references portal_private.agent_legal_entities,agent_kind text,country text);
insert into portal_private.clients values('${id}','RONA-C001','TEST LE','TAX-1','REG-1','Российская Федерация','ACTIVE','CONFIRMED'),('${draftId}','RONA-C002','DRAFT LE',null,null,'Россия','DRAFT','DRAFT');insert into portal_private.client_card_profiles values('${id}'),('${draftId}');
insert into portal_private.agent_persons values('${person}','TEST PERSON','PRIVATE-IDENTIFIER','ACTIVE','CONFIRMED');insert into portal_private.agent_card_profiles_v1 values('${agent}','${person}',null,'INDIVIDUAL','Российская Федерация');
`);await db.exec(migration);await db.exec(correction);await db.exec(file('supabase/migrations/20261229183500_risk_monitor_express_screening_v3.sql'));await db.exec("create table public.rona_admin_operations_invalidation_v1(domain text primary key,version bigint,updated_at timestamptz);insert into public.rona_admin_operations_invalidation_v1 values('REGISTRY',15,now()),('FINANCE',99,now());");await db.exec(touch);await db.exec(file('supabase/migrations/20261229184000_risk_monitor_registry_signal_v4.sql'));return db;};
const iso=(minutes=0)=>new Date(Date.now()+minutes*60000).toISOString();
const check=(time,status='CONFIRMED_NEGATIVE',url=sourceE,coverage='FULL',identityMatch='EXACT')=>({status,sourceUrl:url,observedAt:time,coverage,identityMatch});
const both=(time)=>({ENFORCEMENT:check(time),DEFENDANT_CASE:check(time,'CONFIRMED_NEGATIVE',sourceC)});
const no=(time)=>({ENFORCEMENT:check(time,'UNAVAILABLE',null,'NONE','NONE'),DEFENDANT_CASE:check(time,'NOT_CHECKED',null,'NONE','NONE')});
const finding=(time,state='ACTIVE')=>({kind:'ENFORCEMENT',caseKey:'111/26-ИП',sourceUrl:sourceE,observedAt:time,state,identityMatch:'EXACT'});
const q=(db,sql,params=[])=>db.query(sql,params).then(x=>x.rows);
const projection=async db=>(await q(db,'select portal_private.risk_monitor_projection_v1() as j'))[0].j;
const targets=async db=>await q(db,'select * from portal_private.risk_monitor_targets_v1()');
const record=async(db,t,time,checks,findings=[])=>await q(db,'select portal_private.risk_monitor_record_v1($1,$2,$3,$4,$5::jsonb,$6::jsonb) as j',[t.kind,t.card_id,t.identity_hash,time,JSON.stringify(checks),JSON.stringify(findings)]);
const clientItem=j=>j.items.find(x=>x.id==='RONA-C001');
const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',auth='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',sid='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const setupV5=async()=>{const db=await setup();await db.exec(`
create schema auth;
create table auth.users(id uuid primary key,email text,raw_app_meta_data jsonb);
create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
insert into auth.users values('${auth}','office_kg@ronaoil.com','{"portal_identity":"OWNER_ADMIN"}');
insert into auth.sessions values('${sid}','${auth}',now()+interval '1 day');
create function portal_private.resolve_portal_auth(p_auth uuid,p_sid text) returns table(portal_user_id uuid,roles text[],session_allowed boolean)
language sql stable as $$ select '${owner}'::uuid,array['ADMIN'],true where p_auth='${auth}' and p_sid='${sid}' $$;
`);await db.exec(file('supabase/migrations/20261230134500_risk_monitor_acceptance_v5.sql'));return db;};
const current=async(db)=>(await q(db,'select portal_private.risk_monitor_projection_v5() as j'))[0].j.items.find(x=>x.id==='RONA-C001');
const accept=(db,fp,actor=owner)=>q(db,'select portal_private.risk_monitor_accept_v5($1,$2,$3,$4,$5,$6) as j',['client','RONA-C001',fp,actor,auth,sid]);
const decide=(db,fp,state,actor=owner)=>q(db,'select portal_private.risk_monitor_suspend_v5($1,$2,$3,$4,$5,$6,$7) as j',['client','RONA-C001',fp,state,actor,auth,sid]);
const gate=async(db)=>(await q(db,'select portal_private.risk_monitor_company_suspended_v1($1) as blocked',[id]))[0].blocked;
test('accept exact INCOMPLETE observation; stable identical next check; altered reason/reopened issue is not auto-accepted; actor and ACL fail closed',async()=>{
 const db=await setupV5();try{
 const t=(await targets(db)).find(x=>x.card_id===id);
 const a=iso(-12),b=iso(-10),c=iso(-8),d=iso(-6),e=iso(-4);
 await record(db,t,a,no(a));let x=await current(db);assert.equal(x.status,'INCOMPLETE');const fp=x.issueFingerprint;assert.match(fp,/^[a-f0-9]{64}$/);assert.equal(x.acceptance,null);
 await assert.rejects(accept(db,fp,person),/OWNER_REQUIRED/);await assert.rejects(accept(db,'0'.repeat(64)),/RISK_ACCEPTANCE_CHANGED/);
 await accept(db,fp);await accept(db,fp);x=await current(db);assert.equal(x.status,'INCOMPLETE');assert.equal(x.acceptance.issueFingerprint,fp);
 assert.equal((await q(db,'select count(*)::int n from portal_private.risk_monitor_acceptances_v5'))[0].n,1);
 await record(db,t,b,no(b));x=await current(db);assert.equal(x.issueFingerprint,fp);assert.equal(x.acceptance.issueFingerprint,fp);assert.notEqual(x.checkedAt,a);
 await record(db,t,c,both(c));x=await current(db);assert.equal(x.status,'CLEAR');assert.equal(x.acceptance,null);assert.equal(x.issueFingerprint,null);
 await record(db,t,d,no(d));x=await current(db);assert.notEqual(x.issueFingerprint,fp);assert.equal(x.acceptance,null);
 const fp2=x.issueFingerprint;await accept(db,fp2);
 await q(db,'select portal_private.risk_monitor_record_v5($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7::jsonb)',[t.kind,t.card_id,t.identity_hash,e,JSON.stringify(no(e)),JSON.stringify([]),JSON.stringify({ENFORCEMENT:'CONFLICTING_OPEN_SIGNALS',DEFENDANT_CASE:'NOT_RUN'})]);
 x=await current(db);assert.equal(x.review.reasonCodes.ENFORCEMENT,'CONFLICTING_OPEN_SIGNALS');assert.notEqual(x.issueFingerprint,fp2);assert.equal(x.acceptance,null);
 await db.exec('set role authenticated');await assert.rejects(q(db,'select * from portal_private.risk_monitor_acceptances_v5'),/permission denied/);await assert.rejects(accept(db,x.issueFingerprint),/permission denied/);
 }finally{await db.close();}
});
test('confirmed risk can be acknowledged but remains RISK and finding ACTIVE; suspension is durable and resumes only after fresh CLEAR; duplicate clicks are idempotent',async()=>{
 const db=await setupV5();try{
 const t=(await targets(db)).find(x=>x.card_id===id);
 const a=iso(-20),b=iso(-18),c=iso(-16),d=iso(-14);
 const active=time=>({...both(time),ENFORCEMENT:check(time,'CONFIRMED_ACTIVE',sourceE,'PARTIAL')});
 await record(db,t,a,active(a),[finding(a)]);let x=await current(db),fp=x.issueFingerprint;assert.equal(x.status,'RISK');assert.equal(x.findings.length,1);
 await accept(db,fp);x=await current(db);assert.equal(x.status,'RISK');assert.equal(x.findings.length,1);assert.ok(x.acceptance);
 await assert.rejects(decide(db,fp,'SUSPENDED',person),/OWNER_REQUIRED/);
 await decide(db,fp,'SUSPENDED');await decide(db,fp,'SUSPENDED');x=await current(db);assert.equal(x.status,'RISK');assert.equal(x.findings.length,1);assert.equal(x.acceptance,null);assert.equal(x.suspension.state,'SUSPENDED');assert.equal(await gate(db),true);
 assert.equal((await q(db,'select count(*)::int n from portal_private.risk_monitor_suspension_events_v5'))[0].n,1);
 await assert.rejects(accept(db,fp),/RISK_ACCEPTANCE_CHANGED/);await assert.rejects(decide(db,fp,'RESUMED'),/RISK_ACCEPTANCE_CHANGED/);
 await record(db,t,b,no(b));assert.equal(await gate(db),true);x=await current(db);assert.equal(x.status,'RISK');assert.equal(x.resumeFingerprint,null);
 await record(db,t,c,both(c),[finding(c,'CLOSED')]);x=await current(db);assert.equal(x.status,'CLEAR');assert.equal(x.suspension.state,'SUSPENDED');assert.match(x.resumeFingerprint,/^[a-f0-9]{64}$/);
 await decide(db,x.resumeFingerprint,'RESUMED');await decide(db,x.resumeFingerprint,'RESUMED');assert.equal(await gate(db),false);x=await current(db);assert.equal(x.suspension,null);
 await record(db,t,d,active(d),[finding(d)]);x=await current(db);assert.equal(x.status,'RISK');assert.equal(x.acceptance,null);assert.notEqual(x.issueFingerprint,fp);
 assert.equal((await q(db,'select count(*)::int n from portal_private.risk_monitor_suspension_events_v5'))[0].n,2);
 }finally{await db.close();}
});
test('identity edits invalidate historical acceptance even when restored; suspended company remains blocked',async()=>{const db=await setupV5();try{
 const t=(await targets(db)).find(x=>x.card_id===id);const a=iso(-10),b=iso(-8);await record(db,t,a,no(a));let x=await current(db),fp=x.issueFingerprint;await accept(db,fp);
 await db.exec("update portal_private.clients set legal_name='NEW' where client_id='RONA-C001';update portal_private.clients set legal_name='TEST LE' where client_id='RONA-C001'");x=await current(db);assert.equal(x.acceptance,null);assert.equal(x.issueFingerprint,null);
 await record(db,t,b,no(b));x=await current(db);assert.notEqual(x.issueFingerprint,fp);await decide(db,x.issueFingerprint,'SUSPENDED');
 await db.exec("update portal_private.clients set legal_name='NEWER' where client_id='RONA-C001'");assert.equal(await gate(db),true);x=await current(db);assert.equal(x.suspension.state,'SUSPENDED');assert.equal(x.resumeFingerprint,null);
 }finally{await db.close();}});
test('reason tagging is exact, private, immutable, and never changes the observed timestamp',async()=>{const db=await setupV5();try{
 const t=(await targets(db)).find(x=>x.card_id===id),a=iso(-12);
 await record(db,t,a,no(a));let x=await current(db),fp=x.issueFingerprint;await accept(db,fp);
 const attach=(time,reasons)=>q(db,'select portal_private.risk_monitor_attach_reason_v5($1,$2,$3,$4,$5::jsonb)',['client',id,t.identity_hash,time,JSON.stringify(reasons)]);
 const reason={ENFORCEMENT:'CONFLICTING_OPEN_SIGNALS',DEFENDANT_CASE:'NOT_RUN'};
 await assert.rejects(attach(iso(-10),reason),/RISK_ACCEPTANCE_CHANGED/);await assert.rejects(attach(a,{...reason,ENFORCEMENT:'FAKE_UNVERIFIED_FREE_TEXT'}),/INVALID_RISK_REASON_CODE/);
 await attach(a,reason);await attach(a,reason);x=await current(db);assert.equal(new Date(x.checkedAt).toISOString(),a);assert.equal(x.review.reasonCodes.ENFORCEMENT,'CONFLICTING_OPEN_SIGNALS');assert.notEqual(x.issueFingerprint,fp);assert.equal(x.acceptance,null);
 await assert.rejects(attach(a,{...reason,ENFORCEMENT:'OFFICIAL_SOURCE_UNAVAILABLE'}),/RISK_REASON_ALREADY_SET/);
 }finally{await db.close();}});
test('owner-only Edge decision methods reject wrong user, arbitrary action, GET and malformed explicit confirmation before SQL',async()=>{
 const src=file('supabase/functions/rona-admin-control-plane/index.ts'),start=src.indexOf('    if(path==="/companies/risk-monitor/suspend"'),end=src.indexOf('    if(path==="/companies/risk-monitor"){',start),snippet=src.slice(start,end);
 let writes=0;const run=async(path,method,email,b,identity='OWNER_ADMIN')=>vm.runInNewContext('(async()=>{'+snippet+'})()',{
 path,req:{method},ctx:{email,portalIdentity:identity,user:owner,auth,sid},jsonBody:async()=>b,sql:async()=>{writes++;return[{data:{ok:true}}]},send:(status,data)=>({status,data})});
 const body={kind:'client',id:'RONA-C001',issueFingerprint:'a'.repeat(64),confirm:true};
 assert.equal((await run('/companies/risk-monitor/accept','GET','office_kg@ronaoil.com',body)).status,405);
 assert.equal((await run('/companies/risk-monitor/suspend','POST','bad@example.invalid',body)).status,403);
 assert.equal((await run('/companies/risk-monitor/resume','POST','office_kg@ronaoil.com',body,'OTHER_ADMIN')).status,403);
 assert.equal((await run('/companies/risk-monitor/accept','POST','office_kg@ronaoil.com',{...body,confirm:false})).status,400);
 assert.equal((await run('/companies/risk-monitor/suspend','POST','office_kg@ronaoil.com',{...body,actor:owner})).status,400);assert.equal(writes,0);
 for(const action of ['accept','suspend','resume'])assert.equal((await run('/companies/risk-monitor/'+action,'POST','office_kg@ronaoil.com',body)).status,200);
 assert.equal(writes,3);
});
