-- Owner-approved optional, verified city-level news geography. No real records
-- in this migration; private controlled enrichment is separately source-locked.
-- v1 remains unchanged for legacy consumers; v2 maintains the same gates and
-- source-ref projection, adding only an optional verified city-level place.
create table if not exists portal_private.market_news_verified_geo_v1 (
  publication_item_id uuid not null,
  publication_key uuid not null,
  publication_id text not null,
  news_id text not null,
  raw_news_id bigint not null,
  canonical_content_hash text not null check (canonical_content_hash ~ '^[0-9a-f]{64}$'),
  publication_version text not null,
  item_version text not null,
  publication_updated_at timestamptz not null,
  item_updated_at timestamptz not null,
  primary_source_url text not null check (primary_source_url ~ '^https?://'),
  city_name jsonb not null check (jsonb_typeof(city_name)='object' and nullif(btrim(city_name->>'ru'),'') is not null),
  country_code text not null check (country_code ~ '^[A-Z]{2}$'),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  geodata_authority text not null check (geodata_authority in ('UNGEGN','UNECE_UNLOCODE','OFFICIAL_GOVERNMENT')),
  geodata_id text not null check (nullif(btrim(geodata_id),'') is not null),
  geodata_source_url text not null check (geodata_source_url ~ '^https://'),
  evidence_field text not null check (evidence_field in ('HEADLINE','VERIFIED_TEXT')),
  evidence_note text not null check (nullif(btrim(evidence_note),'') is not null),
  verification_state text not null default 'VERIFIED' check (verification_state in ('VERIFIED','REVOKED')),
  verified_at timestamptz not null,
  primary key (publication_item_id,canonical_content_hash,publication_updated_at,item_updated_at)
);
alter table portal_private.market_news_verified_geo_v1 enable row level security;
revoke all on portal_private.market_news_verified_geo_v1 from public,anon,authenticated,service_role;

