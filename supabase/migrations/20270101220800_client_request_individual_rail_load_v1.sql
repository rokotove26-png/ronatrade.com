begin;
-- Owner-approved inquiry permission for known OILS on RAIL, only with an
-- immutable explicit catalogue version. No rail loading norm is supplied.
-- Existing published-price readiness and all classified planning stay unchanged.
create function portal_private.client_individual_rail_load_inquiry_snapshot_v1(b jsonb,p_preview boolean) returns jsonb language plpgsql stable security definer set search_path=pg_catalog,portal_private as $f$
declare s portal_private.client_vehicle_planning_source_v1%rowtype;qty numeric;n integer;product text;transport text;dest jsonb;onward jsonb;payment jsonb;own jsonb;period jsonb;deferral jsonb;
begin
 if jsonb_typeof(b) is distinct from 'object' or (select count(*) from jsonb_object_keys(b))<>21 or not(b ?& array['productMode','clientId','contractId','idempotencyKey','reference','product','transport','originCountryCode','basis','destination','originalQuantityTonnes','quantityTonnes','vehicleCount','planning','requestedPayment','deferralPreview','clientProposedPrice','deliveryPeriod','consignee','consigneeDestination','comment']) or b->>'productMode'<>'CATALOGUED_PRODUCT_INDIVIDUAL_RAIL_LOAD' or length(b::text)>24000
 or exists(select 1 from jsonb_each(b)e where e.key in ('clientId','contractId','idempotencyKey','product','transport','basis','originalQuantityTonnes') and jsonb_typeof(e.value)<>'string')
 or exists(select 1 from jsonb_each(b)e where e.key in ('consignee','comment','originCountryCode') and jsonb_typeof(e.value) not in ('string','null'))
 or coalesce(b->>'clientId','')='' or length(b->>'clientId')>80 or coalesce(b->>'contractId','')='' or length(b->>'contractId')>120 or b->>'clientId'<>btrim(b->>'clientId') or b->>'contractId'<>btrim(b->>'contractId') or coalesce(b->>'idempotencyKey','')!~'^[A-Za-z0-9._:-]{1,150}$'
 or coalesce(b->>'product','')='' or length(b->>'product')>320 or b->>'product'<>btrim(b->>'product') or b->>'product'~'[[:cntrl:]]' or coalesce(portal_private.client_custom_product_identity_v1(b->>'product'),'')='' or b->>'transport' is distinct from 'RAIL' or b->>'basis' not in ('EXW','FCA','CPT','CIP','DAP','DPU','DDP') or (b->>'originCountryCode' is not null and b->>'originCountryCode'!~'^[A-Z]{2}$')
 or length(coalesce(b->>'consignee',''))>500 or length(coalesce(b->>'comment',''))>2000 or b->'reference' is distinct from 'null'::jsonb or b->'planning' is distinct from 'null'::jsonb or b#>>'{destination,kind}'='PUBLISHED'
 or coalesce(b->>'originalQuantityTonnes','')!~'^[0-9]{1,17}(\.[0-9]{1,3})?$' or (b->'vehicleCount' is distinct from 'null'::jsonb and (jsonb_typeof(b->'vehicleCount')<>'number' or coalesce(b->>'vehicleCount','')!~'^[1-9][0-9]{0,9}$' or (b->>'vehicleCount')::bigint>2147483647))
 or (p_preview and (b->'quantityTonnes' is distinct from 'null'::jsonb or b->'deferralPreview' is distinct from 'null'::jsonb)) or (not p_preview and (jsonb_typeof(b->'quantityTonnes')<>'string' or coalesce(b->>'quantityTonnes','')!~'^[0-9]{1,17}(\.[0-9]{1,3})?$')) then raise exception 'ALTERNATIVE_INDIVIDUAL_RAIL_INQUIRY_INVALID';end if;
 qty:=(b->>'originalQuantityTonnes')::numeric;n:=(b->>'vehicleCount')::int;product:=b->>'product';transport:=b->>'transport';
 if qty<=0 or (not p_preview and qty is distinct from (b->>'quantityTonnes')::numeric) then raise exception 'ALTERNATIVE_INDIVIDUAL_RAIL_QUANTITY_MISMATCH';end if;
 select * into s from portal_private.client_vehicle_planning_source_v1 where approved_at<=now() and effective_at<=now() order by effective_at desc limit 1;
 if not found or s.product_classes->>product is distinct from 'OILS' or not coalesce(s.alternative_transports->product ? 'RAIL',false) then raise exception 'ALTERNATIVE_INDIVIDUAL_RAIL_CATALOGUE_DENIED';end if;
 own:=nullif(b->'clientProposedPrice','null'::jsonb);payment:=nullif(b->'requestedPayment','null'::jsonb);period:=nullif(b->'deliveryPeriod','null'::jsonb);
 if own is not null and (jsonb_typeof(own) is distinct from 'object' or (select count(*) from jsonb_object_keys(own))<>2 or not(own ?& array['value','currency']) or jsonb_typeof(own->'value')<>'string' or coalesce(own->>'value','')!~'^[0-9]{1,12}(\.[0-9]{1,6})?$' or (own->>'value')::numeric<=0 or mod((own->>'value')::numeric,0.1)<>0 or jsonb_typeof(own->'currency')<>'string' or coalesce(own->>'currency','')!~'^[A-Z]{3}$') then raise exception 'ALTERNATIVE_INDIVIDUAL_RAIL_FIXED_PRICE_INVALID';end if;
 if period is not null and (jsonb_typeof(period) is distinct from 'object' or (select count(*) from jsonb_object_keys(period))<>2 or not(period ?& array['from','to']) or jsonb_typeof(period->'from')<>'string' or jsonb_typeof(period->'to')<>'string' or coalesce(period->>'from','')!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or coalesce(period->>'to','')!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or (period->>'to')::date<(period->>'from')::date) then raise exception 'ALTERNATIVE_INDIVIDUAL_RAIL_DELIVERY_PERIOD_INVALID';end if;
 dest:=portal_private.client_inquiry_destination_v1(transport,b->'destination');onward:=portal_private.client_published_consignee_destination_v1(b->'consigneeDestination');
 deferral:=portal_private.client_inquiry_deferral_v1(null,null,null,false,payment,qty);
 if not p_preview and nullif(b->'deferralPreview','null'::jsonb) is distinct from deferral then raise exception 'ALTERNATIVE_INDIVIDUAL_RAIL_DEFERRAL_PREVIEW_MISMATCH';end if;
 return jsonb_build_object('productMode','CATALOGUED_PRODUCT_INDIVIDUAL_RAIL_LOAD','manualReviewRequired',true,'missingInputs',jsonb_build_array('VERIFIED_LOADING_PLAN'),'individualRailLoadSource',jsonb_build_object('versionId',s.version_id,'sourceSha256',portal_private.client_published_offer_sha_v1(to_jsonb(s))),'reference',null,'product',product,'transport',transport,'originCountryCode',b->'originCountryCode','basis',b->>'basis','destination',dest,'planning',null,'originalQuantityTonnes',trim_scale(qty)::text,'quantityTonnes',trim_scale(qty)::text,'vehicleCount',n,'requestedPayment',payment,'clientProposedPrice',own,'deliveryPeriod',period,'consignee',b->'consignee','consigneeDestination',onward,'comment',b->'comment','deferralEstimate',deferral,'nonbinding',true,'priceAgreed',false,'availabilityConfirmed',false);
