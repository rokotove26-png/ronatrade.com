begin;
-- Disabled until an independently approved release activates the dedicated
-- source-locked request workflow. No legacy publication item is fabricated.
create table portal_private.client_published_offer_request_policy_v1(
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 approval_reference text,
 check(not enabled or nullif(btrim(approval_reference),'') is not null)
);
insert into portal_private.client_published_offer_request_policy_v1 values(true,false,null);
alter table portal_private.client_published_offer_request_policy_v1 enable row level security;
revoke all on portal_private.client_published_offer_request_policy_v1 from public,anon,authenticated,service_role;

create table portal_private.client_published_offer_requests_v1(
 application_key uuid primary key references portal_private.client_application_registry_v2(application_key) deferrable initially deferred,
 application_id text not null unique,client_key uuid not null,contract_key uuid not null,
 idempotency_key text not null,request_sha256 text not null check(request_sha256~'^[a-f0-9]{64}$'),
 publication_revision bigint not null references portal_private.formula_price_publications_v1(publication_revision),
 publication_fingerprint text not null check(publication_fingerprint~'^[a-f0-9]{64}$'),
 published_at timestamptz not null,sale_sha256 text not null check(sale_sha256~'^[a-f0-9]{64}$'),
 sale jsonb not null,payment_option jsonb not null,requested_tonnes numeric(20,3) not null check(requested_tonnes>0),
 requested_wagons integer not null check(requested_wagons>0),original_tonnes numeric(20,3) not null check(original_tonnes>0),planning_snapshot jsonb not null,consignee text,consignee_destination jsonb,comment text,payment_terms text not null,
 actor_user_id uuid not null,actor_auth_id uuid not null,actor_session_id uuid not null,
 effective_user_id uuid not null,impersonation_id uuid,request_id uuid not null,correlation_id uuid not null,
 created_at timestamptz not null default clock_timestamp(),unique(client_key,contract_key,idempotency_key)
);
alter table portal_private.client_published_offer_requests_v1 enable row level security;
revoke all on portal_private.client_published_offer_requests_v1 from public,anon,authenticated,service_role;
create trigger client_published_offer_request_immutable_v1 before update or delete on portal_private.client_published_offer_requests_v1 for each row execute function portal_private.guard_application_append_only_v2();

-- Separate immutable alternative demand ledger; no source sale is presumed
-- applicable. Own proposed amount is a customer assertion in request JSON,
-- not a canonical proposed/agreed price row or a finance obligation.
create table portal_private.client_alternative_inquiries_v1(
 application_key uuid primary key references portal_private.client_application_registry_v2(application_key) deferrable initially deferred,
 application_id text not null unique,client_key uuid not null,contract_key uuid not null,idempotency_key text not null,
 request_sha256 text not null check(request_sha256~'^[a-f0-9]{64}$'),request_payload jsonb not null,source_snapshot jsonb not null,
 actor_user_id uuid not null,actor_auth_id uuid not null,actor_session_id uuid not null,effective_user_id uuid not null,impersonation_id uuid,request_id uuid not null,correlation_id uuid not null,
 created_at timestamptz not null default clock_timestamp(),unique(client_key,contract_key,idempotency_key)
);
alter table portal_private.client_alternative_inquiries_v1 enable row level security;
revoke all on portal_private.client_alternative_inquiries_v1 from public,anon,authenticated,service_role;
create trigger client_alternative_inquiry_immutable_v1 before update or delete on portal_private.client_alternative_inquiries_v1 for each row execute function portal_private.guard_application_append_only_v2();

-- Preserve the exact old three branches. Nonbinding has no numeric agreed
-- price/currency and no legacy publication FK. No application_lines row is
-- created until an independently authorized future offer-agreement workflow.
alter table portal_private.client_applications drop constraint client_applications_price_mode_fields;
alter table portal_private.client_applications add constraint client_applications_price_mode_fields check(
 ((price_mode::text='CLIENT_PROPOSED_PRICE' and proposed_currency is not null and (proposed_price is not null or source_price_mode='NEGOTIATED_LINE_LEVEL'))
 or price_mode::text='ACCEPT_PUBLISHED_PRICE'
 or (price_mode::text='REQUEST_DELIVERED_PRICE' and ((proposed_price is null and proposed_currency is null) or (proposed_price is not null and proposed_currency is not null)))
 or (price_mode::text in ('REQUEST_PUBLISHED_OFFER','REQUEST_ALTERNATIVE_INQUIRY') and proposed_price is null and proposed_currency is null and source_publication_id is null and source_publication_item_id is null and source_price_mode=price_mode::text)));

-- Distinct actionable type, existing responsible role and routing obligations.
-- Do not infer price agreement by reusing PUBLISHED_PRICE_APPLICATION.
create or replace function portal_private.client_intake_actionable_type_v1(p_source_kind text,p_source_event_type text,p_source_payload jsonb)
returns text language sql immutable set search_path=pg_catalog,portal_private as $f$
 select case
 when p_source_kind='CLIENT_APPLICATION' and upper(coalesce(p_source_payload->>'price_mode',''))='REQUEST_ALTERNATIVE_INQUIRY' then 'ALTERNATIVE_INQUIRY_REQUEST'
 when p_source_kind='CLIENT_APPLICATION' and upper(coalesce(p_source_payload->>'price_mode',''))='REQUEST_PUBLISHED_OFFER' then 'PUBLISHED_OFFER_REQUEST'
 when p_source_kind='CLIENT_APPLICATION' and upper(coalesce(p_source_payload->>'price_mode',''))='ACCEPT_PUBLISHED_PRICE' then 'PUBLISHED_PRICE_APPLICATION'
 when p_source_kind='CLIENT_APPLICATION' and upper(coalesce(p_source_payload->>'price_mode',''))='CLIENT_PROPOSED_PRICE' then 'CLIENT_PROPOSED_PRICE_APPLICATION'
 when p_source_kind='CLIENT_APPLICATION' then 'UNSUPPORTED_PRICE_MODE'
 when p_source_kind='PORTAL_REVERSE_EVENT' and nullif(upper(trim(coalesce(p_source_payload->>'message_type',''))),'') is not null then upper(trim(p_source_payload->>'message_type'))
 else upper(trim(coalesce(p_source_event_type,'UNKNOWN_CLIENT_ACTIONABLE'))) end
$f$;
-- Candidate routing policy mirrors existing role and flags exactly, not a new
-- privilege. Fail closed if the actual predecessor isn't unique/active.
do $f$
begin
 if (select count(*) from portal_private.client_intake_routing_registry_v1 where source_kind='CLIENT_APPLICATION' and actionable_type='PUBLISHED_PRICE_APPLICATION' and responsible_role::text='OPERATIONS_DIRECTOR' and task_required and acknowledgement_required and client_visible and admin_visible and effective_at<=now() and (disabled_at is null or disabled_at>now()))<>1 then raise exception 'PUBLISHED_OFFER_ROUTING_SOURCE_REQUIRED';end if;
 insert into portal_private.client_intake_routing_registry_v1(policy_key,source_kind,actionable_type,responsible_role,task_required,client_visible,admin_visible,acknowledgement_required,priority,effective_at)
 select 'CLIENT_PUBLISHED_OFFER_REQUEST_V1',source_kind,'PUBLISHED_OFFER_REQUEST',responsible_role,task_required,client_visible,admin_visible,acknowledgement_required,priority,now()
 from portal_private.client_intake_routing_registry_v1 where source_kind='CLIENT_APPLICATION' and actionable_type='PUBLISHED_PRICE_APPLICATION' and responsible_role::text='OPERATIONS_DIRECTOR' and task_required and acknowledgement_required and client_visible and admin_visible and effective_at<=now() and (disabled_at is null or disabled_at>now());
 insert into portal_private.client_intake_routing_registry_v1(policy_key,source_kind,actionable_type,responsible_role,task_required,client_visible,admin_visible,acknowledgement_required,priority,effective_at)
 select 'CLIENT_ALTERNATIVE_INQUIRY_V1',source_kind,'ALTERNATIVE_INQUIRY_REQUEST',responsible_role,task_required,client_visible,admin_visible,acknowledgement_required,priority,now()
 from portal_private.client_intake_routing_registry_v1 where source_kind='CLIENT_APPLICATION' and actionable_type='PUBLISHED_PRICE_APPLICATION' and responsible_role::text='OPERATIONS_DIRECTOR' and task_required and acknowledgement_required and client_visible and admin_visible and effective_at<=now() and (disabled_at is null or disabled_at>now());
