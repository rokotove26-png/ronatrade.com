-- DRAFT v2 (supersedes the un-applied single-observation draft).
-- Agent market publication grant is separate from all client contexts.
-- Owner-approved published market analytics, NOT client prices or commercial bases.
-- No changes to existing publisher, RLS, ACL or stored visibility flags.
create or replace function portal_private.agent_published_market_projection_v1()
returns jsonb language sql stable security invoker
set search_path = pg_catalog, portal_private
as $fn$
with cfg as (
 select (now() at time zone 'Europe/Moscow')::date today
), grants as (
 select distinct on (pi.product) pi.product, pi.analytics_period_to grant_date,
   pi.metadata->>'source_freshness_state' freshness,
   pi.metadata->>'raw_source_values_exposed' raw_exposed,
   pi.metadata->>'public_display_semantics' display_semantics,
   pi.metadata->>'ai95_grade_diff_usd_t' grade_diff,
   pi.metadata->'public_chart' chart,
   pi.metadata#>>'{source_refs,1}' forward_fact_id,
   pi.metadata->>'current_forward_as_of' forward_as_of,
   pi.forecast_value
 from portal_private.publications p join portal_private.publication_items pi on pi.publication_key=p.id
 where p.publication_type::text='ANALYTICS' and p.source_system='RONA_MARKET_INTELLIGENCE_AUTO_V1'
   and p.status::text='PUBLISHED' and p.authority_state::text='VERIFIED' and p.lifecycle_state::text='ACTIVE'
   and p.audience='ALL_CLIENTS' and p.published_at is not null and p.published_at<=now()
   and p.metadata->>'publication_layer'='DERIVED_ANALYTICS'
   and p.metadata->>'price_mutation_allowed'='false'
   and coalesce(p.metadata->>'agent_visible','true')='true'
   and coalesce(p.metadata->>'agent_distribution_allowed','true')='true'
   and pi.item_type::text='ANALYTICS' and pi.source_system='RONA_MARKET_INTELLIGENCE_AUTO_V1'
   and pi.lifecycle_state::text='ACTIVE' and pi.authority_state::text='VERIFIED'
   and pi.audience='ALL_CLIENTS' and pi.distribution_allowed=true
   and pi.source_visibility_state='ALL_LK_AUTO_PUBLISHED'
   and pi.product in ('АИ-92','АИ-95','ДТ','СУГ / СПБТ') and pi.analytics_unit='USD/т'
   and pi.price is null and pi.payment_terms is null
   and pi.metadata->>'publication_layer'='DERIVED_ANALYTICS'
   and pi.metadata->>'public_chart_ready'='true' and jsonb_typeof(pi.metadata->'public_chart')='object'
   and coalesce(pi.metadata->>'agent_visible','true')='true'
   and coalesce(pi.metadata->>'agent_distribution_allowed','true')='true'
   and (pi.valid_from is null or pi.valid_from<=now()) and (pi.valid_to is null or pi.valid_to>=now())
   and (pi.client_active_from is null or pi.client_active_from<=now())
   and (pi.client_active_until is null or pi.client_active_until>now())
 order by pi.product,p.published_at desc,pi.item_order,pi.id
), canonical as (
 -- Never return this private function's complete document, which contains sale prices.
 select portal_private.market_intelligence_admin_canonical_payload_v1() j
), anchor as (
 select to_date(j->>'latestTradeDate','DD.MM.YYYY') anchor_date, j as canonical_json
 from canonical where j->>'version'='RONA_ADMIN_ANALYTICS_CANONICAL_DAILY_V1'
   and j->>'latestTradeDate'~'^\d{2}\.\d{2}\.\d{4}$'
), products as (
 select * from (values ('AI92','АИ-92','АИ-92','PLATTS_GASOLINE_FOB_MED'),
   ('AI95','АИ-95','АИ-95','AI92_PLUS_40_PLANNING_LAYER'),
   ('DT','ДТ','ДТ','PLATTS_ULSD_PHYSICAL_COMPOSITE'),
   ('LPG','СУГ / СПБТ','СУГ','PLATTS_PROPANE_CIF_NWE_FINANCIAL_FIXED_DELIVERY')) x(k,published_product,source_product,series_kind)
), gasoline_source as (
 select distinct on (f.as_of_date) f.as_of_date, f.assessment_value
 from portal_private.market_intelligence_facts f
 join portal_private.market_intelligence_source_documents sd on sd.source_doc_id=f.source_doc_id
 cross join cfg cross join anchor a
 where f.product='АИ-92' and f.market_family='GASOLINE' and f.value_type='PHYSICAL'
   and f.data_status='CONFIRMED' and f.quality_status='CONFIRMED' and f.currency='USD' and f.unit='USD/т'
   and sd.source_family='PLATTS' and sd.data_status='CONFIRMED' and sd.processing_state='INGESTED'
   and f.as_of_date between today-29 and least(a.anchor_date,today)
   and f.assessment_value>0 and f.assessment_value<'Infinity'::numeric
 order by f.as_of_date,f.created_at desc,f.fact_id desc
), gasoline_history as (
 select p.k, count(s.as_of_date) as n,
   jsonb_agg(to_char(s.as_of_date,'DD.MM') order by s.as_of_date) dates,
   jsonb_agg(s.assessment_value+case when p.k='AI95' then 40 else 0 end order by s.as_of_date) vals,
   jsonb_agg(s.as_of_date order by s.as_of_date) observed,
   jsonb_agg(0 order by s.as_of_date) segments
 from products p join grants g on g.product=p.published_product cross join anchor a
 join gasoline_source s on true
 where p.k in ('AI92','AI95') and g.grant_date=a.anchor_date and g.freshness in ('CURRENT','STALE_SOURCE')
   and g.raw_exposed='false' and g.display_semantics='FACT_MTD_FORWARD'
   and g.grade_diff=case when p.k='AI95' then '40' else '0' end
   and (p.k='AI92' or a.canonical_json#>>'{products,AI95,calculationRule}'='AI92+40')
 group by p.k
), gas_checked as (
 select h.k,h.dates,h.vals,h.observed,h.segments,h.n, jsonb_build_object(
 'version','RONA_MARKET_OBSERVED_DAILY_V1','granularity','OBSERVATION_DATE','sourceFamily','PLATTS','sourceStatus','CONFIRMED',
 'noInterpolation',true,'notMonthlyMaturityCurve',true,'observationCount',h.n,'observedDates',h.observed,'segmentIds',h.segments,
 'status',case when h.n=1 then 'SINGLE_CONFIRMED_OBSERVATION' else 'VERIFIED_DAILY_OBSERVATIONS' end,
 'sourceGap',true) monitor
 from gasoline_history h cross join anchor a
 where h.n>0 and h.dates=a.canonical_json#>array['products',h.k,'dates'] and h.vals=a.canonical_json#>array['products',h.k,'values']
), other_daily as (
 -- LPG permission is independent of CURRENT PetroMarket spot publication;
 -- NONE of that regional/raw public_chart is copied. Only existing confirmed
 -- Platts daily monitor, same as the existing Client projection.
 select p.k,portal_private.market_intelligence_daily_monitor_v1(p.source_product,a.anchor_date) j
 from products p join grants g on g.product=p.published_product cross join anchor a
 where p.k in ('DT','LPG')
), other_checked as (
 select k,j->'dates' dates,j->'values' vals,j->'observedDates' observed,j->'segmentIds' segments,
 jsonb_array_length(j->'dates') n,
 jsonb_build_object('version',j->'version','granularity',j->'granularity','sourceFamily',j->'sourceFamily',
 'sourceStatus',j->'sourceStatus','noInterpolation',true,'notMonthlyMaturityCurve',true,
 'observationCount',j->'observationCount','observedDates',j->'observedDates','segmentIds',j->'segmentIds',
 'status',j->'status','sourceGap',j->'sourceGap','deliveryMonth',j->'deliveryMonth') monitor
 from other_daily cross join cfg cross join anchor a
 where j->>'version'='RONA_MARKET_OBSERVED_DAILY_V1' and j->>'granularity'='OBSERVATION_DATE'
   and j->>'sourceFamily'='PLATTS' and j->>'sourceStatus'='CONFIRMED'
   and j->>'noInterpolation'='true' and j->>'notMonthlyMaturityCurve'='true'
   and j->>'status' in ('VERIFIED_DAILY_OBSERVATIONS','SINGLE_CONFIRMED_OBSERVATION')
   and jsonb_typeof(j->'dates')='array' and jsonb_typeof(j->'values')='array'
   and jsonb_typeof(j->'observedDates')='array' and jsonb_typeof(j->'segmentIds')='array'
   and jsonb_array_length(j->'dates') between 1 and 30
   and jsonb_array_length(j->'dates')=jsonb_array_length(j->'values')
   and jsonb_array_length(j->'dates')=jsonb_array_length(j->'observedDates')
   and jsonb_array_length(j->'dates')=jsonb_array_length(j->'segmentIds')
   and j->'observationCount'=to_jsonb(jsonb_array_length(j->'dates'))
   and (k<>'LPG' or j->>'deliveryMonth'=to_char(a.anchor_date,'YYYY-MM'))
   and not exists(select 1 from jsonb_array_elements_text(j->'observedDates') with ordinality x(d,i)
     where x.d !~ '^\d{4}-\d{2}-\d{2}$' or x.d<to_char(today-29,'YYYY-MM-DD') or x.d>to_char(today,'YYYY-MM-DD')
       or j->'dates'->>((x.i-1)::int)<>substring(x.d,9,2)||'.'||substring(x.d,6,2)
       or (x.i>1 and x.d<=j->'observedDates'->>((x.i-2)::int)))
   and not exists(select 1 from jsonb_array_elements(j->'values') v where jsonb_typeof(v)<>'number' or v<='0'::jsonb)
), histories as (
 select k,dates,vals,observed,segments,monitor from gas_checked
 union all
 select k,dates,vals,observed,segments,monitor from other_checked
), model_rows as (
 select distinct on(fs.product) fs.product,fs.target_month,fs.snapshot_date,
   fs.low_usd_t,fs.base_usd_t,fs.high_usd_t,fs.forward_implied_usd_t
 from portal_private.market_intelligence_forecast_snapshots fs
 join portal_private.market_intelligence_source_documents sd on sd.source_ref=fs.source_ref and sd.source_date=fs.snapshot_date
  and sd.source_family='PLATTS' and sd.processing_state='INGESTED' and sd.data_status='CONFIRMED'
 where fs.product in ('АИ-92','АИ-95','ДТ','СУГ') and fs.model_version='RONA_FULL_PLATTS_CURVE_V1'
  and fs.data_status='INDICATIVE' and fs.metadata->>'contract'='RONA_ANALYTICS_FULL_PLATTS_CURVE_V1'
 order by fs.product,fs.target_month desc,fs.created_at desc
), model_fresh as (
 select p.k,jsonb_build_object('month',to_char(m.target_month,'YYYY-MM'),'low',m.low_usd_t,'base',m.base_usd_t,
 'high',m.high_usd_t,'forward',m.forward_implied_usd_t,'sourceAsOf',m.snapshot_date,'sourceRef','PLATTS_CONFIRMED_PUBLISHED_MODEL',
 'kind','INDICATIVE_SCENARIO_RANGE') forecast
 from products p join grants g on g.product=p.published_product join model_rows m on m.product=p.source_product
 cross join cfg cross join anchor a
 where m.target_month>date_trunc('month',a.anchor_date)::date
  and a.anchor_date-m.snapshot_date between 0 and 4 and today-m.snapshot_date between 0 and 6
  and m.low_usd_t>0 and m.low_usd_t<=m.base_usd_t and m.base_usd_t<=m.high_usd_t and m.high_usd_t<'Infinity'::numeric
  and m.forward_implied_usd_t>0 and m.forward_implied_usd_t<'Infinity'::numeric
), dated_forwards as (
 -- Only scalar FORWARD already published in FACT-MTD-FORWARD item, verified
 -- against its actual confirmed Platts lineage. No PetroMarket LPG chart used.
 select p.k,jsonb_build_object('month',to_char(f.delivery_month,'YYYY-MM'),'forward',g.forecast_value,
 'asOf',f.as_of_date,'kind','DATED_PUBLISHED_FORWARD','historical',g.freshness is distinct from 'CURRENT') forward_observed
 from products p join grants g on g.product=p.published_product
 join portal_private.market_intelligence_facts f on f.fact_id=g.forward_fact_id
 join portal_private.market_intelligence_source_documents sd on sd.source_doc_id=f.source_doc_id
 cross join cfg
 where p.k in ('AI92','AI95','DT') and g.raw_exposed='false' and g.display_semantics='FACT_MTD_FORWARD'
  and g.chart->>'chart_semantics'='CURRENT_FACT_MTD_FORWARD' and g.chart->>'unit'='USD/т'
  and g.chart#>>'{labels,2}'='FORWARD '||to_char(f.delivery_month,'MM.YYYY')
  and g.chart->>'target_month'=to_char(f.delivery_month,'YYYY-MM')
  and g.chart#>'{values,2}'=to_jsonb(g.forecast_value) and g.forward_as_of=to_char(f.as_of_date,'YYYY-MM-DD')
  and f.product=p.source_product and f.market_family='FINANCIAL_FORWARD' and f.value_type='FORWARD'
  and f.currency='USD' and f.unit='USD/т' and f.as_of_date between today-29 and today
  and g.forecast_value>0 and g.forecast_value<'Infinity'::numeric
  and sd.source_family='PLATTS' and sd.data_status='CONFIRMED' and sd.processing_state='INGESTED'
  and ((p.k='AI92' and g.grade_diff='0' and f.data_status='CONFIRMED' and f.quality_status='CONFIRMED' and g.forecast_value=f.assessment_value)
   or (p.k='AI95' and g.grade_diff='40' and f.data_status='CONFIRMED' and f.quality_status='CONFIRMED' and g.forecast_value=f.assessment_value+40)
   or (p.k='DT' and g.grade_diff='0' and f.data_status='CALCULATED' and f.quality_status='CALCULATED' and f.index_name='Composite ULSD 10 ppmS FOB ARA + CIF NWE Cargo Financial' and g.forecast_value=f.assessment_value and g.forecast_value=f.calc_value))
), output as (
 select p.k,jsonb_build_object('dates',coalesce(h.dates,'[]'::jsonb),'values',coalesce(h.vals,'[]'::jsonb),
  'basis',case when h.k is not null then p.series_kind else '' end,'historyOnly',g.freshness is distinct from 'CURRENT',
  'spotFreshness',coalesce(g.freshness,'UNAVAILABLE'),'dailyMonitor',h.monitor,
  'forecast',m.forecast,'datedForward',f.forward_observed,
  'calculationRule',case when p.k='AI95' and h.k is not null then 'AI92+40' end) value
 from products p left join grants g on g.product=p.published_product
 left join histories h on h.k=p.k left join model_fresh m on m.k=p.k left join dated_forwards f on f.k=p.k
)
select jsonb_build_object('version','RONA_AGENT_ANALYTICS_CANONICAL_DAILY_V1','projection','AGENT_PUBLISHED_MARKET_ONLY_V2',
 'latestTradeDate',case when exists(select 1 from histories) or exists(select 1 from model_fresh) or exists(select 1 from dated_forwards) then (select anchor_date from anchor) else null end,'products',(select jsonb_object_agg(k,value) from output))
$fn$;
revoke all on function portal_private.agent_published_market_projection_v1() from public, anon, authenticated;
create or replace function public.owner_agent_market_analytics_v1()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,portal_private,auth as $fn$
begin
 if auth.uid() is null then raise insufficient_privilege using message='PORTAL_ACCESS_DENIED'; end if;
 perform portal_private.owner_r1_actor('AGENT');
 return portal_private.agent_published_market_projection_v1();
end
$fn$;
revoke all on function public.owner_agent_market_analytics_v1() from public, anon, authenticated;
grant execute on function public.owner_agent_market_analytics_v1() to authenticated;
