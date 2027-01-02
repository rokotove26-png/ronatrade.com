begin;
-- Owner-approved draft planning is deliberately not registration, document
-- issuance, commercial price confirmation, payment scheduling or a Deal.
create table portal_private.monitoring_deal_draft_plan_events_v1(
 event_id uuid primary key default gen_random_uuid(),
 application_key uuid not null references portal_private.client_application_registry_v2(application_key),application_id text not null,
 revision integer not null check(revision>0),prior_event_id uuid references portal_private.monitoring_deal_draft_plan_events_v1(event_id),
 source_response_revision integer not null check(source_response_revision>0),source_response_event_id uuid not null references portal_private.client_request_response_events_v1(event_id),
 source_terms_sha256 text not null check(source_terms_sha256~'^[a-f0-9]{64}$'),contract_key uuid not null references portal_private.contracts(id),contract_id text not null,
 planned_loading_date date,planned_arrival_date date,check(planned_loading_date is null or planned_arrival_date is null or planned_arrival_date>planned_loading_date),
 actor_user_id uuid not null,actor_auth_id uuid not null,actor_session_id uuid not null,idempotency_key text not null,
 request_sha256 text not null check(request_sha256~'^[a-f0-9]{64}$'),request_id uuid not null,correlation_id uuid not null,
 created_at timestamptz not null default clock_timestamp(),unique(application_key,revision),unique(application_key,idempotency_key)
);
alter table portal_private.monitoring_deal_draft_plan_events_v1 enable row level security;
revoke all on portal_private.monitoring_deal_draft_plan_events_v1 from public,anon,authenticated,service_role;
create trigger immutable_monitoring_deal_draft_plan_event_v1 before update or delete on portal_private.monitoring_deal_draft_plan_events_v1 for each row execute function portal_private.guard_application_append_only_v2();
create trigger monitoring_deal_draft_plan_signal_v1 after insert on portal_private.monitoring_deal_draft_plan_events_v1 for each row execute function portal_private.rona_admin_operations_touch_v1('OPERATIONS');

-- Private shape helper; callers first obtain the exact current authorized
-- resource-confirmed draft via the existing source-locked preview.
create function portal_private.monitoring_deal_draft_plan_result_v1(p_application_key uuid,p_draft jsonb) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,portal_private as $f$
declare e portal_private.monitoring_deal_draft_plan_events_v1%rowtype;plan jsonb;
begin
 select * into e from portal_private.monitoring_deal_draft_plan_events_v1 where application_key=p_application_key order by revision desc limit 1;
 if found then
  if e.application_id is distinct from p_draft->>'applicationId' or e.source_response_revision is distinct from (p_draft->>'revision')::int or e.source_response_event_id::text is distinct from p_draft->>'eventId' or e.source_terms_sha256 is distinct from p_draft->>'termsSha256' or e.contract_id is distinct from p_draft#>>'{contract,contractId}' then raise exception 'MONITORING_DRAFT_SOURCE_CONFLICT';end if;
  plan:=jsonb_build_object('revision',e.revision,'eventId',e.event_id,'contractId',e.contract_id,'plannedLoadingDate',e.planned_loading_date,'plannedArrivalDate',e.planned_arrival_date,'savedAt',e.created_at);
 else plan:=jsonb_build_object('revision',0,'eventId',null,'contractId',p_draft#>>'{contract,contractId}','plannedLoadingDate',null,'plannedArrivalDate',null,'savedAt',null);end if;
 return jsonb_build_object('draft',p_draft,'plan',plan,'actions',jsonb_build_object('save',true,'register',false));
end $f$;
revoke all on function portal_private.monitoring_deal_draft_plan_result_v1(uuid,jsonb) from public,anon,authenticated,service_role;
create function portal_private.monitoring_deal_draft_read_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_imp uuid,b jsonb) returns jsonb
language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $f$
declare d jsonb;a uuid;
begin
 d:=portal_private.client_request_deal_draft_preview_v1(p_actor,p_auth,p_sid,p_imp,b);
 select id into strict a from portal_private.client_applications where application_id=d->>'applicationId';
 return portal_private.monitoring_deal_draft_plan_result_v1(a,d);
