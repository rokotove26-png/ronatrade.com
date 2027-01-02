\set ON_ERROR_STOP on
-- Exact current live function SOURCE ONLY, verified sha44fcc6d71f3ce475fd3b53600f6e59d30bb643d402400cb10f12eb84fa03868b.
-- Historical fixture lacks this current source; never run outside disposable DB.
do $$begin if to_regclass('test_requests_v1.f') is null or to_regclass('portal_private.qa_session_roles') is null or current_database()<>'qa_candidate' then raise exception 'DISPOSABLE_DATABASE_REQUIRED';end if;end$$;
alter table portal_private.publication_items add column if not exists v text not null default 'rail';
create or replace function portal_private.road_application_mode_v1()
 returns trigger
 language plpgsql
 set search_path to 'pg_catalog','portal_private'
as $function$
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
END $function$;
create trigger road_application_mode_v1 before insert or update of source_publication_item_id,v,road_destination_address,destination on portal_private.client_applications for each row execute function portal_private.road_application_mode_v1();
select test_application_v2.check_true((select encode(sha256(convert_to(prosrc,'UTF8')),'hex')='44fcc6d71f3ce475fd3b53600f6e59d30bb643d402400cb10f12eb84fa03868b' from pg_proc where oid='portal_private.road_application_mode_v1()'::regprocedure),'exact current real ROAD trigger source fingerprint');
