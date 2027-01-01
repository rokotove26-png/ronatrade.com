-- Additive, empty private publication ledger. No business price or client data.
create function portal_private.market_native_group_valid_v1(p jsonb) returns boolean
language plpgsql immutable set search_path=pg_catalog,portal_private as $$
declare d text; expected text[]; x jsonb; h jsonb; prev jsonb; last_point jsonb;
 i integer:=0; s text; u text; k text; src text; title text; link text; series text;
 t text; v numeric; prior_time timestamptz; observed timestamptz; retrieved timestamptz;
 c jsonb; preceding jsonb; g boolean; e boolean;
begin
 if jsonb_typeof(p)is distinct from 'object' or (select count(*) from jsonb_object_keys(p))<>5
 or not p ?& array['schema','releaseStatus','domain','retrievedAt','instruments']
 or p->>'schema' is distinct from 'RONA_MARKET_NATIVE_GROUP_V1'
 or p->>'releaseStatus' is distinct from 'APPROVED_EXTERNAL_REFERENCE'
 or coalesce(p->>'retrievedAt','') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$' then return false; end if;
 retrieved:=(p->>'retrievedAt')::timestamptz; d:=p->>'domain';
 expected:=case d when 'ENERGY' then array['BRENT','WTI','GAS'] when 'GOLD' then array['GOLD']
 when 'FX' then array['USD/RUB','RUB/USD','EUR/USD','EUR/RUB','KZT/USD','KZT/RUB','KGS/USD','KGS/RUB','UZS/USD','UZS/RUB','TJS/USD','TJS/RUB','TMT/USD','TMT/RUB','BYN/USD','BYN/RUB','AED/USD','AED/RUB','CNY/USD','CNY/RUB'] end;
 if expected is null or jsonb_typeof(p->'instruments') is distinct from 'array' or jsonb_array_length(p->'instruments')<>cardinality(expected) then return false;end if;
 for x in select value from jsonb_array_elements(p->'instruments') loop
  i:=i+1;s:=expected[i];g:=s='GOLD';e:=d='ENERGY';series:=null;
  if g then u:='USD/oz';k:='INDICATIVE_SPOT';src:='XAUS';title:='XAUS · indicative spot';link:='https://xaus.com/api/';
  elsif e then u:=case s when 'GAS' then 'USD/MMBtu' else 'USD/bbl' end;k:='DAILY_CLOSE';src:='EIA_OFFICIAL';title:='U.S. EIA · daily spot';
   series:=case s when 'BRENT' then 'RBRTE' when 'WTI' then 'RWTC' else 'RNGWHHD' end;
   link:=case s when 'BRENT' then 'https://www.eia.gov/dnav/pet/hist/rbrted.htm' when 'WTI' then 'https://www.eia.gov/dnav/pet/hist/rwtcd.htm' else 'https://www.eia.gov/dnav/ng/hist/rngwhhdD.htm' end;
  else u:=split_part(s,'/',2);k:='OFFICIAL_FX_REFERENCE';src:='CBU';title:='CBU · official daily';link:='https://cbu.uz/en/arkhiv-kursov-valyut/veb-masteram/';end if;
  if jsonb_typeof(x)is distinct from 'object' or (select count(*) from jsonb_object_keys(x))<>14 or not x ?& array['symbol','unit','kind','source','sourceTitle','sourceUrl','seriesId','state','value','asOf','publishedOn','sourceUpdatedOn','change','history']
    or x->>'symbol' is distinct from s or x->>'unit' is distinct from u or x->>'kind' is distinct from k or x->>'source' is distinct from src or x->>'sourceTitle' is distinct from title or x->>'sourceUrl' is distinct from link or x->>'seriesId' is distinct from series
    or coalesce(x->>'state','') not in ('STALE',case when g then 'FRESH_SPOT' when e then 'DAILY_CLOSE' else 'DAILY_REFERENCE' end)
    or jsonb_typeof(x->'value') is distinct from 'number' then return false;end if;
  v:=(x->>'value')::numeric;if abs(v)>=1000000000 or (not e and v<=0) then return false;end if;
  t:=x->>'asOf';if t is null or t !~ (case when g then '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$' else '^\d{4}-\d{2}-\d{2}$' end) then return false;end if;
  observed:=case when g then t::timestamptz else t::date::timestamp at time zone 'UTC' end;
  if (g and observed>retrieved+interval '15 seconds') or (e and t::date>(retrieved at time zone 'UTC')::date) or (not g and not e and t::date>(retrieved at time zone 'Asia/Tashkent')::date) then return false;end if;
  if e then t:=x->>'publishedOn';if t is null or t !~ '^\d{4}-\d{2}-\d{2}$' or t::date<(observed at time zone 'UTC')::date or t::date>(retrieved at time zone 'UTC')::date then return false;end if;
  elsif x->'publishedOn'<>'null'::jsonb then return false;end if;
  if x->'sourceUpdatedOn'<>'null'::jsonb then t:=x->>'sourceUpdatedOn';if t is null or t !~ '^\d{4}-\d{2}-\d{2}$' or t::date<(observed at time zone 'UTC')::date or t::date>(retrieved at time zone 'UTC')::date then return false;end if;end if;
  if jsonb_typeof(x->'history') is distinct from 'array' or jsonb_array_length(x->'history') not between 1 and 30 then return false;end if;
  prior_time:=null;prev:=null;last_point:=null;
  for h in select value from jsonb_array_elements(x->'history') loop
   if jsonb_typeof(h)is distinct from 'object' or (select count(*) from jsonb_object_keys(h))<>2 or not h ?& array['asOf','value'] or jsonb_typeof(h->'value') is distinct from 'number' then return false;end if;
   t:=h->>'asOf';if t is null or t !~ (case when g then '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$' else '^\d{4}-\d{2}-\d{2}$' end) then return false;end if;
   if abs((h->>'value')::numeric)>=1000000000 or (not e and (h->>'value')::numeric<=0) then return false;end if;
   if (case when g then t::timestamptz else t::date::timestamp at time zone 'UTC' end)>observed or (prior_time is not null and (case when g then t::timestamptz else t::date::timestamp at time zone 'UTC' end)<=prior_time) then return false;end if;
   prior_time:=case when g then t::timestamptz else t::date::timestamp at time zone 'UTC' end;prev:=last_point;last_point:=h;
  end loop;
  if not g and (last_point->>'asOf' is distinct from x->>'asOf' or last_point->'value' is distinct from x->'value') then return false;end if;
  c:=x->'change';if c<>'null'::jsonb then
   preceding:=case when g and last_point->>'asOf'<>x->>'asOf' then last_point else prev end;
   if preceding is null or jsonb_typeof(c)is distinct from 'object' or (select count(*) from jsonb_object_keys(c))<>3 or not c ?& array['percent','previousAsOf','basis'] or jsonb_typeof(c->'percent')is distinct from 'number' or c->>'previousAsOf' is distinct from preceding->>'asOf' or c->>'basis' is distinct from (case when g then 'PREVIOUS_5MIN_SAMPLE' when e then 'PREVIOUS_OBSERVATION' else 'PREVIOUS_OFFICIAL_REFERENCE' end)
    or (preceding->>'value')::numeric=0 or abs((c->>'percent')::numeric-(v/(preceding->>'value')::numeric-1)*100)>0.00000001
    or observed-(case when g then (preceding->>'asOf')::timestamptz else (preceding->>'asOf')::date::timestamp at time zone 'UTC' end) not between interval '1 second' and (case when g then interval '6 minutes' else interval '14 days' end) then return false;end if;
  end if;
 end loop;
 return true;
