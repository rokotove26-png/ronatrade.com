BEGIN;
CREATE TABLE portal_private.monitoring_smgs_upload_events_v1(
 event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),deal_key uuid NOT NULL REFERENCES portal_private.deals(id),
 client_key uuid NOT NULL REFERENCES portal_private.clients(id),contract_key uuid NOT NULL REFERENCES portal_private.contracts(id),actor_user_id uuid NOT NULL REFERENCES portal_private.portal_users(id),
 expected_revision integer NOT NULL CHECK(expected_revision>=0),expected_event_id uuid,idempotency_key text NOT NULL CHECK(idempotency_key~'^[A-Za-z0-9._:-]{1,150}$'),
 document_key uuid NOT NULL UNIQUE REFERENCES portal_private.documents(id),version_key uuid NOT NULL UNIQUE REFERENCES portal_private.document_versions(id),
 object_id uuid NOT NULL UNIQUE,sha256 text NOT NULL UNIQUE CHECK(sha256~'^[0-9a-f]{64}$'),filename text NOT NULL CHECK(length(filename) BETWEEN 5 AND 240),byte_size integer NOT NULL CHECK(byte_size BETWEEN 6 AND 20971520),uploaded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(actor_user_id,idempotency_key)
);
ALTER TABLE portal_private.monitoring_smgs_upload_events_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON portal_private.monitoring_smgs_upload_events_v1 FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION portal_private.monitoring_smgs_upload_immutable_v1() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$BEGIN RAISE EXCEPTION 'MONITOR_SMGS_UPLOAD_IMMUTABLE';END $$;
REVOKE ALL ON FUNCTION portal_private.monitoring_smgs_upload_immutable_v1() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER monitoring_smgs_upload_immutable_v1 BEFORE UPDATE OR DELETE ON portal_private.monitoring_smgs_upload_events_v1 FOR EACH ROW EXECUTE FUNCTION portal_private.monitoring_smgs_upload_immutable_v1();
CREATE TRIGGER monitoring_smgs_upload_no_truncate_v1 BEFORE TRUNCATE ON portal_private.monitoring_smgs_upload_events_v1 FOR EACH STATEMENT EXECUTE FUNCTION portal_private.monitoring_smgs_upload_immutable_v1();
CREATE TRIGGER monitoring_smgs_upload_signal_v1 AFTER INSERT ON portal_private.monitoring_smgs_upload_events_v1 FOR EACH ROW EXECUTE FUNCTION portal_private.rona_admin_operations_touch_v1('DOCUMENTS');
-- Separate feature activation, exact new monitoring registration and signed contract.
CREATE TABLE portal_private.monitoring_smgs_activation_v1(singleton boolean primary key default true check(singleton),enabled boolean not null default false,approval_reference text,check(not enabled or nullif(btrim(approval_reference),'') is not null));
INSERT INTO portal_private.monitoring_smgs_activation_v1 VALUES(true,false,null);
ALTER TABLE portal_private.monitoring_smgs_activation_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON portal_private.monitoring_smgs_activation_v1 FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION portal_private.monitoring_smgs_deal_scope_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_imp uuid,p_client text,p_contract text,p_deal text) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,portal_private AS $$
DECLARE d record;
BEGIN
 IF p_imp IS NOT NULL OR 1<>(SELECT count(*) FROM portal_private.resolve_portal_auth(p_auth,p_sid) a JOIN auth.sessions s ON s.id=p_sid AND s.user_id=p_auth WHERE a.portal_user_id=p_actor AND a.session_allowed AND 'ADMIN'=any(a.roles::text[]) AND (s.not_after IS NULL OR s.not_after>now())) THEN RAISE EXCEPTION 'MONITOR_SMGS_SCOPE_DENIED';END IF;
 PERFORM 1 FROM portal_private.monitoring_smgs_activation_v1 WHERE singleton AND enabled FOR SHARE;IF NOT FOUND THEN RAISE EXCEPTION 'MONITOR_SMGS_NOT_ENABLED';END IF;
 SELECT z.id,z.client_key INTO STRICT d FROM portal_private.deals z JOIN portal_private.clients c ON c.id=z.client_key JOIN portal_private.contracts t ON t.id=z.contract_key AND t.client_key=c.id JOIN portal_private.monitoring_deal_registrations_v1 m ON m.deal_key=z.id WHERE z.deal_id=p_deal AND c.client_id=p_client AND t.contract_id=p_contract AND z.v='rail' AND z.lifecycle_state::text='ACTIVE' AND z.authority_state::text IN ('CONFIRMED','VERIFIED') AND z.closed_at IS NULL AND upper(z.business_status) IN ('REGISTERED','APPROVED','EXECUTING') AND c.lifecycle_state::text='ACTIVE' AND c.authority_state::text IN ('CONFIRMED','VERIFIED') AND t.lifecycle_state::text='ACTIVE' AND t.authority_state::text IN ('CONFIRMED','VERIFIED') AND t.contract_status::text='ACTIVE' AND t.signed_contract_confirmed_at IS NOT NULL AND nullif(btrim(t.current_external_contract_number),'') IS NOT NULL AND (t.effective_from IS NULL OR t.effective_from<=(now() AT TIME ZONE 'Asia/Bishkek')::date) AND (t.effective_to IS NULL OR t.effective_to>=(now() AT TIME ZONE 'Asia/Bishkek')::date) AND portal_private.monitoring_registration_link_valid_v1(m.application_key,m.deal_key) AND NOT EXISTS(SELECT 1 FROM portal_private.monitoring_operation_events_v1 e WHERE e.deal_key=z.id AND e.action='DISPATCH') AND NOT EXISTS(SELECT 1 FROM portal_private.shipments sh WHERE sh.deal_key=z.id AND (sh.actual_departure_at IS NOT NULL OR sh.actual_arrival_at IS NOT NULL OR sh.closed_at IS NOT NULL)) AND NOT EXISTS(SELECT 1 FROM portal_private.rail_xlsx_dislocation_current_position_v1 p WHERE p.effective_deal_key=z.id AND p.position_status='TRUSTED') FOR UPDATE OF z;
 PERFORM portal_private.assert_new_business_cooperation_v1(d.client_key); RETURN d.id;
