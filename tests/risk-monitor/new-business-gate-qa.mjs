import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
// Isolated synthetic PostgreSQL substrate. Only the shared reader is stubbed;
// the production migration and trigger bodies are executed unchanged.
const db=new PGlite(),id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
await db.exec(`create role anon;create role authenticated;create role service_role;create role qa_admin;create role qa_agent;create role qa_ai;create schema portal_private;
create table portal_private.clients(id uuid primary key);
create table portal_private.client_intake_v1(intake_id uuid primary key,client_key uuid,contract_key uuid,source_kind text,actionable_type text);
create table portal_private.client_applications(id uuid primary key,client_key uuid not null,contract_key uuid not null,status text not null,source_intake_key uuid unique,linked_deal_key uuid);
create table portal_private.portal_reverse_events(id uuid primary key,client_key uuid,event_type text,payload jsonb default '{}');
create table portal_private.deals(id uuid primary key,client_key uuid not null,contract_key uuid not null,business_status text);
create table portal_private.payments(id uuid primary key,client_key uuid,deal_key uuid,amount int);
create table portal_private.contracts(id uuid primary key,client_key uuid);
create table portal_private.qa_effective_suspensions(client_id uuid primary key,suspended boolean);
create function portal_private.risk_monitor_company_suspended_v1(p_client_id uuid) returns boolean language sql stable security definer set search_path='pg_catalog','portal_private' as $$ select case when exists(select 1 from portal_private.qa_effective_suspensions where client_id=p_client_id) then (select suspended from portal_private.qa_effective_suspensions where client_id=p_client_id) else false end $$;
insert into portal_private.clients values('${id(1)}'),('${id(2)}'),('${id(3)}');insert into portal_private.contracts values('${id(11)}','${id(1)}'),('${id(12)}','${id(2)}');
insert into portal_private.client_applications values('${id(21)}','${id(1)}','${id(11)}','ACCEPTED_AWAITING_DEAL_REGISTRATION',null,null),('${id(22)}','${id(1)}','${id(11)}','DRAFT',null,null);
insert into portal_private.deals values('${id(31)}','${id(1)}','${id(11)}','REGISTERED');
insert into portal_private.client_intake_v1 values('${id(41)}','${id(1)}','${id(11)}','PORTAL_REVERSE_EVENT','DELIVERED_PRICE_CALCULATION_REQUEST_V1');
insert into portal_private.qa_effective_suspensions values('${id(1)}',true),('${id(3)}',null);
grant usage on schema portal_private to authenticated, service_role, qa_admin, qa_agent, qa_ai;
grant select,insert,update on portal_private.client_applications,portal_private.deals,portal_private.portal_reverse_events,portal_private.client_intake_v1,portal_private.payments to authenticated,service_role,qa_admin,qa_agent,qa_ai;`);
await db.exec(await readFile(new URL('../../supabase/migrations/20261230134600_risk_monitor_new_business_gate_v1.sql',import.meta.url),'utf8'));
const q=(s,p=[])=>db.query(s,p);const deny=async fn=>assert.rejects(fn,/COOPERATION_SUSPENDED/);
for(const [n,role] of ['authenticated','qa_agent','qa_admin','qa_ai','service_role'].entries()){
 await db.exec(`set role ${role}`);
 // No alternate actor route can bypass the same DB write boundary.
 await deny(()=>q('insert into portal_private.client_applications values($1,$2,$3,\'SUBMITTED\',null,null)',[id(100+n),id(1),id(11)]));
 await deny(()=>q('insert into portal_private.deals values($1,$2,$3,\'REGISTERED\')',[id(200+n),id(1),id(11)]));
 await deny(()=>q("insert into portal_private.portal_reverse_events values($1,$2,'CLIENT_APPLICATION_SUBMIT','{}')",[id(300+n),id(1)]));
 await deny(()=>q("insert into portal_private.portal_reverse_events values($1,$2,'CLIENT_MESSAGE_SUBMIT','{\"message_type\":\"DELIVERED_PRICE_CALCULATION_REQUEST_V1\"}')",[id(350+n),id(1)]));
 await deny(()=>q("insert into portal_private.client_intake_v1 values($1,$2,$3,'PORTAL_REVERSE_EVENT','DELIVERED_PRICE_CALCULATION_REQUEST_V1')",[id(400+n),id(1),id(11)]));
 await deny(()=>q("update portal_private.client_applications set status='SUBMITTED' where id=$1",[id(22)]));
 // This same actor retains the authority granted by the upstream role/binding
 // model for another authorized company. No user-global suspension.
 await q('insert into portal_private.client_applications values($1,$2,$3,\'SUBMITTED\',null,null)',[id(500+n),id(2),id(12)]);
 await q('insert into portal_private.deals values($1,$2,$3,\'REGISTERED\')',[id(600+n),id(2),id(12)]);
 await q("insert into portal_private.portal_reverse_events values($1,$2,'CLIENT_PAYMENT_PROOF_SUBMIT','{}')",[id(700+n),id(1)]);
 await db.exec('reset role');
}
// Already received intake is allowed to become its unique business record.
await q("insert into portal_private.client_applications values($1,$2,$3,'SUBMITTED',$4,null)",[id(800),id(1),id(11),id(41)]);
await assert.rejects(()=>q("insert into portal_private.client_applications values($1,$2,$3,'SUBMITTED',$4,null)",[id(801),id(1),id(11),id(41)]),/duplicate key/);
// An already accepted application cannot register a new deal. Atomic failure
// leaves its accepted status and link unchanged, no new deal is committed.
await db.exec('begin');
await deny(()=>q("insert into portal_private.deals values($1,$2,$3,'REGISTERED')",[id(900),id(1),id(11)]));
await db.exec('rollback');
assert.deepEqual((await q('select status,linked_deal_key from portal_private.client_applications where id=$1',[id(21)])).rows,[{status:'ACCEPTED_AWAITING_DEAL_REGISTRATION',linked_deal_key:null}]);
// Existing deal transitions, corrections, claims, payment evidence and actual
// payment rows proceed while suspended. Existing contract and app remain.
await q("update portal_private.deals set business_status='EXECUTING' where id=$1",[id(31)]);
await q('insert into portal_private.payments values($1,$2,$3,100)',[id(910),id(1),id(31)]);
await q("insert into portal_private.portal_reverse_events values($1,$2,'CLIENT_CLAIM_SUBMIT','{}')",[id(911),id(1)]);
await q("insert into portal_private.portal_reverse_events values($1,$2,'CLIENT_MESSAGE_SUBMIT','{\"message_type\":\"APPLICATION_DETAILS_V5\"}')",[id(912),id(1)]);
assert.equal((await q('select count(*)::int n from portal_private.payments')).rows[0].n,1);
assert.equal((await q('select count(*)::int n from portal_private.contracts')).rows[0].n,2);
assert.equal((await q('select business_status from portal_private.deals where id=$1',[id(31)])).rows[0].business_status,'EXECUTING');
await assert.rejects(()=>q('insert into portal_private.deals values($1,$2,$3,\'REGISTERED\')',[id(920),id(3),id(12)]),/COOPERATION_SCOPE_UNAVAILABLE/);
// A separately approved RESUMED decision restores normal creation.
await q('update portal_private.qa_effective_suspensions set suspended=false where client_id=$1',[id(1)]);
await q("insert into portal_private.client_applications values($1,$2,$3,'SUBMITTED',null,null)",[id(921),id(1),id(11)]);
await q("insert into portal_private.deals values($1,$2,$3,'REGISTERED')",[id(922),id(1),id(11)]);
assert.equal((await q("select has_function_privilege('authenticated','portal_private.assert_new_business_cooperation_v1(uuid)','execute') as permitted")).rows[0].permitted,false);
console.log('PASS new-business gate: five actor paths, direct/delivered/intake/draft/deal; other-company isolation; accepted row and existing obligations; explicit resume; private authority.');
await db.close();
