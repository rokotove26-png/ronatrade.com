begin;
-- Owner-controlled private procurement supplement for a published selling
-- draft. Neither the approved sale snapshot nor its publication fingerprint
-- changes. No real records are seeded; no grants are introduced.
create table portal_private.formula_price_procurement_details_v1(
 draft_id uuid primary key references portal_private.formula_price_drafts_v1(draft_id),
 supplier text not null check(length(supplier) between 1 and 240 and supplier=btrim(supplier) and supplier!~'[[:cntrl:]]'),
 basis text not null check(basis in ('EXW','FCA','CPT','CIP','DAP','DPU','DDP')),
 destination text not null check(length(destination) between 1 and 240 and destination=btrim(destination) and destination!~'[[:cntrl:]]'),
 price_usd text not null check(price_usd~'^(0|[1-9][0-9]{0,8})([.][0-9]{1,6})?$' and price_usd::numeric>0),
 settled_price_rub text check(settled_price_rub~'^(0|[1-9][0-9]{0,8})([.][0-9]{1,6})?$' and settled_price_rub::numeric>0),
 settlement_date date,
 advance_percent integer not null check(advance_percent between 0 and 100),
 balance_percent integer not null check(balance_percent between 0 and 100),
 balance_trigger text not null check(balance_trigger in ('SHIPMENT_DATE','BORDER_CROSSING','DAP_DELIVERY','DELIVERY','DOCUMENTS_RECEIVED','PREPAYMENT')),
 deadline_banking_days integer check(deadline_banking_days between 1 and 99),
 source_reference text not null check(length(source_reference) between 1 and 500 and source_reference=btrim(source_reference) and source_reference!~'[[:cntrl:]]'),
 approval_reference text not null check(length(approval_reference) between 1 and 500 and approval_reference=btrim(approval_reference) and approval_reference!~'[[:cntrl:]]'),
 recorded_at timestamptz not null default clock_timestamp(),
 check(advance_percent+balance_percent=100),
 check((settled_price_rub is null)=(settlement_date is null)),
 check(balance_trigger<>'DAP_DELIVERY' or basis='DAP')
);
alter table portal_private.formula_price_procurement_details_v1 enable row level security;
revoke all on portal_private.formula_price_procurement_details_v1 from public,anon,authenticated,service_role;
-- Reuse the same verified owner-only read and private event domain. No role
-- publication route or publication-domain update is touched by this supplement.
create or replace function portal_private.formula_price_draft_list_v1(p_actor_portal_user_id uuid,p_actor_auth_user_id uuid,p_actor_session_id uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,portal_private as $fn$
declare items jsonb;
begin
 if not portal_private.formula_price_draft_owner_v1(p_actor_portal_user_id,p_actor_auth_user_id,p_actor_session_id) then raise exception 'OWNER_REQUIRED';end if;
 select coalesce(jsonb_agg(d.payload||jsonb_build_object('id',d.draft_id,'revision',d.revision,'status','DRAFT','createdAt',d.created_at)
  ||case when p.draft_id is null then '{}'::jsonb else jsonb_build_object('procurement',jsonb_build_object(
   'supplier',p.supplier,'basis',p.basis,'destination',p.destination,'priceUsd',p.price_usd,'settledPriceRub',p.settled_price_rub,'settlementDate',p.settlement_date,
   'payment',jsonb_build_object('advancePercent',p.advance_percent,'balancePercent',p.balance_percent,'balanceTrigger',p.balance_trigger),
   'deadlineBankingDays',p.deadline_banking_days,'sourceReference',p.source_reference)) end
  order by d.created_at desc,d.draft_id),'[]'::jsonb) into items
 from portal_private.formula_price_drafts_v1 d left join portal_private.formula_price_procurement_details_v1 p using(draft_id);
 return jsonb_build_object('source','FORMULA_DRAFT_V1','items',items);
end $fn$;
revoke all on function portal_private.formula_price_draft_list_v1(uuid,uuid,uuid) from public,anon,authenticated,service_role;
create function portal_private.formula_price_procurement_event_v1() returns trigger
language plpgsql security definer set search_path=pg_catalog,portal_private as $fn$
begin
 if tg_op='UPDATE' and old is not distinct from new then return new; end if;
 perform portal_private.formula_price_event_touch_v1();
 return case when tg_op='DELETE' then old else new end;
end $fn$;
revoke all on function portal_private.formula_price_procurement_event_v1() from public,anon,authenticated,service_role;
create trigger formula_price_procurement_event_v1 after insert or update or delete on portal_private.formula_price_procurement_details_v1
for each row execute function portal_private.formula_price_procurement_event_v1();
commit;
