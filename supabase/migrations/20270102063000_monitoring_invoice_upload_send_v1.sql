-- Owner-approved externally prepared PDF only. Requires existing current
-- Monitoring DS scope/document reader migration, no generation or finance logic.
-- No new document authority grants, no payments, no signature/return workflow.
BEGIN;
CREATE TABLE portal_private.monitoring_invoice_send_events_v1(
 event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),deal_key uuid NOT NULL REFERENCES portal_private.deals(id),
 client_key uuid NOT NULL REFERENCES portal_private.clients(id),contract_key uuid NOT NULL REFERENCES portal_private.contracts(id),actor_user_id uuid NOT NULL REFERENCES portal_private.portal_users(id),
 idempotency_key text NOT NULL CHECK(idempotency_key~'^[A-Za-z0-9._:-]{1,150}$'),
 document_key uuid NOT NULL UNIQUE REFERENCES portal_private.documents(id),version_key uuid NOT NULL UNIQUE REFERENCES portal_private.document_versions(id),
 object_id uuid NOT NULL UNIQUE,sha256 text NOT NULL UNIQUE CHECK(sha256~'^[0-9a-f]{64}$'),filename text NOT NULL CHECK(length(filename) BETWEEN 5 AND 240),byte_size integer NOT NULL CHECK(byte_size BETWEEN 6 AND 20971520),sent_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(actor_user_id,idempotency_key)
);
ALTER TABLE portal_private.monitoring_invoice_send_events_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON portal_private.monitoring_invoice_send_events_v1 FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION portal_private.monitoring_invoice_send_immutable_v1() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$BEGIN RAISE EXCEPTION 'MONITOR_INVOICE_SEND_IMMUTABLE';END $$;
REVOKE ALL ON FUNCTION portal_private.monitoring_invoice_send_immutable_v1() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER monitoring_invoice_send_immutable_v1 BEFORE UPDATE OR DELETE ON portal_private.monitoring_invoice_send_events_v1 FOR EACH ROW EXECUTE FUNCTION portal_private.monitoring_invoice_send_immutable_v1();
CREATE TRIGGER monitoring_invoice_send_no_truncate_v1 BEFORE TRUNCATE ON portal_private.monitoring_invoice_send_events_v1 FOR EACH STATEMENT EXECUTE FUNCTION portal_private.monitoring_invoice_send_immutable_v1();
CREATE TRIGGER monitoring_invoice_send_signal_v1 AFTER INSERT ON portal_private.monitoring_invoice_send_events_v1 FOR EACH ROW EXECUTE FUNCTION portal_private.rona_admin_operations_touch_v1('DOCUMENTS');
-- Exact current registered Deal provenance, including the one canonical legacy
-- migration family already eligible for existing owner upload. SOURCE_RECEIVED
-- is not upgraded or generally authorized: legacy active EXECUTING + exact
-- archived DEAL_REGISTERED application and canonical legacy registration only.
CREATE FUNCTION portal_private.monitoring_invoice_registered_deal_v1(p_deal uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog,portal_private AS $$
 SELECT EXISTS(SELECT 1 FROM portal_private.deals z JOIN portal_private.clients c ON c.id=z.client_key JOIN portal_private.contracts t ON t.id=z.contract_key AND t.client_key=c.id JOIN portal_private.deal_registrations r ON r.deal_key=z.id JOIN portal_private.client_applications a ON a.id=r.application_key AND a.linked_deal_key=z.id AND a.client_key=z.client_key AND a.contract_key=z.contract_key
 WHERE z.id=p_deal AND z.lifecycle_state::text='ACTIVE' AND z.closed_at IS NULL AND upper(z.business_status) NOT IN ('CANCELLED','CANCELED','CLOSED','COMPLETED','RESOURCE_DENIED','REJECTED','ANNULLED','VOID','TERMINATED','ARCHIVED') AND c.lifecycle_state::text='ACTIVE' AND c.authority_state::text IN ('CONFIRMED','VERIFIED') AND t.lifecycle_state::text='ACTIVE' AND t.authority_state::text IN ('CONFIRMED','VERIFIED') AND t.contract_status::text='ACTIVE' AND t.signed_contract_confirmed_at IS NOT NULL AND nullif(btrim(t.current_external_contract_number),'') IS NOT NULL AND (t.effective_from IS NULL OR t.effective_from<=(now() AT TIME ZONE 'Asia/Bishkek')::date) AND (t.effective_to IS NULL OR t.effective_to>=(now() AT TIME ZONE 'Asia/Bishkek')::date) AND r.registered_at IS NOT NULL AND 1=(SELECT count(*) FROM portal_private.deal_registrations x WHERE x.deal_key=z.id) AND a.status::text='DEAL_REGISTERED' AND (
 (z.authority_state::text IN ('CONFIRMED','VERIFIED') AND a.lifecycle_state::text IN ('ACTIVE','ARCHIVED') AND a.authority_state::text IN ('SOURCE_RECEIVED','CONFIRMED','VERIFIED') AND r.registration_mode='OPERATIONS_REGISTRATION' AND r.source_system='STAFF_WORKSPACE' AND r.source_version='MONITORING_REGISTRATION_V1' AND EXISTS(SELECT 1 FROM portal_private.monitoring_deal_registrations_v1 m WHERE m.deal_key=z.id AND m.application_key=a.id AND m.registration_id=r.registration_id AND portal_private.monitoring_registration_link_valid_v1(m.application_key,m.deal_key)))
 OR (r.source_version IS DISTINCT FROM 'MONITORING_REGISTRATION_V1' AND NOT EXISTS(SELECT 1 FROM portal_private.monitoring_deal_registrations_v1 m WHERE m.deal_key=z.id) AND ((z.authority_state::text IN ('CONFIRMED','VERIFIED') AND a.lifecycle_state::text='ACTIVE' AND a.authority_state::text IN ('CONFIRMED','VERIFIED')) OR (z.authority_state::text='SOURCE_RECEIVED' AND upper(z.business_status)='EXECUTING' AND a.lifecycle_state::text='ARCHIVED' AND a.authority_state::text='SOURCE_RECEIVED' AND r.registration_mode='LEGACY_MIGRATED' AND r.source_system='PORTAL_MIGRATION' AND r.source_version='DATA_CONTRACT_V1_1_PREDECESSOR')))))
$$;
REVOKE ALL ON FUNCTION portal_private.monitoring_invoice_registered_deal_v1(uuid) FROM PUBLIC,anon,authenticated,service_role;
-- Independent direct Admin session; no coupling to DS flag, no new grants.
CREATE FUNCTION portal_private.monitoring_invoice_deal_scope_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_imp uuid,p_client text,p_contract text,p_deal text) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,portal_private AS $$
DECLARE d record;
BEGIN
 IF p_imp IS NOT NULL OR 1<>(SELECT count(*) FROM portal_private.resolve_portal_auth(p_auth,p_sid) a JOIN auth.sessions s ON s.id=p_sid AND s.user_id=p_auth WHERE a.portal_user_id=p_actor AND a.session_allowed AND 'ADMIN'=any(a.roles::text[]) AND (s.not_after IS NULL OR s.not_after>now())) THEN RAISE EXCEPTION 'MONITOR_INVOICE_SCOPE_DENIED';END IF;
 SELECT z.id,z.client_key INTO STRICT d FROM portal_private.deals z JOIN portal_private.clients c ON c.id=z.client_key JOIN portal_private.contracts t ON t.id=z.contract_key AND t.client_key=c.id WHERE z.deal_id=p_deal AND c.client_id=p_client AND t.contract_id=p_contract AND portal_private.monitoring_invoice_registered_deal_v1(z.id) FOR UPDATE OF z;
 PERFORM portal_private.assert_new_business_cooperation_v1(d.client_key); RETURN d.id;
