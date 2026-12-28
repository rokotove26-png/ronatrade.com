-- Preserve road/rail separation in existing source-confirmed Operations price approval.
-- No price, publication, customer, or business record is created here.
BEGIN;
DO $road_patch$
DECLARE plan jsonb:=$plan$[{"schema":"portal_private","fn":"materialize_operations_price_compact_decision_v2","sha":"5e11173488827b35f6e5d587e77010134142251b2460847010d14abbd5f7592e","rules":[{"old":"if v_item_count=0 or v_item_count<>v_snapshot_count then v_error:='SOURCE_PRICE_ROWS_INCOMPLETE'; end if;","new":"if v_item_count=0 or v_item_count<>v_snapshot_count then v_error:='SOURCE_PRICE_ROWS_INCOMPLETE'; end if;\n    if v_error is null and exists(select 1 from portal_private.owner_price_snapshots s join portal_private.publication_items i on i.id=s.source_publication_item_key where i.publication_key=v_source.id and i.item_type::text='PRICE' and (s.v is distinct from i.v or (i.v='road' and (nullif(btrim(i.basis),'') is null or s.final_station is not null or s.rail_tariff is not null or coalesce(s.rail_segments,'[]'::jsonb)<>'[]'::jsonb)))) then v_error:='ROAD_PRICE_SOURCE_SCOPE_INVALID'; end if;"},{"old":"coalesce(nullif(btrim(s.final_station),''),regexp_replace(btrim(i.basis),'^CPT\\s+','','i')) station,min(i.item_order) first_order","new":"case when i.v='road' then 'ROAD:'||btrim(i.basis) else coalesce(nullif(btrim(s.final_station),''),regexp_replace(btrim(i.basis),'^CPT\\s+','','i')) end station,min(i.item_order) first_order"},{"old":"group by coalesce(nullif(btrim(s.final_station),''),regexp_replace(btrim(i.basis),'^CPT\\s+','','i'))","new":"group by case when i.v='road' then 'ROAD:'||btrim(i.basis) else coalesce(nullif(btrim(s.final_station),''),regexp_replace(btrim(i.basis),'^CPT\\s+','','i')) end"},{"old":"coalesce(nullif(btrim(s.final_station),''),regexp_replace(btrim(i.basis),'^CPT\\s+','','i')) station,s.sale_price,i.item_order","new":"case when i.v='road' then 'ROAD:'||btrim(i.basis) else coalesce(nullif(btrim(s.final_station),''),regexp_replace(btrim(i.basis),'^CPT\\s+','','i')) end station,s.sale_price,i.item_order"},{"old":"'final_station',coalesce(nullif(btrim(s.final_station),''),regexp_replace(btrim(i.basis),'^CPT\\s+','','i')),","new":"'v',i.v,'currency',s.currency,'delivery_basis',i.basis,'final_station',case when i.v='road' then null else coalesce(nullif(btrim(s.final_station),''),regexp_replace(btrim(i.basis),'^CPT\\s+','','i')) end,"}]},{"schema":"public","fn":"owner_apply_price_change_proposal","sha":"7e3265929d9aa0fd9447747a9859778df466bcaf55aa401b4b0ed4e86308a04c","rules":[{"old":"  if coalesce(v_mode,'')='FULL_PRICE_LIST_HANDOFF' then","new":"  if coalesce(v_mode,'')<>'FULL_PRICE_LIST_SOURCE_HANDOFF' and exists(select 1 from portal_private.owner_price_change_proposals p join portal_private.publication_items i on i.publication_key=p.base_publication_key where p.id=p_proposal_id and i.item_type::text='PRICE' and i.v='road') then raise exception 'ROAD_PRICE_REQUIRES_FULL_SOURCE_HANDOFF'; end if;\n\n  if coalesce(v_mode,'')='FULL_PRICE_LIST_HANDOFF' then"}]}]$plan$::jsonb;
 item jsonb; change jsonb; before_source text; after_source text; hits integer;
BEGIN
 FOR item IN SELECT value FROM jsonb_array_elements(plan) LOOP
  SELECT pg_get_functiondef(p.oid) INTO STRICT before_source FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname=item->>'schema' AND p.proname=item->>'fn';
  IF encode(extensions.digest(before_source,'sha256'),'hex') IS DISTINCT FROM item->>'sha' THEN RAISE EXCEPTION 'ROAD_PRICE_HANDOFF_SOURCE_DRIFT:%',item->>'fn'; END IF;
  after_source:=before_source;
  FOR change IN SELECT value FROM jsonb_array_elements(item->'rules') LOOP
   hits:=(length(after_source)-length(replace(after_source,change->>'old','')))/length(change->>'old');
   IF hits<>1 THEN RAISE EXCEPTION 'ROAD_PRICE_HANDOFF_ANCHOR_DRIFT:%',item->>'fn'; END IF;
   after_source:=replace(after_source,change->>'old',change->>'new');
  END LOOP;
  INSERT INTO portal_private.operations_rpc_source_backups_v1(routine_name,backup_tag,source_sha256,sql_definition) VALUES((item->>'schema')||'.'||(item->>'fn'),'BEFORE_ROAD_PRICE_HANDOFF_V1',item->>'sha',before_source) ON CONFLICT DO NOTHING;
  EXECUTE after_source;
 END LOOP;
END $road_patch$;
COMMIT;

