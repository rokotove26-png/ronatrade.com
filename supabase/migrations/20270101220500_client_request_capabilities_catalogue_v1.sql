begin;
-- Explicit owner-approved inquiry products/transports belong to the same
-- immutable planning version. Existing class mapping alone is not permission
-- to offer every transport. No rows are seeded or retroactively authorized.
alter table portal_private.client_vehicle_planning_source_v1 add column alternative_transports jsonb not null default '{}'::jsonb;
create function portal_private.client_request_catalogue_validate_v1() returns trigger language plpgsql set search_path=pg_catalog,portal_private as $f$
declare p record;
begin
 if jsonb_typeof(new.alternative_transports) is distinct from 'object' then raise exception 'REQUEST_CATALOGUE_INVALID';end if;
 for p in select * from jsonb_each(new.alternative_transports) loop
  if not(new.product_classes ? p.key) or p.key<>btrim(p.key) or p.key~'[[:cntrl:]]' or jsonb_typeof(p.value) is distinct from 'array' or jsonb_array_length(p.value) not between 1 and 2 then raise exception 'REQUEST_CATALOGUE_INVALID';end if;
  if exists(select 1 from jsonb_array_elements(p.value) t where jsonb_typeof(t)<>'string' or t#>>'{}' not in ('RAIL','ROAD')) or (select count(distinct t) from jsonb_array_elements(p.value)t)<>jsonb_array_length(p.value) or (new.product_classes->>p.key='OILS' and p.value ? 'RAIL') then raise exception 'REQUEST_CATALOGUE_TRANSPORT_INVALID';end if;
 end loop;
 return new;
end $f$;
revoke all on function portal_private.client_request_catalogue_validate_v1() from public,anon,authenticated,service_role;
create trigger client_request_catalogue_validate_v1 before insert on portal_private.client_vehicle_planning_source_v1 for each row execute function portal_private.client_request_catalogue_validate_v1();

-- The exact active immutable planning version defines available product keys.
-- No display aliases or arbitrary marketing catalog; capability is planning
-- readiness, not a quotation or resource availability.
create function portal_private.client_request_product_transport_ready_v1(s portal_private.client_vehicle_planning_source_v1,p_product text,p_transport text) returns boolean language plpgsql stable security definer set search_path=pg_catalog,portal_private as $f$
declare cl text;
begin
 if s.version_id is null or p_product is null or p_transport not in ('RAIL','ROAD') then return false;end if;
 cl:=s.product_classes->>p_product;if cl is null or cl not in ('GASOLINE','DIESEL','LPG','OILS') then return false;end if;
 if p_transport='RAIL' then return cl<>'OILS' and coalesce((s.rail_norms->>cl)::numeric>0,false);end if;
 if cl='OILS' then return coalesce(s.road_oils_norm>0,false);end if;
 return exists(select 1 from portal_private.road_planning_norm_v1 q where q.product_class=cl and q.approved_at<=now() and nullif(btrim(q.authority_reference),'') is not null and q.tonnes_per_vehicle>0);
end $f$;
revoke all on function portal_private.client_request_product_transport_ready_v1(portal_private.client_vehicle_planning_source_v1,text,text) from public,anon,authenticated,service_role;
create function portal_private.assert_client_request_catalogue_transport_v1(p_product text,p_transport text) returns void language plpgsql stable security definer set search_path=pg_catalog,portal_private as $f$
declare s portal_private.client_vehicle_planning_source_v1%rowtype;
begin
 select * into s from portal_private.client_vehicle_planning_source_v1 where effective_at<=now() and approved_at<=now() order by effective_at desc limit 1;
 if not found or p_product is null or p_transport is null or not coalesce(s.alternative_transports->p_product ? p_transport,false) or not portal_private.client_request_product_transport_ready_v1(s,p_product,p_transport) then raise exception 'ALTERNATIVE_CATALOGUE_TRANSPORT_DENIED';end if;
end $f$;
revoke all on function portal_private.assert_client_request_catalogue_transport_v1(text,text) from public,anon,authenticated,service_role;
-- Preserve exact existing function identity and ACL. New previews/ingress are
-- policy checked for changed scope. Exact current published same-scope payment/own
-- price request already has published authority. Durable replay unchanged.
do $f$ declare src text;anchor text:=' if same_scope and transport=''RAIL'' then minwagons:=(sale->>''minimumWagons'')::integer;end if;';begin
 select pg_get_functiondef('portal_private.client_alternative_inquiry_snapshot_v1(jsonb,boolean)'::regprocedure) into src;
 if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'REQUEST_CATALOGUE_PATCH_SOURCE_CONFLICT';end if;
 execute replace(src,anchor,E' if not same_scope then perform portal_private.assert_client_request_catalogue_transport_v1(product,transport);end if;\n'||anchor);
 -- New entered own price only. Numeric tenths; no rounding.
 select pg_get_functiondef('portal_private.client_alternative_inquiry_snapshot_v1(jsonb,boolean)'::regprocedure) into src;
 anchor:=' if period is not null and (jsonb_typeof(period)';
 if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'REQUEST_FIXED_PRICE_PATCH_SOURCE_CONFLICT';end if;
 execute replace(src,anchor,$own$ if own is not null and mod((own->>'value')::numeric,0.1)<>0 then raise exception 'ALTERNATIVE_FIXED_PRICE_PRECISION';end if;
$own$||anchor);
end $f$;

-- Only unchanged exact published FIXED amounts may retain more precision.
-- Changed/New FIXED input requires numeric tenths; no back-rounding or change
-- to archived publication, formula premium, quotes or cent/t deferral.
create function portal_private.client_request_exact_original_published_fixed_v1(o jsonb,p jsonb) returns boolean language sql stable security definer set search_path=pg_catalog,portal_private as $f$
 select coalesce(o->>'applicableReference'='true' and p=o#>'{terms,price}' and p->>'kind'='FIXED' and exists(
  select 1 from portal_private.formula_price_publications_v1 pub cross join lateral jsonb_array_elements(pub.items) e
  where pub.publication_revision=(o->>'publicationRevision')::bigint and pub.fingerprint=o->>'publicationFingerprint'
  and portal_private.client_published_offer_sha_v1(portal_private.formula_price_sale_projection_v1(e))=o->>'saleSha256'
  and e->'formula'='null'::jsonb and portal_private.client_request_sale_price_v1(portal_private.formula_price_sale_projection_v1(e))=p
 ),false)
