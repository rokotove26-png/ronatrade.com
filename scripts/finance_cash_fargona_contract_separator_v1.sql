-- Technical source identity matching repair; preserve original bank rows and Finance authority.
DO $guard$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM portal_private.finance_counterparty_aliases_v1 a
 JOIN portal_private.finance_counterparty_identities_v1 i USING(canonical_counterparty_id)
 JOIN portal_private.clients c ON 'CLIENT:'||c.client_id=i.canonical_counterparty_id
 JOIN portal_private.contracts k ON k.client_key=c.id
 WHERE a.alias_id='FARGONA_RAW_1' AND a.alias_scope='RAW_SOURCE' AND a.canonical_counterparty_id='CLIENT:RONA-C002'
 AND a.raw_alias='FARGONA GAZ TULDIRISH STANTSIYASI LLC' AND a.normalized_alias=a.raw_alias AND btrim(a.currency::text)='USD'
 AND a.required_purpose_regex='01/(PT|РТ)-01-1926' AND a.source_locked AND a.lifecycle_state='ACTIVE'
 AND i.source_locked AND i.lifecycle_state='ACTIVE' AND c.authority_state::text='CONFIRMED' AND c.lifecycle_state::text='ACTIVE'
 AND k.contract_id='RONA-C002-CTR-2026-001' AND k.current_external_contract_number='01/РТ-01-1926'
 AND k.authority_state::text='CONFIRMED' AND k.lifecycle_state::text='ACTIVE')
 THEN RAISE EXCEPTION 'FARGONA_SOURCE_IDENTITY_MISMATCH'; END IF;
 IF (SELECT count(DISTINCT bank_document_number) FROM portal_private.finance_cash_operations_effective_v1
 WHERE raw_source_counterparty='FARGONA GAZ TULDIRISH STANTSIYASI LLC' AND currency='USD' AND NOT bank_fee AND source_locked
 AND purpose ~* '\m01[[:space:]]+(PT|РТ)-01-1926\M'
 AND bank_document_number IN('2623921','2287942','2483998','1634783','1689714','2097565','2198456','2332210','228045'))<>9
 THEN RAISE EXCEPTION 'FARGONA_BANK_SOURCE_LOCK_MISSING'; END IF;
END $guard$;
INSERT INTO portal_private.finance_counterparty_aliases_v1(alias_id,canonical_counterparty_id,alias_scope,raw_alias,normalized_alias,required_purpose_regex,currency,direction,intermediary_from_raw,priority,resolution_source,evidence_refs,source_locked,lifecycle_state)
SELECT 'FARGONA_RAW_1_SPACE_SEPARATOR_V1',canonical_counterparty_id,alias_scope,raw_alias,normalized_alias,'\m01[[:space:]]+(PT|РТ)-01-1926\M',currency,direction,intermediary_from_raw,priority,'CANONICAL_CLIENT+CONTRACT_PURPOSE:SOURCE_SEPARATOR_VARIANT',evidence_refs||'["MAIL_UID102:statement.xlsx:DOC2623921","MAIL_UID102:statement.xlsx:DOC2287942","MAIL_UID102:statement.xlsx:DOC2483998","MAIL_UID103:statement (2).xlsx:DOC1634783","MAIL_UID103:statement (2).xlsx:DOC1689714","MAIL_UID103:statement (2).xlsx:DOC2097565","MAIL_UID103:statement (2).xlsx:DOC2198456","MAIL_UID103:statement (2).xlsx:DOC2332210","MAIL_UID103:statement (2).xlsx:DOC228045"]'::jsonb,true,'ACTIVE'
FROM portal_private.finance_counterparty_aliases_v1 WHERE alias_id='FARGONA_RAW_1'
ON CONFLICT(alias_id) DO NOTHING;
DO $guard$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM portal_private.finance_counterparty_aliases_v1 WHERE alias_id='FARGONA_RAW_1_SPACE_SEPARATOR_V1' AND canonical_counterparty_id='CLIENT:RONA-C002' AND source_locked AND lifecycle_state='ACTIVE' AND required_purpose_regex='\m01[[:space:]]+(PT|РТ)-01-1926\M') THEN RAISE EXCEPTION 'FARGONA_ALIAS_CONFLICT'; END IF;
END $guard$;
