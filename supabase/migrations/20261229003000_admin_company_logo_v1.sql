begin;
create table if not exists portal_private.client_card_logos (
 client_key uuid primary key references portal_private.client_card_profiles(client_key) on delete restrict,
 png bytea not null check(octet_length(png) between 45 and 262144),
 sha256 text not null check(sha256 ~ '^[0-9a-f]{64}$'),
 source_kind text not null check(source_kind in ('COMPANY_DOCUMENT','OFFICIAL_WEBSITE','COMPANY_SUPPLIED')),
 source_reference text not null check(length(source_reference) between 1 and 500),
 confirmed_by uuid not null, confirmed_at timestamptz not null default now()
);
alter table portal_private.client_card_logos enable row level security;
revoke all on portal_private.client_card_logos from public,anon,authenticated;
comment on table portal_private.client_card_logos is 'Admin-confirmed visual identity only, not KYC or authority evidence. Private PNG bytes, no external hotlink.';
commit;
