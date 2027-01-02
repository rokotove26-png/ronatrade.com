begin;
-- Owner-approved, operation-specific extension for a selected CLIENT company
-- with no available portal user. The existing ADMIN_ENTITY preview is still
-- read-only for every other mutation. Real administrator identity is retained;
-- no portal user, role or binding is fabricated.
alter table portal_private.client_published_offer_requests_v1
 add column request_subject_mode text,
 add constraint client_published_offer_admin_entity_provenance_v1
 check(request_subject_mode is null or (request_subject_mode='ADMIN_ENTITY' and impersonation_id is not null and effective_user_id=actor_user_id));
alter table portal_private.client_alternative_inquiries_v1
 add column request_subject_mode text,
 add constraint client_alternative_admin_entity_provenance_v1
 check(request_subject_mode is null or (request_subject_mode='ADMIN_ENTITY' and impersonation_id is not null and effective_user_id=actor_user_id));

-- Same available-user predicate as Admin entity chooser. An old entity-only
-- preview may not be used to circumvent a subsequently available Client user.
create function portal_private.client_admin_entity_request_scope_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_effective uuid,p_imp uuid,p_client text,p_contract text)
returns table(client_key uuid,contract_key uuid,correlation_id uuid)
language sql stable security definer set search_path=pg_catalog,portal_private as $f$
 select cl.id,ct.id,ais.correlation_id
 from portal_private.admin_impersonation_sessions ais
 join auth.sessions a_s on a_s.id=p_sid and a_s.user_id=p_auth and (a_s.not_after is null or a_s.not_after>clock_timestamp())
 join portal_private.portal_users actor on actor.id=p_actor
 cross join lateral portal_private.resolve_portal_auth(p_auth,p_sid) z
 join portal_private.clients cl on cl.id=ais.target_client_key and cl.client_id=p_client
 join portal_private.contracts ct on ct.client_key=cl.id and ct.contract_id=p_contract
 where ais.id=p_imp and ais.actor_admin_portal_user_id=p_actor and ais.actor_admin_auth_user_id=p_auth and ais.actor_admin_session_id=p_sid
 and ais.effective_portal_user_id=p_effective and p_effective=p_actor and ais.effective_role::text='CLIENT' and ais.target_agent_person_key is null
 and ais.metadata->>'subjectMode'='ADMIN_ENTITY' and ais.metadata->'readOnly'='true'::jsonb
 and ais.status='ACTIVE' and ais.ended_at is null and ais.started_at<=clock_timestamp() and ais.expires_at>clock_timestamp()
 and z.portal_user_id=p_actor and z.session_allowed and 'ADMIN'=any(z.roles::text[])
 and actor.status='ACTIVE' and actor.lifecycle_state='ACTIVE' and actor.authority_state in ('CONFIRMED','VERIFIED')
 and cl.lifecycle_state='ACTIVE' and cl.authority_state in ('CONFIRMED','VERIFIED')
 and exists(select 1 from portal_private.client_card_profiles cp where cp.client_key=cl.id)
 and ct.contract_status='ACTIVE' and ct.lifecycle_state='ACTIVE' and ct.authority_state in ('CONFIRMED','VERIFIED')
 and ct.signed_contract_confirmed_at is not null and nullif(btrim(ct.current_external_contract_number),'') is not null
 and (ct.effective_from is null or ct.effective_from<=now()::date)
 and (ct.effective_to is null or ct.effective_to>=now()::date)
 and not exists(
   select 1 from portal_private.client_user_bindings b
   join portal_private.portal_users u on u.id=b.user_id
   join portal_private.portal_user_roles r on r.user_id=u.id and r.role='CLIENT' and r.status='ACTIVE' and r.revoked_at is null
   where b.client_key=cl.id and b.status='ACTIVE' and b.revoked_at is null
   and b.valid_from<=now() and (b.valid_to is null or b.valid_to>now()) and b.lifecycle_state='ACTIVE'
   and portal_private.client_user_has_contract_access(u.id,b.contract_key,now())
   and u.status='ACTIVE' and u.lifecycle_state='ACTIVE' and u.authority_state='CONFIRMED')
 and not portal_private.risk_monitor_company_suspended_v1(cl.id)
$f$;
revoke all on function portal_private.client_admin_entity_request_scope_v1(uuid,uuid,uuid,uuid,uuid,text,text) from public,anon,authenticated,service_role;

