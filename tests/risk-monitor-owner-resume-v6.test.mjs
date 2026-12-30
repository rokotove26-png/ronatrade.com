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
const setupV6=async()=>{const db=await setupV5();await db.exec(file('supabase/migrations/20261230153500_risk_monitor_owner_resume_scope_v6.sql'));return db;};
const groupProjection=async db=>(await q(db,'select portal_private.risk_monitor_projection_v5() as j'))[0].j;
const decideCard=(db,kind,display,fp,state,actor=owner)=>q(db,'select portal_private.risk_monitor_suspend_v5($1,$2,$3,$4,$5,$6,$7) as j',[kind,display,fp,state,actor,auth,sid]);
const active=time=>({...both(time),ENFORCEMENT:check(time,'CONFIRMED_ACTIVE',sourceE,'PARTIAL')});
const ids=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');

test('explicit owner removes sanctions while confirmed RISK remains; prior acceptance is not revived; actual gate restores only new authorized business, existing obligations unchanged',async()=>{
 const db=await setupV5();try{
 await db.exec(`
 create table portal_private.client_intake_v1(intake_id uuid primary key,client_key uuid,contract_key uuid,source_kind text,actionable_type text);
 create table portal_private.client_applications(id uuid primary key,client_key uuid not null,contract_key uuid not null,status text not null,source_intake_key uuid unique,linked_deal_key uuid);
 create table portal_private.portal_reverse_events(id uuid primary key,client_key uuid,event_type text,payload jsonb default '{}');
 create table portal_private.deals(id uuid primary key,client_key uuid not null,contract_key uuid not null,business_status text);
 create table portal_private.payments(id uuid primary key,client_key uuid,deal_key uuid,amount int);
 create table portal_private.contracts(id uuid primary key,client_key uuid);
 insert into portal_private.contracts values('${ids(11)}','${id}');
 insert into portal_private.client_applications values('${ids(21)}','${id}','${ids(11)}','ACCEPTED_AWAITING_DEAL_REGISTRATION',null,null);
 insert into portal_private.deals values('${ids(31)}','${id}','${ids(11)}','EXECUTING');
 insert into portal_private.payments values('${ids(41)}','${id}','${ids(31)}',100);
 `);await db.exec(file('supabase/migrations/20261230134600_risk_monitor_new_business_gate_v1.sql'));
 await db.exec(file('supabase/migrations/20261230153500_risk_monitor_owner_resume_scope_v6.sql'));
 const t=(await targets(db)).find(v=>v.card_id===id),a=iso(-12),b=iso(-8);
 await record(db,t,a,active(a),[finding(a)]);let x=await current(db);const issue=x.issueFingerprint;
 await accept(db,issue);await decide(db,issue,'SUSPENDED');x=await current(db);assert.equal(x.status,'RISK');assert.equal(x.suspension.state,'SUSPENDED');assert.match(x.resumeFingerprint,/^[a-f0-9]{64}$/);assert.equal(await gate(db),true);
 const stale=x.resumeFingerprint;await record(db,t,b,active(b),[finding(b)]);x=await current(db);assert.notEqual(x.resumeFingerprint,stale);
 const app=()=>q(db,"insert into portal_private.client_applications values($1,$2,$3,'SUBMITTED',null,null)",[ids(22),id,ids(11)]);
 const deal=()=>q(db,"insert into portal_private.deals values($1,$2,$3,'REGISTERED')",[ids(32),id,ids(11)]);
 await assert.rejects(app(),/COOPERATION_SUSPENDED/);await assert.rejects(deal(),/COOPERATION_SUSPENDED/);
 await assert.rejects(decide(db,stale,'RESUMED'),/RISK_ACCEPTANCE_CHANGED/);await assert.rejects(decide(db,x.resumeFingerprint,'RESUMED',person),/OWNER_REQUIRED/);
 const obligations=await q(db,"select (select row_to_json(a) from portal_private.client_applications a where id=$1) app,(select row_to_json(d) from portal_private.deals d where id=$2) deal,(select row_to_json(c) from portal_private.contracts c where id=$3) contract,(select row_to_json(p) from portal_private.payments p where id=$4) payment",[ids(21),ids(31),ids(11),ids(41)]);
 const riskBefore=await projection(db),resume=x.resumeFingerprint;await decide(db,resume,'RESUMED');await decide(db,resume,'RESUMED');
 assert.equal(await gate(db),false);x=await current(db);assert.equal(x.suspension,null);assert.equal(x.status,'RISK');assert.equal(x.findings.length,1);assert.equal(x.acceptance,null);assert.notEqual(x.issueFingerprint,issue);assert.deepEqual(await projection(db),riskBefore);
 assert.deepEqual(await q(db,"select (select row_to_json(a) from portal_private.client_applications a where id=$1) app,(select row_to_json(d) from portal_private.deals d where id=$2) deal,(select row_to_json(c) from portal_private.contracts c where id=$3) contract,(select row_to_json(p) from portal_private.payments p where id=$4) payment",[ids(21),ids(31),ids(11),ids(41)]),obligations);
 await app();await deal();
 const audit=(await q(db,"select decision,identity_hash,actor_portal_user_id,actor_auth_user_id,actor_session_id,checked_at,issue_snapshot from portal_private.risk_monitor_suspension_events_v5 order by decided_at"))[1];
 assert.equal(audit.decision,'RESUMED');assert.equal(audit.actor_portal_user_id,owner);assert.equal(audit.actor_auth_user_id,auth);assert.equal(audit.actor_session_id,sid);assert.equal(audit.issue_snapshot.status,'RISK');assert.equal(audit.issue_snapshot.findings.length,1);assert.ok(audit.issue_snapshot.priorSuspension.eventId);assert.equal(audit.issue_snapshot.decisionPolicy,'OWNER_MANUAL_SANCTIONS_REMOVAL_V6');
 assert.equal((await q(db,'select count(*)::int n from portal_private.risk_monitor_acceptances_v5'))[0].n,1);
 // A new suspension is distinct from the old event; the old click cannot lift it.
 await decide(db,x.issueFingerprint,'SUSPENDED');x=await current(db);assert.notEqual(x.resumeFingerprint,resume);await assert.rejects(decide(db,resume,'RESUMED'),/RISK_ACCEPTANCE_CHANGED/);assert.equal(await gate(db),true);
 }finally{await db.close();}
});

