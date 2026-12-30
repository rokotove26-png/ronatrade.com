begin;
-- New immutable book, no seed or import from retired legacy prices. The freeze
-- includes the exact private draft snapshot but stores only the selling DTO.
-- Owner-authorized generic publication signal: existing marker table only.
-- No draft signal, business payload or new grants/publication membership.
alter table public.rona_admin_operations_invalidation_v1 drop constraint rona_admin_operations_invalidation_v1_domain_check;
alter table public.rona_admin_operations_invalidation_v1 add constraint rona_admin_operations_invalidation_v1_domain_check
 check(domain in ('OPERATIONS','DEALS','DOCUMENTS','FINANCE','RAIL','REGISTRY','PRICES','PRICE_PUBLICATIONS'));
insert into public.rona_admin_operations_invalidation_v1(domain,version,updated_at) values('PRICE_PUBLICATIONS',1,clock_timestamp()) on conflict(domain) do nothing;
create function portal_private.formula_price_sale_projection_v1(p jsonb)
returns jsonb language sql immutable security invoker set search_path=pg_catalog as $fn$
 select jsonb_build_object('product',p->'product','producer',p->'producer',
 'originCountryCode',p->'originCountryCode','destinationCountryCode',p->'destinationCountryCode',
 'destination',p->'destination','border',p->'border','basis',p->'basis','currency',p->'currency',
 'unit',p->'unit','transport',p->'transport','minimumWagons',p->'minimumWagons',
 'formula',case when p->'formula'='null'::jsonb then 'null'::jsonb else jsonb_build_object('indexCode',p#>'{formula,indexCode}','salePremium',p#>'{formula,salePremium}','pricingDateBasis',p#>'{formula,pricingDateBasis}') end,
 'fixedPrice',p->'fixedPrice','validFrom',p->'validFrom','validTo',p->'validTo',
 'buyerPayments',(select jsonb_agg(jsonb_build_object('advancePercent',o->'advancePercent','balancePercent',o->'balancePercent','balanceTrigger',o->'balanceTrigger') order by n) from jsonb_array_elements(p->'buyerPayments') with ordinality as x(o,n)),
 'paymentDeadlineBankingDays',p->'paymentDeadlineBankingDays')
$fn$;
revoke all on function portal_private.formula_price_sale_projection_v1(jsonb) from public,anon,authenticated,service_role;
create table portal_private.formula_price_publications_v1(
 publication_revision bigint generated always as identity primary key,
 fingerprint text not null unique check(fingerprint~'^[a-f0-9]{64}$'),
 audience text[] not null check(audience=array['CLIENT','AGENT']::text[]),
 items jsonb not null check(jsonb_typeof(items)='array' and jsonb_array_length(items)>0),
 published_at timestamptz not null default clock_timestamp(),
 actor_portal_user_id uuid not null,actor_auth_user_id uuid not null,actor_session_id uuid not null
);
alter table portal_private.formula_price_publications_v1 enable row level security;
revoke all on portal_private.formula_price_publications_v1 from public,anon,authenticated,service_role;
create function portal_private.formula_price_publication_snapshot_v1()
returns table(fingerprint text,items jsonb) language sql stable security definer set search_path=pg_catalog,portal_private as $fn$
 select encode(sha256(convert_to(jsonb_build_object('audience',array['CLIENT','AGENT'], 'drafts',coalesce(jsonb_agg(jsonb_build_object('id',draft_id,'revision',revision,'payload',payload) order by draft_id),'[]'::jsonb))::text,'UTF8')),'hex'),
 coalesce(jsonb_agg(portal_private.formula_price_sale_projection_v1(payload) order by draft_id),'[]'::jsonb)
 from portal_private.formula_price_drafts_v1 where (payload->>'validTo')::date >= (now() at time zone 'Asia/Bishkek')::date
$fn$;
revoke all on function portal_private.formula_price_publication_snapshot_v1() from public,anon,authenticated,service_role;
create function portal_private.formula_price_publication_preview_v1(p_user uuid,p_auth uuid,p_sid uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,portal_private as $fn$
declare s record; latest portal_private.formula_price_publications_v1%rowtype;
begin
 if not portal_private.formula_price_draft_owner_v1(p_user,p_auth,p_sid) then raise exception 'OWNER_REQUIRED';end if;
 select * into s from portal_private.formula_price_publication_snapshot_v1();
 select * into latest from portal_private.formula_price_publications_v1 order by publication_revision desc limit 1;
 return jsonb_build_object('source','FORMULA_PRICE_PUBLICATION_PREVIEW_V1','fingerprint',s.fingerprint,'items',s.items,'audience',array['CLIENT','AGENT'],'publishedAt',latest.published_at,'alreadyPublished',coalesce(latest.fingerprint=s.fingerprint,false));
end $fn$;
revoke all on function portal_private.formula_price_publication_preview_v1(uuid,uuid,uuid) from public,anon,authenticated,service_role;
create function portal_private.formula_price_publish_v1(p_fingerprint text,p_confirm boolean,p_audience text[],p_user uuid,p_auth uuid,p_sid uuid)
returns jsonb language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $fn$
declare s record; prior portal_private.formula_price_publications_v1%rowtype; result portal_private.formula_price_publications_v1%rowtype;
begin
 if not portal_private.formula_price_draft_owner_v1(p_user,p_auth,p_sid) then raise exception 'OWNER_REQUIRED';end if;
 if p_confirm is distinct from true or p_audience is distinct from array['CLIENT','AGENT']::text[] or p_fingerprint is null or p_fingerprint!~'^[a-f0-9]{64}$' then raise exception 'INVALID_PRICE_PUBLICATION';end if;
 perform pg_advisory_xact_lock(hashtextextended('RONA_FORMULA_PRICE_PUBLICATION_V1',0));
 lock table portal_private.formula_price_drafts_v1 in share mode;
 -- Revalidate the exact active owner after waiting on either lock.
 if not portal_private.formula_price_draft_owner_v1(p_user,p_auth,p_sid) then raise exception 'OWNER_REQUIRED';end if;
 select * into s from portal_private.formula_price_publication_snapshot_v1();
 if s.fingerprint<>p_fingerprint or jsonb_array_length(s.items)=0 then raise exception 'PRICE_PUBLICATION_CHANGED';end if;
 select * into prior from portal_private.formula_price_publications_v1 order by publication_revision desc limit 1;
 if prior.fingerprint=s.fingerprint then result:=prior;
 else
  -- A previously superseded exact snapshot must not be reactivated implicitly.
  if exists(select 1 from portal_private.formula_price_publications_v1 where fingerprint=s.fingerprint) then raise exception 'PRICE_PUBLICATION_CHANGED';end if;
  insert into portal_private.formula_price_publications_v1(fingerprint,audience,items,actor_portal_user_id,actor_auth_user_id,actor_session_id)
   values(s.fingerprint,p_audience,s.items,p_user,p_auth,p_sid) returning * into result;
  update public.rona_admin_operations_invalidation_v1 set version=version+1,updated_at=clock_timestamp() where domain='PRICE_PUBLICATIONS';
  if not found then raise exception 'PRICE_PUBLICATION_UNAVAILABLE';end if;
 end if;
 return jsonb_build_object('source','FORMULA_PRICE_PUBLICATION_V1','publishedAt',result.published_at,'itemCount',jsonb_array_length(result.items),'alreadyPublished',prior.fingerprint is not distinct from s.fingerprint);
end $fn$;
revoke all on function portal_private.formula_price_publish_v1(text,boolean,text[],uuid,uuid,uuid) from public,anon,authenticated,service_role;
-- Trusted Edge invokes this only in the same SQL statement as current scope
-- authorization. No app-role EXECUTE, no public RPC or direct table access.
create function portal_private.formula_price_published_sales_v1(p_role text)
returns jsonb language sql stable security definer set search_path=pg_catalog,portal_private as $fn$
 with day as (select (now() at time zone 'Asia/Bishkek')::date d), latest as (
 select published_at,items,audience from portal_private.formula_price_publications_v1 order by publication_revision desc limit 1
 ), rows as (select portal_private.formula_price_sale_projection_v1(x.item)||jsonb_build_object('availability',case when (x.item->>'validFrom')::date>day.d then 'UPCOMING' else 'CURRENT' end) item,x.n from latest cross join day cross join lateral jsonb_array_elements(latest.items) with ordinality x(item,n) where p_role=any(latest.audience) and (x.item->>'validTo')::date>=day.d)
 select case when p_role not in ('CLIENT','AGENT') or p_role is null then null else jsonb_build_object('source','FORMULA_PRICE_PUBLICATION_V1','asOf',day.d,'publishedAt',(select published_at from latest where p_role=any(audience)), 'items',coalesce((select jsonb_agg(item order by n) from rows),'[]'::jsonb)) end from day
$fn$;
revoke all on function portal_private.formula_price_published_sales_v1(text) from public,anon,authenticated,service_role;
commit;