exception when others then return false;
end $$;
revoke all on function portal_private.market_native_group_valid_v1(jsonb) from public,anon,authenticated,service_role;

create table portal_private.market_native_publications_v1(
 revision bigint generated always as identity primary key,
 domain text not null check(domain in ('ENERGY','FX','GOLD')),
 payload jsonb not null check(portal_private.market_native_group_valid_v1(payload)) check(domain=payload->>'domain'),
 payload_sha text not null unique check(payload_sha ~ '^[0-9a-f]{64}$') check(payload_sha=encode(sha256(convert_to(payload::text,'UTF8')),'hex')),
 source_review_sha text not null check(source_review_sha ~ '^[0-9a-f]{64}$'),
 actor_user uuid not null,actor_auth uuid not null,actor_session uuid not null,
 published_at timestamptz not null default now()
);
alter table portal_private.market_native_publications_v1 enable row level security;
revoke all on table portal_private.market_native_publications_v1 from public,anon,authenticated,service_role;
revoke all on sequence portal_private.market_native_publications_v1_revision_seq from public,anon,authenticated,service_role;

-- Explicit owner-supervised ingestion only; no HTTP write route or automatic seed.
create function portal_private.market_native_publish_v1(p_user uuid,p_auth uuid,p_sid uuid,p_payload jsonb,p_sha text,p_review_sha text,p_confirmation text) returns bigint
language plpgsql security invoker set search_path=pg_catalog,portal_private as $$
declare old portal_private.market_native_publications_v1; n bigint; d text; x jsonb; i int:=0;
begin
 if portal_private.formula_price_draft_owner_v1(p_user,p_auth,p_sid) is distinct from true then raise exception 'OWNER_REQUIRED';end if;
 if not portal_private.market_native_group_valid_v1(p_payload) or p_sha is distinct from encode(sha256(convert_to(p_payload::text,'UTF8')),'hex') or coalesce(p_review_sha,'')!~'^[0-9a-f]{64}$' or p_confirmation is distinct from 'APPROVE_EXTERNAL_REFERENCE_ONLY' then raise exception 'REFERENCE_APPROVAL_INVALID';end if;
 d:=p_payload->>'domain';perform pg_advisory_xact_lock(hashtext('market-native:'||d));
 if portal_private.formula_price_draft_owner_v1(p_user,p_auth,p_sid) is distinct from true then raise exception 'OWNER_REQUIRED';end if;
 if (p_payload->>'retrievedAt')::timestamptz>now()+interval '15 seconds' then raise exception 'REFERENCE_FUTURE';end if;
 select * into old from portal_private.market_native_publications_v1 where domain=d order by revision desc limit 1;
 if found then
  if old.payload_sha=p_sha then return old.revision;end if;
  if (p_payload->>'retrievedAt')::timestamptz < (old.payload->>'retrievedAt')::timestamptz then raise exception 'REFERENCE_STALE';end if;
  for x in select value from jsonb_array_elements(p_payload->'instruments') loop
   if (x->>'asOf')::timestamptz < (old.payload->'instruments'->i->>'asOf')::timestamptz then raise exception 'REFERENCE_STALE';end if;i:=i+1;
  end loop;
 end if;
 if exists(select 1 from portal_private.market_native_publications_v1 where payload_sha=p_sha) then raise exception 'REFERENCE_SUPERSEDED';end if;
 insert into portal_private.market_native_publications_v1(domain,payload,payload_sha,source_review_sha,actor_user,actor_auth,actor_session) values(d,p_payload,p_sha,p_review_sha,p_user,p_auth,p_sid) returning revision into n;
 return n;
end $$;
revoke all on function portal_private.market_native_publish_v1(uuid,uuid,uuid,jsonb,text,text,text) from public,anon,authenticated,service_role;

create function portal_private.market_native_reference_current_v1() returns jsonb
language sql stable security invoker set search_path=pg_catalog,portal_private as $$
 select coalesce(jsonb_agg(payload order by domain),'[]'::jsonb)
 from (select distinct on(domain) domain,payload from portal_private.market_native_publications_v1 order by domain,revision desc) x
 where portal_private.market_native_group_valid_v1(payload);
$$;
revoke all on function portal_private.market_native_reference_current_v1() from public,anon,authenticated,service_role;