test('manual INCOMPLETE sanctions removal, identity edit and missing current observation are exact; stale tokens/unauthorized sessions denied; no fabricated check date',async()=>{
 const db=await setupV6();try{
 let t=(await targets(db)).find(v=>v.card_id===id),a=iso(-12),b=iso(-8);await record(db,t,a,no(a));let x=await current(db);await decide(db,x.issueFingerprint,'SUSPENDED');x=await current(db);const stale=x.resumeFingerprint;assert.equal(x.status,'INCOMPLETE');assert.match(stale,/^[0-9a-f]{64}$/);
 await db.exec("update portal_private.clients set legal_name='NEW' where client_id='RONA-C001';update portal_private.clients set legal_name='TEST LE' where client_id='RONA-C001'");x=await current(db);assert.notEqual(x.resumeFingerprint,stale);await assert.rejects(decide(db,stale,'RESUMED'),/RISK_ACCEPTANCE_CHANGED/);
 await db.exec("update portal_private.clients set legal_name='DIFFERENT' where client_id='RONA-C001'");x=await current(db);assert.equal(x.status,'INCOMPLETE');assert.equal(x.review.identityState,'NO_CURRENT_OBSERVATION');assert.match(x.resumeFingerprint,/^[0-9a-f]{64}$/);await assert.rejects(decide(db,stale,'RESUMED'),/RISK_ACCEPTANCE_CHANGED/);
 const fp=x.resumeFingerprint;
 await db.exec("update auth.sessions set not_after=now()-interval '1 second'");await assert.rejects(decide(db,fp,'RESUMED'),/OWNER_REQUIRED/);await db.exec("update auth.sessions set not_after=now()+interval '1 day'");
 await db.exec('set role authenticated');await assert.rejects(decide(db,fp,'RESUMED'),/permission denied/);await db.exec('reset role');
 await decide(db,fp,'RESUMED');x=await current(db);assert.equal(x.status,'INCOMPLETE');assert.equal(x.suspension,null);assert.equal(x.acceptance,null);assert.equal(await gate(db),false);
 const audit=(await q(db,"select checked_at,identity_hash,issue_snapshot from portal_private.risk_monitor_suspension_events_v5 where decision='RESUMED'"))[0];assert.equal(audit.checked_at,null);assert.equal(audit.issue_snapshot.checkedAt,null);assert.ok(audit.issue_snapshot.priorSuspension.checkedAt);assert.notEqual(audit.identity_hash,t.identity_hash);
 t=(await targets(db)).find(v=>v.card_id===id);await record(db,t,b,no(b));x=await current(db);await decide(db,x.issueFingerprint,'SUSPENDED');x=await current(db);await decide(db,x.resumeFingerprint,'RESUMED');assert.equal((await current(db)).status,'INCOMPLETE');assert.equal((await current(db)).acceptance,null);assert.equal(await gate(db),false);
 }finally{await db.close();}
});

