-- Road operational source documents may contain driver information. Only the CMR is a client-facing transport document.
BEGIN;
DO $road_scope$
DECLARE s text; anchor text:='    where d.id = p_document_key';
BEGIN
 SELECT pg_get_functiondef(p.oid) INTO STRICT s FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='portal_private' AND p.proname='client_user_has_document_access';
 IF encode(extensions.digest(s,'sha256'),'hex')<>'4a89f9fde6fcb2026ef02caa71cd1418b1edb6bb4c4d76e259df102dcb831b18' OR (length(s)-length(replace(s,anchor,'')))/length(anchor)<>1 THEN RAISE EXCEPTION 'ROAD_DOCUMENT_ACCESS_SOURCE_DRIFT'; END IF;
 INSERT INTO portal_private.operations_rpc_source_backups_v1(routine_name,backup_tag,source_sha256,sql_definition) VALUES('portal_private.client_user_has_document_access','BEFORE_PORTAL_TRANSPORT_V1','4a89f9fde6fcb2026ef02caa71cd1418b1edb6bb4c4d76e259df102dcb831b18',s) ON CONFLICT DO NOTHING;
 EXECUTE replace(s,anchor,anchor||E'\n      and left(upper(d.document_type),5)<>\'ROAD_\'\n      and (upper(d.document_type)<>\'CMR\' or exists(select 1 from portal_private.deals rd where rd.id=d.deal_key and rd.v=\'road\' and rd.client_key=d.client_key and rd.contract_key=d.contract_key))');
END $road_scope$;
COMMIT;