$f$;
revoke all on function portal_private.client_request_exact_original_published_fixed_v1(jsonb,jsonb) from public,anon,authenticated,service_role;
do $f$ declare src text;anchor text:=' if p->>''currency''<>''USD''';begin
 select pg_get_functiondef('portal_private.client_request_proposed_terms_v1(jsonb,jsonb,jsonb)'::regprocedure) into src;
 if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'REQUEST_FIXED_COUNTER_PATCH_SOURCE_CONFLICT';end if;
 execute replace(src,anchor,$guard$ if p->>'kind'='FIXED' and mod((p->>'unitPrice')::numeric,0.1)<>0 and not portal_private.client_request_exact_original_published_fixed_v1(o,p) then raise exception 'REQUEST_RESPONSE_FIXED_PRICE_PRECISION';end if;
$guard$||anchor);
end $f$;

create function portal_private.client_request_capabilities_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_effective uuid,p_imp uuid,p_client text,p_contract text) returns jsonb language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $f$
declare scope record; s portal_private.client_vehicle_planning_source_v1%rowtype;pub portal_private.formula_price_publications_v1%rowtype;enabled boolean:=false;current_sale boolean:=false;approved_catalogue boolean:=false;official_rail boolean:=false;rate_policy boolean:=false;products jsonb:='[]';published_products jsonb:='[]';rail_sha text;online boolean;err text;
begin
 if p_client is null or p_client<>btrim(p_client) or length(p_client) not between 1 and 80 or p_contract is null or p_contract<>btrim(p_contract) or length(p_contract) not between 1 and 120 then raise exception 'REQUEST_CAPABILITIES_SCOPE_DENIED';end if;
 select * into strict scope from portal_private.client_published_offer_scope_v1(p_actor,p_auth,p_sid,p_effective,p_imp,p_client,p_contract);
 if exists(select 1 from portal_private.client_published_offer_request_policy_v1 where singleton and client_published_offer_request_policy_v1.enabled and nullif(btrim(approval_reference),'') is not null) then
  online:=not portal_private.risk_monitor_company_suspended_v1(scope.client_key);
  if online is true then
   begin perform portal_private.application_operations_authority_v2();enabled:=true;
   exception when raise_exception then get stacked diagnostics err=MESSAGE_TEXT;if err not in ('APPLICATION_BUSINESS_POLICY_NOT_ACTIVE','APPLICATION_OPERATIONS_AUTHORITY_UNAVAILABLE','APPLICATION_NUMBERING_DELEGATION_NOT_APPROVED','APPLICATION_NUMBERING_EXECUTOR_NOT_BOUND','APPLICATION_NUMBERING_POLICY_MISSING') then raise;end if;enabled:=false;end;
  end if;
 end if;
 if enabled then
  -- Scope recheck after acquiring Operations policy locks. Do not retain
  -- catalogue following expiry, role switch or suspended cooperation.
  perform 1 from portal_private.client_published_offer_scope_v1(p_actor,p_auth,p_sid,p_effective,p_imp,p_client,p_contract);
  if not found or portal_private.risk_monitor_company_suspended_v1(scope.client_key) is distinct from false then enabled:=false;end if;
 end if;
 if enabled then
  select * into s from portal_private.client_vehicle_planning_source_v1 where effective_at<=now() and approved_at<=now() order by effective_at desc limit 1;
  if found then
   select coalesce(jsonb_agg(jsonb_build_object('productKey',q.product,'label',q.product,'productClass',s.product_classes->>q.product,'transports',q.transports) order by q.product collate "C"),'[]'::jsonb) into products from (
    select p.key product,jsonb_agg(t.val order by t.n) transports from jsonb_each(s.alternative_transports)p cross join lateral jsonb_array_elements_text(p.value) with ordinality t(val,n) where portal_private.client_request_product_transport_ready_v1(s,p.key,t.val) group by p.key
   )q;
   approved_catalogue:=jsonb_array_length(products)>0;
   select * into pub from portal_private.formula_price_publications_v1 order by publication_revision desc limit 1;
   if found and 'CLIENT'=any(pub.audience) then
    select coalesce(jsonb_agg(jsonb_build_object('productKey',q.product,'label',q.product,'productClass',s.product_classes->>q.product,'transports',jsonb_build_array('RAIL')) order by q.product collate "C"),'[]'::jsonb) into published_products from (select distinct e->>'product' product from jsonb_array_elements(pub.items)e where e->>'transport'='RAIL' and e->>'unit'='TONNE' and e->>'currency'='USD' and (e->>'validFrom')::date<=(now() at time zone 'Asia/Bishkek')::date and (e->>'validTo')::date>=(now() at time zone 'Asia/Bishkek')::date and portal_private.client_request_product_transport_ready_v1(s,e->>'product','RAIL'))q;
    current_sale:=jsonb_array_length(published_products)>0;
   end if;
  end if;
  select r.source_sha256 into rail_sha from (select version_id,source_sha256 from portal_private.client_request_rail_source_v1 where approved_at<=now() and effective_at<=now() order by effective_at desc limit 1) r where exists(select 1 from portal_private.client_request_rail_station_v1 st where st.version_id=r.version_id);official_rail:=rail_sha is not null;
  rate_policy:=exists(select 1 from (select day_count_basis from portal_private.client_request_deferral_policy_v1 where approved_at<=now() and effective_at<=now() order by effective_at desc limit 1)r where day_count_basis is not null);
 end if;
 return jsonb_build_object('source','RONA_REQUEST_CAPABILITIES_V1','enabled',enabled,'actions',jsonb_build_object('publishedPreview',enabled and current_sale,'publishedSubmit',enabled and current_sale,'alternativePreview',enabled and (approved_catalogue or current_sale),'alternativeSubmit',enabled and (approved_catalogue or current_sale),'directClientCounterResponse',enabled and p_imp is null),'sources',jsonb_build_object('currentPublishedOffer',current_sale,'planningCatalogue',approved_catalogue,'officialRailDirectory',official_rail,'noOptionDeferralPolicy',rate_policy),'products',products,'publishedProducts',published_products,'officialRailSourceSha256',rail_sha,'publishedAt',case when current_sale then pub.published_at end);
exception when no_data_found or too_many_rows then raise exception 'REQUEST_CAPABILITIES_SCOPE_DENIED';
end $f$;
revoke all on function portal_private.client_request_capabilities_v1(uuid,uuid,uuid,uuid,uuid,text,text) from public,anon,authenticated,service_role;
commit;
