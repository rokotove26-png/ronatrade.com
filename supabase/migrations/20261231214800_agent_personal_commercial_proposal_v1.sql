begin;
-- Technical event token only; no draft/CP/agent identities or content. Existing
-- publication marker remains unchanged, and Client does not subscribe to CP.
alter table public.rona_admin_operations_invalidation_v1 drop constraint rona_admin_operations_invalidation_v1_domain_check;
alter table public.rona_admin_operations_invalidation_v1 add constraint rona_admin_operations_invalidation_v1_domain_check check(domain in ('OPERATIONS','DEALS','DOCUMENTS','FINANCE','RAIL','REGISTRY','PRICES','PRICE_PUBLICATIONS','PRICE_PUBLICATION_ASSETS','AGENT_CP'));
insert into public.rona_admin_operations_invalidation_v1(domain,version,updated_at) values('AGENT_CP',1,clock_timestamp()) on conflict(domain) do nothing;
-- Candidate only: deploy together with a proven private renderer/registry worker.
-- No data seed, role grants, asset bytes, Drive identifiers, or historical backfill.
create function portal_private.agent_cp_canonical_json_v1(v jsonb) returns text
language sql immutable security invoker set search_path=pg_catalog,portal_private as $f$
 select case jsonb_typeof(v)
 when 'object' then '{'||coalesce((select string_agg(to_jsonb(k)::text||':'||portal_private.agent_cp_canonical_json_v1(x),',' order by k collate "C") from jsonb_each(v) e(k,x)),'')||'}'
 when 'array' then '['||coalesce((select string_agg(portal_private.agent_cp_canonical_json_v1(x),',' order by n) from jsonb_array_elements(v) with ordinality e(x,n)),'')||']'
 else v::text end
$f$;
revoke all on function portal_private.agent_cp_canonical_json_v1(jsonb) from public,anon,authenticated,service_role;
create function portal_private.agent_cp_sha_v1(v jsonb) returns text language sql immutable security invoker set search_path=pg_catalog,portal_private as $f$
 select encode(sha256(convert_to(portal_private.agent_cp_canonical_json_v1(v),'UTF8')),'hex')
$f$;
revoke all on function portal_private.agent_cp_sha_v1(jsonb) from public,anon,authenticated,service_role;
create table portal_private.agent_cp_policy_v1(
 policy_id uuid primary key default gen_random_uuid(), standard_version integer not null check(standard_version>0), policy jsonb not null,
 approved_at timestamptz not null default clock_timestamp(), approval_reference text not null check(length(btrim(approval_reference)) between 1 and 500),
 actor_database_role text not null default current_user, active boolean not null default true
);
create unique index agent_cp_policy_one_active_v1 on portal_private.agent_cp_policy_v1(active) where active;
alter table portal_private.agent_cp_policy_v1 enable row level security;
revoke all on portal_private.agent_cp_policy_v1 from public,anon,authenticated,service_role;
-- Private operator explicitly confirms the exact approved folder and actual
-- immutable master digest. Existing canonical standard/asset rows are checked
-- independently. No package or user-facing endpoint contains folder/asset IDs.
create function portal_private.agent_cp_policy_valid_v1(p jsonb,p_version integer) returns boolean language plpgsql stable security definer set search_path=pg_catalog,portal_private as $f$
declare a jsonb; st jsonb; st_version integer; k text; key_name text; expected text; n int;
begin
 if jsonb_typeof(p) is distinct from 'object' or (select count(*) from jsonb_object_keys(p))<>2 or not(p ?& array['approvedDriveFolderId','approvedAssets']) or (p->>'approvedDriveFolderId') is null or (p->>'approvedDriveFolderId')!~'^[A-Za-z0-9_-]{10,200}$' then return false;end if;
 a:=p->'approvedAssets';if jsonb_typeof(a) is distinct from 'object' or (select count(*) from jsonb_object_keys(a))<>7 or not(a ?& array['standardId','masterId','masterSha256','letterheadSha256','signatureSha256','sealSha256','approved']) or a->>'masterId' is distinct from 'RONA-DOC-2026-000081' or a->'approved' is distinct from 'true'::jsonb or a->>'standardId' is distinct from ('RONA-DOC-STANDARD:'||p_version::text) then return false;end if;
 foreach k in array array['masterSha256','letterheadSha256','signatureSha256','sealSha256'] loop if coalesce(a->>k,'')!~'^[a-f0-9]{64}$' then return false;end if;end loop;
 select rules,version into st,st_version from portal_private.owner_canonical_document_standards where standard_key='RONA-DOC-STANDARD' and status='ACTIVE' order by version desc limit 1;
 -- Active corporate standard defines layout and assets. The separately
 -- owner-approved specific master ID/hash is pinned in the private policy,
 -- not invented as a property of the general document standard.
 if st is null or st_version is distinct from p_version then return false;end if;
 foreach k in array array['letterhead','signature','seal'] loop
  expected:=a->>(k||'Sha256');key_name:='RONA-CANONICAL-'||upper(k);
  if st->k->>'sha256' is distinct from expected then return false;end if;
  select count(*) into n from portal_private.owner_canonical_document_assets x where x.asset_key=key_name and x.status='ACTIVE' and x.owner_approved_at is not null and x.sha256=expected and encode(sha256(x.content),'hex')=expected;
  if n<>1 then return false;end if;
 end loop;
 return true;
end $f$;
revoke all on function portal_private.agent_cp_policy_valid_v1(jsonb,integer) from public,anon,authenticated,service_role;
create function portal_private.agent_cp_set_policy_v1(p_confirm boolean,p_policy jsonb,p_version integer,p_approval text) returns uuid language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare id uuid; prior portal_private.agent_cp_policy_v1%rowtype;
begin
 if p_confirm is distinct from true or p_approval is null or p_approval<>btrim(p_approval) or length(p_approval) not between 1 and 500 or not portal_private.agent_cp_policy_valid_v1(p_policy,p_version) then raise exception 'AGENT_CP_CANONICAL_POLICY_REQUIRED';end if;
 perform pg_advisory_xact_lock(hashtextextended('RONA_FORMULA_PRICE_PUBLICATION_V1',0));
 select * into prior from portal_private.agent_cp_policy_v1 where active for update;
 if found and prior.policy=p_policy and prior.standard_version=p_version then return prior.policy_id;end if;
 update portal_private.agent_cp_policy_v1 set active=false where active;
 insert into portal_private.agent_cp_policy_v1(standard_version,policy,approval_reference) values(p_version,p_policy,p_approval) returning policy_id into id;perform portal_private.agent_cp_signal_v1();return id;
end $f$;
revoke all on function portal_private.agent_cp_set_policy_v1(boolean,jsonb,integer,text) from public,anon,authenticated,service_role;
create table portal_private.agent_cp_jobs_v1(
 job_key text primary key check(job_key~'^[a-f0-9]{64}$'),source_fingerprint text not null check(source_fingerprint~'^[a-f0-9]{64}$'),
 agent_person_key uuid not null references portal_private.agent_persons(id),actor_user_key uuid not null,publication_revision bigint not null references portal_private.formula_price_publications_v1(publication_revision),company text not null,recipient_title text not null,recipient_name text not null,product text not null check(length(product) between 1 and 240),sale_sha256 text not null check(sale_sha256~'^[a-f0-9]{64}$'),offers jsonb not null check(jsonb_typeof(offers)='array' and jsonb_array_length(offers)>0),valid_until date not null,
 policy_id uuid not null references portal_private.agent_cp_policy_v1(policy_id) on delete restrict,
 state text not null default 'PENDING' check(state in ('PENDING','PROCESSING','READY_REGISTERED')),
 approval_reference text not null check(length(btrim(approval_reference)) between 1 and 500),actor_database_role text not null default current_user,prepared_at timestamptz not null default clock_timestamp(),
 lease_token uuid,lease_until timestamptz,worker_ref text,attempt_count integer not null default 0 check(attempt_count>=0),
 check((state='PROCESSING' and lease_token is not null and lease_until is not null and worker_ref is not null) or (state<>'PROCESSING' and lease_token is null and lease_until is null and worker_ref is null)),
 check(portal_private.agent_cp_sha_v1(offers)=sale_sha256),check(jsonb_array_length(offers)=1)
);
alter table portal_private.agent_cp_jobs_v1 enable row level security;revoke all on portal_private.agent_cp_jobs_v1 from public,anon,authenticated,service_role;

