-- Exact owner-attested delivered net and final document settlement. Independent
-- existing FINANCE coordination review; no invoice, payment or deal mutation.
BEGIN;
CREATE TABLE portal_private.monitoring_rail_final_evidence_v1(
 event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),deal_key uuid NOT NULL REFERENCES portal_private.deals(id),
 client_key uuid NOT NULL REFERENCES portal_private.clients(id),contract_key uuid NOT NULL REFERENCES portal_private.contracts(id),
 revision int NOT NULL CHECK(revision>0),predecessor_id uuid REFERENCES portal_private.monitoring_rail_final_evidence_v1(event_id),
 actor_key uuid NOT NULL REFERENCES portal_private.portal_users(id),actor_auth_id uuid NOT NULL,actor_session_id uuid NOT NULL,
 idempotency_key uuid NOT NULL,request_body jsonb NOT NULL,basis jsonb NOT NULL,basis_sha256 text NOT NULL CHECK(basis_sha256~'^[a-f0-9]{64}$'),
 finance_task_id text NOT NULL UNIQUE,recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(deal_key,revision),UNIQUE(deal_key,actor_key,idempotency_key),
 CHECK((revision=1 AND predecessor_id IS NULL) OR (revision>1 AND predecessor_id IS NOT NULL))
);
ALTER TABLE portal_private.monitoring_rail_final_evidence_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON portal_private.monitoring_rail_final_evidence_v1 FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION portal_private.monitoring_rail_final_evidence_immutable_v1() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$BEGIN RAISE EXCEPTION 'MONITOR_RAIL_FINAL_IMMUTABLE';END$$;
CREATE TRIGGER monitoring_rail_final_evidence_no_change BEFORE UPDATE OR DELETE ON portal_private.monitoring_rail_final_evidence_v1 FOR EACH ROW EXECUTE FUNCTION portal_private.monitoring_rail_final_evidence_immutable_v1();
CREATE TRIGGER monitoring_rail_final_evidence_no_truncate BEFORE TRUNCATE ON portal_private.monitoring_rail_final_evidence_v1 FOR EACH STATEMENT EXECUTE FUNCTION portal_private.monitoring_rail_final_evidence_immutable_v1();
REVOKE ALL ON FUNCTION portal_private.monitoring_rail_final_evidence_immutable_v1() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER monitoring_rail_final_evidence_signal AFTER INSERT ON portal_private.monitoring_rail_final_evidence_v1 FOR EACH ROW EXECUTE FUNCTION portal_private.rona_admin_operations_touch_v1('DEALS');
CREATE FUNCTION portal_private.monitoring_rail_final_checked_doc_v1(p_deal uuid,p_id text,p_sha text,p_kind text) RETURNS jsonb
LANGUAGE sql STABLE SET search_path=pg_catalog,portal_private AS $$
 SELECT CASE WHEN count(*)=1 THEN jsonb_agg(jsonb_build_object('documentId',doc.document_id,'documentKey',doc.id,'versionKey',dv.id,'sha256',dv.sha256,'kind',p_kind))->0 ELSE NULL END
 FROM portal_private.deals d JOIN portal_private.owner_deal_documents odd ON odd.deal_key=d.id JOIN portal_private.documents doc ON doc.id=odd.document_key AND doc.deal_key=d.id AND doc.client_key=d.client_key AND doc.contract_key=d.contract_key
 JOIN portal_private.document_versions dv ON dv.id=doc.current_version_id AND dv.document_key=doc.id
 WHERE d.id=p_deal AND p_kind IN ('SMGS_DELIVERY_STAMP','INVOICE') AND doc.document_id=p_id AND doc.document_type=p_kind AND odd.document_kind=p_kind
 AND odd.checked_by_admin AND odd.checked_by IS NOT NULL AND odd.checked_at>=dv.source_timestamp AND odd.checked_at>=dv.created_at AND odd.checked_at<=now()
 AND doc.lifecycle_state::text='ACTIVE' AND doc.authority_state::text IN ('CONFIRMED','VERIFIED') AND dv.is_current AND dv.is_effective AND dv.lifecycle_state::text='ACTIVE' AND dv.authority_state::text IN ('CONFIRMED','VERIFIED') AND dv.sha256=p_sha AND p_sha~'^[a-f0-9]{64}$'
 AND 1=(SELECT count(*) FROM portal_private.storage_objects so JOIN storage.objects raw ON raw.id=so.storage_object_id AND raw.bucket_id=so.bucket_id AND raw.name=so.object_name JOIN storage.buckets sb ON sb.id=raw.bucket_id AND NOT sb.public WHERE so.document_version_key=dv.id AND so.deal_key=d.id AND so.client_key=d.client_key AND so.contract_key=d.contract_key AND so.sha256=dv.sha256 AND so.object_name=dv.storage_path AND so.content_type='application/pdf' AND so.storage_state='VERIFIED' AND so.object_kind='DOCUMENT' AND so.bucket_id='rona-portal-private' AND so.verified_at IS NOT NULL AND so.byte_size>0)
