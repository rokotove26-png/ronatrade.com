-- A confirmed cooperation suspension stops new business, not existing obligations.
-- The sole source of suspension is the immediately preceding private risk decision
-- reader. No status, grants, contracts, payments, or existing rows are changed.
-- As with the decision writer, serialize by the immutable clients.id UUID.
create function portal_private.assert_new_business_cooperation_v1(p_client_id uuid)
returns void language plpgsql volatile security definer
set search_path = 'pg_catalog','portal_private' as $$
declare suspended boolean;
begin
  if p_client_id is null or not exists(select 1 from portal_private.clients c where c.id=p_client_id) then
    raise exception using errcode='23514', message='COOPERATION_SCOPE_UNAVAILABLE';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('RONA_CLIENT_RISK_SUSPENSION:'||p_client_id::text,0));
  -- Read after taking the same transaction lock used by the decision writer.
  -- A missing/invalid response or a thrown authority error fails closed.
  suspended := portal_private.risk_monitor_company_suspended_v1(p_client_id);
  if suspended is null then raise exception using errcode='23514', message='COOPERATION_SCOPE_UNAVAILABLE'; end if;
  if suspended then raise exception using errcode='23514', message='COOPERATION_SUSPENDED'; end if;
end $$;
revoke all on function portal_private.assert_new_business_cooperation_v1(uuid) from public,anon,authenticated,service_role;

create function portal_private.guard_new_application_cooperation_v1()
returns trigger language plpgsql security definer set search_path='pg_catalog','portal_private' as $$
begin
  if TG_OP='INSERT' then
    -- Delayed materialization of a pre-existing, already accepted intake is not a
    -- new request. An intake itself (including new entries via direct SQL) is
    -- protected below and its immutable source is unique to one application.
    if new.source_intake_key is not null and exists(
      select 1 from portal_private.client_intake_v1 i
       where i.intake_id=new.source_intake_key and i.client_key=new.client_key
         and i.contract_key=new.contract_key and i.source_kind='PORTAL_REVERSE_EVENT'
         and i.actionable_type='DELIVERED_PRICE_CALCULATION_REQUEST_V1'
    ) then return new; end if;
    perform portal_private.assert_new_business_cooperation_v1(new.client_key);
  elsif new.client_key is distinct from old.client_key
     or (old.status::text='DRAFT' and new.status::text not in ('DRAFT','REJECTED','CANCELLED','CLOSED')) then
    perform portal_private.assert_new_business_cooperation_v1(new.client_key);
  end if;
  return new;
end $$;
revoke all on function portal_private.guard_new_application_cooperation_v1() from public,anon,authenticated,service_role;
create trigger zz_new_application_cooperation_v1 before insert or update of status,client_key
on portal_private.client_applications for each row execute function portal_private.guard_new_application_cooperation_v1();

-- Legacy event/intake ingress is also a write boundary: its durable request
-- cannot be received and acknowledged then left pending in a worker queue.
-- Details, corrections, claims, payment evidence and messages remain permitted.
create function portal_private.guard_new_application_event_cooperation_v1()
returns trigger language plpgsql security definer set search_path='pg_catalog','portal_private' as $$
begin
  if new.event_type='CLIENT_APPLICATION_SUBMIT'
     or new.payload->>'message_type'='DELIVERED_PRICE_CALCULATION_REQUEST_V1' then
    perform portal_private.assert_new_business_cooperation_v1(new.client_key);
  end if;
  return new;
end $$;
revoke all on function portal_private.guard_new_application_event_cooperation_v1() from public,anon,authenticated,service_role;
create trigger zz_new_application_event_cooperation_v1 before insert on portal_private.portal_reverse_events
for each row execute function portal_private.guard_new_application_event_cooperation_v1();

create function portal_private.guard_new_application_intake_cooperation_v1()
returns trigger language plpgsql security definer set search_path='pg_catalog','portal_private' as $$
begin
  if new.actionable_type='DELIVERED_PRICE_CALCULATION_REQUEST_V1' then
    perform portal_private.assert_new_business_cooperation_v1(new.client_key);
  end if;
  return new;
end $$;
revoke all on function portal_private.guard_new_application_intake_cooperation_v1() from public,anon,authenticated,service_role;
create trigger zz_new_application_intake_cooperation_v1 before insert on portal_private.client_intake_v1
for each row execute function portal_private.guard_new_application_intake_cooperation_v1();

-- Every canonical register-deal RPC, including the staff/AI/owner paths,
-- materializes a row here. This catches all actors and preserves idempotent
-- existing registration responses, which return before INSERT. The transaction
-- rolls back on denial, leaving a previously accepted application as it was.
create function portal_private.guard_new_deal_cooperation_v1()
returns trigger language plpgsql security definer set search_path='pg_catalog','portal_private' as $$
begin
  if TG_OP='INSERT' or new.client_key is distinct from old.client_key then
    perform portal_private.assert_new_business_cooperation_v1(new.client_key);
  end if;
  return new;
end $$;
revoke all on function portal_private.guard_new_deal_cooperation_v1() from public,anon,authenticated,service_role;
create trigger zz_new_deal_cooperation_v1 before insert or update of client_key on portal_private.deals
for each row execute function portal_private.guard_new_deal_cooperation_v1();
