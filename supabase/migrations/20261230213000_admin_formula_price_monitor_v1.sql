begin;
-- Owner-only read of the NEW unpublished draft registry. The selected index is
-- the documented physical Platts assessment; never substitute financial
-- forwards, internal estimates, forecasts, regional offers or past RONA sales.
-- Source mapping: S&P Global Platts Europe & Africa Refined Products methodology
-- July 2026, Gasoline Prem Unleaded 10ppmS FOB Med Cargo, AAWZA00, Med (basis Italy),
-- USD/metric ton. Only confirmed PLATTS source documents + exact physical facts.
create function portal_private.formula_price_monitor_v1(p_actor_portal_user_id uuid,p_actor_auth_user_id uuid,p_actor_session_id uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,portal_private as $fn$
declare drafts jsonb; monitors jsonb;
begin
 -- This existing read performs the current pinned owner + session check.
 drafts:=portal_private.formula_price_draft_list_v1(p_actor_portal_user_id,p_actor_auth_user_id,p_actor_session_id);
 with exact_quotes as(
  select f.as_of_date,min(f.assessment_value) index_value
  from portal_private.market_intelligence_facts f
  join portal_private.market_intelligence_source_documents s using(source_doc_id)
  where s.source_family='PLATTS' and s.data_status='CONFIRMED' and f.data_status='CONFIRMED' and f.quality_status='CONFIRMED'
   and f.market_family='GASOLINE' and f.value_type='PHYSICAL'
   and f.index_name='Gasoline Prem Unleaded 10 ppm' and f.basis='FOB Med (Italy)'
   and f.currency='USD' and f.unit='USD/т' and f.assessment_value is not null and f.assessment_value>0
   and f.as_of_date>=current_date-interval '6 months' and f.as_of_date<=current_date
   and f.publication_date is not null and f.publication_date<=current_date
   and s.source_date is not null and s.source_date<=current_date
  group by f.as_of_date
  -- Duplicate product tags for an identical assessment are one observation;
  -- conflicting values on the same date are excluded, never averaged.
  having count(distinct f.assessment_value)=1
 ), selected as(
  select d item,d->'formula' formula
  from jsonb_array_elements(drafts->'items') d
 ), projected as(
  select item->>'id' id,
   case when formula='null'::jsonb then jsonb_build_object('kind','FIXED_LEVEL','currentValue',item->>'fixedPrice','points','[]'::jsonb)
    when formula->>'indexCode'='AAWZA00' and formula->>'pricingDateBasis'='SHIPMENT_DATE'
    then jsonb_build_object('kind','FORMULA_HISTORY','indexCode','AAWZA00','pricingDateBasis','SHIPMENT_DATE',
     'historicalSales',false,'ohlc',false,'premium',formula->>'salePremium',
     'points',(select coalesce(jsonb_agg(jsonb_build_object('date',q.as_of_date,'indexValue',q.index_value::text,'value',(q.index_value+(formula->>'salePremium')::numeric)::text) order by q.as_of_date),'[]'::jsonb) from exact_quotes q))
    else jsonb_build_object('kind','NO_INDEX','points','[]'::jsonb) end monitor
  from selected
 ) select coalesce(jsonb_object_agg(id,monitor),'{}'::jsonb) into monitors from projected;
 return jsonb_build_object('source','FORMULA_DRAFT_MONITOR_V1','asOf',current_date,'items',drafts->'items','monitors',monitors);
end $fn$;
revoke all on function portal_private.formula_price_monitor_v1(uuid,uuid,uuid) from public,anon,authenticated,service_role;
commit;
