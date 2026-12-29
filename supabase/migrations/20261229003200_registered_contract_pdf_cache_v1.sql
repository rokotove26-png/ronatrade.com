begin;
create table if not exists portal_private.registered_contract_pdf_cache_v1 (
 registry_version_id uuid primary key references portal_private.assistant_document_versions_v1(id) on delete restrict,
 registry_id uuid not null references portal_private.assistant_document_register_v1(id) on delete restrict,
 source_drive_file_id text not null,
 sha256 text not null check(sha256 ~ '^[0-9a-f]{64}$'),
 expected_bytes bigint not null check(expected_bytes between 1 and 52428800),
 pdf bytea not null check(octet_length(pdf) between 1 and 52428800),
 ready boolean not null default false,
 staged_at timestamptz not null default now(),
 check(not ready or (octet_length(pdf)=expected_bytes and encode(sha256(pdf),'hex')=sha256))
);
alter table portal_private.registered_contract_pdf_cache_v1 enable row level security;
revoke all on portal_private.registered_contract_pdf_cache_v1 from public,anon,authenticated;
comment on table portal_private.registered_contract_pdf_cache_v1 is 'Private exact current registry PDF intake cache. No contract approval or access; checksum verified before use. Source authority stays in assistant register.';
commit;