end $f$;

create function portal_private.client_published_offer_sha_v1(p jsonb)
returns text language sql immutable set search_path=pg_catalog as $f$
 select encode(sha256(convert_to(p::text,'UTF8')),'hex')
$f$;
revoke all on function portal_private.client_published_offer_sha_v1(jsonb) from public,anon,authenticated,service_role;

create function portal_private.client_published_offer_payment_terms_v1(sale jsonb,opt jsonb)
returns text language plpgsql immutable set search_path=pg_catalog as $f$
declare t text; trigger_code text;
begin
 if not exists(select 1 from jsonb_array_elements(sale->'buyerPayments') x where x=opt) then raise exception 'PUBLISHED_OFFER_PAYMENT_OPTION_REQUIRED';end if;
 trigger_code:=opt->>'balanceTrigger';
 if opt->>'advancePercent'='100' then t:='100% предоплата';
 else
  t:=(opt->>'advancePercent')||'/'||(opt->>'balancePercent')||' '||case trigger_code
   when 'SHIPMENT_DATE' then 'при отгрузке' when 'BORDER_CROSSING' then 'при пересечении границы'
   when 'DAP_DELIVERY' then 'при поставке DAP' when 'DELIVERY' then 'при поставке'
   when 'DOCUMENTS_RECEIVED' then 'при получении документов' else null end;
 end if;
 if nullif(t,'') is null then raise exception 'PUBLISHED_OFFER_PAYMENT_OPTION_REQUIRED';end if;
 if sale->>'paymentDeadlineBankingDays' is not null then t:=t||'; '||(sale->>'paymentDeadlineBankingDays')||' банк. дн.';end if;
 return t;
end $f$;
revoke all on function portal_private.client_published_offer_payment_terms_v1(jsonb,jsonb) from public,anon,authenticated,service_role;

-- Source validator for INSERT exception. The private immutable row must
-- already exist in the same transaction, match every materialized field,
-- and still be the current sale snapshot. A GUC alone grants nothing.
create function portal_private.client_published_offer_insert_valid_v1(a portal_private.client_applications)
returns boolean language sql stable security definer set search_path=pg_catalog,portal_private as $f$
 select exists(select 1 from portal_private.client_published_offer_requests_v1 x
 join portal_private.formula_price_publications_v1 p on p.publication_revision=x.publication_revision
 where x.application_key=a.id and x.application_id=a.application_id and x.client_key=a.client_key and x.contract_key=a.contract_key
 and p.publication_revision=(select max(publication_revision) from portal_private.formula_price_publications_v1)
 and p.fingerprint=x.publication_fingerprint and p.published_at=x.published_at and 'CLIENT'=any(p.audience)
 and x.sale_sha256=portal_private.client_published_offer_sha_v1(x.sale)
 and (select count(*) from jsonb_array_elements(p.items) e where portal_private.formula_price_sale_projection_v1(e)=x.sale)=1
 and (x.sale->>'validFrom')::date<=(now() at time zone 'Asia/Bishkek')::date and (x.sale->>'validTo')::date>=(now() at time zone 'Asia/Bishkek')::date
 and x.sale->>'transport'='RAIL' and x.requested_wagons>=(x.sale->>'minimumWagons')::integer
 and x.planning_snapshot=portal_private.client_vehicle_planning_confirm_v1(x.sale,x.original_tonnes,x.planning_snapshot)
 and (x.planning_snapshot->>'submissionTonnes')::numeric=x.requested_tonnes and (x.planning_snapshot->>'plannedVehicleCount')::integer=x.requested_wagons
 and (x.consignee_destination is not distinct from portal_private.client_published_consignee_destination_v1(x.consignee_destination-'authority'-'versionId'-'sourceSha256'))
 and a.product=x.sale->>'product' and a.quantity_tonnes=x.requested_tonnes and a.v='rail'
 and a.delivery_basis=x.sale->>'basis' and a.destination=(x.sale->>'destinationCountryCode')||' / '||(x.sale->>'destination')
 and a.delivery_period_from=(x.sale->>'validFrom')::date and a.delivery_period_to=(x.sale->>'validTo')::date
 and a.payment_terms=x.payment_terms and x.payment_terms=portal_private.client_published_offer_payment_terms_v1(x.sale,x.payment_option)
 and a.price_mode::text='REQUEST_PUBLISHED_OFFER' and a.source_price_mode='REQUEST_PUBLISHED_OFFER' and a.source_submission_state='PUBLISHED_OFFER_REQUEST_V1:'||x.idempotency_key
 and a.status::text='SUBMITTED' and a.authority_state::text='SOURCE_RECEIVED' and a.lifecycle_state::text='ACTIVE'
 and a.source_system='CLIENT_PORTAL' and a.source_version='PUBLISHED_OFFER_REQUEST_V1'
 and a.proposed_price is null and a.proposed_currency is null and a.linked_deal_key is null
 and a.source_publication_item_id is null and a.source_publication_id is null and a.source_intake_key is null
 and a.road_destination_address is null and a.submitted_at is not null
 and exists(select 1 from portal_private.client_published_offer_request_policy_v1 where singleton and enabled and nullif(btrim(approval_reference),'') is not null))
$f$;
revoke all on function portal_private.client_published_offer_insert_valid_v1(portal_private.client_applications) from public,anon,authenticated,service_role;

