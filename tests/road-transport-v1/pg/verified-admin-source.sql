CREATE OR REPLACE FUNCTION public.owner_deals_current_v3()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'portal_private', 'auth'
AS $function$
declare
  v_actor uuid;
  v_out jsonb;
begin
  -- Preserve the same ADMIN authorization gate as the existing owner bootstrap.
  v_actor := portal_private.owner_r1_actor('ADMIN');

  select jsonb_build_object(
    'readModelVersion', 'ADMIN_DEALS_CURRENT_V3',
    'generatedAt', now(),
    'deals', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.updated_at desc, x.deal_id desc)
      from (
        select
          d.deal_id,
          ccl.client_id,
          ccl.legal_name,
          ct.contract_id,
          ct.contract_status,
          (d.client_key is distinct from ct.client_key) as contract_client_conflict,
          'CONTRACT_CANONICAL'::text as company_resolution,
          d.business_status,
          d.lifecycle_state::text,
          coalesce(w.cancellation_state, 'ACTIVE') as cancellation_state,
          w.cancellation_reason,
          w.cancelled_at,
          w.product_value,
          w.product_confirmed_at,
          w.quantity_tonnes_value,
          w.quantity_confirmed_at,
          coalesce(w.payment_handoff_state, 'NOT_SENT') as payment_handoff_state,
          w.payment_handoff_at,
          coalesce(w.payment_expectation_state, 'NOT_CREATED') as payment_expectation_state,
          w.payment_expectation_amount,
          w.payment_expectation_currency,
          w.client_addendum_downloaded_at,
          w.client_invoice_downloaded_at,
          a.application_id,
          a.product as source_product,
          a.quantity_tonnes as source_quantity_tonnes,
          a.delivery_basis,
          a.source_price_mode,
          exists(
            select 1 from portal_private.client_application_audit_v2 ba
            where ba.application_id=a.application_id
              and ba.event_type='OWNER_APPROVED_DELIVERY_BASIS_RECONCILED_V1'
              and ba.evidence->>'approved_basis'=a.delivery_basis
              and nullif(ba.evidence->>'owner_directive_source','') is not null
          ) as delivery_basis_owner_confirmed,
          a.destination,
          a.proposed_price as source_proposed_price,
          a.proposed_currency as source_proposed_currency,
          coalesce(nullif(w.producer_value,''), ps.producer) as producer_value,
          ps.supplier as supplier_value,

          -- Compatibility fields consumed by the current Deals UI.
          coalesce(fv8.total_to_receive, fs.obligation_amount) as obligation_amount,
          case
            when fv8.id is not null then greatest(
              coalesce(fv8.total_to_receive,0)
              - coalesce(fv8.due_now,0)
              - coalesce(fv8.expected_not_due,0)
              - coalesce(fv8.future_conditional,0),
              0
            )
            else fs.received_amount
          end as received_amount,
          case
            when fv8.id is not null then
              coalesce(fv8.due_now,0)
              + coalesce(fv8.expected_not_due,0)
              + coalesce(fv8.future_conditional,0)
            else fs.client_remaining_amount
          end as client_remaining_amount,
          coalesce(btrim(fv8.obligation_currency::text), btrim(fs.currency::text)) as finance_currency,
          coalesce(fv8.finance_status, fs.finance_status) as finance_status,
          fs.accounting_status,

          -- Current Finance execution fields.
          case when fv8.id is not null then 'FINANCE_V8' else 'PRE_HANDOFF_R1' end as finance_projection_version,
          fv8.due_now,
          fv8.expected_not_due,
          fv8.future_conditional,
          fv8.actual_spend,
          fv8.actual_spend_status,
          fv8.remaining_execution,
          fv8.remaining_execution_status,
          btrim(fv8.execution_currency::text) as execution_currency,
          fv8.execution_status,
          fv8.documentary_status,
          fv8.authority_state as finance_authority_state,
          fv8.lifecycle_state as finance_lifecycle_state,
          fv8.source_locked as finance_source_locked,
          fv8.source_version as finance_source_version,
          fv8.source_timestamp as finance_source_timestamp,
          fv8.effective_at as finance_effective_at,
          fv8.signed_schedule_document_id,
          fv8.signed_schedule_state,
          fv8.is_terminal as finance_is_terminal,

          greatest(
            d.updated_at,
            coalesce(w.updated_at, d.updated_at),
            coalesce(fv8.effective_at, d.updated_at),
            coalesce(fv8.source_timestamp, d.updated_at)
          ) as updated_at
        from portal_private.deals d
        join portal_private.contracts ct on ct.id = d.contract_key
        join portal_private.clients ccl on ccl.id = ct.client_key
        left join portal_private.owner_deal_workflow w on w.deal_key = d.id
        left join lateral (
          select rr.application_key
          from portal_private.deal_registrations rr
          where rr.deal_key = d.id
          order by rr.registered_at desc
          limit 1
        ) r on true
        left join portal_private.client_applications a on a.id = r.application_key
        left join lateral (
          select p.producer, p.supplier
          from portal_private.owner_price_snapshots p
          where p.business_status <> 'SUPERSEDED'
            and p.producer is not null
            and (
              (a.product ilike '%АИ-92%' and p.product = 'АИ-92 К5') or
              (a.product ilike '%АИ-95%' and p.product = 'АИ-95 К5') or
              ((a.product ilike '%СПБТ%' or a.product ilike '%СУГ%') and p.product = 'СУГ / СПБТ') or
              ((a.product ilike '%ДТ%' or a.product ilike '%ДИЗЕЛ%') and p.product = 'ДТ сорт C К5')
            )
          order by p.agreed_at desc nulls last, p.updated_at desc
          limit 1
        ) ps on true
        left join portal_private.owner_deal_finance_summary fs on fs.deal_id = d.deal_id
        left join lateral (
          select f.*
          from portal_private.deal_finance_authority_payments_v8_read_v1 f
          where f.deal_key = d.id
            and f.is_terminal = true
            and upper(coalesce(f.authority_state,'')) = 'AUTHORITATIVE'
            and upper(coalesce(f.lifecycle_state,'')) = 'CURRENT'
            and f.source_locked = true
          order by f.effective_at desc nulls last, f.created_at desc
          limit 1
        ) fv8 on true
      ) x
    ), '[]'::jsonb),

    'documents', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.created_at desc)
      from (
        select
          d.deal_id,
          odd.document_kind,
          doc.document_id,
          doc.authoritative_filename,
          odd.checked_by_admin,
          odd.checked_at,
          doc.created_at
        from portal_private.owner_deal_documents odd
        join portal_private.deals d on d.id = odd.deal_key
        join portal_private.documents doc on doc.id = odd.document_key
        where doc.lifecycle_state = 'ACTIVE'::portal_private.lifecycle_state_enum
          and odd.document_kind in ('ADDENDUM', 'INVOICE', 'SIGNED_ADDENDUM', 'EMPTY_WAGON_RETURN_INSTRUCTION', 'EMPTY_WAGON_RETURN_RAIL_CODES', 'SMGS_DELIVERY_STAMP', 'SMGS_EMPTY_WAGONS')
      ) x
    ), '[]'::jsonb),

    'rail', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.updated_at desc, x.deal_id desc)
      from (
        select
          d.deal_id,
          case
            when coalesce(g.wagon_count,0) > 0 then 'WAGONS_ACTIVE'
            when coalesce(g.gu12_count,0) > 0 then 'GU12_REGISTERED'
            when upper(coalesce(ra.resolution_state,'')) = 'RESOLVED' then 'ROUTE_RESOLVED'
            when ra.deal_key is not null then 'ROUTE_PENDING'
            else 'NOT_STARTED'
          end as rail_state,
          ra.resolution_state as route_resolution_state,
          ra.origin_esr_code,
          ra.destination_esr_code,
          ra.route_hop_count,
          ra.resolved_at as route_resolved_at,
          ra.refreshed_at as route_refreshed_at,
          coalesce(g.gu12_count,0) as gu12_count,
          coalesce(g.wagon_count,0) as wagon_count,
          coalesce(g.gu12_documents,'[]'::jsonb) as gu12_documents,
          g.gu12_updated_at,
          lm.wagon_number as latest_wagon_number,
          lm.station_name as latest_station_name,
          lm.esr_code as latest_station_code,
          lm.operation as latest_operation,
          lm.event_at as latest_movement_at,
          lm.source as latest_movement_source,
          greatest(
            d.updated_at,
            coalesce(ra.refreshed_at,d.updated_at),
            coalesce(g.gu12_updated_at,d.updated_at),
            coalesce(lm.event_at,d.updated_at)
          ) as updated_at
        from portal_private.deals d
        left join portal_private.rail_deal_route_assignments_v1 ra on ra.deal_key = d.id
        left join lateral (
          select
            count(*)::int as gu12_count,
            coalesce(sum((
              select count(*)
              from portal_private.rail_wagons rwc
              where rwc.rail_document_key = rd.id
                and rwc.lifecycle_state = 'ACTIVE'::portal_private.lifecycle_state_enum
            )),0)::int as wagon_count,
            coalesce(jsonb_agg(
              jsonb_build_object(
                'railDocumentId', rd.rail_document_id,
                'gu12Number', rd.gu12_number,
                'documentNumber', rd.document_number,
                'documentDate', rd.document_date,
                'routeText', rd.route_text,
                'updatedAt', rd.updated_at,
                'wagons', coalesce((
                  select jsonb_agg(
                    jsonb_build_object(
                      'wagonNumber', rw.wagon_number,
                      'station', rw.current_station_name,
                      'stationCode', rw.current_station_code,
                      'operation', rw.operation_code,
                      'operationAt', rw.operation_at,
                      'status', rw.status,
                      'lastPositionAt', rw.last_position_at,
                      'positionResolutionStatus', rw.position_resolution_status
                    )
                    order by rw.wagon_number
                  )
                  from portal_private.rail_wagons rw
                  where rw.rail_document_key = rd.id
                    and rw.lifecycle_state = 'ACTIVE'::portal_private.lifecycle_state_enum
                ),'[]'::jsonb)
              )
              order by rd.updated_at desc
            ),'[]'::jsonb) as gu12_documents,
            max(rd.updated_at) as gu12_updated_at
          from portal_private.rail_documents rd
          where rd.deal_key = d.id
            and upper(rd.document_type) = 'GU-12'
            and rd.lifecycle_state = 'ACTIVE'::portal_private.lifecycle_state_enum
        ) g on true
        left join lateral (
          select
            me.wagon_number,
            me.station_name,
            me.esr_code,
            me.operation,
            me.event_at,
            me.source
          from portal_private.rail_movement_events me
          where me.deal_key = d.id
            and me.lifecycle_state = 'ACTIVE'::portal_private.lifecycle_state_enum
          order by me.event_at desc nulls last, me.received_at desc nulls last
          limit 1
        ) lm on true
      ) x
    ), '[]'::jsonb),

    'dataConflicts', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.contract_id)
      from (
        select
          'CONTRACT_COMPANY_CONFLICT'::text as code,
          ct.contract_id,
          count(distinct ct.client_key)::int as company_count,
          array_agg(distinct cl.client_id order by cl.client_id) as client_ids
        from portal_private.contracts ct
        join portal_private.clients cl on cl.id = ct.client_key
        group by ct.contract_id
        having count(distinct ct.client_key) > 1
      ) x
    ), '[]'::jsonb),

    'applications', coalesce((
      select jsonb_agg(to_jsonb(x))
      from (
        select
          a.application_id,
          d.deal_id,
          coalesce(w.business_status, a.status::text) as owner_status,
          w.cancelled_at,
          w.cancellation_reason
        from portal_private.client_applications a
        left join portal_private.owner_application_workflow w on w.application_key = a.id
        left join portal_private.deals d on d.id = a.linked_deal_key
      ) x
    ), '[]'::jsonb)
  ) into v_out;

  return v_out;
