begin;
alter table portal_private.client_card_profiles add column if not exists extraction_evidence jsonb not null default '{}'::jsonb;
comment on column portal_private.client_card_profiles.extraction_evidence is 'Admin informational completeness and field source filenames/pages, not KYC approval, not raw document bytes.';
commit;
