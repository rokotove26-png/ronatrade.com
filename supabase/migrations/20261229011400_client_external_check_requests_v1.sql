create table portal_private.client_external_check_requests_v1 (
 id uuid primary key default gen_random_uuid(), requested_by uuid not null,
 legal_name text not null check(length(btrim(legal_name)) between 2 and 320),
 registration_country text not null check(length(registration_country)<=80),
 tax_identifier text check(length(tax_identifier)<=80),
 registration_identifier text check(length(registration_identifier)<=100),
 requested_at timestamptz not null default now(), expires_at timestamptz not null default now()+interval '60 minutes',
 status text not null default 'PENDING' check(status in ('PENDING','PROCESSING','COMPLETE','NO_MATCH','FAILED')),
 result jsonb not null default '{}'::jsonb check(jsonb_typeof(result)='object' and octet_length(result::text)<=24000),
 completed_at timestamptz
);
alter table portal_private.client_external_check_requests_v1 enable row level security;
revoke all on portal_private.client_external_check_requests_v1 from public, anon, authenticated;
create index client_external_check_pending_v1 on portal_private.client_external_check_requests_v1(status,requested_at);
comment on table portal_private.client_external_check_requests_v1 is 'Transient admin-initiated public company identity lookup; only public legal name and registration identifiers; never document content, never authoritative client data or access changes.';
