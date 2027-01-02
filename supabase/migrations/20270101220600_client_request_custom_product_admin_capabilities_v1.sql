begin;
-- New explicit manual subtype in the existing nonbinding intake, not a
-- classified product, loading plan, price agreement or standalone authority.
create function portal_private.client_custom_product_identity_v1(p text) returns text language sql immutable set search_path=pg_catalog as $f$ select lower(regexp_replace(normalize(btrim(p),NFC),'[[:space:]]+',' ','g')) $f$;
revoke all on function portal_private.client_custom_product_identity_v1(text) from public,anon,authenticated,service_role;
create function portal_private.client_custom_product_inquiry_snapshot_v1(b jsonb,p_preview boolean) returns jsonb language plpgsql stable security definer set search_path=pg_catalog,portal_private as $f$
declare s portal_private.client_vehicle_planning_source_v1%rowtype;qty numeric;n integer;product text;transport text;dest jsonb;onward jsonb;payment jsonb;own jsonb;period jsonb;deferral jsonb;
begin
 if jsonb_typeof(b) is distinct from 'object' or (select count(*) from jsonb_object_keys(b))<>21 or not(b ?& array['productMode','clientId','contractId','idempotencyKey','reference','product','transport','originCountryCode','basis','destination','originalQuantityTonnes','quantityTonnes','vehicleCount','planning','requestedPayment','deferralPreview','clientProposedPrice','deliveryPeriod','consignee','consigneeDestination','comment']) or b->>'productMode'<>'CUSTOM_PRODUCT_UNVERIFIED' or length(b::text)>24000
 or exists(select 1 from jsonb_each(b)e where e.key in ('clientId','contractId','idempotencyKey','product','transport','basis','originalQuantityTonnes') and jsonb_typeof(e.value)<>'string')
 or exists(select 1 from jsonb_each(b)e where e.key in ('consignee','comment','originCountryCode') and jsonb_typeof(e.value) not in ('string','null'))
 or coalesce(b->>'clientId','')='' or length(b->>'clientId')>80 or coalesce(b->>'contractId','')='' or length(b->>'contractId')>120 or b->>'clientId'<>btrim(b->>'clientId') or b->>'contractId'<>btrim(b->>'contractId') or coalesce(b->>'idempotencyKey','')!~'^[A-Za-z0-9._:-]{1,150}$'
 or coalesce(b->>'product','')='' or length(b->>'product')>320 or b->>'product'<>btrim(b->>'product') or b->>'product'~'[[:cntrl:]]' or coalesce(portal_private.client_custom_product_identity_v1(b->>'product'),'')='' or b->>'transport' not in ('RAIL','ROAD') or b->>'basis' not in ('EXW','FCA','CPT','CIP','DAP','DPU','DDP') or (b->>'originCountryCode' is not null and b->>'originCountryCode'!~'^[A-Z]{2}$')
 or length(coalesce(b->>'consignee',''))>500 or length(coalesce(b->>'comment',''))>2000 or b->'reference' is distinct from 'null'::jsonb or b->'planning' is distinct from 'null'::jsonb or b#>>'{destination,kind}'='PUBLISHED'
 or coalesce(b->>'originalQuantityTonnes','')!~'^[0-9]{1,17}(\.[0-9]{1,3})?$' or (b->'vehicleCount' is distinct from 'null'::jsonb and (jsonb_typeof(b->'vehicleCount')<>'number' or coalesce(b->>'vehicleCount','')!~'^[1-9][0-9]{0,9}$' or (b->>'vehicleCount')::bigint>2147483647))
 or (p_preview and (b->'quantityTonnes' is distinct from 'null'::jsonb or b->'deferralPreview' is distinct from 'null'::jsonb)) or (not p_preview and (jsonb_typeof(b->'quantityTonnes')<>'string' or coalesce(b->>'quantityTonnes','')!~'^[0-9]{1,17}(\.[0-9]{1,3})?$')) then raise exception 'CUSTOM_PRODUCT_INQUIRY_INVALID';end if;
 qty:=(b->>'originalQuantityTonnes')::numeric;n:=(b->>'vehicleCount')::int;product:=b->>'product';transport:=b->>'transport';
 if qty<=0 or (not p_preview and qty is distinct from (b->>'quantityTonnes')::numeric) then raise exception 'CUSTOM_PRODUCT_QUANTITY_MISMATCH';end if;
 select * into s from portal_private.client_vehicle_planning_source_v1 where approved_at<=now() and effective_at<=now() order by effective_at desc limit 1;
 -- A current known product must use exact canonical policy, not manual alias.
 -- Unknown remains wholly unclassified. No attempt to infer class from words.
 if not found then raise exception 'CUSTOM_PRODUCT_CATALOGUE_SOURCE_MISSING';end if;
 if exists(select 1 from jsonb_object_keys(s.product_classes) k where portal_private.client_custom_product_identity_v1(k)=portal_private.client_custom_product_identity_v1(product)) or exists(select 1 from (select items from portal_private.formula_price_publications_v1 order by publication_revision desc limit 1) p cross join lateral jsonb_array_elements(p.items)e where portal_private.client_custom_product_identity_v1(e->>'product')=portal_private.client_custom_product_identity_v1(product)) then raise exception 'CUSTOM_PRODUCT_USE_CANONICAL_CATALOGUE';end if;
 own:=nullif(b->'clientProposedPrice','null'::jsonb);payment:=nullif(b->'requestedPayment','null'::jsonb);period:=nullif(b->'deliveryPeriod','null'::jsonb);
 if own is not null and (jsonb_typeof(own) is distinct from 'object' or (select count(*) from jsonb_object_keys(own))<>2 or not(own ?& array['value','currency']) or jsonb_typeof(own->'value')<>'string' or coalesce(own->>'value','')!~'^[0-9]{1,12}(\.[0-9]{1,6})?$' or (own->>'value')::numeric<=0 or mod((own->>'value')::numeric,0.1)<>0 or jsonb_typeof(own->'currency')<>'string' or coalesce(own->>'currency','')!~'^[A-Z]{3}$') then raise exception 'CUSTOM_PRODUCT_FIXED_PRICE_INVALID';end if;
 if period is not null and (jsonb_typeof(period) is distinct from 'object' or (select count(*) from jsonb_object_keys(period))<>2 or not(period ?& array['from','to']) or jsonb_typeof(period->'from')<>'string' or jsonb_typeof(period->'to')<>'string' or coalesce(period->>'from','')!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or coalesce(period->>'to','')!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or (period->>'to')::date<(period->>'from')::date) then raise exception 'CUSTOM_PRODUCT_DELIVERY_PERIOD_INVALID';end if;
 dest:=portal_private.client_inquiry_destination_v1(transport,b->'destination');onward:=portal_private.client_published_consignee_destination_v1(b->'consigneeDestination');
 deferral:=portal_private.client_inquiry_deferral_v1(null,null,null,false,payment,qty);
 if not p_preview and nullif(b->'deferralPreview','null'::jsonb) is distinct from deferral then raise exception 'CUSTOM_PRODUCT_DEFERRAL_PREVIEW_MISMATCH';end if;
 return jsonb_build_object('productMode','CUSTOM_PRODUCT_UNVERIFIED','manualReviewRequired',true,'missingInputs',jsonb_build_array('VERIFIED_PRODUCT_CATALOGUE','VERIFIED_PRODUCT_CLASS','VERIFIED_LOADING_PLAN'),'reference',null,'product',product,'transport',transport,'originCountryCode',b->'originCountryCode','basis',b->>'basis','destination',dest,'planning',null,'originalQuantityTonnes',trim_scale(qty)::text,'quantityTonnes',trim_scale(qty)::text,'vehicleCount',n,'requestedPayment',payment,'clientProposedPrice',own,'deliveryPeriod',period,'consignee',b->'consignee','consigneeDestination',onward,'comment',b->'comment','deferralEstimate',deferral,'nonbinding',true,'priceAgreed',false,'availabilityConfirmed',false);