end
$function$
;
CREATE OR REPLACE FUNCTION public.owner_r1_admin_bootstrap()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'portal_private', 'auth'
AS $function$
declare
  v_actor uuid;
  v_out jsonb;
begin
  v_actor := portal_private.owner_r1_actor('ADMIN');

  select jsonb_build_object(
    'generatedAt', now(),
    'deals', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.updated_at desc)
      from (
        select
          d.deal_id,
          ccl.client_id,
          ccl.legal_name,
          ct.contract_id,
          ct.contract_status,
          (d.client_key is distinct from ct.client_key) as contract_client_conflict,
          'CONTRACT_CANONICAL'::text as company_resolution,
          d.business_status,
          d.lifecycle_state::text,
          coalesce(w.cancellation_state, 'ACTIVE') as cancellation_state,
          w.cancellation_reason,
          w.cancelled_at,
          w.product_value,
          w.product_confirmed_at,
          w.quantity_tonnes_value,
          w.quantity_confirmed_at,
          coalesce(w.payment_handoff_state, 'NOT_SENT') as payment_handoff_state,
          w.payment_handoff_at,
          coalesce(w.payment_expectation_state, 'NOT_CREATED') as payment_expectation_state,
          w.payment_expectation_amount,
          w.payment_expectation_currency,
          w.client_addendum_downloaded_at,
          w.client_invoice_downloaded_at,
          a.application_id,
          a.product as source_product,
          a.quantity_tonnes as source_quantity_tonnes,
          a.delivery_basis,
          a.destination,
          a.proposed_price as source_proposed_price,
          a.proposed_currency as source_proposed_currency,
          ps.producer as producer_value,
          ps.supplier as supplier_value,
          fs.obligation_amount,
          fs.received_amount,
          fs.client_remaining_amount,
          fs.currency as finance_currency,
          fs.finance_status,
          fs.accounting_status,
          d.updated_at
        from portal_private.deals d
        join portal_private.contracts ct on ct.id = d.contract_key
        join portal_private.clients ccl on ccl.id = ct.client_key
        left join portal_private.owner_deal_workflow w on w.deal_key = d.id
        left join lateral (
          select rr.application_key
          from portal_private.deal_registrations rr
          where rr.deal_key = d.id
          order by rr.registered_at desc
          limit 1
        ) r on true
        left join portal_private.client_applications a on a.id = r.application_key
        left join lateral (
          select p.producer, p.supplier
          from portal_private.owner_price_snapshots p
          where p.business_status <> 'SUPERSEDED'
            and p.producer is not null
            and (
              (a.product ilike '%АИ-92%' and p.product = 'АИ-92 К5') or
              (a.product ilike '%АИ-95%' and p.product = 'АИ-95 К5') or
              ((a.product ilike '%СПБТ%' or a.product ilike '%СУГ%') and p.product = 'СУГ / СПБТ') or
              ((a.product ilike '%ДТ%' or a.product ilike '%ДИЗЕЛ%') and p.product = 'ДТ сорт C К5')
            )
          order by p.agreed_at desc nulls last, p.updated_at desc
          limit 1
        ) ps on true
        left join portal_private.owner_deal_finance_summary fs on fs.deal_id = d.deal_id
      ) x
    ), '[]'::jsonb),
    'documents', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.created_at desc)
      from (
        select
          d.deal_id,
          odd.document_kind,
          doc.document_id,
          doc.authoritative_filename,
          odd.checked_by_admin,
          odd.checked_at,
          doc.created_at
        from portal_private.owner_deal_documents odd
        join portal_private.deals d on d.id = odd.deal_key
        join portal_private.documents doc on doc.id = odd.document_key
        where doc.lifecycle_state = 'ACTIVE'::portal_private.lifecycle_state_enum
          and odd.document_kind in ('ADDENDUM', 'INVOICE', 'SIGNED_ADDENDUM')
      ) x
    ), '[]'::jsonb),
    'rail', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.updated_at desc)
      from (
        select
          d.deal_id,
          rd.rail_document_id,
          rd.gu12_number,
          rd.document_number,
          rd.document_date,
          rd.route_text,
          rd.updated_at,
          coalesce(
            jsonb_agg(
              jsonb_build_object(
                'wagonNumber', rw.wagon_number,
                'station', rw.current_station_name,
                'stationCode', rw.current_station_code,
                'operation', rw.operation_code,
                'operationAt', rw.operation_at,
                'status', rw.status,
                'lastPositionAt', rw.last_position_at
              ) order by rw.wagon_number
            ) filter (where rw.id is not null),
            '[]'::jsonb
          ) as wagons
        from portal_private.rail_documents rd
        left join portal_private.deals d on d.id = rd.deal_key
        left join portal_private.rail_wagons rw
          on rw.rail_document_key = rd.id
         and rw.lifecycle_state = 'ACTIVE'::portal_private.lifecycle_state_enum
        where upper(rd.document_type) = 'GU-12'
          and rd.lifecycle_state = 'ACTIVE'::portal_private.lifecycle_state_enum
        group by d.deal_id, rd.id, rd.rail_document_id, rd.gu12_number, rd.document_number,
                 rd.document_date, rd.route_text, rd.updated_at
      ) x
    ), '[]'::jsonb),
    'dataConflicts', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.contract_id)
      from (
        select
          'CONTRACT_COMPANY_CONFLICT'::text as code,
          ct.contract_id,
          count(distinct ct.client_key)::int as company_count,
          array_agg(distinct cl.client_id order by cl.client_id) as client_ids
        from portal_private.contracts ct
        join portal_private.clients cl on cl.id = ct.client_key
        group by ct.contract_id
        having count(distinct ct.client_key) > 1
      ) x
    ), '[]'::jsonb),
    'applications', coalesce((
      select jsonb_agg(to_jsonb(x))
      from (
        select
          a.application_id,
          d.deal_id,
          coalesce(w.business_status, a.status::text) as owner_status,
          w.cancelled_at,
          w.cancellation_reason
        from portal_private.client_applications a
        left join portal_private.owner_application_workflow w on w.application_key = a.id
        left join portal_private.deals d on d.id = a.linked_deal_key
      ) x
    ), '[]'::jsonb)
  ) into v_out;

  return v_out;
