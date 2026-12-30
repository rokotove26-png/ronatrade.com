-- Interim fresh price book boundary: no new published current-book offer exists yet.
-- Never use legacy publication IDs or fabricate a price. All established business
-- obligations and existing authoritative risk/role guards remain untouched.
begin;
create function portal_private.guard_fresh_price_application_v1()
returns trigger language plpgsql security definer set search_path='pg_catalog','portal_private' as $fn$
begin
  if TG_OP='INSERT' then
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
revoke all on function portal_private.guard_fresh_price_application_v1() from public,anon,authenticated,service_role;
create trigger zzzz_fresh_price_application_v1 before insert or update of status
on portal_private.client_applications for each row execute function portal_private.guard_fresh_price_application_v1();

create function portal_private.guard_fresh_price_ingress_v1()
returns trigger language plpgsql security definer set search_path='pg_catalog','portal_private' as $fn$
begin
  if new.event_type in ('CLIENT_APPLICATION_SUBMIT','AGENT_APPLICATION_SUBMIT')
     or (new.actor_role::text in ('CLIENT','AGENT') and
         (new.payload->>'message_type'='DELIVERED_PRICE_CALCULATION_REQUEST_V1' or new.authority_domain='PRICE_CALCULATION')) then
    raise exception using errcode='23514', message='NO_CURRENT_PUBLISHED_PRICE';
  end if;
  return new;
end $fn$;
revoke all on function portal_private.guard_fresh_price_ingress_v1() from public,anon,authenticated,service_role;
create trigger zzzz_fresh_price_ingress_v1 before insert on portal_private.portal_reverse_events
for each row execute function portal_private.guard_fresh_price_ingress_v1();

create function portal_private.guard_fresh_price_intake_v1()
returns trigger language plpgsql security definer set search_path='pg_catalog','portal_private' as $fn$
begin
  -- A new delivered-price ingress is not an ordinary message or historical
  -- accepted-intake reconciliation. Block insert and conversion into a request.
  if new.actionable_type='DELIVERED_PRICE_CALCULATION_REQUEST_V1' then
    if TG_OP='INSERT' then
      raise exception using errcode='23514', message='NO_CURRENT_PUBLISHED_PRICE';
    elsif old.actionable_type is distinct from new.actionable_type then
      raise exception using errcode='23514', message='NO_CURRENT_PUBLISHED_PRICE';
    end if;
  end if;
  return new;
end $fn$;
revoke all on function portal_private.guard_fresh_price_intake_v1() from public,anon,authenticated,service_role;
create trigger zzzz_fresh_price_intake_v1 before insert or update of actionable_type
on portal_private.client_intake_v1 for each row execute function portal_private.guard_fresh_price_intake_v1();
commit;