test('group status and dates exclude suspended cards but daily targets/details keep all; active RISK/INCOMPLETE still wins and all suspended is NO_ACTIVE',async()=>{
 const db=await setupV6();try{
 // Six current client cards, one separate agent. All fixture identifiers are synthetic.
 await db.exec("update portal_private.clients set legal_name='TEST B',tax_identifier='TAX-2',registration_identifier='REG-2',authority_state='CONFIRMED',lifecycle_state='ACTIVE' where client_id='RONA-C002'");
 for(let n=3;n<=6;n++){await q(db,"insert into portal_private.clients values($1,$2,$3,$4,$5,'Россия','ACTIVE','CONFIRMED')",[ids(n),'RONA-C00'+n,'TEST '+n,'TAX-'+n,'REG-'+n]);await q(db,"insert into portal_private.client_card_profiles values($1)",[ids(n)]);}
 const ts=(await targets(db)).filter(v=>v.kind==='client'),a=iso(-12),b=iso(-10),c=iso(-8),d=iso(-6),e=iso(-4);
 assert.equal(ts.length,6);
 for(const t of ts)await record(db,t,t.display_id==='RONA-C006'?a:b,t.display_id==='RONA-C006'?no(a):both(b));
 const c6=ts.find(v=>v.display_id==='RONA-C006'),c1=ts.find(v=>v.display_id==='RONA-C001');
 let g=await groupProjection(db);assert.equal(g.companies.status,'INCOMPLETE');const x6=g.items.find(v=>v.id===c6.display_id);
 await decideCard(db,'client',c6.display_id,x6.issueFingerprint,'SUSPENDED');g=await groupProjection(db);
 assert.equal(g.companies.status,'CLEAR');assert.equal(g.companies.activeTotal,5);assert.equal(g.companies.suspendedTotal,1);assert.equal(new Date(g.companies.checkedAt).toISOString(),b);
 assert.equal(g.items.filter(v=>v.kind==='client').length,6);assert.equal(g.items.find(v=>v.id===c6.display_id).status,'INCOMPLETE');assert.equal(new Date(g.items.find(v=>v.id===c6.display_id).checkedAt).toISOString(),a);
 assert.equal((await targets(db)).filter(v=>v.kind==='client').length,6);assert.equal(g.agents.status,'PENDING');
 await record(db,c1,c,active(c),[finding(c)]);assert.equal((await groupProjection(db)).companies.status,'RISK');
 await record(db,c1,d,both(d),[finding(d,'CLOSED')]);assert.equal((await groupProjection(db)).companies.status,'CLEAR');
 for(const t of ts.filter(v=>v.display_id!=='RONA-C006'))await record(db,t,e,no(e));
 g=await groupProjection(db);assert.equal(g.companies.status,'INCOMPLETE');
 for(const t of ts.filter(v=>v.display_id!=='RONA-C006')){const v=g.items.find(x=>x.id===t.display_id);await decideCard(db,'client',t.display_id,v.issueFingerprint,'SUSPENDED');}
 g=await groupProjection(db);assert.equal(g.companies.status,'NO_ACTIVE');assert.equal(g.companies.activeTotal,0);assert.equal(g.companies.suspendedTotal,6);assert.equal(g.companies.checkedAt,null);
 assert.equal(g.items.filter(v=>v.kind==='client'&&v.suspension?.state==='SUSPENDED').length,6);assert.equal((await targets(db)).filter(v=>v.kind==='client').length,6);
 // Daily monitoring still updates a suspended card and does not erase suspension.
 const today=iso(-2);await record(db,c6,today,both(today));g=await groupProjection(db);assert.equal(g.companies.status,'NO_ACTIVE');assert.equal(g.items.find(v=>v.id===c6.display_id).status,'CLEAR');assert.equal(new Date(g.items.find(v=>v.id===c6.display_id).checkedAt).toISOString(),today);
 const agentTarget=(await targets(db)).find(v=>v.kind==='agent');await record(db,agentTarget,today,no(today));g=await groupProjection(db);const ai=g.items.find(v=>v.kind==='agent');await decideCard(db,'agent',ai.id,ai.issueFingerprint,'SUSPENDED');g=await groupProjection(db);assert.equal(g.agents.status,'NO_ACTIVE');assert.equal(g.agents.activeTotal,0);assert.equal(g.agents.suspendedTotal,1);assert.equal((await targets(db)).length,7);
 }finally{await db.close();}
});
