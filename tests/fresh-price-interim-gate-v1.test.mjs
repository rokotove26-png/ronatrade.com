import {PGlite} from '@electric-sql/pglite';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import test from 'node:test';
const names=readdirSync('supabase/migrations').filter(x=>x.endsWith('_fresh_price_book_interim_gate_v1.sql'));assert.equal(names.length,1);
const migration=readFileSync('supabase/migrations/'+names[0],'utf8');
test('fresh price gate rejects legacy/new app and ingress; preserves exact accepted intake and existing work',async()=>{
const db=new PGlite({extensions:{pgcrypto}}),id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0'),q=n=>"'"+id(n)+"'";
try{await db.exec(`create role anon;create role authenticated;create role service_role;create schema portal_private;create schema extensions;create extension pgcrypto schema extensions;
create table portal_private.publications(id uuid primary key,status text);
create table portal_private.publication_items(id uuid primary key,publication_key uuid,distribution_allowed boolean);
create table portal_private.portal_reverse_events(id uuid primary key,event_id text,idempotency_key text,actor_role text,client_key uuid,contract_key uuid,event_type text,authority_domain text,payload jsonb,processing_state text default 'RECEIVED',authority_state text default 'SOURCE_RECEIVED',lifecycle_state text default 'ACTIVE',created_at timestamptz default '2026-12-29T12:00Z');
create table portal_private.client_intake_v1(intake_id uuid primary key,source_kind text,source_record_id text,source_internal_key uuid,source_event_type text,source_idempotency_key text,source_submitted_at timestamptz,source_payload jsonb,source_fingerprint text,actionable_type text,client_key uuid,contract_key uuid,application_key uuid,routing_state text default 'PENDING');
create table portal_private.client_application_source_disposition_v2(intake_id uuid,disposition text);
create table portal_private.client_application_tombstones_v2(primary_intake_id uuid);
create table portal_private.client_applications(id uuid primary key,application_id text,client_key uuid,contract_key uuid,source_publication_item_id uuid,status text not null,source_intake_key uuid,amount numeric,price_mode text,source_system text,source_version text,source_submission_state text,submitted_at timestamptz);
create unique index client_applications_one_source_intake_v2 on portal_private.client_applications(source_intake_key) where (source_intake_key is not null);
create table portal_private.deals(id uuid,amount numeric);
create function portal_private.client_intake_actionable_type_v1(text,text,jsonb) returns text language sql immutable as $$select case when $1='PORTAL_REVERSE_EVENT' and nullif(upper(trim(coalesce($3->>'message_type',''))),'') is not null then upper(trim($3->>'message_type')) else upper(trim(coalesce($2,'UNKNOWN_CLIENT_ACTIONABLE'))) end$$;
create function portal_private.client_intake_effective_payload_v1(uuid) returns jsonb language sql stable as $$select source_payload from portal_private.client_intake_v1 where intake_id=$1$$;
insert into portal_private.publications values (${q(20)},'PUBLISHED');
insert into portal_private.publication_items values (${q(21)},${q(20)},true);
insert into portal_private.portal_reverse_events(id,event_id,idempotency_key,actor_role,client_key,contract_key,event_type,authority_domain,payload) values
(${q(30)},'E30','I30','CLIENT',${q(1)},${q(2)},'CLIENT_MESSAGE_SUBMIT','PRICE_CALCULATION','{"message_type":"DELIVERED_PRICE_CALCULATION_REQUEST_V1"}'),
(${q(31)},'E31','I31','CLIENT',${q(1)},${q(2)},'CLIENT_MESSAGE_SUBMIT','MESSAGE','{}'),
(${q(32)},'E32','I32','CLIENT',${q(1)},${q(2)},'CLIENT_MESSAGE_SUBMIT','PRICE_CALCULATION','{"message_type":"DELIVERED_PRICE_CALCULATION_REQUEST_V1","qa":true}'),
(${q(33)},'E33','I33','CLIENT',${q(1)},${q(2)},'CLIENT_MESSAGE_SUBMIT','PRICE_CALCULATION','{"message_type":"DELIVERED_PRICE_CALCULATION_REQUEST_V1"}');
insert into portal_private.client_intake_v1(intake_id,source_kind,source_record_id,source_internal_key,source_event_type,source_idempotency_key,source_submitted_at,source_payload,source_fingerprint,actionable_type,client_key,contract_key)
select case event_id when 'E30' then ${q(40)}::uuid when 'E31' then ${q(41)}::uuid when 'E32' then ${q(42)}::uuid else ${q(43)}::uuid end,'PORTAL_REVERSE_EVENT',event_id,id,event_type,idempotency_key,created_at,payload,encode(extensions.digest(concat_ws('|','PORTAL_REVERSE_EVENT',event_id,event_type,idempotency_key,payload::text),'sha256'),'hex'),'DELIVERED_PRICE_CALCULATION_REQUEST_V1',client_key,contract_key from portal_private.portal_reverse_events;
update portal_private.client_intake_v1 set source_fingerprint='forged' where intake_id=${q(43)};
insert into portal_private.client_applications(id,application_id,client_key,contract_key,source_publication_item_id,status,amount) values(${q(50)},'OLD',${q(1)},${q(2)},${q(21)},'SUBMITTED',100),(${q(51)},'DRAFT',${q(1)},${q(2)},${q(21)},'DRAFT',50);
insert into portal_private.deals values(${q(60)},100);
`);
await db.exec(migration);
const denied=async s=>assert.rejects(db.exec(s),/NO_CURRENT_PUBLISHED_PRICE/);
const app=(n,client=1,contract=2,price=21,intake=null,mode='REQUEST_DELIVERED_PRICE')=>`insert into portal_private.client_applications values(${q(n)},'A${n}',${q(client)},${q(contract)},${price?q(price):'null'},'SUBMITTED',${intake?q(intake):'null'},12,'${mode}','CLIENT_INTAKE','APPLICATION_BUSINESS_V2',${intake?"'SOURCE_INTAKE:"+id(intake)+"'":"null"},'2026-12-29T12:00Z')`;
await denied(app(52));await denied(app(53,1,2,null));await denied(app(54,3,2,null,40));await denied(app(55,1,3,null,40));await denied(app(56,1,2,null,41));await denied(app(59,1,2,null,42));await denied(app(61,1,2,null,43));await denied(app(62,1,2,21,40));await denied(app(63,1,2,null,40,'ACCEPT_PUBLISHED_PRICE'));
await db.exec(app(57,1,2,null,40));await assert.rejects(db.exec(app(58,1,2,null,40)),/duplicate key/);
await denied(`update portal_private.client_applications set status='SUBMITTED' where application_id='DRAFT'`);await db.exec(`update portal_private.client_applications set status='CANCELLED' where application_id='DRAFT';update portal_private.client_applications set status='APPROVED' where application_id='OLD';update portal_private.deals set amount=120 where id=${q(60)}`);
const event=(n,role,type,domain,payload={})=>`insert into portal_private.portal_reverse_events(id,event_id,idempotency_key,actor_role,client_key,contract_key,event_type,authority_domain,payload) values(${q(n)},'E${n}','I${n}','${role}',${q(1)},${q(2)},'${type}','${domain}','${JSON.stringify(payload)}')`;
await denied(event(70,'CLIENT','CLIENT_APPLICATION_SUBMIT','APPLICATION'));await denied(event(71,'AGENT','AGENT_APPLICATION_SUBMIT','APPLICATION'));await denied(event(72,'CLIENT','CLIENT_MESSAGE_SUBMIT','MESSAGE',{message_type:'DELIVERED_PRICE_CALCULATION_REQUEST_V1'}));await denied(event(73,'CLIENT','CLIENT_MESSAGE_SUBMIT','PRICE_CALCULATION'));await denied(event(74,'AGENT','AGENT_NOTE_SUBMIT','PRICE_CALCULATION'));await db.exec(event(75,'AGENT','AGENT_NOTE_SUBMIT','MESSAGE'));await db.exec(event(76,'CLIENT','CLIENT_MESSAGE_SUBMIT','MESSAGE'));await db.exec(event(77,'CLIENT','CLIENT_MESSAGE_SUBMIT','APPLICATION',{message_type:'APPLICATION_DETAILS_V5'}));await db.exec(event(78,'CLIENT','CLIENT_PAYMENT_PROOF_SUBMIT','PAYMENT'));await db.exec(event(79,'CLIENT','CLIENT_CLAIM_SUBMIT','CLAIM'));
await denied(`insert into portal_private.client_intake_v1(intake_id,actionable_type) values(${q(44)},'DELIVERED_PRICE_CALCULATION_REQUEST_V1')`);await db.exec(`insert into portal_private.client_intake_v1(intake_id,actionable_type) values(${q(45)},'CLIENT_MESSAGE_SUBMIT')`);await denied(`update portal_private.client_intake_v1 set actionable_type='DELIVERED_PRICE_CALCULATION_REQUEST_V1' where intake_id=${q(45)}`);await db.exec(`update portal_private.client_intake_v1 set application_key=${q(57)} where intake_id=${q(40)}`);
const result=await db.query('select application_id,status,amount from portal_private.client_applications order by application_id');assert.deepEqual(result.rows.map(r=>[r.application_id,r.status]),[['A57','SUBMITTED'],['DRAFT','CANCELLED'],['OLD','APPROVED']]);assert.equal((await db.query("select status from portal_private.publications")).rows[0].status,'PUBLISHED');assert.equal((await db.query("select count(*)::int n from portal_private.publication_items")).rows[0].n,1);
assert.equal((await db.query("select count(*)::int n from pg_trigger where tgname like 'zzzz_fresh_price_%' and tgenabled='O'")).rows[0].n,3);
}finally{await db.close();}
});
