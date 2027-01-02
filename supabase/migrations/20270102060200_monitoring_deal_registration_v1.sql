begin;
-- The direct owner explicitly registers a previously resource-attested,
-- accepted application. This records the actual attestation, not a supplier
-- response or independent proof; no product/load/finance/document approval.
-- Verified identical read-only current production and pinned historical
-- fixture source bodies. Do not patch a different revision merely because
-- it happens to contain an old anchor.
do $m$ declare x record;actual text;begin
 for x in select * from (values
 ('portal_private.application_business_row_v2(uuid)','dc7dd406890a0d37f2c6d8e53971368b30e462edd89e1e9856f9f6c18fb5d9a7'),
 ('portal_private.client_published_offer_line_guard_v1()','2bcf80b276448adcca6da33eb83f9eeb53605a649943065dbc7787ca62e9ecb8'),
 ('portal_private.client_published_offer_state_guard_v1()','826d507df6bf983913a012700fe6eba58984125f86f04ffa7db8420d51d644e9'),
 ('portal_private.guard_owner_application_status_boundary_v2()','e9bfbcab0666f147a8986b85c30af908bffdf6cb1e26664b565c5abab7488e4e')) q(signature,expected)
 loop select encode(sha256(convert_to(p.prosrc,'UTF8')),'hex') into actual from pg_proc p where p.oid=to_regprocedure(x.signature);if actual is distinct from x.expected then raise exception 'MONITORING_REGISTRATION_SOURCE_DRIFT: %',x.signature;end if;end loop;
end $m$;
create table portal_private.monitoring_deal_registrations_v1(
 event_id uuid primary key default gen_random_uuid(),
 application_key uuid not null unique references portal_private.client_application_registry_v2(application_key),application_id text not null unique,
 deal_key uuid not null unique references portal_private.deals(id),deal_id text not null unique,registration_id text not null unique,
 client_key uuid not null references portal_private.clients(id),contract_key uuid not null references portal_private.contracts(id),contract_id text not null,
 response_event_id uuid not null references portal_private.client_request_response_events_v1(event_id),response_revision integer not null check(response_revision>0),
 consent_event_id uuid not null references portal_private.client_request_response_events_v1(event_id),terms_sha256 text not null check(terms_sha256~'^[a-f0-9]{64}$'),
 terms_snapshot jsonb not null,payment_plan_snapshot jsonb not null,plan_event_id uuid not null unique references portal_private.monitoring_deal_draft_plan_events_v1(event_id),plan_revision integer not null check(plan_revision>0),
 planned_loading_date date not null,planned_arrival_date date not null check(planned_arrival_date>planned_loading_date),
 resource_evidence_kind text not null check(resource_evidence_kind='OWNER_ATTESTATION'),external_resource_proof_verified boolean not null check(not external_resource_proof_verified),
 actor_user_id uuid not null,actor_auth_id uuid not null,actor_session_id uuid not null,idempotency_key text not null,request_sha256 text not null check(request_sha256~'^[a-f0-9]{64}$'),
 request_id uuid not null,correlation_id uuid not null,registered_at timestamptz not null default clock_timestamp(),unique(actor_user_id,idempotency_key)
);
alter table portal_private.monitoring_deal_registrations_v1 enable row level security;
revoke all on portal_private.monitoring_deal_registrations_v1 from public,anon,authenticated,service_role;
create trigger immutable_monitoring_deal_registration_v1 before update or delete on portal_private.monitoring_deal_registrations_v1 for each row execute function portal_private.guard_application_append_only_v2();

-- Do not borrow the application-numbering Operations identity. The real
-- current direct Admin must also hold the existing Operations REGISTER grant.
create function portal_private.monitoring_deal_register_actor_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_imp uuid) returns boolean
language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $f$
begin
 perform portal_private.client_request_admin_actor_v1(p_actor,p_auth,p_sid,p_imp);
 perform 1 from portal_private.portal_user_roles pr join auth.sessions se on se.id=p_sid and se.user_id=p_auth where pr.user_id=p_actor and pr.role::text='ADMIN' and pr.status::text='ACTIVE' and pr.revoked_at is null and (se.not_after is null or se.not_after>now()) for share of pr,se;if not found then return false;end if;
 perform 1 from portal_private.staff_user_roles r join portal_private.staff_role_domain_permissions p on p.functional_role=r.functional_role
 join portal_private.portal_users u on u.id=r.user_id
 where r.user_id=p_actor and r.functional_role::text='OPERATIONS_DIRECTOR' and r.status::text='ACTIVE' and r.revoked_at is null and not coalesce(r.qa_only,false)
 and u.status::text='ACTIVE' and p.authority_domain='DEAL' and p.action='REGISTER' and p.allowed for share of r,p,u;
 return found and portal_private.staff_user_has_domain_action(p_actor,'DEAL','REGISTER');
