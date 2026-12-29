begin;
alter table portal_private.client_card_profiles add constraint client_card_website_no_backslash_v1 check(website_url is null or position(chr(92) in website_url)=0);
create or replace function portal_private.fill_verified_public_contact(p_client_id text,p_field text,p_value text,p_source_url text,p_observed_at timestamptz)
returns boolean language plpgsql security invoker set search_path=pg_catalog,portal_private as $$
declare n integer; evidence jsonb;
begin
 if p_field not in ('phone','email','website') or nullif(btrim(p_value),'') is null or p_observed_at is null or p_observed_at > now()+interval '5 minutes'
 or p_source_url is null or length(p_source_url)>500 or p_source_url !~ '^https?://[^/@[:space:]]+([/?#]|$)' or (p_source_url ~ '[[:cntrl:][:space:]]' or position(chr(92) in p_source_url)>0) then raise exception 'INVALID_PUBLIC_CONTACT_EVIDENCE'; end if;
 if (p_field='phone' and (length(p_value)>120 or p_value !~ '^\+?[0-9][0-9 ()-]{6,118}[0-9]$'))
 or (p_field='email' and (length(p_value)>320 or p_value !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'))
 or (p_field='website' and (length(p_value)>500 or p_value !~ '^https?://[^/@[:space:]]+([/?#]|$)' or (p_value ~ '[[:cntrl:][:space:]]' or position(chr(92) in p_value)>0))) then raise exception 'INVALID_PUBLIC_CONTACT_VALUE'; end if;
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
