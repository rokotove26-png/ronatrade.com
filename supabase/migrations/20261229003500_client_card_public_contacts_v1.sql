begin;
alter table portal_private.client_card_profiles
 add column if not exists website_url text,
 add column if not exists public_contact_provenance jsonb not null default '{}'::jsonb;
alter table portal_private.client_card_profiles
 add constraint client_card_website_url_check check(website_url is null or (length(website_url)<=500 and website_url ~ '^https?://[^/@[:space:]]+([/?#]|$)' and website_url !~ '[[:cntrl:][:space:]]')),
 add constraint client_card_public_contact_provenance_check check(jsonb_typeof(public_contact_provenance)='object' and octet_length(public_contact_provenance::text)<=10000 and (public_contact_provenance - array['phone','email','website'])='{}'::jsonb);
comment on column portal_private.client_card_profiles.website_url is 'Public official company website; private Admin profile; never a fetch target.';
comment on column portal_private.client_card_profiles.public_contact_provenance is 'Per-field public evidence keyed by phone/email/website, set only through trusted source-authorized enrichment; removed on changes.';
-- Central guard protects provenance even if a future operator updates contact values outside the profile API.
create or replace function portal_private.clear_stale_public_contact_provenance()
returns trigger language plpgsql set search_path=pg_catalog,portal_private as $$
begin
 if new.contact_phone is distinct from old.contact_phone and new.public_contact_provenance->'phone' is not distinct from old.public_contact_provenance->'phone' then new.public_contact_provenance := new.public_contact_provenance-'phone'; end if;
 if new.contact_email is distinct from old.contact_email and new.public_contact_provenance->'email' is not distinct from old.public_contact_provenance->'email' then new.public_contact_provenance := new.public_contact_provenance-'email'; end if;
 if new.website_url is distinct from old.website_url and new.public_contact_provenance->'website' is not distinct from old.public_contact_provenance->'website' then new.public_contact_provenance := new.public_contact_provenance-'website'; end if;
 if nullif(btrim(new.contact_phone),'') is null then new.public_contact_provenance:=new.public_contact_provenance-'phone'; end if;
 if nullif(btrim(new.contact_email),'') is null then new.public_contact_provenance:=new.public_contact_provenance-'email'; end if;
 if nullif(btrim(new.website_url),'') is null then new.public_contact_provenance:=new.public_contact_provenance-'website'; end if;
 return new;
end $$;
create trigger client_card_public_contact_provenance_guard before update on portal_private.client_card_profiles for each row execute function portal_private.clear_stale_public_contact_provenance();
revoke all on function portal_private.clear_stale_public_contact_provenance() from public, anon, authenticated;
-- Service/owner-only enrichment: exactly one existing active client and a missing field.
-- This persists already verified source facts; never discovers or fetches URLs.
create or replace function portal_private.fill_verified_public_contact(p_client_id text,p_field text,p_value text,p_source_url text,p_observed_at timestamptz)
returns boolean language plpgsql security invoker set search_path=pg_catalog,portal_private as $$
declare n integer; evidence jsonb;
begin
 if p_field not in ('phone','email','website') or nullif(btrim(p_value),'') is null or p_observed_at is null or p_observed_at > now()+interval '5 minutes'
 or p_source_url is null or length(p_source_url)>500 or p_source_url !~ '^https?://[^/@[:space:]]+([/?#]|$)' or p_source_url ~ '[[:cntrl:][:space:]]' then raise exception 'INVALID_PUBLIC_CONTACT_EVIDENCE'; end if;
 if (p_field='phone' and (length(p_value)>120 or p_value !~ '^\+?[0-9][0-9 ()-]{6,118}[0-9]$'))
 or (p_field='email' and (length(p_value)>320 or p_value !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'))
 or (p_field='website' and (length(p_value)>500 or p_value !~ '^https?://[^/@[:space:]]+([/?#]|$)' or p_value ~ '[[:cntrl:][:space:]]')) then raise exception 'INVALID_PUBLIC_CONTACT_VALUE'; end if;
 evidence=jsonb_build_object('source_kind','OFFICIAL_WEBSITE','source_url',p_source_url,'observed_at',p_observed_at,'verification_origin','SOURCE_VERIFIED_ASSISTANT');
 update portal_private.client_card_profiles p set
  contact_phone=case when p_field='phone' then p_value else p.contact_phone end,
  contact_email=case when p_field='email' then p_value else p.contact_email end,
  website_url=case when p_field='website' then p_value else p.website_url end,
  public_contact_provenance=p.public_contact_provenance||jsonb_build_object(p_field,evidence),updated_at=now()
 from portal_private.clients c where p.client_key=c.id and c.client_id=p_client_id
 and c.authority_state not in ('REJECTED','SUPERSEDED') and c.lifecycle_state not in ('ARCHIVED','SUPERSEDED')
 and case p_field when 'phone' then nullif(btrim(p.contact_phone),'') is null when 'email' then nullif(btrim(p.contact_email),'') is null when 'website' then nullif(btrim(p.website_url),'') is null else false end;
 get diagnostics n = row_count;
 return n=1;
end $$;
revoke all on function portal_private.fill_verified_public_contact(text,text,text,text,timestamptz) from public, anon, authenticated;
commit;
