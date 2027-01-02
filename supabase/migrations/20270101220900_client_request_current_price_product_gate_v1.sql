begin;
-- New requests may concern only an exact product in the latest CLIENT price
-- publication, current on the canonical Bishkek business date. Alternative
-- transport/basis/payment still use their independent existing authorization.
-- No catalogue or publication row is changed, and historical receipt replay
-- and existing request responses remain intact.
create function portal_private.client_request_current_price_products_v1() returns jsonb
language sql stable security definer set search_path=pg_catalog,portal_private as $f$
 select coalesce(jsonb_agg(q.product order by q.product collate "C"),'[]'::jsonb) from (
  select distinct e->>'product' product
  from jsonb_array_elements(portal_private.formula_price_published_sales_v1('CLIENT')->'items') e
  where e->>'availability'='CURRENT' and jsonb_typeof(e->'product')='string' and nullif(btrim(e->>'product'),'') is not null
 ) q
$f$;
revoke all on function portal_private.client_request_current_price_products_v1() from public,anon,authenticated,service_role;
create function portal_private.assert_client_request_current_price_product_v1(p_product text) returns void
language plpgsql stable security definer set search_path=pg_catalog,portal_private as $f$
begin
 if p_product is null or not coalesce(portal_private.client_request_current_price_products_v1() ? p_product,false) then raise exception 'ALTERNATIVE_PRODUCT_ABSENT_FROM_CURRENT_PRICE';end if;
end $f$;
revoke all on function portal_private.assert_client_request_current_price_product_v1(text) from public,anon,authenticated,service_role;
-- All new alternative previews and atomic inserts pass through this snapshot;
-- submit already holds the exact publication advisory lock before snapshot.
-- Explicit custom input is no longer a new-form mode. Existing historical
-- snapshots and receipts are not rewritten or revalidated at read time.
do $f$ declare src text;anchor text;begin
 select pg_get_functiondef('portal_private.client_alternative_inquiry_snapshot_v1(jsonb,boolean)'::regprocedure) into src;
 anchor:=' if b->>''productMode''=''CATALOGUED_PRODUCT_INDIVIDUAL_RAIL_LOAD'' then';
 if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'CURRENT_PRICE_ALTERNATIVE_SOURCE_CONFLICT';end if;
 execute replace(src,anchor,$gate$ if b->>'productMode'='CUSTOM_PRODUCT_UNVERIFIED' then raise exception 'ALTERNATIVE_CUSTOM_PRODUCT_CREATION_DISABLED';end if;
 perform portal_private.assert_client_request_current_price_product_v1(b->>'product');
$gate$||anchor);
 select pg_get_functiondef('portal_private.client_custom_product_inquiry_snapshot_v1(jsonb,boolean)'::regprocedure) into src;
 anchor:='begin'||E'\n if jsonb_typeof(b)';
 if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'CURRENT_PRICE_CUSTOM_SOURCE_CONFLICT';end if;
 execute replace(src,anchor,'begin'||E'\n raise exception ''ALTERNATIVE_CUSTOM_PRODUCT_CREATION_DISABLED'';\n if jsonb_typeof(b)');
 select pg_get_functiondef('portal_private.client_individual_rail_load_inquiry_snapshot_v1(jsonb,boolean)'::regprocedure) into src;
 anchor:=' own:=nullif(b->''clientProposedPrice'',''null''::jsonb);';
 if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'CURRENT_PRICE_INDIVIDUAL_SOURCE_CONFLICT';end if;
 execute replace(src,anchor,' perform portal_private.assert_client_request_current_price_product_v1(product);'||E'\n'||anchor);
 -- Old Edge reads this exact legacy capability shape during phased rollout.
 -- No old tab outage. New wrapper below tightens the eligibility booleans.
 select pg_get_functiondef('portal_private.client_request_capabilities_v1(uuid,uuid,uuid,uuid,uuid,text,text)'::regprocedure) into src;
 anchor:='''customProductPreview'',enabled and s.version_id is not null,''customProductSubmit'',enabled and s.version_id is not null';
 if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'CURRENT_PRICE_CAPABILITY_SOURCE_CONFLICT';end if;
 execute replace(src,anchor,'''customProductPreview'',false,''customProductSubmit'',false');
end $f$;
-- Exact scoped old capability remains the authority for access and catalogue.
-- The enriched gateway adds an explicit current-price product set, never a
-- price value or private approval metadata. No grants to app roles.
create function portal_private.client_request_capabilities_current_prices_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_effective uuid,p_imp uuid,p_client text,p_contract text) returns jsonb
language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $f$
declare v jsonb; products jsonb:='[]';a jsonb; alternative boolean:=false;individual boolean:=false;
begin
 v:=portal_private.client_request_capabilities_v1(p_actor,p_auth,p_sid,p_effective,p_imp,p_client,p_contract);
 if v->>'enabled'='true' then
  -- Same ordering as intake: Operations policy locks, publication lock,
  -- then refreshed scope and capability. Never mix old/new publications.
  perform pg_advisory_xact_lock(hashtextextended('RONA_FORMULA_PRICE_PUBLICATION_V1',0));
  v:=portal_private.client_request_capabilities_v1(p_actor,p_auth,p_sid,p_effective,p_imp,p_client,p_contract);
  if v->>'enabled'='true' then products:=portal_private.client_request_current_price_products_v1();end if;
 end if;
 a:=v->'actions';
 if v->>'enabled'='true' then
  alternative:=exists(select 1 from jsonb_array_elements((v->'products')||(v->'publishedProducts')) p where products ? (p->>'productKey'));
  individual:=exists(select 1 from jsonb_array_elements(v->'products') p where p->>'productClass'='OILS' and p->'transports' ? 'RAIL' and products ? (p->>'productKey'));
 end if;
 a:=(a-'individualRailLoadPreview'-'individualRailLoadSubmit')||jsonb_build_object('alternativePreview',alternative,'alternativeSubmit',alternative,'customProductPreview',false,'customProductSubmit',false);
 if individual then a:=a||jsonb_build_object('individualRailLoadPreview',true,'individualRailLoadSubmit',true);end if;
 return v||jsonb_build_object('actions',a,'currentPriceProducts',products);
end $f$;
revoke all on function portal_private.client_request_capabilities_current_prices_v1(uuid,uuid,uuid,uuid,uuid,text,text) from public,anon,authenticated,service_role;
commit;
