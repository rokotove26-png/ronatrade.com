BEGIN;
ALTER TABLE portal_private.owner_price_snapshots ADD COLUMN road_tariff numeric CHECK(road_tariff>=0);
ALTER TABLE portal_private.owner_price_snapshots ADD COLUMN road_tariff_source_reference text;
ALTER TABLE portal_private.owner_price_snapshots ADD CONSTRAINT road_tariff_source_required CHECK(road_tariff IS NULL OR (v='road' AND nullif(btrim(road_tariff_source_reference),'') IS NOT NULL));
ALTER TABLE portal_private.owner_price_snapshots ADD CONSTRAINT road_price_no_rail_tariff CHECK(v<>'road' OR (rail_tariff IS NULL AND (rail_segments IS NULL OR rail_segments='[]'::jsonb)));
-- Keep the Agent cabinet out of this release. Existing rail price audience behavior is unchanged.
CREATE FUNCTION portal_private.road_price_no_agent_v1() RETURNS trigger
LANGUAGE plpgsql SET search_path='pg_catalog','portal_private' AS $$
BEGIN
 IF NEW.v='road' OR EXISTS(SELECT 1 FROM portal_private.publication_items pi WHERE pi.id=NEW.source_publication_item_key AND pi.v='road') THEN
  NEW.publish_agent:=false; NEW.agent_published_at:=NULL;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER road_price_no_agent_v1 BEFORE INSERT OR UPDATE OF publish_agent,agent_published_at,source_publication_item_key,v ON portal_private.owner_price_snapshots FOR EACH ROW EXECUTE FUNCTION portal_private.road_price_no_agent_v1();
REVOKE ALL ON FUNCTION portal_private.road_price_no_agent_v1() FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
