begin;
-- Owner-supervised retirement of precisely two already-issued test CPs. No
-- job, source offer, original/corrected bytes, registry version or role is
-- mutated. Only append private audit and archive the two active register rows.
create table portal_private.agent_cp_test_retirements_v1(
 job_key text primary key references portal_private.agent_cp_jobs_v1(job_key) on delete restrict,
 registry_id uuid not null unique references portal_private.assistant_document_register_v1(id) on delete restrict,
 registry_version_id uuid not null unique references portal_private.assistant_document_versions_v1(id) on delete restrict,
 pdf_sha256 text not null check(pdf_sha256~'^[a-f0-9]{64}$'),
 drive_file_id text not null,drive_revision_id text not null,
 batch_sha256 text not null check(batch_sha256~'^[a-f0-9]{64}$'),
 owner_approval_reference text not null check(length(btrim(owner_approval_reference)) between 1 and 500),
 reason text not null default 'OWNER_CONFIRMED_TEST_ISSUANCE' check(reason='OWNER_CONFIRMED_TEST_ISSUANCE'),
 retired_at timestamptz not null default clock_timestamp(),actor_database_role text not null default current_user
);
alter table portal_private.agent_cp_test_retirements_v1 enable row level security;
revoke all on portal_private.agent_cp_test_retirements_v1 from public,anon,authenticated,service_role;
create trigger agent_cp_test_retirement_immutable_v1 before update or delete on portal_private.agent_cp_test_retirements_v1 for each row execute function portal_private.agent_cp_immutable_v1();

-- Archive status already excludes every valid lineage; the immutable ledger
-- also prevents an accidentally restored register status from exposing bytes.
create or replace function portal_private.agent_cp_selected_artifact_v1(p_key text)
returns table(filename text,pdf_sha256 text,expected_bytes integer,pdf bytea)
language sql stable security definer set search_path=pg_catalog,portal_private as $f$
 select c.filename,c.pdf_sha256,c.expected_bytes,c.pdf from portal_private.agent_cp_corrective_revisions_v2 c where c.job_key=p_key and not exists(select 1 from portal_private.agent_cp_test_retirements_v1 t where t.job_key=p_key) and portal_private.agent_cp_second_corrected_artifact_current_v1(p_key)
 union all
 select c.filename,c.pdf_sha256,c.expected_bytes,c.pdf from portal_private.agent_cp_corrective_revisions_v1 c where c.job_key=p_key and not exists(select 1 from portal_private.agent_cp_test_retirements_v1 t where t.job_key=p_key) and not exists(select 1 from portal_private.agent_cp_corrective_revisions_v2 d where d.job_key=p_key) and portal_private.agent_cp_corrected_artifact_current_v1(p_key)
 union all
 select a.filename,a.pdf_sha256,a.expected_bytes,a.pdf from portal_private.agent_cp_artifacts_v1 a where a.job_key=p_key and not exists(select 1 from portal_private.agent_cp_test_retirements_v1 t where t.job_key=p_key) and not exists(select 1 from portal_private.agent_cp_corrective_revisions_v1 c where c.job_key=p_key) and not exists(select 1 from portal_private.agent_cp_corrective_revisions_v2 d where d.job_key=p_key) and portal_private.agent_cp_original_artifact_current_v1(p_key)
$f$;
revoke all on function portal_private.agent_cp_selected_artifact_v1(text) from public,anon,authenticated,service_role;

create function portal_private.agent_cp_test_retired_registry_guard_v1()
returns trigger language plpgsql security definer set search_path=pg_catalog,portal_private as $f$
begin
 if new.status<>'ARCHIVED' and exists(select 1 from portal_private.agent_cp_test_retirements_v1 t where t.registry_id=new.id) then raise exception 'AGENT_CP_TEST_ISSUANCE_RETIRED';end if;
 return new;
end $f$;
revoke all on function portal_private.agent_cp_test_retired_registry_guard_v1() from public,anon,authenticated,service_role;
create trigger agent_cp_test_retired_registry_guard_v1 before update of status on portal_private.assistant_document_register_v1 for each row execute function portal_private.agent_cp_test_retired_registry_guard_v1();

