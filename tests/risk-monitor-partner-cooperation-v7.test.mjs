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
import {readClientCooperationStatus,readAgentCooperationStatus} from '../supabase/functions/rona-portal-api/cooperation-status-v1.mjs';
import {onRequest as gateway} from '../functions/portal/api/[[path]].js';
const actorA='44444444-4444-4444-8444-444444444444',actorB='55555555-5555-4555-8555-555555555555',actorAgent='66666666-6666-4666-8666-666666666666',actorOtherAgent='77777777-7777-4777-8777-777777777777',agentB='88888888-8888-4888-8888-888888888888',personB='99999999-9999-4999-8999-999999999999';
const ids=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),CONA='QA-CONTRACT-A',CONB='QA-CONTRACT-B';
const init=async()=>{const db=await setupV5();await db.exec(`
alter table portal_private.agent_persons add column agent_person_id text;
alter table portal_private.agent_legal_entities add column agent_legal_entity_id text;
update portal_private.agent_persons set agent_person_id='QA-AGENT-A';
insert into portal_private.agent_persons(id,full_name,tax_identifier,lifecycle_state,authority_state,agent_person_id) values('${personB}','TEST B',null,'ACTIVE','CONFIRMED','QA-AGENT-B');
insert into portal_private.agent_card_profiles_v1 values('${agentB}','${personB}',null,'INDIVIDUAL','Россия');
update portal_private.clients set legal_name='TEST B',tax_identifier='TAX-2',registration_identifier='REG-2',lifecycle_state='ACTIVE',authority_state='CONFIRMED' where id='${draftId}';
create table portal_private.agent_user_bindings(user_id uuid,agent_person_key uuid,agent_legal_entity_key uuid,status text,revoked_at timestamptz,valid_from timestamptz,valid_to timestamptz,lifecycle_state text,authority_state text);
insert into portal_private.agent_user_bindings values('${actorAgent}','${person}',null,'ACTIVE',null,now()-interval '1 day',null,'ACTIVE','CONFIRMED'),('${actorOtherAgent}','${personB}',null,'ACTIVE',null,now()-interval '1 day',null,'ACTIVE','CONFIRMED');
create table portal_private.contracts(id uuid primary key,client_key uuid,contract_id text,contract_status text,lifecycle_state text,authority_state text);
insert into portal_private.contracts values('${ids(11)}','${id}','${CONA}','ACTIVE','ACTIVE','CONFIRMED'),('${ids(12)}','${draftId}','${CONB}','ACTIVE','ACTIVE','CONFIRMED');
create table portal_private.client_user_bindings(user_id uuid,client_key uuid,contract_key uuid,active boolean);
insert into portal_private.client_user_bindings values('${actorA}','${id}','${ids(11)}',true),('${actorA}','${draftId}','${ids(12)}',true),('${actorB}','${draftId}','${ids(12)}',true);
create function portal_private.client_user_has_contract_access(p_user uuid,p_contract uuid,p_at timestamptz) returns boolean language sql stable as $$
 select exists(select 1 from portal_private.client_user_bindings b where user_id=p_user and contract_key=p_contract and active) $$;
create table portal_private.client_intake_v1(intake_id uuid primary key,client_key uuid,contract_key uuid,source_kind text,actionable_type text);
create table portal_private.client_applications(id uuid primary key,application_id text unique,client_key uuid not null,contract_key uuid not null,status text not null,source_intake_key uuid unique,linked_deal_key uuid);
create table portal_private.portal_reverse_events(id uuid primary key default gen_random_uuid(),actor_role text,actor_user_id uuid,client_key uuid,contract_key uuid,agent_person_key uuid,event_type text,authority_domain text,authority_target_type text,authority_target_id text,payload jsonb default '{}');
create table portal_private.deals(id uuid primary key,client_key uuid not null,contract_key uuid not null,business_status text);
create table portal_private.payments(id uuid primary key,client_key uuid,deal_key uuid,amount int);
insert into portal_private.client_applications values('${ids(21)}','QA-APP-A','${id}','${ids(11)}','ACCEPTED',null,null);
insert into portal_private.deals values('${ids(31)}','${id}','${ids(11)}','EXECUTING');
insert into portal_private.payments values('${ids(41)}','${id}','${ids(31)}',100);
`);await db.exec(file('supabase/migrations/20261230134600_risk_monitor_new_business_gate_v1.sql'));await db.exec(file('supabase/migrations/20261230153500_risk_monitor_owner_resume_scope_v6.sql'));await db.exec(file('supabase/migrations/20261230155500_risk_monitor_partner_cooperation_v7.sql'));return db;};
const tag=db=>(strings,...values)=>db.query(strings.reduce((s,x,i)=>s+x+(i<values.length?'$'+(i+1):''),''),values).then(x=>x.rows);
const ctx=(role,user,impersonation=null)=>({roles:[role],user,impersonation}),imp=(effectiveRole,target,subjectMode='PORTAL_USER')=>({effectiveRole,subjectMode,...(effectiveRole==='CLIENT'?{targetClientKey:target}:{targetAgentPersonKey:target})});
const item=async(db,display)=>(await q(db,'select portal_private.risk_monitor_projection_v5() as j'))[0].j.items.find(x=>x.id===display);
const decision=(db,kind,display,fp,state)=>q(db,'select portal_private.risk_monitor_suspend_v5($1,$2,$3,$4,$5,$6,$7)',[''+kind,display,fp,state,owner,auth,sid]);
const suspend=async(db,kind,targetId)=>{const t=(await targets(db)).find(v=>v.card_id===targetId),time=iso(-10);await record(db,t,time,no(time));const x=await item(db,t.display_id);await decision(db,kind,t.display_id,x.issueFingerprint,'SUSPENDED');return t};
const resume=async(db,t)=>decision(db,t.kind,t.display_id,(await item(db,t.display_id)).resumeFingerprint,'RESUMED');
test('real owner suspension status is exact per current authorized client/contract and exact agent card; resume live; no risk details, sibling preview cannot enlarge scope',async()=>{
 const db=await init();try{const read=tag(db);
 const A=ctx('CLIENT',actorA),B=ctx('CLIENT',actorB),a=ctx('AGENT',actorAgent),b=ctx('AGENT',actorOtherAgent);
 const expected=(client_id,contract_id,suspended)=>({client_id,contract_id,suspended});
 assert.deepEqual(await readClientCooperationStatus(read,A,'RONA-C001',CONA),expected('RONA-C001',CONA,false));
 assert.deepEqual(await readClientCooperationStatus(read,A,'RONA-C002',CONB),expected('RONA-C002',CONB,false));
 const t=await suspend(db,'client',id);assert.deepEqual(await readClientCooperationStatus(read,A,'RONA-C001',CONA),expected('RONA-C001',CONA,true));
 assert.deepEqual(await readClientCooperationStatus(read,A,'RONA-C002',CONB),expected('RONA-C002',CONB,false));
 assert.equal(await readClientCooperationStatus(read,B,'RONA-C001',CONA),null);
 assert.equal(await readClientCooperationStatus(read,A,'RONA-C001',CONB),null);
 assert.equal(await readClientCooperationStatus(read,ctx('ADMIN',owner),'RONA-C001',CONA),null);
 assert.equal(await readClientCooperationStatus(read,ctx('CLIENT',actorA,imp('CLIENT',id)),'RONA-C002',CONB),null);
 assert.deepEqual(await readClientCooperationStatus(read,ctx('CLIENT',actorA,imp('CLIENT',id)),'RONA-C001',CONA),expected('RONA-C001',CONA,true));
 assert.deepEqual(await readClientCooperationStatus(read,ctx('CLIENT',owner,imp('CLIENT',id,'ADMIN_ENTITY')),'RONA-C001',CONA),expected('RONA-C001',CONA,true));
 assert.equal(await readClientCooperationStatus(read,ctx('CLIENT',actorA,imp('CLIENT',null)),'RONA-C001',CONA),null);
 await resume(db,t);assert.deepEqual(await readClientCooperationStatus(read,A,'RONA-C001',CONA),expected('RONA-C001',CONA,false));
 await db.exec("update portal_private.client_user_bindings set active=false where user_id='"+actorA+"' and contract_key='"+ids(11)+"'");
 assert.equal(await readClientCooperationStatus(read,A,'RONA-C001',CONA),null);
 assert.deepEqual(await readAgentCooperationStatus(read,a),{agent_person_id:'QA-AGENT-A',suspended:false});
 const ag=await suspend(db,'agent',agent);assert.deepEqual(await readAgentCooperationStatus(read,a),{agent_person_id:'QA-AGENT-A',suspended:true});
 assert.deepEqual(await readAgentCooperationStatus(read,b),{agent_person_id:'QA-AGENT-B',suspended:false});
 assert.equal(await readAgentCooperationStatus(read,ctx('AGENT',actorAgent,imp('AGENT',personB))),null);
 assert.deepEqual(await readAgentCooperationStatus(read,ctx('AGENT',owner,imp('AGENT',person,'ADMIN_ENTITY'))),{agent_person_id:'QA-AGENT-A',suspended:true});
 await resume(db,ag);assert.deepEqual(await readAgentCooperationStatus(read,a),{agent_person_id:'QA-AGENT-A',suspended:false});
 // A second active binding/card makes the user ambiguous, even if a stale
 // impersonation token was originally bound to one of them.
 await q(db,"insert into portal_private.agent_user_bindings values($1,$2,null,'ACTIVE',null,now()-interval '1 day',null,'ACTIVE','CONFIRMED')",[actorAgent,personB]);
 assert.equal(await readAgentCooperationStatus(read,a),null);assert.equal(await readAgentCooperationStatus(read,ctx('AGENT',actorAgent,imp('AGENT',person))),null);
 await q(db,"delete from portal_private.agent_user_bindings where user_id=$1 and agent_person_key=$2",[actorAgent,personB]);
 await q(db,"insert into portal_private.agent_card_profiles_v1 values($1,$2,null,'INDIVIDUAL','Россия')",[ids(77),person]);
 assert.equal(await readAgentCooperationStatus(read,a),null);assert.equal(await readAgentCooperationStatus(read,ctx('AGENT',owner,imp('AGENT',person,'ADMIN_ENTITY'))),null);
 }finally{await db.close();}
});
test('actual event insertion guard protects general messages/notes, exact A/B unaffected scopes, and preserves existing application details, admin/claims/payment/doc events and obligations',async()=>{
 const db=await init();try{
 const t=await suspend(db,'client',id),ag=await suspend(db,'agent',agent);
 const emit=(role,user,client,contract,personKey,type,domain='CLIENT_COMMUNICATION',targetType='MESSAGE',target=null,payload={})=>q(db,'insert into portal_private.portal_reverse_events(actor_role,actor_user_id,client_key,contract_key,agent_person_key,event_type,authority_domain,authority_target_type,authority_target_id,payload) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb)',[role,user,client,contract,personKey,type,domain,targetType,target,JSON.stringify(payload)]);
 await assert.rejects(emit('CLIENT',actorA,id,ids(11),null,'CLIENT_MESSAGE_SUBMIT'),/COOPERATION_SUSPENDED/);
 await emit('CLIENT',actorA,draftId,ids(12),null,'CLIENT_MESSAGE_SUBMIT');
 await emit('CLIENT',actorA,id,ids(11),null,'CLIENT_MESSAGE_SUBMIT','APPLICATION','APPLICATION','QA-APP-A',{message_type:'APPLICATION_DETAILS_V5',application_id:'QA-APP-A'});
 await assert.rejects(emit('CLIENT',actorA,id,ids(11),null,'CLIENT_MESSAGE_SUBMIT','APPLICATION','APPLICATION','QA-APP-FOREIGN',{message_type:'APPLICATION_DETAILS_V5',application_id:'QA-APP-FOREIGN'}),/COOPERATION_SUSPENDED/);
 await assert.rejects(emit('CLIENT',actorA,id,ids(11),null,'CLIENT_MESSAGE_SUBMIT','CLIENT_COMMUNICATION','MESSAGE','QA-APP-A',{message_type:'APPLICATION_DETAILS_V5',application_id:'QA-APP-A'}),/COOPERATION_SUSPENDED/);
 for(const type of ['CLIENT_CLAIM_SUBMIT','CLIENT_PAYMENT_PROOF_SUBMIT','CLIENT_DOCUMENT_ACK'])await emit('CLIENT',actorA,id,ids(11),null,type);
 for(const type of ['CLIENT_MESSAGE_SUBMIT','ADMIN_CLIENT_MESSAGE_SUBMIT','ADMIN_AGENT_MESSAGE_SUBMIT'])await emit('ADMIN',owner,id,ids(11),null,type);
 for(const type of ['AGENT_MESSAGE_SUBMIT','AGENT_NOTE_SUBMIT']){
  await assert.rejects(emit('AGENT',actorAgent,null,null,person,type),/COOPERATION_SUSPENDED/);
  await emit('AGENT',actorOtherAgent,null,null,personB,type);
  await assert.rejects(emit('AGENT',actorAgent,null,null,personB,type),/COOPERATION_SCOPE_UNAVAILABLE/);
 }
 const app=()=>q(db,"insert into portal_private.client_applications values($1,'QA-APP-NEW',$2,$3,'SUBMITTED',null,null)",[ids(22),id,ids(11)]);
 const deal=()=>q(db,"insert into portal_private.deals values($1,$2,$3,'REGISTERED')",[ids(32),id,ids(11)]);
 await assert.rejects(app(),/COOPERATION_SUSPENDED/);await assert.rejects(deal(),/COOPERATION_SUSPENDED/);
 assert.equal((await q(db,"select business_status from portal_private.deals where id=$1",[ids(31)]))[0].business_status,'EXECUTING');assert.equal((await q(db,'select amount from portal_private.payments where id=$1',[ids(41)]))[0].amount,100);
 await resume(db,t);await resume(db,ag);await app();await deal();
 await emit('CLIENT',actorA,id,ids(11),null,'CLIENT_MESSAGE_SUBMIT');await emit('AGENT',actorAgent,null,null,person,'AGENT_MESSAGE_SUBMIT');
 await db.exec('set role authenticated');await assert.rejects(emit('ADMIN',owner,id,ids(11),null,'CLIENT_MESSAGE_SUBMIT'),/permission denied/);await db.exec('reset role');
 }finally{await db.close();}
});
test('same-origin gateway forwards fresh authenticated scope and strips private extra fields, malformed state fails closed',async()=>{
 const original=globalThis.fetch,tab='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';let mode='client',calls=0;
 globalThis.fetch=async(url,init)=>{calls++;assert.ok(String(url).includes('/functions/v1/rona-portal-api/v1/'));assert.equal(new Headers(init.headers).get('authorization'),'Bearer ACCESS');
 if(mode==='client')return new Response(JSON.stringify({ok:true,data:{client_id:'QA-A',contract_id:'QA-CON',suspended:true,identity_hash:'private',findings:['private']}}),{status:200,headers:{'content-type':'application/json'}});
 if(mode==='agent')return new Response(JSON.stringify({ok:true,data:{agent_person_id:'QA-AGENT-A',suspended:false,agent_card_id:'private'}}),{status:200,headers:{'content-type':'application/json'}});
 return new Response(JSON.stringify({ok:true,data:{client_id:'QA-A',contract_id:'QA-CON',suspended:'false'}}),{status:200,headers:{'content-type':'application/json'}});
 };
 try{
 const go=(role,extra={})=>gateway({request:new Request('https://ronaoil.com/portal/api/v1/'+role+'/cooperation-status'+(role==='client'?'?clientId=QA-A&contractId=QA-CON':''),{headers:{cookie:'rona_portal_at=ACCESS',...extra}})});
 assert.deepEqual(await (await go('client')).json(),{ok:true,data:{client_id:'QA-A',contract_id:'QA-CON',suspended:true}});
 mode='agent';assert.deepEqual(await (await go('agent')).json(),{ok:true,data:{agent_person_id:'QA-AGENT-A',suspended:false}});
 mode='bad';assert.equal((await go('client')).status,503);
 const before=calls;assert.equal((await go('client',{cookie:'rona_portal_at=ACCESS; rona_admin_imp=TOKEN'})).status,409);assert.equal(calls,before);
 }finally{globalThis.fetch=original;}
 const edge=file('supabase/functions/rona-portal-api/index.ts');assert.match(edge,/const c=await authenticate\(req\)/);assert.match(edge,/readClientCooperationStatus\(sql,c,clientId,contractId\)/);assert.match(edge,/readAgentCooperationStatus\(sql,c\)/);
});
