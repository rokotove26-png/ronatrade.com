begin;
-- Single supervised correction to a READY registered personal CP. No existing
-- job, version, original artifact or signing evidence is mutated/deleted.
create table portal_private.agent_cp_corrective_revisions_v1(
 job_key text primary key references portal_private.agent_cp_jobs_v1(job_key) on delete restrict,
 correction_key uuid not null unique default gen_random_uuid(),
 registry_id uuid not null unique references portal_private.assistant_document_register_v1(id) on delete restrict,
 prior_version_id uuid not null unique references portal_private.assistant_document_versions_v1(id) on delete restrict,
 prior_sha256 text not null check(prior_sha256~'^[a-f0-9]{64}$'),
 registry_version_id uuid not null unique references portal_private.assistant_document_versions_v1(id) on delete restrict,
 registry_number text not null unique, filename text not null,
 policy_id uuid not null references portal_private.agent_cp_policy_v1(policy_id) on delete restrict,
 drive_folder_id text not null,drive_file_id text not null unique,drive_revision_id text not null,
 drive_audit_reference text not null check(length(btrim(drive_audit_reference)) between 1 and 500),
 owner_approval_reference text not null check(length(btrim(owner_approval_reference)) between 1 and 500),
 source_review_reference text not null check(length(btrim(source_review_reference)) between 1 and 500), source_proof jsonb not null,
 unsigned_sha256 text not null check(unsigned_sha256~'^[a-f0-9]{64}$'),
 unsigned_pdf bytea not null, unsigned_proof jsonb not null,
 pdf_sha256 text not null unique check(pdf_sha256~'^[a-f0-9]{64}$'), expected_bytes integer not null check(expected_bytes between 5 and 16777216), pdf bytea not null,qa jsonb not null,
 registered_at timestamptz not null default clock_timestamp(),actor_database_role text not null default current_user,
 check(prior_sha256<>pdf_sha256 and unsigned_sha256<>pdf_sha256 and prior_version_id<>registry_version_id),
 check(octet_length(unsigned_pdf) between 5 and 16777216 and substring(unsigned_pdf from 1 for 5)=convert_to('%PDF-','UTF8') and encode(sha256(unsigned_pdf),'hex')=unsigned_sha256),
 check(octet_length(pdf)=expected_bytes and substring(pdf from 1 for 5)=convert_to('%PDF-','UTF8') and encode(sha256(pdf),'hex')=pdf_sha256),
 check(portal_private.agent_cp_qa_valid_v1(qa,unsigned_sha256,pdf_sha256))
);
alter table portal_private.agent_cp_corrective_revisions_v1 enable row level security;
revoke all on portal_private.agent_cp_corrective_revisions_v1 from public,anon,authenticated,service_role;
create trigger agent_cp_correction_immutable_v1 before update or delete on portal_private.agent_cp_corrective_revisions_v1 for each row execute function portal_private.agent_cp_immutable_v1();

