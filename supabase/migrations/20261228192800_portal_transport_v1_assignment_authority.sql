-- Source-bound road vehicle enrollment and plan acceptance. No vehicle, consent, coordinates or credentials seeded.
BEGIN;
CREATE FUNCTION portal_private.road_verified_doc_ref_v1(p_deal uuid,p_document_id text,p_kind text DEFAULT NULL) RETURNS text
LANGUAGE plpgsql STABLE SET search_path='pg_catalog','portal_private' AS $$
DECLARE ref text;
BEGIN
 SELECT doc.id::text||':'||dv.id::text INTO STRICT ref FROM portal_private.deals d JOIN portal_private.documents doc ON doc.deal_key=d.id AND doc.client_key=d.client_key AND doc.contract_key=d.contract_key
 JOIN portal_private.document_versions dv ON dv.id=doc.current_version_id AND dv.document_key=doc.id
 WHERE d.id=p_deal AND d.v='road' AND doc.document_id=p_document_id AND ((p_kind IS NULL AND upper(doc.document_type) IN ('CMR','ROAD_VEHICLE_ASSIGNMENT_SOURCE','ROAD_ROUTE_SOURCE','ROAD_CARRIER_POSITION_REPORT','ROAD_DELIVERY_MANIFEST')) OR (p_kind IS NOT NULL AND upper(doc.document_type)=p_kind))
 AND doc.lifecycle_state::text='ACTIVE' AND doc.authority_state::text IN ('CONFIRMED','VERIFIED') AND dv.is_current AND dv.is_effective
 AND dv.lifecycle_state::text='ACTIVE' AND dv.authority_state::text IN ('CONFIRMED','VERIFIED');
 RETURN ref;
