begin;
-- Local source proposal only. No actual approved product mapping/norm values
-- seeded in a public migration. Approved private configuration is one immutable
-- version; source absence is not an implicit tank capacity or load permission.
create table portal_private.client_vehicle_planning_source_v1(
 version_id uuid primary key default gen_random_uuid(),
 effective_at timestamptz not null unique,
 approved_at timestamptz not null,
 approval_reference text not null check(length(btrim(approval_reference)) between 1 and 500),
 product_classes jsonb not null check(jsonb_typeof(product_classes)='object'),
 rail_norms jsonb not null check(jsonb_typeof(rail_norms)='object'),
 road_oils_norm numeric check(road_oils_norm>0 and road_oils_norm=round(road_oils_norm,3)),
 created_at timestamptz not null default clock_timestamp()
);
alter table portal_private.client_vehicle_planning_source_v1 enable row level security;
revoke all on portal_private.client_vehicle_planning_source_v1 from public,anon,authenticated,service_role;
create trigger client_vehicle_planning_source_immutable_v1 before update or delete on portal_private.client_vehicle_planning_source_v1 for each row execute function portal_private.guard_application_append_only_v2();
create function portal_private.client_vehicle_planning_source_validate_v1()
returns trigger language plpgsql set search_path=pg_catalog,portal_private as $f$
begin
 if new.approved_at>new.effective_at or new.approved_at>clock_timestamp() or (select count(*) from jsonb_object_keys(new.product_classes))=0
 or exists(select 1 from jsonb_each(new.product_classes) e where btrim(e.key)='' or length(e.key)>320 or jsonb_typeof(e.value)<>'string' or e.value#>>'{}' not in ('GASOLINE','DIESEL','LPG','OILS'))
 or (select count(*) from jsonb_object_keys(new.rail_norms))<>3 or not(new.rail_norms ?& array['GASOLINE','DIESEL','LPG'])
 or exists(select 1 from jsonb_each(new.rail_norms) e where jsonb_typeof(e.value)<>'number' or e.value#>>'{}' !~ '^[0-9]+(\.[0-9]{1,3})?$' or (e.value#>>'{}')::numeric<=0)
 then raise exception 'VEHICLE_PLANNING_SOURCE_INVALID';end if;
 return new;
end $f$;
revoke all on function portal_private.client_vehicle_planning_source_validate_v1() from public,anon,authenticated,service_role;
create trigger client_vehicle_planning_source_validate_v1 before insert on portal_private.client_vehicle_planning_source_v1 for each row execute function portal_private.client_vehicle_planning_source_validate_v1();

-- No API/activation and no request mutation. Caller can use this only as an
-- explicitly labelled planning reference against an already verified product/
-- sale. Actual loading depends on the assigned vehicle/producer and safety
-- documents. Unsupported/unknown product or absent norm is NULL, not a guess.
create function portal_private.client_vehicle_planning_estimate_v1(p_sale jsonb,p_requested_tonnes numeric)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,portal_private as $f$
declare s portal_private.client_vehicle_planning_source_v1%rowtype;
 r portal_private.road_planning_norm_v1%rowtype; v_product_class text; transport text;
 norm numeric; n numeric; source_digest text; minimum integer:=1;
begin
 if jsonb_typeof(p_sale) is distinct from 'object' or p_sale->>'unit' is distinct from 'TONNE'
 or jsonb_typeof(p_sale->'product') is distinct from 'string' or p_requested_tonnes is null or p_requested_tonnes<=0 or p_requested_tonnes<>round(p_requested_tonnes,3) then raise exception 'VEHICLE_PLANNING_INPUT_INVALID';end if;
 transport:=p_sale->>'transport';
 if transport not in ('RAIL','ROAD') or transport is null then raise exception 'VEHICLE_PLANNING_INPUT_INVALID';end if;
 select * into s from portal_private.client_vehicle_planning_source_v1 where effective_at<=now() and approved_at<=now() order by effective_at desc limit 1;
 if not found then return null;end if;
 v_product_class:=s.product_classes->>(p_sale->>'product');
 if v_product_class not in ('GASOLINE','DIESEL','LPG','OILS') or v_product_class is null then return null;end if;
 if transport='RAIL' then
  if v_product_class='OILS' then return null;end if;
  if jsonb_typeof(p_sale->'minimumWagons') is distinct from 'number' or coalesce(p_sale->>'minimumWagons','')!~'^[1-9][0-9]{0,8}$' then raise exception 'VEHICLE_PLANNING_INPUT_INVALID';end if;
  minimum:=(p_sale->>'minimumWagons')::integer;norm:=(s.rail_norms->>v_product_class)::numeric;
  source_digest:=encode(sha256(convert_to(jsonb_build_object('versionId',s.version_id,'class',v_product_class,'norm',norm,'approvedAt',s.approved_at,'approval',s.approval_reference)::text,'UTF8')),'hex');
 else
  if p_sale->'minimumWagons' is distinct from 'null'::jsonb then raise exception 'VEHICLE_PLANNING_INPUT_INVALID';end if;
  -- ROAD tankers retain existing independently approved norms. Oils use
  -- the separately owner-approved euro-truck source, never a tanker norm.
  if v_product_class='OILS' then
   norm:=s.road_oils_norm;
   source_digest:=encode(sha256(convert_to(jsonb_build_object('versionId',s.version_id,'class',v_product_class,'norm',norm,'approvedAt',s.approved_at,'approval',s.approval_reference)::text,'UTF8')),'hex');
  else
   select * into r from portal_private.road_planning_norm_v1 q where q.product_class=v_product_class and q.approved_at<=now() and nullif(btrim(q.authority_reference),'') is not null;
  if not found then return null;end if;
  norm:=r.tonnes_per_vehicle;
  source_digest:=encode(sha256(convert_to(jsonb_build_object('versionId',s.version_id,'class',v_product_class,'norm',norm,'approvedAt',r.approved_at,'approval',r.authority_reference)::text,'UTF8')),'hex');
  end if;
 end if;
 if norm is null or norm<=0 then return null;end if;
 n:=greatest(ceil(p_requested_tonnes/norm),minimum);
 if n>2147483647 then raise exception 'VEHICLE_PLANNING_COUNT_UNREPRESENTABLE';end if;
 return jsonb_build_object('source','OWNER_APPROVED_VEHICLE_PLANNING_V1','versionId',s.version_id,'normSourceSha256',source_digest,'transport',transport,'productClass',v_product_class,'planningTonnesPerVehicle',norm,
  'requestedTonnes',p_requested_tonnes,'plannedVehicleCount',n,'planningCapacityTonnes',n*norm,'submissionTonnes',case when transport='RAIL' then n*norm else p_requested_tonnes end,'planningOnly',true,'actualLoadConfirmed',false);
end $f$;
revoke all on function portal_private.client_vehicle_planning_estimate_v1(jsonb,numeric) from public,anon,authenticated,service_role;
-- Recompute the complete displayed snapshot immediately before a NEW request.
-- An exact replay of an already accepted immutable request uses its stored
-- receipt rather than recalculating it against a different version.
create function portal_private.client_vehicle_planning_confirm_v1(p_sale jsonb,p_original_tonnes numeric,p_displayed jsonb)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,portal_private as $f$
declare expected jsonb;
begin
 expected:=portal_private.client_vehicle_planning_estimate_v1(p_sale,p_original_tonnes);
 if expected is null then raise exception 'VEHICLE_PLANNING_SOURCE_MISSING';end if;
 if p_displayed is distinct from expected then raise exception 'VEHICLE_PLANNING_STALE_OR_MISMATCH';end if;
 return expected;
end $f$;
revoke all on function portal_private.client_vehicle_planning_confirm_v1(jsonb,numeric,jsonb) from public,anon,authenticated,service_role;
commit;
