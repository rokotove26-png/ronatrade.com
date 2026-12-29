begin;
-- Agent visual identity is separate from signed documents, KYC, directory links and access.
create table if not exists portal_private.agent_card_logos_v1 (
 agent_card_key uuid primary key references portal_private.agent_card_profiles_v1(id) on delete restrict,
 png bytea not null check(octet_length(png) between 45 and 262144),
 sha256 text not null check(sha256 ~ '^[0-9a-f]{64}$'),
 source_kind text not null check(source_kind in ('COMPANY_DOCUMENT','OFFICIAL_WEBSITE','COMPANY_SUPPLIED')),
 source_reference text not null check(length(btrim(source_reference)) between 1 and 500),
 verification_origin text not null default 'ADMIN_CONFIRMED' check(verification_origin='ADMIN_CONFIRMED'),
 confirmed_by uuid not null references portal_private.portal_users(id) on delete restrict,
 confirmed_at timestamptz not null default now(),
 check(source_kind<>'OFFICIAL_WEBSITE' or source_reference like 'https://%')
);
alter table portal_private.agent_card_logos_v1 enable row level security;
revoke all on portal_private.agent_card_logos_v1 from public,anon,authenticated;
comment on table portal_private.agent_card_logos_v1 is 'Explicit administrator-confirmed agent card visual identity only. No KYC, signed-contract, directory, access or financial authority. Private PNG bytes, no external hotlink.';
commit;