create function portal_private.client_request_admin_entity_mode_v1(p_imp uuid) returns text
language sql stable security definer set search_path=pg_catalog,portal_private as $f$
 select 'ADMIN_ENTITY'::text from portal_private.admin_impersonation_sessions i
 where i.id=p_imp and i.metadata->>'subjectMode'='ADMIN_ENTITY'
$f$;
revoke all on function portal_private.client_request_admin_entity_mode_v1(uuid) from public,anon,authenticated,service_role;

-- Serialize the new, rare entity-only write against session termination and
-- user/contract eligibility changes. NOWAIT fails closed instead of blocking
-- a concurrent account/role update. Existing direct/PORTAL_USER calls never
-- take these locks. The established exact scope is checked again after locking.
create function portal_private.client_request_admin_entity_lock_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_effective uuid,p_imp uuid,p_client text,p_contract text) returns void
language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $f$
declare s record; rechecked record;
begin
 if portal_private.client_request_admin_entity_mode_v1(p_imp) is null then return;end if;
 select * into strict s from portal_private.client_admin_entity_request_scope_v1(p_actor,p_auth,p_sid,p_effective,p_imp,p_client,p_contract);
 lock table portal_private.client_user_bindings,portal_private.portal_user_roles,portal_private.portal_users,portal_private.contracts in share mode nowait;
 perform 1 from portal_private.admin_impersonation_sessions where id=p_imp for share nowait;
 perform 1 from auth.sessions where id=p_sid and user_id=p_auth for share nowait;
 perform 1 from portal_private.clients where id=s.client_key for share nowait;
 select * into strict rechecked from portal_private.client_admin_entity_request_scope_v1(p_actor,p_auth,p_sid,p_effective,p_imp,p_client,p_contract);
 if (s.client_key,s.contract_key,s.correlation_id) is distinct from (rechecked.client_key,rechecked.contract_key,rechecked.correlation_id) then raise exception 'PUBLISHED_OFFER_SCOPE_DENIED';end if;
exception when no_data_found or too_many_rows then raise exception 'PUBLISHED_OFFER_SCOPE_DENIED';
when lock_not_available then raise exception 'PUBLISHED_OFFER_SCOPE_CONFLICT';
end $f$;
revoke all on function portal_private.client_request_admin_entity_lock_v1(uuid,uuid,uuid,uuid,uuid,text,text) from public,anon,authenticated,service_role;

