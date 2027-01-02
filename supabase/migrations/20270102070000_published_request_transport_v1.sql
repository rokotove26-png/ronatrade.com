begin;
-- Additive exact transport support; old RAIL requests retain their original bytes.
alter table portal_private.client_published_offer_requests_v1 alter column requested_wagons drop not null;
alter table portal_private.client_published_offer_requests_v1 add column requested_vehicles integer;
alter table portal_private.client_published_offer_requests_v1 add constraint published_offer_exact_transport_counts_v1 check (
 ((sale->>'transport'='RAIL' and requested_wagons is not null and requested_wagons>0 and requested_vehicles is null)
 or (sale->>'transport'='ROAD' and requested_wagons is null and requested_vehicles is not null and requested_vehicles>0 and sale->'minimumWagons'='null'::jsonb)) is true);
create function portal_private.client_request_current_price_transport_v1(p_product text,p_transport text)
returns boolean language sql stable security definer set search_path=pg_catalog,portal_private as $$
 select coalesce(p_transport in ('RAIL','ROAD') and exists (
 select 1 from portal_private.formula_price_publications_v1 p cross join lateral jsonb_array_elements(p.items)e
 where p.publication_revision=(select max(publication_revision) from portal_private.formula_price_publications_v1)
 and 'CLIENT'=any(p.audience) and e->>'product'=p_product and e->>'transport'=p_transport
 and e->>'unit'='TONNE' and e->>'currency'='USD'
 and (e->>'validFrom')::date<=(now() at time zone 'Asia/Bishkek')::date
 and (e->>'validTo')::date>=(now() at time zone 'Asia/Bishkek')::date),false)