create function portal_private.client_alternative_inquiry_insert_valid_v1(a portal_private.client_applications)
returns boolean language plpgsql stable security definer set search_path=pg_catalog,portal_private as $f$
declare x portal_private.client_alternative_inquiries_v1%rowtype;v jsonb;
begin
 select * into x from portal_private.client_alternative_inquiries_v1 where application_key=a.id;
 if not found or x.application_id is distinct from a.application_id or x.client_key is distinct from a.client_key or x.contract_key is distinct from a.contract_key then return false;end if;
 v:=portal_private.client_alternative_inquiry_snapshot_v1(x.request_payload);
 return v=x.source_snapshot and x.request_sha256=portal_private.client_published_offer_sha_v1(x.request_payload)
 and a.product=v->>'product' and a.quantity_tonnes=(v->>'quantityTonnes')::numeric and a.v=lower(v->>'transport')
 and a.delivery_basis=v->>'basis' and a.destination=(v#>>'{destination,countryCode}')||' / '||(v#>>'{destination,name}')
 and a.road_destination_address is not distinct from case when v->>'transport'='ROAD' then v#>>'{destination,name}' end
 and a.delivery_period_from is not distinct from (v#>>'{deliveryPeriod,from}')::date and a.delivery_period_to is not distinct from (v#>>'{deliveryPeriod,to}')::date
 and a.payment_terms='REQUESTED_TERMS_PENDING_RONA' and a.price_mode::text='REQUEST_ALTERNATIVE_INQUIRY' and a.source_price_mode='REQUEST_ALTERNATIVE_INQUIRY'
 and a.source_submission_state='ALTERNATIVE_INQUIRY_V1:'||x.idempotency_key and a.status::text='SUBMITTED' and a.authority_state::text='SOURCE_RECEIVED' and a.lifecycle_state::text='ACTIVE'
 and a.source_system='CLIENT_PORTAL' and a.source_version='ALTERNATIVE_INQUIRY_V1' and a.proposed_price is null and a.proposed_currency is null and a.linked_deal_key is null
 and a.source_publication_item_id is null and a.source_publication_id is null and a.source_intake_key is null and a.submitted_at is not null
 and exists(select 1 from portal_private.client_published_offer_request_policy_v1 where singleton and enabled and nullif(btrim(approval_reference),'') is not null);
end $f$;
revoke all on function portal_private.client_alternative_inquiry_insert_valid_v1(portal_private.client_applications) from public,anon,authenticated,service_role;

-- Prevent later old acceptance, financial changes, source or deal creation.
-- Rejection/cancellation remains subject to existing owner authority only.
create function portal_private.client_published_offer_state_guard_v1()
returns trigger language plpgsql security definer set search_path=pg_catalog,portal_private as $f$
begin
 if old.price_mode::text in ('REQUEST_PUBLISHED_OFFER','REQUEST_ALTERNATIVE_INQUIRY') and (
  new.price_mode is distinct from old.price_mode or new.proposed_price is not null or new.proposed_currency is not null or new.linked_deal_key is not null
  or new.status::text not in ('SUBMITTED','UNDER_REVIEW','REJECTED','CANCELLED')
  or (new.product,new.quantity_tonnes,new.delivery_basis,new.destination,new.delivery_period_from,new.delivery_period_to,new.payment_terms,new.v,new.road_destination_address,new.source_publication_id,new.source_publication_item_id,new.source_price_mode,new.source_submission_state,new.source_system,new.source_version)
    is distinct from (old.product,old.quantity_tonnes,old.delivery_basis,old.destination,old.delivery_period_from,old.delivery_period_to,old.payment_terms,old.v,old.road_destination_address,old.source_publication_id,old.source_publication_item_id,old.source_price_mode,old.source_submission_state,old.source_system,old.source_version)
 ) then raise exception 'PUBLISHED_OFFER_REQUEST_NOT_AGREEMENT';end if;
 if old.price_mode is distinct from new.price_mode and new.price_mode::text in ('REQUEST_PUBLISHED_OFFER','REQUEST_ALTERNATIVE_INQUIRY') then raise exception 'PUBLISHED_OFFER_REQUEST_IMMUTABLE_MODE';end if;
 return new;
end $f$;
revoke all on function portal_private.client_published_offer_state_guard_v1() from public,anon,authenticated,service_role;
create trigger z_client_published_offer_state_guard_v1 before update on portal_private.client_applications for each row execute function portal_private.client_published_offer_state_guard_v1();

create function portal_private.client_published_offer_workflow_guard_v1()
returns trigger language plpgsql security definer set search_path=pg_catalog,portal_private as $f$
begin
 if (exists(select 1 from portal_private.client_published_offer_requests_v1 x where x.application_key=new.application_key) or exists(select 1 from portal_private.client_alternative_inquiries_v1 x where x.application_key=new.application_key))
 and (new.business_status not in ('NEW','REVIEW','REJECTED','CANCELLED') or new.counter_price is not null or new.counter_currency is not null or coalesce(new.counter_offer_used,false) or new.client_counter_response is not null or new.supplier_approved_at is not null or new.finalized_at is not null)
 then raise exception 'PUBLISHED_OFFER_REQUEST_NOT_AGREEMENT';end if;
 return new;
end $f$;
revoke all on function portal_private.client_published_offer_workflow_guard_v1() from public,anon,authenticated,service_role;
create trigger z_client_published_offer_workflow_guard_v1 before insert or update on portal_private.owner_application_workflow for each row execute function portal_private.client_published_offer_workflow_guard_v1();

create function portal_private.client_published_offer_line_guard_v1()
returns trigger language plpgsql security definer set search_path=pg_catalog,portal_private as $f$
begin
 if exists(select 1 from portal_private.client_published_offer_requests_v1 x where x.application_key=new.application_key) or exists(select 1 from portal_private.client_alternative_inquiries_v1 x where x.application_key=new.application_key) then raise exception 'PUBLISHED_OFFER_REQUEST_NOT_AGREEMENT';end if;
 return new;
end $f$;
revoke all on function portal_private.client_published_offer_line_guard_v1() from public,anon,authenticated,service_role;
create trigger z_client_published_offer_line_guard_v1 before insert or update on portal_private.application_lines for each row execute function portal_private.client_published_offer_line_guard_v1();
create trigger z_client_published_offer_deal_guard_v1 before insert or update of application_key on portal_private.deal_registrations for each row execute function portal_private.client_published_offer_line_guard_v1();


create or replace function portal_private.guard_fresh_price_application_v1()
returns trigger language plpgsql security definer set search_path='pg_catalog','portal_private' as $fn$
begin
  if TG_OP='INSERT' then
    if new.price_mode::text='REQUEST_ALTERNATIVE_INQUIRY' then
      if portal_private.client_alternative_inquiry_insert_valid_v1(new) then return new; end if;
      raise exception using errcode='23514', message='NO_CURRENT_PUBLISHED_PRICE';
    end if;
    if new.price_mode::text='REQUEST_PUBLISHED_OFFER' then
      if portal_private.client_published_offer_insert_valid_v1(new) then return new; end if;
      raise exception using errcode='23514', message='NO_CURRENT_PUBLISHED_PRICE';
    end if;
    -- Existing accepted delivered intake is the original business request, not
    -- a new submission. The live unique source-intake index permits one row.
    if new.source_intake_key is not null and new.price_mode::text='REQUEST_DELIVERED_PRICE'
      and new.source_system='CLIENT_INTAKE' and new.source_version='APPLICATION_BUSINESS_V2'
      and new.source_submission_state='SOURCE_INTAKE:'||new.source_intake_key::text and exists(
      select 1 from portal_private.client_intake_v1 i
      join portal_private.portal_reverse_events e on e.id=i.source_internal_key
         and e.client_key=i.client_key and e.contract_key=i.contract_key
      where i.intake_id=new.source_intake_key and i.client_key=new.client_key
        and i.contract_key=new.contract_key and i.source_kind='PORTAL_REVERSE_EVENT'
        and i.actionable_type='DELIVERED_PRICE_CALCULATION_REQUEST_V1'
        and e.actor_role::text='CLIENT' and e.event_type like 'CLIENT_%'
        and e.processing_state not in ('REJECTED','FAILED','DEAD_LETTER')
        and e.lifecycle_state::text='ACTIVE' and e.authority_state::text in ('SOURCE_RECEIVED','VERIFIED','CONFIRMED')
        and lower(coalesce(e.payload->>'qa','false')) not in ('true','1','yes')
        and lower(coalesce(e.payload->>'qa_only','false')) not in ('true','1','yes')
        and e.authority_domain not ilike 'QA%' and i.routing_state<>'DEAD_LETTER'
        and i.source_record_id=e.event_id and i.source_event_type=e.event_type
        and i.source_idempotency_key is not distinct from e.idempotency_key
        and i.source_submitted_at=e.created_at and i.source_payload=coalesce(e.payload,'{}'::jsonb)
        and portal_private.client_intake_actionable_type_v1(i.source_kind,i.source_event_type,i.source_payload)='DELIVERED_PRICE_CALCULATION_REQUEST_V1'
        and i.source_fingerprint=pg_catalog.encode(extensions.digest(pg_catalog.concat_ws('|','PORTAL_REVERSE_EVENT',e.event_id,e.event_type,coalesce(e.idempotency_key,''),coalesce(e.payload,'{}'::jsonb)::text),'sha256'),'hex')
        and new.source_publication_item_id::text is not distinct from nullif(portal_private.client_intake_effective_payload_v1(i.intake_id)#>>'{reference,publication_item_id}','')
        and new.submitted_at=i.source_submitted_at
        and not exists(select 1 from portal_private.client_application_source_disposition_v2 x where x.intake_id=i.intake_id and x.disposition in ('DELETED','TECHNICAL_ONLY','TERMINAL_REQUEST'))
        and not exists(select 1 from portal_private.client_application_tombstones_v2 x where x.primary_intake_id=i.intake_id)
    ) then return new; end if;
    raise exception using errcode='23514', message='NO_CURRENT_PUBLISHED_PRICE';
  elsif old.status::text='DRAFT' and new.status::text not in ('DRAFT','REJECTED','CANCELLED','CLOSED') then
    raise exception using errcode='23514', message='NO_CURRENT_PUBLISHED_PRICE';
  end if;
  return new;
end $fn$;

create or replace function portal_private.ensure_client_intake_from_application_v1(p_application_id text)
returns uuid language plpgsql security definer set search_path='pg_catalog','portal_private' as $$
declare a portal_private.client_applications; v_intake uuid; p jsonb; fp text; x portal_private.client_published_offer_requests_v1;alt portal_private.client_alternative_inquiries_v1;
begin
  select * into a from portal_private.client_applications where application_id=p_application_id;
  if not found then
    select primary_intake_id into v_intake from portal_private.client_application_tombstones_v2 where application_id=p_application_id;
    if found then return v_intake; end if;
    raise exception 'CLIENT_INTAKE_APPLICATION_NOT_FOUND';
  end if;
  if a.source_intake_key is not null then return a.source_intake_key; end if;
  select intake_id into v_intake from portal_private.client_intake_v1
    where source_kind='CLIENT_APPLICATION' and source_internal_key=a.id and source_record_id=a.application_id;
  if found then return v_intake; end if;
  p:=jsonb_build_object('application_id',a.application_id,'price_mode',a.price_mode::text,
    'quantity_tonnes',a.quantity_tonnes,'product',a.product,'destination',a.destination,
    'source_publication_id',a.source_publication_id,'source_publication_item_id',a.source_publication_item_id);
  fp:=encode(extensions.digest(concat_ws('|','CLIENT_APPLICATION',a.application_id,a.price_mode::text,
    a.quantity_tonnes::text,coalesce(a.source_publication_item_id::text,'')),'sha256'),'hex');
  if a.price_mode::text='REQUEST_PUBLISHED_OFFER' then
    select * into x from portal_private.client_published_offer_requests_v1 where application_key=a.id;
    if not found or x.application_id is distinct from a.application_id or x.client_key is distinct from a.client_key or x.contract_key is distinct from a.contract_key then raise exception 'PUBLISHED_OFFER_SOURCE_MISSING';end if;
    p:=p||jsonb_build_object('published_offer',jsonb_build_object('publication_revision',x.publication_revision,'publication_fingerprint',x.publication_fingerprint,'published_at',x.published_at,'sale_sha256',x.sale_sha256,'sale',x.sale,'payment_option',x.payment_option,'requested_wagons',x.requested_wagons,'requested_tonnes',x.requested_tonnes,'original_tonnes',x.original_tonnes,'planning',x.planning_snapshot,'consignee',x.consignee,'consigneeDestination',x.consignee_destination,'comment',x.comment,'nonbinding',true));
    fp:=portal_private.client_published_offer_sha_v1(p);
  elsif a.price_mode::text='REQUEST_ALTERNATIVE_INQUIRY' then
    select * into alt from portal_private.client_alternative_inquiries_v1 where application_key=a.id;
    if not found or alt.application_id is distinct from a.application_id or alt.client_key is distinct from a.client_key or alt.contract_key is distinct from a.contract_key then raise exception 'ALTERNATIVE_INQUIRY_SOURCE_MISSING';end if;
    p:=p||jsonb_build_object('alternative_inquiry',alt.source_snapshot);fp:=portal_private.client_published_offer_sha_v1(p);
  end if;
  v_intake:=portal_private.ensure_client_intake_v1('CLIENT_APPLICATION',a.application_id,a.id,
    'CLIENT_APPLICATION_SUBMIT',a.application_id,p,coalesce(a.submitted_at,a.created_at),
    a.client_key,a.contract_key,a.linked_deal_key,fp);
  update portal_private.client_intake_v1 set application_key=a.id,deal_key=coalesce(deal_key,a.linked_deal_key)
    where intake_id=v_intake;
  return v_intake;
end $$;


-- Exact direct or existing real-client impersonation authority. ADMIN_ENTITY
-- read-only preview is not a write role and receives no new access.
create function portal_private.client_published_offer_scope_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_effective uuid,p_imp uuid,p_client text,p_contract text)
returns table(client_key uuid,contract_key uuid,correlation_id uuid)
language plpgsql stable security definer set search_path=pg_catalog,portal_private as $f$
begin
 if p_actor is null or p_auth is null or p_sid is null or p_effective is null then raise exception 'PUBLISHED_OFFER_SCOPE_DENIED';end if;
 if p_imp is not null then
  return query select a.client_key,a.contract_key,a.correlation_id from portal_private.assert_admin_client_impersonation_business_v2(p_imp,p_actor,p_auth,p_sid,p_effective,p_client,p_contract) a
   where exists(select 1 from portal_private.admin_impersonation_sessions i where i.id=p_imp and i.metadata->>'subjectMode'='PORTAL_USER' and coalesce(i.metadata->>'readOnly','false')<>'true')
    and exists(select 1 from portal_private.client_card_profiles cp where cp.client_key=a.client_key);
 else
  if p_actor is distinct from p_effective then raise exception 'PUBLISHED_OFFER_SCOPE_DENIED';end if;
  return query select c.id,t.id,null::uuid
   from portal_private.resolve_portal_auth(p_auth,p_sid) u join portal_private.clients c on c.client_id=p_client
   join portal_private.contracts t on t.client_key=c.id and t.contract_id=p_contract
   where u.session_allowed and u.portal_user_id=p_effective and 'CLIENT'=any(u.roles)
    and portal_private.client_user_has_contract_access(p_effective,t.id,now())
    and c.lifecycle_state='ACTIVE' and c.authority_state::text not in ('REJECTED','SUPERSEDED')
    and exists(select 1 from portal_private.client_card_profiles cp where cp.client_key=c.id);
 end if;
 if not found then raise exception 'PUBLISHED_OFFER_SCOPE_DENIED';end if;
end $f$;
revoke all on function portal_private.client_published_offer_scope_v1(uuid,uuid,uuid,uuid,uuid,text,text) from public,anon,authenticated,service_role;

create function portal_private.client_submit_published_offer_request_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_effective uuid,p_imp uuid,p_body jsonb,p_request uuid,p_correlation uuid)
returns jsonb language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $f$
declare s record; rechecked record; pub portal_private.formula_price_publications_v1%rowtype;
 x portal_private.client_published_offer_requests_v1%rowtype; a portal_private.client_applications%rowtype;
 qty numeric; original_qty numeric; plan jsonb; consignee_destination jsonb; wagons integer; key text; stamp timestamptz; sale jsonb; payment jsonb; terms text; fp text; appkey uuid; appid text; intake record; prior_setting text;
begin
 if jsonb_typeof(p_body) is distinct from 'object' or (select count(*) from jsonb_object_keys(p_body))<>13
 or not(p_body ?& array['clientId','contractId','idempotencyKey','publishedAt','sale','paymentOption','quantityTonnes','wagonCount','originalQuantityTonnes','planning','consignee','consigneeDestination','comment'])
 or exists(select 1 from jsonb_each(p_body) e where e.key in ('clientId','contractId','idempotencyKey','publishedAt','quantityTonnes','originalQuantityTonnes') and jsonb_typeof(e.value)<>'string')
 or exists(select 1 from jsonb_each(p_body)e where e.key in ('consignee','comment') and jsonb_typeof(e.value) not in ('string','null'))
 or length(coalesce(p_body->>'consignee',''))>500 or length(coalesce(p_body->>'comment',''))>2000
 or length(coalesce(p_body->>'clientId','')) not between 1 and 80 or length(coalesce(p_body->>'contractId','')) not between 1 and 120
 or p_body->>'clientId'<>btrim(p_body->>'clientId') or p_body->>'contractId'<>btrim(p_body->>'contractId')
 or coalesce(p_body->>'idempotencyKey','')!~'^[A-Za-z0-9._:-]{1,150}$'
 or coalesce(p_body->>'publishedAt','')!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|[+-][0-9]{2}:[0-9]{2})$'
 or coalesce(p_body->>'quantityTonnes','')!~'^[0-9]{1,17}(\.[0-9]{1,3})?$'
 or coalesce(p_body->>'originalQuantityTonnes','')!~'^[0-9]{1,17}(\.[0-9]{1,3})?$'
 or jsonb_typeof(p_body->'planning') is distinct from 'object'
 or jsonb_typeof(p_body->'wagonCount') is distinct from 'number' or coalesce(p_body->>'wagonCount','')!~'^[1-9][0-9]{0,9}$'
 or jsonb_typeof(p_body->'sale') is distinct from 'object' or jsonb_typeof(p_body->'paymentOption') is distinct from 'object'
 or length(p_body::text)>16000 or p_request is null or p_correlation is null then raise exception 'PUBLISHED_OFFER_REQUEST_INVALID';end if;
 key:=p_body->>'idempotencyKey';stamp:=(p_body->>'publishedAt')::timestamptz;qty:=(p_body->>'quantityTonnes')::numeric;original_qty:=(p_body->>'originalQuantityTonnes')::numeric;
 if (p_body->>'wagonCount')::bigint>2147483647 or qty<=0 or original_qty<=0 then raise exception 'PUBLISHED_OFFER_REQUEST_INVALID';end if;
 wagons:=(p_body->>'wagonCount')::integer;payment:=p_body->'paymentOption';fp:=portal_private.client_published_offer_sha_v1(p_body);
 perform 1 from portal_private.client_published_offer_request_policy_v1 where singleton and enabled and nullif(btrim(approval_reference),'') is not null for share;
 if not found then raise exception 'PUBLISHED_OFFER_REQUEST_NOT_ENABLED';end if;
 perform portal_private.application_operations_authority_v2();
 select * into strict s from portal_private.client_published_offer_scope_v1(p_actor,p_auth,p_sid,p_effective,p_imp,p_body->>'clientId',p_body->>'contractId');
 perform pg_advisory_xact_lock(hashtextextended('RONA_FORMULA_PRICE_PUBLICATION_V1',0));
 perform portal_private.assert_new_business_cooperation_v1(s.client_key);
 select * into strict rechecked from portal_private.client_published_offer_scope_v1(p_actor,p_auth,p_sid,p_effective,p_imp,p_body->>'clientId',p_body->>'contractId');
 if (s.client_key,s.contract_key,s.correlation_id) is distinct from (rechecked.client_key,rechecked.contract_key,rechecked.correlation_id) then raise exception 'PUBLISHED_OFFER_SCOPE_DENIED';end if;
 perform pg_advisory_xact_lock(hashtextextended('APPLICATION_BUNDLE:'||s.client_key::text||':'||s.contract_key::text||':'||key,0));
 -- Existing legacy idempotency keys cannot be reused under the new contract.
 if exists(select 1 from portal_private.client_application_bundle_receipts_v2 b where b.client_key=s.client_key and b.contract_key=s.contract_key and b.idempotency_key=key)
 or exists(select 1 from portal_private.client_application_submit_receipts_v2 b where b.client_key=s.client_key and b.contract_key=s.contract_key and b.idempotency_key=key)
 or exists(select 1 from portal_private.client_alternative_inquiries_v1 b where b.client_key=s.client_key and b.contract_key=s.contract_key and b.idempotency_key=key) then raise exception 'PUBLISHED_OFFER_IDEMPOTENCY_CONFLICT';end if;
 select * into x from portal_private.client_published_offer_requests_v1 b where b.client_key=s.client_key and b.contract_key=s.contract_key and b.idempotency_key=key;
 if found then
  if x.request_sha256<>fp then raise exception 'PUBLISHED_OFFER_IDEMPOTENCY_CONFLICT';end if;
  select * into a from portal_private.client_applications c where c.id=x.application_key and c.application_id=x.application_id and c.client_key=s.client_key and c.contract_key=s.contract_key and c.price_mode::text='REQUEST_PUBLISHED_OFFER';
  if not found then raise exception 'APPLICATION_RETIRED_NO_RESUBMISSION';end if;
  appkey:=a.id;appid:=a.application_id;
 else
  select * into pub from portal_private.formula_price_publications_v1 order by publication_revision desc limit 1;
  if not found or pub.published_at is distinct from stamp or not('CLIENT'=any(pub.audience)) then raise exception 'PUBLISHED_OFFER_STALE_PUBLICATION';end if;
  select portal_private.formula_price_sale_projection_v1(e) into strict sale from jsonb_array_elements(pub.items) e
   where portal_private.formula_price_sale_projection_v1(e)=p_body->'sale'
   and (e->>'validFrom')::date<=(now() at time zone 'Asia/Bishkek')::date and (e->>'validTo')::date>=(now() at time zone 'Asia/Bishkek')::date;
  -- Current authorized technical subset is rail only. Unapproved road/oil
  -- availability, alternate destination/payment and finance remain closed.
  if sale->>'transport'<>'RAIL' or sale->>'unit'<>'TONNE' or sale->>'currency'<>'USD' or wagons<(sale->>'minimumWagons')::integer then raise exception 'PUBLISHED_OFFER_QUANTITY_OR_TRANSPORT_DENIED';end if;
  -- Lock source append/road replacement until the request and intake commit.
  lock table portal_private.client_vehicle_planning_source_v1,portal_private.road_planning_norm_v1,portal_private.client_request_rail_source_v1,portal_private.client_request_rail_station_v1 in share mode;
  consignee_destination:=portal_private.client_published_consignee_destination_v1(p_body->'consigneeDestination');
  plan:=portal_private.client_vehicle_planning_confirm_v1(sale,original_qty,p_body->'planning');
  if qty is distinct from (plan->>'submissionTonnes')::numeric or wagons is distinct from (plan->>'plannedVehicleCount')::integer then raise exception 'PUBLISHED_OFFER_PLANNING_MISMATCH';end if;
  terms:=portal_private.client_published_offer_payment_terms_v1(sale,payment);
  appkey:=gen_random_uuid();appid:=portal_private.next_application_business_id(s.client_key);
  insert into portal_private.client_published_offer_requests_v1(application_key,application_id,client_key,contract_key,idempotency_key,request_sha256,publication_revision,publication_fingerprint,published_at,sale_sha256,sale,payment_option,requested_tonnes,requested_wagons,original_tonnes,planning_snapshot,consignee,consignee_destination,comment,payment_terms,actor_user_id,actor_auth_id,actor_session_id,effective_user_id,impersonation_id,request_id,correlation_id)
  values(appkey,appid,s.client_key,s.contract_key,key,fp,pub.publication_revision,pub.fingerprint,pub.published_at,portal_private.client_published_offer_sha_v1(sale),sale,payment,qty,wagons,original_qty,plan,p_body->>'consignee',consignee_destination,p_body->>'comment',terms,p_actor,p_auth,p_sid,p_effective,p_imp,p_request,coalesce(s.correlation_id,p_correlation));
  prior_setting:=current_setting('rona.application_atomic_bundle',true);
  perform set_config('rona.application_atomic_bundle','on',true);
  insert into portal_private.client_applications(id,application_id,client_key,contract_key,product,quantity_tonnes,delivery_period_from,delivery_period_to,delivery_basis,destination,delivery_method,payment_terms,price_mode,status,submitted_at,source_system,source_version,source_timestamp,authority_state,lifecycle_state,source_price_mode,source_submission_state,v)
  values(appkey,appid,s.client_key,s.contract_key,sale->>'product',qty,(sale->>'validFrom')::date,(sale->>'validTo')::date,sale->>'basis',(sale->>'destinationCountryCode')||' / '||(sale->>'destination'),'TO_BE_CONFIRMED',terms,'REQUEST_PUBLISHED_OFFER','SUBMITTED',now(),'CLIENT_PORTAL','PUBLISHED_OFFER_REQUEST_V1',now(),'SOURCE_RECEIVED','ACTIVE','REQUEST_PUBLISHED_OFFER','PUBLISHED_OFFER_REQUEST_V1:'||key,'rail');
  perform set_config('rona.application_atomic_bundle',coalesce(prior_setting,''),true);
  insert into portal_private.audit_events(actor_user_id,actor_role,action,entity_type,entity_id,request_id,correlation_id,metadata)
  values(p_actor,(case when p_imp is null then 'CLIENT' else 'ADMIN' end)::portal_private.portal_role_enum,'PUBLISHED_OFFER_REQUEST_NONBINDING','APPLICATION',appid,p_request,coalesce(s.correlation_id,p_correlation),
   jsonb_build_object('client_id',p_body->>'clientId','contract_id',p_body->>'contractId','effective_portal_user_id',p_effective,'actor_auth_user_id',p_auth,'actor_session_id',p_sid,'impersonation_session_id',p_imp,'publication_revision',pub.publication_revision,'sale_sha256',portal_private.client_published_offer_sha_v1(sale),'nonbinding',true,'request_fingerprint',fp));
 end if;
 select ci.intake_id,ci.durable_id,ci.source_record_id,ci.source_submitted_at,ci.routing_state into strict intake
 from portal_private.client_intake_v1 ci join portal_private.client_application_registry_v2 r on r.primary_intake_id=ci.intake_id and r.application_key=appkey
 where ci.application_key=appkey and ci.source_kind='CLIENT_APPLICATION' and ci.actionable_type='PUBLISHED_OFFER_REQUEST' and ci.source_record_id=appid and ci.responsible_role::text='OPERATIONS_DIRECTOR';
 if not exists(select 1 from portal_private.client_intake_task_links_v1 l where l.intake_id=intake.intake_id)
 or exists(select 1 from portal_private.application_lines l where l.application_key=appkey) then raise exception 'APPLICATION_DURABILITY_OR_ROUTING_MISSING';end if;
 return jsonb_build_object('application_id',appid,'intake_id',intake.intake_id,'durable_id',intake.durable_id,'source_id',intake.source_record_id,'submitted_at',intake.source_submitted_at,'routing_state',intake.routing_state,'bundle_complete',true,'business_contract','RONA_APPLICATION_BUSINESS_V2','price_mode','REQUEST_PUBLISHED_OFFER','nonbinding',true);
