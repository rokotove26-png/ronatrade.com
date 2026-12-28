-- Additive transport authority for the owner-approved Claude V4 design.
-- Historical records retain the rail interpretation. No historical business facts or money are overwritten.
-- Road application capability remains false until the atomic workflow, role projections and source gates are all deployed and verified.
BEGIN;
ALTER TABLE portal_private.publication_items ADD COLUMN v text NOT NULL DEFAULT 'rail' CHECK (v IN ('rail','road'));
ALTER TABLE portal_private.owner_price_snapshots ADD COLUMN v text NOT NULL DEFAULT 'rail' CHECK (v IN ('rail','road'));
ALTER TABLE portal_private.client_applications ADD COLUMN v text NOT NULL DEFAULT 'rail' CHECK (v IN ('rail','road'));
ALTER TABLE portal_private.client_applications ADD COLUMN road_destination_address text;
ALTER TABLE portal_private.deals ADD COLUMN v text NOT NULL DEFAULT 'rail' CHECK (v IN ('rail','road'));
ALTER TABLE portal_private.deals ADD COLUMN road_destination_address text;
ALTER TABLE portal_private.client_applications ADD CONSTRAINT road_application_address_required CHECK (v <> 'road' OR (road_destination_address IS NOT NULL AND length(btrim(road_destination_address)) BETWEEN 1 AND 500));
ALTER TABLE portal_private.deals ADD CONSTRAINT road_deal_address_required CHECK (v <> 'road' OR (road_destination_address IS NOT NULL AND length(btrim(road_destination_address)) BETWEEN 1 AND 500));
-- This is planning capacity, never vehicle legal limits, actual weights, or a tariff.
CREATE TABLE portal_private.road_planning_norm_v1 (
 product_class text PRIMARY KEY CHECK(product_class IN ('LPG','GASOLINE','DIESEL')),
 tonnes_per_vehicle numeric NOT NULL CHECK(tonnes_per_vehicle>0),
 authority_reference text NOT NULL,
 approved_at timestamptz NOT NULL
);
INSERT INTO portal_private.road_planning_norm_v1 VALUES
 ('LPG',20,'OWNER_CONFIRMATION_20261228_220438_MSK','2026-12-28T19:04:38Z'),
 ('GASOLINE',25,'OWNER_CONFIRMATION_20261228_220438_MSK','2026-12-28T19:04:38Z'),
 ('DIESEL',25,'OWNER_CONFIRMATION_20261228_220438_MSK','2026-12-28T19:04:38Z');
-- Opt-in vehicle assignment, limited to a particular road deal and operational interval.
-- One opaque digest for each device credential; never expose or store raw token, driver identity, phone, wifi or cell data.
CREATE TABLE portal_private.road_vehicle_assignments_v1 (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 deal_key uuid NOT NULL REFERENCES portal_private.deals(id),
 vehicle_number text NOT NULL CHECK(length(btrim(vehicle_number)) BETWEEN 1 AND 100),
 actual_load_tonnes numeric CHECK(actual_load_tonnes>0),
 cmr_document_key uuid REFERENCES portal_private.documents(id),
 cmr_number text,
 source_reference text NOT NULL CHECK(length(btrim(source_reference)) BETWEEN 1 AND 500),
 active_from timestamptz NOT NULL,
 active_until timestamptz NOT NULL CHECK(active_until>active_from),
 tracking_consent_confirmed_at timestamptz,
 device_token_sha256 text CHECK(device_token_sha256 ~ '^[0-9a-f]{64}$'),
 revoked_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(deal_key,vehicle_number),
 UNIQUE(device_token_sha256),
 CHECK(device_token_sha256 IS NULL OR tracking_consent_confirmed_at IS NOT NULL)
);
CREATE TABLE portal_private.road_positions_v1 (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 assignment_key uuid NOT NULL REFERENCES portal_private.road_vehicle_assignments_v1(id),
 source_kind text NOT NULL CHECK(source_kind IN ('TRACCAR','CARRIER_CONFIRMED')),
 source_ref text NOT NULL CHECK(length(btrim(source_ref)) BETWEEN 1 AND 500),
 observed_at timestamptz NOT NULL,
 received_at timestamptz NOT NULL DEFAULT now(),
 longitude double precision NOT NULL CHECK(longitude BETWEEN -180 AND 180),
 latitude double precision NOT NULL CHECK(latitude BETWEEN -90 AND 90),
 UNIQUE(assignment_key,source_kind,source_ref),
 UNIQUE(assignment_key,source_kind,observed_at)
);
CREATE INDEX road_positions_v1_assignment_time ON portal_private.road_positions_v1(assignment_key,observed_at DESC);
CREATE TABLE portal_private.road_route_authority_v1 (
 deal_key uuid PRIMARY KEY REFERENCES portal_private.deals(id),
 plan_geojson jsonb NOT NULL,
 source_reference text NOT NULL CHECK(length(btrim(source_reference)) BETWEEN 1 AND 500),
 confirmed_at timestamptz NOT NULL
);
ALTER TABLE portal_private.road_vehicle_assignments_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE portal_private.road_positions_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE portal_private.road_route_authority_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE portal_private.road_planning_norm_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON portal_private.road_vehicle_assignments_v1,portal_private.road_positions_v1,portal_private.road_route_authority_v1,portal_private.road_planning_norm_v1 FROM PUBLIC,anon,authenticated,service_role;
-- No direct role grants or public views. Later authority functions must reproduce current deal/context permissions.
COMMIT;
