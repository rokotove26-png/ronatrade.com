-- Recognize alternate whitespace in an existing source-locked canonical alias, only with exact verified contract and party.
CREATE OR REPLACE VIEW portal_private.finance_cash_operations_identity_v1 WITH (security_invoker=true) AS
WITH base AS (
         SELECT o.id,
            o.operation_fingerprint,
            o.account_identity,
            o.currency,
            o.operation_date,
            o.executed_at_local,
            o.bank_document_number,
            o.direction,
            o.amount,
            o.operation_type,
            o.counterparty,
            o.source_counterparty,
            o.purpose,
            o.running_balance,
            o.source_ref,
            o.source_set_identity,
            o.source_uid,
            o.source_filename,
            o.source_checksum_sha256,
            o.bank_name,
            o.statement_date,
            o.period_start,
            o.period_end,
            o.generated_at_local,
            o.finance_payment_id,
            o.source_locked,
            o.finance_payment_kind,
            p.counterparty_name AS payment_counterparty_name,
            p.counterparty_role AS payment_counterparty_role,
            p.bank_fact_status::text AS payment_bank_fact_status,
            p.finance_verification_status::text AS payment_verification_status,
            COALESCE(o.finance_payment_kind = 'BANK_FEE'::text, false) OR upper(btrim(COALESCE(o.purpose, ''::text))) ~ '^(СТОРНО[[:space:]]+)?КОМИССИЯ'::text AS bank_fee_flag
           FROM portal_private.finance_cash_operations_current_v1 o
             LEFT JOIN portal_private.payments p ON p.payment_id = o.finance_payment_id AND p.authority_state::text = 'CONFIRMED'::text AND p.lifecycle_state::text = 'ACTIVE'::text AND (p.bank_fact_status::text = 'BANK_CONFIRMED'::text OR p.bank_fact_status::text = 'REVERSED'::text AND (EXISTS ( SELECT 1
                   FROM portal_private.finance_events_v7 e
                  WHERE e.payment_key = p.id AND e.event_type = 'OUTGOING_PAYMENT_BANK_REVERSAL_CONFIRMED'::text AND (e.request_snapshot #>> '{payload,original_operation_fingerprint}'::text[]) = o.operation_fingerprint))) AND p.finance_verification_status::text = 'VERIFIED'::text
        ), resolved AS (
         SELECT b.id,
            b.operation_fingerprint,
            b.account_identity,
            b.currency,
            b.operation_date,
            b.executed_at_local,
            b.bank_document_number,
            b.direction,
            b.amount,
            b.operation_type,
            b.counterparty,
            b.source_counterparty,
            b.purpose,
            b.running_balance,
            b.source_ref,
            b.source_set_identity,
            b.source_uid,
            b.source_filename,
            b.source_checksum_sha256,
            b.bank_name,
            b.statement_date,
            b.period_start,
            b.period_end,
            b.generated_at_local,
            b.finance_payment_id,
            b.source_locked,
            b.finance_payment_kind,
            b.payment_counterparty_name,
            b.payment_counterparty_role,
            b.payment_bank_fact_status,
            b.payment_verification_status,
            b.bank_fee_flag,
            r.alias_id,
            r.alias_scope,
            r.canonical_counterparty_id AS resolved_id,
            r.canonical_counterparty_name AS resolved_name,
            r.resolved_role,
            r.intermediary_from_raw,
            r.resolution_source,
            r.resolution_evidence_refs
           FROM base b
             LEFT JOIN LATERAL ( SELECT a.alias_id,
                    a.alias_scope,
                    i.canonical_counterparty_id,
                    i.canonical_counterparty_name,
                    i.counterparty_role AS resolved_role,
                    a.intermediary_from_raw,
                    a.resolution_source,
                    i.evidence_refs || a.evidence_refs AS resolution_evidence_refs
                   FROM portal_private.finance_counterparty_aliases_v1 a
                     JOIN portal_private.finance_counterparty_identities_v1 i ON i.canonical_counterparty_id = a.canonical_counterparty_id AND i.lifecycle_state = 'ACTIVE'::text AND i.source_locked = true
                  WHERE a.lifecycle_state = 'ACTIVE'::text AND a.source_locked = true AND (b.bank_fee_flag AND a.alias_scope = 'SOURCE_BANK'::text AND a.normalized_alias = portal_private.finance_counterparty_normalize_name_v1(b.bank_name) OR NOT b.bank_fee_flag AND b.finance_payment_id IS NOT NULL AND a.alias_scope = 'PAYMENT_COUNTERPARTY'::text AND a.normalized_alias = portal_private.finance_counterparty_normalize_name_v1(b.payment_counterparty_name) OR NOT b.bank_fee_flag AND a.alias_scope = 'RAW_SOURCE'::text AND a.normalized_alias = portal_private.finance_counterparty_normalize_name_v1(b.source_counterparty) OR NOT b.bank_fee_flag AND b.operation_type = 'FX_CONVERSION'::text AND a.alias_scope = 'SOURCE_BANK'::text AND a.normalized_alias = portal_private.finance_counterparty_normalize_name_v1(b.bank_name)) AND (a.required_purpose_regex IS NULL OR COALESCE(b.purpose, ''::text) ~* a.required_purpose_regex OR (
 b.source_locked IS TRUE AND NOT b.bank_fee_flag AND a.alias_id='FARGONA_RAW_1' AND a.alias_scope='RAW_SOURCE' AND i.canonical_counterparty_id='CLIENT:RONA-C002'
 AND a.required_purpose_regex='01/(PT|РТ)-01-1926' AND b.currency='USD'
 AND COALESCE(b.purpose,'') ~* '(^|[^0-9])01[[:space:]]+(PT|РТ)-01-1926([^0-9]|$)'
 AND EXISTS(SELECT 1 FROM portal_private.contracts co JOIN portal_private.clients cl ON cl.id=co.client_key
 WHERE co.contract_id='RONA-C002-CTR-2026-001' AND co.current_external_contract_number='01/РТ-01-1926' AND co.authority_state::text='CONFIRMED' AND co.lifecycle_state::text='ACTIVE'
 AND cl.client_id='RONA-C002' AND cl.authority_state::text='CONFIRMED' AND cl.lifecycle_state::text='ACTIVE')
 )) AND (a.direction IS NULL OR a.direction = b.direction) AND (a.currency IS NULL OR btrim(a.currency::text) = b.currency)
                  ORDER BY (
                        CASE
                            WHEN b.bank_fee_flag AND a.alias_scope = 'SOURCE_BANK'::text THEN 1000
                            WHEN b.finance_payment_id IS NOT NULL AND a.alias_scope = 'PAYMENT_COUNTERPARTY'::text THEN 900
                            WHEN a.alias_scope = 'RAW_SOURCE'::text AND a.required_purpose_regex IS NOT NULL THEN 850
                            WHEN a.alias_scope = 'RAW_SOURCE'::text THEN 800
                            WHEN a.alias_scope = 'SOURCE_BANK'::text THEN 700
                            ELSE 0
                        END + a.priority) DESC, a.alias_id
                 LIMIT 1) r ON true
        ), final AS (
         SELECT x.id,
            x.operation_fingerprint,
            x.account_identity,
            x.currency,
            x.operation_date,
            x.executed_at_local,
            x.bank_document_number,
            x.direction,
            x.amount,
            x.operation_type,
            x.counterparty,
            x.source_counterparty,
            x.purpose,
            x.running_balance,
            x.source_ref,
            x.source_set_identity,
            x.source_uid,
            x.source_filename,
            x.source_checksum_sha256,
            x.bank_name,
            x.statement_date,
            x.period_start,
            x.period_end,
            x.generated_at_local,
            x.finance_payment_id,
            x.source_locked,
            x.finance_payment_kind,
            x.payment_counterparty_name,
            x.payment_counterparty_role,
            x.payment_bank_fact_status,
            x.payment_verification_status,
            x.bank_fee_flag,
            x.alias_id,
            x.alias_scope,
            x.resolved_id,
            x.resolved_name,
            x.resolved_role,
            x.intermediary_from_raw,
            x.resolution_source,
            x.resolution_evidence_refs,
            x.resolved_id AS final_canonical_id,
            x.resolved_name AS final_canonical_name,
            x.resolved_role AS final_role,
                CASE
                    WHEN x.resolved_id IS NOT NULL THEN 'RESOLVED'::text
                    ELSE 'TO_VERIFY'::text
                END AS resolution_status,
                CASE
                    WHEN x.resolution_source IS NOT NULL THEN x.resolution_source
                    ELSE 'UNRESOLVED_NO_STABLE_ENTITY_ID'::text
                END AS final_resolution_source,
                CASE
                    WHEN x.resolution_evidence_refs IS NOT NULL THEN x.resolution_evidence_refs
                    WHEN x.finance_payment_id IS NOT NULL THEN jsonb_build_array('PAYMENT:'::text || x.finance_payment_id, x.source_ref)
                    ELSE jsonb_build_array(x.source_ref)
                END AS final_evidence_refs,
                CASE
                    WHEN x.intermediary_from_raw THEN x.source_counterparty
                    WHEN x.resolved_id IS NOT NULL AND portal_private.finance_counterparty_normalize_name_v1(x.source_counterparty) IS DISTINCT FROM portal_private.finance_counterparty_normalize_name_v1(x.resolved_name) AND upper(COALESCE(x.source_counterparty, ''::text)) ~ '(БАНК|BANK)'::text THEN x.source_counterparty
                    WHEN x.finance_payment_id IS NOT NULL AND portal_private.finance_counterparty_normalize_name_v1(x.source_counterparty) IS DISTINCT FROM portal_private.finance_counterparty_normalize_name_v1(x.payment_counterparty_name) AND upper(COALESCE(x.source_counterparty, ''::text)) ~ '(БАНК|BANK)'::text THEN x.source_counterparty
                    ELSE NULL::text
                END AS final_intermediary_name
           FROM resolved x
        )
 SELECT id,
    operation_fingerprint,
    account_identity,
    currency,
    operation_date,
    executed_at_local,
    bank_document_number,
    direction,
    amount,
    operation_type,
    COALESCE(final_canonical_name, counterparty, source_counterparty) AS counterparty,
    source_counterparty,
    purpose,
    running_balance,
    source_ref,
    source_set_identity,
    source_uid,
    source_filename,
    source_checksum_sha256,
    bank_name,
    statement_date,
    period_start,
    period_end,
    generated_at_local,
    finance_payment_id,
    source_locked,
    finance_payment_kind,
    bank_fee_flag AS bank_fee,
    final_canonical_id = 'CLIENT:RONA-C002'::text AS fargona,
    final_canonical_id = 'COUNTERPARTY:SGTRANS'::text AS sgtrans,
    final_canonical_id = 'COUNTERPARTY:ORIENT_LOGISTIC'::text AS orient,
    final_canonical_id = 'SUPPLIER:S-001'::text AS bnk,
    final_canonical_id AS canonical_counterparty_id,
    final_canonical_name AS canonical_counterparty_name,
    final_role AS counterparty_role,
    source_counterparty AS raw_source_counterparty,
    final_intermediary_name AS bank_intermediary_name,
    final_resolution_source AS counterparty_identity_source,
    resolution_status AS counterparty_resolution_status,
    final_resolution_source AS counterparty_resolution_source,
    final_evidence_refs AS counterparty_resolution_evidence_refs,
    bank_name AS source_bank_name,
    final_intermediary_name AS intermediary_name
   FROM final f;