create table portal_private.agent_cp_request_replays_v1(agent_person_key uuid not null,request_id uuid not null,job_key text not null references portal_private.agent_cp_jobs_v1(job_key),primary key(agent_person_key,request_id));
alter table portal_private.agent_cp_request_replays_v1 enable row level security; revoke all on portal_private.agent_cp_request_replays_v1 from public,anon,authenticated,service_role;
-- Restore direct current session in DB; an effective administrative preview
-- never reaches this function from HTTP. Resolve actual actor and card again.
create function portal_private.agent_cp_direct_scope_v1(p_user uuid,p_auth uuid,p_sid uuid) returns uuid language sql stable security definer set search_path=pg_catalog,portal_private as $f$
 select ac.agent_person_key from portal_private.resolve_portal_auth(p_auth,p_sid) z
 join auth.sessions s on s.id=p_sid and s.user_id=p_auth and (s.not_after is null or s.not_after>now())
 cross join lateral portal_private.risk_monitor_agent_card_scope_v7(p_user,null,false) a
 join portal_private.agent_card_profiles_v1 ac on ac.id=a.agent_card_id
 where z.portal_user_id=p_user and z.session_allowed and 'AGENT'=any(z.roles::text[]) and not portal_private.risk_monitor_agent_suspended_v1(a.agent_card_id)
$f$;
revoke all on function portal_private.agent_cp_direct_scope_v1(uuid,uuid,uuid) from public,anon,authenticated,service_role;
-- Exact explicit price selection; incoming offer is only a comparison
-- selector, never the source of a commercial term or amount.
create function portal_private.agent_cp_request_v1(p_user uuid,p_auth uuid,p_sid uuid,p_request uuid,p_published timestamptz,p_selector jsonb,p_company text,p_title text,p_name text) returns jsonb language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare agent uuid;pub portal_private.formula_price_publications_v1%rowtype;pol portal_private.agent_cp_policy_v1%rowtype;offer jsonb;k text;old_key text;ev uuid;event_name text;tid text;
begin
 agent:=portal_private.agent_cp_direct_scope_v1(p_user,p_auth,p_sid);if agent is null then raise exception 'AGENT_CP_SCOPE_DENIED';end if;
 if p_request is null or p_company is null or p_title is null or p_name is null or p_company<>btrim(p_company) or p_title<>btrim(p_title) or p_name<>btrim(p_name) or length(p_company) not between 2 and 180 or length(p_title) not between 2 and 100 or length(p_name) not between 2 and 140 or p_company~'[[:cntrl:]<>]' or p_title~'[[:cntrl:]<>]' or p_name~'[[:cntrl:]<>]' then raise exception 'AGENT_CP_INVALID_INPUT';end if;
 perform pg_advisory_xact_lock(hashtextextended('RONA_FORMULA_PRICE_PUBLICATION_V1',0));
 if agent is distinct from portal_private.agent_cp_direct_scope_v1(p_user,p_auth,p_sid) then raise exception 'AGENT_CP_SCOPE_DENIED';end if;
 select * into pub from portal_private.formula_price_publications_v1 order by publication_revision desc limit 1;
 if not found or p_published is distinct from pub.published_at or not('AGENT'=any(pub.audience)) then raise exception 'AGENT_CP_STALE_PUBLICATION';end if;
 select portal_private.formula_price_sale_projection_v1(x) into offer from jsonb_array_elements(pub.items) x where portal_private.formula_price_sale_projection_v1(x)=p_selector and (x->>'validFrom')::date<=(now() at time zone 'Asia/Bishkek')::date and (x->>'validTo')::date>=(now() at time zone 'Asia/Bishkek')::date;
 if offer is null then raise exception 'AGENT_CP_OFFER_UNAVAILABLE';end if;
 select * into pol from portal_private.agent_cp_policy_v1 where active for share;if not found or not portal_private.agent_cp_policy_valid_v1(pol.policy,pol.standard_version) then raise exception 'AGENT_CP_CANONICAL_POLICY_REQUIRED';end if;
 k:=portal_private.agent_cp_sha_v1(jsonb_build_object('kind','AGENT_CP_PERSONAL_REQUEST_V1','agent',agent,'publication',pub.publication_revision,'offer',offer,'company',p_company,'title',p_title,'name',p_name));
 select job_key into old_key from portal_private.agent_cp_request_replays_v1 r where r.agent_person_key=agent and r.request_id=p_request;
 if old_key is not null and old_key<>k then raise exception 'AGENT_CP_IDEMPOTENCY_CONFLICT';end if;
 -- A later policy change must not silently reuse the same request with
 -- different master/unsigned bytes or allocate a duplicate registry number.
 if exists(select 1 from portal_private.agent_cp_jobs_v1 where job_key=k and policy_id is distinct from pol.policy_id) then raise exception 'AGENT_CP_CANONICAL_POLICY_REQUIRED';end if;
 if not exists(select 1 from portal_private.agent_cp_jobs_v1 where job_key=k) then
 insert into portal_private.agent_cp_jobs_v1(job_key,source_fingerprint,agent_person_key,actor_user_key,publication_revision,company,recipient_title,recipient_name,product,sale_sha256,offers,valid_until,policy_id,approval_reference)
 values(k,pub.fingerprint,agent,p_user,pub.publication_revision,p_company,p_title,p_name,offer->>'product',portal_private.agent_cp_sha_v1(jsonb_build_array(offer)),jsonb_build_array(offer),(offer->>'validTo')::date,pol.policy_id,'EXPLICIT_AGENT_REQUEST');
 -- Existing event outbox carries an opaque request reference only. Existing
 -- staff routing is explicitly specialized below; no external dispatch.
 event_name:='PORTAL-EVT-'||replace(gen_random_uuid()::text,'-','');
 insert into portal_private.portal_reverse_events(event_id,idempotency_key,actor_user_id,actor_auth_user_id,actor_role,agent_person_key,event_type,authority_domain,authority_target_type,authority_target_id,payload,processing_state,acknowledgement_state,request_id,correlation_id,source_version,source_timestamp,authority_state,lifecycle_state)
 values(event_name,'AGENT-CP-'||k,p_user,p_auth,'AGENT',agent,'AGENT_PERSONAL_CP_REQUEST','AGENT_COMMERCIAL_PROPOSAL','COMMERCIAL_PROPOSAL',k,jsonb_build_object('requestKey',k),'RECEIVED','PENDING',p_request,p_request,'AGENT_PERSONAL_CP_REQUEST_V1',now(),'SOURCE_RECEIVED','ACTIVE') returning id into ev;
 -- Assistant's established staff-task inbox (not a fabricated model identity).
 -- Both tasks refer to ONE job; only trusted worker lease can issue the file.
 tid:='TASK-AGENT-CP-ASST-'||k;
 insert into portal_private.staff_tasks(task_id,title,description,status,priority,authority_domain,assigned_functional_role,source_type,source_object_id,source_version,qa_only,created_by)
 values(tid,'Подготовка адресного коммерческого предложения','Единая задача КП: '||k,'NEW','NORMAL','AGENT_COMMERCIAL_PROPOSAL','ASSISTANT','AGENT_PERSONAL_CP_REQUEST',k,'AGENT_PERSONAL_CP_REQUEST_V1',false,p_user);
 end if;
 insert into portal_private.agent_cp_request_replays_v1 values(agent,p_request,k) on conflict do nothing;
 return jsonb_build_object('source','AGENT_CP_REQUEST_V1','key',k,'state','ACCEPTED');
end $f$;
revoke all on function portal_private.agent_cp_request_v1(uuid,uuid,uuid,uuid,timestamptz,jsonb,text,text,text) from public,anon,authenticated,service_role;
-- Preserve deployed routing verbatim: production has evolved since the
-- historical checked-in definition. Insert only one explicit new case and
-- abort on a changed/unsupported function shape rather than replacing others.
do $routing$
declare prior text;patched text;
begin
 select pg_get_functiondef('portal_private.staff_role_for_reverse_event(text)'::regprocedure) into prior;
 if prior is null or position('AGENT_PERSONAL_CP_REQUEST' in prior)>0 or (select count(*) from regexp_matches(prior,'select[[:space:]]+case[[:space:]]+','gi'))<>1 then raise exception 'AGENT_CP_EXISTING_ROUTER_SHAPE_UNAVAILABLE';end if;
 patched:=regexp_replace(prior,'(select[[:space:]]+case[[:space:]]+)','\1when $1 = ''AGENT_PERSONAL_CP_REQUEST'' then ''COMMERCIAL_DIRECTOR''::portal_private.staff_functional_role_enum'||E'\n    ','i');
 if patched=prior then raise exception 'AGENT_CP_EXISTING_ROUTER_NOT_PATCHED';end if;
 execute patched;
 if portal_private.staff_role_for_reverse_event('AGENT_PERSONAL_CP_REQUEST')::text is distinct from 'COMMERCIAL_DIRECTOR' then raise exception 'AGENT_CP_ROUTER_NOT_COMMERCIAL';end if;