-- Only the request capability/preview/submit guard is extended. Normal
-- direct client and real-user impersonation branches remain byte-identical.
do $f$ declare src text; anchor text; reg regprocedure;begin
 select pg_get_functiondef('portal_private.client_published_offer_scope_v1(uuid,uuid,uuid,uuid,uuid,text,text)'::regprocedure) into src;
 anchor:=$old$ if p_imp is not null then
  return query select a.client_key$old$;
 if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'ADMIN_ENTITY_REQUEST_SCOPE_SOURCE_CONFLICT';end if;
 execute replace(src,anchor,$new$ if p_imp is not null then
  if portal_private.client_request_admin_entity_mode_v1(p_imp) is not null then
   return query select a.client_key,a.contract_key,a.correlation_id from portal_private.client_admin_entity_request_scope_v1(p_actor,p_auth,p_sid,p_effective,p_imp,p_client,p_contract) a;
   if not found then raise exception 'PUBLISHED_OFFER_SCOPE_DENIED';end if;
   return;
  end if;
  return query select a.client_key$new$);
 foreach reg in array array['portal_private.client_submit_published_offer_request_v1(uuid,uuid,uuid,uuid,uuid,jsonb,uuid,uuid)'::regprocedure,'portal_private.client_submit_alternative_inquiry_v1(uuid,uuid,uuid,uuid,uuid,jsonb,uuid,uuid)'::regprocedure] loop
  select pg_get_functiondef(reg) into src;
  anchor:=$old$ select * into strict s from portal_private.client_published_offer_scope_v1(p_actor,p_auth,p_sid,p_effective,p_imp,p_body->>'clientId',p_body->>'contractId');$old$;
  if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'ADMIN_ENTITY_REQUEST_SUBMIT_SCOPE_SOURCE_CONFLICT';end if;
  src:=replace(src,anchor,anchor||$new$
 perform portal_private.client_request_admin_entity_lock_v1(p_actor,p_auth,p_sid,p_effective,p_imp,p_body->>'clientId',p_body->>'contractId');$new$);
  anchor:='effective_user_id,impersonation_id,request_id,correlation_id)';
  if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'ADMIN_ENTITY_REQUEST_PROVENANCE_SOURCE_CONFLICT';end if;
  src:=replace(src,anchor,'effective_user_id,impersonation_id,request_id,correlation_id,request_subject_mode)');
  anchor:='p_effective,p_imp,p_request,coalesce(s.correlation_id,p_correlation));';
  if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'ADMIN_ENTITY_REQUEST_PROVENANCE_VALUE_CONFLICT';end if;
  src:=replace(src,anchor,'p_effective,p_imp,p_request,coalesce(s.correlation_id,p_correlation),portal_private.client_request_admin_entity_mode_v1(p_imp));');
  -- An entity-only attempt may not replay a different actor or abandoned
  -- preview, and another actor cannot take credit for the entity request.
  -- Existing legacy/direct receipt behavior remains unchanged otherwise.
  anchor:='if x.request_sha256<>fp then';
  if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'ADMIN_ENTITY_REQUEST_REPLAY_SOURCE_CONFLICT';end if;
  src:=replace(src,anchor,$new$if x.request_sha256<>fp or
   ((x.request_subject_mode='ADMIN_ENTITY' or portal_private.client_request_admin_entity_mode_v1(p_imp)='ADMIN_ENTITY') is true and
    (x.request_subject_mode is distinct from portal_private.client_request_admin_entity_mode_v1(p_imp) or x.actor_user_id is distinct from p_actor or x.actor_auth_id is distinct from p_auth or x.actor_session_id is distinct from p_sid or x.impersonation_id is distinct from p_imp)) then$new$);
  anchor:=$old$'impersonation_session_id',p_imp,$old$;
  if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'ADMIN_ENTITY_REQUEST_AUDIT_SOURCE_CONFLICT';end if;
  -- Keep genuine prior audit keys; entity audit explicitly has no client
  -- principal or client consent. Add metadata only to new entity-origin writes.
  src:=replace(src,anchor,anchor);
  if reg='portal_private.client_submit_published_offer_request_v1(uuid,uuid,uuid,uuid,uuid,jsonb,uuid,uuid)'::regprocedure then
   anchor:=$old$'nonbinding',true,'request_fingerprint',fp));$old$;
   if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'ADMIN_ENTITY_REQUEST_AUDIT_FIELDS_CONFLICT';end if;
   src:=replace(src,anchor,$new$'nonbinding',true,'request_fingerprint',fp)||
   case when portal_private.client_request_admin_entity_mode_v1(p_imp)='ADMIN_ENTITY' then jsonb_build_object('request_subject_mode','ADMIN_ENTITY','origin','ADMIN_ON_BEHALF_OF_CLIENT_ENTITY','client_portal_user_id',null,'client_consent',false,'target_client_key',s.client_key,'target_contract_key',s.contract_key) else '{}'::jsonb end);$new$);
  else
   anchor:=$old$'request_fingerprint',fp,'nonbinding',true));$old$;
   if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'ADMIN_ENTITY_REQUEST_AUDIT_FIELDS_CONFLICT';end if;
   src:=replace(src,anchor,$new$'request_fingerprint',fp,'nonbinding',true)||
   case when portal_private.client_request_admin_entity_mode_v1(p_imp)='ADMIN_ENTITY' then jsonb_build_object('request_subject_mode','ADMIN_ENTITY','origin','ADMIN_ON_BEHALF_OF_CLIENT_ENTITY','client_portal_user_id',null,'client_consent',false,'target_client_key',s.client_key,'target_contract_key',s.contract_key) else '{}'::jsonb end);$new$);
  end if;
  execute src;
 end loop;

 -- A new entity-only request is a nonbinding demand recorded by Admin, not
 -- actual Client consent, even if the owner subsequently proposes the same
 -- terms. Keep it COUNTER_PENDING until an authentic authorized Client accepts.
 -- Genuine direct Client requests and all existing events are untouched.
 select pg_get_functiondef('portal_private.client_request_admin_response_v1(uuid,uuid,uuid,uuid,jsonb,uuid,uuid)'::regprocedure) into src;
 anchor:=$old$  state_after:=case when same then 'RESOURCE_PENDING' else 'COUNTER_PENDING' end;$old$;
 if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'ADMIN_ENTITY_REQUEST_CONSENT_SOURCE_CONFLICT';end if;
 execute replace(src,anchor,$new$  if exists(select 1 from portal_private.client_published_offer_requests_v1 x where x.application_key=a.id and x.impersonation_id is not null)
  or exists(select 1 from portal_private.client_alternative_inquiries_v1 x where x.application_key=a.id and x.impersonation_id is not null) then
   same:=false;
  end if;
$new$||anchor);
end $f$;

