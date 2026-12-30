begin;
-- Separate owner-approved technical marker, only version/time, no new grants.
alter table public.rona_admin_operations_invalidation_v1 drop constraint rona_admin_operations_invalidation_v1_domain_check;
alter table public.rona_admin_operations_invalidation_v1 add constraint rona_admin_operations_invalidation_v1_domain_check check(domain in ('OPERATIONS','DEALS','DOCUMENTS','FINANCE','RAIL','REGISTRY','PRICES','PRICE_PUBLICATIONS','PRICE_PUBLICATION_ASSETS'));
insert into public.rona_admin_operations_invalidation_v1(domain,version,updated_at) values('PRICE_PUBLICATION_ASSETS',1,clock_timestamp()) on conflict(domain) do nothing;
-- Exact owner-authorized and reviewed public-facing quality PDF eligibility.
-- No role grants, document cache mutation, price publication or seed data.
create table portal_private.formula_price_passport_role_review_v1(
 draft_id uuid not null references portal_private.formula_price_drafts_v1(draft_id) on delete restrict,
 registry_version_id uuid not null references portal_private.assistant_document_versions_v1(id) on delete restrict,
 draft_identity_hash text not null check(draft_identity_hash~'^[a-f0-9]{64}$'),
 sha256 text not null check(sha256~'^[a-f0-9]{64}$'),
 approval_reference text not null check(length(approval_reference) between 1 and 500),
 content_review text not null check(content_review='NO_PRIVATE_PROCUREMENT_FIELDS'),
 reviewed_at timestamptz not null default clock_timestamp(),
 actor_database_role text not null default current_user,
 primary key(draft_id,registry_version_id,draft_identity_hash,sha256)
);
alter table portal_private.formula_price_passport_role_review_v1 enable row level security;
revoke all on portal_private.formula_price_passport_role_review_v1 from public,anon,authenticated,service_role;
-- Supervised DB-owner only. The operator independently verifies exact bytes,
-- including all original annexes and metadata, and the explicit owner direction.
create function portal_private.formula_price_passport_role_approve_v1(p_draft uuid,p_version uuid,p_sha text,p_approval_reference text,p_confirm boolean)
returns boolean language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $fn$
declare b portal_private.formula_price_passport_v1%rowtype;
begin
 if p_draft is null or p_version is null or p_sha is null or p_sha!~'^[a-f0-9]{64}$' or p_confirm is distinct from true or p_approval_reference is null or p_approval_reference<>btrim(p_approval_reference) or length(p_approval_reference) not between 1 and 500 or p_approval_reference~'[[:cntrl:]]' then raise exception 'INVALID_PASSPORT_ROLE_APPROVAL';end if;
 perform pg_advisory_xact_lock(hashtextextended('FORMULA_PRICE_PASSPORT_V1:'||p_draft::text,0));
 select * into b from portal_private.formula_price_passport_v1 where draft_id=p_draft for share;
 if not found or b.registry_version_id is distinct from p_version or b.sha256 is distinct from p_sha or not b.ready or not portal_private.formula_price_passport_binding_current_v1(p_draft) or octet_length(b.pdf)<>b.expected_bytes or substring(b.pdf from 1 for 5)<>convert_to('%PDF-','UTF8') or encode(sha256(b.pdf),'hex')<>b.sha256 then raise exception 'QUALITY_PASSPORT_NOT_CURRENT';end if;
 insert into portal_private.formula_price_passport_role_review_v1(draft_id,registry_version_id,draft_identity_hash,sha256,approval_reference,content_review) values(b.draft_id,b.registry_version_id,b.draft_identity_hash,b.sha256,p_approval_reference,'NO_PRIVATE_PROCUREMENT_FIELDS') on conflict do nothing;
 return true;
end $fn$;
revoke all on function portal_private.formula_price_passport_role_approve_v1(uuid,uuid,text,text,boolean) from public,anon,authenticated,service_role;

