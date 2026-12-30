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

const setupV8=async()=>{const db=await setupV6();await db.exec(file('supabase/migrations/20261230163000_risk_monitor_manual_suspension_v8.sql'));return db;};
const manual=(db,item,fp=item.manualSuspendFingerprint,actor=owner,session=sid)=>q(db,'select portal_private.risk_monitor_manual_suspend_v8($1,$2,$3,$4,$5,$6) as j',[item.kind,item.id,fp,actor,auth,session]);
test('manual draft client/agent suspension before observations: real audit, no fake risk or acceptance; repeat safe and stale replay denied',async()=>{
 const db=await setupV8();try{
 let p=await groupProjection(db),c=p.items.find(x=>x.id==='RONA-C002'),a=p.items.find(x=>x.kind==='agent');
 assert.equal(c.status,'INCOMPLETE');assert.equal(a.status,'PENDING');assert.match(c.manualSuspendFingerprint,/^[a-f0-9]{64}$/);assert.match(a.manualSuspendFingerprint,/^[a-f0-9]{64}$/);
 await assert.rejects(manual(db,c,a.manualSuspendFingerprint),/RISK_ACCEPTANCE_CHANGED/);
 await assert.rejects(manual(db,c,c.manualSuspendFingerprint,person),/OWNER_REQUIRED/);
 await assert.rejects(manual(db,c,c.manualSuspendFingerprint,owner,person),/OWNER_REQUIRED/);
 await db.exec('set role authenticated');await assert.rejects(manual(db,c),/permission denied/);await db.exec('reset role');
 await db.exec("update portal_private.clients set legal_name='CHANGED' where client_id='RONA-C002';");
 await assert.rejects(manual(db,c),/RISK_ACCEPTANCE_CHANGED/);c=(await groupProjection(db)).items.find(x=>x.id===c.id);
 const before=await projection(db),old=c.manualSuspendFingerprint;await manual(db,c);await manual(db,c);await manual(db,a);
 assert.deepEqual(await projection(db),before);
 p=await groupProjection(db);c=p.items.find(x=>x.id===c.id);a=p.items.find(x=>x.kind==='agent');assert.equal(c.manualSuspendFingerprint,null);assert.equal(c.status,'INCOMPLETE');assert.equal(c.suspension.state,'SUSPENDED');assert.equal(a.suspension.state,'SUSPENDED');
 assert.equal((await q(db,'select portal_private.risk_monitor_company_suspended_v1($1) as blocked',[draftId]))[0].blocked,true);
 const audit=await q(db,'select * from portal_private.risk_monitor_suspension_events_v5');
 assert.equal(audit.length,2);for(const row of audit){assert.equal(row.checked_at,null);assert.equal(row.issue_snapshot.decisionSource,'MANUAL_OWNER_DECISION');assert.equal(row.issue_snapshot.status,row.kind==='client'?'INCOMPLETE':'PENDING');assert.equal(row.actor_portal_user_id,owner);assert.equal(row.actor_session_id,sid);}
 await decideCard(db,c.kind,c.id,c.resumeFingerprint,'RESUMED');c=(await groupProjection(db)).items.find(x=>x.id===c.id);assert.equal(c.suspension,null);assert.equal(c.acceptance,null);assert.notEqual(c.manualSuspendFingerprint,old);
 await assert.rejects(manual(db,c,old),/RISK_ACCEPTANCE_CHANGED/);
 }finally{await db.close();}
});
test('manual CLEAR survives subsequent daily CLEAR; group excludes only suspended, resume leaves current risk and old obligations unchanged',async()=>{
 const db=await setupV8();try{
 const t=(await targets(db)).find(v=>v.card_id===id),time=iso(-12),next=iso(-8);
 await record(db,t,time,both(time));let c=await current(db);assert.equal(c.status,'CLEAR');assert.match(c.manualSuspendFingerprint,/^[a-f0-9]{64}$/);
 const stale=c.manualSuspendFingerprint;await record(db,t,next,both(next));await assert.rejects(manual(db,c,stale),/RISK_ACCEPTANCE_CHANGED/);
 c=await current(db);const riskBefore=await projection(db);await manual(db,c);assert.deepEqual(await projection(db),riskBefore);assert.equal(await gate(db),true);
 await record(db,t,iso(-6),both(iso(-6)));c=await current(db);assert.equal(c.status,'CLEAR');assert.equal(c.suspension.state,'SUSPENDED');
 await record(db,t,iso(-4),active(iso(-4)),[finding(iso(-4))]);c=await current(db);assert.equal(c.status,'RISK');assert.equal(c.findings.length,1);assert.equal(c.suspension.state,'SUSPENDED');
 await decide(db,c.resumeFingerprint,'RESUMED');c=await current(db);assert.equal(c.status,'RISK');assert.equal(c.findings.length,1);assert.equal(c.acceptance,null);assert.equal(await gate(db),false);
 assert.equal((await q(db,'select count(*)::int n from portal_private.risk_monitor_acceptances_v5'))[0].n,0);
 }finally{await db.close();}
});
test('admin gateway forwards only same-origin authenticated admin POST; edge checks owner, exact payload and stale 409',async()=>{
 const {onRequest:gateway}=await import('../functions/portal/admin-authority/[[path]].js');
 const path='/companies/risk-monitor/manual-suspend',payload={kind:'agent',id:agent,issueFingerprint:'a'.repeat(64),confirm:true};
 const ownerContext={email:'office_kg@ronaoil.com',portalIdentity:'OWNER_ADMIN',user:owner,auth,sid};
 const edgeSource=file('supabase/functions/rona-admin-control-plane/index.ts');
 const start=edgeSource.indexOf('    if(path==="/companies/risk-monitor/manual-suspend"){');
 const end=edgeSource.indexOf('    if(path==="/companies/risk-monitor/suspend"',start);
 assert.ok(start>=0&&end>start);
 const handler=vm.runInNewContext('(async(req,ctx,path,sql)=>{const send=(status,body)=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json"}});const jsonBody=async r=>r.json();'+edgeSource.slice(start,end)+'})',{Response});
 const request=(body=payload,origin='https://ronaoil.com',cookie='rona_portal_at=synthetic-admin',method='POST')=>new Request('https://ronaoil.com/portal/admin-authority'+path,{method,headers:{origin,cookie,'content-type':'application/json'},...(method==='POST'?{body:JSON.stringify(body)}:{})});
 let sqlCalls=0,upstreamCalls=0,role='ADMIN',identity=ownerContext,stale=false;
 const sql=(strings,...values)=>{sqlCalls++;assert.match(strings.join('?'),/risk_monitor_manual_suspend_v8/);assert.deepEqual(Array.from(values),[payload.kind,payload.id,payload.issueFingerprint,owner,auth,sid]);if(stale)throw Error('RISK_ACCEPTANCE_CHANGED');return [{data:{ok:true,decision:'SUSPENDED'}}];};
 const originalFetch=globalThis.fetch;
 try{
  globalThis.fetch=async (url,init={})=>{
   if(String(url).endsWith('/session/me'))return new Response(JSON.stringify({ok:true,user:{roles:[role]}}),{status:200,headers:{'content-type':'application/json'}});
   assert.ok(String(url).endsWith('/rona-admin-control-plane'+path));upstreamCalls++;
   return handler(new Request('https://synthetic.invalid'+path,init),identity,path,sql);
  };
  assert.equal((await gateway({request:request(payload,'https://foreign.invalid')})).status,403);
  assert.equal((await gateway({request:request(payload,'https://ronaoil.com','')})).status,401);
  role='CLIENT';assert.equal((await gateway({request:request()})).status,403);role='ADMIN';assert.equal(upstreamCalls,0);
  identity={...ownerContext,portalIdentity:'ADMIN'};assert.equal((await gateway({request:request()})).status,403);identity=ownerContext;
  assert.equal((await gateway({request:request(payload,'https://ronaoil.com','rona_portal_at=synthetic-admin','GET')})).status,405);
  assert.equal((await gateway({request:request({...payload,confirm:false})})).status,400);
  assert.equal((await gateway({request:request({...payload,actor:owner})})).status,400);assert.equal(sqlCalls,0);
  let response=await gateway({request:request()});assert.equal(response.status,200);assert.equal((await response.json()).data.decision,'SUSPENDED');assert.equal(response.headers.get('cache-control'),'no-store');
  stale=true;response=await gateway({request:request()});assert.equal(response.status,409);assert.equal((await response.json()).code,'RISK_ACCEPTANCE_CHANGED');assert.equal(sqlCalls,2);
 }finally{globalThis.fetch=originalFetch;}
});