EXCEPTION WHEN no_data_found OR too_many_rows THEN RAISE EXCEPTION 'MONITOR_INVOICE_SCOPE_DENIED';END $$;
REVOKE ALL ON FUNCTION portal_private.monitoring_invoice_deal_scope_v1(uuid,uuid,uuid,uuid,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
-- Capability is independently rechecked in the send transaction. No client
-- write, no new role or authority; private deal key is for exact object path only.
CREATE FUNCTION portal_private.monitoring_invoice_upload_scope_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_imp uuid,p_client text,p_contract text,p_deal text) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,portal_private AS $$
DECLARE d uuid;BEGIN d:=portal_private.monitoring_invoice_deal_scope_v1(p_actor,p_auth,p_sid,p_imp,p_client,p_contract,p_deal);RETURN jsonb_build_object('dealId',p_deal,'dealKey',d,'sendAvailable',true);END $$;
REVOKE ALL ON FUNCTION portal_private.monitoring_invoice_upload_scope_v1(uuid,uuid,uuid,uuid,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION portal_private.monitoring_invoice_send_receipt_v1(e portal_private.monitoring_invoice_send_events_v1) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,portal_private AS $$
DECLARE src record;did text;
BEGIN
 SELECT * INTO STRICT src FROM portal_private.monitoring_ds_source_v1(e.deal_key,'INVOICE',e.document_key);
 SELECT deal_id INTO STRICT did FROM portal_private.deals WHERE id=e.deal_key AND client_key=e.client_key AND contract_key=e.contract_key;
 IF src.version_key IS DISTINCT FROM e.version_key OR src.sha IS DISTINCT FROM e.sha256 OR src.filename IS DISTINCT FROM e.filename OR src.byte_size IS DISTINCT FROM e.byte_size THEN RAISE EXCEPTION 'MONITOR_INVOICE_SOURCE_CHANGED';END IF;
 RETURN jsonb_build_object('dealId',did,'documentId',src.public_id,'kind','INVOICE','filename',e.filename,'sha256',e.sha256,'size',e.byte_size,'sentAt',e.sent_at,'eventId',e.event_id,'state','SENT');
EXCEPTION WHEN no_data_found OR too_many_rows THEN RAISE EXCEPTION 'MONITOR_INVOICE_SOURCE_UNAVAILABLE';END $$;
REVOKE ALL ON FUNCTION portal_private.monitoring_invoice_send_receipt_v1(portal_private.monitoring_invoice_send_events_v1) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION portal_private.monitoring_invoice_send_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_imp uuid,p_client text,p_contract text,p_deal text,p_key text,p_confirm boolean,p_object uuid,p_sha text,p_filename text,p_size integer,p_verified_bytes bytea) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,portal_private AS $$
DECLARE d uuid;cl uuid;ct uuid;old portal_private.monitoring_invoice_send_events_v1%rowtype;e portal_private.monitoring_invoice_send_events_v1%rowtype;raw_path text;doc_key uuid:=gen_random_uuid();ver_key uuid:=gen_random_uuid();doc_id text;
BEGIN
 d:=portal_private.monitoring_invoice_deal_scope_v1(p_actor,p_auth,p_sid,p_imp,p_client,p_contract,p_deal);
 IF p_confirm IS DISTINCT FROM true OR p_key IS NULL OR p_key!~'^[A-Za-z0-9._:-]{1,150}$' OR p_object IS NULL OR p_sha IS NULL OR p_sha!~'^[0-9a-f]{64}$' OR p_filename IS NULL OR p_filename<>btrim(p_filename) OR length(p_filename) NOT BETWEEN 5 AND 240 OR p_filename~'[[:cntrl:]/\\]' OR lower(right(p_filename,4))<>'.pdf' OR p_size IS NULL OR p_size NOT BETWEEN 6 AND 20971520 THEN RAISE EXCEPTION 'MONITOR_INVOICE_INVALID';END IF;
 IF p_verified_bytes IS NULL OR octet_length(p_verified_bytes) IS DISTINCT FROM p_size OR substring(p_verified_bytes from 1 for 5)<>convert_to('%PDF-','UTF8') OR encode(sha256(p_verified_bytes),'hex') IS DISTINCT FROM p_sha THEN RAISE EXCEPTION 'MONITOR_INVOICE_FILE_HASH_MISMATCH';END IF;
 SELECT client_key,contract_key INTO STRICT cl,ct FROM portal_private.deals WHERE id=d;
 -- A digest lock prevents concurrent cross-deal reuse of a private invoice.
 PERFORM pg_advisory_xact_lock(hashtextextended('MONITOR_INVOICE:'||p_sha,0));
 SELECT * INTO old FROM portal_private.monitoring_invoice_send_events_v1 WHERE actor_user_id=p_actor AND idempotency_key=p_key;
 IF FOUND THEN IF old.deal_key IS DISTINCT FROM d OR old.client_key IS DISTINCT FROM cl OR old.contract_key IS DISTINCT FROM ct OR old.sha256 IS DISTINCT FROM p_sha OR old.filename IS DISTINCT FROM p_filename OR old.byte_size IS DISTINCT FROM p_size OR old.object_id IS DISTINCT FROM p_object THEN RAISE EXCEPTION 'MONITOR_INVOICE_IDEMPOTENCY_CONFLICT';END IF;RETURN portal_private.monitoring_invoice_send_receipt_v1(old);END IF;
 SELECT * INTO old FROM portal_private.monitoring_invoice_send_events_v1 WHERE sha256=p_sha;
 IF FOUND THEN RAISE EXCEPTION 'MONITOR_INVOICE_DUPLICATE_FILE';END IF;
 IF EXISTS(SELECT 1 FROM portal_private.documents doc JOIN portal_private.document_versions v ON v.document_key=doc.id WHERE upper(doc.document_type)='INVOICE' AND v.sha256=p_sha) THEN RAISE EXCEPTION 'MONITOR_INVOICE_DUPLICATE_FILE';END IF;
 SELECT o.name INTO STRICT raw_path FROM storage.objects o JOIN storage.buckets b ON b.id=o.bucket_id AND NOT b.public WHERE o.id=p_object AND o.bucket_id='rona-portal-private' AND o.name='monitoring-invoice/'||d::text||'/'||encode(sha256(convert_to('MONITOR_INVOICE_SEND_V1|'||p_actor::text||'|'||d::text||'|'||p_key||'|'||p_sha,'UTF8')),'hex')||'.pdf' AND o.metadata->>'size'=p_size::text AND o.metadata->>'mimetype'='application/pdf';
 IF EXISTS(SELECT 1 FROM portal_private.storage_objects WHERE bucket_id='rona-portal-private' AND (storage_object_id=p_object OR object_name=raw_path)) THEN RAISE EXCEPTION 'MONITOR_INVOICE_STORAGE_CONFLICT';END IF;
 -- Same canonical document, current version and verified storage lineage as the existing owner upload path; no signature or payment event.
 doc_id:=p_deal||'-INVOICE-'||replace(doc_key::text,'-','');
 INSERT INTO portal_private.documents(id,document_id,document_type,client_key,contract_key,deal_key,authoritative_filename,source_system,source_version,source_timestamp,authority_state,lifecycle_state) VALUES(doc_key,doc_id,'INVOICE',cl,ct,d,p_filename,'ADMIN_PORTAL','MONITORING_INVOICE_SEND_V1',now(),'CONFIRMED','ACTIVE');
 INSERT INTO portal_private.document_versions(id,document_key,version_number,authoritative_filename,sha256,storage_path,uploaded_by,is_current,is_effective,source_system,source_version,source_timestamp,authority_state,lifecycle_state) VALUES(ver_key,doc_key,1,p_filename,p_sha,raw_path,p_actor,true,true,'ADMIN_PORTAL','MONITORING_INVOICE_SEND_V1',now(),'CONFIRMED','ACTIVE');
 INSERT INTO portal_private.storage_objects(bucket_id,object_name,storage_object_id,object_kind,client_key,contract_key,deal_key,document_version_key,content_type,byte_size,sha256,storage_state,created_by,verified_by,verified_at) VALUES('rona-portal-private',raw_path,p_object,'DOCUMENT',cl,ct,d,ver_key,'application/pdf',p_size,p_sha,'VERIFIED',p_actor,p_actor,now());
 UPDATE portal_private.documents SET current_version_id=ver_key,updated_at=now() WHERE id=doc_key;
 INSERT INTO portal_private.owner_deal_documents(deal_key,document_key,document_kind,checked_by_admin,checked_at,checked_by) VALUES(d,doc_key,'INVOICE',true,now(),p_actor);
 INSERT INTO portal_private.monitoring_invoice_send_events_v1(deal_key,client_key,contract_key,actor_user_id,idempotency_key,document_key,version_key,object_id,sha256,filename,byte_size) VALUES(d,cl,ct,p_actor,p_key,doc_key,ver_key,p_object,p_sha,p_filename,p_size) RETURNING * INTO e;
 INSERT INTO portal_private.audit_events(actor_user_id,actor_role,action,entity_type,entity_id,metadata) VALUES(p_actor,'ADMIN','OWNER_MONITORING_INVOICE_SENT','DEAL',p_deal,jsonb_build_object('eventId',e.event_id,'documentId',doc_id,'sha256',p_sha,'clientKey',cl,'contractKey',ct,'source','EXTERNALLY_PREPARED_PDF','financeMutation',false));
 RETURN portal_private.monitoring_invoice_send_receipt_v1(e);
EXCEPTION WHEN no_data_found OR too_many_rows THEN RAISE EXCEPTION 'MONITOR_INVOICE_SOURCE_OR_STORAGE_UNAVAILABLE';END $$;
REVOKE ALL ON FUNCTION portal_private.monitoring_invoice_send_v1(uuid,uuid,uuid,uuid,text,text,text,text,boolean,uuid,text,text,integer,bytea) FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
