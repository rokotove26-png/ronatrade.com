import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createHash} from 'node:crypto';import {PGlite} from '@electric-sql/pglite';import {readPersonalAgentCp,submitPersonalAgentCp,personalAgentCpPdf} from '../supabase/functions/rona-portal-api/personal-agent-cp-v1.mjs';
const file=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),q=(db,s,p=[])=>db.query(s,p).then(x=>x.rows),one=(db,s,p=[])=>q(db,s,p).then(x=>x[0]?.j),sha=b=>createHash('sha256').update(b).digest('hex');
const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',auth='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',sid='cccccccc-cccc-4ccc-8ccc-cccccccccccc',other='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const rid=i=>`${String(i).repeat(8)}-${String(i).repeat(4)}-4${String(i).repeat(3)}-8${String(i).repeat(3)}-${String(i).repeat(12)}`;
const row={product:'QA PRODUCT ONE',producer:'QA MAKER',supplier:'QA INTERNAL SUPPLIER',currency:'USD',unit:'TONNE',transport:'RAIL',minimumWagons:1,originCountryCode:'AA',destinationCountryCode:'BB',destination:'QA STATION',border:'QA BORDER',basis:'DAP',formula:{indexCode:'QA_INDEX1',purchasePremium:'12.345678',salePremium:'23.456789',pricingDateBasis:'SHIPMENT_DATE'},fixedPrice:null,paymentDeadlineBankingDays:null,validFrom:'2000-01-01',validTo:'2999-01-31',buyerPayments:[{advancePercent:20,balancePercent:80,balanceTrigger:'DAP_DELIVERY'},{advancePercent:0,balancePercent:100,balanceTrigger:'DAP_DELIVERY'}],supplierPayment:{advancePercent:20,balancePercent:80,balanceTrigger:null},qualityPassportRegistryId:null,sourceReference:null,sourceDate:null};
const assets={letterhead:Buffer.from('QA letterhead'),signature:Buffer.from('QA signature'),seal:Buffer.from('QA seal')};const policy={approvedDriveFolderId:'QA_PRIVATE_FOLDER_ONLY',approvedAssets:{standardId:'RONA-DOC-STANDARD:4',masterId:'RONA-DOC-2026-000081',masterSha256:sha('QA master'),letterheadSha256:sha(assets.letterhead),signatureSha256:sha(assets.signature),sealSha256:sha(assets.seal),approved:true}};
const create=(db,p,i)=>one(db,'select portal_private.formula_price_draft_create_v1($1,true,$2::jsonb,$3,$4,$5) j',[rid(i),JSON.stringify(p),owner,auth,sid]);const preview=db=>one(db,'select portal_private.formula_price_publication_preview_v1($1,$2,$3) j',[owner,auth,sid]);const publish=(db,fp,actor=owner)=>one(db,"select portal_private.formula_price_publish_v1($1,true,array['CLIENT','AGENT'],$2,$3,$4) j",[fp,actor,auth,sid]);
async function setup(){const db=new PGlite();await db.exec(`create role anon;create role authenticated;create role service_role;create table public.rona_admin_operations_invalidation_v1(domain text primary key check(domain in ('OPERATIONS','DEALS','DOCUMENTS','FINANCE','RAIL','REGISTRY','PRICES')),version bigint not null,updated_at timestamptz not null);insert into public.rona_admin_operations_invalidation_v1 values('PRICES',11,now());create schema portal_private;grant usage on schema portal_private to anon,authenticated,service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_app_meta_data jsonb);create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);insert into auth.users values('${auth}','office_kg@ronaoil.com','{"portal_identity":"OWNER_ADMIN"}');insert into auth.sessions values('${sid}','${auth}',now()+interval '1 day');create function portal_private.resolve_portal_auth(p_auth uuid,p_sid text) returns table(portal_user_id uuid,roles text[],session_allowed boolean) language sql stable as $$ select '${owner}'::uuid,array['ADMIN'],true where p_auth='${auth}' and p_sid='${sid}' $$;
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
create table portal_private.qa_agent(id uuid primary key,person text,user_id uuid,suspended boolean,active boolean);
insert into portal_private.agent_persons values('${rid(7)}'),('${rid(8)}');
insert into portal_private.agent_card_profiles_v1 values('${rid(4)}','${rid(7)}'),('${rid(5)}','${rid(8)}');
insert into portal_private.qa_agent values('${rid(4)}','QA-AGENT-1','${other}',false,true),('${rid(5)}','QA-AGENT-2','${rid(9)}',false,true);
insert into auth.sessions values('${rid(6)}','${rid(2)}',now()+interval '1 day'),('${rid(3)}','${rid(1)}',now()+interval '1 day');
create function portal_private.resolve_portal_auth(p_auth uuid,p_sid uuid) returns table(portal_user_id uuid,roles text[],session_allowed boolean) language sql stable as $$ select '${other}'::uuid,array['AGENT'],true where p_auth='${rid(2)}' and p_sid='${rid(6)}' union all select '${rid(9)}'::uuid,array['AGENT'],true where p_auth='${rid(1)}' and p_sid='${rid(3)}' $$;
create function portal_private.risk_monitor_agent_card_scope_v7(u uuid,b uuid,a boolean) returns table(agent_person_id text,agent_card_id uuid) language sql stable as $$select person,id from portal_private.qa_agent where active and user_id=u and not a$$;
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
`);const rev=file('supabase/migrations/20260923173735_admin_radio_stage2a_operational_recipient_agent_message_v1.sql');await db.exec(rev.slice(rev.indexOf('create or replace function portal_private.enqueue_reverse_event_staff_task()'),rev.indexOf('create or replace function portal_private.server_admin_submit_radio_message_v1(')));await db.exec('create trigger qa_event_task after insert on portal_private.portal_reverse_events for each row execute function portal_private.enqueue_reverse_event_staff_task()');const runtime=file('supabase/migrations/20260822203000_ai_staff_communication_runtime_v1_2.sql');await db.exec(runtime.slice(runtime.indexOf('create or replace function portal_private.enqueue_ai_runtime_staff_task()'),runtime.indexOf('create or replace function portal_private.enqueue_ai_runtime_coordination()')));await db.exec(file('supabase/migrations/20261231214800_agent_personal_commercial_proposal_v1.sql'));return {db,old,oldPublished};}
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