-- New explicit Admin action has immutable actor, target and preview provenance.
alter table portal_private.client_request_response_events_v1
 drop constraint client_request_response_events_v1_action_check,
 add constraint client_request_response_events_v1_action_check check(action in ('DECIDE','CLIENT_ACCEPT','CLIENT_DECLINE','REJECT','CONFIRM_RESOURCE','REFUSE_RESOURCE','ADMIN_ON_BEHALF_ACCEPT','ADMIN_ON_BEHALF_DECLINE')),
 add column request_impersonation_id uuid,
 add column request_subject_mode text,
 add column target_client_key uuid,
 add column target_contract_key uuid,
 add column request_effective_user_id uuid,
 add constraint client_request_admin_on_behalf_provenance_v1 check((
 case when action in ('ADMIN_ON_BEHALF_ACCEPT','ADMIN_ON_BEHALF_DECLINE') then
  actor_role='ADMIN' and request_impersonation_id is not null and request_subject_mode in ('PORTAL_USER','ADMIN_ENTITY')
  and target_client_key is not null and target_contract_key is not null and request_effective_user_id is not null
  and (request_subject_mode<>'ADMIN_ENTITY' or request_effective_user_id=actor_user_id)
  and decision_evidence->'clientPersonallyConsented'='false'::jsonb
  and decision_evidence->>'kind'=case when action='ADMIN_ON_BEHALF_ACCEPT' then 'ADMIN_ON_BEHALF_ACCEPTANCE' else 'ADMIN_ON_BEHALF_DECLINED_TERMINAL' end
 else request_impersonation_id is null and request_subject_mode is null and target_client_key is null and target_contract_key is null and request_effective_user_id is null end) is true);
