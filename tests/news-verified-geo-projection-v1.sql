-- PostgreSQL17 synthetic extension of the existing verified-news test.
\ir news-verified-source-projection-v1.sql
create role anon;create role authenticated;create role service_role;
-- Bring the compact pre-existing fixture to the production UUID/version shape.
alter table portal_private.publications alter column id type uuid using '00000000-0000-0000-0000-000000001001'::uuid;
alter table portal_private.publications add column source_version text default 'P1';
alter table portal_private.publication_items alter column publication_key type uuid using '00000000-0000-0000-0000-000000001001'::uuid;
alter table portal_private.publication_items add column id uuid default '00000000-0000-0000-0000-000000002001';
alter table portal_private.publication_items add column source_version text default 'I1';
create table public.rona_market_news(id bigint primary key,news_id text,content_hash text,source_url text,verified boolean,publication_status text);
\ir ../supabase/migrations/20270102143000_market_news_verified_geo_projection_v1.sql
insert into public.rona_market_news values(1001,'N1',repeat('a',64),'https://example.test/main',true,'ОПУБЛИКОВАНО');
insert into portal_private.market_news_verified_geo_v1 select pi.id,p.id,p.publication_id,'N1',1001,repeat('a',64),p.source_version,pi.source_version,p.updated_at,pi.updated_at,'https://example.test/main','{"ru":"Synthetic city","en":"Synthetic city"}','AA',42.5,74.5,'UNGEGN','SYNTHETIC-ID','https://example.test/gazetteer','HEADLINE','Synthetic explicit location evidence','VERIFIED',now() from portal_private.publication_items pi join portal_private.publications p on p.id=pi.publication_key;
do $$declare r record;uid text;v1 jsonb;v2 jsonb;begin
 for uid in select '00000000-0000-0000-0000-00000000000'||i from generate_series(1,3)i loop
 perform set_config('qa.uid',uid,true);select jsonb_agg(to_jsonb(f) order by f.news_id) into v1 from public.rona_lk_market_news_feed_v1() f;select jsonb_agg(to_jsonb(f)-'place' order by f.news_id) into v2 from public.rona_lk_market_news_feed_v2() f;if v1<>v2 then raise exception 'old edition fields changed';end if;
 select * into strict r from public.rona_lk_market_news_feed_v2();if r.place<>'{"name":{"ru":"Synthetic city","en":"Synthetic city"},"lat":42.5,"lon":74.5,"verified":true}'::jsonb then raise exception 'geo projection wrong: %',r.place;end if;end loop;
 perform set_config('qa.uid','00000000-0000-0000-0000-000000000004',true);begin perform * from public.rona_lk_market_news_feed_v2();raise exception 'revoked allowed';exception when insufficient_privilege then null;end;
 perform set_config('qa.uid','',true);begin perform * from public.rona_lk_market_news_feed_v2();raise exception 'anonymous allowed';exception when insufficient_privilege then null;end;
 perform set_config('qa.uid','00000000-0000-0000-0000-000000000001',true);
 update public.rona_market_news set content_hash=repeat('c',64);if exists(select from public.rona_lk_market_news_feed_v2() where place is not null) then raise exception 'stale raw hash exposed';end if;update public.rona_market_news set content_hash=repeat('a',64);
 update portal_private.publication_items set updated_at=updated_at+interval '1 second';if exists(select from public.rona_lk_market_news_feed_v2() where place is not null) then raise exception 'stale item revision exposed';end if;update portal_private.publication_items set updated_at=updated_at-interval '1 second';
 update portal_private.market_news_verified_geo_v1 set verification_state='REVOKED';if exists(select from public.rona_lk_market_news_feed_v2() where place is not null) then raise exception 'revoked geo exposed';end if;update portal_private.market_news_verified_geo_v1 set verification_state='VERIFIED';
 update portal_private.publication_items set distribution_allowed=false;if exists(select from public.rona_lk_market_news_feed_v2()) then raise exception 'distribution denied exposed';end if;update portal_private.publication_items set distribution_allowed=true;
 delete from portal_private.market_news_verified_geo_v1;if exists(select from public.rona_lk_market_news_feed_v2() where place is not null) then raise exception 'unknown city invented';end if;
 if has_table_privilege('authenticated','portal_private.market_news_verified_geo_v1','SELECT') or has_table_privilege('anon','portal_private.market_news_verified_geo_v1','SELECT') or has_table_privilege('service_role','portal_private.market_news_verified_geo_v1','SELECT') then raise exception 'private evidence direct grants';end if;
end$$;
select 'PASS verified geo / all roles / v1 equality / null unknown / stale hash and revision / revoke / auth and distribution / no direct private grants' as result;
