-- Source chain for transport-aware prices/applications/deals. No inference from product/basis text.
BEGIN;
CREATE FUNCTION portal_private.road_transport_mode_v1(p jsonb) RETURNS text
LANGUAGE plpgsql IMMUTABLE SET search_path='pg_catalog','portal_private' AS $$
DECLARE v text;
BEGIN
 IF p IS NULL OR NOT (p ? 'v') THEN RETURN 'rail'; END IF;
 v:=p->>'v';
 IF jsonb_typeof(p->'v') IS DISTINCT FROM 'string' OR v NOT IN ('rail','road') THEN
  RAISE EXCEPTION 'TRANSPORT_MODE_INVALID';
 END IF;
 RETURN v;
END $$;
CREATE FUNCTION portal_private.road_destination_v1(p jsonb) RETURNS text
LANGUAGE plpgsql IMMUTABLE SET search_path='pg_catalog','portal_private' AS $$
DECLARE a text; c text;
BEGIN
 a:=nullif(btrim(p#>>'{destination,address}'),''); c:=nullif(btrim(p#>>'{destination,country}'),'');
 IF a IS NULL OR c IS NULL OR length(a)>500 OR length(c)>120 OR position(' / ' in c)>0
  OR a ~ '[[:cntrl:]]' OR c ~ '[[:cntrl:]]'
  OR nullif(p#>>'{destination,station}','') IS NOT NULL OR nullif(p#>>'{destination,station_code}','') IS NOT NULL
  OR p ? 'border_crossing' OR p ? 'railway' THEN RAISE EXCEPTION 'ROAD_DESTINATION_SOURCE_CONFLICT'; END IF;
 RETURN a;
END $$;
CREATE FUNCTION portal_private.road_bundle_input_v1(b jsonb,delivered boolean) RETURNS text
LANGUAGE plpgsql IMMUTABLE SET search_path='pg_catalog','portal_private' AS $$
DECLARE p jsonb; v text; a text;
BEGIN
 p:=CASE WHEN delivered THEN b->'payload' ELSE b->'applicationDetails' END;
 v:=portal_private.road_transport_mode_v1(p);
 IF NOT delivered AND portal_private.road_transport_mode_v1(b)<>v THEN RAISE EXCEPTION 'TRANSPORT_SOURCE_CONFLICT'; END IF;
 IF v='road' THEN
   a:=portal_private.road_destination_v1(p);
   IF NOT delivered AND (nullif(btrim(b->>'destinationAddress'),'') IS DISTINCT FROM a
       OR nullif(btrim(b->>'destinationCountry'),'') IS DISTINCT FROM nullif(btrim(p#>>'{destination,country}'),'')
       OR nullif(b->>'destinationStation','') IS NOT NULL) THEN
    RAISE EXCEPTION 'ROAD_DESTINATION_SOURCE_CONFLICT';
   END IF;
 END IF;
 RETURN v;
END $$;
CREATE FUNCTION portal_private.road_assert_application_mode_v1(p_application_id text, p_mode text) RETURNS void
LANGUAGE plpgsql STABLE SET search_path='pg_catalog','portal_private' AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM portal_private.client_applications a WHERE a.application_id=p_application_id AND a.v=p_mode) THEN
  RAISE EXCEPTION 'TRANSPORT_SOURCE_CONFLICT';
 END IF;
END $$;
-- Snapshot and application transport follow the exact referenced publication item.
CREATE FUNCTION portal_private.road_price_snapshot_mode_v1() RETURNS trigger
LANGUAGE plpgsql SET search_path='pg_catalog','portal_private' AS $$
DECLARE authoritative text;
BEGIN
 IF NEW.source_publication_item_key IS NOT NULL THEN
  SELECT pi.v INTO authoritative FROM portal_private.publication_items pi WHERE pi.id=NEW.source_publication_item_key;
  IF authoritative IS NULL THEN RAISE EXCEPTION 'TRANSPORT_PRICE_SOURCE_ABSENT'; END IF;
  NEW.v:=authoritative;
 ELSIF NEW.v='road' THEN RAISE EXCEPTION 'TRANSPORT_PRICE_SOURCE_ABSENT'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER road_price_snapshot_mode_v1 BEFORE INSERT OR UPDATE OF source_publication_item_key,v ON portal_private.owner_price_snapshots
FOR EACH ROW EXECUTE FUNCTION portal_private.road_price_snapshot_mode_v1();
CREATE FUNCTION portal_private.road_application_mode_v1() RETURNS trigger
LANGUAGE plpgsql SET search_path='pg_catalog','portal_private' AS $$
DECLARE authoritative text; sep integer;
BEGIN
 IF TG_OP='UPDATE' AND NEW.v IS DISTINCT FROM OLD.v THEN RAISE EXCEPTION 'APPLICATION_TRANSPORT_IMMUTABLE'; END IF;
 IF NEW.source_publication_item_id IS NOT NULL THEN
  SELECT pi.v INTO authoritative FROM portal_private.publication_items pi WHERE pi.id=NEW.source_publication_item_id;
  IF authoritative IS NULL THEN RAISE EXCEPTION 'TRANSPORT_PRICE_SOURCE_ABSENT'; END IF;
  IF TG_OP='UPDATE' AND authoritative<>OLD.v THEN RAISE EXCEPTION 'APPLICATION_TRANSPORT_SOURCE_CONFLICT'; END IF;
  NEW.v:=authoritative;
 ELSIF NEW.v='road' THEN RAISE EXCEPTION 'TRANSPORT_PRICE_SOURCE_ABSENT'; END IF;
 IF NEW.v='road' THEN
  -- Historical parameter name p_destination_station is a generic text destination in the lower atomic writer;
  -- only the validated road bundle passes an address; separate typed storage keeps it distinct from rail fields.
  sep:=position(' / ' in NEW.destination);
  IF sep<2 THEN RAISE EXCEPTION 'ROAD_DESTINATION_SOURCE_CONFLICT'; END IF;
  NEW.road_destination_address:=nullif(btrim(substring(NEW.destination from sep+3)),'');
  IF NEW.road_destination_address IS NULL THEN RAISE EXCEPTION 'ROAD_DESTINATION_SOURCE_CONFLICT'; END IF;
 ELSE NEW.road_destination_address:=NULL; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER road_application_mode_v1 BEFORE INSERT OR UPDATE OF source_publication_item_id,v,road_destination_address,destination ON portal_private.client_applications
FOR EACH ROW EXECUTE FUNCTION portal_private.road_application_mode_v1();
-- Once a price has been referenced by an application or snapshot, do not reclassify it in place.
CREATE FUNCTION portal_private.road_price_mode_immutable_v1() RETURNS trigger
LANGUAGE plpgsql SET search_path='pg_catalog','portal_private' AS $$
BEGIN
 IF NEW.v IS DISTINCT FROM OLD.v AND (EXISTS(SELECT 1 FROM portal_private.client_applications a WHERE a.source_publication_item_id=OLD.id)
  OR EXISTS(SELECT 1 FROM portal_private.owner_price_snapshots s WHERE s.source_publication_item_key=OLD.id)) THEN
  RAISE EXCEPTION 'TRANSPORT_PRICE_IMMUTABLE'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER road_price_mode_immutable_v1 BEFORE UPDATE OF v ON portal_private.publication_items FOR EACH ROW EXECUTE FUNCTION portal_private.road_price_mode_immutable_v1();
-- New deal mode comes from the existing registration transaction; any later direct type mutation fails.
CREATE FUNCTION portal_private.road_deal_mode_immutable_v1() RETURNS trigger
LANGUAGE plpgsql SET search_path='pg_catalog','portal_private' AS $$
BEGIN IF NEW.v IS DISTINCT FROM OLD.v THEN RAISE EXCEPTION 'DEAL_TRANSPORT_IMMUTABLE'; END IF; RETURN NEW; END $$;
CREATE TRIGGER road_deal_mode_immutable_v1 BEFORE UPDATE OF v ON portal_private.deals FOR EACH ROW EXECUTE FUNCTION portal_private.road_deal_mode_immutable_v1();
REVOKE ALL ON FUNCTION portal_private.road_transport_mode_v1(jsonb),portal_private.road_destination_v1(jsonb),portal_private.road_bundle_input_v1(jsonb,boolean),portal_private.road_assert_application_mode_v1(text,text),portal_private.road_price_snapshot_mode_v1(),portal_private.road_application_mode_v1(),portal_private.road_price_mode_immutable_v1(),portal_private.road_deal_mode_immutable_v1() FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