create function portal_private.client_request_admin_on_behalf_response_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_effective uuid,p_imp uuid,b jsonb,p_request uuid,p_correlation uuid) returns jsonb language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $f$
declare a portal_private.client_applications%rowtype;s record;rechecked record;o jsonb;v jsonb;prior portal_private.client_request_response_events_v1%rowtype;e portal_private.client_request_response_events_v1%rowtype;k text;action text;next_state text;fp text; subject_mode text;
begin
 if p_imp is null or p_actor is null or p_effective is null then raise exception 'REQUEST_RESPONSE_CLIENT_SCOPE_DENIED';end if;
 if jsonb_typeof(b) is distinct from 'object' or (select count(*) from jsonb_object_keys(b))<>8 or not(b ?& array['applicationId','clientId','contractId','expectedRevision','expectedEventId','expectedTermsSha256','action','idempotencyKey']) or p_request is null or p_correlation is null or length(b::text)>8000 or coalesce(b->>'applicationId','')!~'^.+-IN-[0-9]{4}-[0-9]{3,}$' or coalesce(b->>'idempotencyKey','')!~'^[A-Za-z0-9._:-]{1,150}$' or coalesce(b->>'expectedRevision','')!~'^[1-9][0-9]{0,8}$' or jsonb_typeof(b->'expectedRevision')<>'number' or coalesce(b->>'expectedEventId','')!~'^[a-f0-9-]{36}$' or coalesce(b->>'expectedTermsSha256','')!~'^[a-f0-9]{64}$' or b->>'action' not in ('ADMIN_ON_BEHALF_ACCEPT','ADMIN_ON_BEHALF_DECLINE') then raise exception 'REQUEST_RESPONSE_INVALID';end if;
 k:=b->>'idempotencyKey';action:=b->>'action';fp:=portal_private.client_published_offer_sha_v1(b);
 perform 1 from portal_private.client_published_offer_request_policy_v1 where singleton and enabled and nullif(btrim(approval_reference),'') is not null for share;if not found then raise exception 'PUBLISHED_OFFER_REQUEST_NOT_ENABLED';end if;
 perform portal_private.application_operations_authority_v2();
 select * into strict s from portal_private.client_published_offer_scope_v1(p_actor,p_auth,p_sid,p_effective,p_imp,b->>'clientId',b->>'contractId');
 select * into a from portal_private.client_applications where application_id=b->>'applicationId' and client_key=s.client_key and contract_key=s.contract_key and price_mode::text in ('REQUEST_PUBLISHED_OFFER','REQUEST_ALTERNATIVE_INQUIRY') and lifecycle_state::text='ACTIVE';if not found then raise exception 'REQUEST_RESPONSE_CLIENT_SCOPE_DENIED';end if;
 perform pg_advisory_xact_lock(hashtextextended('RONA_REQUEST_RESPONSE:'||a.id::text,0));
 perform 1 from portal_private.admin_impersonation_sessions where id=p_imp for share nowait;if not found then raise exception 'REQUEST_RESPONSE_CLIENT_SCOPE_DENIED';end if;
 perform 1 from auth.sessions where id=p_sid and user_id=p_auth for share nowait;if not found then raise exception 'REQUEST_RESPONSE_CLIENT_SCOPE_DENIED';end if;
 select coalesce(metadata->>'subjectMode','PORTAL_USER') into strict subject_mode from portal_private.admin_impersonation_sessions where id=p_imp;
 if subject_mode not in ('PORTAL_USER','ADMIN_ENTITY') then raise exception 'REQUEST_RESPONSE_CLIENT_SCOPE_DENIED';end if;
 perform portal_private.client_request_admin_entity_lock_v1(p_actor,p_auth,p_sid,p_effective,p_imp,b->>'clientId',b->>'contractId');
 lock table portal_private.client_user_bindings,portal_private.portal_user_roles,portal_private.portal_users,portal_private.contracts in share mode nowait;
 perform 1 from portal_private.clients where id=s.client_key for share nowait;

 select * into strict rechecked from portal_private.client_published_offer_scope_v1(p_actor,p_auth,p_sid,p_effective,p_imp,b->>'clientId',b->>'contractId');if (s.client_key,s.contract_key) is distinct from (rechecked.client_key,rechecked.contract_key) then raise exception 'REQUEST_RESPONSE_CLIENT_SCOPE_DENIED';end if;
 select * into a from portal_private.client_applications where id=a.id and client_key=s.client_key and contract_key=s.contract_key and lifecycle_state::text='ACTIVE' for update;if not found then raise exception 'REQUEST_RESPONSE_CLIENT_SCOPE_DENIED';end if;
 o:=portal_private.client_request_original_terms_v1(a.id);if o is null then raise exception 'REQUEST_RESPONSE_SOURCE_MISSING';end if;
 perform portal_private.assert_new_business_cooperation_v1(a.client_key);
 select * into e from portal_private.client_request_response_events_v1 x where x.application_key=a.id and x.actor_role='ADMIN' and x.idempotency_key=k;
 if found then if e.request_sha256<>fp or e.actor_user_id<>p_actor or e.actor_auth_id<>p_auth or e.actor_session_id<>p_sid or e.request_impersonation_id is distinct from p_imp or e.request_effective_user_id is distinct from p_effective then raise exception 'REQUEST_RESPONSE_IDEMPOTENCY_CONFLICT';end if;return jsonb_build_object('eventId',e.event_id,'revision',e.revision,'state',e.state_after,'termsSha256',e.terms_sha256,'nonbindingWorkflow',true,'dealAuthorized',false);end if;
 select * into prior from portal_private.client_request_response_events_v1 where application_key=a.id order by revision desc limit 1;
 if not found or prior.revision<>(b->>'expectedRevision')::integer or prior.event_id::text is distinct from b->>'expectedEventId' or prior.terms_sha256 is distinct from b->>'expectedTermsSha256' then raise exception 'REQUEST_RESPONSE_STALE_CAS';end if;
 if prior.state_after<>'COUNTER_PENDING' or prior.action<>'DECIDE' or prior.actor_role<>'ADMIN' or prior.source_sha256<>o->>'sourceSha256' then raise exception 'REQUEST_RESPONSE_INVALID_TRANSITION';end if;
 if a.proposed_price is not null or a.proposed_currency is not null or a.linked_deal_key is not null or exists(select 1 from portal_private.application_lines l where l.application_key=a.id) or exists(select 1 from portal_private.deal_registrations l where l.application_key=a.id) then raise exception 'REQUEST_RESPONSE_LEGACY_AGREEMENT_CONFLICT';end if;
 if action='ADMIN_ON_BEHALF_ACCEPT' then next_state:='RESOURCE_PENDING';else next_state:='CLOSED';end if;
 insert into portal_private.client_request_response_events_v1(application_key,application_id,revision,prior_event_id,source_sha256,action,state_after,terms,terms_sha256,decision_evidence,actor_role,actor_user_id,actor_auth_id,actor_session_id,idempotency_key,request_sha256,request_id,correlation_id,request_impersonation_id,request_subject_mode,target_client_key,target_contract_key,request_effective_user_id)
 values(a.id,a.application_id,prior.revision+1,prior.event_id,o->>'sourceSha256',action,next_state,prior.terms,prior.terms_sha256,jsonb_build_object('kind',case when action='ADMIN_ON_BEHALF_ACCEPT' then 'ADMIN_ON_BEHALF_ACCEPTANCE' else 'ADMIN_ON_BEHALF_DECLINED_TERMINAL' end,'counterEventId',prior.event_id,'counterRevision',prior.revision,'counterTermsSha256',prior.terms_sha256,'clientPersonallyConsented',false,'targetClientKey',s.client_key,'targetContractKey',s.contract_key),'ADMIN',p_actor,p_auth,p_sid,k,fp,p_request,p_correlation,p_imp,subject_mode,s.client_key,s.contract_key,p_effective) returning * into e;
 return jsonb_build_object('eventId',e.event_id,'revision',e.revision,'state',e.state_after,'termsSha256',e.terms_sha256,'nonbindingWorkflow',true,'dealAuthorized',false);