create or replace function public.rona_lk_market_news_feed_v2()
returns table(
  news_id text,publication_id text,headline text,content_text text,published_at timestamptz,updated_at timestamptz,
  country_region text,product text,category text,significance text,impact_direction text,related_products text,
  related_routes text,analyst_commentary text,source_name text,source_url text,verification_status text,
  duplicate_group text,source_refs jsonb,place jsonb
)
language plpgsql
security definer
set search_path to 'pg_catalog','public','portal_private','auth'
as $function$
begin
  if auth.uid() is null or not exists(
    select 1 from portal_private.portal_users u
    join portal_private.portal_user_roles r on r.user_id=u.id
    where u.auth_user_id=auth.uid()
      and u.status='ACTIVE'::portal_private.portal_user_status_enum
      and u.lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum
      and r.status='ACTIVE'::portal_private.binding_status_enum
      and r.revoked_at is null
      and r.role::text in ('ADMIN','CLIENT','AGENT')
  ) then raise insufficient_privilege using message='RONA_LK_NEWS_ROLE_REQUIRED'; end if;

  return query
  select
    coalesce(nullif(pi.metadata->>'news_id',''),replace(p.publication_id,'PUB-LIVE-',''))::text,
    p.publication_id::text,coalesce(pi.headline,p.title)::text,pi.content_text::text,p.published_at,
    greatest(p.updated_at,pi.updated_at),nullif(pi.metadata->>'country_region','')::text,
    coalesce(nullif(pi.product,''),nullif(pi.metadata->>'product',''))::text,nullif(pi.metadata->>'category','')::text,
    nullif(pi.metadata->>'significance','')::text,nullif(pi.metadata->>'impact_direction','')::text,
    nullif(pi.metadata->>'related_products','')::text,nullif(pi.metadata->>'related_routes','')::text,
    nullif(pi.metadata->>'analyst_commentary','')::text,nullif(pi.metadata->>'source_name','')::text,
    nullif(pi.metadata->>'source_url','')::text,'VERIFIED'::text,nullif(pi.metadata->>'duplicate_group','')::text,
    -- A rejected duplicate may be present in publication provenance. Its URL
    -- is not a verified source. Return only references positively verified in
    -- the established provenance table, matched to this exact published item.
    coalesce((
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'source_name',sr.source_name,'source_url',sr.source_url,
        'source_published_at',sr.source_published_at,'verified',true
      )) order by ref.ordinality)
      from jsonb_array_elements(case when jsonb_typeof(pi.metadata->'source_refs')='array'
        then pi.metadata->'source_refs' else '[]'::jsonb end) with ordinality as ref(value,ordinality)
      join portal_private.market_news_source_refs sr
        on sr.news_id=coalesce(nullif(pi.metadata->>'news_id',''),replace(p.publication_id,'PUB-LIVE-',''))
        and sr.source_url=ref.value->>'source_url'
        and sr.metadata->'verified'='true'::jsonb
      where nullif(btrim(ref.value->>'source_url'),'') is not null
        and coalesce(ref.value->>'source_name','') !~* '(argus|аргус)'
        and coalesce(ref.value->>'source_url','') !~* '(argus|аргус)'
        and coalesce(sr.source_name,'') !~* '(argus|аргус)'
    ),'[]'::jsonb),
    -- Optional, exact source-locked geography. Stale revision/hash, ambiguity,
    -- missing evidence or revoked source produces null, never a guessed place.
    (
      select jsonb_build_object('name',g.city_name,'lat',g.latitude,'lon',g.longitude,'verified',true)
      from portal_private.market_news_verified_geo_v1 g
      join public.rona_market_news rn on rn.id=g.raw_news_id
        and rn.news_id=g.news_id and rn.content_hash=g.canonical_content_hash
        and rn.source_url=g.primary_source_url
        and rn.verified=true and rn.publication_status='ОПУБЛИКОВАНО'
      where g.publication_item_id=pi.id and g.publication_key=p.id
        and g.publication_id=p.publication_id
        and g.news_id=pi.metadata->>'news_id'
        and g.publication_version=p.source_version and g.item_version=pi.source_version
        and g.publication_updated_at=p.updated_at and g.item_updated_at=pi.updated_at
        and g.primary_source_url=pi.metadata->>'source_url'
        and g.verification_state='VERIFIED'
    )
  from portal_private.publications p
  join portal_private.publication_items pi on pi.publication_key=p.id
  where p.publication_type='NEWS'::portal_private.publication_type_enum
    and p.source_system='RONA_MARKET_NEWS'
    and p.status='PUBLISHED'::portal_private.publication_status_enum
    and p.published_at is not null
    and p.lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum
    and p.authority_state='VERIFIED'::portal_private.authority_state_enum
    and p.audience='ALL_CLIENTS'
    and pi.item_type='NEWS'::portal_private.publication_item_type_enum
    and pi.distribution_allowed=true
    and pi.lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum
    and pi.authority_state='VERIFIED'::portal_private.authority_state_enum
    and pi.audience='ALL_CLIENTS'
    and pi.source_visibility_state='ALL_LK_AUTO_PUBLISHED'
    and pi.metadata->>'verification_status'='VERIFIED'
    and coalesce((pi.metadata->>'admin_visible')::boolean,false)=true
    and coalesce((pi.metadata->>'client_visible')::boolean,false)=true
    and coalesce((pi.metadata->>'agent_visible')::boolean,false)=true
    and pi.client_active_from<=now()
    and (pi.client_active_until is null or pi.client_active_until>now())
  order by coalesce((pi.metadata->>'source_published_at')::timestamptz,p.published_at) desc nulls last,p.published_at desc,p.publication_id desc;
end;
$function$;

revoke all on function public.rona_lk_market_news_feed_v2() from public,anon;
grant execute on function public.rona_lk_market_news_feed_v2() to authenticated,service_role;