end $f$;
revoke all on function portal_private.client_custom_product_inquiry_snapshot_v1(jsonb,boolean) from public,anon,authenticated,service_role;
-- Exact existing alternative transaction/registry/task/receipt remains. The
-- subtype cannot enter classified plan validation, nor change persisted facts.
do $f$ declare src text;anchor text;begin
 select pg_get_functiondef('portal_private.client_alternative_inquiry_snapshot_v1(jsonb,boolean)'::regprocedure) into src;
 anchor:='begin'||E'\n if jsonb_typeof(b)';
 if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'CUSTOM_PRODUCT_SNAPSHOT_PATCH_CONFLICT';end if;
 execute replace(src,anchor,'begin'||E'\n if b->>''productMode''=''CUSTOM_PRODUCT_UNVERIFIED'' then return portal_private.client_custom_product_inquiry_snapshot_v1(b,p_preview);end if;\n if jsonb_typeof(b)');
 select pg_get_functiondef('portal_private.client_request_preview_v1(uuid,uuid,uuid,uuid,uuid,text,jsonb)'::regprocedure) into src;
 anchor:='  return jsonb_build_object(''planning'',v->''planning'',''deferralEstimate'',v->''deferralEstimate'',''destination'',v->''destination'',''nonbinding'',true);';
 if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'CUSTOM_PRODUCT_PREVIEW_PATCH_CONFLICT';end if;
 select pg_get_functiondef('portal_private.client_request_preview_v1(uuid,uuid,uuid,uuid,uuid,text,jsonb)'::regprocedure) into src;
 execute replace(src,anchor,$preview$  if v->>'productMode'='CUSTOM_PRODUCT_UNVERIFIED' then return jsonb_build_object('planning',null,'deferralEstimate',v->'deferralEstimate','destination',v->'destination','nonbinding',true,'productMode',v->'productMode','manualReviewRequired',true,'missingInputs',v->'missingInputs');end if;
$preview$||anchor);
 -- Mark original private response source, not a new implied agreement.
 select pg_get_functiondef('portal_private.client_request_original_terms_v1(uuid)'::regprocedure) into src;
 anchor:='complete:=price is not null and pay is not null';
 if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'CUSTOM_PRODUCT_ORIGINAL_PATCH_CONFLICT';end if;
 src:=replace(src,anchor,'complete:=coalesce(v->>''productMode'','''')<>''CUSTOM_PRODUCT_UNVERIFIED'' and price is not null and pay is not null');
 anchor:='return jsonb_build_object(''terms'',terms,''sourceSha256'',src_hash,''publicationRevision'',revision,''publicationFingerprint'',fingerprint,''publishedAt'',published_at,''saleSha256'',case when same_scope';
 if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'CUSTOM_PRODUCT_ORIGINAL_PATCH_CONFLICT';end if;
 execute replace(src,anchor,'return jsonb_build_object(''customProduct'',coalesce(v->>''productMode''=''CUSTOM_PRODUCT_UNVERIFIED'',false),''terms'',terms,''sourceSha256'',src_hash,''publicationRevision'',revision,''publicationFingerprint'',fingerprint,''publishedAt'',published_at,''saleSha256'',case when same_scope');
 -- Manual subtype can be rejected normally, never DECIDE/quote/resource/deal.
 select pg_get_functiondef('portal_private.client_request_proposed_terms_v1(jsonb,jsonb,jsonb)'::regprocedure) into src;
 anchor:='begin'||E'\n if t->''payment''';
 if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'CUSTOM_PRODUCT_RESPONSE_PATCH_CONFLICT';end if;
 execute replace(src,anchor,'begin'||E'\n if o->>''customProduct''=''true'' then raise exception ''REQUEST_RESPONSE_CUSTOM_PRODUCT_REVIEW_REQUIRED'';end if;\n if t->''payment''');
 -- Manual capability still requires source keys to distinguish known products;
 -- no alternative permit or norm for the unknown product is required.
 select pg_get_functiondef('portal_private.client_request_capabilities_v1(uuid,uuid,uuid,uuid,uuid,text,text)'::regprocedure) into src;
 anchor:='''alternativeSubmit'',enabled and (approved_catalogue or current_sale),''directClientCounterResponse''';
 if (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'CUSTOM_PRODUCT_CAPABILITY_PATCH_CONFLICT';end if;
 execute replace(src,anchor,'''alternativeSubmit'',enabled and (approved_catalogue or current_sale),''customProductPreview'',enabled and s.version_id is not null,''customProductSubmit'',enabled and s.version_id is not null,''directClientCounterResponse''');
end $f$;

-- Actual direct authenticated Admin per-request eligibility. No owner-wide raw
-- config, actor IDs, private source rates/approvals or new permission grants.
create function portal_private.client_request_admin_capabilities_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_imp uuid,p_application_id text) returns jsonb language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $f$
declare a portal_private.client_applications%rowtype;v jsonb;o jsonb;enabled boolean:=false;cooperating boolean:=false;decide boolean:=false;reject boolean:=false;confirm_resource boolean:=false;refuse_resource boolean:=false;draft boolean:=false;err text;
begin
 perform portal_private.client_request_admin_actor_v1(p_actor,p_auth,p_sid,p_imp);
 select * into a from portal_private.client_applications where application_id=p_application_id and lifecycle_state::text='ACTIVE' and price_mode::text in ('REQUEST_PUBLISHED_OFFER','REQUEST_ALTERNATIVE_INQUIRY');if not found then raise exception 'REQUEST_ADMIN_CAPABILITIES_SCOPE_DENIED';end if;
 v:=portal_private.client_request_response_view_v1(a.id);o:=portal_private.client_request_original_terms_v1(a.id);if v is null or o is null then raise exception 'REQUEST_ADMIN_CAPABILITIES_SCOPE_DENIED';end if;
 if exists(select 1 from portal_private.client_published_offer_request_policy_v1 p where p.singleton and p.enabled and nullif(btrim(p.approval_reference),'') is not null) then
  begin perform portal_private.application_operations_authority_v2();enabled:=true;exception when raise_exception then get stacked diagnostics err=MESSAGE_TEXT;if err not in ('APPLICATION_BUSINESS_POLICY_NOT_ACTIVE','APPLICATION_OPERATIONS_AUTHORITY_UNAVAILABLE','APPLICATION_NUMBERING_DELEGATION_NOT_APPROVED','APPLICATION_NUMBERING_EXECUTOR_NOT_BOUND','APPLICATION_NUMBERING_POLICY_MISSING') then raise;end if;end;
 end if;
 perform portal_private.client_request_admin_actor_v1(p_actor,p_auth,p_sid,p_imp);
 if enabled then
  cooperating:=portal_private.risk_monitor_company_suspended_v1(a.client_key) is false;
  decide:=cooperating and v->>'state'='REVIEW' and coalesce(o->>'customProduct','false')<>'true' and v#>'{originalTerms,payment}' is distinct from 'null'::jsonb and coalesce(v#>>'{originalTerms,price,currency}','USD')='USD' and not coalesce(v#>>'{originalTerms,price,kind}'='FORMULA' and (v#>>'{originalTerms,price,salePremium}')::numeric<0,false);
  reject:=v->>'state' in ('REVIEW','COUNTER_PENDING');
  confirm_resource:=cooperating and v->>'state'='RESOURCE_PENDING' and v#>>'{clientConsent,termsSha256}'=v->>'termsSha256';
  refuse_resource:=v->>'state'='RESOURCE_PENDING';
  if cooperating and v->>'state'='RESOURCE_CONFIRMED' then
   begin perform portal_private.client_request_deal_draft_preview_v1(p_actor,p_auth,p_sid,p_imp,jsonb_build_object('applicationId',a.application_id,'expectedRevision',v->'revision','expectedEventId',v->'eventId','expectedTermsSha256',v->'termsSha256'));draft:=true;
   exception when raise_exception then get stacked diagnostics err=MESSAGE_TEXT;if err not in ('REQUEST_DEAL_DRAFT_SCOPE_DENIED','REQUEST_DEAL_DRAFT_RESOURCE_REQUIRED','REQUEST_DEAL_DRAFT_STALE_CAS','REQUEST_DEAL_DRAFT_SOURCE_CONFLICT','REQUEST_DEAL_DRAFT_LEGACY_CONFLICT') then raise;end if;end;
  end if;
 end if;
 return jsonb_build_object('source','RONA_ADMIN_REQUEST_CAPABILITIES_V1','enabled',enabled,'applicationId',a.application_id,'state',v->'state','revision',v->'revision','eventId',v->'eventId','termsSha256',v->'termsSha256','actions',jsonb_build_object('decide',coalesce(decide,false),'reject',reject,'confirmResource',coalesce(confirm_resource,false),'refuseResource',refuse_resource,'dealDraftPreview',draft));
end $f$;
revoke all on function portal_private.client_request_admin_capabilities_v1(uuid,uuid,uuid,uuid,text) from public,anon,authenticated,service_role;
commit;