exception when no_data_found or too_many_rows then raise exception 'PUBLISHED_OFFER_SOURCE_OR_SCOPE_CONFLICT';
end $f$;
revoke all on function portal_private.client_submit_published_offer_request_v1(uuid,uuid,uuid,uuid,uuid,jsonb,uuid,uuid) from public,anon,authenticated,service_role;

-- This snapshot is the only bridge from a customer inquiry to an application.
-- It recomputes every source-derived fact; all customer inputs stay labelled.
create function portal_private.client_alternative_inquiry_snapshot_v1(b jsonb,p_preview boolean default false) returns jsonb language plpgsql stable security definer set search_path=pg_catalog,portal_private as $f$
declare ref jsonb; sale jsonb; pub portal_private.formula_price_publications_v1%rowtype; dest jsonb;plan jsonb;payment jsonb;own jsonb;period jsonb;deferral jsonb;consignee_destination jsonb;
 original_qty numeric;qty numeric;n integer;transport text;product text;same_scope boolean:=false;minwagons integer:=1;
begin
 if jsonb_typeof(b) is distinct from 'object' or (select count(*) from jsonb_object_keys(b))<>20 or not(b ?& array['clientId','contractId','idempotencyKey','reference','product','transport','originCountryCode','basis','destination','originalQuantityTonnes','quantityTonnes','vehicleCount','planning','requestedPayment','deferralPreview','clientProposedPrice','deliveryPeriod','consignee','consigneeDestination','comment']) or length(b::text)>24000
 or exists(select 1 from jsonb_each(b)e where e.key in ('clientId','contractId','idempotencyKey','product','transport','basis','originalQuantityTonnes') and jsonb_typeof(e.value)<>'string')
 or exists(select 1 from jsonb_each(b)e where e.key in ('consignee','comment','originCountryCode') and jsonb_typeof(e.value) not in ('string','null'))
 or coalesce(b->>'clientId','')='' or length(b->>'clientId')>80 or coalesce(b->>'contractId','')='' or length(b->>'contractId')>120 or b->>'clientId'<>btrim(b->>'clientId') or b->>'contractId'<>btrim(b->>'contractId')
 or coalesce(b->>'idempotencyKey','')!~'^[A-Za-z0-9._:-]{1,150}$' or coalesce(b->>'product','')='' or length(b->>'product')>320 or b->>'product'<>btrim(b->>'product') or b->>'product'~'[[:cntrl:]]'
 or b->>'transport' not in ('RAIL','ROAD') or b->>'basis' not in ('EXW','FCA','CPT','CIP','DAP','DPU','DDP') or (b->>'originCountryCode' is not null and b->>'originCountryCode'!~'^[A-Z]{2}$')
 or length(coalesce(b->>'consignee',''))>500 or length(coalesce(b->>'comment',''))>2000
 or coalesce(b->>'originalQuantityTonnes','')!~'^[0-9]{1,17}(\.[0-9]{1,3})?$' or (not p_preview and (jsonb_typeof(b->'quantityTonnes')<>'string' or coalesce(b->>'quantityTonnes','')!~'^[0-9]{1,17}(\.[0-9]{1,3})?$' or jsonb_typeof(b->'vehicleCount')<>'number' or coalesce(b->>'vehicleCount','')!~'^[1-9][0-9]{0,9}$' or (b->>'vehicleCount')::bigint>2147483647)) or (p_preview and (b->'quantityTonnes'<>'null'::jsonb or b->'vehicleCount'<>'null'::jsonb or b->'planning'<>'null'::jsonb or b->'deferralPreview'<>'null'::jsonb)) then raise exception 'ALTERNATIVE_INQUIRY_INVALID';end if;
 original_qty:=(b->>'originalQuantityTonnes')::numeric;qty:=(b->>'quantityTonnes')::numeric;n:=(b->>'vehicleCount')::integer;transport:=b->>'transport';product:=b->>'product';
 if original_qty<=0 or (not p_preview and qty<=0) then raise exception 'ALTERNATIVE_INQUIRY_INVALID';end if;
 ref:=nullif(b->'reference','null'::jsonb);payment:=nullif(b->'requestedPayment','null'::jsonb);own:=nullif(b->'clientProposedPrice','null'::jsonb);period:=nullif(b->'deliveryPeriod','null'::jsonb);
 if own is not null and (jsonb_typeof(own) is distinct from 'object' or (select count(*) from jsonb_object_keys(own))<>2 or not(own ?& array['value','currency']) or jsonb_typeof(own->'value')<>'string' or coalesce(own->>'value','')!~'^[0-9]{1,12}(\.[0-9]{1,6})?$' or (own->>'value')::numeric<=0 or jsonb_typeof(own->'currency')<>'string' or coalesce(own->>'currency','')!~'^[A-Z]{3}$') then raise exception 'ALTERNATIVE_CLIENT_PRICE_INVALID';end if;
 if period is not null and (jsonb_typeof(period) is distinct from 'object' or (select count(*) from jsonb_object_keys(period))<>2 or not(period ?& array['from','to']) or jsonb_typeof(period->'from')<>'string' or jsonb_typeof(period->'to')<>'string' or coalesce(period->>'from','')!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or coalesce(period->>'to','')!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or (period->>'to')::date<(period->>'from')::date) then raise exception 'ALTERNATIVE_DELIVERY_PERIOD_INVALID';end if;
 if ref is not null then
  if jsonb_typeof(ref) is distinct from 'object' or (select count(*) from jsonb_object_keys(ref))<>3 or not(ref ?& array['publishedAt','sale','paymentOption']) or jsonb_typeof(ref->'publishedAt')<>'string' or coalesce(ref->>'publishedAt','')!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|[+-][0-9]{2}:[0-9]{2})$' then raise exception 'ALTERNATIVE_REFERENCE_INVALID';end if;
  select * into pub from portal_private.formula_price_publications_v1 order by publication_revision desc limit 1;
  if not found or pub.published_at is distinct from (ref->>'publishedAt')::timestamptz or not('CLIENT'=any(pub.audience)) then raise exception 'ALTERNATIVE_REFERENCE_STALE';end if;
  select portal_private.formula_price_sale_projection_v1(e) into strict sale from jsonb_array_elements(pub.items) e where portal_private.formula_price_sale_projection_v1(e)=ref->'sale' and (e->>'validFrom')::date<=(now() at time zone 'Asia/Bishkek')::date and (e->>'validTo')::date>=(now() at time zone 'Asia/Bishkek')::date;
  perform portal_private.client_published_offer_payment_terms_v1(sale,ref->'paymentOption');
  ref:=jsonb_build_object('publishedAt',pub.published_at,'revision',pub.publication_revision,'fingerprint',pub.fingerprint,'saleSha256',portal_private.client_published_offer_sha_v1(sale),'sale',sale,'paymentOption',ref->'paymentOption','referenceOnly',true);
 end if;
 if b#>>'{destination,kind}'='PUBLISHED' then
  if sale is null or sale->>'transport' is distinct from transport or b->'destination'<>jsonb_build_object('kind','PUBLISHED','countryCode',sale->>'destinationCountryCode','name',sale->>'destination','stationCode',null) then raise exception 'ALTERNATIVE_DESTINATION_INVALID';end if;
  dest:=b->'destination'||jsonb_build_object('authority','PUBLISHED_REFERENCE_ONLY');
 else dest:=portal_private.client_inquiry_destination_v1(transport,b->'destination');end if;
 same_scope:=coalesce(sale is not null and product=sale->>'product' and transport=sale->>'transport' and b->>'originCountryCode'=sale->>'originCountryCode' and b->>'basis'=sale->>'basis' and dest->>'kind'='PUBLISHED' and (period is null or ((period->>'from')::date>=(sale->>'validFrom')::date and (period->>'to')::date<=(sale->>'validTo')::date)),false);
 if same_scope and transport='RAIL' then minwagons:=(sale->>'minimumWagons')::integer;end if;
 if p_preview then
  plan:=portal_private.client_vehicle_planning_estimate_v1(jsonb_build_object('product',product,'transport',transport,'unit','TONNE','minimumWagons',case when transport='RAIL' then minwagons end),original_qty);
  if plan is null then raise exception 'VEHICLE_PLANNING_SOURCE_MISSING';end if;qty:=(plan->>'submissionTonnes')::numeric;n:=(plan->>'plannedVehicleCount')::integer;
 else
  plan:=portal_private.client_vehicle_planning_confirm_v1(jsonb_build_object('product',product,'transport',transport,'unit','TONNE','minimumWagons',case when transport='RAIL' then minwagons end),original_qty,b->'planning');
 if qty is distinct from (plan->>'submissionTonnes')::numeric or n is distinct from (plan->>'plannedVehicleCount')::integer then raise exception 'ALTERNATIVE_PLANNING_MISMATCH';end if;
 end if;
 -- A current unchanged offer belongs to the exact published route, except an
 -- actual alternative payment/own price request. No hidden alternate approval.
 if same_scope and payment is null and own is null then raise exception 'ALTERNATIVE_INQUIRY_NOT_ALTERNATIVE';end if;
 consignee_destination:=portal_private.client_published_consignee_destination_v1(b->'consigneeDestination');
 deferral:=portal_private.client_inquiry_deferral_v1(pub.publication_revision,pub.fingerprint,case when same_scope then sale end,same_scope and own is null,payment,qty);
 if not p_preview and nullif(b->'deferralPreview','null'::jsonb) is distinct from deferral then raise exception 'ALTERNATIVE_DEFERRAL_PREVIEW_STALE_OR_MISMATCH';end if;
 return jsonb_build_object('reference',ref,'product',product,'transport',transport,'originCountryCode',b->'originCountryCode','basis',b->>'basis','destination',dest,'planning',plan,'originalQuantityTonnes',original_qty,'quantityTonnes',qty,'vehicleCount',n,'requestedPayment',payment,'clientProposedPrice',own,'deliveryPeriod',period,'consignee',b->'consignee','consigneeDestination',consignee_destination,'comment',b->'comment','deferralEstimate',deferral,'nonbinding',true,'priceAgreed',false,'availabilityConfirmed',false);