end
$function$
;
CREATE OR REPLACE FUNCTION public.owner_deals_current_v4()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'portal_private', 'auth'
AS $function$
declare
  v_base jsonb;
  v_rail jsonb;
  v_deals jsonb;
begin
  v_base := public.owner_deals_current_v3();
  v_rail := public.owner_deals_rail_execution_v4(null);

  with
  source_rows as (
    select e.value as deal_json, e.ordinality as ord
    from jsonb_array_elements(coalesce(v_base->'deals','[]'::jsonb))
      with ordinality e(value, ordinality)
  ),
  gated as (
    select
      s.ord,
      s.deal_json,
      d.id as deal_key,
      c.monitoring_state,
      c.completed_at as rail_monitoring_completed_at,
      (
        upper(coalesce(s.deal_json->>'finance_projection_version',''))='FINANCE_V8'
        and upper(coalesce(s.deal_json->>'finance_status',''))='PAID'
        and upper(coalesce(s.deal_json->>'finance_authority_state',''))='AUTHORITATIVE'
        and upper(coalesce(s.deal_json->>'finance_lifecycle_state',''))='CURRENT'
        and coalesce(nullif(s.deal_json->>'finance_source_locked','')::boolean,false)=true
        and coalesce(nullif(s.deal_json->>'finance_is_terminal','')::boolean,false)=true
        and coalesce(nullif(s.deal_json->>'obligation_amount','')::numeric,0)>0
        and abs(coalesce(nullif(s.deal_json->>'client_remaining_amount','')::numeric,999999999999::numeric))<=0.01
        and coalesce(nullif(s.deal_json->>'received_amount','')::numeric,0)+0.01
            >= coalesce(nullif(s.deal_json->>'obligation_amount','')::numeric,0)
      ) as payment_complete_100
    from source_rows s
    left join portal_private.deals d
      on d.deal_id=s.deal_json->>'deal_id'
    left join portal_private.rail_deal_monitoring_control_v1 c
      on c.deal_key=d.id
  ),
  closeout_candidates as materialized (
    select g.deal_key
    from gated g
    where g.deal_key is not null
      and upper(coalesce(g.monitoring_state,''))='COMPLETED'
      and g.payment_complete_100
  ),
  trusted_wagons as materialized (
    select distinct
      cp.effective_deal_key as deal_key,
      cp.wagon_number
    from portal_private.rail_operational_current_position_v1 cp
    join closeout_candidates cc
      on cc.deal_key=cp.effective_deal_key
    where cp.position_status='TRUSTED'
      and cp.wagon_number is not null
  ),
  weight_observations as materialized (
    select
      r.effective_deal_key as deal_key,
      r.wagon_number,
      r.source_object_id,
      r.source_received_at,
      cell.cargo_weight_tonnes
    from portal_private.rail_xlsx_resolution_effective_v1 r
    join trusted_wagons tw
      on tw.deal_key=r.effective_deal_key
     and tw.wagon_number=r.wagon_number
    cross join lateral (
      select
        case
          when jsonb_typeof(c->'rawValue')='number'
            then (c->>'rawValue')::numeric
          when coalesce(c->>'rawValue','') ~ '^[0-9]+([.,][0-9]+)?$'
            then replace(c->>'rawValue',',','.')::numeric
          else null::numeric
        end as cargo_weight_tonnes
      from jsonb_array_elements(coalesce(r.source_row->'cells','[]'::jsonb)) c
      where lower(btrim(coalesce(c->>'header','')))='вес груза'
      limit 1
    ) cell
    where cell.cargo_weight_tonnes>0
  ),
  per_wagon as (
    select
      tw.deal_key,
      tw.wagon_number,
      count(distinct wo.cargo_weight_tonnes)::int as weight_variant_count,
      min(wo.cargo_weight_tonnes) as stable_weight_tonnes,
      count(distinct wo.source_object_id)::int as weight_source_count,
      max(wo.source_received_at) as latest_weight_source_at
    from trusted_wagons tw
    left join weight_observations wo
      on wo.deal_key=tw.deal_key
     and wo.wagon_number=tw.wagon_number
    group by tw.deal_key,tw.wagon_number
  ),
  closeout_quantity as (
    select
      cc.deal_key,
      count(pw.wagon_number)::int as trusted_wagon_count,
      count(pw.wagon_number) filter (
        where pw.weight_variant_count=1
          and pw.stable_weight_tonnes>0
          and pw.weight_source_count>0
      )::int as stable_weight_wagon_count,
      case
        when count(pw.wagon_number)>0
         and count(pw.wagon_number)=count(pw.wagon_number) filter (
           where pw.weight_variant_count=1
             and pw.stable_weight_tonnes>0
             and pw.weight_source_count>0
         )
        then sum(pw.stable_weight_tonnes) filter (
          where pw.weight_variant_count=1
            and pw.stable_weight_tonnes>0
            and pw.weight_source_count>0
        )
        else null::numeric
      end as actual_shipped_quantity_tonnes,
      max(pw.latest_weight_source_at) as quantity_source_at
    from closeout_candidates cc
    left join per_wagon pw on pw.deal_key=cc.deal_key
    group by cc.deal_key
  ),
  calculated as (
    select
      g.*,
      cq.trusted_wagon_count,
      cq.stable_weight_wagon_count,
      cq.actual_shipped_quantity_tonnes,
      cq.quantity_source_at,
      case
        when coalesce(nullif(g.deal_json->>'source_proposed_price','')::numeric,0)>0
         and coalesce(nullif(g.deal_json->>'source_quantity_tonnes','')::numeric,0)>0
         and upper(btrim(coalesce(g.deal_json->>'source_proposed_currency','')))
             = upper(btrim(coalesce(g.deal_json->>'finance_currency','')))
         and coalesce(nullif(g.deal_json->>'obligation_amount','')::numeric,0)>0
         and abs(
           (g.deal_json->>'source_proposed_price')::numeric
           * (g.deal_json->>'source_quantity_tonnes')::numeric
           - (g.deal_json->>'obligation_amount')::numeric
         )<=0.01
        then (g.deal_json->>'source_proposed_price')::numeric
        else null::numeric
      end as source_locked_unit_price
    from gated g
    left join closeout_quantity cq on cq.deal_key=g.deal_key
  ),
  enriched as (
    select
      c.*,
      (upper(coalesce(c.monitoring_state,''))='COMPLETED' and c.payment_complete_100) as is_closeout,
      case
        when upper(coalesce(c.monitoring_state,''))<>'COMPLETED' or not c.payment_complete_100
          then null::text
        when c.actual_shipped_quantity_tonnes is null
          then 'QUANTITY_SOURCE_INCOMPLETE'
        when c.source_locked_unit_price is null
          then 'PRICE_SOURCE_MISMATCH'
        when nullif(c.deal_json->>'received_amount','') is null
          then 'PAYMENT_SOURCE_MISSING'
        else 'READY'
      end as closeout_projection_state,
      case
        when c.actual_shipped_quantity_tonnes is not null
         and c.source_locked_unit_price is not null
        then round(c.actual_shipped_quantity_tonnes*c.source_locked_unit_price,2)
        else null::numeric
      end as closeout_actual_amount
    from calculated c
  )
  select coalesce(
    jsonb_agg(
      deal_json
      || jsonb_build_object(
        'rail_monitoring_state',coalesce(monitoring_state,'ACTIVE'),
        'rail_monitoring_completed_at',rail_monitoring_completed_at,
        'payment_complete_100',payment_complete_100,
        'post_rail_completion_attention',is_closeout,
        'attention_reason',
          case when is_closeout then 'RAIL_COMPLETED_AND_100_PERCENT_PAID' else null end,
        'closeout_stage',
          case when is_closeout then 'CLOSEOUT' else null end,
        'closeout_projection_state',
          case when is_closeout then closeout_projection_state else null end,
        'closeout_actual_quantity_tonnes',
          case when is_closeout then actual_shipped_quantity_tonnes else null end,
        'closeout_quantity_source',
          case when is_closeout and actual_shipped_quantity_tonnes is not null
            then 'RAIL_LOGISTICS_TRUSTED_WAGONS_STABLE_WEIGHT_HISTORY_V1'
            else null end,
        'closeout_quantity_source_at',
          case when is_closeout then quantity_source_at else null end,
        'closeout_trusted_wagon_count',
          case when is_closeout then trusted_wagon_count else null end,
        'closeout_stable_weight_wagon_count',
          case when is_closeout then stable_weight_wagon_count else null end,
        'closeout_deal_unit_price',
          case when is_closeout then source_locked_unit_price else null end,
        'closeout_currency',
          case when is_closeout then deal_json->>'finance_currency' else null end,
        'closeout_paid_amount',
          case when is_closeout then nullif(deal_json->>'received_amount','')::numeric else null end,
        'closeout_actual_amount',
          case when is_closeout then closeout_actual_amount else null end,
        'closeout_balance_amount',
          case
            when is_closeout
             and closeout_actual_amount is not null
             and nullif(deal_json->>'received_amount','') is not null
            then round(closeout_actual_amount-(deal_json->>'received_amount')::numeric,2)
            else null
          end,
        'closeout_balance_direction',
          case
            when not is_closeout
              or closeout_actual_amount is null
              or nullif(deal_json->>'received_amount','') is null
              then null
            when round(closeout_actual_amount-(deal_json->>'received_amount')::numeric,2)>0.01
              then 'CLIENT_OWES_RONA'
            when round(closeout_actual_amount-(deal_json->>'received_amount')::numeric,2)<-0.01
              then 'RONA_OWES_CLIENT'
            else 'SETTLED'
          end
      )
      order by ord
    ),
    '[]'::jsonb
  )
  into v_deals
  from enriched;

  return
    (v_base - 'rail' - 'deals' - 'readModelVersion' - 'generatedAt')
    || jsonb_build_object(
      'readModelVersion','ADMIN_DEALS_CURRENT_V4',
      'lifecycleStage','ADMIN_RAIL_COMPLETED_AND_100_PERCENT_PAID_ATTENTION_V1',
      'closeoutProjectionVersion','ADMIN_DEAL_CLOSEOUT_PROJECTION_V1',
      'generatedAt',now(),
      'deals',v_deals,
      'railExecutionVersion',v_rail->>'readModelVersion',
      'rail',coalesce(v_rail->'rail','[]'::jsonb)
    );