exception when no_data_found or too_many_rows then raise exception 'REQUEST_RESPONSE_CLIENT_SCOPE_DENIED';
when lock_not_available then raise exception 'REQUEST_RESPONSE_SCOPE_CONFLICT';
end $f$;
revoke all on function portal_private.client_request_admin_on_behalf_response_v1(uuid,uuid,uuid,uuid,uuid,jsonb,uuid,uuid) from public,anon,authenticated,service_role;


do $f$ declare src text; anchor text;begin
 select pg_get_functiondef('portal_private.client_request_response_view_v1(uuid)'::regprocedure) into src;
 anchor:=$old$when action='CLIENT_ACCEPT' then 'AUTHENTIC_CLIENT_ACCEPTANCE' else 'ORIGINAL_TERMS_ALREADY_REQUESTED'$old$;
 if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'ADMIN_RESPONSE_VIEW_SOURCE_CONFLICT';end if;
 src:=replace(src,anchor,$new$when action='CLIENT_ACCEPT' then 'AUTHENTIC_CLIENT_ACCEPTANCE' when action='ADMIN_ON_BEHALF_ACCEPT' then 'ADMIN_ON_BEHALF' else 'ORIGINAL_TERMS_ALREADY_REQUESTED'$new$);
 anchor:=$old$(action='CLIENT_ACCEPT' or action='DECIDE' and state_after='RESOURCE_PENDING')$old$;
 if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'ADMIN_RESPONSE_VIEW_SOURCE_CONFLICT';end if;
 execute replace(src,anchor,$new$(action in ('CLIENT_ACCEPT','ADMIN_ON_BEHALF_ACCEPT') or action='DECIDE' and state_after='RESOURCE_PENDING')$new$);
 select pg_get_functiondef('portal_private.monitoring_registration_link_valid_v1(uuid,uuid)'::regprocedure) into src;
 anchor:=$old$c.action='CLIENT_ACCEPT' and c.actor_role::text='CLIENT' or c.action='DECIDE'$old$;
 if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'ADMIN_RESPONSE_REGISTRATION_SOURCE_CONFLICT';end if;
 execute replace(src,anchor,$new$c.action='CLIENT_ACCEPT' and c.actor_role::text='CLIENT' or
 c.action='ADMIN_ON_BEHALF_ACCEPT' and c.actor_role::text='ADMIN' and c.state_after='RESOURCE_PENDING'
 and c.request_impersonation_id is not null and c.request_subject_mode in ('PORTAL_USER','ADMIN_ENTITY')
 and c.request_effective_user_id is not null and c.target_client_key=m.client_key and c.target_contract_key=m.contract_key
 and c.decision_evidence->'clientPersonallyConsented'='false'::jsonb and c.decision_evidence->>'kind'='ADMIN_ON_BEHALF_ACCEPTANCE'
 and exists(select 1 from portal_private.client_request_response_events_v1 prior where prior.event_id=c.prior_event_id and prior.application_key=c.application_key and prior.action='DECIDE' and prior.state_after='COUNTER_PENDING' and prior.revision+1=c.revision and prior.terms_sha256=c.terms_sha256 and prior.source_sha256=c.source_sha256 and prior.event_id::text=c.decision_evidence->>'counterEventId' and prior.revision::text=c.decision_evidence->>'counterRevision' and prior.terms_sha256=c.decision_evidence->>'counterTermsSha256')
 or c.action='DECIDE'$new$);
end $f$;
commit;