exception when no_data_found or too_many_rows then raise exception 'ALTERNATIVE_REFERENCE_SOURCE_CONFLICT';
end $f$;
revoke all on function portal_private.client_alternative_inquiry_snapshot_v1(jsonb,boolean) from public,anon,authenticated,service_role;

create function portal_private.client_submit_alternative_inquiry_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_effective uuid,p_imp uuid,p_body jsonb,p_request uuid,p_correlation uuid)
returns jsonb language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $f$
declare s record; rechecked record;x portal_private.client_alternative_inquiries_v1%rowtype;a portal_private.client_applications%rowtype;
 key text;fp text;v jsonb;appkey uuid;appid text;intake record;prior_setting text;
begin
 if jsonb_typeof(p_body) is distinct from 'object' or p_request is null or p_correlation is null or coalesce(p_body->>'idempotencyKey','')!~'^[A-Za-z0-9._:-]{1,150}$' or length(p_body::text)>24000 then raise exception 'ALTERNATIVE_INQUIRY_INVALID';end if;
 key:=p_body->>'idempotencyKey';fp:=portal_private.client_published_offer_sha_v1(p_body);
 perform 1 from portal_private.client_published_offer_request_policy_v1 where singleton and enabled and nullif(btrim(approval_reference),'') is not null for share;
 if not found then raise exception 'PUBLISHED_OFFER_REQUEST_NOT_ENABLED';end if;
 perform portal_private.application_operations_authority_v2();
 select * into strict s from portal_private.client_published_offer_scope_v1(p_actor,p_auth,p_sid,p_effective,p_imp,p_body->>'clientId',p_body->>'contractId');
 perform pg_advisory_xact_lock(hashtextextended('RONA_FORMULA_PRICE_PUBLICATION_V1',0));
 perform portal_private.assert_new_business_cooperation_v1(s.client_key);
 select * into strict rechecked from portal_private.client_published_offer_scope_v1(p_actor,p_auth,p_sid,p_effective,p_imp,p_body->>'clientId',p_body->>'contractId');
 if (s.client_key,s.contract_key,s.correlation_id) is distinct from (rechecked.client_key,rechecked.contract_key,rechecked.correlation_id) then raise exception 'PUBLISHED_OFFER_SCOPE_DENIED';end if;
 perform pg_advisory_xact_lock(hashtextextended('APPLICATION_BUNDLE:'||s.client_key::text||':'||s.contract_key::text||':'||key,0));
 if exists(select 1 from portal_private.client_application_bundle_receipts_v2 b where b.client_key=s.client_key and b.contract_key=s.contract_key and b.idempotency_key=key) or exists(select 1 from portal_private.client_application_submit_receipts_v2 b where b.client_key=s.client_key and b.contract_key=s.contract_key and b.idempotency_key=key) or exists(select 1 from portal_private.client_published_offer_requests_v1 b where b.client_key=s.client_key and b.contract_key=s.contract_key and b.idempotency_key=key) then raise exception 'PUBLISHED_OFFER_IDEMPOTENCY_CONFLICT';end if;
 select * into x from portal_private.client_alternative_inquiries_v1 b where b.client_key=s.client_key and b.contract_key=s.contract_key and b.idempotency_key=key;
 if found then
  if x.request_sha256<>fp then raise exception 'PUBLISHED_OFFER_IDEMPOTENCY_CONFLICT';end if;
  select * into a from portal_private.client_applications c where c.id=x.application_key and c.application_id=x.application_id and c.client_key=s.client_key and c.contract_key=s.contract_key and c.price_mode::text='REQUEST_ALTERNATIVE_INQUIRY';
  if not found then raise exception 'APPLICATION_RETIRED_NO_RESUBMISSION';end if;appkey:=a.id;appid:=a.application_id;
 else
  lock table portal_private.client_vehicle_planning_source_v1,portal_private.road_planning_norm_v1,portal_private.client_request_rail_source_v1,portal_private.client_request_rail_station_v1,portal_private.client_request_deferral_policy_v1,portal_private.client_publication_deferral_rate_v1 in share mode;
  v:=portal_private.client_alternative_inquiry_snapshot_v1(p_body);
  appkey:=gen_random_uuid();appid:=portal_private.next_application_business_id(s.client_key);
  insert into portal_private.client_alternative_inquiries_v1(application_key,application_id,client_key,contract_key,idempotency_key,request_sha256,request_payload,source_snapshot,actor_user_id,actor_auth_id,actor_session_id,effective_user_id,impersonation_id,request_id,correlation_id)
  values(appkey,appid,s.client_key,s.contract_key,key,fp,p_body,v,p_actor,p_auth,p_sid,p_effective,p_imp,p_request,coalesce(s.correlation_id,p_correlation));
  prior_setting:=current_setting('rona.application_atomic_bundle',true);perform set_config('rona.application_atomic_bundle','on',true);
  insert into portal_private.client_applications(id,application_id,client_key,contract_key,product,quantity_tonnes,delivery_period_from,delivery_period_to,delivery_basis,destination,delivery_method,payment_terms,price_mode,status,submitted_at,source_system,source_version,source_timestamp,authority_state,lifecycle_state,source_price_mode,source_submission_state,v,road_destination_address)
  values(appkey,appid,s.client_key,s.contract_key,v->>'product',(v->>'quantityTonnes')::numeric,(v#>>'{deliveryPeriod,from}')::date,(v#>>'{deliveryPeriod,to}')::date,v->>'basis',(v#>>'{destination,countryCode}')||' / '||(v#>>'{destination,name}'),'TO_BE_CONFIRMED','REQUESTED_TERMS_PENDING_RONA','REQUEST_ALTERNATIVE_INQUIRY','SUBMITTED',now(),'CLIENT_PORTAL','ALTERNATIVE_INQUIRY_V1',now(),'SOURCE_RECEIVED','ACTIVE','REQUEST_ALTERNATIVE_INQUIRY','ALTERNATIVE_INQUIRY_V1:'||key,lower(v->>'transport'),case when v->>'transport'='ROAD' then v#>>'{destination,name}' end);
  perform set_config('rona.application_atomic_bundle',coalesce(prior_setting,''),true);
  insert into portal_private.audit_events(actor_user_id,actor_role,action,entity_type,entity_id,request_id,correlation_id,metadata) values(p_actor,(case when p_imp is null then 'CLIENT' else 'ADMIN' end)::portal_private.portal_role_enum,'ALTERNATIVE_INQUIRY_NONBINDING','APPLICATION',appid,p_request,coalesce(s.correlation_id,p_correlation),jsonb_build_object('client_id',p_body->>'clientId','contract_id',p_body->>'contractId','effective_portal_user_id',p_effective,'actor_auth_user_id',p_auth,'actor_session_id',p_sid,'impersonation_session_id',p_imp,'request_fingerprint',fp,'nonbinding',true));
 end if;
 select ci.intake_id,ci.durable_id,ci.source_record_id,ci.source_submitted_at,ci.routing_state into strict intake from portal_private.client_intake_v1 ci join portal_private.client_application_registry_v2 r on r.primary_intake_id=ci.intake_id and r.application_key=appkey where ci.application_key=appkey and ci.source_kind='CLIENT_APPLICATION' and ci.actionable_type='ALTERNATIVE_INQUIRY_REQUEST' and ci.source_record_id=appid and ci.responsible_role::text='OPERATIONS_DIRECTOR';
 if not exists(select 1 from portal_private.client_intake_task_links_v1 l where l.intake_id=intake.intake_id) or exists(select 1 from portal_private.application_lines l where l.application_key=appkey) then raise exception 'APPLICATION_DURABILITY_OR_ROUTING_MISSING';end if;
 return jsonb_build_object('application_id',appid,'intake_id',intake.intake_id,'durable_id',intake.durable_id,'source_id',intake.source_record_id,'submitted_at',intake.source_submitted_at,'routing_state',intake.routing_state,'bundle_complete',true,'business_contract','RONA_APPLICATION_BUSINESS_V2','price_mode','REQUEST_ALTERNATIVE_INQUIRY','nonbinding',true);
exception when no_data_found or too_many_rows then raise exception 'ALTERNATIVE_SOURCE_OR_SCOPE_CONFLICT';
end $f$;
revoke all on function portal_private.client_submit_alternative_inquiry_v1(uuid,uuid,uuid,uuid,uuid,jsonb,uuid,uuid) from public,anon,authenticated,service_role;

-- Read-only authenticated preview; same exact scope and current publication,
-- no request/intake/numbering side effects. Submit never trusts this preview;
-- its source version and full displayed plan are recomputed under write locks.
create function portal_private.client_request_preview_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_effective uuid,p_imp uuid,p_mode text,b jsonb)
returns jsonb language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $f$
declare s record;pub portal_private.formula_price_publications_v1%rowtype;sale jsonb;plan jsonb;v jsonb;
begin
 if jsonb_typeof(b) is distinct from 'object' or length(b::text)>24000 or p_mode not in ('PUBLISHED','ALTERNATIVE') then raise exception 'PUBLISHED_OFFER_PREVIEW_INVALID';end if;
 if not exists(select 1 from portal_private.client_published_offer_request_policy_v1 where singleton and enabled and nullif(btrim(approval_reference),'') is not null) then raise exception 'PUBLISHED_OFFER_REQUEST_NOT_ENABLED';end if;
 select * into strict s from portal_private.client_published_offer_scope_v1(p_actor,p_auth,p_sid,p_effective,p_imp,b->>'clientId',b->>'contractId');
 -- Existing cooperation assertion is read-only; same authority as submission.
 perform portal_private.assert_new_business_cooperation_v1(s.client_key);
 if p_mode='ALTERNATIVE' then
  v:=portal_private.client_alternative_inquiry_snapshot_v1(b,true);
  return jsonb_build_object('planning',v->'planning','deferralEstimate',v->'deferralEstimate','destination',v->'destination','nonbinding',true);
 end if;
 if (select count(*) from jsonb_object_keys(b))<>13 or not(b ?& array['clientId','contractId','idempotencyKey','publishedAt','sale','paymentOption','quantityTonnes','wagonCount','originalQuantityTonnes','planning','consignee','consigneeDestination','comment']) or b->'quantityTonnes'<>'null'::jsonb or b->'wagonCount'<>'null'::jsonb or b->'planning'<>'null'::jsonb or jsonb_typeof(b->'originalQuantityTonnes')<>'string' or coalesce(b->>'originalQuantityTonnes','')!~'^[0-9]{1,17}(\.[0-9]{1,3})?$' or jsonb_typeof(b->'publishedAt')<>'string' or coalesce(b->>'publishedAt','')!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|[+-][0-9]{2}:[0-9]{2})$' then raise exception 'PUBLISHED_OFFER_PREVIEW_INVALID';end if;
 select * into pub from portal_private.formula_price_publications_v1 order by publication_revision desc limit 1;
 if not found or pub.published_at is distinct from (b->>'publishedAt')::timestamptz or not('CLIENT'=any(pub.audience)) then raise exception 'PUBLISHED_OFFER_STALE_PUBLICATION';end if;
 select portal_private.formula_price_sale_projection_v1(e) into strict sale from jsonb_array_elements(pub.items) e where portal_private.formula_price_sale_projection_v1(e)=b->'sale' and (e->>'validFrom')::date<=(now() at time zone 'Asia/Bishkek')::date and (e->>'validTo')::date>=(now() at time zone 'Asia/Bishkek')::date;
 if sale->>'transport'<>'RAIL' or sale->>'unit'<>'TONNE' or sale->>'currency'<>'USD' then raise exception 'PUBLISHED_OFFER_QUANTITY_OR_TRANSPORT_DENIED';end if;
 perform portal_private.client_published_offer_payment_terms_v1(sale,b->'paymentOption');
 perform portal_private.client_published_consignee_destination_v1(b->'consigneeDestination');
 plan:=portal_private.client_vehicle_planning_estimate_v1(sale,(b->>'originalQuantityTonnes')::numeric);
 if plan is null then raise exception 'VEHICLE_PLANNING_SOURCE_MISSING';end if;
 return jsonb_build_object('planning',plan,'deferralEstimate',null,'destination',null,'nonbinding',true);