EXCEPTION WHEN no_data_found OR too_many_rows THEN RAISE EXCEPTION 'MONITOR_SMGS_SCOPE_DENIED';END $$;
REVOKE ALL ON FUNCTION portal_private.monitoring_smgs_deal_scope_v1(uuid,uuid,uuid,uuid,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
-- Capability is independently rechecked in the send transaction. No client
-- write, no new role or authority; private deal key is for exact object path only.
CREATE FUNCTION portal_private.monitoring_smgs_upload_scope_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_imp uuid,p_client text,p_contract text,p_deal text) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,portal_private AS $$
DECLARE d uuid;BEGIN d:=portal_private.monitoring_smgs_deal_scope_v1(p_actor,p_auth,p_sid,p_imp,p_client,p_contract,p_deal);RETURN jsonb_build_object('dealId',p_deal,'dealKey',d,'uploadAvailable',true);END $$;
REVOKE ALL ON FUNCTION portal_private.monitoring_smgs_upload_scope_v1(uuid,uuid,uuid,uuid,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION portal_private.monitoring_smgs_upload_receipt_v1(e portal_private.monitoring_smgs_upload_events_v1) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,portal_private AS $$
DECLARE src record;did text;
BEGIN
 SELECT doc.document_id public_id,v.id version_key,v.sha256 sha,v.authoritative_filename filename,so.byte_size INTO STRICT src FROM portal_private.documents doc JOIN portal_private.document_versions v ON v.id=doc.current_version_id AND v.document_key=doc.id JOIN portal_private.storage_objects so ON so.document_version_key=v.id AND so.sha256=v.sha256 WHERE doc.id=e.document_key AND doc.deal_key=e.deal_key AND doc.client_key=e.client_key AND doc.contract_key=e.contract_key AND doc.document_type='SMGS' AND doc.source_version='MONITORING_SMGS_UPLOAD_V1' AND doc.lifecycle_state::text='ACTIVE' AND doc.authority_state::text IN ('CONFIRMED','VERIFIED') AND v.is_current AND v.is_effective AND v.lifecycle_state::text='ACTIVE' AND v.authority_state::text IN ('CONFIRMED','VERIFIED') AND so.storage_object_id=e.object_id AND so.deal_key=e.deal_key AND so.client_key=e.client_key AND so.contract_key=e.contract_key AND so.storage_state='VERIFIED' AND so.content_type='application/pdf' AND so.object_kind='DOCUMENT' AND so.bucket_id='rona-portal-private';
 SELECT deal_id INTO STRICT did FROM portal_private.deals WHERE id=e.deal_key AND client_key=e.client_key AND contract_key=e.contract_key;
 IF src.version_key IS DISTINCT FROM e.version_key OR src.sha IS DISTINCT FROM e.sha256 OR src.filename IS DISTINCT FROM e.filename OR src.byte_size IS DISTINCT FROM e.byte_size THEN RAISE EXCEPTION 'MONITOR_SMGS_SOURCE_CHANGED';END IF;
 RETURN jsonb_build_object('dealId',did,'documentId',src.public_id,'kind','SMGS','filename',e.filename,'sha256',e.sha256,'size',e.byte_size,'uploadedAt',e.uploaded_at,'eventId',e.event_id,'state','ATTACHED');
EXCEPTION WHEN no_data_found OR too_many_rows THEN RAISE EXCEPTION 'MONITOR_SMGS_SOURCE_UNAVAILABLE';END $$;
REVOKE ALL ON FUNCTION portal_private.monitoring_smgs_upload_receipt_v1(portal_private.monitoring_smgs_upload_events_v1) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION portal_private.monitoring_smgs_upload_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_imp uuid,p_client text,p_contract text,p_deal text,p_key text,p_confirm boolean,p_object uuid,p_sha text,p_filename text,p_size integer,p_verified_bytes bytea,p_expected_revision integer,p_expected_event_id uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,portal_private AS $$
DECLARE d uuid;cl uuid;ct uuid;old portal_private.monitoring_smgs_upload_events_v1%rowtype;e portal_private.monitoring_smgs_upload_events_v1%rowtype;raw_path text;latest record;doc_key uuid:=gen_random_uuid();ver_key uuid:=gen_random_uuid();doc_id text;
BEGIN
 d:=portal_private.monitoring_smgs_deal_scope_v1(p_actor,p_auth,p_sid,p_imp,p_client,p_contract,p_deal);
 IF p_confirm IS DISTINCT FROM true OR p_key IS NULL OR p_key!~'^[A-Za-z0-9._:-]{1,150}$' OR p_object IS NULL OR p_sha IS NULL OR p_sha!~'^[0-9a-f]{64}$' OR p_filename IS NULL OR p_filename<>btrim(p_filename) OR length(p_filename) NOT BETWEEN 5 AND 240 OR p_filename~'[[:cntrl:]/\\]' OR lower(right(p_filename,4))<>'.pdf' OR p_size IS NULL OR p_size NOT BETWEEN 6 AND 20971520 THEN RAISE EXCEPTION 'MONITOR_SMGS_INVALID';END IF;
 IF p_verified_bytes IS NULL OR octet_length(p_verified_bytes) IS DISTINCT FROM p_size OR substring(p_verified_bytes from 1 for 5)<>convert_to('%PDF-','UTF8') OR encode(sha256(p_verified_bytes),'hex') IS DISTINCT FROM p_sha THEN RAISE EXCEPTION 'MONITOR_SMGS_FILE_HASH_MISMATCH';END IF;
 SELECT client_key,contract_key INTO STRICT cl,ct FROM portal_private.deals WHERE id=d;
 -- A digest lock prevents concurrent cross-deal reuse of a private smgs.
 PERFORM pg_advisory_xact_lock(hashtextextended('MONITOR_SMGS:'||p_sha,0));
 SELECT * INTO old FROM portal_private.monitoring_smgs_upload_events_v1 WHERE actor_user_id=p_actor AND idempotency_key=p_key;
 IF FOUND THEN IF old.deal_key IS DISTINCT FROM d OR old.client_key IS DISTINCT FROM cl OR old.contract_key IS DISTINCT FROM ct OR old.sha256 IS DISTINCT FROM p_sha OR old.filename IS DISTINCT FROM p_filename OR old.byte_size IS DISTINCT FROM p_size OR old.object_id IS DISTINCT FROM p_object OR old.expected_revision IS DISTINCT FROM p_expected_revision OR old.expected_event_id IS DISTINCT FROM p_expected_event_id THEN RAISE EXCEPTION 'MONITOR_SMGS_IDEMPOTENCY_CONFLICT';END IF;RETURN portal_private.monitoring_smgs_upload_receipt_v1(old);END IF;
 SELECT revision,event_id INTO latest FROM portal_private.monitoring_operation_events_v1 WHERE deal_key=d ORDER BY revision DESC LIMIT 1;
 IF p_expected_revision IS NULL OR p_expected_revision<0 OR coalesce(latest.revision,0)<>p_expected_revision OR latest.event_id IS DISTINCT FROM p_expected_event_id THEN RAISE EXCEPTION 'MONITOR_SMGS_REVISION_CONFLICT';END IF;
 SELECT * INTO old FROM portal_private.monitoring_smgs_upload_events_v1 WHERE sha256=p_sha;
 IF FOUND THEN RAISE EXCEPTION 'MONITOR_SMGS_DUPLICATE_FILE';END IF;
 IF EXISTS(SELECT 1 FROM portal_private.documents doc JOIN portal_private.document_versions v ON v.document_key=doc.id WHERE v.sha256=p_sha) THEN RAISE EXCEPTION 'MONITOR_SMGS_DUPLICATE_FILE';END IF;
 SELECT o.name INTO STRICT raw_path FROM storage.objects o JOIN storage.buckets b ON b.id=o.bucket_id AND NOT b.public WHERE o.id=p_object AND o.bucket_id='rona-portal-private' AND o.name='monitoring-smgs/'||d::text||'/'||encode(sha256(convert_to('MONITOR_SMGS_UPLOAD_V1|'||p_actor::text||'|'||d::text||'|'||p_key||'|'||p_sha,'UTF8')),'hex')||'.pdf' AND o.metadata->>'size'=p_size::text AND o.metadata->>'mimetype'='application/pdf';
 IF EXISTS(SELECT 1 FROM portal_private.storage_objects WHERE bucket_id='rona-portal-private' AND (storage_object_id=p_object OR object_name=raw_path)) THEN RAISE EXCEPTION 'MONITOR_SMGS_STORAGE_CONFLICT';END IF;
 -- Same canonical document, current version and verified storage lineage as the existing owner upload path; no signature or payment event.
 doc_id:=p_deal||'-SMGS-'||replace(doc_key::text,'-','');
 INSERT INTO portal_private.documents(id,document_id,document_type,client_key,contract_key,deal_key,authoritative_filename,source_system,source_version,source_timestamp,authority_state,lifecycle_state) VALUES(doc_key,doc_id,'SMGS',cl,ct,d,p_filename,'ADMIN_PORTAL','MONITORING_SMGS_UPLOAD_V1',now(),'CONFIRMED','ACTIVE');
 INSERT INTO portal_private.document_versions(id,document_key,version_number,authoritative_filename,sha256,storage_path,uploaded_by,is_current,is_effective,source_system,source_version,source_timestamp,authority_state,lifecycle_state) VALUES(ver_key,doc_key,1,p_filename,p_sha,raw_path,p_actor,true,true,'ADMIN_PORTAL','MONITORING_SMGS_UPLOAD_V1',now(),'CONFIRMED','ACTIVE');
 INSERT INTO portal_private.storage_objects(bucket_id,object_name,storage_object_id,object_kind,client_key,contract_key,deal_key,document_version_key,content_type,byte_size,sha256,storage_state,created_by,verified_by,verified_at) VALUES('rona-portal-private',raw_path,p_object,'DOCUMENT',cl,ct,d,ver_key,'application/pdf',p_size,p_sha,'VERIFIED',p_actor,p_actor,now());
 UPDATE portal_private.documents SET current_version_id=ver_key,updated_at=now() WHERE id=doc_key;
 -- Ordinary SMGS canonical deal binding is documents.deal_key; do not insert closeout kind or attest shipment.
 INSERT INTO portal_private.monitoring_smgs_upload_events_v1(deal_key,client_key,contract_key,actor_user_id,expected_revision,expected_event_id,idempotency_key,document_key,version_key,object_id,sha256,filename,byte_size) VALUES(d,cl,ct,p_actor,p_expected_revision,p_expected_event_id,p_key,doc_key,ver_key,p_object,p_sha,p_filename,p_size) RETURNING * INTO e;
 INSERT INTO portal_private.audit_events(actor_user_id,actor_role,action,entity_type,entity_id,metadata) VALUES(p_actor,'ADMIN','OWNER_MONITORING_SMGS_ATTACHED','DEAL',p_deal,jsonb_build_object('eventId',e.event_id,'documentId',doc_id,'sha256',p_sha,'clientKey',cl,'contractKey',ct,'source','EXTERNALLY_PREPARED_PDF','financeMutation',false));
 RETURN portal_private.monitoring_smgs_upload_receipt_v1(e);
EXCEPTION WHEN no_data_found OR too_many_rows THEN RAISE EXCEPTION 'MONITOR_SMGS_SOURCE_OR_STORAGE_UNAVAILABLE';END $$;
REVOKE ALL ON FUNCTION portal_private.monitoring_smgs_upload_v1(uuid,uuid,uuid,uuid,text,text,text,text,boolean,uuid,text,text,integer,bytea,integer,uuid) FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
