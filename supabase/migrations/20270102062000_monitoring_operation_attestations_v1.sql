-- Additive owner-attested logistics dates only. Never creates/updates shipment,
-- financial, rail/GPS, deal status or document facts. No historical seed.
BEGIN;
CREATE TABLE portal_private.monitoring_operation_events_v1(
  event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  deal_key uuid NOT NULL REFERENCES portal_private.deals(id),
  registration_key uuid NOT NULL REFERENCES portal_private.deal_registrations(id),
  client_key uuid NOT NULL REFERENCES portal_private.clients(id),
  contract_key uuid NOT NULL REFERENCES portal_private.contracts(id),
  revision integer NOT NULL CHECK(revision>0),
  predecessor_id uuid REFERENCES portal_private.monitoring_operation_events_v1(event_id),
  actor_key uuid NOT NULL REFERENCES portal_private.portal_users(id),
  idempotency_key uuid NOT NULL,
  action text NOT NULL CHECK(action IN ('GU12','LOADING_DATE','WAYBILL','DISPATCH','ARRIVAL','UNLOAD')),
  payload jsonb NOT NULL,
  source_kind text NOT NULL DEFAULT 'OWNER_ATTESTATION' CHECK(source_kind='OWNER_ATTESTATION'),
  document_version_key uuid REFERENCES portal_private.document_versions(id),
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE(deal_key,revision), UNIQUE(deal_key,actor_key,idempotency_key),
  CHECK((revision=1 AND predecessor_id IS NULL) OR (revision>1 AND predecessor_id IS NOT NULL)),
  CHECK((action='WAYBILL')=(document_version_key IS NOT NULL))
);
ALTER TABLE portal_private.monitoring_operation_events_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON portal_private.monitoring_operation_events_v1 FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION portal_private.monitoring_operation_immutable_v1() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$BEGIN RAISE EXCEPTION 'MONITORING_OPERATION_IMMUTABLE';END$$;
CREATE TRIGGER monitoring_operation_immutable_v1 BEFORE UPDATE OR DELETE ON portal_private.monitoring_operation_events_v1 FOR EACH ROW EXECUTE FUNCTION portal_private.monitoring_operation_immutable_v1();
CREATE TRIGGER monitoring_operation_no_truncate_v1 BEFORE TRUNCATE ON portal_private.monitoring_operation_events_v1 FOR EACH STATEMENT EXECUTE FUNCTION portal_private.monitoring_operation_immutable_v1();
REVOKE ALL ON FUNCTION portal_private.monitoring_operation_immutable_v1() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER rona_admin_operations_signal_v1 AFTER INSERT ON portal_private.monitoring_operation_events_v1 FOR EACH ROW EXECUTE FUNCTION portal_private.rona_admin_operations_touch_v1('DEALS');
CREATE FUNCTION portal_private.monitoring_operation_date_v1(p_value jsonb) RETURNS date LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $$
DECLARE s text; d date;
BEGIN IF jsonb_typeof(p_value) IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'MONITORING_DATE_INVALID';END IF; s:=p_value#>>'{}'; IF s!~'^\d{4}-\d{2}-\d{2}$' THEN RAISE EXCEPTION 'MONITORING_DATE_INVALID';END IF; d:=s::date;IF to_char(d,'YYYY-MM-DD')<>s THEN RAISE EXCEPTION 'MONITORING_DATE_INVALID';END IF; RETURN d;END$$;
REVOKE ALL ON FUNCTION portal_private.monitoring_operation_date_v1(jsonb) FROM PUBLIC,anon,authenticated,service_role;
-- Admin-only read: narrow projection; cannot grant access to Agent/Client.
CREATE FUNCTION public.owner_monitoring_operation_state_v1(p_deal_id text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,portal_private,public,auth AS $$
DECLARE d portal_private.deals%rowtype; a uuid; latest portal_private.monitoring_operation_events_v1%rowtype; events jsonb; legacy boolean; active boolean;
BEGIN a:=portal_private.owner_r1_actor('ADMIN'); SELECT * INTO STRICT d FROM portal_private.deals WHERE deal_id=p_deal_id;
 SELECT * INTO latest FROM portal_private.monitoring_operation_events_v1 WHERE deal_key=d.id ORDER BY revision DESC LIMIT 1;
 SELECT coalesce(jsonb_agg(jsonb_build_object('eventId',e.event_id,'revision',e.revision,'action',e.action,'payload',e.payload,'sourceKind',e.source_kind,'recordedAt',e.recorded_at) ORDER BY e.revision),'[]'::jsonb) INTO events FROM portal_private.monitoring_operation_events_v1 e WHERE e.deal_key=d.id AND e.client_key=d.client_key AND e.contract_key=d.contract_key;
 legacy:=EXISTS(SELECT 1 FROM portal_private.shipments s WHERE s.deal_key=d.id AND (s.actual_departure_at IS NOT NULL OR s.actual_arrival_at IS NOT NULL OR s.closed_at IS NOT NULL)) OR (EXISTS(SELECT 1 FROM portal_private.rail_xlsx_dislocation_current_position_v1 s WHERE s.effective_deal_key=d.id AND s.position_status='TRUSTED') AND NOT EXISTS(SELECT 1 FROM portal_private.monitoring_operation_events_v1 e WHERE e.deal_key=d.id AND e.action='DISPATCH'));
 active:=d.v IN ('rail','road') AND d.lifecycle_state::text='ACTIVE' AND d.closed_at IS NULL AND upper(d.business_status) IN ('REGISTERED','APPROVED','EXECUTING') AND EXISTS(SELECT 1 FROM portal_private.contracts c WHERE c.id=d.contract_key AND c.client_key=d.client_key AND upper(c.contract_status::text) IN ('ACTIVE','SIGNED','EFFECTIVE')) AND (SELECT count(*) FROM portal_private.deal_registrations r WHERE r.deal_key=d.id)=1 AND NOT legacy;
 RETURN jsonb_build_object('dealId',d.deal_id,'revision',coalesce(latest.revision,0),'eventId',latest.event_id,'events',events,'ownerEntryAvailable',active,'legacyAuthority',legacy,'transport',d.v,'serverBusinessDate',((now() AT TIME ZONE 'Asia/Bishkek')::date)::text,'existingGu12',EXISTS(SELECT 1 FROM portal_private.rail_documents r WHERE r.deal_key=d.id AND upper(r.document_type)='GU-12' AND r.lifecycle_state::text='ACTIVE'));
END$$;
-- Exact current-file identity, not a document-registration or transport confirmation.
-- A retry of existing CMR upload can recover only the exact verified original bytes.
CREATE FUNCTION public.owner_monitoring_waybill_lookup_v1(p_deal_id text,p_sha256 text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,portal_private,public,auth AS $$
DECLARE actor uuid; d portal_private.deals%rowtype; a jsonb; n integer;
BEGIN actor:=portal_private.owner_r1_actor('ADMIN'); IF p_sha256 IS NULL OR p_sha256!~'^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'MONITORING_DOCUMENT_PROOF_REQUIRED'; END IF;
 SELECT * INTO STRICT d FROM portal_private.deals WHERE deal_id=p_deal_id AND v IN ('rail','road') AND lifecycle_state::text='ACTIVE' AND closed_at IS NULL AND upper(business_status) IN ('REGISTERED','APPROVED','EXECUTING');
 SELECT count(*),coalesce(jsonb_agg(jsonb_build_object('documentId',doc.document_id,'kind',upper(doc.document_type),'sha256',dv.sha256,'dealId',d.deal_id)),'[]'::jsonb) INTO n,a FROM portal_private.documents doc JOIN portal_private.document_versions dv ON dv.id=doc.current_version_id AND dv.document_key=doc.id JOIN portal_private.storage_objects so ON so.document_version_key=dv.id AND so.sha256=dv.sha256
 WHERE doc.deal_key=d.id AND doc.client_key=d.client_key AND doc.contract_key=d.contract_key AND upper(doc.document_type)=CASE WHEN d.v='road' THEN 'CMR' ELSE 'SMGS' END AND doc.lifecycle_state::text='ACTIVE' AND doc.authority_state::text IN ('CONFIRMED','VERIFIED') AND dv.is_current AND dv.is_effective AND dv.lifecycle_state::text='ACTIVE' AND dv.authority_state::text IN ('CONFIRMED','VERIFIED') AND dv.sha256=p_sha256 AND so.storage_state='VERIFIED' AND so.content_type='application/pdf' AND so.deal_key=d.id AND so.client_key=d.client_key AND so.contract_key=d.contract_key;
 IF n>1 THEN RAISE EXCEPTION 'MONITORING_DOCUMENT_PROOF_AMBIGUOUS';END IF;
 RETURN jsonb_build_object('dealId',d.deal_id,'sha256',p_sha256,'document',CASE WHEN n=1 THEN a->0 ELSE NULL END);
END$$;
-- Typed owner entry is explicit; the value is not independent external verification.
-- No default, invented or editable date for completed milestones.
CREATE FUNCTION public.owner_monitoring_operation_attest_v1(p_deal_id text,p_expected_revision integer,p_expected_event_id uuid,p_idempotency_key uuid,p_action text,p_payload jsonb,p_confirm boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,portal_private,public,auth AS $$
DECLARE actor uuid; d portal_private.deals%rowtype; reg record; prior portal_private.monitoring_operation_events_v1%rowtype; latest portal_private.monitoring_operation_events_v1%rowtype; vdoc record; version_id uuid; today date:=(now() AT TIME ZONE 'Asia/Bishkek')::date; registration_day date; event_day date; loaded_day date; previous_day date; keys text[]; bill_count integer; signed_ok boolean; outrow portal_private.monitoring_operation_events_v1%rowtype;
BEGIN actor:=portal_private.owner_r1_actor('ADMIN'); IF p_confirm IS DISTINCT FROM true OR p_idempotency_key IS NULL OR p_expected_revision IS NULL OR p_expected_revision<0 OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object' OR p_action NOT IN ('GU12','LOADING_DATE','WAYBILL','DISPATCH','ARRIVAL','UNLOAD') THEN RAISE EXCEPTION 'MONITORING_ATTESTATION_INVALID'; END IF;
 SELECT * INTO STRICT d FROM portal_private.deals WHERE deal_id=p_deal_id FOR UPDATE;
 SELECT * INTO prior FROM portal_private.monitoring_operation_events_v1 WHERE deal_key=d.id AND actor_key=actor AND idempotency_key=p_idempotency_key;
 IF FOUND THEN IF prior.action IS DISTINCT FROM p_action OR prior.payload IS DISTINCT FROM p_payload OR prior.revision<>p_expected_revision+1 OR prior.predecessor_id IS DISTINCT FROM p_expected_event_id OR prior.client_key<>d.client_key OR prior.contract_key<>d.contract_key THEN RAISE EXCEPTION 'MONITORING_IDEMPOTENCY_CONFLICT'; END IF; RETURN jsonb_build_object('dealId',d.deal_id,'eventId',prior.event_id,'revision',prior.revision,'action',prior.action,'sourceKind',prior.source_kind,'recordedAt',prior.recorded_at,'reused',true); END IF;
 IF d.v NOT IN ('rail','road') OR d.lifecycle_state::text<>'ACTIVE' OR d.closed_at IS NOT NULL OR upper(d.business_status) NOT IN ('REGISTERED','APPROVED','EXECUTING') OR NOT EXISTS(SELECT 1 FROM portal_private.contracts c WHERE c.id=d.contract_key AND c.client_key=d.client_key AND upper(c.contract_status::text) IN ('ACTIVE','SIGNED','EFFECTIVE')) THEN RAISE EXCEPTION 'MONITORING_DEAL_NOT_ACTIVE'; END IF;
 SELECT r.id,r.registered_at INTO STRICT reg FROM portal_private.deal_registrations r WHERE r.deal_key=d.id;
 registration_day:=(reg.registered_at AT TIME ZONE 'Asia/Bishkek')::date;
 SELECT * INTO latest FROM portal_private.monitoring_operation_events_v1 WHERE deal_key=d.id ORDER BY revision DESC LIMIT 1;
 IF coalesce(latest.revision,0)<>p_expected_revision OR latest.event_id IS DISTINCT FROM p_expected_event_id THEN RAISE EXCEPTION 'MONITORING_REVISION_CONFLICT'; END IF;
 IF latest.event_id IS NOT NULL AND (latest.registration_key<>reg.id OR latest.client_key<>d.client_key OR latest.contract_key<>d.contract_key) THEN RAISE EXCEPTION 'MONITORING_SCOPE_CONFLICT'; END IF;
 keys:=CASE p_action WHEN 'GU12' THEN ARRAY['number','date'] WHEN 'WAYBILL' THEN ARRAY['number','date','documentId','sha256'] WHEN 'DISPATCH' THEN ARRAY['loadingDate','date'] ELSE ARRAY['date'] END;
 IF (SELECT count(*) FROM jsonb_object_keys(p_payload))<>cardinality(keys) OR NOT p_payload ?& keys THEN RAISE EXCEPTION 'MONITORING_FIELDS_INVALID';END IF;
 event_day:=portal_private.monitoring_operation_date_v1(p_payload->'date');
 IF event_day<registration_day OR (p_action<>'LOADING_DATE' AND event_day>today) THEN RAISE EXCEPTION 'MONITORING_DATE_RANGE';END IF;
 IF p_action IN ('GU12','WAYBILL') AND (jsonb_typeof(p_payload->'number') IS DISTINCT FROM 'string' OR length(p_payload->>'number') NOT BETWEEN 1 AND 120 OR btrim(p_payload->>'number')<>p_payload->>'number' OR p_payload->>'number'~'[[:cntrl:]]') THEN RAISE EXCEPTION 'MONITORING_DOCUMENT_NUMBER_INVALID';END IF;
 -- Existing authoritative milestones are not overridden or duplicated by owner entry.
 IF EXISTS(SELECT 1 FROM portal_private.shipments s WHERE s.deal_key=d.id AND (s.actual_departure_at IS NOT NULL OR s.actual_arrival_at IS NOT NULL OR s.closed_at IS NOT NULL)) THEN RAISE EXCEPTION 'MONITORING_LEGACY_SHIPMENT_FACT_EXISTS';END IF;
 IF EXISTS(SELECT 1 FROM portal_private.rail_xlsx_dislocation_current_position_v1 s WHERE s.effective_deal_key=d.id AND s.position_status='TRUSTED') AND NOT EXISTS(SELECT 1 FROM portal_private.monitoring_operation_events_v1 e WHERE e.deal_key=d.id AND e.action='DISPATCH') THEN RAISE EXCEPTION 'MONITORING_LEGACY_RAIL_FACT_EXISTS'; END IF;
 IF p_action='GU12' AND (d.v<>'rail' OR EXISTS(SELECT 1 FROM portal_private.rail_documents r WHERE r.deal_key=d.id AND upper(r.document_type)='GU-12' AND r.lifecycle_state::text='ACTIVE')) THEN RAISE EXCEPTION 'MONITORING_GU12_SOURCE_CONFLICT';END IF;
 IF p_action IN ('GU12','LOADING_DATE','WAYBILL') AND EXISTS(SELECT 1 FROM portal_private.monitoring_operation_events_v1 e WHERE e.deal_key=d.id AND e.action='DISPATCH') THEN RAISE EXCEPTION 'MONITORING_ALREADY_DISPATCHED';END IF;
 IF p_action IN ('DISPATCH','ARRIVAL','UNLOAD') AND EXISTS(SELECT 1 FROM portal_private.monitoring_operation_events_v1 e WHERE e.deal_key=d.id AND e.action=p_action) THEN RAISE EXCEPTION 'MONITORING_MILESTONE_ALREADY_ATTESTED';END IF;
 IF p_action='WAYBILL' THEN
   IF jsonb_typeof(p_payload->'documentId') IS DISTINCT FROM 'string' OR jsonb_typeof(p_payload->'sha256') IS DISTINCT FROM 'string' OR p_payload->>'sha256'!~'^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'MONITORING_DOCUMENT_PROOF_REQUIRED'; END IF;
   SELECT doc.id,dv.id version_id INTO STRICT vdoc FROM portal_private.documents doc JOIN portal_private.document_versions dv ON dv.id=doc.current_version_id AND dv.document_key=doc.id JOIN portal_private.storage_objects so ON so.document_version_key=dv.id AND so.sha256=dv.sha256
    WHERE doc.document_id=p_payload->>'documentId' AND doc.deal_key=d.id AND doc.client_key=d.client_key AND doc.contract_key=d.contract_key AND upper(doc.document_type)=CASE WHEN d.v='road' THEN 'CMR' ELSE 'SMGS' END AND doc.lifecycle_state::text='ACTIVE' AND doc.authority_state::text IN ('CONFIRMED','VERIFIED') AND dv.is_current AND dv.is_effective AND dv.lifecycle_state::text='ACTIVE' AND dv.authority_state::text IN ('CONFIRMED','VERIFIED') AND dv.sha256=p_payload->>'sha256' AND so.storage_state='VERIFIED' AND so.content_type='application/pdf' AND so.deal_key=d.id AND so.client_key=d.client_key AND so.contract_key=d.contract_key FOR SHARE OF doc,dv,so;
   version_id:=vdoc.version_id;
   IF EXISTS(SELECT 1 FROM portal_private.monitoring_operation_events_v1 e WHERE e.deal_key=d.id AND e.action='WAYBILL' AND e.document_version_key=version_id) THEN RAISE EXCEPTION 'MONITORING_DOCUMENT_ALREADY_ATTESTED';END IF;
 END IF;
 IF p_action='DISPATCH' THEN
   loaded_day:=portal_private.monitoring_operation_date_v1(p_payload->'loadingDate'); IF loaded_day<registration_day OR event_day<loaded_day THEN RAISE EXCEPTION 'MONITORING_MILESTONE_ORDER';END IF;
   SELECT EXISTS(SELECT 1 FROM portal_private.owner_deal_workflow w JOIN portal_private.owner_deal_documents odd ON odd.deal_key=w.deal_key AND odd.document_key=w.signed_supplement_document_key AND odd.document_kind='SIGNED_ADDENDUM' AND odd.checked_by_admin JOIN portal_private.documents doc ON doc.id=odd.document_key AND doc.deal_key=d.id AND doc.client_key=d.client_key AND doc.contract_key=d.contract_key JOIN portal_private.document_versions dv ON dv.id=doc.current_version_id AND dv.document_key=doc.id WHERE w.deal_key=d.id AND w.signed_supplement_checked_at IS NOT NULL AND w.product_confirmed_at IS NOT NULL AND w.quantity_confirmed_at IS NOT NULL AND doc.lifecycle_state::text='ACTIVE' AND doc.authority_state::text IN ('CONFIRMED','VERIFIED') AND dv.is_current AND dv.is_effective AND dv.authority_state::text IN ('CONFIRMED','VERIFIED') AND dv.lifecycle_state::text='ACTIVE') INTO signed_ok;
   IF NOT signed_ok OR NOT EXISTS(SELECT 1 FROM portal_private.monitoring_operation_events_v1 e WHERE e.deal_key=d.id AND e.action='LOADING_DATE') OR (d.v='rail' AND NOT EXISTS(SELECT 1 FROM portal_private.monitoring_operation_events_v1 e WHERE e.deal_key=d.id AND e.action='GU12')) THEN RAISE EXCEPTION 'MONITORING_DISPATCH_PREREQUISITES'; END IF;
   SELECT count(*) INTO bill_count FROM portal_private.monitoring_operation_events_v1 e JOIN portal_private.document_versions dv ON dv.id=e.document_version_key AND dv.is_current AND dv.is_effective JOIN portal_private.documents doc ON doc.id=dv.document_key AND doc.current_version_id=dv.id AND doc.deal_key=d.id WHERE e.deal_key=d.id AND e.action='WAYBILL' AND (e.payload->>'date')::date<=event_day AND doc.lifecycle_state::text='ACTIVE' AND doc.authority_state::text IN ('CONFIRMED','VERIFIED') AND dv.lifecycle_state::text='ACTIVE' AND dv.authority_state::text IN ('CONFIRMED','VERIFIED');
   IF bill_count<1 THEN RAISE EXCEPTION 'MONITORING_WAYBILL_CURRENT_REQUIRED';END IF;
   -- Road shipment-wide statement requires actual manifests/assignments, not a single CMR.
   IF d.v='road' AND NOT EXISTS(SELECT 1 FROM portal_private.road_delivery_manifest_v1 m WHERE m.deal_key=d.id AND m.expected_vehicle_count>0 AND EXISTS(SELECT 1 FROM portal_private.documents manifest_doc JOIN portal_private.document_versions manifest_ver ON manifest_ver.id=manifest_doc.current_version_id AND manifest_ver.document_key=manifest_doc.id WHERE manifest_doc.id::text||':'||manifest_ver.id::text=m.source_doc_ref AND manifest_doc.deal_key=d.id AND manifest_doc.client_key=d.client_key AND manifest_doc.contract_key=d.contract_key AND upper(manifest_doc.document_type)='ROAD_DELIVERY_MANIFEST' AND manifest_doc.lifecycle_state::text='ACTIVE' AND manifest_doc.authority_state::text IN ('CONFIRMED','VERIFIED') AND manifest_ver.is_current AND manifest_ver.is_effective AND manifest_ver.lifecycle_state::text='ACTIVE' AND manifest_ver.authority_state::text IN ('CONFIRMED','VERIFIED')) AND m.expected_vehicle_count=(SELECT count(*) FROM portal_private.road_vehicle_assignments_v1 a WHERE a.deal_key=d.id AND a.revoked_at IS NULL) AND NOT EXISTS(SELECT 1 FROM portal_private.road_vehicle_assignments_v1 a WHERE a.deal_key=d.id AND NOT EXISTS(SELECT 1 FROM portal_private.monitoring_operation_events_v1 e JOIN portal_private.document_versions dv ON dv.id=e.document_version_key AND dv.is_current AND dv.is_effective WHERE e.deal_key=d.id AND e.action='WAYBILL' AND dv.document_key=a.cmr_document_key AND e.payload->>'number'=a.cmr_number))) THEN RAISE EXCEPTION 'MONITORING_ROAD_MANIFEST_REQUIRED'; END IF;
 END IF;
 IF p_action IN ('ARRIVAL','UNLOAD') THEN
   SELECT (e.payload->>'date')::date INTO previous_day FROM portal_private.monitoring_operation_events_v1 e WHERE e.deal_key=d.id AND e.action=CASE WHEN p_action='ARRIVAL' THEN 'DISPATCH' ELSE 'ARRIVAL' END;
   IF previous_day IS NULL OR previous_day>event_day THEN RAISE EXCEPTION 'MONITORING_MILESTONE_ORDER'; END IF;
 END IF;
 INSERT INTO portal_private.monitoring_operation_events_v1(deal_key,registration_key,client_key,contract_key,revision,predecessor_id,actor_key,idempotency_key,action,payload,document_version_key) VALUES(d.id,reg.id,d.client_key,d.contract_key,p_expected_revision+1,p_expected_event_id,actor,p_idempotency_key,p_action,p_payload,version_id) RETURNING * INTO outrow;
 INSERT INTO portal_private.audit_events(actor_user_id,actor_role,action,entity_type,entity_id,metadata) VALUES(actor,'ADMIN','MONITORING_OWNER_ATTESTATION','DEAL',d.deal_id,jsonb_build_object('operation',p_action,'eventId',outrow.event_id,'revision',outrow.revision,'sourceKind','OWNER_ATTESTATION'));
 RETURN jsonb_build_object('dealId',d.deal_id,'eventId',outrow.event_id,'revision',outrow.revision,'action',outrow.action,'sourceKind',outrow.source_kind,'recordedAt',outrow.recorded_at,'reused',false);
END$$;
REVOKE ALL ON FUNCTION public.owner_monitoring_waybill_lookup_v1(text,text),public.owner_monitoring_operation_state_v1(text),public.owner_monitoring_operation_attest_v1(text,integer,uuid,uuid,text,jsonb,boolean) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.owner_monitoring_waybill_lookup_v1(text,text),public.owner_monitoring_operation_state_v1(text),public.owner_monitoring_operation_attest_v1(text,integer,uuid,uuid,text,jsonb,boolean) TO authenticated;
COMMIT;