end $f$;
revoke all on function portal_private.client_individual_rail_load_inquiry_snapshot_v1(jsonb,boolean) from public,anon,authenticated,service_role;

-- Exact predecessor anchors, no legacy change or new grants.
do $f$ declare src text;anchor text;replacement text;begin
 select pg_get_functiondef('portal_private.client_request_catalogue_validate_v1()'::regprocedure) into src;
 anchor:=' or (new.product_classes->>p.key=''OILS'' and p.value ? ''RAIL'')';
 if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'INDIVIDUAL_RAIL_CATALOGUE_PATCH_CONFLICT';end if;
 execute replace(src,anchor,'');
 select pg_get_functiondef('portal_private.client_alternative_inquiry_snapshot_v1(jsonb,boolean)'::regprocedure) into src;
 anchor:=' if b->>''productMode''=''CUSTOM_PRODUCT_UNVERIFIED'' then';
 if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'INDIVIDUAL_RAIL_SNAPSHOT_PATCH_CONFLICT';end if;
 execute replace(src,anchor,$individual$ if b->>'productMode'='CATALOGUED_PRODUCT_INDIVIDUAL_RAIL_LOAD' then return portal_private.client_individual_rail_load_inquiry_snapshot_v1(b,p_preview);end if;
$individual$||anchor);
 select pg_get_functiondef('portal_private.client_request_preview_v1(uuid,uuid,uuid,uuid,uuid,text,jsonb)'::regprocedure) into src;
 anchor:='  if v->>''productMode''=''CUSTOM_PRODUCT_UNVERIFIED'' then';
 if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'INDIVIDUAL_RAIL_PREVIEW_PATCH_CONFLICT';end if;
 execute replace(src,anchor,$individual$  if v->>'productMode'='CATALOGUED_PRODUCT_INDIVIDUAL_RAIL_LOAD' then return jsonb_build_object('planning',null,'deferralEstimate',v->'deferralEstimate','destination',v->'destination','nonbinding',true,'productMode',v->'productMode','manualReviewRequired',true,'missingInputs',v->'missingInputs');end if;
$individual$||anchor);
 -- Source version proof remains private; exact scoped outward shape matches
 -- manual planning state but identifies the distinct known product subtype.
 select pg_get_functiondef('portal_private.application_business_row_request_response_base_v1(uuid)'::regprocedure) into src;
 anchor:='  v:=alt.source_snapshot;';
 if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'INDIVIDUAL_RAIL_PROJECTION_PATCH_CONFLICT';end if;
 execute replace(src,anchor,'  v:=alt.source_snapshot-''individualRailLoadSource'';');
 select pg_get_functiondef('portal_private.client_request_original_terms_v1(uuid)'::regprocedure) into src;
 anchor:='complete:=coalesce(v->>''productMode'','''')<>''CUSTOM_PRODUCT_UNVERIFIED''';
 if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'INDIVIDUAL_RAIL_ORIGINAL_PATCH_CONFLICT';end if;
 src:=replace(src,anchor,'complete:=coalesce(v->>''productMode'','''') not in (''CUSTOM_PRODUCT_UNVERIFIED'',''CATALOGUED_PRODUCT_INDIVIDUAL_RAIL_LOAD'')');
 anchor:='''customProduct'',coalesce(v->>''productMode''=''CUSTOM_PRODUCT_UNVERIFIED'',false),';
 if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'INDIVIDUAL_RAIL_ORIGINAL_PATCH_CONFLICT';end if;
 execute replace(src,anchor,anchor||'''individualRailLoad'',coalesce(v->>''productMode''=''CATALOGUED_PRODUCT_INDIVIDUAL_RAIL_LOAD'',false),');
 select pg_get_functiondef('portal_private.client_request_proposed_terms_v1(jsonb,jsonb,jsonb)'::regprocedure) into src;
 anchor:=' if o->>''customProduct''=''true'' then';
 if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'INDIVIDUAL_RAIL_RESPONSE_PATCH_CONFLICT';end if;
 execute replace(src,anchor,$individual$ if o->>'individualRailLoad'='true' then raise exception 'REQUEST_RESPONSE_INDIVIDUAL_RAIL_LOAD_REVIEW_REQUIRED';end if;
$individual$||anchor);
 select pg_get_functiondef('portal_private.client_request_admin_capabilities_v1(uuid,uuid,uuid,uuid,text)'::regprocedure) into src;
 anchor:='coalesce(o->>''customProduct'',''false'')<>''true'' and';
 if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'INDIVIDUAL_RAIL_ADMIN_CAPABILITY_PATCH_CONFLICT';end if;
 execute replace(src,anchor,anchor||' coalesce(o->>''individualRailLoad'',''false'')<>''true'' and');
 select pg_get_functiondef('portal_private.client_request_capabilities_v1(uuid,uuid,uuid,uuid,uuid,text,text)'::regprocedure) into src;
 anchor:='where portal_private.client_request_product_transport_ready_v1(s,p.key,t.val) group by p.key';
 if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'INDIVIDUAL_RAIL_CAPABILITY_PATCH_CONFLICT';end if;
 src:=replace(src,anchor,'where portal_private.client_request_product_transport_ready_v1(s,p.key,t.val) or (s.product_classes->>p.key=''OILS'' and t.val=''RAIL'') group by p.key');
 -- Keep the exact old capability shape until an approved individual-Rail
 -- catalogue entry exists. This allows DDL before the new Edge/UI and avoids
 -- disabling the existing live request form during phased rollout.
 anchor:='''publishedAt'',case when current_sale then pub.published_at end);';
 if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'INDIVIDUAL_RAIL_CAPABILITY_PATCH_CONFLICT';end if;
 -- Extend actions only once the independently approved private source is live.
 anchor:='''actions'',jsonb_build_object(';
 if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'INDIVIDUAL_RAIL_CAPABILITY_PATCH_CONFLICT';end if;
 replacement:=$individual$'actions',(case when enabled and exists(select 1 from jsonb_array_elements(products) e where e->>'productClass'='OILS' and e->'transports' ? 'RAIL') then jsonb_build_object('individualRailLoadPreview',true,'individualRailLoadSubmit',true) else '{}'::jsonb end)||jsonb_build_object($individual$;
 execute replace(src,anchor,replacement);
end $f$;
commit;
