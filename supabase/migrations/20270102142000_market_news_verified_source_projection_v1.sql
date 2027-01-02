-- Read-only projection change: no data, authorization, publication or schema-table mutations.
-- Same existing signature and existing role/distribution gate.
create or replace function public.rona_lk_market_news_feed_v1()
returns table(
  news_id text,publication_id text,headline text,content_text text,published_at timestamptz,updated_at timestamptz,
  country_region text,product text,category text,significance text,impact_direction text,related_products text,
  related_routes text,analyst_commentary text,source_name text,source_url text,verification_status text,
  duplicate_group text,source_refs jsonb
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
    ),'[]'::jsonb)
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