$$;
REVOKE ALL ON FUNCTION portal_private.monitoring_rail_final_checked_doc_v1(uuid,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
-- Exact current V8 signed schedule + verified actual bank allocations. Neither
-- bank-unverified owner receipt nor preliminary schedule alone is enough.
CREATE FUNCTION portal_private.monitoring_rail_final_bank_basis_v1(p_deal uuid,p_amount numeric,p_currency text) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path=pg_catalog,portal_private AS $$
DECLARE d portal_private.deals%rowtype; a record; bank jsonb; paid numeric;
BEGIN
 SELECT * INTO STRICT d FROM portal_private.deals WHERE id=p_deal AND v='rail';
 IF p_amount IS NULL OR p_amount<=0 OR p_currency!~'^[A-Z]{3}$' THEN RETURN NULL;END IF;
 SELECT f.id authority_id,f.signed_schedule_job_id job_id,j.schedule_group_id group_id,dv.id version_id,dv.sha256,m.manifest_id
 INTO STRICT a FROM portal_private.deal_finance_authority_payments_v8_read_v1 f
 JOIN portal_private.finance_signed_schedule_jobs_v8 j ON j.job_id=f.signed_schedule_job_id AND j.deal_key=f.deal_key AND j.source_document_version_key=f.signed_schedule_document_version_key AND j.status='MATERIALIZED'
 JOIN portal_private.documents doc ON doc.id=j.source_document_key AND doc.deal_key=d.id AND doc.client_key=d.client_key AND doc.contract_key=d.contract_key AND doc.document_id=f.signed_schedule_document_id AND doc.current_version_id=j.source_document_version_key
 JOIN portal_private.document_versions dv ON dv.id=doc.current_version_id AND dv.document_key=doc.id AND dv.is_current AND dv.is_effective AND dv.authority_state::text='CONFIRMED' AND dv.lifecycle_state::text='ACTIVE'
 JOIN portal_private.finance_document_schedule_manifests_v8 m ON m.deal_key=d.id AND m.source_document_key=doc.id AND m.source_document_version_key=dv.id AND m.source_document_id=doc.document_id AND lower(m.source_sha256)=lower(dv.sha256) AND m.schedule_group_id=j.schedule_group_id AND btrim(m.currency::text)=p_currency AND m.total_to_receive=p_amount AND m.origin='FINANCE_MATERIALIZED_SIGNED_DOCUMENT' AND m.authority_state='AUTHORITATIVE' AND m.lifecycle_state='CURRENT'
 WHERE f.deal_key=d.id AND f.is_terminal AND f.source_locked AND f.authority_state='AUTHORITATIVE' AND f.lifecycle_state='CURRENT' AND f.finance_status='PAID' AND f.signed_schedule_state='MATERIALIZED' AND f.source_version LIKE 'FINANCE_SIGNED_SCHEDULE_V8:%'
 AND f.total_to_receive=p_amount AND btrim(f.obligation_currency::text)=p_currency AND f.due_now=0 AND f.expected_not_due=0 AND f.future_conditional=0
 AND doc.lifecycle_state::text='ACTIVE' AND doc.authority_state::text='CONFIRMED' AND doc.document_type IN ('SIGNED_ADDENDUM','SIGNED_SPECIFICATION','SIGNED_CONTRACT')
 AND f.source_refs @> jsonb_build_array(jsonb_build_object('source_type','PAYMENT_SCHEDULE','source_id',j.schedule_group_id::text),jsonb_build_object('source_type','DOCUMENT_VERSION','source_id',dv.id::text))
 AND 1=(SELECT count(*) FROM portal_private.deal_finance_authority_payments_v8_read_v1 x WHERE x.deal_key=d.id AND x.is_terminal AND x.source_locked AND upper(x.authority_state) NOT IN ('SUPERSEDED','REJECTED','REVERSED','INVALID','INACTIVE') AND upper(x.lifecycle_state) NOT IN ('SUPERSEDED','REJECTED','REVERSED','ARCHIVED','INACTIVE'))
 AND NOT EXISTS(SELECT 1 FROM portal_private.finance_schedule_integrity_alerts_v8 al WHERE al.deal_key=d.id AND al.status='OPEN');
 IF EXISTS(SELECT 1 FROM portal_private.payment_allocations pa LEFT JOIN portal_private.payments p ON p.id=pa.payment_key WHERE pa.deal_key=d.id AND pa.lifecycle_state::text='ACTIVE' AND pa.allocation_status::text<>'REVERSED' AND NOT coalesce(pa.client_key=d.client_key AND pa.contract_key=d.contract_key AND pa.allocated_amount>0 AND pa.authority_state::text IN ('VERIFIED','CONFIRMED') AND pa.allocation_status::text='VERIFIED' AND p.lifecycle_state::text='ACTIVE' AND p.authority_state::text IN ('VERIFIED','CONFIRMED') AND p.bank_fact_status::text='BANK_CONFIRMED' AND p.payment_direction::text='INCOMING' AND p.payment_kind::text='CLIENT_PAYMENT' AND btrim(p.currency::text)=p_currency AND p.amount>0 AND (SELECT coalesce(sum(x.allocated_amount),0) FROM portal_private.payment_allocations x WHERE x.payment_key=p.id AND x.lifecycle_state::text='ACTIVE' AND x.allocation_status::text<>'REVERSED')<=p.amount,false)) THEN RETURN NULL;END IF;
 SELECT sum(pa.allocated_amount),jsonb_agg(jsonb_build_object('allocationId',pa.id,'paymentId',p.id,'amount',pa.allocated_amount,'allocationUpdatedAt',pa.updated_at,'paymentUpdatedAt',p.updated_at) ORDER BY pa.id)
 INTO paid,bank FROM portal_private.payment_allocations pa JOIN portal_private.payments p ON p.id=pa.payment_key WHERE pa.deal_key=d.id AND pa.lifecycle_state::text='ACTIVE' AND pa.allocation_status::text='VERIFIED';
 IF paid IS DISTINCT FROM p_amount OR bank IS NULL THEN RETURN NULL;END IF;
 RETURN jsonb_build_object('authorityId',a.authority_id,'jobId',a.job_id,'scheduleGroupId',a.group_id,'signedVersionId',a.version_id,'signedSha256',a.sha256,'manifestId',a.manifest_id,'allocations',bank,'paid',trim_scale(paid)::text,'currency',p_currency);
EXCEPTION WHEN no_data_found OR too_many_rows THEN RETURN NULL;END$$;
REVOKE ALL ON FUNCTION portal_private.monitoring_rail_final_bank_basis_v1(uuid,numeric,text) FROM PUBLIC,anon,authenticated,service_role;
-- Same-date AAWZA00 physical reference from the existing Monitoring
-- dispatch + verified original SMGS source. It is not a final invoice amount.
CREATE FUNCTION portal_private.monitoring_rail_final_formula_basis_v1(p_deal uuid) RETURNS jsonb
LANGUAGE sql STABLE SET search_path=pg_catalog,portal_private AS $$
 WITH actual AS MATERIALIZED(
 SELECT m.terms_snapshot#>>'{price,salePremium}' premium,(e.payload->>'loadingDate')::date loading_date
 FROM portal_private.monitoring_deal_registrations_v1 m JOIN portal_private.deals d ON d.id=m.deal_key AND d.client_key=m.client_key AND d.contract_key=m.contract_key
 JOIN portal_private.deal_registrations r ON r.deal_key=d.id AND r.registration_id=m.registration_id AND r.application_key=m.application_key
 JOIN portal_private.monitoring_operation_events_v1 e ON e.deal_key=d.id AND e.registration_key=r.id AND e.client_key=d.client_key AND e.contract_key=d.contract_key AND e.action='DISPATCH' AND e.source_kind='OWNER_ATTESTATION'
 WHERE d.id=p_deal AND d.v='rail' AND portal_private.monitoring_registration_link_valid_v1(m.application_key,m.deal_key) AND m.terms_snapshot#>>'{price,kind}'='FORMULA' AND m.terms_snapshot#>>'{price,indexCode}'='AAWZA00' AND m.terms_snapshot#>>'{price,pricingDateBasis}'='SHIPMENT_DATE' AND m.terms_snapshot#>>'{price,currency}'='USD' AND m.terms_snapshot#>>'{price,salePremium}'~'^[0-9]{1,10}([.][0-9]{1,10})?$'
 AND jsonb_typeof(e.payload->'loadingDate')='string' AND (e.payload->>'loadingDate')~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$' AND (e.payload->>'loadingDate')::date<=(now() at time zone 'Asia/Bishkek')::date AND (e.payload->>'loadingDate')::date>=(r.registered_at at time zone 'Asia/Bishkek')::date AND (e.payload->>'loadingDate')::date<=(e.payload->>'date')::date
 AND EXISTS(SELECT 1 FROM portal_private.monitoring_operation_events_v1 bill JOIN portal_private.document_versions dv ON dv.id=bill.document_version_key AND dv.sha256=bill.payload->>'sha256' JOIN portal_private.documents doc ON doc.id=dv.document_key AND doc.current_version_id=dv.id AND doc.document_id=bill.payload->>'documentId' AND doc.deal_key=d.id AND doc.client_key=d.client_key AND doc.contract_key=d.contract_key
 JOIN portal_private.storage_objects so ON so.document_version_key=dv.id AND so.deal_key=d.id AND so.client_key=d.client_key AND so.contract_key=d.contract_key AND so.sha256=dv.sha256 AND so.object_name=dv.storage_path JOIN storage.objects raw ON raw.id=so.storage_object_id AND raw.bucket_id=so.bucket_id AND raw.name=so.object_name JOIN storage.buckets sb ON sb.id=raw.bucket_id AND NOT sb.public
 WHERE bill.deal_key=d.id AND bill.registration_key=r.id AND bill.client_key=d.client_key AND bill.contract_key=d.contract_key AND bill.action='WAYBILL' AND bill.source_kind='OWNER_ATTESTATION' AND bill.revision<e.revision AND (bill.payload->>'date')::date<=(e.payload->>'date')::date AND doc.document_type='SMGS' AND doc.lifecycle_state::text='ACTIVE' AND doc.authority_state::text IN ('CONFIRMED','VERIFIED') AND dv.is_current AND dv.is_effective AND dv.lifecycle_state::text='ACTIVE' AND dv.authority_state::text IN ('CONFIRMED','VERIFIED') AND so.storage_state='VERIFIED' AND so.content_type='application/pdf' AND so.object_kind='DOCUMENT' AND so.bucket_id='rona-portal-private' AND so.byte_size>0)),
 quote AS MATERIALIZED(SELECT f.as_of_date,min(f.assessment_value) index_value,jsonb_agg(DISTINCT f.source_doc_id ORDER BY f.source_doc_id) source_ids
 FROM portal_private.market_intelligence_facts f JOIN portal_private.market_intelligence_source_documents s USING(source_doc_id) JOIN (SELECT DISTINCT loading_date FROM actual) a ON a.loading_date=f.as_of_date
 WHERE s.source_family='PLATTS' AND s.data_status='CONFIRMED' AND f.data_status='CONFIRMED' AND f.quality_status='CONFIRMED' AND f.market_family='GASOLINE' AND f.value_type='PHYSICAL' AND f.index_name='Gasoline Prem Unleaded 10 ppm' AND f.basis='FOB Med (Italy)' AND f.currency='USD' AND f.unit='USD/т' AND f.assessment_value>0 AND f.publication_date IS NOT NULL AND f.publication_date<=(now() at time zone 'Asia/Bishkek')::date AND s.source_date IS NOT NULL AND s.source_date<=(now() at time zone 'Asia/Bishkek')::date
 GROUP BY f.as_of_date HAVING count(DISTINCT f.assessment_value)=1)
 SELECT CASE WHEN count(*)=1 THEN jsonb_agg(jsonb_build_object('kind','FORMULA','indexCode','AAWZA00','pricingDate',a.loading_date,'indexValue',trim_scale(q.index_value)::text,'premium',trim_scale(a.premium::numeric)::text,'referenceUnitValue',trim_scale(q.index_value+a.premium::numeric)::text,'sourceDocumentIds',q.source_ids,'finalPriceConfirmed',false))->0 ELSE NULL END FROM actual a JOIN quote q ON q.as_of_date=a.loading_date
$$;
REVOKE ALL ON FUNCTION portal_private.monitoring_rail_final_formula_basis_v1(uuid) FROM PUBLIC,anon,authenticated,service_role;
-- Complete delivery-marked document and invoice sets. Finance identifies the actual final invoice(s), never infer latest.
CREATE FUNCTION portal_private.monitoring_rail_final_basis_v1(p_deal uuid,p_body jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path=pg_catalog,portal_private AS $$
DECLARE reg record; delivery jsonb; invoices jsonb; bank jsonb; priceproof jsonb; doc jsonb; item jsonb; net numeric; amount numeric; cur text;
BEGIN
 IF jsonb_typeof(p_body) IS DISTINCT FROM 'object' OR (SELECT count(*) FROM jsonb_object_keys(p_body))<>5 OR NOT p_body ?& ARRAY['deliveredNetTonnes','finalSettlementAmount','currency','deliveryDocuments','invoiceDocuments'] OR jsonb_typeof(p_body->'deliveredNetTonnes') IS DISTINCT FROM 'string' OR jsonb_typeof(p_body->'finalSettlementAmount') IS DISTINCT FROM 'string' OR jsonb_typeof(p_body->'currency') IS DISTINCT FROM 'string' OR p_body->>'deliveredNetTonnes'!~'^[0-9]{1,12}(\.[0-9]{1,6})?$' OR p_body->>'finalSettlementAmount'!~'^[0-9]{1,16}(\.[0-9]{1,2})?$' OR p_body->>'currency'!~'^[A-Z]{3}$' OR jsonb_typeof(p_body->'deliveryDocuments') IS DISTINCT FROM 'array' OR jsonb_array_length(p_body->'deliveryDocuments') NOT BETWEEN 1 AND 1000 OR jsonb_typeof(p_body->'invoiceDocuments') IS DISTINCT FROM 'array' OR jsonb_array_length(p_body->'invoiceDocuments') NOT BETWEEN 1 AND 1000 THEN RETURN NULL;END IF;
 net:=(p_body->>'deliveredNetTonnes')::numeric;amount:=(p_body->>'finalSettlementAmount')::numeric;cur:=p_body->>'currency';IF net<=0 OR amount<=0 OR cur IS NULL THEN RETURN NULL;END IF;
 SELECT m.terms_sha256,m.terms_snapshot INTO STRICT reg FROM portal_private.monitoring_deal_registrations_v1 m JOIN portal_private.deals d ON d.id=m.deal_key AND d.client_key=m.client_key AND d.contract_key=m.contract_key JOIN portal_private.deal_registrations r ON r.deal_key=m.deal_key AND r.application_key=m.application_key AND r.registration_id=m.registration_id AND r.registration_mode='OPERATIONS_REGISTRATION' AND r.source_system='STAFF_WORKSPACE' AND r.source_version='MONITORING_REGISTRATION_V1'
 WHERE m.deal_key=p_deal AND d.v='rail' AND portal_private.monitoring_invoice_registered_deal_v1(d.id) AND portal_private.monitoring_registration_link_valid_v1(m.application_key,m.deal_key) AND m.terms_snapshot#>>'{price,currency}'=cur;
 IF reg.terms_snapshot#>>'{price,kind}'='FIXED' AND reg.terms_snapshot#>>'{price,unitPrice}'~'^[0-9]{1,12}([.][0-9]{1,12})?$' AND (reg.terms_snapshot#>>'{price,unitPrice}')::numeric>0 THEN priceproof:=jsonb_build_object('kind','FIXED','unitPrice',reg.terms_snapshot#>>'{price,unitPrice}');
 ELSIF reg.terms_snapshot#>>'{price,kind}'='FORMULA' THEN priceproof:=portal_private.monitoring_rail_final_formula_basis_v1(p_deal);END IF;
 IF priceproof IS NULL THEN RETURN NULL;END IF;
 delivery:='[]'::jsonb;
 FOR item IN SELECT value FROM jsonb_array_elements(p_body->'deliveryDocuments') LOOP
  IF jsonb_typeof(item) IS DISTINCT FROM 'object' OR (SELECT count(*) FROM jsonb_object_keys(item))<>2 OR NOT item ?& ARRAY['documentId','sha256'] OR jsonb_typeof(item->'documentId') IS DISTINCT FROM 'string' OR jsonb_typeof(item->'sha256') IS DISTINCT FROM 'string' THEN RETURN NULL;END IF;
  doc:=portal_private.monitoring_rail_final_checked_doc_v1(p_deal,item->>'documentId',item->>'sha256','SMGS_DELIVERY_STAMP');IF doc IS NULL OR delivery @> jsonb_build_array(jsonb_build_object('documentId',doc->>'documentId')) THEN RETURN NULL;END IF;delivery:=delivery||jsonb_build_array(doc);
 END LOOP;
 IF jsonb_array_length(delivery)<>(SELECT count(*) FROM portal_private.documents d WHERE d.deal_key=p_deal AND d.document_type='SMGS_DELIVERY_STAMP' AND d.lifecycle_state::text='ACTIVE') THEN RETURN NULL;END IF;
 SELECT jsonb_agg(value ORDER BY value->>'documentId') INTO delivery FROM jsonb_array_elements(delivery);
 invoices:='[]'::jsonb;
 FOR item IN SELECT value FROM jsonb_array_elements(p_body->'invoiceDocuments') LOOP
  IF jsonb_typeof(item) IS DISTINCT FROM 'object' OR (SELECT count(*) FROM jsonb_object_keys(item))<>2 OR NOT item ?& ARRAY['documentId','sha256'] OR jsonb_typeof(item->'documentId') IS DISTINCT FROM 'string' OR jsonb_typeof(item->'sha256') IS DISTINCT FROM 'string' THEN RETURN NULL;END IF;
  doc:=portal_private.monitoring_rail_final_checked_doc_v1(p_deal,item->>'documentId',item->>'sha256','INVOICE');IF doc IS NULL OR invoices @> jsonb_build_array(jsonb_build_object('documentId',doc->>'documentId')) THEN RETURN NULL;END IF;invoices:=invoices||jsonb_build_array(doc);
 END LOOP;
 IF jsonb_array_length(invoices)<>(SELECT count(*) FROM portal_private.documents d WHERE d.deal_key=p_deal AND d.document_type='INVOICE' AND d.lifecycle_state::text='ACTIVE') THEN RETURN NULL;END IF;
 SELECT jsonb_agg(value ORDER BY value->>'documentId') INTO invoices FROM jsonb_array_elements(invoices);
 bank:=portal_private.monitoring_rail_final_bank_basis_v1(p_deal,amount,cur);IF bank IS NULL THEN RETURN NULL;END IF;
 RETURN jsonb_build_object('source','OWNER_ATTESTATION_REQUIRES_INDEPENDENT_FINANCE_REVIEW','termsSha256',reg.terms_sha256,'acceptedPriceSource',priceproof,'deliveredNetTonnes',trim_scale(net)::text,'finalSettlementAmount',trim_scale(amount)::text,'currency',cur,'deliveryDocuments',delivery,'invoiceDocuments',invoices,'bank',bank);
EXCEPTION WHEN no_data_found OR too_many_rows THEN RETURN NULL;END$$;
REVOKE ALL ON FUNCTION portal_private.monitoring_rail_final_basis_v1(uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;
-- Internal source selector. Exact two user-entered values only; every
-- current delivery/invoice document must be reviewed and private-verified.
CREATE FUNCTION portal_private.monitoring_rail_final_documents_v1(p_deal uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path=pg_catalog,portal_private AS $$
DECLARE cur text;doc record;delivery jsonb:='[]'::jsonb;invoices jsonb:='[]'::jsonb;ref jsonb;
BEGIN
 SELECT m.terms_snapshot#>>'{price,currency}' INTO STRICT cur FROM portal_private.monitoring_deal_registrations_v1 m JOIN portal_private.deals d ON d.id=m.deal_key AND d.client_key=m.client_key AND d.contract_key=m.contract_key WHERE m.deal_key=p_deal AND d.v='rail' AND portal_private.monitoring_invoice_registered_deal_v1(d.id) AND portal_private.monitoring_registration_link_valid_v1(m.application_key,m.deal_key);
 IF cur IS NULL OR cur!~'^[A-Z]{3}$' THEN RETURN NULL;END IF;
 FOR doc IN SELECT d.document_id,d.document_type,v.sha256 FROM portal_private.documents d LEFT JOIN portal_private.document_versions v ON v.id=d.current_version_id AND v.document_key=d.id WHERE d.deal_key=p_deal AND d.lifecycle_state::text='ACTIVE' AND d.document_type IN ('SMGS_DELIVERY_STAMP','INVOICE') ORDER BY d.document_id LOOP
  IF portal_private.monitoring_rail_final_checked_doc_v1(p_deal,doc.document_id,doc.sha256,doc.document_type) IS NULL THEN RETURN NULL;END IF;
  ref:=jsonb_build_object('documentId',doc.document_id,'sha256',doc.sha256);
  IF doc.document_type='SMGS_DELIVERY_STAMP' THEN delivery:=delivery||jsonb_build_array(ref);ELSE invoices:=invoices||jsonb_build_array(ref);END IF;
 END LOOP;
 IF jsonb_array_length(delivery) NOT BETWEEN 1 AND 1000 OR jsonb_array_length(invoices) NOT BETWEEN 1 AND 1000 THEN RETURN NULL;END IF;
 RETURN jsonb_build_object('currency',cur,'deliveryDocuments',delivery,'invoiceDocuments',invoices);
EXCEPTION WHEN no_data_found OR too_many_rows THEN RETURN NULL;END$$;
REVOKE ALL ON FUNCTION portal_private.monitoring_rail_final_documents_v1(uuid) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION portal_private.monitoring_rail_final_attest_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_imp uuid,p_client text,p_contract text,p_deal text,p_expected_revision int,p_expected_event uuid,p_idem uuid,p_body jsonb,p_confirm boolean) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,portal_private AS $$
DECLARE dk uuid;d portal_private.deals%rowtype;prior portal_private.monitoring_rail_final_evidence_v1%rowtype;latest portal_private.monitoring_rail_final_evidence_v1%rowtype;outrow portal_private.monitoring_rail_final_evidence_v1%rowtype;b jsonb;fullbody jsonb;fp text;eid uuid:=gen_random_uuid();task text;
BEGIN
 IF p_confirm IS DISTINCT FROM true OR p_expected_revision IS NULL OR p_expected_revision<0 OR p_idem IS NULL OR jsonb_typeof(p_body) IS DISTINCT FROM 'object' OR (SELECT count(*) FROM jsonb_object_keys(p_body))<>2 OR NOT p_body ?& ARRAY['deliveredNetTonnes','finalSettlementAmount'] THEN RAISE EXCEPTION 'MONITOR_RAIL_FINAL_INPUT_INVALID';END IF;
 dk:=portal_private.monitoring_invoice_deal_scope_v1(p_actor,p_auth,p_sid,p_imp,p_client,p_contract,p_deal);SELECT * INTO STRICT d FROM portal_private.deals WHERE id=dk AND v='rail';
 SELECT * INTO prior FROM portal_private.monitoring_rail_final_evidence_v1 WHERE deal_key=dk AND actor_key=p_actor AND idempotency_key=p_idem;
 IF FOUND THEN IF (prior.request_body - 'currency' - 'deliveryDocuments' - 'invoiceDocuments') IS DISTINCT FROM p_body OR prior.revision<>p_expected_revision+1 OR prior.predecessor_id IS DISTINCT FROM p_expected_event OR prior.client_key<>d.client_key OR prior.contract_key<>d.contract_key THEN RAISE EXCEPTION 'MONITOR_RAIL_FINAL_IDEMPOTENCY_CONFLICT';END IF;RETURN jsonb_build_object('dealId',p_deal,'eventId',prior.event_id,'revision',prior.revision,'financeTaskId',prior.finance_task_id,'reused',true);END IF;
 SELECT * INTO latest FROM portal_private.monitoring_rail_final_evidence_v1 WHERE deal_key=dk ORDER BY revision DESC LIMIT 1;
 IF coalesce(latest.revision,0)<>p_expected_revision OR latest.event_id IS DISTINCT FROM p_expected_event THEN RAISE EXCEPTION 'MONITOR_RAIL_FINAL_REVISION_CONFLICT';END IF;
 IF latest.event_id IS NOT NULL AND coalesce((portal_private.monitoring_rail_final_state_v1(dk)->>'attestationAvailable')::boolean,false) IS NOT TRUE THEN RAISE EXCEPTION 'MONITOR_RAIL_FINAL_REVIEW_PENDING_OR_COMPLETE';END IF;
 fullbody:=p_body||portal_private.monitoring_rail_final_documents_v1(dk);b:=portal_private.monitoring_rail_final_basis_v1(dk,fullbody);IF b IS NULL THEN RAISE EXCEPTION 'MONITOR_RAIL_FINAL_CURRENT_DOCUMENT_AND_BANK_BASIS_REQUIRED';END IF;
 fp:=portal_private.client_published_offer_sha_v1(b);IF latest.event_id IS NOT NULL AND fp IS NOT DISTINCT FROM latest.basis_sha256 THEN RAISE EXCEPTION 'MONITOR_RAIL_FINAL_NO_CHANGE';END IF;task:='TASK-FINANCE-RAIL-FINAL-'||eid::text;
 INSERT INTO portal_private.monitoring_rail_final_evidence_v1(event_id,deal_key,client_key,contract_key,revision,predecessor_id,actor_key,actor_auth_id,actor_session_id,idempotency_key,request_body,basis,basis_sha256,finance_task_id)
 VALUES(eid,d.id,d.client_key,d.contract_key,p_expected_revision+1,p_expected_event,p_actor,p_auth,p_sid,p_idem,fullbody,b,fp,task) RETURNING * INTO outrow;
 INSERT INTO portal_private.staff_tasks(task_id,title,description,status,priority,authority_domain,assigned_functional_role,client_key,contract_key,deal_key,source_type,source_object_id,source_version,source_hash,qa_only,created_by)
 VALUES(task,'Проверка окончательного расчёта по железнодорожной сделке '||p_deal,
 'Самостоятельно проверьте все текущие документы, фактическое нетто по СМГС с отметкой получателя, определите окончательный инвойс (или несколько) среди всех текущих инвойсов, проверьте окончательную сумму и условия; не включайте предварительные. Проверьте реальное поступление по банковским проводкам. При любом расхождении, предварительном расчёте или отсутствии подтверждения — HOLD. Только после проверки отправьте FUNCTIONAL_CONCLUSION на данную TASK, APPROVED confirmed=true без условий или открытых вопросов, source_refs: MONITORING_FINAL_EVIDENCE:'||eid::text||', FINAL_BASIS_SHA256:'||fp||', FINANCE_AUTHORITY:'||(b#>>'{bank,authorityId}')||'. Дополните source_refs обязательной ссылкой FINAL_INVOICE_VERSION:<UUID версии> для каждого фактического окончательного документа, не предположительно последнего. Не формировать и не изменять финансовые операции. SOURCE='||b::text,'NEW','HIGH','PAYMENT','FINANCE',d.client_key,d.contract_key,d.id,'MONITORING_RAIL_FINAL_EVIDENCE',eid::text,'MONITORING_RAIL_FINAL_EVIDENCE_V1',fp,false,p_actor);
 INSERT INTO portal_private.audit_events(actor_user_id,actor_role,action,entity_type,entity_id,metadata) VALUES(p_actor,'ADMIN','MONITORING_RAIL_FINAL_EVIDENCE_ATTESTED','DEAL',p_deal,jsonb_build_object('eventId',eid,'revision',outrow.revision,'basisSha256',fp,'financeTaskId',task,'sourceKind','OWNER_ATTESTATION','financeMutation',false));
 RETURN jsonb_build_object('dealId',p_deal,'eventId',eid,'revision',outrow.revision,'financeTaskId',task,'reused',false);
END$$;
REVOKE ALL ON FUNCTION portal_private.monitoring_rail_final_attest_v1(uuid,uuid,uuid,uuid,text,text,text,int,uuid,uuid,jsonb,boolean) FROM PUBLIC,anon,authenticated,service_role;
-- Latest exact existing non-QA Finance connector conclusion. No automated
-- conclusion or business mutation by the Admin or this function.
CREATE FUNCTION portal_private.monitoring_rail_final_review_v1(p_deal uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path=pg_catalog,portal_private AS $$
DECLARE e portal_private.monitoring_rail_final_evidence_v1%rowtype;currentbasis jsonb;c record;finalrefs jsonb;
BEGIN
 SELECT * INTO e FROM portal_private.monitoring_rail_final_evidence_v1 WHERE deal_key=p_deal ORDER BY revision DESC LIMIT 1;IF NOT FOUND THEN RETURN NULL;END IF;
 currentbasis:=portal_private.monitoring_rail_final_basis_v1(p_deal,e.request_body);IF currentbasis IS DISTINCT FROM e.basis OR portal_private.client_published_offer_sha_v1(currentbasis) IS DISTINCT FROM e.basis_sha256 THEN RETURN NULL;END IF;
 IF NOT EXISTS(SELECT 1 FROM portal_private.staff_tasks t WHERE t.task_id=e.finance_task_id AND t.deal_key=e.deal_key AND t.client_key=e.client_key AND t.contract_key=e.contract_key AND t.authority_domain='PAYMENT' AND t.assigned_functional_role::text='FINANCE' AND t.source_type='MONITORING_RAIL_FINAL_EVIDENCE' AND t.source_object_id=e.event_id::text AND t.source_version='MONITORING_RAIL_FINAL_EVIDENCE_V1' AND t.source_hash=e.basis_sha256 AND NOT t.qa_only AND t.status::text NOT IN ('REJECTED','CLOSED')) THEN RETURN NULL;END IF;
 SELECT r.record_id,r.status,r.payload,r.source_refs,r.created_at INTO STRICT c FROM portal_private.ai_coordination_records r WHERE r.target_type='TASK' AND r.target_id=e.finance_task_id AND r.record_type='FUNCTIONAL_CONCLUSION' AND r.functional_role::text='FINANCE' AND NOT r.qa_only AND r.version=(SELECT max(x.version) FROM portal_private.ai_coordination_records x WHERE x.target_type='TASK' AND x.target_id=e.finance_task_id AND x.record_type='FUNCTIONAL_CONCLUSION' AND x.functional_role::text='FINANCE' AND NOT x.qa_only) AND r.identity_id='AI-FINANCE' AND r.token_id IS NOT NULL AND r.server_slug='rona-mcp-finance-pilot' AND r.tool_name='functional_conclusion_submit';
 IF c.created_at<e.recorded_at OR c.status<>'APPROVED' OR c.payload->'confirmed' IS DISTINCT FROM 'true'::jsonb OR c.payload->'mandatory_conditions' IS DISTINCT FROM '[]'::jsonb OR c.payload->'open_issues' IS DISTINCT FROM '[]'::jsonb OR c.payload->>'entity_type' IS DISTINCT FROM 'TASK' OR c.payload->>'entity_id' IS DISTINCT FROM e.finance_task_id OR c.payload->>'status' IS DISTINCT FROM 'APPROVED' OR jsonb_typeof(c.source_refs) IS DISTINCT FROM 'array' OR NOT coalesce(c.source_refs @> jsonb_build_array('MONITORING_FINAL_EVIDENCE:'||e.event_id::text,'FINAL_BASIS_SHA256:'||e.basis_sha256,'FINANCE_AUTHORITY:'||(e.basis#>>'{bank,authorityId}')),false) THEN RETURN NULL;END IF;
 SELECT jsonb_agg(value ORDER BY value#>>'{}') INTO finalrefs FROM jsonb_array_elements(c.source_refs) WHERE value#>>'{}' LIKE 'FINAL_INVOICE_VERSION:%';
 IF finalrefs IS NULL OR jsonb_array_length(finalrefs)<1 OR jsonb_array_length(c.source_refs)<>3+jsonb_array_length(finalrefs) OR jsonb_array_length(finalrefs)<>(SELECT count(DISTINCT value#>>'{}') FROM jsonb_array_elements(finalrefs)) OR EXISTS(SELECT 1 FROM jsonb_array_elements(finalrefs) x WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(e.basis->'invoiceDocuments') doc WHERE x#>>'{}'='FINAL_INVOICE_VERSION:'||(doc->>'versionKey'))) THEN RETURN NULL;END IF;
 RETURN jsonb_build_object('finalInvoiceRefs',finalrefs,'eventId',e.event_id,'revision',e.revision,'basisSha256',e.basis_sha256,'financeConclusionId',c.record_id,'basis',e.basis);
EXCEPTION WHEN no_data_found OR too_many_rows THEN RETURN NULL;END$$;
REVOKE ALL ON FUNCTION portal_private.monitoring_rail_final_review_v1(uuid) FROM PUBLIC,anon,authenticated,service_role;
-- Admin state projection is narrow. Do not populate the two fields with
-- planned, tracking or inferred values. Only prior real owner attestation.
CREATE FUNCTION portal_private.monitoring_rail_final_state_v1(p_deal uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path=pg_catalog,portal_private AS $$
DECLARE docs jsonb; pricekind text; e portal_private.monitoring_rail_final_evidence_v1%rowtype; cur text;currentbasis jsonb;reviewed jsonb;bank jsonb;available boolean:=false;state text:='NOT_ATTESTED';amt numeric;needs_correction boolean:=false;
BEGIN
 SELECT m.terms_snapshot#>>'{price,currency}',m.terms_snapshot#>>'{price,kind}' INTO STRICT cur,pricekind FROM portal_private.monitoring_deal_registrations_v1 m JOIN portal_private.deals d ON d.id=m.deal_key AND d.v='rail' WHERE m.deal_key=p_deal AND portal_private.monitoring_invoice_registered_deal_v1(d.id) AND portal_private.monitoring_registration_link_valid_v1(m.application_key,m.deal_key);
 docs:=portal_private.monitoring_rail_final_documents_v1(p_deal);
 IF docs IS NOT NULL AND (pricekind='FIXED' OR pricekind='FORMULA' AND portal_private.monitoring_rail_final_formula_basis_v1(p_deal) IS NOT NULL) THEN
  BEGIN SELECT f.total_to_receive INTO STRICT amt FROM portal_private.deal_finance_authority_payments_v8_read_v1 f WHERE f.deal_key=p_deal AND f.is_terminal AND f.source_locked AND f.authority_state='AUTHORITATIVE' AND f.lifecycle_state='CURRENT' AND f.finance_status='PAID' AND btrim(f.obligation_currency::text)=cur;bank:=portal_private.monitoring_rail_final_bank_basis_v1(p_deal,amt,cur);available:=bank IS NOT NULL;EXCEPTION WHEN no_data_found OR too_many_rows THEN available:=false;END;
 END IF;
 SELECT * INTO e FROM portal_private.monitoring_rail_final_evidence_v1 WHERE deal_key=p_deal ORDER BY revision DESC LIMIT 1;
 IF FOUND THEN currentbasis:=portal_private.monitoring_rail_final_basis_v1(p_deal,e.request_body);reviewed:=portal_private.monitoring_rail_final_review_v1(p_deal);state:=CASE WHEN currentbasis IS DISTINCT FROM e.basis THEN 'STALE' WHEN reviewed IS NOT NULL THEN 'REVIEWED' ELSE 'PENDING_FINANCE' END;
  IF state='PENDING_FINANCE' THEN SELECT coalesce((SELECT r.status IN ('HOLD','REJECTED','APPROVED_WITH_CONDITIONS') FROM portal_private.ai_coordination_records r WHERE r.target_type='TASK' AND r.target_id=e.finance_task_id AND r.record_type='FUNCTIONAL_CONCLUSION' AND r.functional_role::text='FINANCE' AND NOT r.qa_only AND r.identity_id='AI-FINANCE' AND r.server_slug='rona-mcp-finance-pilot' AND r.tool_name='functional_conclusion_submit' AND r.token_id IS NOT NULL ORDER BY r.version DESC LIMIT 1),false) INTO needs_correction;END IF;
 END IF;
 RETURN jsonb_build_object('required',true,'revision',coalesce(e.revision,0),'eventId',e.event_id,'status',state,'currency',cur,'deliveredNetTonnes',e.basis->>'deliveredNetTonnes','finalSettlementAmount',e.basis->>'finalSettlementAmount','attestationAvailable',available AND (state IN ('NOT_ATTESTED','STALE') OR needs_correction));
EXCEPTION WHEN no_data_found OR too_many_rows THEN RETURN NULL;END$$;
REVOKE ALL ON FUNCTION portal_private.monitoring_rail_final_state_v1(uuid) FROM PUBLIC,anon,authenticated,service_role;
-- Refresh the existing neutral DEALS channel only on real Finance conclusions
-- addressed to a final evidence task. Do not generate any business record.
CREATE TRIGGER monitoring_rail_final_review_signal AFTER INSERT ON portal_private.ai_coordination_records FOR EACH ROW
 WHEN (NEW.record_type='FUNCTIONAL_CONCLUSION' AND NEW.functional_role='FINANCE' AND NEW.target_type='TASK' AND NEW.target_id LIKE 'TASK-FINANCE-RAIL-FINAL-%' AND NOT NEW.qa_only)
 EXECUTE FUNCTION portal_private.rona_admin_operations_touch_v1('DEALS');
COMMIT;
