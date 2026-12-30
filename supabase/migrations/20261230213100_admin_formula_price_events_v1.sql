begin;
-- Owner approved only a generic technical marker. Existing public marker
-- schema, read policy, grants and publication membership remain unchanged.
alter table public.rona_admin_operations_invalidation_v1
 drop constraint rona_admin_operations_invalidation_v1_domain_check;
alter table public.rona_admin_operations_invalidation_v1
 add constraint rona_admin_operations_invalidation_v1_domain_check
 check(domain in ('OPERATIONS','DEALS','DOCUMENTS','FINANCE','RAIL','REGISTRY','PRICES'));
insert into public.rona_admin_operations_invalidation_v1(domain,version,updated_at)
 values('PRICES',1,clock_timestamp()) on conflict(domain) do nothing;

create function portal_private.formula_price_event_touch_v1() returns void
language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $fn$
begin
 if current_setting('rona.operations_signal_prices',true)='1' then return;end if;
 perform set_config('rona.operations_signal_prices','1',true);
 update public.rona_admin_operations_invalidation_v1 set version=version+1,updated_at=clock_timestamp() where domain='PRICES';
end $fn$;
revoke all on function portal_private.formula_price_event_touch_v1() from public,anon,authenticated,service_role;

create function portal_private.formula_price_draft_event_v1() returns trigger
language plpgsql security definer set search_path=pg_catalog,portal_private as $fn$
begin
 if tg_op='UPDATE' and (old.draft_id,old.revision,old.payload,old.created_at) is not distinct from
 (new.draft_id,new.revision,new.payload,new.created_at) then return new;end if;
 perform portal_private.formula_price_event_touch_v1();
 return case when tg_op='DELETE' then old else new end;
end $fn$;
revoke all on function portal_private.formula_price_draft_event_v1() from public,anon,authenticated,service_role;
create trigger formula_price_draft_event_v1 after insert or update or delete on portal_private.formula_price_drafts_v1
 for each row execute function portal_private.formula_price_draft_event_v1();

-- Same exact scope as the monitor; no other market/forward/forecast activity
-- wakes the Admin Prices view. Compare the effective distinct date/value
-- projection using statement transition tables, so identical duplicate
-- product rows or a no-op update do not produce a marker.
create function portal_private.formula_price_fact_eligible_v1(f portal_private.market_intelligence_facts,s portal_private.market_intelligence_source_documents)
returns boolean language sql stable security definer set search_path=pg_catalog,portal_private as $fn$
 select coalesce(s.source_family='PLATTS' and s.data_status='CONFIRMED' and f.data_status='CONFIRMED' and f.quality_status='CONFIRMED'
 and f.market_family='GASOLINE' and f.value_type='PHYSICAL' and f.index_name='Gasoline Prem Unleaded 10 ppm' and f.basis='FOB Med (Italy)'
 and f.currency='USD' and f.unit='USD/т' and f.assessment_value>0
 and f.as_of_date>=current_date-interval '6 months' and f.as_of_date<=current_date
 and f.publication_date is not null and f.publication_date<=current_date and s.source_date is not null and s.source_date<=current_date,false)
$fn$;
revoke all on function portal_private.formula_price_fact_eligible_v1(portal_private.market_intelligence_facts,portal_private.market_intelligence_source_documents) from public,anon,authenticated,service_role;

create function portal_private.formula_price_effective_dates_v1(days date[],excluded text[],additional jsonb)
returns jsonb language sql stable security definer set search_path=pg_catalog,portal_private as $fn$
 with candidates as(
 select f.as_of_date,f.assessment_value v from portal_private.market_intelligence_facts f
 join portal_private.market_intelligence_source_documents s using(source_doc_id)
 where f.as_of_date=any(days) and not(f.fact_id=any(excluded)) and portal_private.formula_price_fact_eligible_v1(f,s)
 union all select (v->>'date')::date,(v->>'value')::numeric from jsonb_array_elements(additional) v
 ), grouped as(select as_of_date,min(v) v from candidates group by as_of_date having count(distinct v)=1)
 select coalesce(jsonb_object_agg(as_of_date::text,v),'{}'::jsonb) from grouped
$fn$;
revoke all on function portal_private.formula_price_effective_dates_v1(date[],text[],jsonb) from public,anon,authenticated,service_role;