exception when no_data_found or too_many_rows then raise exception 'PUBLISHED_OFFER_SOURCE_OR_SCOPE_CONFLICT';
end $f$;
revoke all on function portal_private.client_request_preview_v1(uuid,uuid,uuid,uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;

-- Read-only supplement to existing canonical scoped projection. No private
-- procurement fingerprint or actor identifiers sent to Client.
alter function portal_private.application_business_row_v2(uuid) rename to application_business_row_published_offer_base_v1;
create function portal_private.application_business_row_v2(p_application_key uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,portal_private as $f$
declare base jsonb; x portal_private.client_published_offer_requests_v1%rowtype;alt portal_private.client_alternative_inquiries_v1%rowtype;v jsonb;
begin
 base:=portal_private.application_business_row_published_offer_base_v1(p_application_key);
 select * into x from portal_private.client_published_offer_requests_v1 where application_key=p_application_key;
 if not found then
  select * into alt from portal_private.client_alternative_inquiries_v1 where application_key=p_application_key;
  if not found then return base;end if;
  if base is null or base->>'application_id' is distinct from alt.application_id or base->>'application_price' is not null or base->'price_is_agreed' is distinct from 'false'::jsonb then raise exception 'ALTERNATIVE_PROJECTION_CONFLICT';end if;
  v:=alt.source_snapshot;
  if v->'reference'<>'null'::jsonb then v:=jsonb_set(v,'{reference}',(v->'reference')-'fingerprint'-'revision'-'saleSha256');end if;
  -- The existing Edge wrapper returns the canonical row directly. Sanitize
  -- its duplicate source-form projection too, not just the new supplement.
  if jsonb_typeof(base->'source_form_payload')='object' and base->'source_form_payload' ? 'alternative_inquiry' then
   base:=jsonb_set(base,'{source_form_payload,alternative_inquiry}',v);
  end if;
  return base||jsonb_build_object('alternative_inquiry_request',v);
 end if;
 if base is null or base->>'application_id' is distinct from x.application_id or base->>'application_price' is not null or base->'price_is_agreed' is distinct from 'false'::jsonb then raise exception 'PUBLISHED_OFFER_PROJECTION_CONFLICT';end if;
 if jsonb_typeof(base->'source_form_payload')='object' and base->'source_form_payload' ? 'published_offer' then
  base:=jsonb_set(base,'{source_form_payload,published_offer}',(base#>'{source_form_payload,published_offer}')-'publication_revision'-'publication_fingerprint'-'sale_sha256');
 end if;
 return base||jsonb_build_object('published_offer_request',jsonb_build_object('publishedAt',x.published_at,'sale',x.sale,'paymentOption',x.payment_option,'requestedWagonCount',x.requested_wagons,'originalQuantityTonnes',x.original_tonnes,'quantityTonnes',x.requested_tonnes,'planning',x.planning_snapshot,'consignee',x.consignee,'consigneeDestination',x.consignee_destination,'comment',x.comment,'nonbinding',true));
end $f$;
revoke all on function portal_private.application_business_row_v2(uuid),portal_private.application_business_row_published_offer_base_v1(uuid) from public,anon,authenticated,service_role;
commit;