$$;
revoke all on function portal_private.client_request_current_price_transport_v1(text,text) from public,anon,authenticated,service_role;
do $migration$
declare d text;
begin
 d:=pg_get_functiondef('portal_private.client_submit_published_offer_request_v1(uuid,uuid,uuid,uuid,uuid,jsonb,uuid,uuid)'::regprocedure);
 if position($old$wagons integer;$old$ in d)=0 then raise exception 'PUBLISHED_TRANSPORT_SOURCE_MISMATCH_client_submit_published_offer_request_v1';end if;
 d:=replace(d,$old$wagons integer;$old$,$new$wagons integer; count_key text:=case when p_body#>>'{sale,transport}'='ROAD' then 'vehicleCount' else 'wagonCount' end;$new$);
 if position($old$'quantityTonnes','wagonCount','originalQuantityTonnes'$old$ in d)=0 then raise exception 'PUBLISHED_TRANSPORT_SOURCE_MISMATCH_client_submit_published_offer_request_v1';end if;
 d:=replace(d,$old$'quantityTonnes','wagonCount','originalQuantityTonnes'$old$,$new$'quantityTonnes',count_key,'originalQuantityTonnes'$new$);
 if position($old$p_body->'wagonCount'$old$ in d)=0 then raise exception 'PUBLISHED_TRANSPORT_SOURCE_MISMATCH_client_submit_published_offer_request_v1';end if;
 d:=replace(d,$old$p_body->'wagonCount'$old$,$new$p_body->count_key$new$);
 if position($old$p_body->>'wagonCount'$old$ in d)=0 then raise exception 'PUBLISHED_TRANSPORT_SOURCE_MISMATCH_client_submit_published_offer_request_v1';end if;
 d:=replace(d,$old$p_body->>'wagonCount'$old$,$new$p_body->>count_key$new$);
 if position($old$sale->>'transport'<>'RAIL'$old$ in d)=0 then raise exception 'PUBLISHED_TRANSPORT_SOURCE_MISMATCH_client_submit_published_offer_request_v1';end if;
 d:=replace(d,$old$sale->>'transport'<>'RAIL'$old$,$new$sale->>'transport' not in ('RAIL','ROAD')$new$);
 if position($old$or wagons<(sale->>'minimumWagons')::integer$old$ in d)=0 then raise exception 'PUBLISHED_TRANSPORT_SOURCE_MISMATCH_client_submit_published_offer_request_v1';end if;
 d:=replace(d,$old$or wagons<(sale->>'minimumWagons')::integer$old$,$new$or (sale->>'transport'='RAIL' and wagons<(sale->>'minimumWagons')::integer) or (sale->>'transport'='ROAD' and sale->'minimumWagons' is distinct from 'null'::jsonb)$new$);
 if position($old$requested_tonnes,requested_wagons,original_tonnes$old$ in d)=0 then raise exception 'PUBLISHED_TRANSPORT_SOURCE_MISMATCH_client_submit_published_offer_request_v1';end if;
 d:=replace(d,$old$requested_tonnes,requested_wagons,original_tonnes$old$,$new$requested_tonnes,requested_wagons,requested_vehicles,original_tonnes$new$);
 if position($old$sale,payment,qty,wagons,original_qty$old$ in d)=0 then raise exception 'PUBLISHED_TRANSPORT_SOURCE_MISMATCH_client_submit_published_offer_request_v1';end if;
 d:=replace(d,$old$sale,payment,qty,wagons,original_qty$old$,$new$sale,payment,qty,case when sale->>'transport'='RAIL' then wagons end,case when sale->>'transport'='ROAD' then wagons end,original_qty$new$);
 if position($old$source_submission_state,v)$old$ in d)=0 then raise exception 'PUBLISHED_TRANSPORT_SOURCE_MISMATCH_client_submit_published_offer_request_v1';end if;
 d:=replace(d,$old$source_submission_state,v)$old$,$new$source_submission_state,v,road_destination_address)$new$);
 if position($old$'PUBLISHED_OFFER_REQUEST_V1:'||key,'rail');$old$ in d)=0 then raise exception 'PUBLISHED_TRANSPORT_SOURCE_MISMATCH_client_submit_published_offer_request_v1';end if;
 d:=replace(d,$old$'PUBLISHED_OFFER_REQUEST_V1:'||key,'rail');$old$,$new$'PUBLISHED_OFFER_REQUEST_V1:'||key,lower(sale->>'transport'),case when sale->>'transport'='ROAD' then sale->>'destination' end);$new$);
 execute d;
 d:=pg_get_functiondef('portal_private.client_request_preview_v1(uuid,uuid,uuid,uuid,uuid,text,jsonb)'::regprocedure);
 if position($old$plan jsonb;v jsonb;$old$ in d)=0 then raise exception 'PUBLISHED_TRANSPORT_SOURCE_MISMATCH_client_request_preview_v1';end if;
 d:=replace(d,$old$plan jsonb;v jsonb;$old$,$new$plan jsonb;v jsonb;count_key text:=case when b#>>'{sale,transport}'='ROAD' then 'vehicleCount' else 'wagonCount' end;$new$);
 if position($old$'quantityTonnes','wagonCount','originalQuantityTonnes'$old$ in d)=0 then raise exception 'PUBLISHED_TRANSPORT_SOURCE_MISMATCH_client_request_preview_v1';end if;
 d:=replace(d,$old$'quantityTonnes','wagonCount','originalQuantityTonnes'$old$,$new$'quantityTonnes',count_key,'originalQuantityTonnes'$new$);
 if position($old$b->'wagonCount'$old$ in d)=0 then raise exception 'PUBLISHED_TRANSPORT_SOURCE_MISMATCH_client_request_preview_v1';end if;
 d:=replace(d,$old$b->'wagonCount'$old$,$new$b->count_key$new$);
 if position($old$sale->>'transport'<>'RAIL'$old$ in d)=0 then raise exception 'PUBLISHED_TRANSPORT_SOURCE_MISMATCH_client_request_preview_v1';end if;
 d:=replace(d,$old$sale->>'transport'<>'RAIL'$old$,$new$sale->>'transport' not in ('RAIL','ROAD')$new$);
 execute d;
 d:=pg_get_functiondef('portal_private.client_published_offer_insert_valid_v1(portal_private.client_applications)'::regprocedure);
 if position($old$x.sale->>'transport'='RAIL' and x.requested_wagons>=(x.sale->>'minimumWagons')::integer$old$ in d)=0 then raise exception 'PUBLISHED_TRANSPORT_SOURCE_MISMATCH_client_published_offer_insert_valid_v1';end if;
 d:=replace(d,$old$x.sale->>'transport'='RAIL' and x.requested_wagons>=(x.sale->>'minimumWagons')::integer$old$,$new$((x.sale->>'transport'='RAIL' and x.requested_wagons>=(x.sale->>'minimumWagons')::integer and x.requested_vehicles is null) or (x.sale->>'transport'='ROAD' and x.requested_wagons is null and x.requested_vehicles>0 and x.sale->'minimumWagons'='null'::jsonb))$new$);
 if position($old$::integer=x.requested_wagons$old$ in d)=0 then raise exception 'PUBLISHED_TRANSPORT_SOURCE_MISMATCH_client_published_offer_insert_valid_v1';end if;
 d:=replace(d,$old$::integer=x.requested_wagons$old$,$new$::integer=coalesce(x.requested_wagons,x.requested_vehicles)$new$);
 if position($old$a.v='rail'$old$ in d)=0 then raise exception 'PUBLISHED_TRANSPORT_SOURCE_MISMATCH_client_published_offer_insert_valid_v1';end if;
 d:=replace(d,$old$a.v='rail'$old$,$new$a.v=lower(x.sale->>'transport')$new$);
 if position($old$a.road_destination_address is null$old$ in d)=0 then raise exception 'PUBLISHED_TRANSPORT_SOURCE_MISMATCH_client_published_offer_insert_valid_v1';end if;
 d:=replace(d,$old$a.road_destination_address is null$old$,$new$a.road_destination_address is not distinct from case when x.sale->>'transport'='ROAD' then x.sale->>'destination' end$new$);
 execute d;
 d:=pg_get_functiondef('portal_private.client_request_capabilities_v1(uuid,uuid,uuid,uuid,uuid,text,text)'::regprocedure);
 if position($old$jsonb_build_array('RAIL')) order by q.product$old$ in d)=0 then raise exception 'PUBLISHED_TRANSPORT_SOURCE_MISMATCH_client_request_capabilities_v1';end if;
 d:=replace(d,$old$jsonb_build_array('RAIL')) order by q.product$old$,$new$q.transports) order by q.product$new$);
 if position($old$select distinct e->>'product' product from jsonb_array_elements(pub.items)e where e->>'transport'='RAIL'$old$ in d)=0 then raise exception 'PUBLISHED_TRANSPORT_SOURCE_MISMATCH_client_request_capabilities_v1';end if;
 d:=replace(d,$old$select distinct e->>'product' product from jsonb_array_elements(pub.items)e where e->>'transport'='RAIL'$old$,$new$select e->>'product' product,jsonb_agg(distinct e->>'transport' order by e->>'transport') transports from jsonb_array_elements(pub.items)e where e->>'transport' in ('RAIL','ROAD')$new$);
 if position($old$portal_private.client_request_product_transport_ready_v1(s,e->>'product','RAIL'))q$old$ in d)=0 then raise exception 'PUBLISHED_TRANSPORT_SOURCE_MISMATCH_client_request_capabilities_v1';end if;
 d:=replace(d,$old$portal_private.client_request_product_transport_ready_v1(s,e->>'product','RAIL'))q$old$,$new$portal_private.client_request_product_transport_ready_v1(s,e->>'product',e->>'transport') group by e->>'product')q$new$);
 execute d;
 d:=pg_get_functiondef('portal_private.application_business_row_request_response_base_v1(uuid)'::regprocedure);
 if position($old$'requestedWagonCount',x.requested_wagons$old$ in d)=0 then raise exception 'PUBLISHED_TRANSPORT_SOURCE_MISMATCH_application_business_row_request_response_base_v1';end if;
 d:=replace(d,$old$'requestedWagonCount',x.requested_wagons$old$,$new$case when x.sale->>'transport'='ROAD' then 'requestedVehicleCount' else 'requestedWagonCount' end,coalesce(x.requested_wagons,x.requested_vehicles)$new$);
 execute d;
 d:=pg_get_functiondef('portal_private.client_request_original_terms_v1(uuid)'::regprocedure);
 if position($old$'vehicleCount',x.requested_wagons$old$ in d)=0 then raise exception 'PUBLISHED_TRANSPORT_SOURCE_MISMATCH_client_request_original_terms_v1';end if;
 d:=replace(d,$old$'vehicleCount',x.requested_wagons$old$,$new$'vehicleCount',coalesce(x.requested_wagons,x.requested_vehicles)$new$);
 execute d;
 d:=pg_get_functiondef('portal_private.ensure_client_intake_from_application_v1(text)'::regprocedure);
 if position($old$'requested_wagons',x.requested_wagons$old$ in d)=0 then raise exception 'PUBLISHED_TRANSPORT_SOURCE_MISMATCH_ensure_client_intake_from_application_v1';end if;
 d:=replace(d,$old$'requested_wagons',x.requested_wagons$old$,$new$case when x.sale->>'transport'='ROAD' then 'requested_vehicles' else 'requested_wagons' end,coalesce(x.requested_wagons,x.requested_vehicles)$new$);
 execute d;
 d:=pg_get_functiondef('portal_private.road_application_mode_v1()'::regprocedure);
 if position($old$NEW.price_mode::text='REQUEST_ALTERNATIVE_INQUIRY'
     AND NEW.source_publication_item_id IS NULL AND NEW.source_publication_id IS NULL
     AND portal_private.client_alternative_inquiry_insert_valid_v1(NEW)$old$ in d)=0 then raise exception 'PUBLISHED_TRANSPORT_SOURCE_MISMATCH_road_application_mode_v1';end if;
 d:=replace(d,$old$NEW.price_mode::text='REQUEST_ALTERNATIVE_INQUIRY'
     AND NEW.source_publication_item_id IS NULL AND NEW.source_publication_id IS NULL
     AND portal_private.client_alternative_inquiry_insert_valid_v1(NEW)$old$,$new$NEW.source_publication_item_id IS NULL AND NEW.source_publication_id IS NULL
     AND ((NEW.price_mode::text='REQUEST_ALTERNATIVE_INQUIRY' AND portal_private.client_alternative_inquiry_insert_valid_v1(NEW)) OR (NEW.price_mode::text='REQUEST_PUBLISHED_OFFER' AND portal_private.client_published_offer_insert_valid_v1(NEW)))$new$);
 execute d;
 d:=pg_get_functiondef('portal_private.client_alternative_inquiry_snapshot_v1(jsonb,boolean)'::regprocedure);
 if position($old$perform portal_private.assert_client_request_current_price_product_v1(b->>'product');$old$ in d)=0 then raise exception 'PUBLISHED_TRANSPORT_SOURCE_MISMATCH_client_alternative_inquiry_snapshot_v1';end if;
 d:=replace(d,$old$perform portal_private.assert_client_request_current_price_product_v1(b->>'product');$old$,$new$perform portal_private.assert_client_request_current_price_product_v1(b->>'product');
 if not portal_private.client_request_current_price_transport_v1(b->>'product',b->>'transport') then raise exception 'PUBLISHED_OFFER_QUANTITY_OR_TRANSPORT_DENIED';end if;$new$);
 if position($old$perform portal_private.client_published_offer_payment_terms_v1(sale,ref->'paymentOption');$old$ in d)=0 then raise exception 'PUBLISHED_TRANSPORT_SOURCE_MISMATCH_client_alternative_inquiry_snapshot_v1';end if;
 d:=replace(d,$old$perform portal_private.client_published_offer_payment_terms_v1(sale,ref->'paymentOption');$old$,$new$if sale->>'transport' is distinct from transport or sale->>'product' is distinct from product then raise exception 'ALTERNATIVE_REFERENCE_SOURCE_CONFLICT';end if;
  perform portal_private.client_published_offer_payment_terms_v1(sale,ref->'paymentOption');$new$);
 execute d;
 d:=pg_get_functiondef('portal_private.client_individual_rail_load_inquiry_snapshot_v1(jsonb,boolean)'::regprocedure);
 if position($old$perform portal_private.assert_client_request_current_price_product_v1(product);$old$ in d)=0 then raise exception 'PUBLISHED_TRANSPORT_SOURCE_MISMATCH_client_individual_rail_load_inquiry_snapshot_v1';end if;
 d:=replace(d,$old$perform portal_private.assert_client_request_current_price_product_v1(product);$old$,$new$perform portal_private.assert_client_request_current_price_product_v1(product);
 if not portal_private.client_request_current_price_transport_v1(product,'RAIL') then raise exception 'PUBLISHED_OFFER_QUANTITY_OR_TRANSPORT_DENIED';end if;$new$);
 execute d;
 d:=pg_get_functiondef('portal_private.client_request_capabilities_current_prices_v1(uuid,uuid,uuid,uuid,uuid,text,text)'::regprocedure);
 if position($old$alternative:=exists(select 1 from jsonb_array_elements((v->'products')||(v->'publishedProducts')) p where products ? (p->>'productKey'));$old$ in d)=0 then raise exception 'PUBLISHED_TRANSPORT_SOURCE_MISMATCH_client_request_capabilities_current_prices_v1';end if;
 d:=replace(d,$old$alternative:=exists(select 1 from jsonb_array_elements((v->'products')||(v->'publishedProducts')) p where products ? (p->>'productKey'));$old$,$new$alternative:=exists(select 1 from jsonb_array_elements((v->'products')||(v->'publishedProducts')) p cross join lateral jsonb_array_elements_text(p->'transports') t where products ? (p->>'productKey') and portal_private.client_request_current_price_transport_v1(p->>'productKey',t));$new$);
 if position($old$and products ? (p->>'productKey'));$old$ in d)=0 then raise exception 'PUBLISHED_TRANSPORT_SOURCE_MISMATCH_client_request_capabilities_current_prices_v1';end if;
 d:=replace(d,$old$and products ? (p->>'productKey'));$old$,$new$and products ? (p->>'productKey') and portal_private.client_request_current_price_transport_v1(p->>'productKey','RAIL'));$new$);
 if position($old$return v||jsonb_build_object('actions',a,'currentPriceProducts',products);$old$ in d)=0 then raise exception 'PUBLISHED_TRANSPORT_CAPABILITY_RETURN_MISMATCH';end if;
 d:=replace(d,$old$return v||jsonb_build_object('actions',a,'currentPriceProducts',products);$old$,$new$return v||jsonb_build_object('actions',a,'currentPriceProducts',products,'currentPriceTransports',coalesce((select jsonb_object_agg(k,(select jsonb_agg(t order by t) from unnest(array['RAIL','ROAD']) t where portal_private.client_request_current_price_transport_v1(k,t))) from jsonb_array_elements_text(products) k),'{}'::jsonb));$new$);
 execute d;
end $migration$;
commit;