create function portal_private.formula_price_quote_event_v1() returns trigger
language plpgsql security definer set search_path=pg_catalog,portal_private as $fn$
declare old_days date[]:='{}';new_days date[]:='{}';days date[];excluded text[]:='{}';prior jsonb:='[]';
begin
 if not exists(select 1 from portal_private.formula_price_drafts_v1 where payload#>>'{formula,indexCode}'='AAWZA00') then return null;end if;
 if tg_op in ('INSERT','UPDATE') then
  select coalesce(array_agg(distinct f.as_of_date),'{}') into new_days from new_quotes f join portal_private.market_intelligence_source_documents s using(source_doc_id) where portal_private.formula_price_fact_eligible_v1(f,s);
  select coalesce(array_agg(fact_id),'{}') into excluded from new_quotes;
 end if;
 if tg_op in ('DELETE','UPDATE') then
  select coalesce(array_agg(distinct f.as_of_date),'{}'),coalesce(jsonb_agg(jsonb_build_object('date',f.as_of_date,'value',f.assessment_value)),'[]')
   into old_days,prior from old_quotes f join portal_private.market_intelligence_source_documents s using(source_doc_id) where portal_private.formula_price_fact_eligible_v1(f,s);
 end if;
 days:=old_days||new_days;
 if cardinality(days)>0 and portal_private.formula_price_effective_dates_v1(days,excluded,prior)
 is distinct from portal_private.formula_price_effective_dates_v1(days,'{}','[]') then perform portal_private.formula_price_event_touch_v1();end if;
 return null;
end $fn$;
revoke all on function portal_private.formula_price_quote_event_v1() from public,anon,authenticated,service_role;
create trigger formula_price_quote_insert_v1 after insert on portal_private.market_intelligence_facts referencing new table as new_quotes for each statement execute function portal_private.formula_price_quote_event_v1();
create trigger formula_price_quote_update_v1 after update on portal_private.market_intelligence_facts referencing old table as old_quotes new table as new_quotes for each statement execute function portal_private.formula_price_quote_event_v1();
create trigger formula_price_quote_delete_v1 after delete on portal_private.market_intelligence_facts referencing old table as old_quotes for each statement execute function portal_private.formula_price_quote_event_v1();

-- A source document's confirmation/reclassification also changes authority
-- for existing facts. Ignore unrelated metadata edits and compare effective
-- values rather than the number of source records.
create function portal_private.formula_price_source_event_v1() returns trigger
language plpgsql security definer set search_path=pg_catalog,portal_private as $fn$
declare docs text[];old_days date[];new_days date[];days date[];excluded text[];prior jsonb;
begin
 if not exists(select 1 from portal_private.formula_price_drafts_v1 where payload#>>'{formula,indexCode}'='AAWZA00') then return null;end if;
 select coalesce(array_agg(o.source_doc_id),'{}') into docs from old_documents o join new_documents n using(source_doc_id)
 where (o.source_family,o.data_status,o.source_date) is distinct from (n.source_family,n.data_status,n.source_date);
 if cardinality(docs)=0 then return null;end if;
 select coalesce(array_agg(distinct f.as_of_date),'{}'),coalesce(jsonb_agg(jsonb_build_object('date',f.as_of_date,'value',f.assessment_value)),'[]')
 into old_days,prior from portal_private.market_intelligence_facts f join old_documents s using(source_doc_id)
 where f.source_doc_id=any(docs) and portal_private.formula_price_fact_eligible_v1(f,s);
 select coalesce(array_agg(distinct f.as_of_date),'{}') into new_days from portal_private.market_intelligence_facts f join new_documents s using(source_doc_id)
 where f.source_doc_id=any(docs) and portal_private.formula_price_fact_eligible_v1(f,s);
 select coalesce(array_agg(fact_id),'{}') into excluded from portal_private.market_intelligence_facts where source_doc_id=any(docs);
 days:=old_days||new_days;
 if cardinality(days)>0 and portal_private.formula_price_effective_dates_v1(days,excluded,prior)
 is distinct from portal_private.formula_price_effective_dates_v1(days,'{}','[]') then perform portal_private.formula_price_event_touch_v1();end if;
 return null;
end $fn$;
revoke all on function portal_private.formula_price_source_event_v1() from public,anon,authenticated,service_role;
create trigger formula_price_source_update_v1 after update on portal_private.market_intelligence_source_documents referencing old table as old_documents new table as new_documents for each statement execute function portal_private.formula_price_source_event_v1();
commit;