-- Exact match to the currently published selling row (not a caller's arbitrary
-- draft or document identifier). Ambiguous identical bindings fail closed.
create function portal_private.formula_price_role_passport_candidate_v1(p_offer jsonb)
returns table(draft_id uuid,sha text) language sql stable security definer set search_path=pg_catalog,portal_private as $fn$
 with candidates as materialized(
 select b.draft_id,b.sha256 from portal_private.formula_price_drafts_v1 d join portal_private.formula_price_passport_v1 b on b.draft_id=d.draft_id
 join portal_private.formula_price_passport_role_review_v1 a on a.draft_id=b.draft_id and a.registry_version_id=b.registry_version_id and a.draft_identity_hash=b.draft_identity_hash and a.sha256=b.sha256
 where portal_private.formula_price_sale_projection_v1(d.payload)=p_offer-'availability' and b.ready and octet_length(b.pdf)=b.expected_bytes
 and portal_private.formula_price_passport_binding_current_v1(b.draft_id) limit 2
 ) select c.draft_id,c.sha256 from candidates c where (select count(*) from candidates)=1
$fn$;
revoke all on function portal_private.formula_price_role_passport_candidate_v1(jsonb) from public,anon,authenticated,service_role;
create function portal_private.formula_price_role_passport_key_v1(p_book_at jsonb,p_offer jsonb,p_sha text)
returns text language sql immutable security invoker set search_path=pg_catalog as $fn$
 select encode(sha256(convert_to(jsonb_build_object('type','PUBLISHED_QUALITY_PASSPORT_V1','publishedAt',p_book_at,'offer',p_offer-'availability','sha256',p_sha)::text,'UTF8')),'hex')
$fn$;
revoke all on function portal_private.formula_price_role_passport_key_v1(jsonb,jsonb,text) from public,anon,authenticated,service_role;

-- Version catch-up only (no business rows; role scope checked by Edge in the
-- same statement). No additional public HTTPS or RPC permission needed.
create function portal_private.formula_price_published_versions_v1(p_role text)
returns jsonb language sql stable security definer set search_path=pg_catalog,portal_private as $fn$
 select case when p_role in ('CLIENT','AGENT') then jsonb_build_object('source','FORMULA_PRICE_PUBLISHED_VERSIONS_V1','versions',jsonb_build_object('publications',(select version from public.rona_admin_operations_invalidation_v1 where domain='PRICE_PUBLICATIONS'),'assets',(select version from public.rona_admin_operations_invalidation_v1 where domain='PRICE_PUBLICATION_ASSETS'))) end