end
$function$
;
CREATE OR REPLACE FUNCTION public.owner_prices_admin_workspace_legacy_cp()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'portal_private', 'auth'
AS $function$
declare v_actor uuid; v_out jsonb;
begin
  v_actor := portal_private.owner_r1_actor('ADMIN');
  select jsonb_build_object(
    'generatedAt',now(),
    'operationsIdentity',jsonb_build_object('role','OPERATIONS_DIRECTOR','identityId','AI-OPERATIONS-DIRECTOR','displayName','Операционный директор'),
    'priceLists',coalesce((select jsonb_agg(to_jsonb(x) order by x.received_at desc) from (
      select p.publication_id,p.title,p.status::text publication_status,p.audience source_audience,p.prepared_at,p.approved_at,p.published_at source_published_at,
        c.internal_state,c.received_from_role,c.received_from_identity,c.received_at,c.client_enabled,c.agent_enabled,c.client_published_at,c.agent_published_at,
        count(distinct pi.id)::int item_count,min(pi.valid_from) valid_from,max(pi.valid_to) valid_to,
        bool_and(pi.authority_state::text in ('VERIFIED','CONFIRMED')) item_authority_ok,
        bool_and(coalesce(pi.distribution_allowed,false)) distribution_allowed
      from portal_private.owner_price_list_controls c
      join portal_private.publications p on p.id=c.publication_key
      left join portal_private.publication_items pi on pi.publication_key=p.id and pi.lifecycle_state::text='ACTIVE' and pi.item_type::text='PRICE'
      where c.lifecycle_state::text='ACTIVE' and p.lifecycle_state::text='ACTIVE'
      group by p.id,c.id
    ) x),'[]'::jsonb),
    'items',coalesce((select jsonb_agg(to_jsonb(x) order by x.agreed_at desc,x.product,x.final_station) from (
      select p.publication_id,ops.id,ops.product,ops.producer,ops.supplier,ops.purchase_price,ops.rail_tariff,ops.rail_segments,ops.basis,ops.border_crossing,ops.final_station,ops.landed_cost,ops.rona_margin,ops.sale_price,ops.currency,ops.payment_terms,ops.commercial_terms,ops.business_status,ops.agreed_at
      from portal_private.owner_price_snapshots ops
      join portal_private.publication_items pi on pi.id=ops.source_publication_item_key
      join portal_private.publications p on p.id=pi.publication_key
      where ops.business_status<>'SUPERSEDED' and p.lifecycle_state::text='ACTIVE'
    ) x),'[]'::jsonb),
    'agentCommercialProposals',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
      select cp.cp_id,p.publication_id,ale.agent_legal_entity_id,ale.legal_name agent_legal_name,cp.version,cp.status,cp.generated_by_identity,cp.generated_at,cp.owner_reviewed_at,cp.sent_at,cp.created_at,
        d.document_id,d.authoritative_filename,dv.sha256,dv.version_number document_version
      from portal_private.owner_agent_commercial_proposals cp
      join portal_private.publications p on p.id=cp.publication_key
      join portal_private.agent_legal_entities ale on ale.id=cp.agent_legal_entity_key
      left join portal_private.documents d on d.id=cp.document_key
      left join portal_private.document_versions dv on dv.id=d.current_version_id and dv.is_current and dv.is_effective
      where cp.lifecycle_state::text='ACTIVE'
    ) x),'[]'::jsonb),
    'activeAgents',coalesce((select jsonb_agg(to_jsonb(x) order by x.legal_name) from (
      select distinct ale.agent_legal_entity_id,ale.legal_name
      from portal_private.agent_client_assignments aca join portal_private.agent_legal_entities ale on ale.id=aca.agent_legal_entity_key
      where aca.status::text='ACTIVE' and aca.lifecycle_state::text='ACTIVE' and aca.authority_state::text in ('VERIFIED','CONFIRMED') and aca.valid_from<=now() and (aca.valid_to is null or aca.valid_to>now()) and ale.lifecycle_state::text='ACTIVE'
    ) x),'[]'::jsonb)
  ) into v_out;
  return v_out;
