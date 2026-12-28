-- Road records must never enter existing railway-only source or completion paths.
-- No updates/backfills: every pre-existing deal defaults to rail and the existing checks remain authoritative.
BEGIN;
CREATE FUNCTION portal_private.rail_require_rail_deal_v1() RETURNS trigger
LANGUAGE plpgsql SET search_path='pg_catalog','portal_private' AS $$
BEGIN
 IF NEW.deal_key IS NOT NULL AND EXISTS(SELECT 1 FROM portal_private.deals d WHERE d.id=NEW.deal_key AND d.v='road') THEN
  RAISE EXCEPTION 'RAIL_SOURCE_REQUIRES_RAIL_DEAL';
 END IF;
 RETURN NEW;
END $$;
DO $$
DECLARE tab text;
BEGIN
 FOREACH tab IN ARRAY ARRAY['rail_documents','rail_deal_route_assignments_v1','rail_deal_monitoring_control_v1','rail_monitoring_targets','rail_movement_events','rail_xlsx_dislocation_events_v1','rail_xlsx_resolution_decisions_v1'] LOOP
  EXECUTE format('CREATE TRIGGER rail_require_rail_deal_v1 BEFORE INSERT OR UPDATE OF deal_key ON portal_private.%I FOR EACH ROW EXECUTE FUNCTION portal_private.rail_require_rail_deal_v1()',tab);
 END LOOP;
END $$;
CREATE FUNCTION portal_private.road_route_validate_v1() RETURNS trigger
LANGUAGE plpgsql SET search_path='pg_catalog','portal_private' AS $$
DECLARE pt jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM portal_private.deals d WHERE d.id=NEW.deal_key AND d.v='road') THEN RAISE EXCEPTION 'ROAD_DEAL_REQUIRED'; END IF;
 IF jsonb_typeof(NEW.plan_geojson) IS DISTINCT FROM 'object' OR NEW.plan_geojson->>'type' IS DISTINCT FROM 'LineString'
 OR jsonb_typeof(NEW.plan_geojson->'coordinates') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'ROAD_ROUTE_COORDINATES_INVALID'; END IF;
 IF jsonb_array_length(NEW.plan_geojson->'coordinates') NOT BETWEEN 2 AND 10000 THEN RAISE EXCEPTION 'ROAD_ROUTE_COORDINATES_INVALID'; END IF;
 FOR pt IN SELECT value FROM jsonb_array_elements(NEW.plan_geojson->'coordinates') LOOP
  IF jsonb_typeof(pt) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'ROAD_ROUTE_COORDINATES_INVALID'; END IF;
  IF jsonb_array_length(pt)<>2 OR jsonb_typeof(pt->0) IS DISTINCT FROM 'number' OR jsonb_typeof(pt->1) IS DISTINCT FROM 'number' THEN RAISE EXCEPTION 'ROAD_ROUTE_COORDINATES_INVALID'; END IF;
  IF (pt->>0)::numeric NOT BETWEEN -180 AND 180 OR (pt->>1)::numeric NOT BETWEEN -90 AND 90 THEN RAISE EXCEPTION 'ROAD_ROUTE_COORDINATES_INVALID'; END IF;
 END LOOP;
 RETURN NEW;
END $$;
CREATE TRIGGER road_route_validate_v1 BEFORE INSERT OR UPDATE ON portal_private.road_route_authority_v1 FOR EACH ROW EXECUTE FUNCTION portal_private.road_route_validate_v1();
REVOKE ALL ON FUNCTION portal_private.rail_require_rail_deal_v1(),portal_private.road_route_validate_v1() FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