CREATE OR REPLACE FUNCTION portal_private.agent_cp_original_artifact_current_v1(p_key text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'portal_private'
AS $function$
 select exists(select 1 from portal_private.agent_cp_jobs_v1 j join portal_private.agent_cp_artifacts_v1 a using(job_key) join portal_private.agent_cp_sign_authorizations_v1 x using(job_key) join portal_private.agent_cp_signed_stages_v1 st using(job_key) join portal_private.agent_cp_unsigned_artifacts_v1 u using(job_key) join portal_private.agent_cp_policy_v1 p on p.policy_id=j.policy_id
 join lateral portal_private.agent_cp_registry_source_v1(j.job_key,a.registry_id,a.registry_version_id,a.pdf_sha256) r on true
 where j.job_key=p_key and j.state='READY_REGISTERED' and j.valid_until>=(now() at time zone 'Asia/Bishkek')::date and p.active and portal_private.agent_cp_policy_valid_v1(p.policy,p.standard_version) and j.sale_sha256=portal_private.agent_cp_sha_v1(j.offers) and a.drive_folder_id=p.policy->>'approvedDriveFolderId' and a.unsigned_sha256=x.unsigned_sha256 and a.unsigned_sha256=u.unsigned_sha256 and st.unsigned_sha256=x.unsigned_sha256 and st.signed_sha256=a.pdf_sha256 and st.registry_id=a.registry_id and st.policy_id=j.policy_id and u.policy_id=j.policy_id and st.qa=a.qa and portal_private.agent_cp_qa_valid_v1(a.qa,a.unsigned_sha256,a.pdf_sha256) and r.filename=a.filename and r.drive_file_id=a.drive_file_id and r.drive_revision_id=a.drive_revision_id and r.registry_number=a.registry_number and a.qa->>'registryNumber'=a.registry_number)
$function$;
revoke all on function portal_private.agent_cp_original_artifact_current_v1(text) from public,anon,authenticated,service_role;

-- Strict additional correction proof; old exact v1 QA contracts unchanged.
create function portal_private.agent_cp_correction_source_valid_v1(q jsonb,p_number text,p_sale text,p_recipient text,p_unsigned text,p_signed text)
returns boolean language plpgsql immutable security invoker set search_path=pg_catalog,portal_private as $f$
declare k text;t jsonb;
begin
 if jsonb_typeof(q) is distinct from 'object' or (select count(*) from jsonb_object_keys(q))<>14
 or not(q ?& array['registryNumber','saleSha256','recipientSha256','unsignedSha256','signedSha256','nativeProofSha256','mandatoryTermsSha256','terms','qualityPassportSha256','qualityPassportRegistryVersionId','qualityPassportRegistryId','mandatoryTermsVerified','barcodeUpperSpaceVerified','optionalContactSuppressed'])
 or q->>'registryNumber' is distinct from p_number or q->>'saleSha256' is distinct from p_sale or q->>'recipientSha256' is distinct from p_recipient
 or q->>'unsignedSha256' is distinct from p_unsigned or q->>'signedSha256' is distinct from p_signed
 or coalesce(q->>'nativeProofSha256','')!~'^[a-f0-9]{64}$' or coalesce(q->>'qualityPassportSha256','')!~'^[a-f0-9]{64}$'
 or coalesce(q->>'qualityPassportRegistryId','')!~'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
 or coalesce(q->>'qualityPassportRegistryVersionId','')!~'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
 or coalesce(q->>'mandatoryTermsSha256','')!~'^[a-f0-9]{64}$' then return false;end if;
 foreach k in array array['mandatoryTermsVerified','barcodeUpperSpaceVerified','optionalContactSuppressed'] loop if q->k is distinct from 'true'::jsonb then return false;end if;end loop;
 t:=q->'terms';
 if jsonb_typeof(t) is distinct from 'object' or (select count(*) from jsonb_object_keys(t))<>4 or not(t ?& array['quality','documents','shipment','priceIncludes']) or portal_private.agent_cp_sha_v1(t) is distinct from q->>'mandatoryTermsSha256' then return false;end if;
 foreach k in array array['quality','documents','shipment','priceIncludes'] loop
  if jsonb_typeof(t->k) is distinct from 'string' or length(btrim(t->>k)) not between 1 and 5000 or btrim(t->>k) in ('-','—','–') or (t->>k)~'[[:cntrl:]]' then return false;end if;
 end loop;return true;
end $f$;
revoke all on function portal_private.agent_cp_correction_source_valid_v1(jsonb,text,text,text,text,text) from public,anon,authenticated,service_role;

create function portal_private.agent_cp_correction_passport_valid_v1(p_offer jsonb,q jsonb)
returns boolean language sql stable security definer set search_path=pg_catalog,portal_private as $f$
 select exists(select 1 from portal_private.formula_price_role_passport_candidate_v1(p_offer) c
 join portal_private.formula_price_passport_v1 b on b.draft_id=c.draft_id and b.sha256=c.sha
 where b.registry_id::text=q->>'qualityPassportRegistryId' and b.registry_version_id::text=q->>'qualityPassportRegistryVersionId' and b.sha256=q->>'qualityPassportSha256')
$f$;
revoke all on function portal_private.agent_cp_correction_passport_valid_v1(jsonb,jsonb) from public,anon,authenticated,service_role;

-- Verify the same exact v1 reservation, immutable original v2 artifact and
-- finalized v3 registry metadata, original policy and immutable commercial job.
create function portal_private.agent_cp_corrected_artifact_current_v1(p_key text)
returns boolean language sql stable security definer set search_path=pg_catalog,portal_private as $f$
 select exists(select 1 from portal_private.agent_cp_jobs_v1 j
 join portal_private.agent_cp_artifacts_v1 a using(job_key)
 join portal_private.agent_cp_corrective_revisions_v1 c using(job_key)
 join portal_private.agent_cp_policy_v1 p on p.policy_id=j.policy_id
 join portal_private.assistant_document_register_v1 r on r.id=c.registry_id
 join portal_private.assistant_document_versions_v1 oldv on oldv.id=c.prior_version_id and oldv.document_registry_id=r.id and oldv.version_number=2
 join portal_private.assistant_document_versions_v1 newv on newv.id=c.registry_version_id and newv.document_registry_id=r.id and newv.version_number=3
 join portal_private.agent_cp_reservations_v1 b on b.job_key=j.job_key and b.registry_id=r.id
 join lateral portal_private.agent_cp_reservation_source_v1(j.job_key,r.id,false) v1 on v1.reserved_version_id=b.reserved_version_id
 where j.job_key=p_key and j.state='READY_REGISTERED' and j.valid_until>=(now() at time zone 'Asia/Bishkek')::date
 and p.active and portal_private.agent_cp_policy_valid_v1(p.policy,p.standard_version)
 and j.sale_sha256=portal_private.agent_cp_sha_v1(j.offers)
 and j.policy_id=c.policy_id and b.policy_id=j.policy_id
 and a.registry_id=c.registry_id and a.registry_version_id=c.prior_version_id and a.pdf_sha256=c.prior_sha256
 and a.registry_number=c.registry_number and c.registry_number=r.registry_number and b.registry_number=c.registry_number and v1.registry_number=c.registry_number
 and oldv.source_ref='AGENT_PERSONAL_CP_JOB:'||j.job_key and lower(oldv.sha256)=a.pdf_sha256
 and oldv.authoritative_filename=a.filename and oldv.drive_file_id=a.drive_file_id and oldv.drive_revision_id=a.drive_revision_id
 and r.status='REGISTERED' and r.document_type='COMMERCIAL_PROPOSAL / RONA_TRADE / AGENT' and r.mime_type='application/pdf'
 and r.source_ref in ('AGENT_PERSONAL_CP_PENDING:'||j.job_key,'AGENT_PERSONAL_CP_JOB:'||j.job_key)
 and newv.source_ref='AGENT_PERSONAL_CP_JOB:'||j.job_key
 and (select count(*) from portal_private.assistant_document_versions_v1 vv where vv.document_registry_id=r.id)=3
 and r.authoritative_filename=c.filename and newv.authoritative_filename=c.filename and c.filename=a.filename
 and r.drive_file_id=c.drive_file_id and newv.drive_file_id=c.drive_file_id and c.drive_file_id<>a.drive_file_id
 and r.drive_revision_id=c.drive_revision_id and newv.drive_revision_id=c.drive_revision_id
 and r.drive_url=newv.drive_url and r.drive_url='https://drive.google.com/file/d/'||c.drive_file_id||'/view'
 and lower(r.sha256)=c.pdf_sha256 and lower(newv.sha256)=c.pdf_sha256
 and c.drive_folder_id=p.policy->>'approvedDriveFolderId'
 and portal_private.agent_cp_unsigned_qa_valid_v1(c.unsigned_proof,p.policy#>>'{approvedAssets,masterId}',p.policy#>>'{approvedAssets,masterSha256}',c.unsigned_sha256,j.sale_sha256,portal_private.agent_cp_sha_v1(jsonb_build_object('company',j.company,'title',j.recipient_title,'name',j.recipient_name)),c.registry_number)
 and portal_private.agent_cp_correction_source_valid_v1(c.source_proof,c.registry_number,j.sale_sha256,portal_private.agent_cp_sha_v1(jsonb_build_object('company',j.company,'title',j.recipient_title,'name',j.recipient_name)),c.unsigned_sha256,c.pdf_sha256)
 and portal_private.agent_cp_qa_valid_v1(c.qa,c.unsigned_sha256,c.pdf_sha256) and c.qa->>'registryNumber'=c.registry_number)
$f$;
revoke all on function portal_private.agent_cp_corrected_artifact_current_v1(text) from public,anon,authenticated,service_role;

-- Exactly one current PDF; a bad/mismatched corrected record fails closed,
-- never falls back to the superseded original.
create function portal_private.agent_cp_selected_artifact_v1(p_key text)
returns table(filename text,pdf_sha256 text,expected_bytes integer,pdf bytea)
language sql stable security definer set search_path=pg_catalog,portal_private as $f$
 select c.filename,c.pdf_sha256,c.expected_bytes,c.pdf from portal_private.agent_cp_corrective_revisions_v1 c where c.job_key=p_key and portal_private.agent_cp_corrected_artifact_current_v1(p_key)
 union all
 select a.filename,a.pdf_sha256,a.expected_bytes,a.pdf from portal_private.agent_cp_artifacts_v1 a where a.job_key=p_key and not exists(select 1 from portal_private.agent_cp_corrective_revisions_v1 c where c.job_key=p_key) and portal_private.agent_cp_original_artifact_current_v1(p_key)
$f$;
revoke all on function portal_private.agent_cp_selected_artifact_v1(text) from public,anon,authenticated,service_role;

create or replace function portal_private.agent_cp_artifact_current_v1(p_key text)
returns boolean language sql stable security definer set search_path=pg_catalog,portal_private as $f$
 select exists(select 1 from portal_private.agent_cp_selected_artifact_v1(p_key))
$f$;
revoke all on function portal_private.agent_cp_artifact_current_v1(text) from public,anon,authenticated,service_role;

-- Two bounded immutable uploads: each fits the trusted operator's request
-- limit independently; neither changes the current registry or agent PDF.
create table portal_private.agent_cp_correction_unsigned_stage_v1(
 job_key text primary key references portal_private.agent_cp_jobs_v1(job_key) on delete restrict,
 registry_id uuid not null references portal_private.assistant_document_register_v1(id) on delete restrict,
 prior_version_id uuid not null references portal_private.assistant_document_versions_v1(id) on delete restrict,
 prior_sha256 text not null, unsigned_sha256 text not null, unsigned_pdf bytea not null, unsigned_proof jsonb not null,
 expected_signed_sha256 text not null, source_proof jsonb not null, owner_approval_reference text not null,source_review_reference text not null,
 staged_at timestamptz not null default clock_timestamp(),actor_database_role text not null default current_user,
 check(octet_length(unsigned_pdf) between 5 and 16777216 and substring(unsigned_pdf from 1 for 5)=convert_to('%PDF-','UTF8') and encode(sha256(unsigned_pdf),'hex')=unsigned_sha256)
);
create table portal_private.agent_cp_correction_signed_stage_v1(
 job_key text primary key references portal_private.agent_cp_correction_unsigned_stage_v1(job_key) on delete restrict,
 signed_sha256 text not null, signed_pdf bytea not null, signed_qa jsonb not null,
 staged_at timestamptz not null default clock_timestamp(),actor_database_role text not null default current_user,
 check(octet_length(signed_pdf) between 5 and 16777216 and substring(signed_pdf from 1 for 5)=convert_to('%PDF-','UTF8') and encode(sha256(signed_pdf),'hex')=signed_sha256)
);
alter table portal_private.agent_cp_correction_unsigned_stage_v1 enable row level security;
alter table portal_private.agent_cp_correction_signed_stage_v1 enable row level security;
revoke all on portal_private.agent_cp_correction_unsigned_stage_v1,portal_private.agent_cp_correction_signed_stage_v1 from public,anon,authenticated,service_role;
create trigger agent_cp_correction_unsigned_immutable_v1 before update or delete on portal_private.agent_cp_correction_unsigned_stage_v1 for each row execute function portal_private.agent_cp_immutable_v1();
create trigger agent_cp_correction_signed_immutable_v1 before update or delete on portal_private.agent_cp_correction_signed_stage_v1 for each row execute function portal_private.agent_cp_immutable_v1();

create function portal_private.agent_cp_stage_correction_unsigned_v1(p_key text,p_registry uuid,p_prior_version uuid,p_prior_sha text,p_unsigned_sha text,p_unsigned bytea,p_unsigned_proof jsonb,p_expected_signed_sha text,p_source_proof jsonb,p_approval text,p_source_review text,p_confirm boolean)
returns boolean language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare j portal_private.agent_cp_jobs_v1%rowtype;a portal_private.agent_cp_artifacts_v1%rowtype;p portal_private.agent_cp_policy_v1%rowtype;u portal_private.agent_cp_correction_unsigned_stage_v1%rowtype;v text;recipient text;
begin
 if p_confirm is distinct from true or coalesce(p_key,'')!~'^[a-f0-9]{64}$' or p_registry is null or p_prior_version is null or coalesce(p_prior_sha,'')!~'^[a-f0-9]{64}$'
 or coalesce(p_unsigned_sha,'')!~'^[a-f0-9]{64}$' or coalesce(p_expected_signed_sha,'')!~'^[a-f0-9]{64}$' or p_prior_sha=p_expected_signed_sha or p_unsigned_sha=p_expected_signed_sha
 or p_unsigned is null or octet_length(p_unsigned) not between 5 and 16777216 or substring(p_unsigned from 1 for 5)<>convert_to('%PDF-','UTF8') or encode(sha256(p_unsigned),'hex')<>p_unsigned_sha then raise exception 'INVALID_AGENT_CP_CORRECTION';end if;
 foreach v in array array[p_approval,p_source_review] loop if v is null or v<>btrim(v) or length(v) not between 1 and 500 or v~'[[:cntrl:]]' then raise exception 'INVALID_AGENT_CP_CORRECTION';end if;end loop;
 perform pg_advisory_xact_lock(hashtextextended('RONA_FORMULA_PRICE_PUBLICATION_V1',0));
 select * into j from portal_private.agent_cp_jobs_v1 where job_key=p_key for update;
 if not found or j.state<>'READY_REGISTERED' then raise exception 'AGENT_CP_READY_REQUIRED';end if;
 select * into a from portal_private.agent_cp_artifacts_v1 where job_key=p_key;
 if not found or a.registry_id is distinct from p_registry or a.registry_version_id is distinct from p_prior_version or a.pdf_sha256 is distinct from p_prior_sha then raise exception 'AGENT_CP_CORRECTION_PRIOR_MISMATCH';end if;
 select * into u from portal_private.agent_cp_correction_unsigned_stage_v1 where job_key=p_key;
 if found then
  if u.registry_id=p_registry and u.prior_version_id=p_prior_version and u.prior_sha256=p_prior_sha and u.unsigned_sha256=p_unsigned_sha and u.unsigned_pdf=p_unsigned and u.unsigned_proof=p_unsigned_proof and u.expected_signed_sha256=p_expected_signed_sha and u.source_proof=p_source_proof and u.owner_approval_reference=p_approval and u.source_review_reference=p_source_review then return true;end if;
  raise exception 'AGENT_CP_CORRECTION_STAGE_CONFLICT';
 end if;
 if exists(select 1 from portal_private.agent_cp_corrective_revisions_v1 where job_key=p_key) then raise exception 'AGENT_CP_CORRECTION_CONFLICT';end if;
 select * into p from portal_private.agent_cp_policy_v1 where policy_id=j.policy_id and active for share;
 if not found or not portal_private.agent_cp_policy_valid_v1(p.policy,p.standard_version) or j.publication_revision is distinct from (select max(publication_revision) from portal_private.formula_price_publications_v1) or not portal_private.agent_cp_job_cooperation_v1(p_key) then raise exception 'AGENT_CP_CORRECTION_SCOPE_REQUIRED';end if;
 lock table portal_private.assistant_document_register_v1,portal_private.assistant_document_versions_v1,portal_private.formula_price_passport_v1,portal_private.formula_price_passport_role_review_v1 in share mode;
 recipient:=portal_private.agent_cp_sha_v1(jsonb_build_object('company',j.company,'title',j.recipient_title,'name',j.recipient_name));
 if not portal_private.agent_cp_original_artifact_current_v1(p_key) then raise exception 'AGENT_CP_CORRECTION_PRIOR_MISMATCH';end if;
 if not portal_private.agent_cp_unsigned_qa_valid_v1(p_unsigned_proof,p.policy#>>'{approvedAssets,masterId}',p.policy#>>'{approvedAssets,masterSha256}',p_unsigned_sha,j.sale_sha256,recipient,a.registry_number) then raise exception 'AGENT_CP_CORRECTION_QA_REQUIRED';end if;
 if not portal_private.agent_cp_correction_source_valid_v1(p_source_proof,a.registry_number,j.sale_sha256,recipient,p_unsigned_sha,p_expected_signed_sha) or not portal_private.agent_cp_correction_passport_valid_v1(j.offers->0,p_source_proof) then raise exception 'AGENT_CP_CORRECTION_SOURCE_REQUIRED';end if;
 insert into portal_private.agent_cp_correction_unsigned_stage_v1(job_key,registry_id,prior_version_id,prior_sha256,unsigned_sha256,unsigned_pdf,unsigned_proof,expected_signed_sha256,source_proof,owner_approval_reference,source_review_reference) values(p_key,p_registry,p_prior_version,p_prior_sha,p_unsigned_sha,p_unsigned,p_unsigned_proof,p_expected_signed_sha,p_source_proof,p_approval,p_source_review);
 return true;
end $f$;
revoke all on function portal_private.agent_cp_stage_correction_unsigned_v1(text,uuid,uuid,text,text,bytea,jsonb,text,jsonb,text,text,boolean) from public,anon,authenticated,service_role;

create function portal_private.agent_cp_stage_correction_signed_v1(p_key text,p_unsigned_sha text,p_signed_sha text,p_signed bytea,p_qa jsonb,p_confirm boolean)
returns boolean language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare u portal_private.agent_cp_correction_unsigned_stage_v1%rowtype;s portal_private.agent_cp_correction_signed_stage_v1%rowtype;
begin
 if p_confirm is distinct from true or coalesce(p_signed_sha,'')!~'^[a-f0-9]{64}$' or p_signed is null or octet_length(p_signed) not between 5 and 16777216 or substring(p_signed from 1 for 5)<>convert_to('%PDF-','UTF8') or encode(sha256(p_signed),'hex')<>p_signed_sha then raise exception 'INVALID_AGENT_CP_CORRECTION';end if;
 perform pg_advisory_xact_lock(hashtextextended('RONA_FORMULA_PRICE_PUBLICATION_V1',0));
 select * into u from portal_private.agent_cp_correction_unsigned_stage_v1 where job_key=p_key;
 if not found or u.unsigned_sha256 is distinct from p_unsigned_sha or u.expected_signed_sha256 is distinct from p_signed_sha then raise exception 'AGENT_CP_CORRECTION_UNSIGNED_REQUIRED';end if;
 if not portal_private.agent_cp_qa_valid_v1(p_qa,p_unsigned_sha,p_signed_sha) or p_qa->>'registryNumber' is distinct from u.source_proof->>'registryNumber' then raise exception 'AGENT_CP_CORRECTION_QA_REQUIRED';end if;
 select * into s from portal_private.agent_cp_correction_signed_stage_v1 where job_key=p_key;
 if found then
  if s.signed_sha256=p_signed_sha and s.signed_pdf=p_signed and s.signed_qa=p_qa then return true;end if;
  raise exception 'AGENT_CP_CORRECTION_STAGE_CONFLICT';
 end if;
 if exists(select 1 from portal_private.agent_cp_corrective_revisions_v1 where job_key=p_key) or not portal_private.agent_cp_original_artifact_current_v1(p_key) or not portal_private.agent_cp_job_cooperation_v1(p_key) then raise exception 'AGENT_CP_CORRECTION_SCOPE_REQUIRED';end if;
 insert into portal_private.agent_cp_correction_signed_stage_v1(job_key,signed_sha256,signed_pdf,signed_qa) values(p_key,p_signed_sha,p_signed,p_qa);return true;
end $f$;
revoke all on function portal_private.agent_cp_stage_correction_signed_v1(text,text,text,bytea,jsonb,boolean) from public,anon,authenticated,service_role;

-- Private worker only, same trusted context as existing sign/finalize gates.
-- Approval reference must bind the owner instruction to this job and exact
-- prior/new SHA; source review binds actual native QA and restricted Drive
-- byte/folder/ACL verification. SQL rechecks all hashes/lineage, but does not
-- independently access Word or Drive. No browser/Edge mutation.
create function portal_private.agent_cp_correct_registered_bytes_v1(
 p_key text,p_registry uuid,p_prior_version uuid,p_prior_sha text,
 p_unsigned_sha text,p_unsigned bytea,p_unsigned_proof jsonb,
 p_signed_sha text,p_signed bytea,p_qa jsonb,
 p_folder text,p_drive_file text,p_drive_revision text,p_drive_audit text,
 p_approval text,p_source_review text,p_source_proof jsonb,p_confirm boolean
) returns uuid language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare j portal_private.agent_cp_jobs_v1%rowtype;a portal_private.agent_cp_artifacts_v1%rowtype;p portal_private.agent_cp_policy_v1%rowtype;c portal_private.agent_cp_corrective_revisions_v1%rowtype;v_id uuid:=gen_random_uuid();c_id uuid;u text;v text;
begin
 if p_confirm is distinct from true or coalesce(p_key,'')!~'^[a-f0-9]{64}$' or p_registry is null or p_prior_version is null or coalesce(p_prior_sha,'')!~'^[a-f0-9]{64}$'
 or coalesce(p_unsigned_sha,'')!~'^[a-f0-9]{64}$' or coalesce(p_signed_sha,'')!~'^[a-f0-9]{64}$' or p_prior_sha=p_signed_sha or p_unsigned_sha=p_signed_sha
 or p_unsigned is null or octet_length(p_unsigned) not between 5 and 16777216 or substring(p_unsigned from 1 for 5)<>convert_to('%PDF-','UTF8') or encode(sha256(p_unsigned),'hex')<>p_unsigned_sha
 or p_signed is null or octet_length(p_signed) not between 5 and 16777216 or substring(p_signed from 1 for 5)<>convert_to('%PDF-','UTF8') or encode(sha256(p_signed),'hex')<>p_signed_sha
 or coalesce(p_drive_file,'')!~'^[A-Za-z0-9_-]{10,200}$' or p_folder is null or p_folder<>btrim(p_folder) then raise exception 'INVALID_AGENT_CP_CORRECTION';end if;
 foreach v in array array[p_drive_revision,p_drive_audit,p_approval,p_source_review] loop
  if v is null or v<>btrim(v) or length(v) not between 1 and 500 or v~'[[:cntrl:]]' then raise exception 'INVALID_AGENT_CP_CORRECTION';end if;
 end loop;
 if not exists(select 1 from portal_private.agent_cp_correction_unsigned_stage_v1 u join portal_private.agent_cp_correction_signed_stage_v1 s using(job_key) where u.job_key=p_key and u.registry_id=p_registry and u.prior_version_id=p_prior_version and u.prior_sha256=p_prior_sha and u.unsigned_sha256=p_unsigned_sha and u.unsigned_pdf=p_unsigned and u.unsigned_proof=p_unsigned_proof and u.expected_signed_sha256=p_signed_sha and u.source_proof=p_source_proof and u.owner_approval_reference=p_approval and u.source_review_reference=p_source_review and s.signed_sha256=p_signed_sha and s.signed_pdf=p_signed and s.signed_qa=p_qa) then raise exception 'AGENT_CP_CORRECTION_STAGES_REQUIRED';end if;
 -- Serialize with sale publication and original completion; prevent registry
 -- versions changing between source check and atomic CAS.
 perform pg_advisory_xact_lock(hashtextextended('RONA_FORMULA_PRICE_PUBLICATION_V1',0));
 select * into j from portal_private.agent_cp_jobs_v1 where job_key=p_key for update;
 if not found or j.state<>'READY_REGISTERED' then raise exception 'AGENT_CP_READY_REQUIRED';end if;
 select * into a from portal_private.agent_cp_artifacts_v1 where job_key=p_key;
 if not found or a.registry_id is distinct from p_registry or a.registry_version_id is distinct from p_prior_version or a.pdf_sha256 is distinct from p_prior_sha then raise exception 'AGENT_CP_CORRECTION_PRIOR_MISMATCH';end if;
 select * into c from portal_private.agent_cp_corrective_revisions_v1 where job_key=p_key;
 if found then
  if c.registry_id=p_registry and c.prior_version_id=p_prior_version and c.prior_sha256=p_prior_sha and c.unsigned_sha256=p_unsigned_sha and c.unsigned_pdf=p_unsigned and c.unsigned_proof=p_unsigned_proof and c.pdf_sha256=p_signed_sha and c.pdf=p_signed and c.qa=p_qa and c.drive_folder_id=p_folder and c.drive_file_id=p_drive_file and c.drive_revision_id=p_drive_revision and c.drive_audit_reference=p_drive_audit and c.owner_approval_reference=p_approval and c.source_review_reference=p_source_review and c.source_proof=p_source_proof and portal_private.agent_cp_corrected_artifact_current_v1(p_key) then return c.correction_key;end if;
  raise exception 'AGENT_CP_CORRECTION_CONFLICT';
 end if;
 select * into p from portal_private.agent_cp_policy_v1 where policy_id=j.policy_id and active for share;
 if not found or not portal_private.agent_cp_policy_valid_v1(p.policy,p.standard_version) or p.policy->>'approvedDriveFolderId' is distinct from p_folder or a.drive_folder_id is distinct from p_folder or p_drive_file=a.drive_file_id or j.publication_revision is distinct from (select max(publication_revision) from portal_private.formula_price_publications_v1) or not portal_private.agent_cp_job_cooperation_v1(p_key) then raise exception 'AGENT_CP_CORRECTION_SCOPE_REQUIRED';end if;
 if not portal_private.agent_cp_unsigned_qa_valid_v1(p_unsigned_proof,p.policy#>>'{approvedAssets,masterId}',p.policy#>>'{approvedAssets,masterSha256}',p_unsigned_sha,j.sale_sha256,portal_private.agent_cp_sha_v1(jsonb_build_object('company',j.company,'title',j.recipient_title,'name',j.recipient_name)),a.registry_number) or not portal_private.agent_cp_qa_valid_v1(p_qa,p_unsigned_sha,p_signed_sha) or p_qa->>'registryNumber' is distinct from a.registry_number then raise exception 'AGENT_CP_CORRECTION_QA_REQUIRED';end if;
 lock table portal_private.assistant_document_register_v1,portal_private.assistant_document_versions_v1 in share row exclusive mode;
 lock table portal_private.formula_price_passport_v1,portal_private.formula_price_passport_role_review_v1 in share mode;
 if not portal_private.agent_cp_correction_source_valid_v1(p_source_proof,a.registry_number,j.sale_sha256,portal_private.agent_cp_sha_v1(jsonb_build_object('company',j.company,'title',j.recipient_title,'name',j.recipient_name)),p_unsigned_sha,p_signed_sha) or not portal_private.agent_cp_correction_passport_valid_v1(j.offers->0,p_source_proof) then raise exception 'AGENT_CP_CORRECTION_SOURCE_REQUIRED';end if;
 if not portal_private.agent_cp_original_artifact_current_v1(p_key) then raise exception 'AGENT_CP_CORRECTION_PRIOR_MISMATCH';end if;
 if exists(select 1 from portal_private.assistant_document_register_v1 r where r.drive_file_id=p_drive_file or lower(r.sha256)=p_signed_sha)
 or exists(select 1 from portal_private.assistant_document_versions_v1 vv where vv.drive_file_id=p_drive_file or lower(vv.sha256)=p_signed_sha)
 or exists(select 1 from portal_private.agent_cp_artifacts_v1 x where x.drive_file_id=p_drive_file or x.pdf_sha256=p_signed_sha)
 or exists(select 1 from portal_private.agent_cp_corrective_revisions_v1 x where x.drive_file_id=p_drive_file or x.pdf_sha256=p_signed_sha) then raise exception 'AGENT_CP_CORRECTION_DUPLICATE_SOURCE';end if;
 u:='https://drive.google.com/file/d/'||p_drive_file||'/view';
 -- All three changes occur in a single statement/transaction. Statement
 -- triggers see the committed final projection; no intermediate public row.
 with ver as (
  insert into portal_private.assistant_document_versions_v1(id,document_registry_id,version_number,drive_file_id,drive_url,drive_revision_id,authoritative_filename,sha256,source_ref)
  values(v_id,p_registry,3,p_drive_file,u,p_drive_revision,a.filename,p_signed_sha,'AGENT_PERSONAL_CP_JOB:'||p_key) returning id
 ), reg as (
  update portal_private.assistant_document_register_v1 r set drive_file_id=p_drive_file,drive_url=u,drive_revision_id=p_drive_revision,sha256=p_signed_sha,updated_at=clock_timestamp()
  from ver where r.id=p_registry and lower(r.sha256)=p_prior_sha and r.drive_file_id=a.drive_file_id and r.drive_revision_id=a.drive_revision_id returning r.id
 )
 insert into portal_private.agent_cp_corrective_revisions_v1(job_key,registry_id,prior_version_id,prior_sha256,registry_version_id,registry_number,filename,policy_id,drive_folder_id,drive_file_id,drive_revision_id,drive_audit_reference,owner_approval_reference,source_review_reference,source_proof,unsigned_sha256,unsigned_pdf,unsigned_proof,pdf_sha256,expected_bytes,pdf,qa)
 select p_key,reg.id,p_prior_version,p_prior_sha,v_id,a.registry_number,a.filename,j.policy_id,p_folder,p_drive_file,p_drive_revision,p_drive_audit,p_approval,p_source_review,p_source_proof,p_unsigned_sha,p_unsigned,p_unsigned_proof,p_signed_sha,octet_length(p_signed),p_signed,p_qa from reg returning correction_key into c_id;
 if c_id is null or not portal_private.agent_cp_corrected_artifact_current_v1(p_key) then raise exception 'AGENT_CP_CORRECTION_ATOMIC_VERIFY_FAILED';end if;
 perform portal_private.agent_cp_signal_v1();return c_id;
end $f$;
revoke all on function portal_private.agent_cp_correct_registered_bytes_v1(text,uuid,uuid,text,text,bytea,jsonb,text,bytea,jsonb,text,text,text,text,text,text,jsonb,boolean) from public,anon,authenticated,service_role;

create function portal_private.agent_cp_correct_registered_v1(p_key text,p_registry uuid,p_prior_version uuid,p_prior_sha text,p_signed_sha text,p_folder text,p_drive_file text,p_drive_revision text,p_drive_audit text,p_confirm boolean)
returns uuid language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare u portal_private.agent_cp_correction_unsigned_stage_v1%rowtype;s portal_private.agent_cp_correction_signed_stage_v1%rowtype;
begin
 if p_confirm is distinct from true then raise exception 'INVALID_AGENT_CP_CORRECTION';end if;
 perform pg_advisory_xact_lock(hashtextextended('RONA_FORMULA_PRICE_PUBLICATION_V1',0));
 select * into u from portal_private.agent_cp_correction_unsigned_stage_v1 where job_key=p_key;
 if not found or u.registry_id is distinct from p_registry or u.prior_version_id is distinct from p_prior_version or u.prior_sha256 is distinct from p_prior_sha or u.expected_signed_sha256 is distinct from p_signed_sha then raise exception 'AGENT_CP_CORRECTION_STAGES_REQUIRED';end if;
 select * into s from portal_private.agent_cp_correction_signed_stage_v1 where job_key=p_key;
 if not found or s.signed_sha256 is distinct from p_signed_sha then raise exception 'AGENT_CP_CORRECTION_STAGES_REQUIRED';end if;
 return portal_private.agent_cp_correct_registered_bytes_v1(p_key,p_registry,p_prior_version,p_prior_sha,u.unsigned_sha256,u.unsigned_pdf,u.unsigned_proof,p_signed_sha,s.signed_pdf,s.signed_qa,p_folder,p_drive_file,p_drive_revision,p_drive_audit,u.owner_approval_reference,u.source_review_reference,u.source_proof,true);
end $f$;
revoke all on function portal_private.agent_cp_correct_registered_v1(text,uuid,uuid,text,text,text,text,text,text,boolean) from public,anon,authenticated,service_role;

-- Guard against the ordinary registry version-add path accidentally advancing
-- a completed personal CP without its same-transaction verified correction.
create function portal_private.agent_cp_guard_corrective_version_v1()
returns trigger language plpgsql security definer set search_path=pg_catalog,portal_private as $f$
declare k text;
begin
 if new.version_number<3 then return null;end if;
 select a.job_key into k from portal_private.agent_cp_artifacts_v1 a where a.registry_id=new.document_registry_id;
 if k is not null and (new.version_number<>3 or not exists(select 1 from portal_private.agent_cp_corrective_revisions_v1 c where c.job_key=k and c.registry_version_id=new.id) or not portal_private.agent_cp_corrected_artifact_current_v1(k)) then raise exception 'AGENT_CP_CORRECTION_WORKFLOW_REQUIRED';end if;
 return null;
end $f$;
revoke all on function portal_private.agent_cp_guard_corrective_version_v1() from public,anon,authenticated,service_role;
create constraint trigger agent_cp_guard_corrective_version_v1 after insert on portal_private.assistant_document_versions_v1 deferrable initially deferred for each row execute function portal_private.agent_cp_guard_corrective_version_v1();

-- A standalone metadata replacement of a ready CP also cannot precede/skip
-- the correction transaction. Unrelated registry entries and status changes
-- (including archiving/revocation) are unaffected.
create function portal_private.agent_cp_guard_corrective_register_v1()
returns trigger language plpgsql security definer set search_path=pg_catalog,portal_private as $f$
declare k text;
begin
 if row(old.sha256,old.drive_file_id,old.drive_revision_id,old.drive_url,old.authoritative_filename) is not distinct from row(new.sha256,new.drive_file_id,new.drive_revision_id,new.drive_url,new.authoritative_filename) then return null;end if;
 select a.job_key into k from portal_private.agent_cp_artifacts_v1 a where a.registry_id=new.id;
 -- Original v2 metadata and original finalize may legitimately occur inside
 -- one transaction; its immutable exact original artifact is sufficient only
 -- when no corrective revision exists. A corrupted correction never falls back.
 if k is not null and not (portal_private.agent_cp_corrected_artifact_current_v1(k) or (not exists(select 1 from portal_private.agent_cp_corrective_revisions_v1 c where c.job_key=k) and portal_private.agent_cp_original_artifact_current_v1(k))) then raise exception 'AGENT_CP_CORRECTION_WORKFLOW_REQUIRED';end if;
 return null;
end $f$;
revoke all on function portal_private.agent_cp_guard_corrective_register_v1() from public,anon,authenticated,service_role;
create constraint trigger agent_cp_guard_corrective_register_v1 after update on portal_private.assistant_document_register_v1 deferrable initially deferred for each row execute function portal_private.agent_cp_guard_corrective_register_v1();

CREATE OR REPLACE FUNCTION portal_private.agent_cp_list_v1(p_user uuid, p_auth uuid, p_sid uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'portal_private'
AS $function$
 select case when a.agent is null then null else jsonb_build_object('source','AGENT_CP_LIST_V1','publishedAt',p.published_at,'items',coalesce((select jsonb_agg(jsonb_build_object('key',j.job_key,'offer',j.offers->0,'filename',f.filename,'company',j.company,'title',j.recipient_title,'name',j.recipient_name) order by j.prepared_at desc) from portal_private.agent_cp_jobs_v1 j join lateral portal_private.agent_cp_selected_artifact_v1(j.job_key) f on true where j.agent_person_key=a.agent and j.publication_revision=p.publication_revision),'[]'::jsonb)) end
 from (select portal_private.agent_cp_direct_scope_v1(p_user,p_auth,p_sid) agent) a left join lateral(select publication_revision,published_at from portal_private.formula_price_publications_v1 order by publication_revision desc limit 1) p on true
$function$;
CREATE OR REPLACE FUNCTION portal_private.agent_cp_file_v1(p_user uuid, p_auth uuid, p_sid uuid, p_key text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'portal_private'
AS $function$
 select jsonb_build_object('source','FORMULA_PRICE_PUBLISHED_PASSPORT_V1','filename',f.filename,'sha256',f.pdf_sha256,'expectedBytes',f.expected_bytes,'bytes64',encode(f.pdf,'base64')) from portal_private.agent_cp_jobs_v1 j join lateral portal_private.agent_cp_selected_artifact_v1(j.job_key) f on true where j.job_key=p_key and j.agent_person_key=portal_private.agent_cp_direct_scope_v1(p_user,p_auth,p_sid) and j.publication_revision=(select max(publication_revision) from portal_private.formula_price_publications_v1)
$function$;
CREATE OR REPLACE FUNCTION portal_private.agent_cp_impersonated_list_v1(p_user uuid, p_auth uuid, p_sid uuid, p_imp uuid, p_target uuid, p_effective uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'portal_private'
AS $function$
 select case when a.agent is null then null else jsonb_build_object('source','AGENT_CP_LIST_V1','publishedAt',p.published_at,'items',coalesce((select jsonb_agg(jsonb_build_object('key',j.job_key,'offer',j.offers->0,'filename',f.filename,'company',j.company,'title',j.recipient_title,'name',j.recipient_name) order by j.prepared_at desc) from portal_private.agent_cp_jobs_v1 j join lateral portal_private.agent_cp_selected_artifact_v1(j.job_key) f on true where j.agent_person_key=a.agent and j.publication_revision=p.publication_revision),'[]'::jsonb)) end
 from (select (select agent_person_key from portal_private.agent_cp_impersonation_scope_v1(p_user,p_auth,p_sid,p_imp,p_target,p_effective)) agent) a left join lateral(select publication_revision,published_at from portal_private.formula_price_publications_v1 order by publication_revision desc limit 1) p on true
$function$;
CREATE OR REPLACE FUNCTION portal_private.agent_cp_impersonated_file_v1(p_user uuid, p_auth uuid, p_sid uuid, p_imp uuid, p_target uuid, p_effective uuid, p_key text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'portal_private'
AS $function$
 select jsonb_build_object('source','FORMULA_PRICE_PUBLISHED_PASSPORT_V1','filename',f.filename,'sha256',f.pdf_sha256,'expectedBytes',f.expected_bytes,'bytes64',encode(f.pdf,'base64')) from portal_private.agent_cp_jobs_v1 j join lateral portal_private.agent_cp_selected_artifact_v1(j.job_key) f on true where j.job_key=p_key and j.agent_person_key=(select agent_person_key from portal_private.agent_cp_impersonation_scope_v1(p_user,p_auth,p_sid,p_imp,p_target,p_effective)) and j.publication_revision=(select max(publication_revision) from portal_private.formula_price_publications_v1)
$function$;
CREATE OR REPLACE FUNCTION portal_private.agent_cp_signal_v1()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'portal_private', 'public'
AS $function$
declare fresh text;prior text;
begin
 select fingerprint into prior from portal_private.agent_cp_signal_state_v1 where singleton for update;
 select portal_private.agent_cp_sha_v1(coalesce(jsonb_agg(jsonb_build_array(j.job_key,a.pdf_sha256) order by j.job_key),'[]'::jsonb)) into fresh from portal_private.agent_cp_jobs_v1 j join lateral portal_private.agent_cp_selected_artifact_v1(j.job_key) a on true where j.publication_revision=(select max(publication_revision) from portal_private.formula_price_publications_v1);
 if fresh is distinct from prior then update portal_private.agent_cp_signal_state_v1 set fingerprint=fresh where singleton;update public.rona_admin_operations_invalidation_v1 set version=version+1,updated_at=clock_timestamp() where domain='AGENT_CP';end if;
end $function$;
commit;
