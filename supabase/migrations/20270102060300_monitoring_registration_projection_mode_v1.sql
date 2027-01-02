begin;
-- Existing canonical row never emitted its actual price_mode, even though
-- the Edge allowlist and current native response/indicator gates require it.
-- Add the exact already-authorized source discriminator, no new data or role.
do $m$ declare d text;actual text;anchor text:='b:=portal_private.application_business_row_request_response_base_v1(p_application_key);v:=portal_private.client_request_response_view_v1(p_application_key);';begin
 select pg_get_functiondef(p.oid),encode(sha256(convert_to(p.prosrc,'UTF8')),'hex') into d,actual from pg_proc p where p.oid='portal_private.application_business_row_v2(uuid)'::regprocedure;
 if actual is distinct from '0d7e97734baaf4208fcc29d3c066a8a8b738bfc6bbca21399b39e903e2314dbe' or length(d)-length(replace(d,anchor,''))<>length(anchor) then raise exception 'MONITORING_REGISTRATION_MODE_PROJECTION_SOURCE_DRIFT';end if;
 execute replace(d,anchor,anchor||E'\n b:=b||jsonb_build_object(''price_mode'',(select case when a.price_mode::text in (''ACCEPT_PUBLISHED_PRICE'',''CLIENT_PROPOSED_PRICE'',''REQUEST_DELIVERED_PRICE'',''REQUEST_PUBLISHED_OFFER'',''REQUEST_ALTERNATIVE_INQUIRY'') then a.price_mode::text end from portal_private.client_applications a where a.id=p_application_key));');
end $m$;
commit;