end $routing$;
create function portal_private.agent_cp_claim_v1(p_key text,p_worker text) returns jsonb language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare j portal_private.agent_cp_jobs_v1%rowtype;p portal_private.agent_cp_policy_v1%rowtype;s record;
begin
 if coalesce(p_key,'')!~'^[a-f0-9]{64}$' or p_worker is null or length(btrim(p_worker)) not between 1 and 200 then raise exception 'INVALID_AGENT_CP_CLAIM';end if;
 perform pg_advisory_xact_lock(hashtextextended('RONA_FORMULA_PRICE_PUBLICATION_V1',0));
 select * into j from portal_private.agent_cp_jobs_v1 where job_key=p_key for update;if not found or j.state='READY_REGISTERED' or (j.state='PROCESSING' and j.lease_until>clock_timestamp()) then raise exception 'AGENT_CP_JOB_NOT_CLAIMABLE';end if;
 select fingerprint into s from portal_private.formula_price_publications_v1 order by publication_revision desc limit 1;if s.fingerprint is distinct from j.source_fingerprint or j.valid_until<(now() at time zone 'Asia/Bishkek')::date then raise exception 'AGENT_CP_STALE_PREPARATION';end if;
 if not portal_private.agent_cp_job_cooperation_v1(p_key) then raise exception 'AGENT_CP_SCOPE_DENIED';end if;
 select * into p from portal_private.agent_cp_policy_v1 where policy_id=j.policy_id and active for share;if not found or not portal_private.agent_cp_policy_valid_v1(p.policy,p.standard_version) then raise exception 'AGENT_CP_CANONICAL_POLICY_REQUIRED';end if;
 update portal_private.agent_cp_jobs_v1 set state='PROCESSING',lease_token=gen_random_uuid(),lease_until=clock_timestamp()+interval '20 minutes',worker_ref=p_worker,attempt_count=attempt_count+1 where job_key=p_key returning * into j;
 return jsonb_build_object('jobKey',j.job_key,'sourceFingerprint',j.source_fingerprint,'product',j.product,'saleSha256',j.sale_sha256,'offers',j.offers,'validUntil',j.valid_until,'masterId',p.policy#>>'{approvedAssets,masterId}','recipient',jsonb_build_object('company',j.company,'title',j.recipient_title,'name',j.recipient_name),'policy',p.policy,'leaseToken',j.lease_token);
end $f$;
revoke all on function portal_private.agent_cp_claim_v1(text,text) from public,anon,authenticated,service_role;
-- Worker can continue only the exact current job under its unexpired lease.
-- Re-resolve the original Agent binding and suspension (not a browser input).
create function portal_private.agent_cp_job_cooperation_v1(p_job text) returns boolean language sql stable security definer set search_path=pg_catalog,portal_private as $f$
 select exists(select 1 from portal_private.agent_cp_jobs_v1 j cross join lateral portal_private.risk_monitor_agent_card_scope_v7(j.actor_user_key,j.agent_person_key,false) sc join portal_private.agent_card_profiles_v1 ac on ac.id=sc.agent_card_id and ac.agent_person_key=j.agent_person_key where j.job_key=p_job and not portal_private.risk_monitor_agent_suspended_v1(sc.agent_card_id))
$f$;
revoke all on function portal_private.agent_cp_job_cooperation_v1(text) from public,anon,authenticated,service_role;
create function portal_private.agent_cp_live_lease_v1(p_key text,p_lease uuid) returns portal_private.agent_cp_jobs_v1 language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare j portal_private.agent_cp_jobs_v1%rowtype;
begin
 perform pg_advisory_xact_lock(hashtextextended('RONA_FORMULA_PRICE_PUBLICATION_V1',0));
 select * into j from portal_private.agent_cp_jobs_v1 where job_key=p_key for update;
 if not found or p_lease is null or j.state<>'PROCESSING' or j.lease_token is distinct from p_lease or j.lease_until<=clock_timestamp() or j.publication_revision is distinct from (select max(publication_revision) from portal_private.formula_price_publications_v1) or j.source_fingerprint is distinct from (select fingerprint from portal_private.formula_price_publications_v1 where publication_revision=j.publication_revision) or j.valid_until<(now() at time zone 'Asia/Bishkek')::date then raise exception 'AGENT_CP_STALE_PREPARATION';end if;
 if not portal_private.agent_cp_job_cooperation_v1(p_key) then raise exception 'AGENT_CP_SCOPE_DENIED';end if;
 if not exists(select 1 from portal_private.agent_cp_policy_v1 p where p.policy_id=j.policy_id and p.active and portal_private.agent_cp_policy_valid_v1(p.policy,p.standard_version)) then raise exception 'AGENT_CP_CANONICAL_POLICY_REQUIRED';end if;
 return j;
end $f$;
revoke all on function portal_private.agent_cp_live_lease_v1(text,uuid) from public,anon,authenticated,service_role;
-- Do not allocate a number here. The existing Assistant registry API reserves
-- version 1 with deterministic idempotency key and pending source. Discovery
-- by lineage protects against a crash between registry creation and binding.
create function portal_private.agent_cp_registry_candidates_v1(p_job text) returns table(registry_id uuid) language sql stable security invoker set search_path=pg_catalog,portal_private as $f$
 select r.id from portal_private.assistant_document_register_v1 r where r.source_ref in ('AGENT_PERSONAL_CP_PENDING:'||p_job,'AGENT_PERSONAL_CP_JOB:'||p_job) or exists(select 1 from portal_private.assistant_document_versions_v1 v where v.document_registry_id=r.id and v.source_ref in ('AGENT_PERSONAL_CP_PENDING:'||p_job,'AGENT_PERSONAL_CP_JOB:'||p_job))
$f$;
revoke all on function portal_private.agent_cp_registry_candidates_v1(text) from public,anon,authenticated,service_role;
create function portal_private.agent_cp_reservation_source_v1(p_job text,p_registry uuid,p_pending_only boolean) returns table(registry_id uuid,reserved_version_id uuid,registry_number text) language sql stable security invoker set search_path=pg_catalog,portal_private as $f$
 select r.id,v.id,r.registry_number from portal_private.assistant_document_register_v1 r join portal_private.assistant_document_versions_v1 v on v.document_registry_id=r.id and v.version_number=1
 where r.id=p_registry and r.status='REGISTERED' and r.document_type='COMMERCIAL_PROPOSAL / RONA_TRADE / AGENT' and r.mime_type='application/pdf' and r.registry_number~'^RONA-DOC-[0-9]{4}-[0-9]{6}$'
 and v.source_ref='AGENT_PERSONAL_CP_PENDING:'||p_job and nullif(btrim(v.sha256),'') is null and nullif(btrim(v.drive_file_id),'') is null and nullif(btrim(v.drive_revision_id),'') is null and nullif(btrim(to_jsonb(v)->>'drive_url'),'') is null
 and r.source_ref in ('AGENT_PERSONAL_CP_PENDING:'||p_job,'AGENT_PERSONAL_CP_JOB:'||p_job)
 and (select count(*) from portal_private.agent_cp_registry_candidates_v1(p_job))=1
 and (select count(*) from portal_private.assistant_document_versions_v1 vv where vv.document_registry_id=r.id and vv.version_number=1)=1
 and (not p_pending_only or (r.source_ref='AGENT_PERSONAL_CP_PENDING:'||p_job and nullif(btrim(r.sha256),'') is null and nullif(btrim(r.drive_file_id),'') is null and nullif(btrim(r.drive_revision_id),'') is null and nullif(btrim(to_jsonb(r)->>'drive_url'),'') is null and (select count(*) from portal_private.assistant_document_versions_v1 vv where vv.document_registry_id=r.id)=1))
$f$;
revoke all on function portal_private.agent_cp_reservation_source_v1(text,uuid,boolean) from public,anon,authenticated,service_role;
create table portal_private.agent_cp_reservations_v1(
 job_key text primary key references portal_private.agent_cp_jobs_v1(job_key) on delete restrict,
 policy_id uuid not null references portal_private.agent_cp_policy_v1(policy_id) on delete restrict,
 registry_id uuid not null unique references portal_private.assistant_document_register_v1(id) on delete restrict,
 reserved_version_id uuid not null unique references portal_private.assistant_document_versions_v1(id) on delete restrict,
 registry_number text not null unique check(registry_number~'^RONA-DOC-[0-9]{4}-[0-9]{6}$'),
 reserved_at timestamptz not null default clock_timestamp(),actor_database_role text not null default current_user
);
alter table portal_private.agent_cp_reservations_v1 enable row level security;revoke all on portal_private.agent_cp_reservations_v1 from public,anon,authenticated,service_role;
create function portal_private.agent_cp_bind_reservation_v1(p_key text,p_lease uuid,p_registry uuid) returns jsonb language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare j portal_private.agent_cp_jobs_v1%rowtype;r portal_private.agent_cp_reservations_v1%rowtype;v record;
begin
 j:=portal_private.agent_cp_live_lease_v1(p_key,p_lease);
 lock table portal_private.assistant_document_register_v1,portal_private.assistant_document_versions_v1 in share mode;
 select * into r from portal_private.agent_cp_reservations_v1 where job_key=p_key;
 if found then
  if r.registry_id is distinct from p_registry then raise exception 'AGENT_CP_IMMUTABLE_RESERVATION_CONFLICT';end if;
  select * into v from portal_private.agent_cp_reservation_source_v1(p_key,p_registry,false);
  if not found or v.reserved_version_id is distinct from r.reserved_version_id or v.registry_number is distinct from r.registry_number or r.policy_id is distinct from j.policy_id then raise exception 'AGENT_CP_RESERVATION_SOURCE_CHANGED';end if;
 else
  select * into v from portal_private.agent_cp_reservation_source_v1(p_key,p_registry,true);if not found then raise exception 'AGENT_CP_PENDING_REGISTRY_REQUIRED';end if;
  insert into portal_private.agent_cp_reservations_v1(job_key,policy_id,registry_id,reserved_version_id,registry_number) values(p_key,j.policy_id,v.registry_id,v.reserved_version_id,v.registry_number) returning * into r;
 end if;
 return jsonb_build_object('registryId',r.registry_id,'reservedVersionId',r.reserved_version_id,'registryNumber',r.registry_number);
end $f$;
revoke all on function portal_private.agent_cp_bind_reservation_v1(text,uuid,uuid) from public,anon,authenticated,service_role;
create function portal_private.agent_cp_unsigned_qa_valid_v1(q jsonb,p_master_id text,p_master_sha text,p_unsigned text,p_sale_sha text,p_recipient_sha text,p_number text) returns boolean language plpgsql immutable security invoker set search_path=pg_catalog as $f$
declare k text;
begin
 if jsonb_typeof(q) is distinct from 'object' or (select count(*) from jsonb_object_keys(q))<>17 or not(q ?& array['masterId','sourceMasterSha256','unsignedSha256','saleSha256','recipientSha256','registryNumber','pageCount','renderer','allPagesReviewed','saleFieldsVerified','recipientVerified','noPrivateFields','barcodeVerified','fontLayoutVerified','masterLayoutVerified','noSignatureOrSeal','result']) or q->>'masterId' is distinct from p_master_id or q->>'sourceMasterSha256' is distinct from p_master_sha or q->>'unsignedSha256' is distinct from p_unsigned or q->>'saleSha256' is distinct from p_sale_sha or q->>'recipientSha256' is distinct from p_recipient_sha or q->>'registryNumber' is distinct from p_number or q->>'renderer' is distinct from 'NATIVE_WORD' or q->>'result' is distinct from 'PASS' or jsonb_typeof(q->'pageCount') is distinct from 'number' or (q->>'pageCount')!~'^[1-9][0-9]{0,2}$' or (q->>'pageCount')::int>100 then return false;end if;
 foreach k in array array['allPagesReviewed','saleFieldsVerified','recipientVerified','noPrivateFields','barcodeVerified','fontLayoutVerified','masterLayoutVerified','noSignatureOrSeal'] loop if q->k is distinct from 'true'::jsonb then return false;end if;end loop;return true;
end $f$;
revoke all on function portal_private.agent_cp_unsigned_qa_valid_v1(jsonb,text,text,text,text,text,text) from public,anon,authenticated,service_role;
create table portal_private.agent_cp_unsigned_artifacts_v1(
 job_key text primary key references portal_private.agent_cp_reservations_v1(job_key) on delete restrict,
 policy_id uuid not null references portal_private.agent_cp_policy_v1(policy_id) on delete restrict,
 registry_id uuid not null unique references portal_private.assistant_document_register_v1(id) on delete restrict,
 source_master_sha text not null check(source_master_sha~'^[a-f0-9]{64}$'),
 unsigned_sha256 text not null unique check(unsigned_sha256~'^[a-f0-9]{64}$'),expected_bytes int not null check(expected_bytes between 5 and 16777216),pdf bytea not null,proof jsonb not null,
 cached_at timestamptz not null default clock_timestamp(),actor_database_role text not null default current_user,
 check(octet_length(pdf)=expected_bytes and substring(pdf from 1 for 5)=convert_to('%PDF-','UTF8') and encode(sha256(pdf),'hex')=unsigned_sha256)
);
alter table portal_private.agent_cp_unsigned_artifacts_v1 enable row level security;revoke all on portal_private.agent_cp_unsigned_artifacts_v1 from public,anon,authenticated,service_role;
create function portal_private.agent_cp_cache_unsigned_v1(p_key text,p_lease uuid,p_registry uuid,p_sha text,p_pdf bytea,p_proof jsonb) returns boolean language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare j portal_private.agent_cp_jobs_v1%rowtype;r portal_private.agent_cp_reservations_v1%rowtype;p portal_private.agent_cp_policy_v1%rowtype;u portal_private.agent_cp_unsigned_artifacts_v1%rowtype;v record;recipient_sha text;
begin
 j:=portal_private.agent_cp_live_lease_v1(p_key,p_lease);
 if coalesce(p_sha,'')!~'^[a-f0-9]{64}$' or p_pdf is null or octet_length(p_pdf) not between 5 and 16777216 or substring(p_pdf from 1 for 5)<>convert_to('%PDF-','UTF8') or encode(sha256(p_pdf),'hex')<>p_sha then raise exception 'AGENT_CP_UNSIGNED_BYTES_INVALID';end if;
 lock table portal_private.assistant_document_register_v1,portal_private.assistant_document_versions_v1 in share mode;
 select * into r from portal_private.agent_cp_reservations_v1 where job_key=p_key;if not found or r.registry_id is distinct from p_registry or r.policy_id is distinct from j.policy_id then raise exception 'AGENT_CP_RESERVATION_REQUIRED';end if;
 select * into p from portal_private.agent_cp_policy_v1 where policy_id=j.policy_id;
 recipient_sha:=portal_private.agent_cp_sha_v1(jsonb_build_object('company',j.company,'title',j.recipient_title,'name',j.recipient_name));
 if not portal_private.agent_cp_unsigned_qa_valid_v1(p_proof,p.policy#>>'{approvedAssets,masterId}',p.policy#>>'{approvedAssets,masterSha256}',p_sha,j.sale_sha256,recipient_sha,r.registry_number) then raise exception 'AGENT_CP_UNSIGNED_QA_REQUIRED';end if;
 select * into u from portal_private.agent_cp_unsigned_artifacts_v1 where job_key=p_key;
 if found then
  if u.registry_id is distinct from p_registry or u.policy_id is distinct from j.policy_id or u.source_master_sha is distinct from p.policy#>>'{approvedAssets,masterSha256}' or u.unsigned_sha256 is distinct from p_sha or u.pdf is distinct from p_pdf or u.proof is distinct from p_proof then raise exception 'AGENT_CP_IMMUTABLE_UNSIGNED_CONFLICT';end if;
  select * into v from portal_private.agent_cp_reservation_source_v1(p_key,p_registry,false);
 else
  select * into v from portal_private.agent_cp_reservation_source_v1(p_key,p_registry,true);
 end if;
 if not found or v.reserved_version_id is distinct from r.reserved_version_id or v.registry_number is distinct from r.registry_number then raise exception 'AGENT_CP_RESERVATION_SOURCE_CHANGED';end if;
 if u.job_key is null then insert into portal_private.agent_cp_unsigned_artifacts_v1(job_key,policy_id,registry_id,source_master_sha,unsigned_sha256,expected_bytes,pdf,proof) values(p_key,j.policy_id,p_registry,p.policy#>>'{approvedAssets,masterSha256}',p_sha,octet_length(p_pdf),p_pdf,p_proof);end if;
 return true;
end $f$;
revoke all on function portal_private.agent_cp_cache_unsigned_v1(text,uuid,uuid,text,bytea,jsonb) from public,anon,authenticated,service_role;
-- Distinct supervised owner signing authorization bound to the exact unsigned
-- file, preparation and policy. Worker claim is not signing authority.
create table portal_private.agent_cp_sign_authorizations_v1(job_key text primary key references portal_private.agent_cp_jobs_v1(job_key) on delete restrict,unsigned_sha256 text not null check(unsigned_sha256~'^[a-f0-9]{64}$'),approval_reference text not null check(length(btrim(approval_reference)) between 1 and 500),approved_at timestamptz not null default clock_timestamp(),actor_database_role text not null default current_user);
alter table portal_private.agent_cp_sign_authorizations_v1 enable row level security;revoke all on portal_private.agent_cp_sign_authorizations_v1 from public,anon,authenticated,service_role;
create function portal_private.agent_cp_authorize_sign_v1(p_key text,p_lease uuid,p_unsigned text,p_confirm boolean,p_approval text) returns boolean language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare j portal_private.agent_cp_jobs_v1%rowtype;a portal_private.agent_cp_sign_authorizations_v1%rowtype;u portal_private.agent_cp_unsigned_artifacts_v1%rowtype;r portal_private.agent_cp_reservations_v1%rowtype;v record;
begin
 if p_confirm is distinct from true or coalesce(p_unsigned,'')!~'^[a-f0-9]{64}$' or p_approval is null or p_approval<>btrim(p_approval) or length(p_approval) not between 1 and 500 then raise exception 'INVALID_AGENT_CP_SIGN_AUTHORITY';end if;
 j:=portal_private.agent_cp_live_lease_v1(p_key,p_lease);
 lock table portal_private.assistant_document_register_v1,portal_private.assistant_document_versions_v1 in share mode;
 select * into u from portal_private.agent_cp_unsigned_artifacts_v1 where job_key=p_key;if not found or u.unsigned_sha256 is distinct from p_unsigned or u.policy_id is distinct from j.policy_id then raise exception 'AGENT_CP_CACHED_UNSIGNED_REQUIRED';end if;
 select * into r from portal_private.agent_cp_reservations_v1 where job_key=p_key;if not found or r.registry_id is distinct from u.registry_id or r.policy_id is distinct from j.policy_id then raise exception 'AGENT_CP_RESERVATION_REQUIRED';end if;
 select * into a from portal_private.agent_cp_sign_authorizations_v1 where job_key=p_key;
 if found then
  if a.unsigned_sha256<>p_unsigned or a.approval_reference<>p_approval then raise exception 'AGENT_CP_SIGN_AUTHORITY_CONFLICT';end if;
  select * into v from portal_private.agent_cp_reservation_source_v1(p_key,r.registry_id,false);
 else
  select * into v from portal_private.agent_cp_reservation_source_v1(p_key,r.registry_id,true);
 end if;
 if not found or v.reserved_version_id is distinct from r.reserved_version_id or v.registry_number is distinct from r.registry_number then raise exception 'AGENT_CP_RESERVATION_SOURCE_CHANGED';end if;
 if a.job_key is null then insert into portal_private.agent_cp_sign_authorizations_v1(job_key,unsigned_sha256,approval_reference) values(p_key,p_unsigned,p_approval);end if;
 return true;
end $f$;
revoke all on function portal_private.agent_cp_authorize_sign_v1(text,uuid,text,boolean,text) from public,anon,authenticated,service_role;
create function portal_private.agent_cp_qa_valid_v1(q jsonb,p_unsigned text,p_signed text) returns boolean language plpgsql immutable security invoker set search_path=pg_catalog as $f$
declare k text;
begin
 if jsonb_typeof(q) is distinct from 'object' or (select count(*) from jsonb_object_keys(q))<>19 or not(q ?& array['unsignedSha256','signedSha256','textIdentity','pageBoxesIdentity','outsideOverlayIdentity','alphaVerified','positionsVerified','signatureSizeMm','sealSizeMm','overlayNoReflow','allPagesReviewed','saleFieldsVerified','recipientVerified','noPrivateFields','barcodeVerified','fontLayoutVerified','masterLayoutVerified','registryNumber','result']) or q->>'unsignedSha256' is distinct from p_unsigned or q->>'signedSha256' is distinct from p_signed or p_unsigned=p_signed or q->>'result' is distinct from 'PASS' or coalesce(q->>'registryNumber','')!~'^RONA-DOC-[0-9]{4}-[0-9]{6}$' or q->'signatureSizeMm' is distinct from '35'::jsonb or q->'sealSizeMm' is distinct from '35'::jsonb then return false;end if;
 foreach k in array array['textIdentity','pageBoxesIdentity','outsideOverlayIdentity','alphaVerified','positionsVerified','overlayNoReflow','allPagesReviewed','saleFieldsVerified','recipientVerified','noPrivateFields','barcodeVerified','fontLayoutVerified','masterLayoutVerified'] loop if q->k is distinct from 'true'::jsonb then return false;end if;end loop;return true;
end $f$;
revoke all on function portal_private.agent_cp_qa_valid_v1(jsonb,text,text) from public,anon,authenticated,service_role;
-- Durable post-sign staging precedes private Drive upload and registry final
-- version. Restart retrieves the same bytes rather than signing/rendering again.
create table portal_private.agent_cp_signed_stages_v1(
 job_key text primary key references portal_private.agent_cp_unsigned_artifacts_v1(job_key) on delete restrict,
 policy_id uuid not null references portal_private.agent_cp_policy_v1(policy_id) on delete restrict,
 registry_id uuid not null unique references portal_private.assistant_document_register_v1(id) on delete restrict,
 unsigned_sha256 text not null check(unsigned_sha256~'^[a-f0-9]{64}$'),
 signed_sha256 text not null unique check(signed_sha256~'^[a-f0-9]{64}$'),expected_bytes int not null check(expected_bytes between 5 and 16777216),pdf bytea not null,qa jsonb not null,
 staged_at timestamptz not null default clock_timestamp(),actor_database_role text not null default current_user,
 check(octet_length(pdf)=expected_bytes and substring(pdf from 1 for 5)=convert_to('%PDF-','UTF8') and encode(sha256(pdf),'hex')=signed_sha256),check(portal_private.agent_cp_qa_valid_v1(qa,unsigned_sha256,signed_sha256))
);
alter table portal_private.agent_cp_signed_stages_v1 enable row level security;revoke all on portal_private.agent_cp_signed_stages_v1 from public,anon,authenticated,service_role;
create function portal_private.agent_cp_stage_signed_v1(p_key text,p_lease uuid,p_registry uuid,p_sha text,p_pdf bytea,p_qa jsonb) returns boolean language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare j portal_private.agent_cp_jobs_v1%rowtype;r portal_private.agent_cp_reservations_v1%rowtype;u portal_private.agent_cp_unsigned_artifacts_v1%rowtype;a portal_private.agent_cp_sign_authorizations_v1%rowtype;st portal_private.agent_cp_signed_stages_v1%rowtype;v record;
begin
 j:=portal_private.agent_cp_live_lease_v1(p_key,p_lease);
 if coalesce(p_sha,'')!~'^[a-f0-9]{64}$' or p_pdf is null or octet_length(p_pdf) not between 5 and 16777216 or substring(p_pdf from 1 for 5)<>convert_to('%PDF-','UTF8') or encode(sha256(p_pdf),'hex')<>p_sha then raise exception 'AGENT_CP_SIGNED_BYTES_INVALID';end if;
 lock table portal_private.assistant_document_register_v1,portal_private.assistant_document_versions_v1 in share mode;
 select * into r from portal_private.agent_cp_reservations_v1 where job_key=p_key;
 select * into u from portal_private.agent_cp_unsigned_artifacts_v1 where job_key=p_key;
 select * into a from portal_private.agent_cp_sign_authorizations_v1 where job_key=p_key;
 if r.job_key is null or u.job_key is null or a.job_key is null or r.registry_id is distinct from p_registry or u.registry_id is distinct from p_registry or r.policy_id is distinct from j.policy_id or u.policy_id is distinct from j.policy_id or a.unsigned_sha256 is distinct from u.unsigned_sha256 or not portal_private.agent_cp_qa_valid_v1(p_qa,u.unsigned_sha256,p_sha) or p_qa->>'registryNumber' is distinct from r.registry_number then raise exception 'AGENT_CP_SIGNING_OR_QA_REQUIRED';end if;
 select * into st from portal_private.agent_cp_signed_stages_v1 where job_key=p_key;
 if found then
  if st.registry_id is distinct from p_registry or st.policy_id is distinct from j.policy_id or st.unsigned_sha256 is distinct from u.unsigned_sha256 or st.signed_sha256 is distinct from p_sha or st.pdf is distinct from p_pdf or st.qa is distinct from p_qa then raise exception 'AGENT_CP_IMMUTABLE_SIGNED_CONFLICT';end if;
  select * into v from portal_private.agent_cp_reservation_source_v1(p_key,p_registry,false);
 else
  select * into v from portal_private.agent_cp_reservation_source_v1(p_key,p_registry,true);
 end if;
 if not found or v.reserved_version_id is distinct from r.reserved_version_id or v.registry_number is distinct from r.registry_number then raise exception 'AGENT_CP_RESERVATION_SOURCE_CHANGED';end if;
 if st.job_key is null then insert into portal_private.agent_cp_signed_stages_v1(job_key,policy_id,registry_id,unsigned_sha256,signed_sha256,expected_bytes,pdf,qa) values(p_key,j.policy_id,p_registry,u.unsigned_sha256,p_sha,octet_length(p_pdf),p_pdf,p_qa);end if;
 return true;
end $f$;
revoke all on function portal_private.agent_cp_stage_signed_v1(text,uuid,uuid,text,bytea,jsonb) from public,anon,authenticated,service_role;
-- Owner-worker-only recovery. Detect existing pending registration even if
-- initial reservation bind was interrupted. Never return bytes to portal.
create function portal_private.agent_cp_get_preparation_v1(p_key text,p_lease uuid) returns jsonb language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare j portal_private.agent_cp_jobs_v1%rowtype;r portal_private.agent_cp_reservations_v1%rowtype;u portal_private.agent_cp_unsigned_artifacts_v1%rowtype;a portal_private.agent_cp_sign_authorizations_v1%rowtype;st portal_private.agent_cp_signed_stages_v1%rowtype;v record;rid uuid;n int;final_version uuid;final_binding record;res jsonb:=null;un jsonb:=null;auth jsonb:=null;sig jsonb:=null;reg_final jsonb:=null;
begin
 j:=portal_private.agent_cp_live_lease_v1(p_key,p_lease);
 lock table portal_private.assistant_document_register_v1,portal_private.assistant_document_versions_v1 in share mode;
 select count(*) into n from portal_private.agent_cp_registry_candidates_v1(p_key);
 if n>1 then raise exception 'AGENT_CP_DUPLICATE_REGISTRY_LINEAGE';end if;
 select * into r from portal_private.agent_cp_reservations_v1 where job_key=p_key;
 if found then
  select * into v from portal_private.agent_cp_reservation_source_v1(p_key,r.registry_id,false);if not found or v.reserved_version_id is distinct from r.reserved_version_id or v.registry_number is distinct from r.registry_number or r.policy_id is distinct from j.policy_id then raise exception 'AGENT_CP_RESERVATION_SOURCE_CHANGED';end if;
  res:=jsonb_build_object('state','BOUND','registryId',r.registry_id,'reservedVersionId',r.reserved_version_id,'registryNumber',r.registry_number);
 elsif n=1 then
  select registry_id into rid from portal_private.agent_cp_registry_candidates_v1(p_key);
  select * into v from portal_private.agent_cp_reservation_source_v1(p_key,rid,true);if not found then raise exception 'AGENT_CP_PENDING_REGISTRY_REQUIRED';end if;
  res:=jsonb_build_object('state','UNBOUND_PENDING','registryId',v.registry_id,'reservedVersionId',v.reserved_version_id,'registryNumber',v.registry_number);
 end if;
 select * into u from portal_private.agent_cp_unsigned_artifacts_v1 where job_key=p_key;
 if found then un:=jsonb_build_object('sha256',u.unsigned_sha256,'expectedBytes',u.expected_bytes,'bytes64',encode(u.pdf,'base64'),'proof',u.proof);end if;
 select * into a from portal_private.agent_cp_sign_authorizations_v1 where job_key=p_key;
 if found then auth:=jsonb_build_object('unsignedSha256',a.unsigned_sha256,'approvalReference',a.approval_reference,'approvedAt',a.approved_at);end if;
 select * into st from portal_private.agent_cp_signed_stages_v1 where job_key=p_key;
 if found then sig:=jsonb_build_object('sha256',st.signed_sha256,'expectedBytes',st.expected_bytes,'bytes64',encode(st.pdf,'base64'),'qa',st.qa);end if;
 -- Crash after final registry version creation: recover exactly the existing
 -- final version only when it is the immutable staged signed SHA, never issue
 -- another version to repair missing/mismatched provenance.
 if r.job_key is not null and not exists(select 1 from portal_private.agent_cp_reservation_source_v1(p_key,r.registry_id,true)) then
  if st.job_key is null then raise exception 'AGENT_CP_STAGED_SIGNED_REQUIRED';end if;
  select id into final_version from portal_private.assistant_document_versions_v1 where document_registry_id=r.registry_id order by version_number desc,id desc limit 1;
  select * into final_binding from portal_private.agent_cp_registry_source_v1(p_key,r.registry_id,final_version,st.signed_sha256);
  if not found or final_binding.registry_number is distinct from r.registry_number then raise exception 'AGENT_CP_REGISTRY_SOURCE_CHANGED';end if;
  reg_final:=jsonb_build_object('registryVersionId',final_version,'filename',final_binding.filename,'driveFileId',final_binding.drive_file_id,'driveRevisionId',final_binding.drive_revision_id);
 end if;
 return jsonb_build_object('source','AGENT_CP_PRIVATE_PREPARATION_V1','jobKey',p_key,'reservation',res,'unsigned',un,'authorization',auth,'signedStage',sig,'registryFinal',reg_final);
end $f$;
revoke all on function portal_private.agent_cp_get_preparation_v1(text,uuid) from public,anon,authenticated,service_role;
create function portal_private.agent_cp_registry_source_v1(p_job text,p_registry uuid,p_version uuid,p_sha text)
returns table(filename text,drive_file_id text,drive_revision_id text,registry_number text) language sql stable security definer set search_path=pg_catalog,portal_private as $f$
 select r.authoritative_filename,r.drive_file_id,r.drive_revision_id,r.registry_number from portal_private.assistant_document_register_v1 r
 join lateral(select vv.* from portal_private.assistant_document_versions_v1 vv where vv.document_registry_id=r.id order by vv.version_number desc,vv.id desc limit 1) v on true
 where r.id=p_registry and v.id=p_version and r.status='REGISTERED' and r.document_type='COMMERCIAL_PROPOSAL / RONA_TRADE / AGENT' and r.mime_type='application/pdf'
 and r.registry_number~'^RONA-DOC-[0-9]{4}-[0-9]{6}$' and r.authoritative_filename=v.authoritative_filename and r.authoritative_filename~*'[.]pdf$'
 and r.authoritative_filename=btrim(r.authoritative_filename) and octet_length(r.authoritative_filename)<=255 and r.authoritative_filename!~'[[:cntrl:]/\\<>:"|?*]' and r.authoritative_filename!~*'^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])([.]|$)'
 and r.drive_file_id is not null and r.drive_file_id~'^[A-Za-z0-9_-]{10,200}$' and r.drive_file_id=v.drive_file_id and nullif(btrim(r.drive_revision_id),'') is not null and r.drive_revision_id=v.drive_revision_id
 and lower(r.sha256)=p_sha and lower(v.sha256)=p_sha and r.source_ref in ('AGENT_PERSONAL_CP_PENDING:'||p_job,'AGENT_PERSONAL_CP_JOB:'||p_job) and v.source_ref='AGENT_PERSONAL_CP_JOB:'||p_job and v.version_number=2 and (select count(*) from portal_private.assistant_document_versions_v1 vv where vv.document_registry_id=r.id)=2
 and exists(select 1 from portal_private.agent_cp_reservations_v1 b join lateral portal_private.agent_cp_reservation_source_v1(p_job,p_registry,false) v1 on true where b.job_key=p_job and b.registry_id=r.id and b.reserved_version_id=v1.reserved_version_id and b.registry_number=v1.registry_number and b.registry_number=r.registry_number)
$f$;
revoke all on function portal_private.agent_cp_registry_source_v1(text,uuid,uuid,text) from public,anon,authenticated,service_role;
create table portal_private.agent_cp_artifacts_v1(
 job_key text primary key references portal_private.agent_cp_jobs_v1(job_key) on delete restrict,artifact_key uuid not null unique default gen_random_uuid(),
 registry_id uuid not null unique references portal_private.assistant_document_register_v1(id) on delete restrict,registry_version_id uuid not null unique references portal_private.assistant_document_versions_v1(id) on delete restrict,
 registry_number text not null unique,filename text not null,drive_folder_id text not null,drive_file_id text not null unique,drive_revision_id text not null,
 drive_audit_reference text not null check(length(btrim(drive_audit_reference)) between 1 and 500),unsigned_sha256 text not null check(unsigned_sha256~'^[a-f0-9]{64}$'),
 pdf_sha256 text not null unique check(pdf_sha256~'^[a-f0-9]{64}$'),expected_bytes int not null check(expected_bytes between 5 and 16777216),pdf bytea not null,qa jsonb not null,
 registered_at timestamptz not null default clock_timestamp(),actor_database_role text not null default current_user,
 check(octet_length(pdf)=expected_bytes and substring(pdf from 1 for 5)=convert_to('%PDF-','UTF8') and encode(sha256(pdf),'hex')=pdf_sha256),check(portal_private.agent_cp_qa_valid_v1(qa,unsigned_sha256,pdf_sha256))
);
alter table portal_private.agent_cp_artifacts_v1 enable row level security;revoke all on portal_private.agent_cp_artifacts_v1 from public,anon,authenticated,service_role;
-- Supervised worker completion; real restricted folder/ACL proof must be
-- checked by trusted private worker, never by browser. Must provide exact
-- immutable signed bytes already registered in Assistant registry.
create function portal_private.agent_cp_finalize_v1(p_key text,p_lease uuid,p_registry uuid,p_version uuid,p_sha text,p_pdf bytea,p_folder text,p_drive_audit text,p_qa jsonb,p_confirm boolean)
returns uuid language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare j portal_private.agent_cp_jobs_v1%rowtype;a portal_private.agent_cp_artifacts_v1%rowtype;p portal_private.agent_cp_policy_v1%rowtype;s record;r record;sign_sha text;id uuid;st portal_private.agent_cp_signed_stages_v1%rowtype;
begin
 if p_confirm is distinct from true or coalesce(p_sha,'')!~'^[a-f0-9]{64}$' or p_pdf is null or octet_length(p_pdf) not between 5 and 16777216 or substring(p_pdf from 1 for 5)<>convert_to('%PDF-','UTF8') or encode(sha256(p_pdf),'hex')<>p_sha or p_drive_audit is null or p_drive_audit<>btrim(p_drive_audit) or length(p_drive_audit) not between 1 and 500 then raise exception 'INVALID_AGENT_CP_ARTIFACT';end if;
 perform pg_advisory_xact_lock(hashtextextended('RONA_FORMULA_PRICE_PUBLICATION_V1',0));
 select * into j from portal_private.agent_cp_jobs_v1 where job_key=p_key for update;if not found then raise exception 'AGENT_CP_JOB_NOT_FOUND';end if;
 select * into a from portal_private.agent_cp_artifacts_v1 where job_key=p_key;if found then if a.registry_id=p_registry and a.registry_version_id=p_version and a.pdf_sha256=p_sha and a.pdf=p_pdf and a.qa=p_qa and a.drive_folder_id=p_folder and a.drive_audit_reference=p_drive_audit then return a.artifact_key;end if;raise exception 'AGENT_CP_IMMUTABLE_ARTIFACT_CONFLICT';end if;
 j:=portal_private.agent_cp_live_lease_v1(p_key,p_lease);
 select * into p from portal_private.agent_cp_policy_v1 where policy_id=j.policy_id and active for share;if not found or p.policy->>'approvedDriveFolderId' is distinct from p_folder or not portal_private.agent_cp_policy_valid_v1(p.policy,p.standard_version) then raise exception 'AGENT_CP_CANONICAL_POLICY_REQUIRED';end if;
 select unsigned_sha256 into sign_sha from portal_private.agent_cp_sign_authorizations_v1 where job_key=p_key for share;if not found or not portal_private.agent_cp_qa_valid_v1(p_qa,sign_sha,p_sha) then raise exception 'AGENT_CP_SIGNING_OR_QA_REQUIRED';end if;
 select * into st from portal_private.agent_cp_signed_stages_v1 where job_key=p_key;if not found or st.policy_id is distinct from j.policy_id or st.registry_id is distinct from p_registry or st.unsigned_sha256 is distinct from sign_sha or st.signed_sha256 is distinct from p_sha or st.pdf is distinct from p_pdf or st.qa is distinct from p_qa then raise exception 'AGENT_CP_STAGED_SIGNED_REQUIRED';end if;
 lock table portal_private.assistant_document_register_v1,portal_private.assistant_document_versions_v1 in share mode;
 select * into r from portal_private.agent_cp_registry_source_v1(p_key,p_registry,p_version,p_sha);if not found or p_qa->>'registryNumber' is distinct from r.registry_number then raise exception 'AGENT_CP_REGISTRY_SOURCE_CHANGED';end if;
 insert into portal_private.agent_cp_artifacts_v1(job_key,registry_id,registry_version_id,registry_number,filename,drive_folder_id,drive_file_id,drive_revision_id,drive_audit_reference,unsigned_sha256,pdf_sha256,expected_bytes,pdf,qa) values(p_key,p_registry,p_version,r.registry_number,r.filename,p_folder,r.drive_file_id,r.drive_revision_id,p_drive_audit,sign_sha,p_sha,octet_length(p_pdf),p_pdf,p_qa) returning artifact_key into id;
 update portal_private.agent_cp_jobs_v1 set state='READY_REGISTERED',lease_token=null,lease_until=null,worker_ref=null where job_key=p_key;perform portal_private.agent_cp_signal_v1();return id;
end $f$;
revoke all on function portal_private.agent_cp_finalize_v1(text,uuid,uuid,uuid,text,bytea,text,text,jsonb,boolean) from public,anon,authenticated,service_role;
create function portal_private.agent_cp_artifact_current_v1(p_key text) returns boolean language sql stable security definer set search_path=pg_catalog,portal_private as $f$
 select exists(select 1 from portal_private.agent_cp_jobs_v1 j join portal_private.agent_cp_artifacts_v1 a using(job_key) join portal_private.agent_cp_sign_authorizations_v1 x using(job_key) join portal_private.agent_cp_signed_stages_v1 st using(job_key) join portal_private.agent_cp_unsigned_artifacts_v1 u using(job_key) join portal_private.agent_cp_policy_v1 p on p.policy_id=j.policy_id
 join lateral portal_private.agent_cp_registry_source_v1(j.job_key,a.registry_id,a.registry_version_id,a.pdf_sha256) r on true
 where j.job_key=p_key and j.state='READY_REGISTERED' and j.valid_until>=(now() at time zone 'Asia/Bishkek')::date and p.active and portal_private.agent_cp_policy_valid_v1(p.policy,p.standard_version) and j.sale_sha256=portal_private.agent_cp_sha_v1(j.offers) and a.drive_folder_id=p.policy->>'approvedDriveFolderId' and a.unsigned_sha256=x.unsigned_sha256 and a.unsigned_sha256=u.unsigned_sha256 and st.unsigned_sha256=x.unsigned_sha256 and st.signed_sha256=a.pdf_sha256 and st.registry_id=a.registry_id and st.policy_id=j.policy_id and u.policy_id=j.policy_id and st.qa=a.qa and portal_private.agent_cp_qa_valid_v1(a.qa,a.unsigned_sha256,a.pdf_sha256) and r.filename=a.filename and r.drive_file_id=a.drive_file_id and r.drive_revision_id=a.drive_revision_id and r.registry_number=a.registry_number and a.qa->>'registryNumber'=a.registry_number)
$f$;
revoke all on function portal_private.agent_cp_artifact_current_v1(text) from public,anon,authenticated,service_role;
-- Job identity and policy identity are append-only; only explicit processing
-- states/leases can change. A completed artifact cannot return to pending.
create function portal_private.agent_cp_job_transition_v1() returns trigger language plpgsql security invoker set search_path=pg_catalog as $f$
begin
 if tg_op='DELETE' then raise exception 'AGENT_CP_IMMUTABLE_RECORD';end if;
 if old.state='READY_REGISTERED' or (to_jsonb(old)-array['state','lease_token','lease_until','worker_ref','attempt_count']) is distinct from (to_jsonb(new)-array['state','lease_token','lease_until','worker_ref','attempt_count']) or not((old.state='PENDING' and new.state='PROCESSING' and new.attempt_count=old.attempt_count+1) or (old.state='PROCESSING' and new.state='PROCESSING' and old.lease_until<=clock_timestamp() and new.attempt_count=old.attempt_count+1) or (old.state='PROCESSING' and new.state='READY_REGISTERED' and new.attempt_count=old.attempt_count)) then raise exception 'AGENT_CP_IMMUTABLE_RECORD';end if;return new;
end $f$;
revoke all on function portal_private.agent_cp_job_transition_v1() from public,anon,authenticated,service_role;
create trigger agent_cp_job_transition_v1 before update or delete on portal_private.agent_cp_jobs_v1 for each row execute function portal_private.agent_cp_job_transition_v1();
create function portal_private.agent_cp_policy_transition_v1() returns trigger language plpgsql security invoker set search_path=pg_catalog as $f$
begin if tg_op='DELETE' then raise exception 'AGENT_CP_IMMUTABLE_RECORD';end if;if old.active is distinct from true or new.active is distinct from false or (to_jsonb(old)-'active') is distinct from (to_jsonb(new)-'active') then raise exception 'AGENT_CP_IMMUTABLE_RECORD';end if;return new;end $f$;
revoke all on function portal_private.agent_cp_policy_transition_v1() from public,anon,authenticated,service_role;
create trigger agent_cp_policy_transition_v1 before update or delete on portal_private.agent_cp_policy_v1 for each row execute function portal_private.agent_cp_policy_transition_v1();
-- Private evidence cannot be edited or deleted via normal application code.
create function portal_private.agent_cp_immutable_v1() returns trigger language plpgsql security invoker set search_path=pg_catalog as $f$ begin raise exception 'AGENT_CP_IMMUTABLE_RECORD';end $f$;
revoke all on function portal_private.agent_cp_immutable_v1() from public,anon,authenticated,service_role;
create trigger agent_cp_reservation_immutable_v1 before update or delete on portal_private.agent_cp_reservations_v1 for each row execute function portal_private.agent_cp_immutable_v1();
create trigger agent_cp_unsigned_immutable_v1 before update or delete on portal_private.agent_cp_unsigned_artifacts_v1 for each row execute function portal_private.agent_cp_immutable_v1();
create trigger agent_cp_signed_stage_immutable_v1 before update or delete on portal_private.agent_cp_signed_stages_v1 for each row execute function portal_private.agent_cp_immutable_v1();
create trigger agent_cp_artifact_immutable_v1 before update or delete on portal_private.agent_cp_artifacts_v1 for each row execute function portal_private.agent_cp_immutable_v1();
create trigger agent_cp_sign_immutable_v1 before update or delete on portal_private.agent_cp_sign_authorizations_v1 for each row execute function portal_private.agent_cp_immutable_v1();

-- The recipient can request many CPs for the same selected offer. Return only
-- this direct Agent's exact current-version ready documents (no foreign recipient
-- data, no private paths, no registry links). Most recent first.
create function portal_private.agent_cp_list_v1(p_user uuid,p_auth uuid,p_sid uuid) returns jsonb language sql stable security definer set search_path=pg_catalog,portal_private as $f$
 select case when a.agent is null then null else jsonb_build_object('source','AGENT_CP_LIST_V1','publishedAt',p.published_at,'items',coalesce((select jsonb_agg(jsonb_build_object('key',j.job_key,'offer',j.offers->0,'filename',f.filename,'company',j.company,'title',j.recipient_title,'name',j.recipient_name) order by j.prepared_at desc) from portal_private.agent_cp_jobs_v1 j join portal_private.agent_cp_artifacts_v1 f using(job_key) where j.agent_person_key=a.agent and j.publication_revision=p.publication_revision and portal_private.agent_cp_artifact_current_v1(j.job_key)),'[]'::jsonb)) end
 from (select portal_private.agent_cp_direct_scope_v1(p_user,p_auth,p_sid) agent) a left join lateral(select publication_revision,published_at from portal_private.formula_price_publications_v1 order by publication_revision desc limit 1) p on true
$f$;
revoke all on function portal_private.agent_cp_list_v1(uuid,uuid,uuid) from public,anon,authenticated,service_role;
create function portal_private.agent_cp_file_v1(p_user uuid,p_auth uuid,p_sid uuid,p_key text) returns jsonb language sql stable security definer set search_path=pg_catalog,portal_private as $f$
 select jsonb_build_object('source','FORMULA_PRICE_PUBLISHED_PASSPORT_V1','filename',f.filename,'sha256',f.pdf_sha256,'expectedBytes',f.expected_bytes,'bytes64',encode(f.pdf,'base64')) from portal_private.agent_cp_jobs_v1 j join portal_private.agent_cp_artifacts_v1 f using(job_key) where j.job_key=p_key and j.agent_person_key=portal_private.agent_cp_direct_scope_v1(p_user,p_auth,p_sid) and j.publication_revision=(select max(publication_revision) from portal_private.formula_price_publications_v1) and portal_private.agent_cp_artifact_current_v1(j.job_key)
$f$;
revoke all on function portal_private.agent_cp_file_v1(uuid,uuid,uuid,text) from public,anon,authenticated,service_role;
-- Generic event changes only when the visible ready artifact set changes.
-- Private digest contains no recipient name, company or user details.
create table portal_private.agent_cp_signal_state_v1(singleton boolean primary key check(singleton),fingerprint text not null);
alter table portal_private.agent_cp_signal_state_v1 enable row level security;
revoke all on portal_private.agent_cp_signal_state_v1 from public,anon,authenticated,service_role;
insert into portal_private.agent_cp_signal_state_v1 values(true,portal_private.agent_cp_sha_v1('[]'::jsonb));
create function portal_private.agent_cp_signal_v1() returns void language plpgsql security definer set search_path=pg_catalog,portal_private,public as $f$
declare fresh text;prior text;
begin
 select fingerprint into prior from portal_private.agent_cp_signal_state_v1 where singleton for update;
 select portal_private.agent_cp_sha_v1(coalesce(jsonb_agg(jsonb_build_array(j.job_key,a.pdf_sha256) order by j.job_key),'[]'::jsonb)) into fresh from portal_private.agent_cp_jobs_v1 j join portal_private.agent_cp_artifacts_v1 a using(job_key) where j.publication_revision=(select max(publication_revision) from portal_private.formula_price_publications_v1) and portal_private.agent_cp_artifact_current_v1(j.job_key);
 if fresh is distinct from prior then update portal_private.agent_cp_signal_state_v1 set fingerprint=fresh where singleton;update public.rona_admin_operations_invalidation_v1 set version=version+1,updated_at=clock_timestamp() where domain='AGENT_CP';end if;
end $f$;
revoke all on function portal_private.agent_cp_signal_v1() from public,anon,authenticated,service_role;
create function portal_private.agent_cp_registry_signal_v1() returns trigger language plpgsql security definer set search_path=pg_catalog,portal_private as $f$ begin perform portal_private.agent_cp_signal_v1();return null;end $f$;
revoke all on function portal_private.agent_cp_registry_signal_v1() from public,anon,authenticated,service_role;
create trigger agent_cp_registry_signal_v1 after insert or update or delete on portal_private.assistant_document_register_v1 for each statement execute function portal_private.agent_cp_registry_signal_v1();
create trigger agent_cp_registry_version_signal_v1 after insert or update or delete on portal_private.assistant_document_versions_v1 for each statement execute function portal_private.agent_cp_registry_signal_v1();
create trigger agent_cp_policy_signal_v1 after insert or update or delete on portal_private.owner_canonical_document_standards for each statement execute function portal_private.agent_cp_registry_signal_v1();
create trigger agent_cp_assets_signal_v1 after insert or update or delete on portal_private.owner_canonical_document_assets for each statement execute function portal_private.agent_cp_registry_signal_v1();
-- Price publication itself remains independent; its existing PRICE_PUBLICATIONS event invalidates old results.
commit;
