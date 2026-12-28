-- CMR is a transport document, not a railway closeout document or an addendum.
-- Preserve existing seven document kinds and their current triggers: CMR can occur once per vehicle, not once per deal.
BEGIN;
ALTER TABLE portal_private.owner_deal_documents DROP CONSTRAINT owner_deal_documents_document_kind_check;
ALTER TABLE portal_private.owner_deal_documents ADD CONSTRAINT owner_deal_documents_document_kind_check CHECK(document_kind IN ('ADDENDUM','INVOICE','SIGNED_ADDENDUM','EMPTY_WAGON_RETURN_INSTRUCTION','EMPTY_WAGON_RETURN_RAIL_CODES','SMGS_DELIVERY_STAMP','SMGS_EMPTY_WAGONS','CMR'));
CREATE FUNCTION portal_private.road_document_kind_scope_v1() RETURNS trigger
LANGUAGE plpgsql SET search_path='pg_catalog','portal_private' AS $$
DECLARE deal_mode text;
BEGIN
 IF NEW.document_kind NOT IN ('CMR','EMPTY_WAGON_RETURN_INSTRUCTION','EMPTY_WAGON_RETURN_RAIL_CODES','SMGS_DELIVERY_STAMP','SMGS_EMPTY_WAGONS') THEN RETURN NEW; END IF;
 SELECT d.v INTO deal_mode FROM portal_private.deals d WHERE d.id=NEW.deal_key;
 IF NEW.document_kind='CMR' THEN
  IF deal_mode IS DISTINCT FROM 'road' OR NOT EXISTS(SELECT 1 FROM portal_private.documents doc JOIN portal_private.deals d ON d.id=NEW.deal_key
    WHERE doc.id=NEW.document_key AND doc.deal_key=d.id AND doc.client_key=d.client_key AND doc.contract_key=d.contract_key AND upper(doc.document_type)='CMR')
   THEN RAISE EXCEPTION 'CMR_SOURCE_SCOPE_CONFLICT'; END IF;
 ELSIF deal_mode='road' THEN RAISE EXCEPTION 'RAIL_CLOSEOUT_REQUIRES_RAIL_DEAL'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER road_document_kind_scope_v1 BEFORE INSERT OR UPDATE OF deal_key,document_key,document_kind ON portal_private.owner_deal_documents FOR EACH ROW EXECUTE FUNCTION portal_private.road_document_kind_scope_v1();
-- This is the existing approved Documents UI action, directly bound to the current document and
-- authenticated Admin; the existing signed-document review scheduler is deliberately preserved.
CREATE FUNCTION public.owner_r1_review_deal_document_v1(p_document_id text,p_checked boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='pg_catalog','portal_private','public','auth' AS $$
DECLARE actor uuid; row record; changed boolean;
BEGIN
 actor:=portal_private.owner_r1_actor('ADMIN');
 IF p_document_id IS NULL OR length(btrim(p_document_id)) NOT BETWEEN 1 AND 160 OR p_checked IS NULL THEN RAISE EXCEPTION 'DOCUMENT_REVIEW_INPUT_INVALID'; END IF;
 SELECT odd.id,odd.document_kind,odd.checked_by_admin,doc.document_id,d.deal_id INTO STRICT row
 FROM portal_private.owner_deal_documents odd JOIN portal_private.documents doc ON doc.id=odd.document_key JOIN portal_private.deals d ON d.id=odd.deal_key
 JOIN portal_private.document_versions dv ON dv.id=doc.current_version_id AND dv.document_key=doc.id
 WHERE doc.document_id=p_document_id AND doc.deal_key=d.id AND doc.client_key=d.client_key AND doc.contract_key=d.contract_key
 AND doc.lifecycle_state::text='ACTIVE' AND doc.authority_state::text IN ('CONFIRMED','VERIFIED') AND dv.is_current AND dv.is_effective
 AND dv.lifecycle_state::text='ACTIVE' AND dv.authority_state::text IN ('CONFIRMED','VERIFIED') FOR UPDATE OF odd;
 changed:=row.checked_by_admin IS DISTINCT FROM p_checked;
 IF changed THEN
  UPDATE portal_private.owner_deal_documents SET checked_by_admin=p_checked,checked_at=CASE WHEN p_checked THEN now() END,checked_by=CASE WHEN p_checked THEN actor END,updated_at=now() WHERE id=row.id;
  INSERT INTO portal_private.audit_events(actor_user_id,actor_role,action,entity_type,entity_id,metadata) VALUES(actor,'ADMIN',CASE WHEN p_checked THEN 'OWNER_DEAL_DOCUMENT_REVIEWED' ELSE 'OWNER_DEAL_DOCUMENT_REVIEW_WITHDRAWN' END,'DEAL',row.deal_id,jsonb_build_object('document_id',row.document_id,'document_kind',row.document_kind));
 END IF;
 RETURN jsonb_build_object('documentId',row.document_id,'checked',p_checked,'changed',changed);
EXCEPTION WHEN no_data_found OR too_many_rows THEN RAISE EXCEPTION 'DOCUMENT_REVIEW_CURRENT_SCOPE_REQUIRED';
END $$;
REVOKE ALL ON FUNCTION portal_private.road_document_kind_scope_v1() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.owner_r1_review_deal_document_v1(text,boolean) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.owner_r1_review_deal_document_v1(text,boolean) TO authenticated;
COMMIT;
