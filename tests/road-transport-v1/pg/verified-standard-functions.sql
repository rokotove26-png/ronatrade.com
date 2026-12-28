CREATE OR REPLACE FUNCTION portal_private.server_client_submit_application_v12(p_auth_user uuid, p_session_id uuid, p_client_id text, p_contract_id text, p_publication_item_id uuid, p_quantity_tonnes numeric, p_price_mode portal_private.price_mode_enum, p_proposed_price numeric, p_proposed_currency character, p_destination_country text, p_destination_station text, p_delivery_period_from date, p_delivery_period_to date, p_idempotency_key text, p_request_id uuid, p_correlation_id uuid)
 RETURNS TABLE(application_id text, status text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'portal_private'
AS $function$
begin
 perform portal_private.application_operations_authority_v2();
 if current_setting('rona.application_atomic_bundle',true) is distinct from 'on' then raise exception 'ATOMIC_APPLICATION_BUNDLE_REQUIRED'; end if;
 return query select * from portal_private.server_client_submit_application_review_base_v2(
  p_auth_user,p_session_id,p_client_id,p_contract_id,p_publication_item_id,p_quantity_tonnes,p_price_mode,
  p_proposed_price,p_proposed_currency,p_destination_country,p_destination_station,p_delivery_period_from,
  p_delivery_period_to,p_idempotency_key,p_request_id,p_correlation_id);
end $function$;

CREATE OR REPLACE FUNCTION portal_private.submit_client_application_bundle_v2(p_auth_user uuid, p_session_id uuid, p_body jsonb, p_request_id uuid, p_correlation_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'portal_private'
AS $function$
begin
 perform portal_private.application_operations_authority_v2();
 return portal_private.validate_application_submit_receipt_v2(portal_private.submit_client_application_bundle_authority_base_v2(
  p_auth_user,p_session_id,p_body,p_request_id,p_correlation_id));
end $function$;

CREATE OR REPLACE FUNCTION portal_private.server_client_submit_application_review_base_v2(p_auth_user uuid, p_session_id uuid, p_client_id text, p_contract_id text, p_publication_item_id uuid, p_quantity_tonnes numeric, p_price_mode portal_private.price_mode_enum, p_proposed_price numeric, p_proposed_currency character, p_destination_country text, p_destination_station text, p_delivery_period_from date, p_delivery_period_to date, p_idempotency_key text, p_request_id uuid, p_correlation_id uuid)
 RETURNS TABLE(application_id text, status text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'portal_private'
AS $function$
declare r record;app_id text;app_key uuid;existing portal_private.client_applications;
 receipt portal_private.client_application_submit_receipts_v2;fingerprint text;
begin
 if p_quantity_tonnes is null or p_quantity_tonnes<=0 then raise exception 'QUANTITY_INVALID'; end if;
 if btrim(coalesce(p_destination_country,''))='' or btrim(coalesce(p_destination_station,''))='' then raise exception 'DESTINATION_REQUIRED'; end if;
 if p_delivery_period_to is not null and p_delivery_period_from is not null and p_delivery_period_to<p_delivery_period_from then raise exception 'DELIVERY_PERIOD_INVALID'; end if;
 if btrim(coalesce(p_idempotency_key,''))='' or length(p_idempotency_key)>160 then raise exception 'IDEMPOTENCY_REQUIRED'; end if;
 select au.portal_user_id,cl.id client_key,ct.id contract_key,pi.id publication_item_key,
  pi.product,pi.price,pi.currency,pi.payment_terms,pi.delivery_period_from,pi.delivery_period_to
 into r from portal_private.resolve_portal_auth(p_auth_user,p_session_id) au
 join portal_private.clients cl on cl.client_id=p_client_id
 join portal_private.contracts ct on ct.contract_id=p_contract_id and ct.client_key=cl.id
 join portal_private.publication_items pi on pi.id=p_publication_item_id
 join portal_private.publications pub on pub.id=pi.publication_key
 where au.session_allowed and 'CLIENT'=any(au.roles)
  and portal_private.client_user_has_contract_access(au.portal_user_id,ct.id,now())
  and pub.status::text='PUBLISHED' and pub.audience in ('ALL_CLIENTS','SELECTED_CLIENTS','PUBLIC')
  and pi.item_type::text='PRICE' and pi.distribution_allowed and pi.audience in ('ALL_CLIENTS','SELECTED_CLIENTS','PUBLIC')
  and ((pub.audience<>'SELECTED_CLIENTS' and pi.audience<>'SELECTED_CLIENTS') or exists(
   select 1 from portal_private.publication_client_targets pct where pct.publication_key=pub.id and pct.client_key=cl.id
   and (pct.target_scope='PUBLICATION' or (pct.target_scope='ITEM' and pct.publication_item_key=pi.id))))
  and (pi.valid_from is null or pi.valid_from<=now()) and (pi.valid_to is null or pi.valid_to>=now());
 if not found then raise exception 'CLIENT_PRICE_CONTEXT_DENIED'; end if;
 if p_price_mode::text='ACCEPT_PUBLISHED_PRICE' then
  if p_proposed_price is not null or p_proposed_currency is not null then raise exception 'PUBLISHED_PRICE_OVERPOST'; end if;
 elsif p_price_mode::text='CLIENT_PROPOSED_PRICE' then
  if p_proposed_price is null or p_proposed_price<=0 or p_proposed_currency is null or btrim(p_proposed_currency::text)!~'^[A-Z]{3}$'
   then raise exception 'PROPOSED_PRICE_REQUIRED'; end if;
 else raise exception 'PRICE_MODE_INVALID'; end if;
 perform pg_advisory_xact_lock(hashtextextended('APPLICATION_SUBMIT:'||r.client_key::text||':'||r.contract_key::text||':'||p_idempotency_key,0));
 fingerprint:=encode(extensions.digest(jsonb_build_object('publication_item_id',p_publication_item_id,'quantity',p_quantity_tonnes,
  'price_mode',p_price_mode::text,'proposed_price',p_proposed_price,'proposed_currency',p_proposed_currency,
  'country',btrim(p_destination_country),'station',btrim(p_destination_station),'period_from',p_delivery_period_from,'period_to',p_delivery_period_to)::text,'sha256'),'hex');
 select * into receipt from portal_private.client_application_submit_receipts_v2 sr
  where sr.client_key=r.client_key and sr.contract_key=r.contract_key and sr.idempotency_key=p_idempotency_key;
 if found then
  if receipt.request_fingerprint<>fingerprint then raise exception 'APPLICATION_IDEMPOTENCY_PAYLOAD_CONFLICT'; end if;
  select * into existing from portal_private.client_applications a where a.application_id=receipt.application_id;
  if not found then raise exception 'APPLICATION_RETIRED_NO_RESUBMISSION'; end if;
  return query select existing.application_id,existing.status::text;return;
 end if;
 select * into existing from portal_private.client_applications a where a.client_key=r.client_key and a.contract_key=r.contract_key
  and a.source_submission_state='V1_2_IDEMPOTENCY:'||p_idempotency_key;
 if found then
  if existing.source_publication_item_id is distinct from p_publication_item_id
   or existing.quantity_tonnes is distinct from p_quantity_tonnes or existing.price_mode is distinct from p_price_mode
   or existing.destination is distinct from btrim(p_destination_country)||' / '||btrim(p_destination_station)
   then raise exception 'LEGACY_APPLICATION_RECEIPT_CONFLICT'; end if;
  return query select existing.application_id,existing.status::text;return;
 end if;
 if exists(select 1 from portal_private.client_application_tombstones_v2 t
  where t.application_snapshot->>'source_submission_state'='V1_2_IDEMPOTENCY:'||p_idempotency_key
  and t.application_snapshot->>'client_key'=r.client_key::text and t.application_snapshot->>'contract_key'=r.contract_key::text)
  then raise exception 'APPLICATION_RETIRED_NO_RESUBMISSION'; end if;
 app_id:=portal_private.next_application_business_id(r.client_key);
 insert into portal_private.client_applications(application_id,client_key,contract_key,source_publication_id,
  source_publication_item_id,product,quantity_tonnes,delivery_period_from,delivery_period_to,delivery_basis,destination,
  delivery_method,payment_terms,price_mode,proposed_price,proposed_currency,status,submitted_at,source_system,source_version,
  source_timestamp,authority_state,lifecycle_state,source_price_mode,source_submission_state)
 select app_id,r.client_key,r.contract_key,pi.publication_key,r.publication_item_key,r.product,p_quantity_tonnes,
  p_delivery_period_from,p_delivery_period_to,pi.basis,btrim(p_destination_country)||' / '||btrim(p_destination_station),
  'TO_BE_CONFIRMED',coalesce(r.payment_terms,'TO_VERIFY'),p_price_mode,p_proposed_price,p_proposed_currency,
  'SUBMITTED',now(),'CLIENT_PORTAL','APPLICATION_BUSINESS_V2',now(),'SOURCE_RECEIVED','ACTIVE',
  case when p_price_mode::text='ACCEPT_PUBLISHED_PRICE' then 'PUBLISHED_PRICE' else 'CLIENT_PROPOSED_PRICE' end,
  'V1_2_IDEMPOTENCY:'||p_idempotency_key from portal_private.publication_items pi where pi.id=r.publication_item_key returning id into app_key;
 insert into portal_private.application_lines(application_key,line_no,publication_item_key,product,quantity_tonnes,
  price_mode,published_price,proposed_price,currency,source_mode)
 values(app_key,1,r.publication_item_key,r.product,p_quantity_tonnes,p_price_mode,r.price,p_proposed_price,
  case when p_price_mode::text='ACCEPT_PUBLISHED_PRICE' then r.currency else p_proposed_currency end,
  case when p_price_mode::text='ACCEPT_PUBLISHED_PRICE' then 'PUBLISHED_PRICE' else 'CLIENT_PROPOSED_PRICE' end);
 insert into portal_private.client_application_submit_receipts_v2(client_key,contract_key,idempotency_key,request_fingerprint,application_id)
 values(r.client_key,r.contract_key,p_idempotency_key,fingerprint,app_id);
 insert into portal_private.audit_events(actor_user_id,actor_role,action,entity_type,entity_id,request_id,correlation_id,metadata)
 values(r.portal_user_id,'CLIENT','APPLICATION_SUBMIT_V12','APPLICATION',app_id,p_request_id,p_correlation_id,
  jsonb_build_object('client_id',p_client_id,'contract_id',p_contract_id,'price_mode',p_price_mode::text,
   'data_contract','APPLICATION_BUSINESS_V2','request_fingerprint',fingerprint));
 return query select app_id,'SUBMITTED'::text;
end $function$;

CREATE OR REPLACE FUNCTION portal_private.submit_client_application_bundle_authority_base_v2(p_auth_user uuid, p_session_id uuid, p_body jsonb, p_request_id uuid, p_correlation_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'portal_private'
AS $function$
declare previous text; result jsonb;
begin
 perform portal_private.application_operations_authority_v2();
 previous:=current_setting('rona.application_atomic_bundle',true);
 perform set_config('rona.application_atomic_bundle','on',true);
 result:=portal_private.submit_client_application_bundle_review_base_v2(
  p_auth_user,p_session_id,p_body,p_request_id,p_correlation_id);
 perform set_config('rona.application_atomic_bundle',coalesce(previous,''),true);
 return result;
end $function$;

CREATE OR REPLACE FUNCTION portal_private.validate_application_submit_receipt_v2(p_receipt jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'portal_private'
AS $function$
begin
 perform portal_private.application_operations_authority_v2();
 if p_receipt->>'business_contract' is distinct from 'RONA_APPLICATION_BUSINESS_V2'
  or p_receipt->'bundle_complete' is distinct from 'true'::jsonb or not exists(
   select 1 from portal_private.client_applications a
   join portal_private.client_application_registry_v2 r on r.application_key=a.id and r.retired_at is null
   join portal_private.client_intake_v1 i on i.intake_id=r.primary_intake_id and i.application_key=a.id
   where a.application_id=p_receipt->>'application_id'
    and i.intake_id::text=p_receipt->>'intake_id' and i.durable_id::text=p_receipt->>'durable_id'
    and i.source_record_id=p_receipt->>'source_id'
    and i.routing_state='APPLIED' and i.client_visible and i.admin_visible
    and portal_private.application_retention_decision_v2(a.id)->>'decision'='KEEP'
    and exists(select 1 from portal_private.client_intake_task_links_v1 l
      join portal_private.staff_tasks t on t.id=l.staff_task_id
      where l.intake_id=i.intake_id and t.assigned_functional_role::text='OPERATIONS_DIRECTOR'
       and t.qa_only=false)) then raise exception 'APPLICATION_CANONICAL_SUCCESS_NOT_COMMITTED'; end if;
 return p_receipt;
end $function$;

