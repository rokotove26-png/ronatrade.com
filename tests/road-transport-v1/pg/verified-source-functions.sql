CREATE OR REPLACE FUNCTION portal_private.submit_client_application_bundle_review_base_v2(p_auth_user uuid, p_session_id uuid, p_body jsonb, p_request_id uuid, p_correlation_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'portal_private'
AS $function$
declare app record;ev record;cl uuid;ct uuid;user_key uuid;key text;fp text;
 details jsonb;previous portal_private.client_application_bundle_receipts_v2;i record;
begin
 if jsonb_typeof(p_body) is distinct from 'object' or jsonb_typeof(p_body->'applicationDetails') is distinct from 'object'
  then raise exception 'APPLICATION_DETAILS_REQUIRED'; end if;
 key:=btrim(coalesce(p_body->>'idempotencyKey',''));
 if key='' or length(key)>150 then raise exception 'IDEMPOTENCY_REQUIRED'; end if;
 select c.id,t.id,au.portal_user_id into cl,ct,user_key from portal_private.resolve_portal_auth(p_auth_user,p_session_id) au
  join portal_private.clients c on c.client_id=p_body->>'clientId'
  join portal_private.contracts t on t.contract_id=p_body->>'contractId' and t.client_key=c.id
  where au.session_allowed and 'CLIENT'=any(au.roles) and portal_private.client_user_has_contract_access(au.portal_user_id,t.id,now());
 if cl is null or ct is null or user_key is null then raise exception 'CLIENT_PRICE_CONTEXT_DENIED'; end if;
 perform pg_advisory_xact_lock(hashtextextended('APPLICATION_BUNDLE:'||cl::text||':'||ct::text||':'||key,0));
 fp:=encode(extensions.digest((p_body-'requestId'-'correlationId')::text,'sha256'),'hex');
 select * into previous from portal_private.client_application_bundle_receipts_v2 b
  where b.client_key=cl and b.contract_key=ct and b.idempotency_key=key;
 if found then
  if previous.request_fingerprint<>fp then raise exception 'APPLICATION_IDEMPOTENCY_PAYLOAD_CONFLICT'; end if;
  if not exists(select 1 from portal_private.client_applications where application_id=previous.application_id)
   then raise exception 'APPLICATION_RETIRED_NO_RESUBMISSION'; end if;
  select previous.application_id as application_id into app;
 else
  details:=p_body->'applicationDetails';
  if details->>'message_type' is distinct from 'APPLICATION_DETAILS_V5'
   or details->>'client_id' is distinct from p_body->>'clientId'
   or details->>'contract_id' is distinct from p_body->>'contractId'
   or (details->>'quantity_tonnes')::numeric is distinct from (p_body->>'quantityTonnes')::numeric
   or details#>>'{reference,publication_item_id}' is distinct from p_body->>'publicationItemId'
   then raise exception 'APPLICATION_DETAILS_SOURCE_CONFLICT'; end if;
  select * into app from portal_private.server_client_submit_application_v12(p_auth_user,p_session_id,
   p_body->>'clientId',p_body->>'contractId',(p_body->>'publicationItemId')::uuid,(p_body->>'quantityTonnes')::numeric,
   (p_body->>'priceMode')::portal_private.price_mode_enum,nullif(p_body->>'proposedPrice','')::numeric,
   nullif(p_body->>'proposedCurrency','')::char(3),p_body->>'destinationCountry',p_body->>'destinationStation',
   nullif(p_body->>'deliveryPeriodFrom','')::timestamptz::date,nullif(p_body->>'deliveryPeriodTo','')::timestamptz::date,
   key,p_request_id,p_correlation_id);
  if nullif(details->>'application_id','') is not null and details->>'application_id'<>app.application_id
   then raise exception 'APPLICATION_DETAILS_TARGET_CONFLICT'; end if;
  details:=details||jsonb_build_object('application_id',app.application_id);
  select * into ev from portal_private.server_submit_reverse_event(p_auth_user,p_session_id::text,'CLIENT_MESSAGE_SUBMIT',
   'APPLICATION','APPLICATION',app.application_id,p_body->>'clientId',p_body->>'contractId',null,details,
   'APPLICATION-DETAILS:'||app.application_id,p_request_id,p_correlation_id);
  insert into portal_private.client_application_bundle_receipts_v2(client_key,contract_key,idempotency_key,
   request_fingerprint,application_id,details_event_id) values(cl,ct,key,fp,app.application_id,ev.event_id);
 end if;
 select ci.intake_id,ci.durable_id,ci.source_record_id,ci.source_submitted_at,ci.routing_state into i
 from portal_private.client_intake_v1 ci join portal_private.client_applications a on a.id=ci.application_key
 where a.application_id=app.application_id and ci.source_kind='CLIENT_APPLICATION';
 if i.intake_id is null or not exists(select 1 from portal_private.client_intake_task_links_v1 l where l.intake_id=i.intake_id)
  then raise exception 'APPLICATION_DURABILITY_OR_ROUTING_MISSING'; end if;
 return jsonb_build_object('application_id',app.application_id,'intake_id',i.intake_id,'durable_id',i.durable_id,
  'source_id',i.source_record_id,'submitted_at',i.source_submitted_at,'routing_state',i.routing_state,
  'bundle_complete',true,'business_contract','RONA_APPLICATION_BUSINESS_V2');
end $function$
;
CREATE OR REPLACE FUNCTION portal_private.submit_admin_impersonated_client_application_bundle_v2(p_impersonation_session_id uuid, p_actor_admin_portal_user_id uuid, p_actor_admin_auth_user_id uuid, p_actor_admin_session_id uuid, p_effective_portal_user_id uuid, p_body jsonb, p_request_id uuid, p_correlation_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'portal_private'
AS $function$
declare
  app record;
  ev record;
  authz record;
  key text;
  fp text;
  details jsonb;
  previous portal_private.client_application_bundle_receipts_v2;
  i record;
  corr uuid;
  supplied_client_key text;
begin
  perform portal_private.application_operations_authority_v2();
  perform set_config('rona.application_atomic_bundle','on',true);

  if jsonb_typeof(p_body) is distinct from 'object'
     or jsonb_typeof(p_body->'applicationDetails') is distinct from 'object'
  then raise exception 'APPLICATION_DETAILS_REQUIRED'; end if;

  key:=btrim(coalesce(p_body->>'idempotencyKey',''));
  if key='' or length(key)>150 then raise exception 'IDEMPOTENCY_REQUIRED'; end if;

  select * into authz
  from portal_private.assert_admin_client_impersonation_business_v2(
    p_impersonation_session_id,p_actor_admin_portal_user_id,p_actor_admin_auth_user_id,
    p_actor_admin_session_id,p_effective_portal_user_id,p_body->>'clientId',p_body->>'contractId'
  );
  corr:=coalesce(p_correlation_id,authz.correlation_id);

  supplied_client_key:=coalesce(nullif(btrim(p_body->>'client_key'),''),nullif(btrim(p_body->>'clientKey'),''));
  if supplied_client_key is not null and supplied_client_key<>authz.client_key::text
    then raise exception 'IMPERSONATION_TARGET_CLIENT_KEY_MISMATCH'; end if;

  perform pg_advisory_xact_lock(hashtextextended('APPLICATION_BUNDLE:'||authz.client_key::text||':'||authz.contract_key::text||':'||key,0));
  fp:=encode(extensions.digest((p_body-'requestId'-'correlationId')::text,'sha256'),'hex');

  select * into previous
  from portal_private.client_application_bundle_receipts_v2 b
  where b.client_key=authz.client_key and b.contract_key=authz.contract_key and b.idempotency_key=key;

  if found then
    if previous.request_fingerprint<>fp then raise exception 'APPLICATION_IDEMPOTENCY_PAYLOAD_CONFLICT'; end if;
    if not exists(select 1 from portal_private.client_applications where application_id=previous.application_id)
      then raise exception 'APPLICATION_RETIRED_NO_RESUBMISSION'; end if;
    select ci.intake_id,ci.durable_id,ci.source_record_id,ci.source_submitted_at,ci.routing_state into i
    from portal_private.client_intake_v1 ci
    join portal_private.client_applications a on a.id=ci.application_key
    where a.application_id=previous.application_id and ci.source_kind='CLIENT_APPLICATION'
    limit 1;
    if i.intake_id is null then raise exception 'APPLICATION_DURABILITY_OR_ROUTING_MISSING'; end if;
    return jsonb_build_object(
      'application_id',previous.application_id,'intake_id',i.intake_id,'durable_id',i.durable_id,
      'source_id',i.source_record_id,'submitted_at',i.source_submitted_at,'routing_state',i.routing_state,
      'bundle_complete',true,'business_contract','RONA_APPLICATION_BUSINESS_V2'
    );
  end if;

  details:=p_body->'applicationDetails';
  if details->>'message_type' is distinct from 'APPLICATION_DETAILS_V5'
     or details->>'client_id' is distinct from p_body->>'clientId'
     or details->>'contract_id' is distinct from p_body->>'contractId'
     or (details->>'quantity_tonnes')::numeric is distinct from (p_body->>'quantityTonnes')::numeric
     or details#>>'{reference,publication_item_id}' is distinct from p_body->>'publicationItemId'
  then raise exception 'APPLICATION_DETAILS_SOURCE_CONFLICT'; end if;

  select * into app
  from portal_private.server_admin_impersonated_client_submit_application_v12(
    p_impersonation_session_id,p_actor_admin_portal_user_id,p_actor_admin_auth_user_id,p_actor_admin_session_id,
    p_effective_portal_user_id,p_body->>'clientId',p_body->>'contractId',(p_body->>'publicationItemId')::uuid,
    (p_body->>'quantityTonnes')::numeric,(p_body->>'priceMode')::portal_private.price_mode_enum,
    nullif(p_body->>'proposedPrice','')::numeric,nullif(p_body->>'proposedCurrency','')::char(3),
    p_body->>'destinationCountry',p_body->>'destinationStation',
    nullif(p_body->>'deliveryPeriodFrom','')::timestamptz::date,
    nullif(p_body->>'deliveryPeriodTo','')::timestamptz::date,
    key,p_request_id,corr
  );

  if nullif(details->>'application_id','') is not null
     and details->>'application_id'<>app.application_id
  then raise exception 'APPLICATION_DETAILS_TARGET_CONFLICT'; end if;

  details:=details||jsonb_build_object('application_id',app.application_id);
  select * into ev
  from portal_private.server_admin_impersonated_submit_reverse_event(
    p_impersonation_session_id,p_actor_admin_portal_user_id,p_actor_admin_auth_user_id,p_actor_admin_session_id,
    p_effective_portal_user_id,'CLIENT_MESSAGE_SUBMIT','APPLICATION','APPLICATION',app.application_id,
    p_body->>'clientId',p_body->>'contractId',null,details,'APPLICATION-DETAILS:'||app.application_id,
    p_request_id,corr
  );

  insert into portal_private.client_application_bundle_receipts_v2(
    client_key,contract_key,idempotency_key,request_fingerprint,application_id,details_event_id
  ) values(authz.client_key,authz.contract_key,key,fp,app.application_id,ev.event_id);

  select ci.intake_id,ci.durable_id,ci.source_record_id,ci.source_submitted_at,ci.routing_state into i
  from portal_private.client_intake_v1 ci
  join portal_private.client_applications a on a.id=ci.application_key
  where a.application_id=app.application_id and ci.source_kind='CLIENT_APPLICATION'
  limit 1;
  if i.intake_id is null
     or not exists(select 1 from portal_private.client_intake_task_links_v1 l where l.intake_id=i.intake_id)
  then raise exception 'APPLICATION_DURABILITY_OR_ROUTING_MISSING'; end if;

  insert into portal_private.audit_events(
    actor_user_id,actor_role,action,entity_type,entity_id,request_id,correlation_id,metadata
  ) values(
    p_actor_admin_portal_user_id,'ADMIN','APPLICATION_BUSINESS_V2_SUBMIT_IMPERSONATED','APPLICATION',
    app.application_id,coalesce(p_request_id,gen_random_uuid()),corr,
    jsonb_build_object(
      'impersonation_session_id',p_impersonation_session_id,
      'actor_admin_auth_user_id',p_actor_admin_auth_user_id,
      'actor_admin_portal_user_id',p_actor_admin_portal_user_id,
      'actor_admin_session_id',p_actor_admin_session_id,
      'effective_portal_user_id',p_effective_portal_user_id,
      'effective_role','CLIENT',
      'target_client_key',authz.client_key,
      'client_id',p_body->>'clientId',
      'contract_id',p_body->>'contractId',
      'action_type','APPLICATION_CREATE',
      'resulting_application_id',app.application_id
    )
  );

  return jsonb_build_object(
    'application_id',app.application_id,'intake_id',i.intake_id,'durable_id',i.durable_id,
    'source_id',i.source_record_id,'submitted_at',i.source_submitted_at,'routing_state',i.routing_state,
    'bundle_complete',true,'business_contract','RONA_APPLICATION_BUSINESS_V2'
  );
end;
$function$
;
CREATE OR REPLACE FUNCTION portal_private.submit_delivered_application_bundle_review_base_v2(p_auth_user uuid, p_session_id uuid, p_body jsonb, p_request_id uuid, p_correlation_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'portal_private'
AS $function$
declare ev record; i portal_private.client_intake_v1; app text; payload jsonb; identity record; k text; cl uuid; ct uuid; fp text; previous portal_private.client_application_bundle_receipts_v2;
begin
 perform portal_private.application_operations_authority_v2();
 payload:=p_body->'payload'; k:=nullif(btrim(p_body->>'idempotency_key'),'');
 if k is null or length(k)>150 or p_body->>'role' is distinct from 'CLIENT'
  or p_body->>'event_type' is distinct from 'CLIENT_MESSAGE_SUBMIT'
  or p_body->>'authority_domain' is distinct from 'PRICE_CALCULATION'
  or p_body->>'authority_target_type' is distinct from 'PUBLICATION_ITEM'
  or payload->>'message_type' is distinct from 'DELIVERED_PRICE_CALCULATION_REQUEST_V1'
  or payload->>'client_id' is distinct from p_body->>'client_id'
  or payload->>'contract_id' is distinct from p_body->>'contract_id'
  or payload#>>'{reference,publication_item_id}' is distinct from p_body->>'authority_target_id'
  or jsonb_typeof(payload->'quantity_tonnes') is distinct from 'number'
  then raise exception 'APPLICATION_DELIVERED_SOURCE_CONFLICT'; end if;
 select * into identity from portal_private.resolve_portal_auth(p_auth_user,p_session_id) where session_allowed;
 if not found or not ('CLIENT'=any(identity.roles)) then raise exception 'APPLICATION_SESSION_DENIED'; end if;
 select c.id,t.id into cl,ct from portal_private.clients c
  join portal_private.contracts t on t.client_key=c.id
  where c.client_id=p_body->>'client_id' and t.contract_id=p_body->>'contract_id'
   and portal_private.client_user_has_contract_access(identity.portal_user_id,t.id,now());
 if cl is null or ct is null then raise exception 'APPLICATION_SCOPE_DENIED'; end if;
 perform pg_advisory_xact_lock(hashtextextended('APPLICATION_BUNDLE:'||cl::text||':'||ct::text||':'||k,0));
 fp:=encode(extensions.digest((p_body-'requestId'-'correlationId')::text,'sha256'),'hex');
 select * into previous from portal_private.client_application_bundle_receipts_v2 b
  where b.client_key=cl and b.contract_key=ct and b.idempotency_key=k;
 if found then
  if previous.request_fingerprint<>fp then raise exception 'APPLICATION_IDEMPOTENCY_PAYLOAD_CONFLICT'; end if;
  if not exists(select 1 from portal_private.client_applications where application_id=previous.application_id)
   then raise exception 'APPLICATION_RETIRED_NO_RESUBMISSION'; end if;
  select * into i from portal_private.client_intake_v1 where source_kind='PORTAL_REVERSE_EVENT' and source_record_id=previous.details_event_id;
  if i.intake_id is null then raise exception 'APPLICATION_DURABILITY_OR_ROUTING_MISSING'; end if;
  return jsonb_build_object('application_id',previous.application_id,'event_id',previous.details_event_id,
   'intake_id',i.intake_id,'durable_id',i.durable_id,'source_id',i.source_record_id,
   'submitted_at',i.source_submitted_at,'bundle_complete',true,'business_contract','RONA_APPLICATION_BUSINESS_V2');
 end if;
 -- Only a published item available to this authorized client may start a fresh request.
 if not exists(select 1 from portal_private.publication_items pi
  join portal_private.publications pub on pub.id=pi.publication_key
  where pi.id=(p_body->>'authority_target_id')::uuid and pi.product=payload->>'product'
   and pub.status::text='PUBLISHED' and pi.item_type::text='PRICE' and pi.distribution_allowed
   and pub.audience in ('ALL_CLIENTS','SELECTED_CLIENTS','PUBLIC') and pi.audience in ('ALL_CLIENTS','SELECTED_CLIENTS','PUBLIC')
   and (pi.valid_from is null or pi.valid_from<=now()) and (pi.valid_to is null or pi.valid_to>=now())
   and ((pub.audience<>'SELECTED_CLIENTS' and pi.audience<>'SELECTED_CLIENTS') or exists(
    select 1 from portal_private.publication_client_targets pt where pt.publication_key=pub.id and pt.client_key=cl
     and (pt.target_scope='PUBLICATION' or (pt.target_scope='ITEM' and pt.publication_item_key=pi.id)))))
  then raise exception 'CLIENT_PRICE_CONTEXT_DENIED'; end if;
 select * into ev from portal_private.server_submit_reverse_event(p_auth_user,p_session_id::text,
  p_body->>'event_type',p_body->>'authority_domain',p_body->>'authority_target_type',p_body->>'authority_target_id',
  p_body->>'client_id',p_body->>'contract_id',null,payload,k,p_request_id,p_correlation_id);
 select * into i from portal_private.client_intake_v1 where source_kind='PORTAL_REVERSE_EVENT' and source_record_id=ev.event_id;
 app:=portal_private.materialize_client_application_v2(i.intake_id);
 perform portal_private.process_client_intake_outbox_v1(100);
 if app is null or not exists(select 1 from portal_private.client_applications where application_id=app)
  then raise exception 'APPLICATION_RETIRED_NO_RESUBMISSION'; end if;
 if not exists(select 1 from portal_private.client_intake_task_links_v1 l join portal_private.staff_tasks t on t.id=l.staff_task_id
  where l.intake_id=i.intake_id and t.assigned_functional_role::text='OPERATIONS_DIRECTOR' and t.qa_only=false)
  then raise exception 'APPLICATION_DURABILITY_OR_ROUTING_MISSING'; end if;
 insert into portal_private.client_application_bundle_receipts_v2(client_key,contract_key,idempotency_key,request_fingerprint,application_id,details_event_id)
  values(cl,ct,k,fp,app,ev.event_id);
 return jsonb_build_object('application_id',app,'event_id',ev.event_id,'intake_id',i.intake_id,'durable_id',i.durable_id,
  'source_id',i.source_record_id,'submitted_at',i.source_submitted_at,'bundle_complete',true,
  'business_contract','RONA_APPLICATION_BUSINESS_V2');
end $function$
;
CREATE OR REPLACE FUNCTION portal_private.submit_admin_impersonated_delivered_application_bundle_v2(p_impersonation_session_id uuid, p_actor_admin_portal_user_id uuid, p_actor_admin_auth_user_id uuid, p_actor_admin_session_id uuid, p_effective_portal_user_id uuid, p_body jsonb, p_request_id uuid, p_correlation_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'portal_private'
AS $function$
declare
  ev record;
  i portal_private.client_intake_v1;
  app text;
  payload jsonb;
  authz record;
  key text;
  fp text;
  previous portal_private.client_application_bundle_receipts_v2;
  corr uuid;
  supplied_client_key text;
begin
  perform portal_private.application_operations_authority_v2();
  perform set_config('rona.application_atomic_bundle','on',true);

  payload:=p_body->'payload';
  key:=nullif(btrim(p_body->>'idempotency_key'),'');
  if key is null or length(key)>150
     or p_body->>'role' is distinct from 'CLIENT'
     or p_body->>'event_type' is distinct from 'CLIENT_MESSAGE_SUBMIT'
     or p_body->>'authority_domain' is distinct from 'PRICE_CALCULATION'
     or p_body->>'authority_target_type' is distinct from 'PUBLICATION_ITEM'
     or payload->>'message_type' is distinct from 'DELIVERED_PRICE_CALCULATION_REQUEST_V1'
     or payload->>'client_id' is distinct from p_body->>'client_id'
     or payload->>'contract_id' is distinct from p_body->>'contract_id'
     or payload#>>'{reference,publication_item_id}' is distinct from p_body->>'authority_target_id'
     or jsonb_typeof(payload->'quantity_tonnes') is distinct from 'number'
  then raise exception 'APPLICATION_DELIVERED_SOURCE_CONFLICT'; end if;

  select * into authz
  from portal_private.assert_admin_client_impersonation_business_v2(
    p_impersonation_session_id,p_actor_admin_portal_user_id,p_actor_admin_auth_user_id,
    p_actor_admin_session_id,p_effective_portal_user_id,p_body->>'client_id',p_body->>'contract_id'
  );
  corr:=coalesce(p_correlation_id,authz.correlation_id);

  supplied_client_key:=coalesce(nullif(btrim(p_body->>'client_key'),''),nullif(btrim(p_body->>'clientKey'),''));
  if supplied_client_key is not null and supplied_client_key<>authz.client_key::text
    then raise exception 'IMPERSONATION_TARGET_CLIENT_KEY_MISMATCH'; end if;

  perform pg_advisory_xact_lock(hashtextextended('APPLICATION_BUNDLE:'||authz.client_key::text||':'||authz.contract_key::text||':'||key,0));
  fp:=encode(extensions.digest((p_body-'requestId'-'correlationId')::text,'sha256'),'hex');

  select * into previous
  from portal_private.client_application_bundle_receipts_v2 b
  where b.client_key=authz.client_key and b.contract_key=authz.contract_key and b.idempotency_key=key;

  if found then
    if previous.request_fingerprint<>fp then raise exception 'APPLICATION_IDEMPOTENCY_PAYLOAD_CONFLICT'; end if;
    if not exists(select 1 from portal_private.client_applications where application_id=previous.application_id)
      then raise exception 'APPLICATION_RETIRED_NO_RESUBMISSION'; end if;
    select * into i
    from portal_private.client_intake_v1
    where source_kind='PORTAL_REVERSE_EVENT' and source_record_id=previous.details_event_id
    limit 1;
    if i.intake_id is null then raise exception 'APPLICATION_DURABILITY_OR_ROUTING_MISSING'; end if;
    return jsonb_build_object(
      'application_id',previous.application_id,'event_id',previous.details_event_id,
      'intake_id',i.intake_id,'durable_id',i.durable_id,'source_id',i.source_record_id,
      'submitted_at',i.source_submitted_at,'bundle_complete',true,
      'business_contract','RONA_APPLICATION_BUSINESS_V2'
    );
  end if;

  if not exists(
    select 1
    from portal_private.publication_items pi
    join portal_private.publications pub on pub.id=pi.publication_key
    where pi.id=(p_body->>'authority_target_id')::uuid
      and pi.product=payload->>'product'
      and pub.status::text='PUBLISHED'
      and pi.item_type::text='PRICE'
      and pi.distribution_allowed
      and pub.audience in ('ALL_CLIENTS','SELECTED_CLIENTS','PUBLIC')
      and pi.audience in ('ALL_CLIENTS','SELECTED_CLIENTS','PUBLIC')
      and (pi.valid_from is null or pi.valid_from<=now())
      and (pi.valid_to is null or pi.valid_to>=now())
      and (
        (pub.audience<>'SELECTED_CLIENTS' and pi.audience<>'SELECTED_CLIENTS')
        or exists(
          select 1 from portal_private.publication_client_targets pt
          where pt.publication_key=pub.id
            and pt.client_key=authz.client_key
            and (pt.target_scope='PUBLICATION' or (pt.target_scope='ITEM' and pt.publication_item_key=pi.id))
        )
      )
  ) then raise exception 'CLIENT_PRICE_CONTEXT_DENIED'; end if;

  select * into ev
  from portal_private.server_admin_impersonated_submit_reverse_event(
    p_impersonation_session_id,p_actor_admin_portal_user_id,p_actor_admin_auth_user_id,p_actor_admin_session_id,
    p_effective_portal_user_id,p_body->>'event_type',p_body->>'authority_domain',
    p_body->>'authority_target_type',p_body->>'authority_target_id',
    p_body->>'client_id',p_body->>'contract_id',null,payload,key,p_request_id,corr
  );

  select * into i
  from portal_private.client_intake_v1
  where source_kind='PORTAL_REVERSE_EVENT' and source_record_id=ev.event_id
  limit 1;
  if i.intake_id is null then raise exception 'APPLICATION_DURABILITY_OR_ROUTING_MISSING'; end if;

  app:=portal_private.materialize_client_application_v2(i.intake_id);
  perform portal_private.process_client_intake_outbox_v1(100);

  if app is null or not exists(select 1 from portal_private.client_applications where application_id=app)
    then raise exception 'APPLICATION_RETIRED_NO_RESUBMISSION'; end if;
  if not exists(
    select 1
    from portal_private.client_intake_task_links_v1 l
    join portal_private.staff_tasks t on t.id=l.staff_task_id
    where l.intake_id=i.intake_id
      and t.assigned_functional_role::text='OPERATIONS_DIRECTOR'
      and t.qa_only=false
  ) then raise exception 'APPLICATION_DURABILITY_OR_ROUTING_MISSING'; end if;

  insert into portal_private.client_application_bundle_receipts_v2(
    client_key,contract_key,idempotency_key,request_fingerprint,application_id,details_event_id
  ) values(authz.client_key,authz.contract_key,key,fp,app,ev.event_id);

  insert into portal_private.audit_events(
    actor_user_id,actor_role,action,entity_type,entity_id,request_id,correlation_id,metadata
  ) values(
    p_actor_admin_portal_user_id,'ADMIN','APPLICATION_BUSINESS_V2_DELIVERED_PRICE_IMPERSONATED','APPLICATION',
    app,coalesce(p_request_id,gen_random_uuid()),corr,
    jsonb_build_object(
      'impersonation_session_id',p_impersonation_session_id,
      'actor_admin_auth_user_id',p_actor_admin_auth_user_id,
      'actor_admin_portal_user_id',p_actor_admin_portal_user_id,
      'actor_admin_session_id',p_actor_admin_session_id,
      'effective_portal_user_id',p_effective_portal_user_id,
      'effective_role','CLIENT',
      'target_client_key',authz.client_key,
      'client_id',p_body->>'client_id',
      'contract_id',p_body->>'contract_id',
      'action_type','DELIVERED_PRICE_REQUEST',
      'resulting_application_id',app,
      'source_event_id',ev.event_id
    )
  );

  return jsonb_build_object(
    'application_id',app,'event_id',ev.event_id,'intake_id',i.intake_id,'durable_id',i.durable_id,
    'source_id',i.source_record_id,'submitted_at',i.source_submitted_at,'bundle_complete',true,
    'business_contract','RONA_APPLICATION_BUSINESS_V2'
  );
end;
$function$
;
CREATE OR REPLACE FUNCTION portal_private.materialize_client_application_v2(p_intake_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'portal_private'
AS $function$
declare i portal_private.client_intake_v1; a portal_private.client_applications; p jsonb; authority uuid;
 app_key uuid; app_id text; old_task_status text; pub_item uuid; pub_key uuid; source_quantity numeric;
 source_destination text; source_product text;
begin
 authority:=portal_private.application_operations_authority_v2();
 perform pg_advisory_xact_lock(hashtextextended('RONA_APPLICATION_INTAKE:'||p_intake_id::text,0));
 select * into i from portal_private.client_intake_v1 where intake_id=p_intake_id for update;
 if not found then raise exception 'APPLICATION_SOURCE_INTAKE_MISSING'; end if;
 if exists(select 1 from portal_private.client_application_source_disposition_v2 where intake_id=i.intake_id
  and disposition in ('DELETED','TECHNICAL_ONLY','TERMINAL_REQUEST')) then return null; end if;
 if exists(select 1 from portal_private.client_application_tombstones_v2 where primary_intake_id=i.intake_id) then return null; end if;
 if i.source_kind='CLIENT_APPLICATION' then
  select * into a from portal_private.client_applications where id=i.source_internal_key and application_id=i.source_record_id;
  if not found then
   if exists(select 1 from portal_private.client_application_tombstones_v2 where application_id=i.source_record_id) then return null; end if;
   raise exception 'APPLICATION_SOURCE_BUSINESS_ROW_MISSING';
  end if;
  if (i.client_key,i.contract_key) is distinct from (a.client_key,a.contract_key) then raise exception 'APPLICATION_SOURCE_CONTEXT_CONFLICT'; end if;
  update portal_private.client_intake_v1 set application_key=a.id where intake_id=i.intake_id;
  app_id:=portal_private.ensure_application_registry_v2(a.id);
  insert into portal_private.client_application_source_disposition_v2(intake_id,disposition,reason_code,application_key)
   values(i.intake_id,'BUSINESS','CANONICAL_CLIENT_APPLICATION',a.id) on conflict(intake_id) do nothing;
  return app_id;
 end if;
 if i.source_kind<>'PORTAL_REVERSE_EVENT' then raise exception 'APPLICATION_SOURCE_KIND_UNSUPPORTED'; end if;
 if i.actionable_type<>'DELIVERED_PRICE_CALCULATION_REQUEST_V1' then
  if i.actionable_type not in ('APPLICATION_DETAILS_V5','APPLICATION_DETAILS_V4','APPLICATION_DETAILS_V3',
   'CLIENT_CLAIM_SUBMIT','CLIENT_PAYMENT_PROOF_SUBMIT','CLIENT_DOCUMENT_ACK','CLIENT_MESSAGE_SUBMIT','COMMERCIAL_TERMS_REQUEST_V1')
   then raise exception 'APPLICATION_CLASSIFICATION_POLICY_MISSING'; end if;
  insert into portal_private.client_application_source_disposition_v2(intake_id,disposition,reason_code)
  values(i.intake_id,'TECHNICAL_ONLY',case when i.actionable_type like 'APPLICATION_DETAILS_%'
   then 'DETAIL_EVENT_IS_NOT_AN_APPLICATION' else 'NON_APPLICATION_ACTIONABLE_EVENT' end) on conflict(intake_id) do nothing;
  return null;
 end if;
 select * into a from portal_private.client_applications where source_intake_key=i.intake_id;
 if found then return portal_private.ensure_application_registry_v2(a.id); end if;
 select st.status::text into old_task_status from portal_private.staff_tasks st
  where st.source_reverse_event_key=i.source_internal_key
   or st.id in (select staff_task_id from portal_private.client_intake_task_links_v1 where intake_id=i.intake_id)
  order by st.decision_at desc nulls last,st.created_at desc limit 1;
 if old_task_status in ('COMPLETED','CLOSED','REJECTED') then
  insert into portal_private.client_application_source_disposition_v2(intake_id,disposition,reason_code)
   values(i.intake_id,'TERMINAL_REQUEST','HISTORICAL_REQUEST_PROCESS_ALREADY_FINISHED') on conflict(intake_id) do nothing;
  return null;
 end if;
 if not exists(select 1 from portal_private.clients cl join portal_private.contracts ct on ct.client_key=cl.id
  where cl.id=i.client_key and ct.id=i.contract_key and nullif(btrim(cl.legal_name),'') is not null)
  then raise exception 'APPLICATION_CLIENT_CHAIN_MISSING'; end if;
 p:=portal_private.client_intake_effective_payload_v1(i.intake_id);
 if p->>'client_id' is distinct from (select client_id from portal_private.clients where id=i.client_key)
  or p->>'contract_id' is distinct from (select contract_id from portal_private.contracts where id=i.contract_key)
  then raise exception 'APPLICATION_SOURCE_CONTEXT_CONFLICT'; end if;
 if jsonb_typeof(p->'quantity_tonnes') is distinct from 'number' then raise exception 'APPLICATION_SOURCE_QUANTITY_INVALID'; end if;
 source_quantity:=(p->>'quantity_tonnes')::numeric;source_product:=nullif(btrim(p->>'product'),'');
 source_destination:=case when jsonb_typeof(p->'destination')='object' then nullif(btrim(p#>>'{destination,station}'),'')
  else nullif(btrim(p->>'destination'),'') end;
 if source_quantity<=0 or source_product is null or source_destination is null then raise exception 'APPLICATION_SOURCE_FACTS_INCOMPLETE'; end if;
 if nullif(p#>>'{reference,publication_item_id}','') is not null then
  pub_item:=(p#>>'{reference,publication_item_id}')::uuid;
  select publication_key into pub_key from portal_private.publication_items where id=pub_item;
  if not found then raise exception 'APPLICATION_SOURCE_PUBLICATION_MISSING'; end if;
 end if;
 app_key:=gen_random_uuid();app_id:=portal_private.next_application_business_id(i.client_key);
 insert into portal_private.client_applications(id,application_id,client_key,contract_key,source_intake_key,
  source_publication_id,source_publication_item_id,product,quantity_tonnes,delivery_period_from,delivery_period_to,
  delivery_basis,destination,delivery_method,payment_terms,price_mode,proposed_price,proposed_currency,status,submitted_at,
  source_system,source_version,source_timestamp,authority_state,lifecycle_state,source_price_mode,source_submission_state)
 values(app_key,app_id,i.client_key,i.contract_key,i.intake_id,pub_key,pub_item,source_product,source_quantity,
  nullif(p#>>'{shipment,period_from}','')::timestamptz::date,nullif(p#>>'{shipment,period_to}','')::timestamptz::date,
  portal_private.client_intake_requested_delivery_basis_v1(p),source_destination,'TO_BE_CONFIRMED',coalesce(nullif(p#>>'{commercial,payment_terms}',''),'TO_BE_AGREED'),
  'REQUEST_DELIVERED_PRICE',null,null,'SUBMITTED',i.source_submitted_at,'CLIENT_INTAKE','APPLICATION_BUSINESS_V2',
  i.source_submitted_at,'SOURCE_RECEIVED','ACTIVE','REQUEST_DELIVERED_PRICE','SOURCE_INTAKE:'||i.intake_id::text);
 update portal_private.client_intake_v1 set application_key=app_key where intake_id=i.intake_id;
 perform portal_private.ensure_application_registry_v2(app_key);
 update portal_private.staff_tasks st set application_key=app_key,title='Application '||app_id,
  description=coalesce(st.description,'')||E'\nCanonical application: '||app_id
  where (st.source_reverse_event_key=i.source_internal_key
   or st.id in (select staff_task_id from portal_private.client_intake_task_links_v1 where intake_id=i.intake_id)) and st.application_key is null;
 insert into portal_private.client_application_source_disposition_v2(intake_id,disposition,reason_code,application_key)
  values(i.intake_id,'BUSINESS','MATERIALIZED_FROM_AUTHORITATIVE_INTAKE',app_key) on conflict(intake_id) do nothing;
 return app_id;
end $function$
;
CREATE OR REPLACE FUNCTION portal_private.server_executive_register_deal_v12(p_actor uuid, p_role portal_private.staff_functional_role_enum, p_application_id text, p_request_id uuid, p_correlation_id uuid)
 RETURNS TABLE(deal_id text, application_status text)
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'portal_private'
AS $function$
declare
  a portal_private.client_applications%rowtype;
  dk uuid;
  did text;
  regid text;
  deltaid text;
  afterv jsonb;
begin
  if p_request_id is null then raise exception 'REQUEST_ID_REQUIRED'; end if;
  if p_role='EXECUTIVE_DIRECTOR'::portal_private.staff_functional_role_enum then
    p_role:='OPERATIONS_DIRECTOR'::portal_private.staff_functional_role_enum;
  end if;
  if p_role<>'OPERATIONS_DIRECTOR'::portal_private.staff_functional_role_enum
     or not exists(
       select 1 from portal_private.staff_user_roles s
       where s.user_id=p_actor
         and s.functional_role='OPERATIONS_DIRECTOR'::portal_private.staff_functional_role_enum
         and s.status='ACTIVE'::portal_private.binding_status_enum
         and s.revoked_at is null
     )
     or not portal_private.staff_user_has_domain_action(p_actor,'DEAL','REGISTER')
  then raise exception 'DEAL_REGISTRATION_DENIED'; end if;

  select * into a from portal_private.client_applications where client_applications.application_id=p_application_id for update;
  if not found then raise exception 'APPLICATION_NOT_FOUND'; end if;
  if a.status='DEAL_REGISTERED' and a.linked_deal_key is not null then
    select d.deal_id into did from portal_private.deals d where d.id=a.linked_deal_key;
    return query select did,'DEAL_REGISTERED'::text;
    return;
  end if;
  if a.status<>'ACCEPTED_AWAITING_DEAL_REGISTRATION' then raise exception 'APPLICATION_NOT_READY_FOR_DEAL'; end if;


  if not exists(
    select 1 from portal_private.owner_application_workflow w
    where w.application_key=a.id
      and w.supplier_approved_at is not null
      and w.business_status in ('SUPPLIER_APPROVED','DEAL')
  ) then
    raise exception using errcode='23514',
      message='SUPPLIER_RESOURCE_CONFIRMATION_REQUIRED_BEFORE_DEAL_REGISTRATION';
  end if;


  if a.source_price_mode='REQUEST_DELIVERED_PRICE' then
    if a.source_intake_key is null then
      raise exception 'DEAL_BASIS_CLIENT_INTAKE_SOURCE_MISSING';end if;
    if a.delivery_basis is distinct from
       portal_private.client_intake_requested_delivery_basis_v1(
         portal_private.client_intake_effective_payload_v1(a.source_intake_key))
       and not exists(
         select 1 from portal_private.client_application_audit_v2 ba
         where ba.application_id=a.application_id
           and ba.event_type='OWNER_APPROVED_DELIVERY_BASIS_RECONCILED_V1'
           and ba.evidence->>'approved_basis'=a.delivery_basis
           and nullif(ba.evidence->>'owner_directive_source','') is not null
       )
    then raise exception 'DEAL_DELIVERED_BASIS_NOT_SOURCE_LOCKED';end if;
  elsif a.source_price_mode='PUBLISHED_PRICE' and a.source_publication_item_id is not null then
    if a.delivery_basis is distinct from (
        select pi.basis from portal_private.publication_items pi
        where pi.id=a.source_publication_item_id)
      and not exists(
        select 1 from portal_private.client_application_audit_v2 ba
        where ba.application_id=a.application_id
          and ba.event_type='OWNER_APPROVED_DELIVERY_BASIS_RECONCILED_V1'
          and ba.evidence->>'approved_basis'=a.delivery_basis
          and nullif(ba.evidence->>'owner_directive_source','') is not null
      )
    then raise exception 'DEAL_PUBLISHED_BASIS_NOT_SOURCE_LOCKED';end if;
  end if;

  did:=portal_private.next_deal_business_id();
  insert into portal_private.deals(deal_id,client_key,contract_key,business_status,opened_at,source_system,source_version,source_timestamp,authority_state,lifecycle_state)
  values(did,a.client_key,a.contract_key,'REGISTERED',now(),'OPERATIONS_REGISTRATION','DATA_CONTRACT_V1_2',now(),'CONFIRMED','ACTIVE')
  returning id into dk;
  -- Defaults only: creates an execution shell, NOT product/volume/payment approval.
  insert into portal_private.owner_deal_workflow(deal_key)
    values(dk) on conflict (deal_key) do nothing;


  update portal_private.client_applications
  set linked_deal_key=dk,status='DEAL_REGISTERED',lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum,updated_at=now()
  where id=a.id;

  regid:='REG-'||did;
  insert into portal_private.deal_registrations(registration_id,application_key,deal_key,registered_by,registered_at,registration_mode,source_system,source_version)
  values(regid,a.id,dk,p_actor,now(),'OPERATIONS_REGISTRATION','STAFF_WORKSPACE','DATA_CONTRACT_V1_2');

  afterv:=portal_private.canonical_target_snapshot('DEAL',did);
  deltaid:=portal_private.record_applied_delta_internal(p_actor,p_role,'DEAL','REGISTER','DEAL',did,'DEAL_REGISTRATION','{}'::jsonb,jsonb_build_object('application_id',p_application_id,'registration_id',regid),afterv,'APPLY:DEAL_REGISTRATION:'||did||':'||p_request_id::text,p_request_id,p_correlation_id);

  insert into portal_private.audit_events(actor_user_id,actor_role,action,entity_type,entity_id,request_id,correlation_id,metadata)
  values(p_actor,p_role::text,'DEAL_REGISTER_V12','DEAL',did,p_request_id,p_correlation_id,jsonb_build_object('application_id',p_application_id,'registration_id',regid,'delta_id',deltaid,'application_archived',false,'archive_trigger','RESOURCE_CONFIRMED'));

  return query select did,'DEAL_REGISTERED'::text;
end
$function$
;
CREATE OR REPLACE FUNCTION portal_private.application_business_row_v2(p_application_key uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'portal_private'
AS $function$
declare
  row jsonb;
  source_form jsonb;
  a portal_private.client_applications;
  resource record;
begin
  row:=portal_private.application_business_row_review_base_v2(p_application_key);
  if row is null then raise exception 'CANONICAL_APPLICATION_NOT_FOUND'; end if;

  select * into a from portal_private.client_applications where id=p_application_key;

  -- A linked Deal already has a single canonical resource authority which reconciles
  -- explicit resource_decisions, legacy owner workflow evidence and deal state.
  -- Consume it here; do not synthesize confirmation from UI/application state.
  if a.linked_deal_key is not null then
    select * into resource from portal_private.resolve_deal_resource_state(a.linked_deal_key);
    row:=row||jsonb_build_object(
      'resource_status',case when resource.resource_status='RESOURCE_CONFIRMED'
        then 'RESOURCE_CONFIRMED' else 'RESOURCE_NOT_CONFIRMED' end,
      'resource_source',case when resource.resource_status='RESOURCE_CONFIRMED'
        then nullif(resource.resource_source,'NO_AUTHORITATIVE_RESOURCE_FACT') else null end
    );
  end if;

  select portal_private.client_intake_effective_payload_v1(i.intake_id) into source_form
    from portal_private.client_intake_v1 i where i.application_key=a.id
    order by case when i.actionable_type like 'APPLICATION_DETAILS_%' then 0 else 1 end,
      i.source_submitted_at desc,i.intake_id limit 1;

  return row||jsonb_build_object(
    'counter_offer_active',coalesce((row->>'counter_offer_used')::boolean,false)
      and row->>'owner_status'='COUNTER_OFFERED'
      and coalesce(row->>'client_counter_response','') not in ('ACCEPTED','DECLINED'),
    'supplier_approved_at',(select supplier_approved_at from portal_private.owner_application_workflow where application_key=a.id),
    'source_form_payload',source_form,'price_unit','t',
    'intake_id',(select primary_intake_id from portal_private.client_application_registry_v2 where application_key=a.id),
    'durable_id',(select i.durable_id from portal_private.client_intake_v1 i
      join portal_private.client_application_registry_v2 r on r.primary_intake_id=i.intake_id where r.application_key=a.id),
    'source_id',(select source_record_id from portal_private.client_application_registry_v2 where application_key=a.id)
  );
end $function$
;
CREATE OR REPLACE FUNCTION portal_private.client_intake_requested_delivery_basis_v1(p_payload jsonb)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'portal_private'
AS $function$
declare
 p jsonb:=coalesce(p_payload,'{}'::jsonb);
 station text;
 quoted text;
 explicit_basis text;
 contract text;
 named_place text;
begin
 if p->>'message_type' <> 'DELIVERED_PRICE_CALCULATION_REQUEST_V1'
    or p#>>'{commercial,price_mode}' <> 'REQUEST_DELIVERED_PRICE'
    or coalesce(p#>>'{commercial,destination_price_requested}','false')<>'true'
 then raise exception 'DELIVERED_BASIS_SOURCE_MODE_MISMATCH';end if;

 station:=nullif(btrim(case
  when jsonb_typeof(p->'destination')='object' then p#>>'{destination,station}'
  else p->>'destination'
 end),'');
 if station is null or length(station)>160
   then raise exception 'DELIVERED_BASIS_EXACT_STATION_REQUIRED';end if;
 if station !~ '^[[:alpha:][:digit:] .''()/-]+$'
   then raise exception 'DELIVERED_BASIS_UNSAFE_STATION_NAME';end if;

 -- Treat the published shipment basis ONLY as source reference, never as agreed
 -- buyer destination terms. The new client portal may send an explicit requested
 -- delivery basis; if so preserve it, but require location consistency.
 explicit_basis:=coalesce(
  nullif(btrim(p#>>'{commercial,requested_delivery_basis}'),''),
  nullif(btrim(p#>>'{shipment,requested_delivery_basis}'),''),
  nullif(btrim(p#>>'{shipment,delivery_basis_requested}'),'')
 );
 if explicit_basis is not null then
   if length(explicit_basis)>230
      or explicit_basis !~* '^(DAP|CPT|CIP|DPU|DDP|FCA)[[:space:]]+'
   then raise exception 'CLIENT_REQUESTED_BASIS_FORMAT_INVALID';end if;
   contract:=upper(split_part(explicit_basis,' ',1));
   named_place:=btrim(regexp_replace(
     regexp_replace(explicit_basis,'^[A-Za-z]+[[:space:]]+','','i'),
     ',?[[:space:]]*Incoterms[[:space:]]*2020[[:space:]]*$','','i'
   ));
   named_place:=btrim(regexp_replace(named_place,'^ст\.[[:space:]]*','','i'));
   if lower(named_place)<>lower(station) then
     raise exception 'CLIENT_REQUESTED_BASIS_STATION_CONFLICT';
   end if;
   return contract||' ст. '||station||', Incoterms 2020';
 end if;
 return 'DAP ст. '||station||', Incoterms 2020';
end;
$function$
;