EXCEPTION WHEN no_data_found OR too_many_rows THEN RAISE EXCEPTION 'ROAD_DOCUMENT_SOURCE_SCOPE_REQUIRED';
END $$;
CREATE FUNCTION public.owner_road_assign_vehicle_v1(p_deal_id text,p_vehicle_number text,p_source_document_id text,p_source_row text,p_actual_load_tonnes numeric,p_active_from timestamptz,p_active_until timestamptz,p_cmr_document_id text DEFAULT NULL,p_cmr_number text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='pg_catalog','portal_private','public','auth' AS $$
DECLARE actor uuid; d uuid; ref text; cmr_ref text; cmr_key uuid; a portal_private.road_vehicle_assignments_v1%rowtype;
BEGIN
 actor:=portal_private.owner_r1_actor('ADMIN');
 IF p_vehicle_number IS NULL OR length(btrim(p_vehicle_number)) NOT BETWEEN 1 AND 100 OR p_vehicle_number~'[[:cntrl:]]' OR p_source_row IS NULL OR length(btrim(p_source_row)) NOT BETWEEN 1 AND 100 OR p_source_row~'[[:cntrl:]]'
 OR p_active_from IS NULL OR p_active_until IS NULL OR p_active_until<=p_active_from OR (p_actual_load_tonnes IS NOT NULL AND p_actual_load_tonnes<=0)
 OR ((p_cmr_document_id IS NULL)<>(p_cmr_number IS NULL)) OR (p_cmr_number IS NOT NULL AND length(btrim(p_cmr_number)) NOT BETWEEN 1 AND 120) THEN RAISE EXCEPTION 'ROAD_ASSIGNMENT_INPUT_INVALID'; END IF;
 SELECT id INTO d FROM portal_private.deals WHERE deal_id=p_deal_id AND v='road' AND lifecycle_state::text='ACTIVE' AND closed_at IS NULL AND upper(business_status) NOT IN ('CANCELLED','CANCELED','CLOSED','COMPLETED') FOR UPDATE;
 IF d IS NULL THEN RAISE EXCEPTION 'ROAD_DEAL_REQUIRED'; END IF;
 ref:=portal_private.road_verified_doc_ref_v1(d,p_source_document_id)||':'||btrim(p_source_row);
 IF p_cmr_document_id IS NOT NULL THEN cmr_ref:=portal_private.road_verified_doc_ref_v1(d,p_cmr_document_id,'CMR');cmr_key:=split_part(cmr_ref,':',1)::uuid; END IF;
 SELECT * INTO a FROM portal_private.road_vehicle_assignments_v1 WHERE deal_key=d AND vehicle_number=btrim(p_vehicle_number) FOR UPDATE;
 IF FOUND THEN
  IF a.source_reference<>ref OR a.actual_load_tonnes IS DISTINCT FROM p_actual_load_tonnes OR a.active_from<>p_active_from OR a.active_until<>p_active_until OR a.cmr_document_key IS DISTINCT FROM cmr_key OR a.cmr_number IS DISTINCT FROM p_cmr_number THEN RAISE EXCEPTION 'ROAD_ASSIGNMENT_SOURCE_CONFLICT'; END IF;
  RETURN jsonb_build_object('assignmentId',a.id,'created',false);
 END IF;
 INSERT INTO portal_private.road_vehicle_assignments_v1(deal_key,vehicle_number,actual_load_tonnes,cmr_document_key,cmr_number,source_reference,active_from,active_until)
 VALUES(d,btrim(p_vehicle_number),p_actual_load_tonnes,cmr_key,p_cmr_number,ref,p_active_from,p_active_until) RETURNING * INTO a;
 INSERT INTO portal_private.audit_events(actor_user_id,actor_role,action,entity_type,entity_id,metadata) VALUES(actor,'ADMIN','ROAD_VEHICLE_SOURCE_CONFIRMED','DEAL',p_deal_id,jsonb_build_object('assignment_id',a.id,'source_reference',ref,'cmr_source',cmr_ref));
 RETURN jsonb_build_object('assignmentId',a.id,'created',true);
END $$;
CREATE FUNCTION public.owner_road_confirm_route_v1(p_deal_id text,p_source_document_id text,p_source_row text,p_plan jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='pg_catalog','portal_private','public','auth' AS $$
DECLARE actor uuid; d uuid; ref text; existing portal_private.road_route_authority_v1%rowtype;
BEGIN
 actor:=portal_private.owner_r1_actor('ADMIN');
 IF p_source_row IS NULL OR length(btrim(p_source_row)) NOT BETWEEN 1 AND 100 OR p_source_row~'[[:cntrl:]]' THEN RAISE EXCEPTION 'ROAD_ROUTE_SOURCE_REQUIRED'; END IF;
 SELECT id INTO d FROM portal_private.deals WHERE deal_id=p_deal_id AND v='road' AND lifecycle_state::text='ACTIVE' AND closed_at IS NULL AND upper(business_status) NOT IN ('CANCELLED','CANCELED','CLOSED','COMPLETED') FOR UPDATE;
 IF d IS NULL THEN RAISE EXCEPTION 'ROAD_DEAL_REQUIRED'; END IF;
 ref:=portal_private.road_verified_doc_ref_v1(d,p_source_document_id)||':'||btrim(p_source_row);
 SELECT * INTO existing FROM portal_private.road_route_authority_v1 WHERE deal_key=d FOR UPDATE;
 IF FOUND AND existing.source_reference=ref THEN IF existing.plan_geojson IS DISTINCT FROM p_plan THEN RAISE EXCEPTION 'ROAD_ROUTE_SOURCE_CONFLICT'; END IF; RETURN jsonb_build_object('dealId',p_deal_id,'changed',false); END IF;
 INSERT INTO portal_private.road_route_authority_v1(deal_key,plan_geojson,source_reference,confirmed_at) VALUES(d,p_plan,ref,now()) ON CONFLICT(deal_key) DO UPDATE SET plan_geojson=excluded.plan_geojson,source_reference=excluded.source_reference,confirmed_at=excluded.confirmed_at;
 INSERT INTO portal_private.audit_events(actor_user_id,actor_role,action,entity_type,entity_id,metadata) VALUES(actor,'ADMIN','ROAD_PLAN_SOURCE_CONFIRMED','DEAL',p_deal_id,jsonb_build_object('source_reference',ref));
 RETURN jsonb_build_object('dealId',p_deal_id,'changed',true);
END $$;
-- Consent must be current, explicit, recorded, and linked to this deal; one credential per trip, not a general location tracker.
CREATE FUNCTION public.owner_road_issue_device_v1(p_assignment_id uuid,p_consent_document_id text,p_consent_at timestamptz) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='pg_catalog','portal_private','public','auth' AS $$
DECLARE actor uuid; a portal_private.road_vehicle_assignments_v1%rowtype; ref text; token text;
BEGIN
 actor:=portal_private.owner_r1_actor('ADMIN');
 SELECT va.* INTO a FROM portal_private.road_vehicle_assignments_v1 va JOIN portal_private.deals d ON d.id=va.deal_key WHERE va.id=p_assignment_id AND d.v='road' AND d.lifecycle_state::text='ACTIVE' AND d.closed_at IS NULL AND upper(d.business_status) NOT IN ('CANCELLED','CANCELED','CLOSED','COMPLETED') FOR UPDATE OF va;
 IF NOT FOUND OR a.revoked_at IS NOT NULL OR a.device_token_sha256 IS NOT NULL OR a.active_until<=now() OR p_consent_at IS NULL OR p_consent_at>now() OR p_consent_at>a.active_until THEN RAISE EXCEPTION 'ROAD_DEVICE_ENROLLMENT_DENIED'; END IF;
 ref:=portal_private.road_verified_doc_ref_v1(a.deal_key,p_consent_document_id,'ROAD_TRACKING_CONSENT');
 token:=encode(extensions.gen_random_bytes(32),'hex');
 UPDATE portal_private.road_vehicle_assignments_v1 SET tracking_consent_confirmed_at=p_consent_at,device_token_sha256=encode(extensions.digest(token,'sha256'),'hex') WHERE id=a.id;
 INSERT INTO portal_private.audit_events(actor_user_id,actor_role,action,entity_type,entity_id,metadata) VALUES(actor,'ADMIN','ROAD_DEVICE_ENROLLED','DEAL',(SELECT deal_id FROM portal_private.deals WHERE id=a.deal_key),jsonb_build_object('assignment_id',a.id,'consent_source',ref,'consent_time',p_consent_at));
 -- One-time credential returned only to this authenticated admin; neither audit nor projection includes raw token.
 RETURN jsonb_build_object('assignmentId',a.id,'deviceId',token,'activeUntil',a.active_until);
END $$;
CREATE FUNCTION public.owner_road_revoke_vehicle_v1(p_assignment_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='pg_catalog','portal_private','public','auth' AS $$
DECLARE actor uuid; a portal_private.road_vehicle_assignments_v1%rowtype;
BEGIN actor:=portal_private.owner_r1_actor('ADMIN');SELECT * INTO a FROM portal_private.road_vehicle_assignments_v1 WHERE id=p_assignment_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'ROAD_ASSIGNMENT_NOT_FOUND'; END IF;
 IF a.revoked_at IS NULL THEN UPDATE portal_private.road_vehicle_assignments_v1 SET revoked_at=now() WHERE id=a.id;INSERT INTO portal_private.audit_events(actor_user_id,actor_role,action,entity_type,entity_id,metadata) VALUES(actor,'ADMIN','ROAD_VEHICLE_TRACKING_REVOKED','DEAL',(SELECT deal_id FROM portal_private.deals WHERE id=a.deal_key),jsonb_build_object('assignment_id',a.id));END IF;
 RETURN jsonb_build_object('assignmentId',a.id,'revoked',true);
END $$;
REVOKE ALL ON FUNCTION portal_private.road_verified_doc_ref_v1(uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.owner_road_assign_vehicle_v1(text,text,text,text,numeric,timestamptz,timestamptz,text,text),public.owner_road_confirm_route_v1(text,text,text,jsonb),public.owner_road_issue_device_v1(uuid,text,timestamptz),public.owner_road_revoke_vehicle_v1(uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.owner_road_assign_vehicle_v1(text,text,text,text,numeric,timestamptz,timestamptz,text,text),public.owner_road_confirm_route_v1(text,text,text,jsonb),public.owner_road_issue_device_v1(uuid,text,timestamptz),public.owner_road_revoke_vehicle_v1(uuid) TO authenticated;
COMMIT;
