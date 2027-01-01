import {allowedAgentCp,personalAgentCpInput} from '../supabase/functions/rona-portal-api/personal-agent-cp-v1.mjs';
import {isAgentCpAccepted,scheduleAgentCpWake} from '../supabase/functions/rona-portal-api/agent-cp-wake-dispatch.mjs';
import {runInNewContext} from 'node:vm';import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createHash} from 'node:crypto';import {PGlite} from '@electric-sql/pglite';import {readPersonalAgentCp,submitPersonalAgentCp,personalAgentCpPdf} from '../supabase/functions/rona-portal-api/personal-agent-cp-v1.mjs';
const file=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),q=(db,s,p=[])=>db.query(s,p).then(x=>x.rows),one=(db,s,p=[])=>q(db,s,p).then(x=>x[0]?.j),sha=b=>createHash('sha256').update(b).digest('hex');
const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',auth='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',sid='cccccccc-cccc-4ccc-8ccc-cccccccccccc',other='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const rid=i=>`${String(i).repeat(8)}-${String(i).repeat(4)}-4${String(i).repeat(3)}-8${String(i).repeat(3)}-${String(i).repeat(12)}`;
const row={product:'QA PRODUCT ONE',producer:'QA MAKER',supplier:'QA INTERNAL SUPPLIER',currency:'USD',unit:'TONNE',transport:'RAIL',minimumWagons:1,originCountryCode:'AA',destinationCountryCode:'BB',destination:'QA STATION',border:'QA BORDER',basis:'DAP',formula:{indexCode:'QA_INDEX1',purchasePremium:'12.345678',salePremium:'23.456789',pricingDateBasis:'SHIPMENT_DATE'},fixedPrice:null,paymentDeadlineBankingDays:null,validFrom:'2000-01-01',validTo:'2999-01-31',buyerPayments:[{advancePercent:20,balancePercent:80,balanceTrigger:'DAP_DELIVERY'},{advancePercent:0,balancePercent:100,balanceTrigger:'DAP_DELIVERY'}],supplierPayment:{advancePercent:20,balancePercent:80,balanceTrigger:null},qualityPassportRegistryId:null,sourceReference:null,sourceDate:null};
const assets={letterhead:Buffer.from('QA letterhead'),signature:Buffer.from('QA signature'),seal:Buffer.from('QA seal')};const policy={approvedDriveFolderId:'QA_PRIVATE_FOLDER_ONLY',approvedAssets:{standardId:'RONA-DOC-STANDARD:4',masterId:'RONA-DOC-2026-000081',masterSha256:sha('QA master'),letterheadSha256:sha(assets.letterhead),signatureSha256:sha(assets.signature),sealSha256:sha(assets.seal),approved:true}};
const create=(db,p,i)=>one(db,'select portal_private.formula_price_draft_create_v1($1,true,$2::jsonb,$3,$4,$5) j',[rid(i),JSON.stringify(p),owner,auth,sid]);const preview=db=>one(db,'select portal_private.formula_price_publication_preview_v1($1,$2,$3) j',[owner,auth,sid]);const publish=(db,fp,actor=owner)=>one(db,"select portal_private.formula_price_publish_v1($1,true,array['CLIENT','AGENT'],$2,$3,$4) j",[fp,actor,auth,sid]);
async function setup(applyImp=true){const db=new PGlite();await db.exec(`create role anon;create role authenticated;create role service_role;create table public.rona_admin_operations_invalidation_v1(domain text primary key check(domain in ('OPERATIONS','DEALS','DOCUMENTS','FINANCE','RAIL','REGISTRY','PRICES')),version bigint not null,updated_at timestamptz not null);insert into public.rona_admin_operations_invalidation_v1 values('PRICES',11,now());create schema portal_private;grant usage on schema portal_private to anon,authenticated,service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_app_meta_data jsonb);create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);insert into auth.users values('${auth}','office_kg@ronaoil.com','{"portal_identity":"OWNER_ADMIN"}');insert into auth.sessions values('${sid}','${auth}',now()+interval '1 day');create function portal_private.resolve_portal_auth(p_auth uuid,p_sid text) returns table(portal_user_id uuid,roles text[],session_allowed boolean) language sql stable as $$ select '${owner}'::uuid,array['ADMIN'],true where p_auth='${auth}' and p_sid='${sid}' $$;
create table portal_private.owner_canonical_document_standards(standard_key text,version integer,status text,rules jsonb);create table portal_private.owner_canonical_document_assets(asset_key text,version integer,status text,owner_approved_at timestamptz,sha256 text,content bytea);
create table portal_private.assistant_document_register_v1(id uuid primary key,registry_number text,document_type text,status text,mime_type text,authoritative_filename text,drive_file_id text,drive_revision_id text,sha256 text,source_ref text);
create table portal_private.assistant_document_versions_v1(id uuid primary key,document_registry_id uuid,version_number integer,authoritative_filename text,drive_file_id text,drive_revision_id text,sha256 text,source_ref text);`);
 await q(db,"insert into portal_private.owner_canonical_document_standards values('RONA-DOC-STANDARD',4,'ACTIVE',$1::jsonb)",[JSON.stringify({qc:{},scope:{},layout:{},version:4,contract:{},versioning:{},source_lock:{},owner_approval:{},...Object.fromEntries(Object.entries(assets).map(([k,b])=>[k,{sha256:sha(b)}]))})]);
 for(const [k,b] of Object.entries(assets))await q(db,"insert into portal_private.owner_canonical_document_assets values($1,1,'ACTIVE',now(),$2,$3)",['RONA-CANONICAL-'+k.toUpperCase(),sha(b),b]);
 await db.exec(file('supabase/migrations/20261230202500_admin_formula_price_drafts_v1.sql'));await db.exec(file('supabase/migrations/20261230230000_admin_formula_price_publication_v1.sql'));
 // A real preexisting published snapshot must survive migration unchanged.
 await create(db,row,1);const old=await preview(db),oldPublished=await publish(db,old.fingerprint);await db.exec(`
create table portal_private.agent_persons(id uuid primary key);
create table portal_private.agent_card_profiles_v1(id uuid primary key,agent_person_key uuid);
create table portal_private.portal_users(id uuid primary key,status text,authority_state text,lifecycle_state text);
insert into portal_private.portal_users values('${owner}','ACTIVE','CONFIRMED','ACTIVE'),('${other}','ACTIVE','CONFIRMED','ACTIVE'),('${rid(9)}','ACTIVE','CONFIRMED','ACTIVE');
create table portal_private.portal_user_roles(user_id uuid,role text,status text,revoked_at timestamptz);
insert into portal_private.portal_user_roles values('${other}','AGENT','ACTIVE',null),('${rid(9)}','AGENT','ACTIVE',null);
create table portal_private.admin_impersonation_sessions(id uuid primary key,actor_admin_portal_user_id uuid,actor_admin_auth_user_id uuid,actor_admin_session_id uuid,effective_portal_user_id uuid,effective_role text,target_client_key uuid,target_agent_person_key uuid,correlation_id uuid,status text,started_at timestamptz,expires_at timestamptz,ended_at timestamptz,metadata jsonb);
create table portal_private.admin_impersonation_events(id uuid primary key default gen_random_uuid(),impersonation_session_id uuid,actor_admin_portal_user_id uuid,actor_admin_auth_user_id uuid,actor_admin_session_id uuid,effective_portal_user_id uuid,effective_role text,target_client_key uuid,target_agent_person_key uuid,request_id uuid,correlation_id uuid,method text,route text,action text,result text,metadata jsonb);

create table portal_private.qa_agent(id uuid primary key,person text,user_id uuid,suspended boolean,active boolean);
insert into portal_private.agent_persons values('${rid(7)}'),('${rid(8)}');
insert into portal_private.agent_card_profiles_v1 values('${rid(4)}','${rid(7)}'),('${rid(5)}','${rid(8)}');
insert into portal_private.qa_agent values('${rid(4)}','QA-AGENT-1','${other}',false,true),('${rid(5)}','QA-AGENT-2','${rid(9)}',false,true);
insert into auth.sessions values('${rid(6)}','${rid(2)}',now()+interval '1 day'),('${rid(3)}','${rid(1)}',now()+interval '1 day');
create function portal_private.resolve_portal_auth(p_auth uuid,p_sid uuid) returns table(portal_user_id uuid,roles text[],session_allowed boolean) language sql stable as $$ select '${other}'::uuid,array['AGENT'],true where p_auth='${rid(2)}' and p_sid='${rid(6)}' union all select '${rid(9)}'::uuid,array['AGENT'],true where p_auth='${rid(1)}' and p_sid='${rid(3)}' union all select '${owner}'::uuid,array['ADMIN'],true where p_auth='${auth}' and p_sid='${sid}' $$;
create function portal_private.risk_monitor_agent_card_scope_v7(u uuid,b uuid,a boolean) returns table(agent_person_id text,agent_card_id uuid) language sql stable as $$select qa.person,qa.id from portal_private.qa_agent qa join portal_private.agent_card_profiles_v1 ac on ac.id=qa.id where qa.active and ((a and ac.agent_person_key=b) or (not a and qa.user_id=u and (b is null or ac.agent_person_key=b)))$$;
create function portal_private.risk_monitor_agent_suspended_v1(card uuid) returns boolean language sql stable as $$select suspended from portal_private.qa_agent where id=card$$;
create type portal_private.staff_functional_role_enum as enum ('LEGAL','ACCOUNTING','MARKET_ANALYST','SYSTEM_ADMIN','FINANCE','OPERATIONS_DIRECTOR','ASSISTANT','COMMERCIAL_DIRECTOR');
create function portal_private.staff_role_for_reverse_event(p_event_type text) returns portal_private.staff_functional_role_enum language sql immutable as $$ select case when p_event_type='CLIENT_CLAIM_SUBMIT' then 'LEGAL'::portal_private.staff_functional_role_enum when p_event_type='CLIENT_PAYMENT_PROOF_SUBMIT' then 'FINANCE'::portal_private.staff_functional_role_enum else 'OPERATIONS_DIRECTOR'::portal_private.staff_functional_role_enum end $$;

create table portal_private.portal_reverse_events(id uuid primary key default gen_random_uuid(),event_id text,idempotency_key text,actor_user_id uuid,actor_auth_user_id uuid,actor_role text,agent_person_key uuid,client_key uuid,contract_key uuid,deal_key uuid,created_at timestamptz default now(),updated_at timestamptz default now(),event_type text,authority_domain text,authority_target_type text,authority_target_id text,payload jsonb,processing_state text,acknowledgement_state text,request_id uuid,correlation_id uuid,source_version text,source_timestamp timestamptz,authority_state text,lifecycle_state text);
create table portal_private.staff_tasks(task_id text primary key,title text,description text,status text,priority text,authority_domain text,assigned_functional_role portal_private.staff_functional_role_enum,source_type text,source_object_id text,source_version text,qa_only boolean,created_by uuid,source_reverse_event_key uuid unique,client_key uuid,contract_key uuid,deal_key uuid);
create type portal_private.portal_role_enum as enum ('AGENT','CLIENT','ADMIN');
create type portal_private.ai_business_role_enum as enum ('COMMERCIAL_DIRECTOR','ASSISTANT','OPERATIONS_DIRECTOR');
alter table portal_private.portal_reverse_events alter column actor_role type portal_private.portal_role_enum using actor_role::portal_private.portal_role_enum;
create table portal_private.ai_runtime_queue(source_type text,source_id text,source_record_id uuid,target_role portal_private.ai_business_role_enum,priority text,deadline_at timestamptz,payload jsonb,qa_only boolean,unique(source_type,source_id,target_role));
create function portal_private.ai_runtime_ai_role_for_staff(p_role portal_private.staff_functional_role_enum) returns portal_private.ai_business_role_enum language sql immutable as $$ select case p_role::text when 'MARKET_ANALYST' then 'COMMERCIAL_DIRECTOR'::portal_private.ai_business_role_enum when 'COMMERCIAL_DIRECTOR' then 'COMMERCIAL_DIRECTOR'::portal_private.ai_business_role_enum when 'ASSISTANT' then 'ASSISTANT'::portal_private.ai_business_role_enum else null end $$;
create function portal_private.ai_runtime_priority(p text) returns text language sql immutable as $$select p$$;
create function portal_private.ai_runtime_deadline(p text,t timestamptz) returns timestamptz language sql immutable as $$select t+interval '15 minutes'$$;
`);const rev=file('supabase/migrations/20260923173735_admin_radio_stage2a_operational_recipient_agent_message_v1.sql');await db.exec(rev.slice(rev.indexOf('create or replace function portal_private.enqueue_reverse_event_staff_task()'),rev.indexOf('create or replace function portal_private.server_admin_submit_radio_message_v1(')));await db.exec('create trigger qa_event_task after insert on portal_private.portal_reverse_events for each row execute function portal_private.enqueue_reverse_event_staff_task()');const runtime=file('supabase/migrations/20260822203000_ai_staff_communication_runtime_v1_2.sql');await db.exec(runtime.slice(runtime.indexOf('create or replace function portal_private.enqueue_ai_runtime_staff_task()'),runtime.indexOf('create or replace function portal_private.enqueue_ai_runtime_coordination()')));await db.exec(file('supabase/migrations/20261231214800_agent_personal_commercial_proposal_v1.sql'));if(applyImp)await db.exec(file('supabase/migrations/20261231223500_agent_cp_scoped_admin_impersonation_v1.sql'));return {db,old,oldPublished};}
const claim=(db,k)=>one(db,'select portal_private.agent_cp_claim_v1($1,$2) j',[k,'QA PRIVATE WORKER']);
const authorize=(db,c,u,approval='QA SPECIFIC SIGNING APPROVAL')=>one(db,'select portal_private.agent_cp_authorize_sign_v1($1,$2,$3,true,$4) j',[c.jobKey,c.leaseToken,u,approval]);
const preparation=(db,c)=>one(db,'select portal_private.agent_cp_get_preparation_v1($1,$2) j',[c.jobKey,c.leaseToken]);
const bind=(db,c,r)=>one(db,'select portal_private.agent_cp_bind_reservation_v1($1,$2,$3) j',[c.jobKey,c.leaseToken,r]);
const cacheUnsigned=(db,e,proof=e.unsignedProof,pdf=e.unsignedPdf,hash=e.unsigned)=>one(db,'select portal_private.agent_cp_cache_unsigned_v1($1,$2,$3,$4,$5,$6::jsonb) j',[e.c.jobKey,e.c.leaseToken,e.registry,hash,pdf,JSON.stringify(proof)]);
const stageSigned=(db,e,qa=e.qa,pdf=e.pdf,hash=e.signed)=>one(db,'select portal_private.agent_cp_stage_signed_v1($1,$2,$3,$4,$5,$6::jsonb) j',[e.c.jobKey,e.c.leaseToken,e.registry,hash,pdf,JSON.stringify(qa)]);
// Only the isolated synthetic test advances the lease; no runtime bypass is
// exported and production uses clock_timestamp() with the actual 20m lease.
async function expireLease(db,k){await db.exec('alter table portal_private.agent_cp_jobs_v1 disable trigger agent_cp_job_transition_v1');await q(db,"update portal_private.agent_cp_jobs_v1 set lease_until=clock_timestamp()-interval '1 second' where job_key=$1",[k]);await db.exec('alter table portal_private.agent_cp_jobs_v1 enable trigger agent_cp_job_transition_v1');}
function evidence(c,i){const registry=rid(i+3),version=rid(i+5),number=`RONA-DOC-2030-00000${i}`,filename=`QA КП ${i}.pdf`,pdf=Buffer.from(`%PDF-1.7\nSynthetic QA ${i}\n%%EOF`),signed=sha(pdf),unsignedPdf=Buffer.from(`%PDF-1.7\nSynthetic unsigned QA ${i}\n%%EOF`),unsigned=sha(unsignedPdf),driveFile=`QA_DRIVE_FILE_${i}000`,driveRev=`QA-REV-${i}`;const qa={unsignedSha256:unsigned,signedSha256:signed,textIdentity:true,pageBoxesIdentity:true,outsideOverlayIdentity:true,alphaVerified:true,positionsVerified:true,signatureSizeMm:35,sealSizeMm:35,overlayNoReflow:true,allPagesReviewed:true,saleFieldsVerified:true,recipientVerified:true,noPrivateFields:true,barcodeVerified:true,fontLayoutVerified:true,masterLayoutVerified:true,registryNumber:number,result:'PASS'};const unsignedProof={masterId:c.masterId,sourceMasterSha256:c.policy.approvedAssets.masterSha256,unsignedSha256:unsigned,saleSha256:c.saleSha256,recipientSha256:sha(JSON.stringify({company:c.recipient.company,name:c.recipient.name,title:c.recipient.title})),registryNumber:number,pageCount:1,renderer:'NATIVE_WORD',allPagesReviewed:true,saleFieldsVerified:true,recipientVerified:true,noPrivateFields:true,barcodeVerified:true,fontLayoutVerified:true,masterLayoutVerified:true,noSignatureOrSeal:true,result:'PASS'};return {c,registry,version,number,filename,pdf,signed,unsigned,unsignedPdf,unsignedProof,driveFile,driveRev,qa};}
async function reserveRegistry(db,e){const pending='AGENT_PERSONAL_CP_PENDING:'+e.c.jobKey;await q(db,'insert into portal_private.assistant_document_register_v1 values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[e.registry,e.number,'COMMERCIAL_PROPOSAL / RONA_TRADE / AGENT','REGISTERED','application/pdf',e.filename,null,null,null,pending]);await q(db,'insert into portal_private.assistant_document_versions_v1 values(gen_random_uuid(),$1,1,$2,null,null,null,$3)',[e.registry,e.filename,pending]);}
async function registerFinal(db,e){await q(db,'insert into portal_private.assistant_document_versions_v1 values($1,$2,2,$3,$4,$5,$6,$7)',[e.version,e.registry,e.filename,e.driveFile,e.driveRev,e.signed,'AGENT_PERSONAL_CP_JOB:'+e.c.jobKey]);await q(db,'update portal_private.assistant_document_register_v1 set drive_file_id=$2,drive_revision_id=$3,sha256=$4 where id=$1',[e.registry,e.driveFile,e.driveRev,e.signed]);}
const finalize=(db,e,qa=e.qa,folder=policy.approvedDriveFolderId)=>one(db,'select portal_private.agent_cp_finalize_v1($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,true) j',[e.c.jobKey,e.c.leaseToken,e.registry,e.version,e.signed,e.pdf,folder,'QA VERIFIED RESTRICTED FOLDER AUDIT',JSON.stringify(qa)]);

test('personal request exact current sale, no gate, actor isolation, idempotency, signed registry artifact, reverification',async()=>{const {db,old,oldPublished}=await setup();try{
 const sql=(parts,...args)=>q(db,parts.reduce((s,p,i)=>s+(i?'$'+i:'')+p,''),args);
 const c={roles:['AGENT'],user:other,actorUser:other,auth:rid(2),actorAuth:rid(2),sid:rid(6),impersonation:null},foreign={...c,user:rid(9),actorUser:rid(9),auth:rid(1),actorAuth:rid(1),sid:rid(3)};
 const body={company:'QA Enterprise',title:'QA Director',name:'QA Person',requestId:rid(1),publishedAt:oldPublished.publishedAt,offer:old.items[0]};
 assert.equal((await readPersonalAgentCp(sql,c)).items.length,0);
 await assert.rejects(submitPersonalAgentCp(sql,c,body),/AGENT_CP_CANONICAL_POLICY_REQUIRED/);
 // Actual V4 general standard shape has no commercial_proposal/master_id.
 const validPolicy=(x,v=4)=>one(db,'select portal_private.agent_cp_policy_valid_v1($1::jsonb,$2) j',[JSON.stringify(x),v]);
 assert.equal(await validPolicy(policy),true);
 assert.equal(await validPolicy(policy,3),false);
 assert.equal(await validPolicy({...policy,approvedAssets:{...policy.approvedAssets,masterId:'RONA-AGENT-CP-2026-001'}}),false);
 assert.equal(await validPolicy({...policy,approvedAssets:{...policy.approvedAssets,masterId:undefined}}),false);
 assert.equal(await validPolicy({...policy,approvedAssets:{...policy.approvedAssets,signatureSha256:'0'.repeat(64)}}),false);
 await assert.rejects(one(db,'select portal_private.agent_cp_set_policy_v1(true,$1::jsonb,4,$2) j',[JSON.stringify({...policy,approvedAssets:{...policy.approvedAssets,masterId:'RONA-AGENT-CP-2026-001'}}),'QA WRONG MASTER']),/CANONICAL_POLICY_REQUIRED/);
 await one(db,'select portal_private.agent_cp_set_policy_v1(true,$1::jsonb,4,$2) j',[JSON.stringify(policy),'QA PRIVATE CONFIG']);
 assert.equal(await submitPersonalAgentCp(sql,{...c,impersonation:{subjectMode:'PORTAL_USER'}},body),null);
 assert.equal(await submitPersonalAgentCp(sql,{...c,roles:['CLIENT']},body),null);
 assert.equal(await submitPersonalAgentCp(sql,c,{...body,company:'<script>bad</script>'}),null);
 await assert.rejects(submitPersonalAgentCp(sql,c,{...body,offer:{...body.offer,formula:{...body.offer.formula,salePremium:'0'}}}),/OFFER_UNAVAILABLE/);
 assert.deepEqual((await q(db,"select portal_private.staff_role_for_reverse_event(t)::text role from unnest(array['CLIENT_CLAIM_SUBMIT','CLIENT_PAYMENT_PROOF_SUBMIT','UNKNOWN_EVENT','AGENT_PERSONAL_CP_REQUEST']) t")).map(x=>x.role),['LEGAL','FINANCE','OPERATIONS_DIRECTOR','COMMERCIAL_DIRECTOR']);
 const first=await submitPersonalAgentCp(sql,c,body);
 assert.equal(first.state,'ACCEPTED');assert.equal((await submitPersonalAgentCp(sql,c,{...body,requestId:rid(2)})).key,first.key);
 await assert.rejects(submitPersonalAgentCp(sql,c,{...body,company:'QA Different'}),/IDEMPOTENCY_CONFLICT/);
 assert.equal((await q(db,'select * from portal_private.portal_reverse_events')).length,1);
 assert.deepEqual((await q(db,'select assigned_functional_role::text role from portal_private.staff_tasks order by role')).map(x=>x.role),['ASSISTANT','COMMERCIAL_DIRECTOR']);
 assert.deepEqual((await q(db,'select target_role::text role,source_type from portal_private.ai_runtime_queue order by role')).map(x=>[x.role,x.source_type]),[['ASSISTANT','STAFF_TASK'],['COMMERCIAL_DIRECTOR','PORTAL_REVERSE_EVENT']]);assert.equal((await q(db,'select processing_state from portal_private.portal_reverse_events'))[0].processing_state,'QUEUED');
 const marker=()=>one(db,"select version::int j from public.rona_admin_operations_invalidation_v1 where domain='AGENT_CP'");assert.equal(await marker(),1);

 const second=await submitPersonalAgentCp(sql,foreign,body);assert.notEqual(first.key,second.key);
 assert.equal((await readPersonalAgentCp(sql,c)).items.length,0);
 const job=await claim(db,first.key);assert.equal(job.masterId,'RONA-DOC-2026-000081');assert.equal(job.policy.approvedAssets.masterId,job.masterId);assert.deepEqual(job.recipient,{company:'QA Enterprise',title:'QA Director',name:'QA Person'});assert.equal(job.offers.length,1);assert.doesNotMatch(JSON.stringify(job.offers),/INTERNAL|purchasePremium/);
 let e=evidence(job,1);
 const otherJob=await claim(db,second.key);
 await assert.rejects(preparation(db,{...job,leaseToken:otherJob.leaseToken}),/STALE_PREPARATION/);
 assert.equal((await preparation(db,job)).reservation,null);
 await assert.rejects(authorize(db,job,e.unsigned),/CACHED_UNSIGNED_REQUIRED/);
 await assert.rejects(finalize(db,e),/SIGNING_OR_QA_REQUIRED/);
 await reserveRegistry(db,e);
 assert.equal((await preparation(db,job)).reservation.state,'UNBOUND_PENDING');
 // Duplicate pending lineage is never silently selected. Cleanup only QA rows.
 const duplicate={...e,registry:rid(8),number:'RONA-DOC-2030-000099'};
 await reserveRegistry(db,duplicate);await assert.rejects(preparation(db,job),/DUPLICATE_REGISTRY_LINEAGE/);await assert.rejects(bind(db,job,e.registry),/PENDING_REGISTRY_REQUIRED/);
 await q(db,'delete from portal_private.assistant_document_versions_v1 where document_registry_id=$1',[duplicate.registry]);await q(db,'delete from portal_private.assistant_document_register_v1 where id=$1',[duplicate.registry]);
 await assert.rejects(bind(db,job,rid(9)),/PENDING_REGISTRY_REQUIRED/);
 await q(db,'update portal_private.assistant_document_register_v1 set sha256=$2 where id=$1',[e.registry,e.unsigned]);await assert.rejects(bind(db,job,e.registry),/PENDING_REGISTRY_REQUIRED/);await q(db,'update portal_private.assistant_document_register_v1 set sha256=null where id=$1',[e.registry]);
 const reservation=await bind(db,job,e.registry);assert.equal(reservation.registryNumber,e.number);assert.deepEqual(await bind(db,job,e.registry),reservation);
 await assert.rejects(bind(db,job,rid(9)),/IMMUTABLE_RESERVATION_CONFLICT/);
 assert.equal((await preparation(db,job)).reservation.state,'BOUND');
 await assert.rejects(cacheUnsigned(db,e,{...e.unsignedProof,sourceMasterSha256:'0'.repeat(64)}),/UNSIGNED_QA_REQUIRED/);
 await assert.rejects(cacheUnsigned(db,e,e.unsignedProof,e.pdf),/UNSIGNED_BYTES_INVALID/);
 assert.equal(await cacheUnsigned(db,e),true);assert.equal(await cacheUnsigned(db,e),true);
 const altered=Buffer.from('%PDF-1.7\nQA alternate unsigned\n%%EOF'),alteredSha=sha(altered);
 await assert.rejects(cacheUnsigned(db,e,{...e.unsignedProof,unsignedSha256:alteredSha},altered,alteredSha),/IMMUTABLE_UNSIGNED_CONFLICT/);
 await assert.rejects(stageSigned(db,e),/SIGNING_OR_QA_REQUIRED/);
 // Crash after render and before owner authorization.
 await expireLease(db,job.jobKey);const resumed=await claim(db,job.jobKey);
 await assert.rejects(preparation(db,job),/STALE_PREPARATION/);e={...e,c:resumed};
 const recovered=await preparation(db,resumed);assert.equal(recovered.reservation.registryId,e.registry);assert.equal(recovered.unsigned.sha256,e.unsigned);assert.ok(Buffer.from(recovered.unsigned.bytes64,'base64').equals(e.unsignedPdf));assert.equal(recovered.authorization,null);
 await assert.rejects(authorize(db,resumed,alteredSha),/CACHED_UNSIGNED_REQUIRED/);assert.equal(await authorize(db,resumed,e.unsigned),true);assert.equal(await authorize(db,resumed,e.unsigned),true);await assert.rejects(authorize(db,resumed,e.unsigned,'QA DIFFERENT APPROVAL'),/SIGN_AUTHORITY_CONFLICT/);
 await assert.rejects(finalize(db,e),/STAGED_SIGNED_REQUIRED/);
 assert.equal(await stageSigned(db,e),true);assert.equal(await stageSigned(db,e),true);
 const alteredSigned=Buffer.from('%PDF-1.7\nQA alternate signed\n%%EOF'),alteredSignedSha=sha(alteredSigned);await assert.rejects(stageSigned(db,e,{...e.qa,signedSha256:alteredSignedSha},alteredSigned,alteredSignedSha),/IMMUTABLE_SIGNED_CONFLICT/);
 // Crash after signing but before Drive upload: exact signed stage survives,
 // no new authorization, no rerender, no duplicate registration.
 await expireLease(db,resumed.jobKey);const resumedSigned=await claim(db,resumed.jobKey);e={...e,c:resumedSigned};const recoveredSigned=await preparation(db,resumedSigned);
 assert.equal(recoveredSigned.authorization.unsignedSha256,e.unsigned);assert.equal(recoveredSigned.signedStage.sha256,e.signed);assert.ok(Buffer.from(recoveredSigned.signedStage.bytes64,'base64').equals(e.pdf));assert.equal(recoveredSigned.registryFinal,null);
 await q(db,"update portal_private.qa_agent set suspended=true where user_id=$1",[other]);await assert.rejects(preparation(db,resumedSigned),/SCOPE_DENIED/);await q(db,"update portal_private.qa_agent set suspended=false where user_id=$1",[other]);
 await registerFinal(db,e);assert.equal(await marker(),1);const afterRegistry=await preparation(db,resumedSigned);assert.equal(afterRegistry.registryFinal.registryVersionId,e.version);assert.equal(afterRegistry.registryFinal.driveRevisionId,e.driveRev);
 // Crash after final registration: recover exact final version and signed bytes.
 await expireLease(db,resumedSigned.jobKey);const finalLease=await claim(db,resumedSigned.jobKey);e={...e,c:finalLease};const finalReady=await preparation(db,finalLease);assert.equal(finalReady.registryFinal.registryVersionId,e.version);assert.ok(Buffer.from(finalReady.signedStage.bytes64,'base64').equals(e.pdf));
 assert.equal((await q(db,'select * from portal_private.assistant_document_versions_v1 where document_registry_id=$1',[e.registry])).length,2);
 assert.equal(await authorize(db,finalLease,e.unsigned),true);assert.equal(await cacheUnsigned(db,e),true);assert.equal(await stageSigned(db,e),true);
 assert.equal((await readPersonalAgentCp(sql,c)).items.length,0);

 await assert.rejects(finalize(db,e,e.qa,'QA_WRONG_FOLDER'),/CANONICAL_POLICY_REQUIRED/);
 await finalize(db,e);assert.equal(await marker(),2);const ready=await readPersonalAgentCp(sql,c);assert.equal(ready.items.length,1);assert.equal(ready.items[0].key,first.key);assert.equal(ready.items[0].filename,e.filename);
 assert.equal(await readPersonalAgentCp(sql,foreign,first.key),null);assert.equal((await readPersonalAgentCp(sql,foreign)).items.length,0);
 const pdf=await personalAgentCpPdf(await readPersonalAgentCp(sql,c,first.key));assert.equal(pdf.headers.get('cache-control'),'private,no-store');assert.equal(pdf.headers.get('x-rona-pdf-sha256'),e.signed);
 await q(db,"update portal_private.qa_agent set suspended=true where user_id=$1",[other]);assert.equal(await readPersonalAgentCp(sql,c,first.key),null);await assert.rejects(submitPersonalAgentCp(sql,c,body),/SCOPE_DENIED/);await q(db,"update portal_private.qa_agent set suspended=false where user_id=$1",[other]);
 await q(db,"update portal_private.assistant_document_register_v1 set status='REVOKED' where id=$1",[e.registry]);assert.equal(await marker(),3);assert.equal(await readPersonalAgentCp(sql,c,first.key),null);
 await create(db,{...row,product:'QA PRODUCT TWO'},2);const next=await preview(db);assert.equal((await publish(db,next.fingerprint)).itemCount,2);assert.equal((await readPersonalAgentCp(sql,c)).items.length,0);await assert.rejects(submitPersonalAgentCp(sql,c,body),/STALE_PUBLICATION/);
 assert.equal((await publish(db,next.fingerprint)).alreadyPublished,true);await assert.rejects(preparation(db,otherJob),/STALE_PREPARATION/);
 for(const role of ['anon','authenticated','service_role']){await db.exec('set role '+role);for(const t of ['jobs','reservations','unsigned_artifacts','signed_stages'])await assert.rejects(db.exec('select * from portal_private.agent_cp_'+t+'_v1'),/permission denied/);await assert.rejects(preparation(db,finalLease),/permission denied/);await db.exec('reset role');}
 await assert.rejects(db.exec('update portal_private.agent_cp_unsigned_artifacts_v1 set expected_bytes=expected_bytes'),/IMMUTABLE_RECORD/);await assert.rejects(db.exec('delete from portal_private.agent_cp_reservations_v1'),/IMMUTABLE_RECORD/);await assert.rejects(db.exec('delete from portal_private.agent_cp_signed_stages_v1'),/IMMUTABLE_RECORD/);
 }finally{await db.close();}});

test('target-bound admin CP only: exact preview scope, real actor audit, direct Agent sees ready, expiry and suspension deny',async()=>{const {db,old,oldPublished}=await setup();try{
 const sql=(parts,...args)=>q(db,parts.reduce((s,p,i)=>s+(i?'$'+i:'')+p,''),args);
 const c={roles:['AGENT'],user:other,actorUser:other,auth:rid(2),actorAuth:rid(2),sid:rid(6),impersonation:null},foreign={...c,user:rid(9),actorUser:rid(9),auth:rid(1),actorAuth:rid(1),sid:rid(3)};
 const impId='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',imp2Id='ffffffff-ffff-4fff-8fff-ffffffffffff',corr='aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa';
 const admin={roles:['AGENT'],user:owner,actorUser:owner,actorRoles:['ADMIN'],auth,actorAuth:auth,sid,impersonation:{id:impId,effectiveRole:'AGENT',targetAgentPersonKey:rid(7),targetClientKey:null,effectiveUserId:owner,subjectMode:'ADMIN_ENTITY',readOnly:true}};
 const admin2={...admin,user:rid(9),impersonation:{...admin.impersonation,id:imp2Id,targetAgentPersonKey:rid(8),effectiveUserId:rid(9),subjectMode:'PORTAL_USER',readOnly:false}};
 await q(db,"insert into portal_private.admin_impersonation_sessions values($1,$2,$3,$4,$2,'AGENT',null,$5,$6,'ACTIVE',now()-interval '1 minute',now()+interval '10 minutes',null,'{\"subjectMode\":\"ADMIN_ENTITY\"}')",[impId,owner,auth,sid,rid(7),corr]);
 await q(db,"insert into portal_private.admin_impersonation_sessions values($1,$2,$3,$4,$5,'AGENT',null,$6,$7,'ENDED',now()-interval '1 minute',now()+interval '10 minutes',now(),'{\"subjectMode\":\"PORTAL_USER\"}')",[imp2Id,owner,auth,sid,rid(9),rid(8),corr]);
 await one(db,'select portal_private.agent_cp_set_policy_v1(true,$1::jsonb,4,$2) j',[JSON.stringify(policy),'QA PRIVATE CONFIG']);
 const body={company:'QA Admin Requested Company',title:'QA Director',name:'QA Person',requestId:rid(1),publishedAt:oldPublished.publishedAt,offer:old.items[0]};
 assert.equal(await submitPersonalAgentCp(sql,{...admin,actorRoles:['AGENT']},body),null);
 assert.equal(await submitPersonalAgentCp(sql,{...admin,impersonation:{...admin.impersonation,effectiveRole:'CLIENT'}},body),null);
 const wrongTarget={...admin,impersonation:{...admin.impersonation,targetAgentPersonKey:rid(8)}};
 assert.equal(await readPersonalAgentCp(sql,wrongTarget),null);await assert.rejects(submitPersonalAgentCp(sql,wrongTarget,body),/SCOPE_DENIED/);
 const wrongActor={...admin,user:rid(9),actorUser:rid(9),impersonation:{...admin.impersonation,effectiveUserId:rid(9)}};
 assert.equal(await readPersonalAgentCp(sql,wrongActor),null);await assert.rejects(submitPersonalAgentCp(sql,wrongActor,body),/SCOPE_DENIED/);
 assert.equal(await readPersonalAgentCp(sql,admin2),null);await assert.rejects(submitPersonalAgentCp(sql,admin2,body),/SCOPE_DENIED/);
 await q(db,"update portal_private.qa_agent set suspended=true where id=$1",[rid(4)]);assert.equal(await readPersonalAgentCp(sql,admin),null);await assert.rejects(submitPersonalAgentCp(sql,admin,body),/SCOPE_DENIED/);await q(db,"update portal_private.qa_agent set suspended=false where id=$1",[rid(4)]);
 assert.equal((await readPersonalAgentCp(sql,admin)).items.length,0);
 await assert.rejects(submitPersonalAgentCp(sql,admin,{...body,offer:{...body.offer,formula:{...body.offer.formula,salePremium:'0'}}}),/OFFER_UNAVAILABLE/);
 const created=await submitPersonalAgentCp(sql,admin,body);assert.equal(created.state,'ACCEPTED');assert.equal((await submitPersonalAgentCp(sql,admin,{...body,requestId:rid(2)})).key,created.key);
 const [job]=await q(db,'select actor_user_key,agent_person_key,request_impersonation_id,request_subject_mode,request_effective_user_key from portal_private.agent_cp_jobs_v1 where job_key=$1',[created.key]);
 assert.deepEqual(job,{actor_user_key:owner,agent_person_key:rid(7),request_impersonation_id:impId,request_subject_mode:'ADMIN_ENTITY',request_effective_user_key:owner});
 const [event]=await q(db,'select actor_role::text,actor_user_id,actor_auth_user_id,agent_person_key from portal_private.portal_reverse_events');assert.deepEqual(event,{actor_role:'ADMIN',actor_user_id:owner,actor_auth_user_id:auth,agent_person_key:rid(7)});
 assert.deepEqual((await q(db,'select result from portal_private.admin_impersonation_events order by result')).map(x=>x.result),['COMMITTED','IDEMPOTENT_REPLAY']);
 assert.equal((await q(db,'select * from portal_private.staff_tasks')).length,2);
 // Admin exits before worker processing. The durable authorized request stays
 // with its target; later expired preview has no read or write authority.
 await q(db,"update portal_private.admin_impersonation_sessions set expires_at=now()-interval '1 second' where id=$1",[impId]);assert.equal(await readPersonalAgentCp(sql,admin),null);await assert.rejects(submitPersonalAgentCp(sql,admin,body),/SCOPE_DENIED/);
 const leased=await claim(db,created.key),e=evidence(leased,1);await reserveRegistry(db,e);await bind(db,leased,e.registry);await cacheUnsigned(db,e);await authorize(db,leased,e.unsigned);await stageSigned(db,e);await registerFinal(db,e);await finalize(db,e);
 assert.equal((await readPersonalAgentCp(sql,c)).items[0].key,created.key);assert.equal(await readPersonalAgentCp(sql,foreign,created.key),null);assert.equal(await readPersonalAgentCp(sql,admin,created.key),null);
 // A fresh valid same-target preview receives only the same registered PDF.
 await q(db,"update portal_private.admin_impersonation_sessions set expires_at=now()+interval '10 minutes' where id=$1",[impId]);
 assert.equal((await readPersonalAgentCp(sql,admin)).items[0].key,created.key);const pdf=await personalAgentCpPdf(await readPersonalAgentCp(sql,admin,created.key));assert.equal(pdf.headers.get('x-rona-pdf-sha256'),e.signed);
 await q(db,"update portal_private.admin_impersonation_sessions set status='ENDED',ended_at=now() where id=$1",[impId]);await q(db,"update portal_private.admin_impersonation_sessions set status='ACTIVE',ended_at=null where id=$1",[imp2Id]);
 assert.equal((await readPersonalAgentCp(sql,admin2)).items.length,0);assert.equal(await readPersonalAgentCp(sql,admin2,created.key),null);
 const second=await submitPersonalAgentCp(sql,admin2,{...body,company:'QA Other Agent Company',requestId:rid(3)});assert.notEqual(second.key,created.key);
 const [secondJob]=await q(db,'select actor_user_key,agent_person_key,request_subject_mode,request_effective_user_key from portal_private.agent_cp_jobs_v1 where job_key=$1',[second.key]);assert.deepEqual(secondJob,{actor_user_key:owner,agent_person_key:rid(8),request_subject_mode:'PORTAL_USER',request_effective_user_key:rid(9)});
 await q(db,"update portal_private.portal_user_roles set revoked_at=now() where user_id=$1",[rid(9)]);assert.equal(await readPersonalAgentCp(sql,admin2),null);await assert.rejects(submitPersonalAgentCp(sql,admin2,body),/SCOPE_DENIED/);
 await create(db,{...row,product:'QA NEW PRICE'},2);const next=await preview(db);assert.equal((await publish(db,next.fingerprint)).itemCount,2);assert.equal((await readPersonalAgentCp(sql,c)).items.length,0);
 for(const role of ['anon','authenticated','service_role']){await db.exec('set role '+role);await assert.rejects(readPersonalAgentCp(sql,admin2),/permission denied/);await db.exec('reset role');}
 }finally{await db.close();}});

test('additive admin CP migration preserves already pending direct job, lease, cached PDF and active policy',async()=>{const {db,old,oldPublished}=await setup(false);try{
 const sql=(parts,...args)=>q(db,parts.reduce((s,p,i)=>s+(i?'$'+i:'')+p,''),args),c={roles:['AGENT'],user:other,actorUser:other,auth:rid(2),actorAuth:rid(2),sid:rid(6),impersonation:null};
 await one(db,'select portal_private.agent_cp_set_policy_v1(true,$1::jsonb,4,$2) j',[JSON.stringify(policy),'QA EXISTING ACTIVE POLICY']);
 const body={company:'QA Pending Existing Company',title:'QA Director',name:'QA Person',requestId:rid(1),publishedAt:oldPublished.publishedAt,offer:old.items[0]};
 const requested=await submitPersonalAgentCp(sql,c,body),leased=await claim(db,requested.key),e=evidence(leased,1);await reserveRegistry(db,e);await bind(db,leased,e.registry);await cacheUnsigned(db,e);
 const before=await one(db,'select to_jsonb(j) j from portal_private.agent_cp_jobs_v1 j where job_key=$1',[requested.key]),priorPolicy=await one(db,'select to_jsonb(p) j from portal_private.agent_cp_policy_v1 p where active'),prior=await preparation(db,leased);
 await db.exec(file('supabase/migrations/20261231223500_agent_cp_scoped_admin_impersonation_v1.sql'));
 const after=await one(db,'select to_jsonb(j) j from portal_private.agent_cp_jobs_v1 j where job_key=$1',[requested.key]);assert.deepEqual(after,{...before,request_impersonation_id:null,request_subject_mode:null,request_effective_user_key:null});
 assert.deepEqual(await one(db,'select to_jsonb(p) j from portal_private.agent_cp_policy_v1 p where active'),priorPolicy);assert.deepEqual(await preparation(db,leased),prior);
 await authorize(db,leased,e.unsigned);await stageSigned(db,e);await registerFinal(db,e);await finalize(db,e);assert.equal((await readPersonalAgentCp(sql,c)).items[0].key,requested.key);assert.equal((await publish(db,old.fingerprint)).alreadyPublished,true);
 }finally{await db.close();}});

// A real postgres.js client using the same prepare:false extended protocol as
// Edge, against an isolated in-memory Postgres. The earlier helper bypasses
// ParameterDescription/Bind serialization, so it cannot detect OID 1184 loss.
test('Edge wire preserves all publication microseconds in direct and scoped admin requests; stale within the same ms is denied',async()=>{
 const [{default:postgres},{PGLiteSocketServer}]=await Promise.all([import('postgres'),import('@electric-sql/pglite-socket')]);
 const {db}=await setup();let server,sql;
 try{
  const exact='2026-12-15T12:31:47.066478+00:00',stale='2026-12-15T12:31:47.066477+00:00',future='2026-12-15T12:31:47.066479+00:00',rounded='2026-12-15T12:31:47.066000+00:00';
  // Deterministic microsecond timestamp only in this synthetic fixture.
  await q(db,'update portal_private.formula_price_publications_v1 set published_at=$1::timestamptz',[exact]);
  await one(db,'select portal_private.agent_cp_set_policy_v1(true,$1::jsonb,4,$2) j',[JSON.stringify(policy),'QA PRIVATE CONFIG']);
  const impId='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',corr='aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa';
  await q(db,"insert into portal_private.admin_impersonation_sessions values($1,$2,$3,$4,$2,'AGENT',null,$5,$6,'ACTIVE',now()-interval '1 minute',now()+interval '10 minutes',null,'{\"subjectMode\":\"ADMIN_ENTITY\"}')",[impId,owner,auth,sid,rid(8),corr]);
  const direct={roles:['AGENT'],user:other,actorUser:other,auth:rid(2),actorAuth:rid(2),sid:rid(6),impersonation:null};
  const admin={roles:['AGENT'],user:owner,actorUser:owner,actorRoles:['ADMIN'],auth,actorAuth:auth,sid,impersonation:{id:impId,effectiveRole:'AGENT',targetAgentPersonKey:rid(8),targetClientKey:null,effectiveUserId:owner,subjectMode:'ADMIN_ENTITY',readOnly:true}};
  server=new PGLiteSocketServer({db,host:'127.0.0.1',port:0});await server.start();
  sql=postgres({host:'127.0.0.1',port:server.port,user:'postgres',database:'postgres',ssl:false,prepare:false,max:1,connect_timeout:3});
  const [probe]=await sql`select ${exact}::timestamptz=${exact}::text::timestamptz as old_matches, ${exact}::text::timestamptz=${stale}::text::timestamptz as stale_matches`;
  assert.deepEqual(probe,{old_matches:false,stale_matches:false});
  const selector='{"product":"QA"}';const [jsonProbe]=await sql`select jsonb_typeof(${selector}::jsonb) as old_type,jsonb_typeof(${selector}::text::jsonb) as fixed_type`;assert.deepEqual(jsonProbe,{old_type:'string',fixed_type:'object'});
  const [{data:sale}]=await sql`select portal_private.formula_price_published_sales_v1('AGENT') data`;
  assert.equal(sale.publishedAt,exact);
  const {availability,...offer}=sale.items[0];assert.equal(availability,'CURRENT');
  for(const [i,c] of [direct,admin].entries()){
   assert.equal((await readPersonalAgentCp(sql,c)).publishedAt,sale.publishedAt);
   const body={company:'ООО «Синтетический тест»',title:'Генеральный директор',name:'Тестов Тест Тестович',requestId:rid(i+1),publishedAt:sale.publishedAt,offer};
   for(const changed of [stale,future,rounded])await assert.rejects(submitPersonalAgentCp(sql,c,{...body,publishedAt:changed}),/AGENT_CP_STALE_PUBLICATION/);
   await assert.rejects(submitPersonalAgentCp(sql,c,{...body,offer:{...offer,formula:{...offer.formula,salePremium:'0'}}}),/AGENT_CP_OFFER_UNAVAILABLE/);
   assert.equal((await sql`select count(*)::int as n from portal_private.agent_cp_jobs_v1`)[0].n,i);
   const accepted=await submitPersonalAgentCp(sql,c,body);assert.equal(accepted.state,'ACCEPTED');
   assert.equal((await submitPersonalAgentCp(sql,c,body)).key,accepted.key);
   const [job]=await sql`select company,recipient_title,recipient_name from portal_private.agent_cp_jobs_v1 where job_key=${accepted.key}`;assert.deepEqual(job,{company:body.company,recipient_title:body.title,recipient_name:body.name});
  }
  assert.equal((await sql`select count(*)::int as n from portal_private.agent_cp_jobs_v1`)[0].n,2);
  assert.equal((await sql`select count(*)::int as n from portal_private.portal_reverse_events`)[0].n,2);
  assert.equal((await sql`select count(*)::int as n from portal_private.agent_cp_jobs_v1 where request_impersonation_id=${impId}::uuid`)[0].n,1);
 }finally{if(sql)await sql.end();if(server)await server.stop();await db.close();}
});

test('supervised same-registry CP correction: immutable v2 evidence, atomic v3, one signal, strict actor scope',async()=>{const {db,old,oldPublished}=await setup();try{
 await db.exec("alter table portal_private.assistant_document_register_v1 add column drive_url text, add column updated_at timestamptz default now();alter table portal_private.assistant_document_versions_v1 add column drive_url text;");
 await db.exec(file('supabase/migrations/20261230223000_admin_formula_price_passport_v1.sql'));
 const roleSource=file('supabase/migrations/20261230231500_published_price_role_assets_v1.sql');
 await db.exec(roleSource.slice(roleSource.indexOf('create table portal_private.formula_price_passport_role_review_v1'),roleSource.indexOf('create function portal_private.formula_price_role_passport_key_v1')));
 await db.exec(file('supabase/migrations/20270101020000_agent_cp_corrective_revision_v1.sql'));
 await db.exec(file('supabase/migrations/20270101020500_agent_cp_notice_revision_v1.sql'));
 const passportRegistry=rid(1),passportVersion=rid(2),passportBytes=Buffer.from('%PDF-1.7\nSynthetic quality passport\n%%EOF'),passportSha=sha(passportBytes),passportDrive='QA_PASSPORT_DRIVE_1',passportRevision='QA_PASSPORT_REVISION_1';
 await q(db,'insert into portal_private.assistant_document_register_v1(id,registry_number,document_type,status,mime_type,authoritative_filename,drive_file_id,drive_revision_id,sha256,source_ref) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[passportRegistry,'RONA-DOC-2030-000099','QUALITY_PASSPORT / RONA_TRADE','REGISTERED','application/pdf','QA passport.pdf',passportDrive,passportRevision,passportSha,'RONA PASSPORT ORIGINAL']);
 await q(db,'insert into portal_private.assistant_document_versions_v1(id,document_registry_id,version_number,authoritative_filename,drive_file_id,drive_revision_id,sha256,source_ref) values($1,$2,1,$3,$4,$5,$6,$7)',[passportVersion,passportRegistry,'QA passport.pdf',passportDrive,passportRevision,passportSha,'RONA PASSPORT ORIGINAL']);
 const draft=(await q(db,'select draft_id,revision,portal_private.formula_price_passport_identity_v1(draft_id,revision,payload) identity from portal_private.formula_price_drafts_v1'))[0];
 await q(db,'insert into portal_private.formula_price_passport_v1(draft_id,draft_revision,draft_identity_hash,registry_id,registry_version_id,source_drive_file_id,source_drive_revision_id,sha256,expected_bytes,pdf,ready,approval_reference,verified_at) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,true,$11,now())',[draft.draft_id,draft.revision,draft.identity,passportRegistry,passportVersion,passportDrive,passportRevision,passportSha,passportBytes.length,passportBytes,'QA PASSPORT APPROVAL']);
 await one(db,'select portal_private.formula_price_passport_role_approve_v1($1,$2,$3,$4,true) j',[draft.draft_id,passportVersion,passportSha,'QA OWNER PASSPORT APPROVAL']);
 const sql=(parts,...args)=>q(db,parts.reduce((s,p,i)=>s+(i?'$'+i:'')+p,''),args);
 const c={roles:['AGENT'],user:other,actorUser:other,auth:rid(2),actorAuth:rid(2),sid:rid(6),impersonation:null},foreign={...c,user:rid(9),actorUser:rid(9),auth:rid(1),actorAuth:rid(1),sid:rid(3)};
 const impId='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',corr='aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa';
 const admin={roles:['AGENT'],user:owner,actorUser:owner,actorRoles:['ADMIN'],auth,actorAuth:auth,sid,impersonation:{id:impId,effectiveRole:'AGENT',targetAgentPersonKey:rid(7),targetClientKey:null,effectiveUserId:owner,subjectMode:'ADMIN_ENTITY',readOnly:true}};
 await q(db,"insert into portal_private.admin_impersonation_sessions values($1,$2,$3,$4,$2,'AGENT',null,$5,$6,'ACTIVE',now()-interval '1 minute',now()+interval '10 minutes',null,'{\"subjectMode\":\"ADMIN_ENTITY\"}')",[impId,owner,auth,sid,rid(7),corr]);
 await one(db,'select portal_private.agent_cp_set_policy_v1(true,$1::jsonb,4,$2) j',[JSON.stringify(policy),'QA PRIVATE CONFIG']);
 const body={company:'QA Enterprise',title:'QA Director',name:'QA Person',requestId:rid(1),publishedAt:oldPublished.publishedAt,offer:old.items[0]};
 const created=await submitPersonalAgentCp(sql,admin,body),leased=await claim(db,created.key),e=evidence(leased,1);
 await reserveRegistry(db,e);await bind(db,leased,e.registry);await cacheUnsigned(db,e);await authorize(db,leased,e.unsigned);await stageSigned(db,e);
 // Original v2 registration and original finalize can complete in one transaction
 // before deferred correction guard evaluates the now-present original artifact.
 await db.exec('begin');await registerFinal(db,e);await finalize(db,e);await db.exec('commit');
 const marker=()=>one(db,"select version::int j from public.rona_admin_operations_invalidation_v1 where domain='AGENT_CP'");const before=await marker();
 const origJob=await q(db,'select to_jsonb(j) j from portal_private.agent_cp_jobs_v1 j where job_key=$1',[created.key]);
 const origArtifact=await q(db,'select to_jsonb(a) j from portal_private.agent_cp_artifacts_v1 a where job_key=$1',[created.key]);
 const origVersions=await q(db,'select to_jsonb(v) j from portal_private.assistant_document_versions_v1 v where document_registry_id=$1 order by version_number',[e.registry]);
 assert.equal((await readPersonalAgentCp(sql,c,created.key)).sha256,e.signed);
 const originalList=await readPersonalAgentCp(sql,c);assert.equal(originalList.items.length,1);assert.equal(originalList.items[0].noticeRevision,'original');assert.deepEqual((await readPersonalAgentCp(sql,admin)).items,originalList.items);assert.equal((await readPersonalAgentCp(sql,foreign)).items.length,0);
 const cpUnsigned=Buffer.from('%PDF-1.7\nSynthetic corrected unsigned\n%%EOF'),cpSigned=Buffer.from('%PDF-1.7\nSynthetic corrected signed\n%%EOF'),us=sha(cpUnsigned),ss=sha(cpSigned);
 const unsignedProof={...e.unsignedProof,unsignedSha256:us},qa={...e.qa,unsignedSha256:us,signedSha256:ss};
 const terms={quality:'QA verified quality passport',documents:'QA documents',shipment:'QA shipment date',priceIncludes:'QA price included'};
 const sourceProof={registryNumber:e.number,saleSha256:leased.saleSha256,recipientSha256:unsignedProof.recipientSha256,unsignedSha256:us,signedSha256:ss,nativeProofSha256:sha('QA proof'),mandatoryTermsSha256:sha(JSON.stringify(Object.fromEntries(Object.entries(terms).sort(([a],[b])=>a.localeCompare(b))))),terms,qualityPassportSha256:passportSha,qualityPassportRegistryVersionId:passportVersion,qualityPassportRegistryId:passportRegistry,mandatoryTermsVerified:true,barcodeUpperSpaceVerified:true,optionalContactSuppressed:true};
 const unsignedArgs=[created.key,e.registry,e.version,e.signed,us,cpUnsigned,JSON.stringify(unsignedProof),ss,JSON.stringify(sourceProof),'QA OWNER CORRECTION APPROVAL '+ss,'QA NATIVE SOURCE REVIEW '+ss,true];
 const signedArgs=[created.key,us,ss,cpSigned,JSON.stringify(qa),true];
 const args=[created.key,e.registry,e.version,e.signed,ss,policy.approvedDriveFolderId,'QA_NEW_FILE_00001','QA_NEW_REVISION','QA DRIVE RESTRICTED AUDIT',true];
 const run=(a=args)=>one(db,'select portal_private.agent_cp_correct_registered_v1($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) j',a);
 const stageU=(a=unsignedArgs)=>one(db,'select portal_private.agent_cp_stage_correction_unsigned_v1($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9::jsonb,$10,$11,$12) j',a);
 const stageS=(a=signedArgs)=>one(db,'select portal_private.agent_cp_stage_correction_signed_v1($1,$2,$3,$4,$5::jsonb,$6) j',a);
 const change=(a,i,v)=>a.map((x,k)=>k===i?v:x);const bad=(i,v)=>change(args,i,v);
 await assert.rejects(run(),/STAGES_REQUIRED/);await assert.rejects(stageS(),/UNSIGNED_REQUIRED/);
 await assert.rejects(stageU(change(unsignedArgs,11,false)),/INVALID_AGENT_CP_CORRECTION/);
 await assert.rejects(stageU(change(unsignedArgs,3,'0'.repeat(64))),/PRIOR_MISMATCH/);
 await assert.rejects(stageU(change(unsignedArgs,6,JSON.stringify({...unsignedProof,saleFieldsVerified:false}))),/QA_REQUIRED/);
 for(const proof of [{...sourceProof,barcodeUpperSpaceVerified:false},{...sourceProof,mandatoryTermsVerified:false},{...sourceProof,mandatoryTermsSha256:'0'.repeat(64)},{...sourceProof,terms:{...terms,quality:'—'}},{...sourceProof,qualityPassportRegistryVersionId:rid(9)},{...sourceProof,qualityPassportRegistryId:rid(9)},{...sourceProof,qualityPassportSha256:'0'.repeat(64)},{...sourceProof,signedSha256:'0'.repeat(64)},{...sourceProof,privateCost:'QA'}])await assert.rejects(stageU(change(unsignedArgs,8,JSON.stringify(proof))),/SOURCE_REQUIRED/);
 await q(db,"update portal_private.qa_agent set suspended=true where id=$1",[rid(4)]);await assert.rejects(stageU(),/SCOPE_REQUIRED/);await q(db,"update portal_private.qa_agent set suspended=false where id=$1",[rid(4)]);
 assert.equal(await stageU(),true);assert.equal(await stageU(),true);await assert.rejects(stageU(change(unsignedArgs,9,'QA OTHER APPROVAL')),/STAGE_CONFLICT/);
 await assert.rejects(run(),/STAGES_REQUIRED/);
 await assert.rejects(stageS(change(signedArgs,4,JSON.stringify({...qa,registryNumber:'RONA-DOC-2030-000099'}))),/QA_REQUIRED/);await assert.rejects(stageS(change(signedArgs,3,e.pdf)),/INVALID_AGENT_CP_CORRECTION/);
 assert.equal(await stageS(),true);assert.equal(await stageS(),true);await assert.rejects(stageS(change(signedArgs,4,JSON.stringify({...qa,sealSizeMm:36}))),/QA_REQUIRED/);
 await assert.rejects(run(bad(9,false)),/INVALID_AGENT_CP_CORRECTION/);await assert.rejects(run(bad(3,'0'.repeat(64))),/STAGES_REQUIRED/);
 await assert.rejects(run(bad(5,'QA_WRONG_FOLDER')),/SCOPE_REQUIRED/);await assert.rejects(run(bad(6,e.driveFile)),/SCOPE_REQUIRED/);
 await q(db,"update portal_private.qa_agent set suspended=true where id=$1",[rid(4)]);await assert.rejects(run(),/SCOPE_REQUIRED/);await q(db,"update portal_private.qa_agent set suspended=false where id=$1",[rid(4)]);
 await q(db,'update portal_private.assistant_document_register_v1 set sha256=$2 where id=$1',[passportRegistry,'0'.repeat(64)]);await assert.rejects(run(),/SOURCE_REQUIRED/);await q(db,'update portal_private.assistant_document_register_v1 set sha256=$2 where id=$1',[passportRegistry,passportSha]);
 await assert.rejects(q(db,"insert into portal_private.assistant_document_versions_v1(id,document_registry_id,version_number,authoritative_filename,drive_file_id,drive_revision_id,sha256,source_ref) values(gen_random_uuid(),$1,3,$2,$3,$4,$5,$6)",[e.registry,e.filename,'QA_ILLEGAL_FILE_1','QA_REV',ss,'AGENT_PERSONAL_CP_JOB:'+created.key]),/CORRECTION_WORKFLOW_REQUIRED/);
 await assert.rejects(q(db,'update portal_private.assistant_document_register_v1 set sha256=$2 where id=$1',[e.registry,ss]),/CORRECTION_WORKFLOW_REQUIRED/);assert.equal(await marker(),before);assert.equal((await readPersonalAgentCp(sql,c,created.key)).sha256,e.signed);
 // Corrected bytes + registry v3 + event appear atomically.
 const key=await run();assert.ok(key);assert.equal(await marker(),before+1);
 assert.equal(await run(),key);assert.equal(await marker(),before+1);
 await assert.rejects(run(bad(8,'QA DIFFERENT DRIVE AUDIT')),/CORRECTION_CONFLICT/);
 assert.deepEqual(await q(db,'select to_jsonb(j) j from portal_private.agent_cp_jobs_v1 j where job_key=$1',[created.key]),origJob);
 assert.deepEqual(await q(db,'select to_jsonb(a) j from portal_private.agent_cp_artifacts_v1 a where job_key=$1',[created.key]),origArtifact);
 assert.deepEqual(await q(db,'select to_jsonb(v) j from portal_private.assistant_document_versions_v1 v where document_registry_id=$1 and version_number<=2 order by version_number',[e.registry]),origVersions);
 const versions=await q(db,'select version_number,sha256 from portal_private.assistant_document_versions_v1 where document_registry_id=$1 order by version_number',[e.registry]);assert.equal(versions.length,3);assert.equal(versions[2].sha256,ss);
 assert.equal((await q(db,'select count(*)::int n from portal_private.assistant_document_register_v1'))[0].n,2);
 assert.equal((await q(db,'select sha256 from portal_private.assistant_document_register_v1 where id=$1',[e.registry]))[0].sha256,ss);
 const correctedList=await readPersonalAgentCp(sql,c);assert.equal(correctedList.items.length,1);assert.equal(correctedList.items[0].key,created.key);assert.match(correctedList.items[0].noticeRevision,/^[a-f0-9]{64}$/);assert.notEqual(correctedList.items[0].noticeRevision,ss);assert.notEqual(correctedList.items[0].noticeRevision,e.signed);assert.deepEqual({...correctedList.items[0],noticeRevision:'original'},originalList.items[0]);assert.deepEqual((await readPersonalAgentCp(sql,admin)).items,correctedList.items);assert.deepEqual((await readPersonalAgentCp(sql,c)).items,correctedList.items);
 for(const items of [[{...correctedList.items[0],noticeRevision:'BAD'}],[{...correctedList.items[0],rawSha:ss}],[correctedList.items[0],correctedList.items[0]]])assert.equal(await readPersonalAgentCp(async()=>[{data:{...correctedList,items}}],c),null);
 const {noticeRevision:_,...legacyItem}=originalList.items[0];assert.deepEqual((await readPersonalAgentCp(async()=>[{data:{...originalList,items:[legacyItem]}}],c)).items,[legacyItem]);
 const current=await readPersonalAgentCp(sql,c,created.key);assert.equal(current.sha256,ss);assert.ok(Buffer.from(current.bytes64,'base64').equals(cpSigned));assert.equal((await personalAgentCpPdf(current)).headers.get('cache-control'),'private,no-store');
 assert.equal((await readPersonalAgentCp(sql,admin,created.key)).sha256,ss);assert.equal(await readPersonalAgentCp(sql,foreign,created.key),null);assert.equal((await readPersonalAgentCp(sql,foreign)).items.length,0);
 assert.equal(await readPersonalAgentCp(sql,{...admin,impersonation:{...admin.impersonation,targetAgentPersonKey:rid(8)}},created.key),null);
 for(const role of ['anon','authenticated','service_role']){await db.exec('set role '+role);await assert.rejects(db.exec('select * from portal_private.agent_cp_corrective_revisions_v1'),/permission denied/);await assert.rejects(run(),/permission denied/);await assert.rejects(stageU(),/permission denied/);await assert.rejects(stageS(),/permission denied/);await db.exec('reset role');}
 await assert.rejects(db.exec('update portal_private.agent_cp_corrective_revisions_v1 set filename=filename'),/IMMUTABLE_RECORD/);await assert.rejects(db.exec('delete from portal_private.agent_cp_corrective_revisions_v1'),/IMMUTABLE_RECORD/);await assert.rejects(db.exec('delete from portal_private.agent_cp_correction_unsigned_stage_v1'),/IMMUTABLE_RECORD/);await assert.rejects(db.exec('delete from portal_private.agent_cp_correction_signed_stage_v1'),/IMMUTABLE_RECORD/);
 await q(db,"update portal_private.qa_agent set suspended=true where id=$1",[rid(4)]);assert.equal(await readPersonalAgentCp(sql,c,created.key),null);assert.equal(await readPersonalAgentCp(sql,admin,created.key),null);await q(db,"update portal_private.qa_agent set suspended=false where id=$1",[rid(4)]);
 // Install additive v4 workflow after v3 is already committed and verified.
 await db.exec(file('supabase/migrations/20270101190200_agent_cp_second_corrective_revision_v2.sql'));
 const priorCorrection=await q(db,'select to_jsonb(c) j from portal_private.agent_cp_corrective_revisions_v1 c where job_key=$1',[created.key]);
 const priorVersions=await q(db,'select to_jsonb(v) j from portal_private.assistant_document_versions_v1 v where document_registry_id=$1 order by version_number',[e.registry]);
 const priorVersion=priorVersions[2].j.id;
 assert.equal((await readPersonalAgentCp(sql,c,created.key)).sha256,ss);
 const secondUnsigned=Buffer.from('%PDF-1.7\nSynthetic second greeting unsigned\n%%EOF'),secondSigned=Buffer.from('%PDF-1.7\nSynthetic second greeting signed\n%%EOF'),u2=sha(secondUnsigned),s2=sha(secondSigned);
 const secondQA={...qa,unsignedSha256:u2,signedSha256:s2},secondUProof={...unsignedProof,unsignedSha256:u2};
 const secondSource={...sourceProof,unsignedSha256:u2,signedSha256:s2,nativeProofSha256:sha('QA second native proof')};
 const u2args=[created.key,e.registry,priorVersion,ss,u2,secondUnsigned,JSON.stringify(secondUProof),s2,JSON.stringify(secondSource),'QA OWNER SECOND APPROVAL '+s2,'QA NATIVE GREETING ONLY '+s2,true];
 const s2args=[created.key,u2,s2,secondSigned,JSON.stringify(secondQA),true];
 const f2args=[created.key,e.registry,priorVersion,ss,s2,policy.approvedDriveFolderId,'QA_NEW_FILE_00002','QA_NEW_REVISION_2','QA SECOND DRIVE AUDIT',true];
 const stageU2=(a=u2args)=>one(db,'select portal_private.agent_cp_stage_correction_unsigned_v2($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9::jsonb,$10,$11,$12) j',a);
 const stageS2=(a=s2args)=>one(db,'select portal_private.agent_cp_stage_correction_signed_v2($1,$2,$3,$4,$5::jsonb,$6) j',a);
 const finish2=(a=f2args)=>one(db,'select portal_private.agent_cp_correct_registered_v2($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) j',a);
 await assert.rejects(finish2(),/STAGES_REQUIRED/);
 await assert.rejects(stageU2(change(u2args,2,e.version)),/PRIOR_MISMATCH/);
 await assert.rejects(stageU2(change(u2args,3,e.signed)),/PRIOR_MISMATCH/);
 const changedTerms={...terms,quality:'QA different quality'};
 const changedProof={...secondSource,terms:changedTerms,mandatoryTermsSha256:sha(JSON.stringify(Object.fromEntries(Object.entries(changedTerms).sort(([a],[b])=>a.localeCompare(b)))))};
 await assert.rejects(stageU2(change(u2args,8,JSON.stringify(changedProof))),/SOURCE_REQUIRED/);
 assert.equal(await stageU2(),true);assert.equal(await stageU2(),true);
 assert.equal(await stageS2(),true);assert.equal(await stageS2(),true);
 await q(db,"update portal_private.qa_agent set suspended=true where id=$1",[rid(4)]);
 await assert.rejects(stageU2(),/SCOPE_REQUIRED/);await assert.rejects(stageS2(),/SCOPE_REQUIRED/);await assert.rejects(finish2(),/SCOPE_REQUIRED/);
 await q(db,"update portal_private.qa_agent set suspended=false where id=$1",[rid(4)]);
 await assert.rejects(finish2(change(f2args,6,e.driveFile)),/DUPLICATE_SOURCE/);
 await assert.rejects(q(db,"insert into portal_private.assistant_document_versions_v1(id,document_registry_id,version_number,authoritative_filename,drive_file_id,drive_revision_id,sha256,source_ref) values(gen_random_uuid(),$1,4,$2,$3,$4,$5,$6)",[e.registry,e.filename,'QA_ILLEGAL_FILE_2','QA_REV',s2,'AGENT_PERSONAL_CP_JOB:'+created.key]),/CORRECTION_WORKFLOW_REQUIRED/);
 assert.equal(await marker(),before+1);assert.equal((await readPersonalAgentCp(sql,c,created.key)).sha256,ss);
 const secondKey=await finish2();assert.ok(secondKey);assert.equal(await finish2(),secondKey);assert.equal(await marker(),before+2);
 assert.deepEqual(await q(db,'select to_jsonb(c) j from portal_private.agent_cp_corrective_revisions_v1 c where job_key=$1',[created.key]),priorCorrection);
 assert.deepEqual(await q(db,'select to_jsonb(v) j from portal_private.assistant_document_versions_v1 v where document_registry_id=$1 and version_number<=3 order by version_number',[e.registry]),priorVersions);
 assert.equal((await q(db,'select count(*)::int n from portal_private.assistant_document_versions_v1 where document_registry_id=$1',[e.registry]))[0].n,4);
 assert.equal((await readPersonalAgentCp(sql,c,created.key)).sha256,s2);assert.equal((await readPersonalAgentCp(sql,admin,created.key)).sha256,s2);assert.equal(await readPersonalAgentCp(sql,foreign,created.key),null);
 const list2=await readPersonalAgentCp(sql,c);assert.equal(list2.items.length,1);assert.equal(list2.items[0].key,created.key);assert.notEqual(list2.items[0].noticeRevision,correctedList.items[0].noticeRevision);assert.match(list2.items[0].noticeRevision,/^[a-f0-9]{64}$/);assert.deepEqual((await readPersonalAgentCp(sql,admin)).items,list2.items);
 for(const role of ['anon','authenticated','service_role']){await db.exec('set role '+role);await assert.rejects(db.exec('select * from portal_private.agent_cp_corrective_revisions_v2'),/permission denied/);await assert.rejects(finish2(),/permission denied/);await assert.rejects(stageU2(),/permission denied/);await assert.rejects(stageS2(),/permission denied/);await db.exec('reset role');}
 await assert.rejects(db.exec('delete from portal_private.agent_cp_corrective_revisions_v2'),/IMMUTABLE_RECORD/);
 await assert.rejects(q(db,"insert into portal_private.assistant_document_versions_v1(id,document_registry_id,version_number,authoritative_filename,drive_file_id,drive_revision_id,sha256,source_ref) values(gen_random_uuid(),$1,5,$2,$3,$4,$5,$6)",[e.registry,e.filename,'QA_ILLEGAL_FILE_3','QA_REV',s2,'AGENT_PERSONAL_CP_JOB:'+created.key]),/CORRECTION_WORKFLOW_REQUIRED/);
 // Existing corruption regression still executes against active v4, before retirement.
 await assert.rejects(q(db,'update portal_private.assistant_document_register_v1 set sha256=$2 where id=$1',[e.registry,e.signed]),/CORRECTION_WORKFLOW_REQUIRED/);
 await q(db,'update portal_private.assistant_document_versions_v1 set sha256=$2 where id=$1',[e.version,ss]);assert.equal(await readPersonalAgentCp(sql,c,created.key),null);assert.equal((await readPersonalAgentCp(sql,c)).items.length,0);
 // Restore only the synthetic historical fixture to exercise a valid retirement.
 await q(db,'update portal_private.assistant_document_versions_v1 set sha256=$2 where id=$1',[e.version,e.signed]);assert.equal((await readPersonalAgentCp(sql,c,created.key)).sha256,s2);
 // Two synthetic retirements via exact CAS, one unrelated real-shaped CP remains.
 const more=[];
 for(const i of [2,3,4]){
  const request=await submitPersonalAgentCp(sql,c,{...body,company:'QA additional '+i,requestId:rid(i===4?4:i+6)}),lease=await claim(db,request.key),ev=evidence(lease,i);
  await reserveRegistry(db,ev);await bind(db,lease,ev.registry);await cacheUnsigned(db,ev);await authorize(db,lease,ev.unsigned);await stageSigned(db,ev);await db.exec('begin');await registerFinal(db,ev);await finalize(db,ev);await db.exec('commit');more.push({request,ev});
 }
 const selectedV4=(await q(db,'select registry_version_id from portal_private.agent_cp_corrective_revisions_v2 where job_key=$1',[created.key]))[0].registry_version_id;
 const targets=[{jobKey:created.key,registryId:e.registry,registryVersionId:selectedV4,sha256:s2},{jobKey:more[0].request.key,registryId:more[0].ev.registry,registryVersionId:more[0].ev.version,sha256:more[0].ev.signed}];
 const unrelated=more[1].request.key,unrelatedSha=more[1].ev.signed, beforeRetire=await marker();
 const registrySnapshots=await q(db,'select to_jsonb(v) j from portal_private.assistant_document_versions_v1 v order by v.document_registry_id,v.version_number');
 const jobSnapshots=await q(db,'select to_jsonb(j) j from portal_private.agent_cp_jobs_v1 j order by j.job_key');
 const artifactSnapshots=await q(db,'select to_jsonb(a) j from portal_private.agent_cp_artifacts_v1 a order by a.job_key');
 const correctionSnapshots=await q(db,'select to_jsonb(c) j from portal_private.agent_cp_corrective_revisions_v2 c');
 await db.exec(file('supabase/migrations/20270101200000_agent_cp_test_retirement_v1.sql'));
 const retire=(t=targets,approval='QA OWNER EXACT TWO TEST ISSUANCES',confirm=true)=>one(db,'select portal_private.agent_cp_retire_test_issuances_v1($1::jsonb,$2,$3) j',[JSON.stringify(t),approval,confirm]);
 const alter=(idx,patch)=>targets.map((x,i)=>i===idx?{...x,...patch}:x);
 await assert.rejects(retire(targets,'QA OWNER',false),/RETIREMENT_INVALID/);
 await assert.rejects(retire([targets[0]]),/RETIREMENT_INVALID/);
 await assert.rejects(retire([targets[0],targets[0]]),/RETIREMENT_INVALID/);
 await assert.rejects(retire(alter(1,{registryId:e.registry})),/RETIREMENT_INVALID/);
 await assert.rejects(retire(alter(1,{registryVersionId:e.version})),/RETIREMENT_CAS/);
 await assert.rejects(retire(alter(1,{sha256:'0'.repeat(64)})),/RETIREMENT_CAS/);
 await assert.rejects(retire(alter(0,{registryVersionId:priorVersion})),/RETIREMENT_CAS/);
 assert.equal((await readPersonalAgentCp(sql,c)).items.length,4);assert.equal((await q(db,'select count(*)::int n from portal_private.agent_cp_test_retirements_v1'))[0].n,0);assert.equal(await marker(),beforeRetire);
 for(const role of ['anon','authenticated','service_role']){await db.exec('set role '+role);await assert.rejects(retire(),/permission denied/);await assert.rejects(db.exec('select * from portal_private.agent_cp_test_retirements_v1'),/permission denied/);await db.exec('reset role');}
 const retired=await retire();assert.equal(retired.status,'ARCHIVED_TEST_ISSUANCES');assert.equal(retired.count,2);assert.equal(retired.idempotentReplay,false);assert.equal(await marker(),beforeRetire+1);
 assert.deepEqual(await retire([...targets].reverse()),{...retired,idempotentReplay:true});assert.equal(await marker(),beforeRetire+1);
 await assert.rejects(retire(targets,'QA DIFFERENT APPROVAL'),/RETIREMENT_CONFLICT/);
 assert.equal((await readPersonalAgentCp(sql,c)).items.length,2);assert.equal((await readPersonalAgentCp(sql,c,unrelated)).sha256,unrelatedSha);
 assert.deepEqual((await readPersonalAgentCp(sql,admin)).items,(await readPersonalAgentCp(sql,c)).items);
 const secondBatch=more.slice(1).map(z=>({jobKey:z.request.key,registryId:z.ev.registry,registryVersionId:z.ev.version,sha256:z.ev.signed}));
 await assert.rejects(retire(secondBatch,'QA OTHER OWNER INSTRUCTION'),/RETIREMENT_CONFLICT/);assert.equal(await marker(),beforeRetire+1);assert.equal((await readPersonalAgentCp(sql,c,more[2].request.key)).sha256,more[2].ev.signed);
 for(const t of targets){assert.equal(await readPersonalAgentCp(sql,c,t.jobKey),null);assert.equal(await readPersonalAgentCp(sql,admin,t.jobKey),null);assert.equal(await readPersonalAgentCp(sql,foreign,t.jobKey),null);assert.equal((await q(db,'select status from portal_private.assistant_document_register_v1 where id=$1',[t.registryId]))[0].status,'ARCHIVED');await assert.rejects(q(db,"update portal_private.assistant_document_register_v1 set status='REGISTERED' where id=$1",[t.registryId]),/TEST_ISSUANCE_RETIRED/);}
 assert.deepEqual(await q(db,'select to_jsonb(v) j from portal_private.assistant_document_versions_v1 v order by v.document_registry_id,v.version_number'),registrySnapshots);
 assert.deepEqual(await q(db,'select to_jsonb(j) j from portal_private.agent_cp_jobs_v1 j order by j.job_key'),jobSnapshots);
 assert.deepEqual(await q(db,'select to_jsonb(a) j from portal_private.agent_cp_artifacts_v1 a order by a.job_key'),artifactSnapshots);
 assert.deepEqual(await q(db,'select to_jsonb(c) j from portal_private.agent_cp_corrective_revisions_v2 c'),correctionSnapshots);
 await assert.rejects(db.exec('delete from portal_private.agent_cp_test_retirements_v1'),/IMMUTABLE_RECORD/);
 }finally{await db.close();}});


test('agent CP notice identity: old read migration, same-job correction once, exact scope and unchanged row',()=>{
 const source=file('portal-src/ecosystem-v2/assets/agent-canonical-live.js');
 const segment=source.slice(source.indexOf('let cpNoticeScope='),source.indexOf('const cpCanonical='));assert.match(segment,/previousCpNoticeRead/);
 const key='a'.repeat(64),revision='b'.repeat(64),role1={scope:'QA exact role 1'},role2={scope:'QA exact role 2'},stored=new Map([['rona-agent-cp-read-v1:agent:'+role1.scope,JSON.stringify([key])]]),events=new Map(),other=[];
 const make=()=>{const context={window:{RONA_EVENT:e=>events.set(e.id,e),RONA_EVENT_REMOVE:ids=>ids.forEach(x=>events.delete(x)),RONA_READ:ids=>other.push(...ids)},sessionStorage:{getItem:k=>stored.get(k)??null,setItem:(k,v)=>stored.set(k,v)},impTab:'',visible:false,agentPriceVisible:()=>context.visible,translate:ru=>ru};runInNewContext(segment+'\n;globalThis.sync=syncCpNotice;globalThis.reset=resetCpNotice;',context);return context;};
 let c=make();const original={items:[{key,noticeRevision:'original',filename:'QA.pdf'}]},corrected={items:[{...original.items[0],noticeRevision:revision}]},legacy={items:[{key,filename:'QA.pdf'}]},empty={items:[]};
 const unread=()=>[...events.values()].filter(x=>!x.read),notice=(list,scope=role1)=>c.sync(list,scope);
 assert.equal(notice(legacy).items[0].noticeRevision,'original');assert.equal(unread().length,0,'legacy original read is preserved');notice(original);assert.equal(unread().length,0);assert.equal(events.size,1);
 notice(corrected);assert.equal(events.size,1);assert.equal(unread().length,1);assert.match(unread()[0].text,/обновлено/);const id=unread()[0].id;assert.equal(id,'agent-cp-ready:'+key+':'+revision);assert.equal(corrected.items.length,1);assert.equal(corrected.items[0].key,key);
 notice(corrected);assert.equal(unread().length,1);assert.equal(events.size,1);assert.equal(notice(legacy).items[0].noticeRevision,revision);assert.equal(unread().length,1);assert.equal(events.size,1);c.window.RONA_READ([id,'unrelated-existing']);assert.deepEqual(other,['unrelated-existing']);
 c.reset();assert.equal(notice(legacy).items[0].noticeRevision,revision);assert.equal(unread().length,0,'legacy after known corrected read never replays original');notice(corrected);assert.equal(events.size,1);assert.equal(unread().length,0,'same revision remains read on socket reconnect');
 notice(empty,role2);assert.equal(events.size,0,'unrelated agent scope receives no badge');notice(corrected,role1);assert.equal(unread().length,0);
 c.reset();c=make();assert.equal(notice(legacy).items[0].noticeRevision,revision);assert.equal(unread().length,0,'read persists through page reload even with legacy reply');notice(corrected);assert.equal(unread().length,0);
 for(const value of [null,undefined,'bad',123])assert.equal(notice({items:[{key,noticeRevision:value}]}),null,'present malformed revision never normalized');assert.equal(notice({items:[legacy.items[0],legacy.items[0]]}),null);assert.equal(events.size,1);assert.equal(unread().length,0);
 notice(empty,role2);assert.equal(notice(legacy,role2).items[0].noticeRevision,'original');assert.equal(unread().length,1,'original first-ready remains unread in separate scope');notice(original,role2);assert.equal(unread().length,1);assert.match(unread()[0].text,/готово/);
 const role3={scope:'QA correction first'};notice(corrected,role3);assert.equal(unread().length,1);const firstCorrectionId=unread()[0].id;assert.equal(notice(legacy,role3).items[0].noticeRevision,revision);assert.equal(events.size,1);assert.equal(unread().length,1);c.window.RONA_READ([firstCorrectionId]);c.reset();assert.equal(notice(legacy,role3).items[0].noticeRevision,revision);assert.equal(unread().length,0,'legacy does not invent an original event when first observed artifact was corrected');
 c.reset();c.impTab='QA preview tab';notice(original,role1);assert.equal(unread().length,1,'target-bound admin preview has separate read scope');c.reset();c.visible=true;notice(corrected,role1);assert.equal(unread().length,0,'viewed prices section marks corrected event read as before');
});

test('actual authorized CP HTTP intake schedules one committed opaque queue wake; replay, invalid scope, stale and fail-open',async()=>{
 const {db,old,oldPublished}=await setup();try{
 await db.exec(`create schema private;create table portal_private.document_ai_requests_v1(id uuid primary key default gen_random_uuid(),status text not null,expires_at timestamptz not null default now()+interval '60 minutes');`);
 for(const name of ['20261229011400_client_external_check_requests_v1.sql','20261229133500_document_ai_wake_v1.sql','20261230234500_client_external_check_wake_v1.sql','20270101190100_agent_cp_queue_wake_v1.sql'])await db.exec(file('supabase/migrations/'+name));
 await db.exec("create table private.rona_mail_bridge_runtime_secret(singleton boolean primary key,token text);insert into private.rona_mail_bridge_runtime_secret values(true,'QA_INTERNAL_KEY');");
 await one(db,'select portal_private.agent_cp_set_policy_v1(true,$1::jsonb,4,$2) j',[JSON.stringify(policy),'QA PRIVATE CONFIG']);
 const sql=(parts,...args)=>q(db,parts.reduce((s,p,i)=>s+(i?'$'+i:'')+p,''),args);
 const c={roles:['AGENT'],user:other,actorUser:other,auth:rid(2),actorAuth:rid(2),sid:rid(6),impersonation:null};
 const body={company:'QA Enterprise',title:'QA Director',name:'QA Person',requestId:rid(1),publishedAt:oldPublished.publishedAt,offer:old.items[0]};
 const sig=async k=>(await q(db,'select request_id,state from portal_private.agent_cp_wake_signals_v1 where job_key=$1',[k]))[0]??null;
 const prepare=id=>one(db,'select portal_private.document_ai_wake_prepare_v1($1) j',[id]),claim=id=>q(db,'select * from portal_private.document_ai_wake_claim_v1($1)',[id]),finish=id=>one(db,'select portal_private.document_ai_wake_finish_v1($1,true) j',[id]);
 const disabled=await submitPersonalAgentCp(sql,c,body);assert.equal(await sig(disabled.key),null);
 await db.exec("update private.document_ai_wake_config_v1 set enabled=true,recipient='qa-wake@example.invalid'");
 assert.deepEqual(await submitPersonalAgentCp(sql,c,body),disabled);assert.equal(await sig(disabled.key),null,'no retroactive wake on replay');
 const source=file('supabase/functions/rona-portal-api/index.ts'),start=source.indexOf("if(['/v1/agent/commercial-proposal-request'"),end=source.indexOf("}if(['/v1/client/published-prices-monitor'",start);assert.ok(start>0&&end>start);
 let work=[],called=0,received=[],gateResolve;let gate=new Promise(r=>gateResolve=r);
 const route='/v1/agent/commercial-proposal-request',url='https://qa.invalid'+route;
 const wake=opts=>scheduleAgentCpWake({...opts,waitUntil:p=>work.push(p),fetcher:async(u,r)=>{
  called++;assert.equal(u,'https://synthetic.supabase.co/functions/v1/rona-mail-bridge');assert.equal(r.redirect,'error');assert.equal(r.headers['x-rona-mail-internal-key'],'QA_INTERNAL_KEY');
  const msg=JSON.parse(r.body);assert.deepEqual(Object.keys(msg).sort(),['action','requestId']);assert.equal(msg.action,'document-ai-wake');assert.notEqual(msg.requestId,body.requestId);assert.doesNotMatch(r.body,/QA Enterprise|QA Person|QA Director|QA PRODUCT/);
  const rows=await q(db,'select s.state,j.state job_state from portal_private.agent_cp_wake_signals_v1 s join portal_private.agent_cp_jobs_v1 j using(job_key) where s.request_id=$1',[msg.requestId]);assert.equal(rows.length,1);assert.equal(rows[0].job_state,'PENDING');
  await gate;const got=await claim(msg.requestId);assert.deepEqual(got,[{recipient:'qa-wake@example.invalid'}]);assert.equal(await finish(msg.requestId),true);received.push(msg.requestId);return new Response(null,{status:200});
 }});
 const handler=runInNewContext('(async(req,c,sql)=>{const url=new URL(req.url),route=url.pathname,origin=null,headers=()=>({}),reply=(n,b)=>new Response(JSON.stringify(b),{status:n});'+source.slice(start,end)+'}})',{Response,URL,Error,allowedAgentCp,personalAgentCpInput,submitPersonalAgentCp,readPersonalAgentCp,personalAgentCpPdf,scheduleAgentCpWake:wake,SUPA_URL:'https://synthetic.supabase.co'});
 const post=(data,ctx=c)=>handler(new Request(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)}),ctx,sql);
 // Exact authorized result must be the same original accepted DTO; no wake UUID in HTTP.
 const b={...body,company:'QA SECOND Enterprise',requestId:rid(2)};
 let res=await post(b);assert.equal(res.status,202);const accepted=(await res.json()).data;assert.deepEqual(Object.keys(accepted).sort(),['key','source','state']);assert.ok(isAgentCpAccepted(route,'POST',accepted));assert.equal(work.length,1);
 const signal=await sig(accepted.key);assert.ok(signal&&signal.request_id!==b.requestId);assert.equal(signal.state,'QUEUED');
 // The response resolves even while the transport is intentionally held.
 gateResolve();await Promise.all(work);assert.equal(called,1);assert.equal(received[0],signal.request_id);assert.equal((await sig(accepted.key)).state,'SENT');
 work=[];res=await post({...b,requestId:rid(3)});assert.equal(res.status,202);assert.deepEqual((await res.json()).data,accepted);await Promise.all(work);assert.equal(called,1);
 work=[];res=await post({...b,company:'<bad>'});assert.equal(res.status,400);assert.equal(work.length,0);
 res=await post(b,{...c,roles:['CLIENT']});assert.equal(res.status,403);assert.equal(work.length,0);
 res=await post({...b,requestId:rid(4),publishedAt:'2026-01-01T00:00:00Z'});assert.equal(res.status,409);assert.equal(work.length,0);
 // Same authenticated ADMIN_ENTITY route creates exactly one additional job+signal.
 const impId='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',corr='aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa';
 await q(db,"insert into portal_private.admin_impersonation_sessions values($1,$2,$3,$4,$2,'AGENT',null,$5,$6,'ACTIVE',now()-interval '1 minute',now()+interval '10 minutes',null,'{\"subjectMode\":\"ADMIN_ENTITY\"}')",[impId,owner,auth,sid,rid(8),corr]);
 const admin={roles:['AGENT'],user:owner,actorUser:owner,actorRoles:['ADMIN'],auth,actorAuth:auth,sid,impersonation:{id:impId,effectiveRole:'AGENT',targetAgentPersonKey:rid(8),targetClientKey:null,effectiveUserId:owner,subjectMode:'ADMIN_ENTITY',readOnly:true}};
 const adminBody={...b,company:'QA ADMIN Enterprise',requestId:rid(5)};res=await post(adminBody,admin);assert.equal(res.status,202);const a=(await res.json()).data;await Promise.all(work);assert.equal(called,2);assert.equal((await sig(a.key)).state,'SENT');
 // Reject permission and collisions before dispatch/claim, even if the colliding source lacks its own signal.
 const pending=await submitPersonalAgentCp(sql,c,{...b,company:'QA Collision Enterprise',requestId:rid(6)}),p=await sig(pending.key);
 await q(db,"insert into portal_private.document_ai_requests_v1(id,status) values($1,'UPLOADING')",[p.request_id]);assert.equal(await prepare(p.request_id),false);assert.deepEqual(await claim(p.request_id),[]);
 const suspended=await submitPersonalAgentCp(sql,c,{...b,company:'QA Suspended Enterprise',requestId:rid(7)}),s=await sig(suspended.key);assert.equal(await prepare(s.request_id),true);await q(db,"update portal_private.qa_agent set suspended=true where id=$1",[rid(4)]);assert.deepEqual(await claim(s.request_id),[]);await q(db,"update portal_private.qa_agent set suspended=false where id=$1",[rid(4)]);
 const processing=await submitPersonalAgentCp(sql,c,{...b,company:'QA Processing Enterprise',requestId:rid(8)}),pr=await sig(processing.key);await one(db,'select portal_private.agent_cp_claim_v1($1,$2) j',[processing.key,'QA WORKER']);assert.equal(await prepare(pr.request_id),false);assert.deepEqual(await claim(pr.request_id),[]);

 // A failed SMTP/HTTP attempt never repeats, even on an accepted replay.
 const netBody={...b,company:'QA Network Enterprise',requestId:'12345678-1111-4111-8111-111111111111'},netJob=await submitPersonalAgentCp(sql,c,netBody);
 let attempts=0,netWork;const net={sql,projectUrl:'https://synthetic.supabase.co',path:route,method:'POST',data:netJob,waitUntil:p=>{netWork=p;},fetcher:async()=>{attempts++;throw Error('QA transport unavailable');}};
 assert.equal(scheduleAgentCpWake(net),true);await netWork;assert.equal((await sig(netJob.key)).state,'FAILED');assert.equal(scheduleAgentCpWake(net),true);await netWork;assert.equal(attempts,1);
 // A rollback loses the signal along with its job, no out-of-transaction side effect.
 await db.exec('begin');const rolled=await submitPersonalAgentCp(sql,c,{...b,company:'QA Rolled Back Enterprise',requestId:'12345678-2222-4222-8222-222222222222'});assert.ok(await sig(rolled.key));await db.exec('rollback');assert.equal(await sig(rolled.key),null);assert.equal((await q(db,'select count(*)::int n from portal_private.agent_cp_jobs_v1 where job_key=$1',[rolled.key]))[0].n,0);
 // Test-only adjustment to a source validity date exercises the actual wake check.
 const expired=await submitPersonalAgentCp(sql,c,{...b,company:'QA Expired Enterprise',requestId:'12345678-3333-4333-8333-333333333333'}),ex=await sig(expired.key);
 await db.exec('alter table portal_private.agent_cp_jobs_v1 disable trigger agent_cp_job_transition_v1');await q(db,"update portal_private.agent_cp_jobs_v1 set valid_until=(now() at time zone 'Asia/Bishkek')::date-1 where job_key=$1",[expired.key]);await db.exec('alter table portal_private.agent_cp_jobs_v1 enable trigger agent_cp_job_transition_v1');assert.equal(await prepare(ex.request_id),false);assert.deepEqual(await claim(ex.request_id),[]);
 // Both prior source queues retain exactly their existing semantics under V3 resolver.
 const doc=(await q(db,"insert into portal_private.document_ai_requests_v1(status) values('UPLOADING') returning id"))[0].id;await q(db,"update portal_private.document_ai_requests_v1 set status='PENDING' where id=$1",[doc]);assert.equal(await prepare(doc),true);assert.deepEqual(await claim(doc),[{recipient:'qa-wake@example.invalid'}]);assert.equal(await finish(doc),true);
 const ext=(await q(db,"insert into portal_private.client_external_check_requests_v1(requested_by,legal_name,registration_country) values($1,'QA COMPANY','QA') returning id",[owner]))[0].id;assert.equal(await prepare(ext),true);assert.deepEqual(await claim(ext),[{recipient:'qa-wake@example.invalid'}]);assert.equal(await finish(ext),true);
 // Disabled configuration before claim revokes the notification, not business job.
 const stopped=await submitPersonalAgentCp(sql,c,{...b,company:'QA Disabled Enterprise',requestId:'12345678-4444-4444-8444-444444444444'}),st=await sig(stopped.key);assert.equal(await prepare(st.request_id),true);await db.exec('update private.document_ai_wake_config_v1 set enabled=false');assert.deepEqual(await claim(st.request_id),[]);await db.exec('update private.document_ai_wake_config_v1 set enabled=true');
 // A wake table trigger error cannot prevent ordinary CP acceptance.
 await db.exec("alter table portal_private.agent_cp_wake_signals_v1 add constraint qa_fail check(state<>'QUEUED') not valid");
 const failOpen=await submitPersonalAgentCp(sql,c,{...b,company:'QA Fallback Enterprise',requestId:rid(9)});assert.equal(failOpen.state,'ACCEPTED');assert.equal(await sig(failOpen.key),null);
 // The original job can become stale after the initial acceptance. The wake
 // query revalidates the current publication at prepare AND claim.
 await db.exec('alter table portal_private.agent_cp_wake_signals_v1 drop constraint qa_fail');
 const staleJob=await submitPersonalAgentCp(sql,c,{...b,company:'QA Stale Publication Enterprise',requestId:'12345678-5555-4555-8555-555555555555'}),staleSignal=await sig(staleJob.key);
 const lateJob=await submitPersonalAgentCp(sql,c,{...b,company:'QA Late Publication Enterprise',requestId:'12345678-6666-4666-8666-666666666666'}),lateSignal=await sig(lateJob.key);assert.equal(await prepare(lateSignal.request_id),true);
 await create(db,{...row,producer:'QA NEW PRODUCER'},2);const next=await preview(db);await publish(db,next.fingerprint);assert.equal(await prepare(staleSignal.request_id),false);assert.deepEqual(await claim(lateSignal.request_id),[]);

 for(const role of ['anon','authenticated','service_role']){await db.exec('set role '+role);await assert.rejects(q(db,'select * from portal_private.agent_cp_wake_signals_v1'),/permission denied/);await assert.rejects(q(db,'select portal_private.agent_cp_wake_id_v1($1)',[accepted.key]),/permission denied/);await db.exec('reset role');}
 }finally{await db.close();}
});

test('CP wake boundary validates accepted response only, defaults to Edge waitUntil, migration absent/transport unavailable fail-open',async()=>{
 const data={source:'AGENT_CP_REQUEST_V1',key:'a'.repeat(64),state:'ACCEPTED'},path='/v1/agent/commercial-proposal-request';
 let queried=0,work=null;
 const opt={sql:async()=>{queried++;throw Error('QA migration absent');},projectUrl:'https://synthetic.supabase.co',path,method:'POST',data,fetcher:()=>{throw Error('must not fetch');}};
 for(const [p,m,d] of [[path,'GET',data],[path+'/', 'POST',data],[path,'POST',{...data,state:'PENDING'}],[path,'POST',{...data,key:'bad'}],[path,'POST',{...data,requestId:rid(1)}]])assert.equal(isAgentCpAccepted(p,m,d),false);
 assert.equal(scheduleAgentCpWake(opt),false);assert.equal(queried,0);
 const old=globalThis.EdgeRuntime;try{globalThis.EdgeRuntime={waitUntil(p){assert.equal(this,globalThis.EdgeRuntime);work=p;}};
  assert.equal(scheduleAgentCpWake(opt),true);await work;assert.equal(queried,1);
 }finally{if(old===undefined)delete globalThis.EdgeRuntime;else globalThis.EdgeRuntime=old;}
});