$fn$;
revoke all on function portal_private.formula_price_published_versions_v1(text) from public,anon,authenticated,service_role;
-- Computed selling value only from the latest immutable publication. Physical
-- assessment source predicates match the owner monitor exactly; conflicting
-- duplicate assessments excluded. No benchmark values or commercial inputs.
create function portal_private.formula_price_published_monitor_v1(p_role text)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,portal_private as $fn$
declare book jsonb; out_items jsonb; business_date date;
begin
 book:=portal_private.formula_price_published_sales_v1(p_role);if book is null then return null;end if;
 business_date:=(book->>'asOf')::date;
 with exact_quotes as(
  select f.as_of_date,min(f.assessment_value) index_value
  from portal_private.market_intelligence_facts f join portal_private.market_intelligence_source_documents s using(source_doc_id)
  where s.source_family='PLATTS' and s.data_status='CONFIRMED' and f.data_status='CONFIRMED' and f.quality_status='CONFIRMED'
   and f.market_family='GASOLINE' and f.value_type='PHYSICAL' and f.index_name='Gasoline Prem Unleaded 10 ppm' and f.basis='FOB Med (Italy)'
   and f.currency='USD' and f.unit='USD/т' and f.assessment_value is not null and f.assessment_value>0
   and f.as_of_date>=business_date-interval '6 months' and f.as_of_date<=business_date and f.publication_date is not null and f.publication_date<=business_date
   and s.source_date is not null and s.source_date<=business_date
  group by f.as_of_date having count(distinct f.assessment_value)=1
 ), offers as(select x.offer,x.n from jsonb_array_elements(book->'items') with ordinality x(offer,n)), projected as(
  select o.n,jsonb_build_object('offer',o.offer,'monitor',case when o.offer->'formula'='null'::jsonb then
   jsonb_build_object('kind','FIXED_LEVEL','currentValue',o.offer->>'fixedPrice','points','[]'::jsonb)
   when o.offer#>>'{formula,indexCode}'='AAWZA00' and o.offer#>>'{formula,pricingDateBasis}'='SHIPMENT_DATE' then
   jsonb_build_object('kind','FORMULA_HISTORY','currentValue',null,'points',(select coalesce(jsonb_agg(jsonb_build_object('date',q.as_of_date,'value',(q.index_value+(o.offer#>>'{formula,salePremium}')::numeric)::text) order by q.as_of_date),'[]'::jsonb) from exact_quotes q where q.index_value+(o.offer#>>'{formula,salePremium}')::numeric>0))
   else jsonb_build_object('kind','NO_INDEX','currentValue',null,'points','[]'::jsonb) end,
   'passportKey',case when p.sha is null then null else portal_private.formula_price_role_passport_key_v1(book->'publishedAt',o.offer,p.sha) end) item
  from offers o left join lateral portal_private.formula_price_role_passport_candidate_v1(o.offer) p on true
 ) select coalesce(jsonb_agg(item order by n),'[]'::jsonb) into out_items from projected;
 return jsonb_build_object('source','FORMULA_PRICE_PUBLISHED_MONITOR_V1','publishedAt',book->'publishedAt','asOf',book->'asOf','items',out_items,'versions',jsonb_build_object('publications',(select version from public.rona_admin_operations_invalidation_v1 where domain='PRICE_PUBLICATIONS'),'assets',(select version from public.rona_admin_operations_invalidation_v1 where domain='PRICE_PUBLICATION_ASSETS')));
end $fn$;
revoke all on function portal_private.formula_price_published_monitor_v1(text) from public,anon,authenticated,service_role;

create function portal_private.formula_price_published_passport_v1(p_role text,p_key text)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,portal_private as $fn$
declare book jsonb; result jsonb; n integer;
begin
 if p_key is null or p_key!~'^[a-f0-9]{64}$' then return null;end if;
 book:=portal_private.formula_price_published_sales_v1(p_role);if book is null then return null;end if;
 with matched as materialized(
  select p.draft_id,p.sha from jsonb_array_elements(book->'items') o(offer) cross join lateral portal_private.formula_price_role_passport_candidate_v1(o.offer) p
  where portal_private.formula_price_role_passport_key_v1(book->'publishedAt',o.offer,p.sha)=p_key limit 2
 ) select count(*) into n from matched;
 if n<>1 then return null;end if;
 select jsonb_build_object('source','FORMULA_PRICE_PUBLISHED_PASSPORT_V1','bytes64',encode(b.pdf,'base64'),'sha256',b.sha256,'expectedBytes',b.expected_bytes)
 into result from jsonb_array_elements(book->'items') o(offer) cross join lateral portal_private.formula_price_role_passport_candidate_v1(o.offer) p
 join portal_private.formula_price_passport_v1 b on b.draft_id=p.draft_id and b.sha256=p.sha
 where portal_private.formula_price_role_passport_key_v1(book->'publishedAt',o.offer,p.sha)=p_key
 and b.ready and octet_length(b.pdf)=b.expected_bytes and substring(b.pdf from 1 for 5)=convert_to('%PDF-','UTF8') and encode(sha256(b.pdf),'hex')=b.sha256;
 return result;
end $fn$;
revoke all on function portal_private.formula_price_published_passport_v1(text,text) from public,anon,authenticated,service_role;
-- Private comparison baseline. Compare only actual externally visible series
-- or reviewed passport keys, never private draft/market metadata. Reopening UI
-- does not query business data; reconnect may read the two public counters.
create function portal_private.formula_price_assets_hash_v1(p_kind text)
returns text language plpgsql stable security definer set search_path=pg_catalog,portal_private as $fn$
declare book jsonb; vals jsonb;
begin
 if p_kind='MONITOR' then
  book:=portal_private.formula_price_published_monitor_v1('CLIENT');
  select coalesce(jsonb_agg(x.item->'monitor' order by x.n),'[]'::jsonb) into vals from jsonb_array_elements(book->'items') with ordinality x(item,n);
 elsif p_kind='PASSPORT' then
  book:=portal_private.formula_price_published_sales_v1('CLIENT');
  select coalesce(jsonb_agg(case when p.sha is null then null else portal_private.formula_price_role_passport_key_v1(book->'publishedAt',o.offer,p.sha) end order by o.n),'[]'::jsonb) into vals
  from jsonb_array_elements(book->'items') with ordinality o(offer,n) left join lateral portal_private.formula_price_role_passport_candidate_v1(o.offer) p on true;
 else raise exception 'INVALID_PRICE_ASSET_KIND';end if;
 return encode(sha256(convert_to(vals::text,'UTF8')),'hex');
end $fn$;
revoke all on function portal_private.formula_price_assets_hash_v1(text) from public,anon,authenticated,service_role;
create table portal_private.formula_price_assets_state_v1(singleton boolean primary key check(singleton),monitor_hash text not null,passport_hash text not null);
alter table portal_private.formula_price_assets_state_v1 enable row level security;
revoke all on portal_private.formula_price_assets_state_v1 from public,anon,authenticated,service_role;
insert into portal_private.formula_price_assets_state_v1 values(true,portal_private.formula_price_assets_hash_v1('MONITOR'),portal_private.formula_price_assets_hash_v1('PASSPORT'));
create function portal_private.formula_price_assets_refresh_v1(p_kind text)
returns void language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $fn$
declare old portal_private.formula_price_assets_state_v1%rowtype; new_monitor text; new_passport text;
begin
 select * into old from portal_private.formula_price_assets_state_v1 where singleton for update;
 if not found then raise exception 'PRICE_ASSET_MARKER_UNAVAILABLE';end if;
 new_monitor:=case when p_kind in ('MONITOR','BOOK') then portal_private.formula_price_assets_hash_v1('MONITOR') else old.monitor_hash end;
 new_passport:=case when p_kind in ('PASSPORT','BOOK') then portal_private.formula_price_assets_hash_v1('PASSPORT') else old.passport_hash end;
 if (new_monitor,new_passport) is distinct from (old.monitor_hash,old.passport_hash) then
  update portal_private.formula_price_assets_state_v1 set monitor_hash=new_monitor,passport_hash=new_passport where singleton;
  -- New publication already advances its own public marker atomically.
  if p_kind<>'BOOK' then
   update public.rona_admin_operations_invalidation_v1 set version=version+1,updated_at=clock_timestamp() where domain='PRICE_PUBLICATION_ASSETS';
   if not found then raise exception 'PRICE_ASSET_MARKER_UNAVAILABLE';end if;
  end if;
 end if;
end $fn$;
revoke all on function portal_private.formula_price_assets_refresh_v1(text) from public,anon,authenticated,service_role;
create function portal_private.formula_price_assets_book_event_v1() returns trigger language plpgsql security definer set search_path=pg_catalog,portal_private as $fn$
begin perform portal_private.formula_price_assets_refresh_v1('BOOK');return null;end $fn$;
revoke all on function portal_private.formula_price_assets_book_event_v1() from public,anon,authenticated,service_role;
create trigger formula_price_assets_book_v1 after insert on portal_private.formula_price_publications_v1 for each statement execute function portal_private.formula_price_assets_book_event_v1();

-- Only physical benchmark facts relevant to a published formula may wake
-- role assets. Unrelated market news/forward/estimates never touch the marker.
create function portal_private.formula_price_role_quote_relevant_v1(f portal_private.market_intelligence_facts)
returns boolean language sql stable security definer set search_path=pg_catalog,portal_private as $fn$
 select coalesce(f.market_family='GASOLINE' and f.value_type='PHYSICAL' and f.index_name='Gasoline Prem Unleaded 10 ppm' and f.basis='FOB Med (Italy)' and f.currency='USD' and f.unit='USD/т' and f.as_of_date>=(now() at time zone 'Asia/Bishkek')::date-interval '6 months' and f.as_of_date<=(now() at time zone 'Asia/Bishkek')::date,false)
$fn$;
revoke all on function portal_private.formula_price_role_quote_relevant_v1(portal_private.market_intelligence_facts) from public,anon,authenticated,service_role;
create function portal_private.formula_price_role_formula_present_v1() returns boolean language sql stable security definer set search_path=pg_catalog,portal_private as $fn$
 select exists(select 1 from jsonb_array_elements(portal_private.formula_price_published_sales_v1('CLIENT')->'items') x where x#>>'{formula,indexCode}'='AAWZA00' and x#>>'{formula,pricingDateBasis}'='SHIPMENT_DATE')
$fn$;
revoke all on function portal_private.formula_price_role_formula_present_v1() from public,anon,authenticated,service_role;
create function portal_private.formula_price_role_quote_event_v1() returns trigger language plpgsql security definer set search_path=pg_catalog,portal_private as $fn$
declare relevant boolean:=false;
begin
 if not portal_private.formula_price_role_formula_present_v1() then return null;end if;
 if tg_op in ('INSERT','UPDATE') then select exists(select 1 from new_quotes f where portal_private.formula_price_role_quote_relevant_v1(f)) into relevant;end if;
 if not relevant and tg_op in ('DELETE','UPDATE') then select exists(select 1 from old_quotes f where portal_private.formula_price_role_quote_relevant_v1(f)) into relevant;end if;
 if relevant then perform portal_private.formula_price_assets_refresh_v1('MONITOR');end if;return null;
end $fn$;
revoke all on function portal_private.formula_price_role_quote_event_v1() from public,anon,authenticated,service_role;
create trigger formula_price_role_quote_insert_v1 after insert on portal_private.market_intelligence_facts referencing new table as new_quotes for each statement execute function portal_private.formula_price_role_quote_event_v1();
create trigger formula_price_role_quote_update_v1 after update on portal_private.market_intelligence_facts referencing old table as old_quotes new table as new_quotes for each statement execute function portal_private.formula_price_role_quote_event_v1();
create trigger formula_price_role_quote_delete_v1 after delete on portal_private.market_intelligence_facts referencing old table as old_quotes for each statement execute function portal_private.formula_price_role_quote_event_v1();
create function portal_private.formula_price_role_source_event_v1() returns trigger language plpgsql security definer set search_path=pg_catalog,portal_private as $fn$
begin
 if portal_private.formula_price_role_formula_present_v1() and exists(select 1 from old_documents o join new_documents n using(source_doc_id) join portal_private.market_intelligence_facts f using(source_doc_id) where (o.source_family,o.data_status,o.source_date) is distinct from (n.source_family,n.data_status,n.source_date) and (o.source_family='PLATTS' or n.source_family='PLATTS') and portal_private.formula_price_role_quote_relevant_v1(f)) then perform portal_private.formula_price_assets_refresh_v1('MONITOR');end if;return null;
end $fn$;
revoke all on function portal_private.formula_price_role_source_event_v1() from public,anon,authenticated,service_role;
create trigger formula_price_role_source_update_v1 after update on portal_private.market_intelligence_source_documents referencing old table as old_documents new table as new_documents for each statement execute function portal_private.formula_price_role_source_event_v1();

-- These checks compare only published visible passport keys, not document or
-- draft payloads. Private edits without a changed visible key never signal.
create function portal_private.formula_price_role_passport_event_v1() returns trigger language plpgsql security definer set search_path=pg_catalog,portal_private as $fn$
begin
 if exists(select 1 from portal_private.formula_price_publications_v1) then perform portal_private.formula_price_assets_refresh_v1('PASSPORT');end if;return null;
end $fn$;
revoke all on function portal_private.formula_price_role_passport_event_v1() from public,anon,authenticated,service_role;
create trigger formula_price_role_review_event_v1 after insert or update or delete on portal_private.formula_price_passport_role_review_v1 for each statement execute function portal_private.formula_price_role_passport_event_v1();
create trigger formula_price_role_binding_event_v1 after insert or update or delete on portal_private.formula_price_passport_v1 for each statement execute function portal_private.formula_price_role_passport_event_v1();
create trigger formula_price_role_draft_event_v1 after insert or update or delete on portal_private.formula_price_drafts_v1 for each statement execute function portal_private.formula_price_role_passport_event_v1();
create trigger formula_price_role_registry_event_v1 after insert or update or delete on portal_private.assistant_document_register_v1 for each statement execute function portal_private.formula_price_role_passport_event_v1();
create trigger formula_price_role_versions_event_v1 after insert or update or delete on portal_private.assistant_document_versions_v1 for each statement execute function portal_private.formula_price_role_passport_event_v1();
commit;