-- Trusted owner worker only. Exactly two distinct, current CAS targets in one
-- transaction. No generic registry mutation, no browser/Edge endpoint, no
-- wildcard, and never an agent-controlled approval. The caller must retain
-- direct owner confirmation identifying the two exact test issuances.
create function portal_private.agent_cp_retire_test_issuances_v1(p_targets jsonb,p_approval text,p_confirm boolean)
returns jsonb language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare targets jsonb; x jsonb; batch text; j portal_private.agent_cp_jobs_v1%rowtype;
 a portal_private.agent_cp_artifacts_v1%rowtype; r portal_private.assistant_document_register_v1%rowtype;
 v portal_private.assistant_document_versions_v1%rowtype; prior portal_private.agent_cp_test_retirements_v1%rowtype; n integer;
begin
 if p_confirm is distinct from true or p_approval is null or p_approval<>btrim(p_approval) or length(p_approval) not between 1 and 500 or p_approval~'[[:cntrl:]]' or jsonb_typeof(p_targets) is distinct from 'array' or jsonb_array_length(p_targets)<>2 then raise exception 'AGENT_CP_TEST_RETIREMENT_INVALID';end if;
 for x in select value from jsonb_array_elements(p_targets) loop
  if jsonb_typeof(x) is distinct from 'object' or (select count(*) from jsonb_object_keys(x))<>4 or not(x ?& array['jobKey','registryId','registryVersionId','sha256'])
  or exists(select 1 from jsonb_each(x) kv where jsonb_typeof(kv.value) is distinct from 'string')
  or coalesce(x->>'jobKey','')!~'^[a-f0-9]{64}$' or coalesce(x->>'sha256','')!~'^[a-f0-9]{64}$'
  or coalesce(x->>'registryId','')!~'^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' or coalesce(x->>'registryVersionId','')!~'^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' then raise exception 'AGENT_CP_TEST_RETIREMENT_INVALID';end if;
 end loop;
 if (select count(distinct value->>'jobKey') from jsonb_array_elements(p_targets))<>2 or (select count(distinct value->>'registryId') from jsonb_array_elements(p_targets))<>2 then raise exception 'AGENT_CP_TEST_RETIREMENT_INVALID';end if;
 select jsonb_agg(value order by value->>'jobKey') into targets from jsonb_array_elements(p_targets);
 batch:=portal_private.agent_cp_sha_v1(jsonb_build_object('targets',targets,'approval',p_approval,'reason','OWNER_CONFIRMED_TEST_ISSUANCE'));
 perform pg_advisory_xact_lock(hashtextextended('RONA_FORMULA_PRICE_PUBLICATION_V1',0));
 -- Lock registry lineage consistently with current CP correction, also against
 -- independent connector registry writes. No job or version update is allowed.
 lock table portal_private.assistant_document_register_v1,portal_private.assistant_document_versions_v1 in share row exclusive mode;
 select count(*) into n from portal_private.agent_cp_test_retirements_v1 t where t.job_key in(select value->>'jobKey' from jsonb_array_elements(targets));
 -- This supervised capability is single-use: one exact owner-approved
 -- batch of two only, followed solely by exact idempotent replays.
 if n not in (0,2) or (select count(*) from portal_private.agent_cp_test_retirements_v1)<>n then raise exception 'AGENT_CP_TEST_RETIREMENT_CONFLICT';end if;
 for x in select value from jsonb_array_elements(targets) loop
  select * into j from portal_private.agent_cp_jobs_v1 where job_key=x->>'jobKey' for update;
  if not found or j.state<>'READY_REGISTERED' then raise exception 'AGENT_CP_TEST_RETIREMENT_SCOPE';end if;
  select * into a from portal_private.agent_cp_artifacts_v1 where job_key=j.job_key;
  if not found or a.registry_id is distinct from (x->>'registryId')::uuid then raise exception 'AGENT_CP_TEST_RETIREMENT_CAS';end if;
  select * into r from portal_private.assistant_document_register_v1 where id=a.registry_id for update;
  select * into v from portal_private.assistant_document_versions_v1 where id=(x->>'registryVersionId')::uuid and document_registry_id=a.registry_id;
  if not found or v.version_number is distinct from (select max(vv.version_number) from portal_private.assistant_document_versions_v1 vv where vv.document_registry_id=a.registry_id)
  or r.registry_number is distinct from a.registry_number or r.document_type is distinct from 'COMMERCIAL_PROPOSAL / RONA_TRADE / AGENT' or r.mime_type is distinct from 'application/pdf'
  or r.sha256 is distinct from x->>'sha256' or v.sha256 is distinct from x->>'sha256'
  or r.drive_file_id is null or r.drive_revision_id is null or r.drive_file_id is distinct from v.drive_file_id or r.drive_revision_id is distinct from v.drive_revision_id
  or r.authoritative_filename is distinct from v.authoritative_filename or r.authoritative_filename is distinct from a.filename
  or v.source_ref is distinct from 'AGENT_PERSONAL_CP_JOB:'||j.job_key then raise exception 'AGENT_CP_TEST_RETIREMENT_CAS';end if;
  if n=2 then
   select * into prior from portal_private.agent_cp_test_retirements_v1 where job_key=j.job_key;
   if not found or prior.batch_sha256 is distinct from batch or prior.owner_approval_reference is distinct from p_approval or prior.registry_id is distinct from a.registry_id or prior.registry_version_id is distinct from v.id or prior.pdf_sha256 is distinct from v.sha256 or prior.drive_file_id is distinct from v.drive_file_id or prior.drive_revision_id is distinct from v.drive_revision_id or r.status is distinct from 'ARCHIVED' or exists(select 1 from portal_private.agent_cp_selected_artifact_v1(j.job_key)) then raise exception 'AGENT_CP_TEST_RETIREMENT_CONFLICT';end if;
  else
   if r.status is distinct from 'REGISTERED' or (select count(*) from portal_private.agent_cp_selected_artifact_v1(j.job_key) s where s.pdf_sha256=v.sha256)<>1 then raise exception 'AGENT_CP_TEST_RETIREMENT_CAS';end if;
   insert into portal_private.agent_cp_test_retirements_v1(job_key,registry_id,registry_version_id,pdf_sha256,drive_file_id,drive_revision_id,batch_sha256,owner_approval_reference)
   values(j.job_key,a.registry_id,v.id,v.sha256,v.drive_file_id,v.drive_revision_id,batch,p_approval);
  end if;
 end loop;
 if n=0 then
  -- Apply both row metadata changes in one statement so existing registry
  -- statement-level CP invalidation observes the complete atomic retirement.
  update portal_private.assistant_document_register_v1 reg set status='ARCHIVED',updated_at=clock_timestamp()
  from portal_private.agent_cp_test_retirements_v1 t where t.batch_sha256=batch and reg.id=t.registry_id and reg.status='REGISTERED'
   and reg.sha256=t.pdf_sha256 and reg.drive_file_id=t.drive_file_id and reg.drive_revision_id=t.drive_revision_id;
  get diagnostics n = row_count;
  if n<>2 or exists(select 1 from portal_private.agent_cp_test_retirements_v1 t join lateral portal_private.agent_cp_selected_artifact_v1(t.job_key) s on true where t.batch_sha256=batch) then raise exception 'AGENT_CP_TEST_RETIREMENT_VERIFY_FAILED';end if;
  perform portal_private.agent_cp_signal_v1();
  n:=0;
 end if;
 return jsonb_build_object('status','ARCHIVED_TEST_ISSUANCES','count',2,'batchSha256',batch,'idempotentReplay',n=2);
end $f$;
revoke all on function portal_private.agent_cp_retire_test_issuances_v1(jsonb,text,boolean) from public,anon,authenticated,service_role;
commit;