end $function$
;
CREATE OR REPLACE FUNCTION portal_private.owner_apply_full_price_source_handoff_v2(p_proposal_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'portal_private', 'auth'
AS $function$
declare
  v_actor uuid;
  v_prop portal_private.owner_price_change_proposals%rowtype;
  v_base portal_private.publications%rowtype;
  v_source portal_private.publications%rowtype;
  v_base_ctrl portal_private.owner_price_list_controls%rowtype;
  v_state jsonb;
  v_source_id text;
  v_target_id text;
  v_target_key uuid;
  v_target_title text;
  v_source_fingerprint text;
  v_current_fingerprint text;
  v_item_count integer:=0;
  v_snapshot_count integer:=0;
  v_rows integer:=0;
  v_new_item_key uuid;
  v_decision jsonb;
  r_item portal_private.publication_items%rowtype;
  r_snapshot portal_private.owner_price_snapshots%rowtype;
begin
  v_actor:=portal_private.owner_r1_actor('ADMIN');

  select * into v_prop
  from portal_private.owner_price_change_proposals
  where id=p_proposal_id
  for update;
  if not found then raise exception using errcode='P0001',message='PRICE_UPDATE_PROPOSAL_NOT_FOUND'; end if;
  if v_prop.proposal_status<>'UPDATE_AVAILABLE' then raise exception using errcode='P0001',message='PRICE_UPDATE_PROPOSAL_NOT_APPLICABLE'; end if;
  if coalesce(v_prop.internal_context->>'proposal_mode','')<>'FULL_PRICE_LIST_SOURCE_HANDOFF' then raise exception using errcode='P0001',message='PRICE_UPDATE_PROPOSAL_MODE_INVALID'; end if;

  select p.* into v_base
  from portal_private.publications p
  join portal_private.owner_price_list_controls c on c.publication_key=p.id
  where p.id=v_prop.base_publication_key
    and p.publication_id=v_prop.base_publication_id
    and p.publication_type::text='PRICE'
    and p.status::text='PUBLISHED'
    and p.authority_state::text='CONFIRMED'
    and p.lifecycle_state::text='ACTIVE'
    and c.internal_state='CURRENT'
    and c.authority_state::text='CONFIRMED'
    and c.lifecycle_state::text='ACTIVE'
  for update of p;
  if not found then raise exception using errcode='P0001',message='PRICE_UPDATE_BASE_NOT_CURRENT'; end if;

  select * into v_base_ctrl
  from portal_private.owner_price_list_controls
  where publication_key=v_base.id
  for update;

  v_state:=coalesce(v_prop.internal_context->'target_state','{}'::jsonb);
  v_source_id:=nullif(btrim(coalesce(v_prop.internal_context->>'source_publication_id',v_state->>'source_publication_id')),'');
  v_target_id:=nullif(btrim(coalesce(v_prop.internal_context->>'successor_publication_id',v_state->>'successor_publication_id')),'');
  v_source_fingerprint:=nullif(btrim(coalesce(v_prop.internal_context->>'source_fingerprint',v_state->>'source_fingerprint')),'');

  select * into v_source
  from portal_private.publications
  where publication_id=v_source_id
    and publication_type::text='PRICE'
    and authority_state::text='CONFIRMED'
    and status::text in ('PUBLISHED','APPROVED','SUPERSEDED')
  limit 1;
  if not found then raise exception using errcode='P0001',message='PRICE_SOURCE_HANDOFF_SOURCE_NOT_FOUND'; end if;

  if v_target_id is null
     or v_target_id!~'-R[0-9]+$'
     or regexp_replace(v_target_id,'-R[0-9]+$','')<>regexp_replace(v_source.publication_id,'-R[0-9]+$','')
     or coalesce(v_state->>'publication_guard','')<>'DO_NOT_PUBLISH_BEFORE_ADMIN_APPROVAL' then
    raise exception using errcode='P0001',message='PRICE_SOURCE_HANDOFF_STATE_INVALID';
  end if;
  if exists(select 1 from portal_private.publications p where p.publication_id=v_target_id) then raise exception using errcode='P0001',message='PRICE_UPDATE_REVISION_COLLISION'; end if;

  v_current_fingerprint:=portal_private.price_publication_source_fingerprint_v1(v_source.id);
  if v_source_fingerprint is null or v_current_fingerprint<>v_source_fingerprint then
    raise exception using errcode='P0001',message='PRICE_SOURCE_HANDOFF_DRIFT';
  end if;

  select count(*) into v_item_count
  from portal_private.publication_items i
  where i.publication_key=v_source.id and i.item_type::text='PRICE';

  select count(*) into v_snapshot_count
  from portal_private.owner_price_snapshots s
  join portal_private.publication_items i on i.id=s.source_publication_item_key
  where i.publication_key=v_source.id and i.item_type::text='PRICE';

  if v_item_count=0 or v_item_count<>v_snapshot_count then
    raise exception using errcode='P0001',message='PRICE_SOURCE_HANDOFF_ROWS_INCOMPLETE';
  end if;

  v_target_title:=coalesce(nullif(btrim(v_state->>'title'),''),v_source.title);

  insert into portal_private.publications(
    publication_id,publication_type,title,status,audience,prepared_at,approved_at,
    source_system,source_version,source_timestamp,authority_state,lifecycle_state,metadata
  ) values(
    v_target_id,'PRICE',v_target_title,'APPROVED',v_source.audience,v_prop.received_at,v_prop.received_at,
    'OPERATIONS_DIRECTOR_SOURCE_HANDOFF','PRICE_SOURCE:'||v_source.publication_id||';PROPOSAL:'||v_prop.coordination_record_id::text,
    v_prop.received_at,'CONFIRMED','ACTIVE',
    coalesce(v_source.metadata,'{}'::jsonb)||jsonb_build_object(
      'proposal_id',v_prop.id,
      'coordination_record_id',v_prop.coordination_record_id,
      'operations_decision_record_id',v_prop.internal_context->>'decision_record_id',
      'base_publication_id',v_base.publication_id,
      'source_publication_id',v_source.publication_id,
      'source_fingerprint',v_source_fingerprint,
      'source_sha256',v_state->>'source_sha256',
      'source_drive_id',v_state->>'source_drive_id',
      'publication_guard','DO_NOT_PUBLISH_BEFORE_ADMIN_APPROVAL'
    )
  ) returning id into v_target_key;

  insert into portal_private.owner_price_list_controls(
    publication_key,internal_state,received_from_role,received_from_identity,received_at,
    client_enabled,agent_enabled,source_refs,authority_state,lifecycle_state
  ) values(
    v_target_key,'RECEIVED_IN_ADMIN','OPERATIONS_DIRECTOR','AI-OPERATIONS-DIRECTOR',v_prop.received_at,
    false,false,v_prop.source_refs,'CONFIRMED','ACTIVE'
  );

  for r_item in
    select * from portal_private.publication_items
    where publication_key=v_source.id and item_type::text='PRICE'
    order by item_order
  loop
    select * into strict r_snapshot
    from portal_private.owner_price_snapshots
    where source_publication_item_key=r_item.id;

    insert into portal_private.publication_items(
      publication_key,item_type,item_order,product,basis,currency,price,
      delivery_period_from,delivery_period_to,payment_terms,valid_from,valid_to,audience,
      distribution_allowed,content_text,metadata,source_system,source_version,source_timestamp,
      authority_state,lifecycle_state
    ) values(
      v_target_key,'PRICE',r_item.item_order,r_item.product,r_item.basis,r_item.currency,r_item.price,
      r_item.delivery_period_from,r_item.delivery_period_to,r_item.payment_terms,
      coalesce(r_item.valid_from,now()),r_item.valid_to,v_source.audience,
      false,r_item.content_text,
      coalesce(r_item.metadata,'{}'::jsonb)||jsonb_build_object(
        'source_publication_id',v_source.publication_id,
        'source_publication_item_id',r_item.id,
        'proposal_id',v_prop.id
      ),
      'OPERATIONS_DIRECTOR_SOURCE_HANDOFF','PRICE_SOURCE:'||v_source.publication_id,
      v_prop.received_at,'CONFIRMED','ACTIVE'
    ) returning id into v_new_item_key;

    insert into portal_private.owner_price_snapshots(
      source_publication_item_key,product,producer,supplier,purchase_price,rail_tariff,rail_segments,
      basis,border_crossing,final_station,landed_cost,rona_margin,sale_price,currency,
      payment_terms,commercial_terms,source_reference,business_status,agreed_at,source_system,
      publish_client,publish_agent
    ) values(
      v_new_item_key,r_snapshot.product,r_snapshot.producer,r_snapshot.supplier,r_snapshot.purchase_price,
      r_snapshot.rail_tariff,r_snapshot.rail_segments,r_snapshot.basis,r_snapshot.border_crossing,
      r_snapshot.final_station,r_snapshot.landed_cost,r_snapshot.rona_margin,r_snapshot.sale_price,
      r_snapshot.currency,r_snapshot.payment_terms,r_snapshot.commercial_terms,v_target_id,'AGREED',
      v_prop.received_at,'OPERATIONS_DIRECTOR_SOURCE_HANDOFF',false,false
    );
    v_rows:=v_rows+1;
  end loop;

  if v_rows<>v_item_count then raise exception using errcode='P0001',message='PRICE_SOURCE_HANDOFF_CLONE_INCOMPLETE'; end if;

  v_decision:=public.owner_decide_received_price_list(v_target_id,'ACCEPT','Принято Администратором из очереди согласования Операционного директора');

  update portal_private.owner_price_change_proposals
  set proposal_status='APPLIED',applied_at=now(),applied_by=v_actor,new_publication_key=v_target_key,updated_at=now()
  where id=v_prop.id;

  insert into portal_private.audit_events(actor_user_id,actor_role,action,entity_type,entity_id,metadata)
  values(v_actor,'ADMIN','OWNER_OPERATIONS_PRICE_SOURCE_HANDOFF_APPLIED','PRICE_LIST',v_target_id,
    jsonb_build_object(
      'proposal_id',v_prop.id,
      'coordination_record_id',v_prop.coordination_record_id,
      'operations_decision_record_id',v_prop.internal_context->>'decision_record_id',
      'source_publication_id',v_source.publication_id,
      'source_fingerprint',v_source_fingerprint,
      'row_count',v_rows,
      'decision',v_decision
    )
  );

  return v_decision||jsonb_build_object('proposalId',v_prop.id,'mode','FULL_PRICE_LIST_SOURCE_HANDOFF','sourcePublicationId',v_source.publication_id);
end
$function$
;
CREATE OR REPLACE FUNCTION portal_private.price_publication_source_fingerprint_v1(p_publication_key uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'portal_private'
AS $function$
  select md5(coalesce(string_agg(
    concat_ws('|',
      i.item_order::text,
      coalesce(i.product,''),
      coalesce(i.basis,''),
      coalesce(i.currency,''),
      coalesce(i.price::text,''),
      coalesce(i.delivery_period_from::text,''),
      coalesce(i.delivery_period_to::text,''),
      coalesce(i.payment_terms,''),
      coalesce(i.content_text,''),
      coalesce(s.product,''),
      coalesce(s.final_station,''),
      coalesce(s.sale_price::text,''),
      coalesce(s.currency,''),
      coalesce(s.payment_terms,''),
      coalesce(s.commercial_terms,'')
    ), E'\n' order by i.item_order, s.id
  ),''))
  from portal_private.publication_items i
  left join portal_private.owner_price_snapshots s on s.source_publication_item_key=i.id
  where i.publication_key=p_publication_key
    and i.item_type::text='PRICE';
$function$
;
CREATE OR REPLACE FUNCTION public.owner_apply_price_change_proposal_legacy(p_proposal_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'portal_private', 'auth'
AS $function$
declare
 v_actor uuid;v_prop portal_private.owner_price_change_proposals%rowtype;v_base portal_private.publications%rowtype;v_current_source text;
 v_new_publication_key uuid;v_new_publication_id text;v_root text;v_revision integer;v_title_root text;
 v_s portal_private.owner_price_snapshots%rowtype;v_template portal_private.owner_price_snapshots%rowtype;v_item portal_private.publication_items%rowtype;v_change jsonb;
 v_product text;v_producer text;v_supplier text;v_basis text;v_border text;v_station text;v_currency text;v_payment text;v_commercial text;
 v_purchase numeric;v_rail numeric;v_segments jsonb;v_landed numeric;v_margin numeric;v_sale numeric;v_new_item uuid;v_item_basis text;v_next_order integer;
 v_changed integer:=0;v_snapshots integer:=0;v_added integer:=0;v_client boolean:=false;v_agent boolean:=false;v_stale_cp integer:=0;v_a portal_private.agent_legal_entities%rowtype;
begin
 v_actor:=portal_private.owner_r1_actor('ADMIN');
 select * into v_prop from portal_private.owner_price_change_proposals where id=p_proposal_id for update;
 if not found then raise exception using errcode='P0001',message='PRICE_UPDATE_PROPOSAL_NOT_FOUND'; end if;
 if v_prop.proposal_status<>'UPDATE_AVAILABLE' then raise exception using errcode='P0001',message='PRICE_UPDATE_PROPOSAL_NOT_APPLICABLE'; end if;
 if v_prop.base_publication_key is null then raise exception using errcode='P0001',message='PRICE_UPDATE_BASE_BLOCKED'; end if;

 select * into v_base from portal_private.publications where id=v_prop.base_publication_key for update;
 if not found or v_base.status::text<>'PUBLISHED' or v_base.lifecycle_state::text<>'ACTIVE' or v_base.authority_state::text<>'CONFIRMED' then
   raise exception using errcode='P0001',message='PRICE_UPDATE_BASE_STALE';
 end if;

 select p.publication_id into v_current_source
 from portal_private.publications p
 where p.publication_type::text='PRICE' and p.status::text='PUBLISHED' and p.authority_state::text='CONFIRMED' and p.lifecycle_state::text='ACTIVE'
 order by p.published_at desc nulls last,p.created_at desc limit 1;
 if coalesce(v_current_source,'')<>v_prop.base_publication_id then raise exception using errcode='P0001',message='PRICE_UPDATE_BASE_STALE'; end if;

 v_root:=regexp_replace(v_prop.base_publication_id,'-R[0-9]+$','');
 select coalesce(max((regexp_match(p.publication_id,'-R([0-9]+)$'))[1]::integer),1)+1 into v_revision
 from portal_private.publications p
 where p.publication_type::text='PRICE' and p.publication_id like v_root||'-R%';
 v_new_publication_id:=v_root||'-R'||v_revision::text;
 if exists(select 1 from portal_private.publications where publication_id=v_new_publication_id) then raise exception using errcode='P0001',message='PRICE_UPDATE_REVISION_COLLISION'; end if;

 v_title_root:=regexp_replace(v_base.title,'\s+—\s+РЕДАКЦИЯ\s+[0-9]+\s*$','','i');
 insert into portal_private.publications(publication_id,publication_type,title,status,audience,prepared_at,prepared_by,approved_at,approved_by,published_at,published_by,source_system,source_version,source_timestamp,authority_state,lifecycle_state)
 values(v_new_publication_id,v_base.publication_type,v_title_root||' — РЕДАКЦИЯ '||v_revision::text,'PUBLISHED',v_base.audience,now(),v_actor,now(),v_actor,now(),v_actor,'OWNER_PRICE_UPDATE_GATE','PRICE_PROPOSAL:'||v_prop.coordination_record_id::text,now(),'CONFIRMED','ACTIVE')
 returning id into v_new_publication_key;

 for v_s in
   select s.* from portal_private.owner_price_snapshots s
   where s.source_reference=v_prop.base_publication_id and s.business_status<>'SUPERSEDED'
   order by s.product,s.final_station,s.id
 loop
  v_snapshots:=v_snapshots+1;
  v_product:=v_s.product;v_producer:=v_s.producer;v_supplier:=v_s.supplier;v_purchase:=v_s.purchase_price;v_rail:=v_s.rail_tariff;v_segments:=v_s.rail_segments;
  v_basis:=v_s.basis;v_border:=v_s.border_crossing;v_station:=v_s.final_station;v_landed:=v_s.landed_cost;v_margin:=v_s.rona_margin;v_sale:=v_s.sale_price;
  v_currency:=btrim(v_s.currency);v_payment:=v_s.payment_terms;v_commercial:=v_s.commercial_terms;

  for v_change in
    select value from jsonb_array_elements(v_prop.changes)
    where coalesce(value->>'create_row','false')<>'true' and value->>'snapshot_id'=v_s.id::text
  loop
   case v_change->>'field'
    when 'product' then v_product:=v_change->>'new_value';
    when 'producer' then v_producer:=v_change->>'new_value';
    when 'supplier' then v_supplier:=v_change->>'new_value';
    when 'purchase_price' then v_purchase:=(v_change->>'new_value')::numeric;
    when 'rail_tariff' then v_rail:=(v_change->>'new_value')::numeric;
    when 'rail_segments' then v_segments:=v_change->'new_value';
    when 'basis' then v_basis:=v_change->>'new_value';
    when 'border_crossing' then v_border:=v_change->>'new_value';
    when 'final_station' then v_station:=v_change->>'new_value';
    when 'landed_cost' then v_landed:=(v_change->>'new_value')::numeric;
    when 'rona_margin' then v_margin:=(v_change->>'new_value')::numeric;
    when 'sale_price' then v_sale:=(v_change->>'new_value')::numeric;
    when 'currency' then v_currency:=upper(v_change->>'new_value');
    when 'payment_terms' then v_payment:=v_change->>'new_value';
    when 'commercial_terms' then v_commercial:=v_change->>'new_value';
    else raise exception using errcode='P0001',message='PRICE_UPDATE_FIELD_NOT_ALLOWED';
   end case;
   v_changed:=v_changed+1;
  end loop;

  if coalesce(btrim(v_product),'')='' or v_sale is null or v_sale<=0 or v_currency!~'^[A-Z]{3}$' or coalesce(btrim(v_payment),'')='' then
    raise exception using errcode='P0001',message='PRICE_UPDATE_VALUE_INVALID';
  end if;

  select pi.* into v_item from portal_private.publication_items pi where pi.id=v_s.source_publication_item_key;
  if not found or v_item.item_type::text<>'PRICE' then raise exception using errcode='P0001',message='PRICE_UPDATE_SOURCE_ITEM_MISSING'; end if;
  v_item_basis:=case when coalesce(btrim(v_basis),'')<>'' and coalesce(btrim(v_station),'')<>'' then btrim(v_basis)||' '||btrim(v_station) else coalesce(nullif(btrim(v_item.basis),''),nullif(btrim(v_basis),''),nullif(btrim(v_station),'')) end;

  insert into portal_private.publication_items(publication_key,item_type,item_order,product,basis,currency,price,delivery_period_from,delivery_period_to,payment_terms,valid_from,valid_to,audience,distribution_allowed,headline,content_text,client_active_from,client_active_until,analytics_as_of,analytics_period_from,analytics_period_to,forecast_scenario,actual_value,forecast_value,analytics_unit,metadata,source_system,source_version,source_timestamp,authority_state,lifecycle_state,source_item_subtype,source_visibility_state)
  values(v_new_publication_key,v_item.item_type,v_item.item_order,v_product,v_item_basis,v_currency,v_sale,v_item.delivery_period_from,v_item.delivery_period_to,v_payment,v_item.valid_from,v_item.valid_to,v_item.audience,v_s.publish_client,v_item.headline,case when exists(select 1 from jsonb_array_elements(v_prop.changes) z where z->>'snapshot_id'=v_s.id::text and z->>'field'='commercial_terms') then v_commercial else v_item.content_text end,v_item.client_active_from,v_item.client_active_until,v_item.analytics_as_of,v_item.analytics_period_from,v_item.analytics_period_to,v_item.forecast_scenario,v_item.actual_value,v_item.forecast_value,v_item.analytics_unit,coalesce(v_item.metadata,'{}'::jsonb)||jsonb_build_object('price_update_proposal_id',v_prop.id,'supersedes_item_id',v_item.id),'OWNER_PRICE_UPDATE_GATE','PRICE_PROPOSAL:'||v_prop.coordination_record_id::text,now(),'CONFIRMED','ACTIVE',v_item.source_item_subtype,v_item.source_visibility_state)
  returning id into v_new_item;

  insert into portal_private.owner_price_snapshots(source_publication_item_key,product,producer,supplier,purchase_price,rail_tariff,rail_segments,basis,border_crossing,final_station,landed_cost,rona_margin,sale_price,currency,payment_terms,commercial_terms,source_reference,business_status,agreed_at,published_at,published_by,source_system,publish_client,publish_agent,client_published_at,agent_published_at)
  values(v_new_item,v_product,v_producer,v_supplier,v_purchase,v_rail,coalesce(v_segments,'[]'::jsonb),v_basis,v_border,v_station,v_landed,v_margin,v_sale,v_currency,v_payment,v_commercial,v_new_publication_id,case when v_s.publish_client or v_s.publish_agent then 'PUBLISHED' else 'AGREED' end,now(),case when v_s.publish_client or v_s.publish_agent then now() else null end,case when v_s.publish_client or v_s.publish_agent then v_actor else null end,'OWNER_PRICE_UPDATE_GATE',v_s.publish_client,v_s.publish_agent,case when v_s.publish_client then now() else null end,case when v_s.publish_agent then now() else null end);
  v_client:=v_client or v_s.publish_client;v_agent:=v_agent or v_s.publish_agent;
 end loop;

 for v_change in
   select value from jsonb_array_elements(v_prop.changes)
   where coalesce(value->>'create_row','false')='true'
 loop
   if coalesce(v_change->>'field','')<>'sale_price' then raise exception using errcode='P0001',message='PRICE_UPDATE_ADD_ROW_FIELD_NOT_ALLOWED'; end if;
   if nullif(v_change->>'template_snapshot_id','') is null then raise exception using errcode='P0001',message='PRICE_UPDATE_ADD_ROW_TEMPLATE_REQUIRED'; end if;

   select s.* into v_template
   from portal_private.owner_price_snapshots s
   where s.id=(v_change->>'template_snapshot_id')::uuid
     and s.source_reference=v_prop.base_publication_id
     and s.business_status<>'SUPERSEDED'
   limit 1;
   if not found then raise exception using errcode='P0001',message='PRICE_UPDATE_ADD_ROW_TEMPLATE_STALE'; end if;

   v_product:=coalesce(nullif(btrim(v_change->>'product'),''),v_template.product);
   v_station:=nullif(btrim(v_change->>'final_station'),'');
   v_basis:=coalesce(nullif(btrim(v_change->>'basis'),''),nullif(btrim(v_template.basis),''),'CPT');
   v_sale:=(v_change->>'new_value')::numeric;
   v_producer:=v_template.producer;v_supplier:=v_template.supplier;v_purchase:=v_template.purchase_price;
   v_rail:=null;v_segments:='[]'::jsonb;v_border:=null;v_landed:=null;v_margin:=null;
   v_currency:=btrim(v_template.currency);v_payment:=v_template.payment_terms;v_commercial:=v_template.commercial_terms;

   if coalesce(btrim(v_product),'')='' or v_station is null or v_sale is null or v_sale<=0 or v_currency!~'^[A-Z]{3}$' or coalesce(btrim(v_payment),'')='' then
     raise exception using errcode='P0001',message='PRICE_UPDATE_ADD_ROW_VALUE_INVALID';
   end if;
   if exists(select 1 from portal_private.owner_price_snapshots s where s.source_reference=v_prop.base_publication_id and s.business_status<>'SUPERSEDED' and s.product=v_product and s.final_station=v_station) then
     raise exception using errcode='P0001',message='PRICE_UPDATE_ADD_ROW_ALREADY_EXISTS';
   end if;
   if exists(select 1 from portal_private.owner_price_snapshots s where s.source_reference=v_new_publication_id and s.business_status<>'SUPERSEDED' and s.product=v_product and s.final_station=v_station) then
     raise exception using errcode='P0001',message='PRICE_UPDATE_ADD_ROW_DUPLICATE';
   end if;

   select pi.* into v_item from portal_private.publication_items pi where pi.id=v_template.source_publication_item_key;
   if not found or v_item.item_type::text<>'PRICE' then raise exception using errcode='P0001',message='PRICE_UPDATE_SOURCE_ITEM_MISSING'; end if;
   select coalesce(max(pi.item_order),0)+1 into v_next_order from portal_private.publication_items pi where pi.publication_key=v_new_publication_key;
   v_item_basis:=btrim(v_basis)||' '||btrim(v_station);

   insert into portal_private.publication_items(publication_key,item_type,item_order,product,basis,currency,price,delivery_period_from,delivery_period_to,payment_terms,valid_from,valid_to,audience,distribution_allowed,headline,content_text,client_active_from,client_active_until,analytics_as_of,analytics_period_from,analytics_period_to,forecast_scenario,actual_value,forecast_value,analytics_unit,metadata,source_system,source_version,source_timestamp,authority_state,lifecycle_state,source_item_subtype,source_visibility_state)
   values(v_new_publication_key,v_item.item_type,v_next_order,v_product,v_item_basis,v_currency,v_sale,v_item.delivery_period_from,v_item.delivery_period_to,v_payment,v_item.valid_from,v_item.valid_to,v_item.audience,v_template.publish_client,v_item.headline,v_item.content_text,v_item.client_active_from,v_item.client_active_until,v_item.analytics_as_of,v_item.analytics_period_from,v_item.analytics_period_to,v_item.forecast_scenario,v_item.actual_value,v_item.forecast_value,v_item.analytics_unit,coalesce(v_item.metadata,'{}'::jsonb)||jsonb_build_object('price_update_proposal_id',v_prop.id,'created_price_route',true,'template_snapshot_id',v_template.id,'internal_route_economics','REQUIRES_RECALCULATION'),'OWNER_PRICE_UPDATE_GATE','PRICE_PROPOSAL:'||v_prop.coordination_record_id::text,now(),'CONFIRMED','ACTIVE',v_item.source_item_subtype,v_item.source_visibility_state)
   returning id into v_new_item;

   insert into portal_private.owner_price_snapshots(source_publication_item_key,product,producer,supplier,purchase_price,rail_tariff,rail_segments,basis,border_crossing,final_station,landed_cost,rona_margin,sale_price,currency,payment_terms,commercial_terms,source_reference,business_status,agreed_at,published_at,published_by,source_system,publish_client,publish_agent,client_published_at,agent_published_at)
   values(v_new_item,v_product,v_producer,v_supplier,v_purchase,null,'[]'::jsonb,v_basis,null,v_station,null,null,v_sale,v_currency,v_payment,v_commercial,v_new_publication_id,case when v_template.publish_client or v_template.publish_agent then 'PUBLISHED' else 'AGREED' end,now(),case when v_template.publish_client or v_template.publish_agent then now() else null end,case when v_template.publish_client or v_template.publish_agent then v_actor else null end,'OWNER_PRICE_UPDATE_GATE',v_template.publish_client,v_template.publish_agent,case when v_template.publish_client then now() else null end,case when v_template.publish_agent then now() else null end);

   v_client:=v_client or v_template.publish_client;v_agent:=v_agent or v_template.publish_agent;
   v_changed:=v_changed+1;v_added:=v_added+1;
 end loop;

 if v_snapshots=0 or v_changed=0 then raise exception using errcode='P0001',message='PRICE_UPDATE_EMPTY'; end if;

 update portal_private.publication_items set distribution_allowed=false,lifecycle_state='SUPERSEDED',updated_at=now() where publication_key=v_prop.base_publication_key and item_type::text='PRICE';
 update portal_private.owner_price_snapshots set business_status='SUPERSEDED',publish_client=false,publish_agent=false,updated_at=now() where source_reference=v_prop.base_publication_id and business_status<>'SUPERSEDED';
 update portal_private.publications set status='SUPERSEDED',superseded_at=now(),superseded_by_publication=v_new_publication_key,lifecycle_state='SUPERSEDED',updated_at=now() where id=v_prop.base_publication_key;
 update portal_private.owner_price_list_controls set internal_state='RETIRED',client_enabled=false,agent_enabled=false,lifecycle_state='SUPERSEDED',updated_at=now() where publication_key=v_prop.base_publication_key;
 update portal_private.owner_price_list_controls set internal_state='CURRENT',client_enabled=v_client,agent_enabled=v_agent,client_published_at=case when v_client then now() else null end,agent_published_at=case when v_agent then now() else null end,published_by=v_actor,authority_state='CONFIRMED',lifecycle_state='ACTIVE',updated_at=now() where publication_key=v_new_publication_key;
 update portal_private.owner_agent_commercial_proposals set status='STALE_PRICE_SOURCE',updated_at=now() where publication_key=v_prop.base_publication_key and lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum and status not in ('RETIRED','STALE_PRICE_SOURCE');
 get diagnostics v_stale_cp=row_count;

 if v_agent then
  for v_a in select * from portal_private.agent_legal_entities where lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum and authority_state in ('VERIFIED'::portal_private.authority_state_enum,'CONFIRMED'::portal_private.authority_state_enum) loop
   insert into portal_private.owner_agent_commercial_proposals(cp_id,publication_key,agent_legal_entity_key,version,status,source_refs,authority_state,lifecycle_state)
   values('CP-'||substr(replace(v_new_publication_key::text,'-',''),1,12)||'-'||v_a.agent_legal_entity_id,v_new_publication_key,v_a.id,1,'REQUESTED',jsonb_build_array(v_new_publication_id,'RONA-AGENT-CP-2026-001',v_prop.coordination_record_id::text),'SOURCE_RECEIVED','ACTIVE')
   on conflict(publication_key,agent_legal_entity_key,version) do nothing;
  end loop;
 end if;

 update portal_private.owner_price_change_proposals set proposal_status='APPLIED',applied_at=now(),applied_by=v_actor,new_publication_key=v_new_publication_key,updated_at=now() where id=v_prop.id;
 update portal_private.owner_price_change_proposals set proposal_status='SUPERSEDED',updated_at=now() where id<>v_prop.id and proposal_status='UPDATE_AVAILABLE' and base_publication_id=v_prop.base_publication_id;
 insert into portal_private.audit_events(actor_user_id,actor_role,action,entity_type,entity_id,metadata)
 values(v_actor,'ADMIN','OWNER_PRICE_UPDATE_APPLIED','PRICE_LIST',v_new_publication_id,jsonb_build_object('proposal_id',v_prop.id,'coordination_record_id',v_prop.coordination_record_id,'base_publication_id',v_prop.base_publication_id,'new_publication_id',v_new_publication_id,'change_count',v_changed,'added_price_rows',v_added,'client_propagated',v_client,'agent_propagated',v_agent,'stale_agent_cp_count',v_stale_cp));

 return jsonb_build_object('proposalId',v_prop.id,'basePublicationId',v_prop.base_publication_id,'newPublicationId',v_new_publication_id,'changeCount',v_changed,'addedPriceRows',v_added,'clientPropagated',v_client,'agentPropagated',v_agent,'staleAgentCpCount',v_stale_cp);
end
$function$
;

