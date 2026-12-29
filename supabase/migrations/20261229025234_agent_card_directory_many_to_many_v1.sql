-- Independent agent card register, private schema; owner-approved directory many-to-many.
-- Existing canonical AGP identity / legal entity / assignment tables remain authoritative.
begin;
create table if not exists portal_private.agent_card_profiles_v1 (
 id uuid primary key default gen_random_uuid(),
 agent_person_key uuid not null references portal_private.agent_persons(id),
 agent_legal_entity_key uuid references portal_private.agent_legal_entities(id),
 agent_kind text not null check(agent_kind in ('INDIVIDUAL','LEGAL_ENTITY')),
 country text not null check(length(btrim(country)) between 1 and 80),
 registered_address text check(length(registered_address)<=500),
 profile jsonb not null default '{}'::jsonb check(jsonb_typeof(profile)='object' and octet_length(profile::text)<=20000),
 kyc_state text not null default 'NEED' check(kyc_state in ('NEED','REVIEW','PASSED','EXPIRED')),
 contract_reference text check(length(btrim(contract_reference)) between 1 and 180),
 contract_storage_key uuid unique references portal_private.storage_objects(id),
 bilateral_signed_at timestamptz,
 bilateral_signed_by uuid references portal_private.portal_users(id),
 created_by uuid not null references portal_private.portal_users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check((agent_kind='INDIVIDUAL' and agent_legal_entity_key is null) or (agent_kind='LEGAL_ENTITY' and agent_legal_entity_key is not null)),
 check((contract_storage_key is null and bilateral_signed_at is null and bilateral_signed_by is null) or
       (contract_storage_key is not null and contract_reference is not null and bilateral_signed_at is not null and bilateral_signed_by is not null))
);
create unique index if not exists agent_card_profiles_v1_individual_uidx on portal_private.agent_card_profiles_v1(agent_person_key) where agent_kind='INDIVIDUAL';
create unique index if not exists agent_card_profiles_v1_entity_uidx on portal_private.agent_card_profiles_v1(agent_legal_entity_key) where agent_kind='LEGAL_ENTITY';
alter table portal_private.agent_card_profiles_v1 enable row level security;
revoke all on portal_private.agent_card_profiles_v1 from public, anon, authenticated;

-- Directory attachment only. Separate from deal-level commission/access assignments.
create table if not exists portal_private.agent_card_client_links_v1 (
 agent_card_key uuid not null references portal_private.agent_card_profiles_v1(id),
 client_key uuid not null references portal_private.clients(id),
 commission_percent numeric(6,3) not null check(commission_percent>=0 and commission_percent<=100),
 rona_expense_percent numeric(5,2) not null default 10 check(rona_expense_percent=10),
 commission_base text not null default 'GROSS_MARGIN_AFTER_RONA_10' check(commission_base='GROSS_MARGIN_AFTER_RONA_10'),
 linked_by uuid not null references portal_private.portal_users(id),
 linked_at timestamptz not null default now(),
 primary key(agent_card_key,client_key)
);
create index if not exists agent_card_client_links_v1_client_idx on portal_private.agent_card_client_links_v1(client_key,agent_card_key);
alter table portal_private.agent_card_client_links_v1 enable row level security;
revoke all on portal_private.agent_card_client_links_v1 from public, anon, authenticated;
commit;
