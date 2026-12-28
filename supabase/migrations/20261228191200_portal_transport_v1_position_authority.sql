-- Only actual, source-verified coordinates can be written. No active assignments are created here.
BEGIN;
CREATE FUNCTION portal_private.road_assignment_validate_v1() RETURNS trigger
LANGUAGE plpgsql SET search_path='pg_catalog','portal_private' AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM portal_private.deals d WHERE d.id=NEW.deal_key AND d.v='road') THEN
  RAISE EXCEPTION 'ROAD_DEAL_REQUIRED'; END IF;
 IF NEW.cmr_document_key IS NOT NULL AND NOT EXISTS(SELECT 1 FROM portal_private.documents doc
  JOIN portal_private.deals d ON d.id=NEW.deal_key WHERE doc.id=NEW.cmr_document_key AND doc.deal_key=d.id
  AND doc.client_key=d.client_key AND doc.contract_key=d.contract_key AND upper(doc.document_type)='CMR'
  AND doc.authority_state::text IN ('VERIFIED','CONFIRMED') AND doc.lifecycle_state::text='ACTIVE') THEN
  RAISE EXCEPTION 'CMR_SOURCE_SCOPE_CONFLICT'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER road_assignment_validate_v1 BEFORE INSERT OR UPDATE ON portal_private.road_vehicle_assignments_v1 FOR EACH ROW EXECUTE FUNCTION portal_private.road_assignment_validate_v1();
CREATE FUNCTION portal_private.road_record_traccar_v1(p_device_sha text,p_lon double precision,p_lat double precision,p_at timestamptz) RETURNS boolean
LANGUAGE plpgsql SET search_path='pg_catalog','portal_private' AS $$
DECLARE a portal_private.road_vehicle_assignments_v1%rowtype; previous portal_private.road_positions_v1%rowtype; source text;
BEGIN
 IF p_device_sha IS NULL OR p_device_sha !~ '^[0-9a-f]{64}$' OR p_lat IS NULL OR p_lon IS NULL
  OR NOT(p_lat BETWEEN -90 AND 90 AND p_lon BETWEEN -180 AND 180) OR p_at IS NULL
  OR p_at>now()+interval '5 minutes' OR p_at<now()-interval '7 days' THEN RETURN false; END IF;
 -- A configured token is usable only during an explicitly consented operational assignment, never outside the shipment.
 SELECT va.* INTO a FROM portal_private.road_vehicle_assignments_v1 va JOIN portal_private.deals d ON d.id=va.deal_key
 WHERE va.device_token_sha256=p_device_sha AND va.tracking_consent_confirmed_at IS NOT NULL
 AND va.tracking_consent_confirmed_at<=p_at AND va.revoked_at IS NULL AND now() BETWEEN va.active_from AND va.active_until
 AND p_at BETWEEN va.active_from AND va.active_until AND d.v='road' AND d.closed_at IS NULL
 AND d.lifecycle_state::text='ACTIVE' AND upper(d.business_status) NOT IN ('CANCELLED','CANCELED','CLOSED','COMPLETED')
 FOR UPDATE OF va;
 IF NOT FOUND THEN RETURN false; END IF;
 SELECT * INTO previous FROM portal_private.road_positions_v1 WHERE assignment_key=a.id AND source_kind='TRACCAR' AND observed_at=p_at;
 IF FOUND THEN RETURN previous.longitude=p_lon AND previous.latitude=p_lat; END IF;
 -- Rate limit persistent writes from a single vehicle; duplicates are accepted idempotently above.
 IF (SELECT count(*) FROM portal_private.road_positions_v1 WHERE assignment_key=a.id AND received_at>now()-interval '1 minute')>=12 THEN RETURN false; END IF;
 source:=encode(extensions.digest(a.id::text||'|'||p_at::text||'|'||p_lon::text||'|'||p_lat::text,'sha256'),'hex');
 INSERT INTO portal_private.road_positions_v1(assignment_key,source_kind,source_ref,observed_at,longitude,latitude)
 VALUES(a.id,'TRACCAR',source,p_at,p_lon,p_lat);
 RETURN true;
