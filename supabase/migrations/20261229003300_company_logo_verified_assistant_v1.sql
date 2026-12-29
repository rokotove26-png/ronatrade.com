begin;
alter table portal_private.client_card_logos alter column confirmed_by drop not null;
alter table portal_private.client_card_logos add column if not exists verification_origin text not null default 'ADMIN_CONFIRMED';
alter table portal_private.client_card_logos add column if not exists official_asset_url text;
alter table portal_private.client_card_logos add constraint company_logo_source_verification_v1 check(
 (verification_origin='ADMIN_CONFIRMED' and confirmed_by is not null) or
 (verification_origin='ASSISTANT_OFFICIAL_SITE_VERIFIED' and source_kind='OFFICIAL_WEBSITE' and confirmed_by is null and source_reference like 'https://%' and official_asset_url like 'https://%') or
 (verification_origin='ASSISTANT_DOCUMENT_VERIFIED' and source_kind='COMPANY_DOCUMENT' and confirmed_by is null and official_asset_url is null)
);
comment on column portal_private.client_card_logos.verification_origin is 'Distinct administrator submission vs source-verified assistant assignment authorized by owner; never sets KYC.';
commit;
