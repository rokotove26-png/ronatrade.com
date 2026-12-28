begin;
create table if not exists portal_private.client_card_profiles (
 client_key uuid primary key references portal_private.clients(id) on delete restrict,
 short_name text, bank_name text, bank_account text, bank_bic text, director_name text, contact_phone text, contact_email text,
 updated_at timestamptz not null default now(), updated_by uuid,
 constraint client_card_profile_lengths check (length(coalesce(short_name,''))<=320 and length(coalesce(bank_name,''))<=320 and length(coalesce(bank_account,''))<=120 and length(coalesce(bank_bic,''))<=120 and length(coalesce(director_name,''))<=320 and length(coalesce(contact_phone,''))<=120 and length(coalesce(contact_email,''))<=320)
);
alter table portal_private.client_card_profiles enable row level security;
revoke all on portal_private.client_card_profiles from anon, authenticated, public;
comment on table portal_private.client_card_profiles is 'Owner-approved administrative extension of the existing client card, never an access grant or KYC verification.';
commit;
