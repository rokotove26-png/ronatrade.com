begin;
-- Source-locked production ROAD trigger currently permits ROAD only via a
-- legacy publication item. New nonbinding inquiry does not have (and must
-- never fabricate) that item. Accept only the independently verified exact
-- immutable alternative snapshot in the existing atomic INSERT transaction.
-- Legacy modes, publication transport checks and all UPDATE rules unchanged.
do $f$
declare src text; source_hash text; anchor text:=' ELSIF NEW.v=''road'' THEN RAISE EXCEPTION ''TRANSPORT_PRICE_SOURCE_ABSENT''; END IF;';
 replacement text:=$guard$ ELSIF NEW.v='road' THEN
  IF TG_OP='INSERT' AND NEW.price_mode::text='REQUEST_ALTERNATIVE_INQUIRY'
     AND NEW.source_publication_item_id IS NULL AND NEW.source_publication_id IS NULL
     AND portal_private.client_alternative_inquiry_insert_valid_v1(NEW) THEN
    -- Full immutable source revalidated; later fresh-price gate remains.
    NULL;
  ELSE RAISE EXCEPTION 'TRANSPORT_PRICE_SOURCE_ABSENT'; END IF;
 END IF;$guard$;
begin
 select pg_get_functiondef(p.oid),encode(sha256(convert_to(p.prosrc,'UTF8')),'hex') into src,source_hash from pg_proc p where p.oid='portal_private.road_application_mode_v1()'::regprocedure;
 if source_hash is distinct from '44fcc6d71f3ce475fd3b53600f6e59d30bb643d402400cb10f12eb84fa03868b' or src is null or (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 then raise exception 'REQUEST_ROAD_TRIGGER_SOURCE_CONFLICT';end if;
 if not exists(select 1 from pg_trigger tg where tg.tgrelid='portal_private.client_applications'::regclass and tg.tgname='road_application_mode_v1' and tg.tgfoid='portal_private.road_application_mode_v1()'::regprocedure and tg.tgenabled='O' and not tg.tgisinternal) then raise exception 'REQUEST_ROAD_TRIGGER_NOT_ACTIVE';end if;
 execute replace(src,anchor,replacement);
end $f$;
commit;