END $$;
-- Carrier import must use an existing, currently verified RONA document for the same road deal/contract/client.
-- An authenticated administrative review is required; no arbitrary client-supplied coordinates or unverified mail are accepted.
CREATE FUNCTION public.owner_record_road_carrier_position_v1(p_assignment_key uuid,p_document_key uuid,p_row_key text,p_lon double precision,p_lat double precision,p_at timestamptz) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='pg_catalog','portal_private','public','auth' AS $$
DECLARE actor uuid; a portal_private.road_vehicle_assignments_v1%rowtype; previous portal_private.road_positions_v1%rowtype; source text;
BEGIN
 actor:=portal_private.owner_r1_actor('ADMIN');
 IF actor IS NULL OR p_row_key IS NULL OR length(btrim(p_row_key)) NOT BETWEEN 1 AND 100 OR p_lat IS NULL OR p_lon IS NULL
  OR NOT(p_lat BETWEEN -90 AND 90 AND p_lon BETWEEN -180 AND 180) OR p_at IS NULL OR p_at>now()+interval '5 minutes'
  THEN RAISE EXCEPTION 'ROAD_CARRIER_POSITION_INVALID'; END IF;
 SELECT va.* INTO a FROM portal_private.road_vehicle_assignments_v1 va JOIN portal_private.deals d ON d.id=va.deal_key JOIN portal_private.documents doc ON doc.id=p_document_key
 WHERE va.id=p_assignment_key AND d.v='road' AND d.lifecycle_state::text='ACTIVE' AND d.closed_at IS NULL
 AND upper(d.business_status) NOT IN ('CANCELLED','CANCELED','CLOSED','COMPLETED')
 AND p_at BETWEEN va.active_from AND va.active_until AND (va.revoked_at IS NULL OR p_at<=va.revoked_at) AND doc.deal_key=d.id AND doc.client_key=d.client_key AND doc.contract_key=d.contract_key
 AND upper(doc.document_type)='ROAD_CARRIER_POSITION_REPORT' AND doc.authority_state::text IN ('VERIFIED','CONFIRMED') AND doc.lifecycle_state::text='ACTIVE'
 AND doc.current_version_id IS NOT NULL
 AND EXISTS(SELECT 1 FROM portal_private.document_versions dv WHERE dv.id=doc.current_version_id AND dv.document_key=doc.id AND dv.is_current AND dv.authority_state::text IN ('VERIFIED','CONFIRMED'))
 FOR UPDATE OF va;
 IF NOT FOUND THEN RAISE EXCEPTION 'ROAD_CARRIER_SOURCE_SCOPE_DENIED'; END IF;
 source:=p_document_key::text||':'||(SELECT current_version_id::text FROM portal_private.documents WHERE id=p_document_key)||':'||btrim(p_row_key);
 SELECT * INTO previous FROM portal_private.road_positions_v1 WHERE assignment_key=a.id AND source_kind='CARRIER_CONFIRMED' AND source_ref=source;
 IF FOUND THEN IF previous.longitude=p_lon AND previous.latitude=p_lat AND previous.observed_at=p_at THEN RETURN true; END IF;
  RAISE EXCEPTION 'ROAD_CARRIER_SOURCE_CONFLICT'; END IF;
 INSERT INTO portal_private.road_positions_v1(assignment_key,source_kind,source_ref,observed_at,longitude,latitude)
 VALUES(a.id,'CARRIER_CONFIRMED',source,p_at,p_lon,p_lat);
 INSERT INTO portal_private.audit_events(actor_user_id,actor_role,action,entity_type,entity_id,metadata)
 VALUES(actor,'ADMIN','ROAD_CARRIER_POSITION_CONFIRMED','DEAL',(SELECT deal_id FROM portal_private.deals WHERE id=a.deal_key),jsonb_build_object('assignment_key',a.id,'source_reference',source,'observed_at',p_at));
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION portal_private.road_assignment_validate_v1(),portal_private.road_record_traccar_v1(text,double precision,double precision,timestamptz) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.owner_record_road_carrier_position_v1(uuid,uuid,text,double precision,double precision,timestamptz) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.owner_record_road_carrier_position_v1(uuid,uuid,text,double precision,double precision,timestamptz) TO authenticated;
COMMIT;