end $f$;
revoke all on function portal_private.monitoring_deal_register_actor_v1(uuid,uuid,uuid,uuid) from public,anon,authenticated,service_role;

-- Only contractual planned shares and exact trigger, not a financial
-- obligation or an invoice. A planned shipment trigger is not a due date;
-- onward arrival is not substituted for the commercial delivery basis.
create function portal_private.monitoring_registration_payment_plan_v1(t jsonb,loading date) returns jsonb
language plpgsql immutable set search_path=pg_catalog as $f$
declare p jsonb:=t->'payment';pre int;bal int;trigger_code text;rows jsonb:='[]'::jsonb;cur text:=t#>>'{price,currency}';
begin
 pre:=(p->>'prepaymentPercent')::int; if pre is null or pre<0 or pre>100 or cur is null then raise exception 'MONITORING_REGISTRATION_PAYMENT_SOURCE_REQUIRED';end if;
 bal:=100-pre;
 if p->>'kind'='PUBLISHED' then
  if bal is distinct from (p#>>'{option,balancePercent}')::int or pre is distinct from (p#>>'{option,advancePercent}')::int then raise exception 'MONITORING_REGISTRATION_PAYMENT_SOURCE_CONFLICT';end if;
  trigger_code:=p#>>'{option,balanceTrigger}';if trigger_code is null or trigger_code not in ('SHIPMENT_DATE','BORDER_CROSSING','DAP_DELIVERY','DELIVERY','DOCUMENTS_RECEIVED','PREPAYMENT') then raise exception 'MONITORING_REGISTRATION_PAYMENT_SOURCE_CONFLICT';end if;
 elsif p->>'kind'<>'REQUESTED' or p->>'kind' is null then raise exception 'MONITORING_REGISTRATION_PAYMENT_SOURCE_CONFLICT';end if;
 if pre>0 then rows:=rows||jsonb_build_array(jsonb_build_object('kind','PREPAYMENT','sharePercent',pre,'trigger','PREPAYMENT','plannedTriggerDate',null,'plannedDueDate',null,'bankingDays',p->'bankingDays','deferralDays',null,'amount',null,'currency',cur,'amountConfirmed',false));end if;
 if bal>0 then rows:=rows||jsonb_build_array(jsonb_build_object('kind','BALANCE','sharePercent',bal,'trigger',trigger_code,'plannedTriggerDate',case when trigger_code='SHIPMENT_DATE' then loading end,'plannedDueDate',null,'bankingDays',p->'bankingDays','deferralDays',p->'deferralDays','amount',null,'currency',cur,'amountConfirmed',false));end if;
 return jsonb_build_object('source','ACCEPTED_TERMS_PLAN_V1','nonbinding',true,'obligationCreated',false,'rows',rows);
end $f$;
revoke all on function portal_private.monitoring_registration_payment_plan_v1(jsonb,date) from public,anon,authenticated,service_role;

-- The one narrow new relationship. Used only by the two historical guards;
-- the source, price mode, proposed price, legacy workflow and lines remain
-- immutable/nonbinding. The deal itself is genuine, separately registered.
create function portal_private.monitoring_registration_link_valid_v1(p_application uuid,p_deal uuid) returns boolean
language sql stable security definer set search_path=pg_catalog,portal_private as $f$
 select exists(select 1 from portal_private.monitoring_deal_registrations_v1 m
 join portal_private.client_applications a on a.id=m.application_key and a.application_id=m.application_id and a.client_key=m.client_key and a.contract_key=m.contract_key
 join portal_private.deals d on d.id=m.deal_key and d.deal_id=m.deal_id and d.client_key=m.client_key and d.contract_key=m.contract_key
 join portal_private.monitoring_deal_draft_plan_events_v1 p on p.event_id=m.plan_event_id and p.application_key=m.application_key and p.revision=m.plan_revision and p.source_response_event_id=m.response_event_id and p.source_response_revision=m.response_revision and p.source_terms_sha256=m.terms_sha256 and p.contract_key=m.contract_key and p.contract_id=m.contract_id and p.planned_loading_date=m.planned_loading_date and p.planned_arrival_date=m.planned_arrival_date
 join portal_private.client_request_response_events_v1 e on e.event_id=m.response_event_id and e.application_key=m.application_key and e.revision=m.response_revision and e.terms_sha256=m.terms_sha256 and e.terms=m.terms_snapshot
 join portal_private.client_request_response_events_v1 c on c.event_id=m.consent_event_id and c.application_key=m.application_key and c.terms_sha256=m.terms_sha256 and c.created_at<=e.created_at
 where m.application_key=p_application and m.deal_key=p_deal and a.price_mode::text in ('REQUEST_PUBLISHED_OFFER','REQUEST_ALTERNATIVE_INQUIRY') and m.resource_evidence_kind='OWNER_ATTESTATION' and not m.external_resource_proof_verified
 and m.payment_plan_snapshot=portal_private.monitoring_registration_payment_plan_v1(e.terms,p.planned_loading_date) and e.terms_sha256=portal_private.client_published_offer_sha_v1(e.terms) and not exists(select 1 from portal_private.client_request_response_events_v1 n where n.application_key=m.application_key and n.revision>e.revision) and not exists(select 1 from portal_private.monitoring_deal_draft_plan_events_v1 n where n.application_key=m.application_key and n.revision>p.revision)
 and e.action='CONFIRM_RESOURCE' and e.state_after='RESOURCE_CONFIRMED' and e.actor_role::text='ADMIN' and e.decision_evidence->>'kind'='OWNER_ATTESTATION' and e.decision_evidence->>'acceptedTermsSha256'=m.terms_sha256
 and (c.action='CLIENT_ACCEPT' and c.actor_role::text='CLIENT' or c.action='DECIDE' and c.actor_role::text='ADMIN' and c.state_after='RESOURCE_PENDING' and c.decision_evidence->>'kind'='APPROVED_EXACT_ORIGINALLY_REQUESTED_TERMS'));
$f$;
revoke all on function portal_private.monitoring_registration_link_valid_v1(uuid,uuid) from public,anon,authenticated,service_role;

-- Narrowly extend the exact current guards; do not remove or bypass them.
-- Source drift aborts migration, rather than silently replacing unknown code.
do $m$ declare d text;anchor text;addition text;begin
 select pg_get_functiondef('portal_private.guard_owner_application_status_boundary_v2()'::regprocedure) into d;
 anchor:='if new.status::text=''DEAL_REGISTERED'' and new.status is distinct from old.status then';
 addition:='\n  if old.price_mode::text in (''REQUEST_PUBLISHED_OFFER'',''REQUEST_ALTERNATIVE_INQUIRY'') and old.linked_deal_key is null and new.linked_deal_key is not null and new.decision_by is not distinct from old.decision_by and new.decision_reason is not distinct from old.decision_reason and new.decision_at is not distinct from old.decision_at and portal_private.monitoring_registration_link_valid_v1(new.id,new.linked_deal_key) then return new; end if;';
 if length(d)-length(replace(d,anchor,''))<>length(anchor) then raise exception 'MONITORING_REGISTRATION_OWNER_GUARD_DRIFT';end if;
 execute replace(d,anchor,anchor||replace(addition,'\n',E'\n'));
 select pg_get_functiondef('portal_private.client_published_offer_state_guard_v1()'::regprocedure) into d;
 anchor:='or new.proposed_currency is not null or new.linked_deal_key is not null';
 addition:='or new.proposed_currency is not null or (new.linked_deal_key is not null and not (new.status::text=''DEAL_REGISTERED'' and portal_private.monitoring_registration_link_valid_v1(new.id,new.linked_deal_key)))';
 if length(d)-length(replace(d,anchor,''))<>length(anchor) then raise exception 'MONITORING_REGISTRATION_STATE_GUARD_DRIFT';end if;d:=replace(d,anchor,addition);
 anchor:='or new.status::text not in (''SUBMITTED'',''UNDER_REVIEW'',''REJECTED'',''CANCELLED'')';
 addition:='or (new.status::text not in (''SUBMITTED'',''UNDER_REVIEW'',''REJECTED'',''CANCELLED'') and not (new.status::text=''DEAL_REGISTERED'' and portal_private.monitoring_registration_link_valid_v1(new.id,new.linked_deal_key))) or (old.linked_deal_key is not null and (new.linked_deal_key is distinct from old.linked_deal_key or new.status is distinct from old.status))';
 if length(d)-length(replace(d,anchor,''))<>length(anchor) then raise exception 'MONITORING_REGISTRATION_STATE_GUARD_DRIFT';end if;execute replace(d,anchor,addition);
 select pg_get_functiondef('portal_private.client_published_offer_line_guard_v1()'::regprocedure) into d;
 anchor:='then raise exception ''PUBLISHED_OFFER_REQUEST_NOT_AGREEMENT'';end if;';
 addition:='then if tg_table_name=''deal_registrations'' and tg_op=''INSERT'' then if exists(select 1 from portal_private.monitoring_deal_registrations_v1 m where m.application_key=new.application_key and m.deal_key=new.deal_key and m.registration_id=new.registration_id and m.actor_user_id=new.registered_by and new.registration_mode=''OPERATIONS_REGISTRATION'' and new.source_version=''MONITORING_REGISTRATION_V1'' and portal_private.monitoring_registration_link_valid_v1(m.application_key,m.deal_key)) then return new;end if;end if; raise exception ''PUBLISHED_OFFER_REQUEST_NOT_AGREEMENT'';end if;';
 if length(d)-length(replace(d,anchor,''))<>length(anchor) then raise exception 'MONITORING_REGISTRATION_LINE_GUARD_DRIFT';end if;execute replace(d,anchor,addition);
end $m$;

-- Keep source response immutable; canonical registered rows are completed.
do $m$ declare d text;anchor text;begin
 select pg_get_functiondef('portal_private.application_business_row_v2(uuid)'::regprocedure) into d;
 anchor:='case v->>''state'' when ''REVIEW'' then ''NEW'' when ''COUNTER_PENDING'' then ''WORK'' when ''RESOURCE_PENDING'' then ''DECISION'' when ''RESOURCE_CONFIRMED'' then ''DECISION'' else ''COMPLETED'' end';
 if length(d)-length(replace(d,anchor,''))<>length(anchor) then raise exception 'MONITORING_REGISTRATION_PROJECTION_DRIFT';end if;
 d:=replace(d,anchor,'case when b->>''deal_id'' is not null then ''COMPLETED'' else '||anchor||' end');
 anchor:='return b||jsonb_build_object(''request_response'',v,';
 if length(d)-length(replace(d,anchor,''))<>length(anchor) then raise exception 'MONITORING_REGISTRATION_PROJECTION_DRIFT';end if;
 execute replace(d,anchor,'return b||coalesce((select jsonb_build_object(''monitoring_registration'',jsonb_build_object(''dealId'',m.deal_id,''registrationId'',m.registration_id,''registeredAt'',m.registered_at,''termsSha256'',m.terms_sha256,''responseRevision'',m.response_revision,''responseEventId'',m.response_event_id,''draftRevision'',m.plan_revision,''plannedLoadingDate'',m.planned_loading_date,''plannedArrivalDate'',m.planned_arrival_date,''resourceEvidence'',m.resource_evidence_kind,''externalProofVerified'',false,''paymentPlan'',m.payment_plan_snapshot)) from portal_private.monitoring_deal_registrations_v1 m where m.application_key=p_application_key and m.deal_id=b->>''deal_id'' and portal_private.monitoring_registration_link_valid_v1(m.application_key,m.deal_key)),''{}''::jsonb)||jsonb_build_object(''request_response'',v,');
end $m$;

create function portal_private.monitoring_deal_registration_receipt_v1(m portal_private.monitoring_deal_registrations_v1) returns jsonb
language sql stable set search_path=pg_catalog,portal_private as $f$
 select jsonb_build_object('applicationId',m.application_id,'dealId',m.deal_id,'registrationId',m.registration_id,'eventId',m.event_id,'registeredAt',m.registered_at,'termsSha256',m.terms_sha256,'draftRevision',m.plan_revision,'resourceEvidence','OWNER_ATTESTATION','externalProofVerified',false,'financeCreated',false,'documentsCreated',false)
$f$;
revoke all on function portal_private.monitoring_deal_registration_receipt_v1(portal_private.monitoring_deal_registrations_v1) from public,anon,authenticated,service_role;

-- All authoritative objects must exist together at commit; no partial Deal.
create function portal_private.monitoring_deal_registration_complete_v1() returns trigger
language plpgsql security definer set search_path=pg_catalog,portal_private as $f$
begin
 if not portal_private.monitoring_registration_link_valid_v1(new.application_key,new.deal_key)
 or not exists(select 1 from portal_private.client_applications a where a.id=new.application_key and a.linked_deal_key=new.deal_key and a.status::text='DEAL_REGISTERED' and a.proposed_price is null and a.proposed_currency is null)
 or not exists(select 1 from portal_private.deal_registrations r where r.application_key=new.application_key and r.deal_key=new.deal_key and r.registration_id=new.registration_id and r.registered_by=new.actor_user_id and r.registration_mode='OPERATIONS_REGISTRATION' and r.source_version='MONITORING_REGISTRATION_V1')
 or not exists(select 1 from portal_private.owner_deal_workflow w where w.deal_key=new.deal_key)
 or not exists(select 1 from portal_private.resource_decisions r join portal_private.client_request_response_events_v1 e on e.event_id=new.response_event_id where r.deal_key=new.deal_key and r.decision_state='RESOURCE_CONFIRMED' and r.supplier_response_key is null and r.decided_by=e.actor_user_id and r.decided_at=e.created_at and r.source_system='MONITORING_OWNER_ATTESTATION' and r.source_version='MONITORING_REGISTRATION_V1')
 or not exists(select 1 from portal_private.audit_events a where a.actor_user_id=new.actor_user_id and a.actor_role::text='OPERATIONS_DIRECTOR' and a.action='DEAL_REGISTER_V12' and a.entity_type='DEAL' and a.entity_id=new.deal_id and a.request_id=new.request_id and a.correlation_id=new.correlation_id and a.metadata->>'monitoring_registration_event'=new.event_id::text and nullif(a.metadata->>'delta_id','') is not null)
 or not exists(select 1 from portal_private.client_application_registry_v2 r join portal_private.client_intake_v1 i on i.intake_id=r.primary_intake_id join portal_private.client_intake_audit_v1 t on t.intake_id=i.intake_id where r.application_key=new.application_key and not i.task_required and t.event_type='MONITORING_DEAL_REGISTERED' and t.details->>'registrationEventId'=new.event_id::text)
 then raise exception 'MONITORING_REGISTRATION_INCOMPLETE';end if;
 return null;
end $f$;
revoke all on function portal_private.monitoring_deal_registration_complete_v1() from public,anon,authenticated,service_role;
create constraint trigger monitoring_deal_registration_complete_v1 after insert on portal_private.monitoring_deal_registrations_v1 deferrable initially deferred for each row execute function portal_private.monitoring_deal_registration_complete_v1();

-- Read/save wrapper only extends actual capability; old routes remain valid
-- during rollout. A saved complete plan and actual existing role are required.
create function portal_private.monitoring_deal_draft_registration_capability_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_imp uuid,r jsonb) returns jsonb
language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $f$
declare allowed boolean:=false;today date:=(now() at time zone 'Asia/Bishkek')::date;
begin
 allowed:=portal_private.monitoring_deal_register_actor_v1(p_actor,p_auth,p_sid,p_imp) and (r#>>'{plan,revision}')::int>0 and r#>>'{plan,eventId}' is not null and (r#>>'{plan,plannedLoadingDate}')::date>=today and (r#>>'{plan,plannedArrivalDate}')::date>(r#>>'{plan,plannedLoadingDate}')::date;
 return jsonb_set(r,'{actions,register}',to_jsonb(coalesce(allowed,false)));
end $f$;
revoke all on function portal_private.monitoring_deal_draft_registration_capability_v1(uuid,uuid,uuid,uuid,jsonb) from public,anon,authenticated,service_role;
create function portal_private.monitoring_deal_draft_read_v2(p_actor uuid,p_auth uuid,p_sid uuid,p_imp uuid,b jsonb) returns jsonb language sql volatile security definer set search_path=pg_catalog,portal_private as $f$
 select portal_private.monitoring_deal_draft_registration_capability_v1(p_actor,p_auth,p_sid,p_imp,portal_private.monitoring_deal_draft_read_v1(p_actor,p_auth,p_sid,p_imp,b));
$f$;
create function portal_private.monitoring_deal_draft_save_v2(p_actor uuid,p_auth uuid,p_sid uuid,p_imp uuid,b jsonb,p_request uuid,p_correlation uuid) returns jsonb language sql volatile security definer set search_path=pg_catalog,portal_private as $f$
 select portal_private.monitoring_deal_draft_registration_capability_v1(p_actor,p_auth,p_sid,p_imp,portal_private.monitoring_deal_draft_save_v1(p_actor,p_auth,p_sid,p_imp,b,p_request,p_correlation));
$f$;
revoke all on function portal_private.monitoring_deal_draft_read_v2(uuid,uuid,uuid,uuid,jsonb),portal_private.monitoring_deal_draft_save_v2(uuid,uuid,uuid,uuid,jsonb,uuid,uuid) from public,anon,authenticated,service_role;

-- Close the one canonical intake task consumed by real registration. The
-- existing task-required policy already returns false for a linked Deal.
create function portal_private.monitoring_registration_close_task_v1(m portal_private.monitoring_deal_registrations_v1) returns void language plpgsql security definer set search_path=pg_catalog,portal_private as $f$
declare a portal_private.client_applications%rowtype;i portal_private.client_intake_v1%rowtype;t portal_private.staff_tasks%rowtype;old_status text;n integer;
begin
 select * into strict a from portal_private.client_applications where id=m.application_key and application_id=m.application_id and linked_deal_key=m.deal_key and status::text='DEAL_REGISTERED' and price_mode::text in ('REQUEST_PUBLISHED_OFFER','REQUEST_ALTERNATIVE_INQUIRY');
 if not portal_private.monitoring_registration_link_valid_v1(a.id,m.deal_key) then raise exception 'MONITORING_REGISTRATION_TASK_CONFLICT';end if;
 select i0.* into strict i from portal_private.client_application_registry_v2 r join portal_private.client_intake_v1 i0 on i0.intake_id=r.primary_intake_id where r.application_key=a.id and r.retired_at is null and i0.application_key=a.id and i0.source_internal_key=a.id and i0.source_record_id=a.application_id and i0.source_kind='CLIENT_APPLICATION' and i0.actionable_type in ('PUBLISHED_OFFER_REQUEST','ALTERNATIVE_INQUIRY_REQUEST') and i0.client_key=a.client_key and i0.contract_key=a.contract_key and i0.responsible_role::text='OPERATIONS_DIRECTOR' and i0.routing_state='APPLIED' for update of i0;
 perform 1 from portal_private.client_intake_routing_outbox_v1 q where q.intake_id=i.intake_id and q.stage_key='RESPONSIBLE_ROLE_ROUTING' and q.state='APPLIED' for update;if not found then raise exception 'MONITORING_REGISTRATION_TASK_CONFLICT';end if;
 if (select count(*) from portal_private.client_intake_task_links_v1 l where l.intake_id=i.intake_id)<>1 then raise exception 'MONITORING_REGISTRATION_TASK_CONFLICT';end if;
 select st.* into strict t from portal_private.client_intake_task_links_v1 l join portal_private.staff_tasks st on st.id=l.staff_task_id where l.intake_id=i.intake_id and l.stage_key='RESPONSIBLE_ROLE_ROUTING' and st.application_key=a.id and st.client_key=a.client_key and st.contract_key=a.contract_key and st.assigned_functional_role::text='OPERATIONS_DIRECTOR' and st.source_type='CLIENT_INTAKE' and st.source_object_id=i.intake_id::text and not coalesce(st.qa_only,false) for update of st;
 old_status:=t.status::text;
 if old_status in ('NEW','ACKNOWLEDGED','IN_PROGRESS','WAITING') then
  update portal_private.staff_tasks set status='CLOSED'::portal_private.staff_task_status_enum,updated_at=now() where id=t.id and status::text=old_status;get diagnostics n=row_count;if n<>1 then raise exception 'MONITORING_REGISTRATION_TASK_CONFLICT';end if;
 elsif old_status not in ('DECIDED','COMPLETED','REJECTED','CLOSED') then raise exception 'MONITORING_REGISTRATION_TASK_CONFLICT';end if;
 update portal_private.client_intake_v1 set task_required=false,updated_at=now() where intake_id=i.intake_id;
 insert into portal_private.client_intake_audit_v1(intake_id,event_type,stage_key,details) values(i.intake_id,'MONITORING_DEAL_REGISTERED','RESPONSIBLE_ROLE_ROUTING',jsonb_build_object('registrationEventId',m.event_id,'responseEventId',m.response_event_id,'applicationId',m.application_id,'dealId',m.deal_id,'taskId',t.task_id,'oldTaskStatus',old_status,'finalTaskStatus',case when old_status in ('NEW','ACKNOWLEDGED','IN_PROGRESS','WAITING') then 'CLOSED' else old_status end,'source','AUTHENTIC_MONITORING_REGISTRATION'));
exception when no_data_found or too_many_rows then raise exception 'MONITORING_REGISTRATION_TASK_CONFLICT';
end $f$;
revoke all on function portal_private.monitoring_registration_close_task_v1(portal_private.monitoring_deal_registrations_v1) from public,anon,authenticated,service_role;

create function portal_private.monitoring_deal_register_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_imp uuid,b jsonb,p_request uuid,p_correlation uuid) returns jsonb
language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $f$
declare a portal_private.client_applications%rowtype;e portal_private.client_request_response_events_v1%rowtype;c portal_private.client_request_response_events_v1%rowtype;p portal_private.monitoring_deal_draft_plan_events_v1%rowtype;m portal_private.monitoring_deal_registrations_v1%rowtype;d jsonb;fp text;dk uuid;did text;rid text;deltaid text;today date:=(now() at time zone 'Asia/Bishkek')::date;
begin
 if jsonb_typeof(b) is distinct from 'object' or (select count(*) from jsonb_object_keys(b))<>10 or not(b ?& array['applicationId','expectedRevision','expectedEventId','expectedTermsSha256','expectedDraftRevision','expectedDraftEventId','contractId','plannedLoadingDate','plannedArrivalDate','idempotencyKey']) or length(b::text)>2400
 or jsonb_typeof(b->'applicationId')<>'string' or coalesce(b->>'applicationId','')!~'^.+-IN-[0-9]{4}-[0-9]{3,}$' or length(b->>'applicationId')>160
 or jsonb_typeof(b->'expectedRevision')<>'number' or coalesce(b->>'expectedRevision','')!~'^[1-9][0-9]{0,8}$' or coalesce(b->>'expectedTermsSha256','')!~'^[a-f0-9]{64}$'
 or jsonb_typeof(b->'expectedDraftRevision')<>'number' or coalesce(b->>'expectedDraftRevision','')!~'^[1-9][0-9]{0,8}$' or exists(select 1 from jsonb_each(b) z where z.key in ('expectedEventId','expectedDraftEventId') and (jsonb_typeof(z.value)<>'string' or z.value#>>'{}'!~'^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$'))
 or jsonb_typeof(b->'contractId')<>'string' or coalesce(b->>'contractId','')='' or length(b->>'contractId')>120 or b->>'contractId'<>btrim(b->>'contractId') or coalesce(b->>'idempotencyKey','')!~'^[A-Za-z0-9._:-]{1,150}$' or jsonb_typeof(b->'idempotencyKey')<>'string'
 or exists(select 1 from jsonb_each(b) z where z.key in ('plannedLoadingDate','plannedArrivalDate') and (jsonb_typeof(z.value)<>'string' or z.value#>>'{}'!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$')) or p_request is null or p_correlation is null then raise exception 'MONITORING_REGISTRATION_INVALID';end if;
 if not portal_private.monitoring_deal_register_actor_v1(p_actor,p_auth,p_sid,p_imp) then raise exception 'MONITORING_REGISTRATION_SCOPE_DENIED';end if;
 perform pg_advisory_xact_lock(hashtextextended('RONA_MONITORING_DRAFT_V1:'||(b->>'applicationId'),0));
 select * into a from portal_private.client_applications where application_id=b->>'applicationId' and price_mode::text in ('REQUEST_PUBLISHED_OFFER','REQUEST_ALTERNATIVE_INQUIRY') for update;
 if not found then raise exception 'MONITORING_REGISTRATION_SCOPE_DENIED';end if;
 perform portal_private.assert_new_business_cooperation_v1(a.client_key);
 perform portal_private.application_operations_authority_v2();
 perform 1 from portal_private.client_published_offer_request_policy_v1 where singleton and enabled and nullif(btrim(approval_reference),'') is not null for share;if not found then raise exception 'PUBLISHED_OFFER_REQUEST_NOT_ENABLED';end if;
 perform 1 from portal_private.clients cl join portal_private.contracts ct on ct.client_key=cl.id where cl.id=a.client_key and ct.id=a.contract_key and cl.lifecycle_state::text='ACTIVE' and cl.authority_state::text in ('CONFIRMED','VERIFIED') and ct.lifecycle_state::text='ACTIVE' and ct.authority_state::text in ('CONFIRMED','VERIFIED') and ct.contract_status='ACTIVE' and ct.signed_contract_confirmed_at is not null and nullif(btrim(ct.current_external_contract_number),'') is not null and (ct.effective_from is null or ct.effective_from<=now()::date) and (ct.effective_to is null or ct.effective_to>=now()::date) for share of cl,ct; if not found then raise exception 'MONITORING_REGISTRATION_SCOPE_DENIED';end if;
 fp:=portal_private.client_published_offer_sha_v1(b);
 select * into m from portal_private.monitoring_deal_registrations_v1 where application_key=a.id;
 if found then
  if m.request_sha256 is distinct from fp or m.idempotency_key is distinct from b->>'idempotencyKey' or m.actor_user_id is distinct from p_actor or m.actor_auth_id is distinct from p_auth or not portal_private.monitoring_registration_link_valid_v1(a.id,m.deal_key) or a.linked_deal_key is distinct from m.deal_key or a.status::text<>'DEAL_REGISTERED' then raise exception 'MONITORING_REGISTRATION_ALREADY_REGISTERED';end if;
  return portal_private.monitoring_deal_registration_receipt_v1(m);
 end if;
 if exists(select 1 from portal_private.monitoring_deal_registrations_v1 x where x.actor_user_id=p_actor and x.idempotency_key=b->>'idempotencyKey') then raise exception 'MONITORING_REGISTRATION_IDEMPOTENCY_CONFLICT';end if;
 d:=portal_private.client_request_deal_draft_preview_v1(p_actor,p_auth,p_sid,p_imp,jsonb_build_object('applicationId',b->'applicationId','expectedRevision',b->'expectedRevision','expectedEventId',b->'expectedEventId','expectedTermsSha256',b->'expectedTermsSha256'));
 if d#>>'{contract,contractId}' is distinct from b->>'contractId' then raise exception 'MONITORING_REGISTRATION_CONTRACT_CONFLICT';end if;
 select * into p from portal_private.monitoring_deal_draft_plan_events_v1 where application_key=a.id order by revision desc limit 1;
 if not found or p.revision<>(b->>'expectedDraftRevision')::int or p.event_id::text is distinct from b->>'expectedDraftEventId' or p.source_response_revision is distinct from (d->>'revision')::int or p.source_response_event_id::text is distinct from d->>'eventId' or p.source_terms_sha256 is distinct from d->>'termsSha256' or p.contract_key is distinct from a.contract_key or p.contract_id is distinct from b->>'contractId' then raise exception 'MONITORING_REGISTRATION_DRAFT_STALE_CAS';end if;
 if p.planned_loading_date is null or p.planned_arrival_date is null or p.planned_loading_date<today or p.planned_arrival_date<=p.planned_loading_date or p.planned_loading_date::text is distinct from b->>'plannedLoadingDate' or p.planned_arrival_date::text is distinct from b->>'plannedArrivalDate' then raise exception 'MONITORING_REGISTRATION_DRAFT_DATES_REQUIRED';end if;
 select * into strict e from portal_private.client_request_response_events_v1 where event_id=p.source_response_event_id and application_key=a.id;
 select * into strict c from portal_private.client_request_response_events_v1 where event_id=(d#>>'{clientConsent,eventId}')::uuid and application_key=a.id;
 if e.decision_evidence->>'kind'<>'OWNER_ATTESTATION' or e.decision_evidence->>'externalProofVerified' is distinct from 'false' or c.terms_sha256 is distinct from e.terms_sha256 or d#>>'{resource,externalProofVerified}' is distinct from 'false' then raise exception 'MONITORING_REGISTRATION_RESOURCE_CONFLICT';end if;
 if not portal_private.monitoring_deal_register_actor_v1(p_actor,p_auth,p_sid,p_imp) then raise exception 'MONITORING_REGISTRATION_SCOPE_DENIED';end if;
 -- Same canonical counter/registration/shell primitives and actual actor as
 -- server_executive_register_deal_v12. No legacy accepted-status spoof.
 did:=portal_private.next_deal_business_id();rid:='REG-'||did;
 insert into portal_private.deals(deal_id,client_key,contract_key,business_status,opened_at,source_system,source_version,source_timestamp,authority_state,lifecycle_state,v,road_destination_address)
 values(did,a.client_key,a.contract_key,'REGISTERED',now(),'OPERATIONS_REGISTRATION','MONITORING_REGISTRATION_V1',now(),'CONFIRMED','ACTIVE',a.v,a.road_destination_address) returning id into dk;
 insert into portal_private.owner_deal_workflow(deal_key) values(dk);
 insert into portal_private.monitoring_deal_registrations_v1(application_key,application_id,deal_key,deal_id,registration_id,client_key,contract_key,contract_id,response_event_id,response_revision,consent_event_id,terms_sha256,terms_snapshot,payment_plan_snapshot,plan_event_id,plan_revision,planned_loading_date,planned_arrival_date,resource_evidence_kind,external_resource_proof_verified,actor_user_id,actor_auth_id,actor_session_id,idempotency_key,request_sha256,request_id,correlation_id)
 values(a.id,a.application_id,dk,did,rid,a.client_key,a.contract_key,p.contract_id,e.event_id,e.revision,c.event_id,e.terms_sha256,e.terms,portal_private.monitoring_registration_payment_plan_v1(e.terms,p.planned_loading_date),p.event_id,p.revision,p.planned_loading_date,p.planned_arrival_date,'OWNER_ATTESTATION',false,p_actor,p_auth,p_sid,b->>'idempotencyKey',fp,p_request,p_correlation) returning * into m;
 if not portal_private.monitoring_registration_link_valid_v1(a.id,dk) then raise exception 'MONITORING_REGISTRATION_SOURCE_CONFLICT';end if;
 insert into portal_private.deal_registrations(registration_id,application_key,deal_key,registered_by,registered_at,registration_mode,source_system,source_version)
 values(rid,a.id,dk,p_actor,m.registered_at,'OPERATIONS_REGISTRATION','STAFF_WORKSPACE','MONITORING_REGISTRATION_V1');
 update portal_private.client_applications set linked_deal_key=dk,status='DEAL_REGISTERED',lifecycle_state='ACTIVE',updated_at=now() where id=a.id;
 -- The actual existing attestation becomes the canonical resource decision;
 -- the supplier-response field stays NULL and no supplier document is created.
 insert into portal_private.resource_decisions(resource_decision_id,deal_key,supplier_response_key,decision_state,decision_reason,decided_by,decided_at,source_system,source_version)
 values('RDEC-'||did,dk,null,'RESOURCE_CONFIRMED','Recorded owner attestation from accepted request response '||e.event_id::text||'; no independent supplier proof.',e.actor_user_id,e.created_at,'MONITORING_OWNER_ATTESTATION','MONITORING_REGISTRATION_V1');
 perform portal_private.monitoring_registration_close_task_v1(m);
 deltaid:=portal_private.record_applied_delta_internal(p_actor,'OPERATIONS_DIRECTOR'::portal_private.staff_functional_role_enum,'DEAL','REGISTER','DEAL',did,'DEAL_REGISTRATION','{}'::jsonb,jsonb_build_object('application_id',a.application_id,'registration_id',rid,'response_event_id',e.event_id,'terms_sha256',e.terms_sha256,'plan_event_id',p.event_id,'resource_evidence','OWNER_ATTESTATION','external_proof_verified',false),portal_private.canonical_target_snapshot('DEAL',did),'APPLY:DEAL_REGISTRATION:'||did||':'||p_request::text,p_request,p_correlation);
 insert into portal_private.audit_events(actor_user_id,actor_role,action,entity_type,entity_id,request_id,correlation_id,metadata) values(p_actor,'OPERATIONS_DIRECTOR','DEAL_REGISTER_V12','DEAL',did,p_request,p_correlation,jsonb_build_object('application_id',a.application_id,'registration_id',rid,'delta_id',deltaid,'monitoring_registration_event',m.event_id,'resource_evidence','OWNER_ATTESTATION','external_proof_verified',false,'finance_created',false,'documents_created',false));
 return portal_private.monitoring_deal_registration_receipt_v1(m);
end $f$;
revoke all on function portal_private.monitoring_deal_register_v1(uuid,uuid,uuid,uuid,jsonb,uuid,uuid) from public,anon,authenticated,service_role;
commit;
