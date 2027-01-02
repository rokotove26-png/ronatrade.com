-- Owner-authorized distinct railway consignee code. Historical request bytes stay unchanged.
BEGIN;
CREATE FUNCTION portal_private.client_request_consignee_code_valid_v1(b jsonb, transport text) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $f$
 SELECT NOT (b ? 'consigneeCode') OR coalesce(transport='RAIL' AND jsonb_typeof(b->'consigneeCode')='string' AND length(b->>'consigneeCode') between 1 and 120 AND b->>'consigneeCode'=btrim(b->>'consigneeCode') AND b->>'consigneeCode' !~ '[[:cntrl:]]' AND b->>'consigneeCode' ~ '[^[:space:]]',false)
$f$;
REVOKE ALL ON FUNCTION portal_private.client_request_consignee_code_valid_v1(jsonb,text) FROM public,anon,authenticated,service_role;
ALTER TABLE portal_private.client_published_offer_requests_v1 ADD COLUMN consignee_code text;
ALTER TABLE portal_private.client_published_offer_requests_v1 ADD CONSTRAINT published_request_consignee_code_v1 CHECK (consignee_code IS NULL OR portal_private.client_request_consignee_code_valid_v1(jsonb_build_object('consigneeCode',consignee_code),sale->>'transport'));
-- Exact predecessor anchors: preserve unrelated authority/provenance revisions.
DO $migration$
DECLARE d text; pair text[]; fn text; suffix text;
BEGIN
 d:=pg_get_functiondef('portal_private.client_submit_published_offer_request_v1(uuid,uuid,uuid,uuid,uuid,jsonb,uuid,uuid)'::regprocedure);
 IF length(d)-length(replace(d,$a$jsonb_object_keys(p_body))<>13$a$,''))<>length($a$jsonb_object_keys(p_body))<>13$a$) THEN RAISE EXCEPTION 'CONSIGNEE_CODE_SOURCE_MISMATCH: portal_private.client_submit_published_offer_request_v1'; END IF;
 d:=replace(d,$a$jsonb_object_keys(p_body))<>13$a$,$b$jsonb_object_keys(p_body-'consigneeCode'))<>13 or not portal_private.client_request_consignee_code_valid_v1(p_body,p_body#>>'{sale,transport}')$b$);
 IF length(d)-length(replace(d,$a$else
  select * into pub$a$,''))<>length($a$else
  select * into pub$a$) THEN RAISE EXCEPTION 'CONSIGNEE_CODE_SOURCE_MISMATCH: portal_private.client_submit_published_offer_request_v1'; END IF;
 d:=replace(d,$a$else
  select * into pub$a$,$b$else
  if not portal_private.client_request_consignee_code_valid_v1(p_body,p_body#>>'{sale,transport}') or (p_body#>>'{sale,transport}'='RAIL' and not (p_body ? 'consigneeCode')) then raise exception 'RAIL_CONSIGNEE_CODE_REQUIRED_OR_INVALID';end if;
  select * into pub$b$);
 IF length(d)-length(replace(d,$a$planning_snapshot,consignee,consignee_destination,comment,$a$,''))<>length($a$planning_snapshot,consignee,consignee_destination,comment,$a$) THEN RAISE EXCEPTION 'CONSIGNEE_CODE_SOURCE_MISMATCH: portal_private.client_submit_published_offer_request_v1'; END IF;
 d:=replace(d,$a$planning_snapshot,consignee,consignee_destination,comment,$a$,$b$planning_snapshot,consignee,consignee_code,consignee_destination,comment,$b$);
 IF length(d)-length(replace(d,$a$plan,p_body->>'consignee',consignee_destination$a$,''))<>length($a$plan,p_body->>'consignee',consignee_destination$a$) THEN RAISE EXCEPTION 'CONSIGNEE_CODE_SOURCE_MISMATCH: portal_private.client_submit_published_offer_request_v1'; END IF;
 d:=replace(d,$a$plan,p_body->>'consignee',consignee_destination$a$,$b$plan,p_body->>'consignee',p_body->>'consigneeCode',consignee_destination$b$);
 EXECUTE d;
 d:=pg_get_functiondef('portal_private.client_submit_alternative_inquiry_v1(uuid,uuid,uuid,uuid,uuid,jsonb,uuid,uuid)'::regprocedure);
 IF length(d)-length(replace(d,$a$v:=portal_private.client_alternative_inquiry_snapshot_v1(p_body);$a$,''))<>length($a$v:=portal_private.client_alternative_inquiry_snapshot_v1(p_body);$a$) THEN RAISE EXCEPTION 'CONSIGNEE_CODE_SOURCE_MISMATCH: portal_private.client_submit_alternative_inquiry_v1'; END IF;
 d:=replace(d,$a$v:=portal_private.client_alternative_inquiry_snapshot_v1(p_body);$a$,$b$if not portal_private.client_request_consignee_code_valid_v1(p_body,p_body->>'transport') or (p_body->>'transport'='RAIL' and not (p_body ? 'consigneeCode')) then raise exception 'RAIL_CONSIGNEE_CODE_REQUIRED_OR_INVALID';end if;
  v:=portal_private.client_alternative_inquiry_snapshot_v1(p_body);$b$);
 EXECUTE d;
 d:=pg_get_functiondef('portal_private.client_request_preview_v1(uuid,uuid,uuid,uuid,uuid,text,jsonb)'::regprocedure);
 IF length(d)-length(replace(d,$a$jsonb_object_keys(b))<>13$a$,''))<>length($a$jsonb_object_keys(b))<>13$a$) THEN RAISE EXCEPTION 'CONSIGNEE_CODE_SOURCE_MISMATCH: portal_private.client_request_preview_v1'; END IF;
 d:=replace(d,$a$jsonb_object_keys(b))<>13$a$,$b$jsonb_object_keys(b-'consigneeCode'))<>13 or not portal_private.client_request_consignee_code_valid_v1(b,b#>>'{sale,transport}')$b$);
 EXECUTE d;
 d:=pg_get_functiondef('portal_private.client_alternative_inquiry_snapshot_v1(jsonb,boolean)'::regprocedure);
 IF length(d)-length(replace(d,$a$jsonb_object_keys(b))<>20$a$,''))<>length($a$jsonb_object_keys(b))<>20$a$) THEN RAISE EXCEPTION 'CONSIGNEE_CODE_SOURCE_MISMATCH: portal_private.client_alternative_inquiry_snapshot_v1'; END IF;
 d:=replace(d,$a$jsonb_object_keys(b))<>20$a$,$b$jsonb_object_keys(b-'consigneeCode'))<>20 or not portal_private.client_request_consignee_code_valid_v1(b,b->>'transport')$b$);
 IF length(d)-length(replace(d,$a$'availabilityConfirmed',false);$a$,''))<>length($a$'availabilityConfirmed',false);$a$) THEN RAISE EXCEPTION 'CONSIGNEE_CODE_SOURCE_MISMATCH: portal_private.client_alternative_inquiry_snapshot_v1'; END IF;
 d:=replace(d,$a$'availabilityConfirmed',false);$a$,$b$'availabilityConfirmed',false)||case when b ? 'consigneeCode' then jsonb_build_object('consigneeCode',b->'consigneeCode') else '{}'::jsonb end;$b$);
 EXECUTE d;
 d:=pg_get_functiondef('portal_private.client_custom_product_inquiry_snapshot_v1(jsonb,boolean)'::regprocedure);
 IF length(d)-length(replace(d,$a$jsonb_object_keys(b))<>21$a$,''))<>length($a$jsonb_object_keys(b))<>21$a$) THEN RAISE EXCEPTION 'CONSIGNEE_CODE_SOURCE_MISMATCH: portal_private.client_custom_product_inquiry_snapshot_v1'; END IF;
 d:=replace(d,$a$jsonb_object_keys(b))<>21$a$,$b$jsonb_object_keys(b-'consigneeCode'))<>21 or not portal_private.client_request_consignee_code_valid_v1(b,b->>'transport')$b$);
 IF length(d)-length(replace(d,$a$'availabilityConfirmed',false);$a$,''))<>length($a$'availabilityConfirmed',false);$a$) THEN RAISE EXCEPTION 'CONSIGNEE_CODE_SOURCE_MISMATCH: portal_private.client_custom_product_inquiry_snapshot_v1'; END IF;
 d:=replace(d,$a$'availabilityConfirmed',false);$a$,$b$'availabilityConfirmed',false)||case when b ? 'consigneeCode' then jsonb_build_object('consigneeCode',b->'consigneeCode') else '{}'::jsonb end;$b$);
 EXECUTE d;
 d:=pg_get_functiondef('portal_private.client_individual_rail_load_inquiry_snapshot_v1(jsonb,boolean)'::regprocedure);
 IF length(d)-length(replace(d,$a$jsonb_object_keys(b))<>21$a$,''))<>length($a$jsonb_object_keys(b))<>21$a$) THEN RAISE EXCEPTION 'CONSIGNEE_CODE_SOURCE_MISMATCH: portal_private.client_individual_rail_load_inquiry_snapshot_v1'; END IF;
 d:=replace(d,$a$jsonb_object_keys(b))<>21$a$,$b$jsonb_object_keys(b-'consigneeCode'))<>21 or not portal_private.client_request_consignee_code_valid_v1(b,b->>'transport')$b$);
 IF length(d)-length(replace(d,$a$'availabilityConfirmed',false);$a$,''))<>length($a$'availabilityConfirmed',false);$a$) THEN RAISE EXCEPTION 'CONSIGNEE_CODE_SOURCE_MISMATCH: portal_private.client_individual_rail_load_inquiry_snapshot_v1'; END IF;
 d:=replace(d,$a$'availabilityConfirmed',false);$a$,$b$'availabilityConfirmed',false)||case when b ? 'consigneeCode' then jsonb_build_object('consigneeCode',b->'consigneeCode') else '{}'::jsonb end;$b$);
 EXECUTE d;
 d:=pg_get_functiondef('portal_private.application_business_row_request_response_base_v1(uuid)'::regprocedure);
 IF length(d)-length(replace(d,$a$'comment',x.comment,'nonbinding',true));$a$,''))<>length($a$'comment',x.comment,'nonbinding',true));$a$) THEN RAISE EXCEPTION 'CONSIGNEE_CODE_SOURCE_MISMATCH: portal_private.application_business_row_request_response_base_v1'; END IF;
 d:=replace(d,$a$'comment',x.comment,'nonbinding',true));$a$,$b$'comment',x.comment,'nonbinding',true)||case when x.consignee_code is not null then jsonb_build_object('consigneeCode',x.consignee_code) else '{}'::jsonb end);$b$);
 EXECUTE d;
 d:=pg_get_functiondef('portal_private.ensure_client_intake_from_application_v1(text)'::regprocedure);
 IF length(d)-length(replace(d,$a$'comment',x.comment,'nonbinding',true));$a$,''))<>length($a$'comment',x.comment,'nonbinding',true));$a$) THEN RAISE EXCEPTION 'CONSIGNEE_CODE_SOURCE_MISMATCH: portal_private.ensure_client_intake_from_application_v1'; END IF;
 d:=replace(d,$a$'comment',x.comment,'nonbinding',true));$a$,$b$'comment',x.comment,'nonbinding',true)||case when x.consignee_code is not null then jsonb_build_object('consigneeCode',x.consignee_code) else '{}'::jsonb end);$b$);
 EXECUTE d;
 d:=pg_get_functiondef('portal_private.client_request_original_terms_v1(uuid)'::regprocedure);
 IF length(d)-length(replace(d,$a$'annualRatePercent',null,'dayCountBasis',null);$a$,''))<>length($a$'annualRatePercent',null,'dayCountBasis',null);$a$) THEN RAISE EXCEPTION 'CONSIGNEE_CODE_SOURCE_MISMATCH: portal_private.client_request_original_terms_v1'; END IF;
 d:=replace(d,$a$'annualRatePercent',null,'dayCountBasis',null);$a$,$b$'annualRatePercent',null,'dayCountBasis',null)||case when x.consignee_code is not null then jsonb_build_object('consigneeCode',x.consignee_code) else '{}'::jsonb end;$b$);
 IF length(d)-length(replace(d,$a$'annualRatePercent',rate,'dayCountBasis',daybasis);$a$,''))<>length($a$'annualRatePercent',rate,'dayCountBasis',daybasis);$a$) THEN RAISE EXCEPTION 'CONSIGNEE_CODE_SOURCE_MISMATCH: portal_private.client_request_original_terms_v1'; END IF;
 d:=replace(d,$a$'annualRatePercent',rate,'dayCountBasis',daybasis);$a$,$b$'annualRatePercent',rate,'dayCountBasis',daybasis)||case when v ? 'consigneeCode' then jsonb_build_object('consigneeCode',v->'consigneeCode') else '{}'::jsonb end;$b$);
 EXECUTE d;
END $migration$;
COMMIT;