end $f$;
revoke all on function portal_private.monitoring_deal_draft_read_v1(uuid,uuid,uuid,uuid,jsonb) from public,anon,authenticated,service_role;
create function portal_private.monitoring_deal_draft_save_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_imp uuid,b jsonb,p_request uuid,p_correlation uuid) returns jsonb
language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $f$
declare d jsonb;a portal_private.client_applications%rowtype;last_e portal_private.monitoring_deal_draft_plan_events_v1%rowtype;prior portal_private.monitoring_deal_draft_plan_events_v1%rowtype;body_hash text;load_date date;arrival_date date;today date:=(now() at time zone 'Asia/Bishkek')::date;expected integer;expected_event uuid;
begin
 if jsonb_typeof(b) is distinct from 'object' or (select count(*) from jsonb_object_keys(b))<>10 or not(b ?& array['applicationId','expectedRevision','expectedEventId','expectedTermsSha256','expectedDraftRevision','expectedDraftEventId','contractId','plannedLoadingDate','plannedArrivalDate','idempotencyKey']) or length(b::text)>2400
 or jsonb_typeof(b->'applicationId')<>'string' or coalesce(b->>'applicationId','')!~'^.+-IN-[0-9]{4}-[0-9]{3,}$' or length(b->>'applicationId')>160
 or jsonb_typeof(b->'expectedDraftRevision')<>'number' or coalesce(b->>'expectedDraftRevision','')!~'^(0|[1-9][0-9]{0,8})$' or (b->>'expectedDraftRevision'='0')<>(b->'expectedDraftEventId'='null'::jsonb) or (b->'expectedDraftEventId'<>'null'::jsonb and (jsonb_typeof(b->'expectedDraftEventId')<>'string' or coalesce(b->>'expectedDraftEventId','')!~'^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$'))
 or jsonb_typeof(b->'contractId')<>'string' or coalesce(b->>'contractId','')='' or length(b->>'contractId')>120 or b->>'contractId'<>btrim(b->>'contractId') or coalesce(b->>'idempotencyKey','')!~'^[A-Za-z0-9._:-]{1,150}$' or jsonb_typeof(b->'idempotencyKey')<>'string'
 or exists(select 1 from jsonb_each(b) e where e.key in ('plannedLoadingDate','plannedArrivalDate') and (jsonb_typeof(e.value) not in ('string','null') or (jsonb_typeof(e.value)='string' and (e.value#>>'{}')!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$'))) or p_request is null or p_correlation is null then raise exception 'MONITORING_DRAFT_INVALID';end if;
 perform portal_private.client_request_admin_actor_v1(p_actor,p_auth,p_sid,p_imp);
 -- Serialize draft revisions only; existing preview acquires same source,
 -- cooperation, operations-policy and contract locks as before.
 perform pg_advisory_xact_lock(hashtextextended('RONA_MONITORING_DRAFT_V1:'||(b->>'applicationId'),0));
 d:=portal_private.client_request_deal_draft_preview_v1(p_actor,p_auth,p_sid,p_imp,jsonb_build_object('applicationId',b->'applicationId','expectedRevision',b->'expectedRevision','expectedEventId',b->'expectedEventId','expectedTermsSha256',b->'expectedTermsSha256'));
 if b->>'contractId' is distinct from d#>>'{contract,contractId}' then raise exception 'MONITORING_DRAFT_CONTRACT_CONFLICT';end if;
 select * into strict a from portal_private.client_applications where application_id=d->>'applicationId';
 expected:=(b->>'expectedDraftRevision')::int;expected_event:=(b->>'expectedDraftEventId')::uuid;body_hash:=portal_private.client_published_offer_sha_v1(b);
 select * into last_e from portal_private.monitoring_deal_draft_plan_events_v1 where application_key=a.id order by revision desc limit 1;
 -- A stale source from another terms revision is never carried forward.
 perform portal_private.monitoring_deal_draft_plan_result_v1(a.id,d);
 select * into prior from portal_private.monitoring_deal_draft_plan_events_v1 where application_key=a.id and idempotency_key=b->>'idempotencyKey';
 if found then
  if prior.request_sha256 is distinct from body_hash or prior.actor_user_id is distinct from p_actor or prior.actor_auth_id is distinct from p_auth then raise exception 'MONITORING_DRAFT_IDEMPOTENCY_CONFLICT';end if;
  if prior.event_id is distinct from last_e.event_id then raise exception 'MONITORING_DRAFT_STALE_CAS';end if;
  return portal_private.monitoring_deal_draft_plan_result_v1(a.id,d);
 end if;
 if coalesce(last_e.revision,0)<>expected or last_e.event_id is distinct from expected_event then raise exception 'MONITORING_DRAFT_STALE_CAS';end if;
 begin load_date:=(b->>'plannedLoadingDate')::date;arrival_date:=(b->>'plannedArrivalDate')::date;exception when datetime_field_overflow or invalid_datetime_format then raise exception 'MONITORING_DRAFT_DATES_INVALID';end;
 if (load_date is not null and load_date<today) or (arrival_date is not null and arrival_date<today) or (load_date is not null and arrival_date is not null and arrival_date<=load_date) then raise exception 'MONITORING_DRAFT_DATES_INVALID';end if;
 if last_e.revision is not null and last_e.planned_loading_date is not distinct from load_date and last_e.planned_arrival_date is not distinct from arrival_date then return portal_private.monitoring_deal_draft_plan_result_v1(a.id,d);end if;
 insert into portal_private.monitoring_deal_draft_plan_events_v1(application_key,application_id,revision,prior_event_id,source_response_revision,source_response_event_id,source_terms_sha256,contract_key,contract_id,planned_loading_date,planned_arrival_date,actor_user_id,actor_auth_id,actor_session_id,idempotency_key,request_sha256,request_id,correlation_id)
 values(a.id,a.application_id,expected+1,expected_event,(d->>'revision')::int,(d->>'eventId')::uuid,d->>'termsSha256',a.contract_key,b->>'contractId',load_date,arrival_date,p_actor,p_auth,p_sid,b->>'idempotencyKey',body_hash,p_request,p_correlation);
 return portal_private.monitoring_deal_draft_plan_result_v1(a.id,d);
end $f$;
revoke all on function portal_private.monitoring_deal_draft_save_v1(uuid,uuid,uuid,uuid,jsonb,uuid,uuid) from public,anon,authenticated,service_role;
commit;
