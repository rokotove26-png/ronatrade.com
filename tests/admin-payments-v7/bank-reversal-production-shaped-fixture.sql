-- Isolated QA only. Production-shaped schemas and view definitions; no production data.
CREATE TABLE IF NOT EXISTS portal_private.finance_cash_operations_v1(id uuid,statement_source_id uuid,operation_fingerprint text,source_set_identity text,account_identity text,currency character(3),operation_date date,executed_at_local timestamp without time zone,bank_document_number text,direction text,amount numeric(30,8),operation_type text,source_counterparty text,purpose text,running_balance numeric(30,8),source_ref text,source_locked boolean,created_at timestamp with time zone);

CREATE TABLE IF NOT EXISTS portal_private.finance_cash_statement_sources_v1(id uuid,source_uid bigint,source_ref text,source_filename text,source_checksum_sha256 text,source_set_identity text,bank_name text,account_identity text,currency character(3),statement_date date,period_start date,period_end date,generated_at_local timestamp without time zone,opening_balance numeric(30,8),closing_balance numeric(30,8),total_credit numeric(30,8),total_debit numeric(30,8),source_locked boolean,created_at timestamp with time zone);

CREATE TABLE IF NOT EXISTS portal_private.finance_counterparty_aliases_v1(alias_id text,canonical_counterparty_id text,alias_scope text,raw_alias text,normalized_alias text,required_purpose_regex text,direction text,currency character(3),intermediary_from_raw boolean,priority integer,resolution_source text,evidence_refs jsonb,source_locked boolean,lifecycle_state text,created_at timestamp with time zone);

CREATE TABLE IF NOT EXISTS portal_private.finance_counterparty_identities_v1(canonical_counterparty_id text,canonical_counterparty_name text,counterparty_role text,identity_authority_type text,identity_authority_ref text,evidence_refs jsonb,source_locked boolean,lifecycle_state text,created_at timestamp with time zone);

CREATE TABLE IF NOT EXISTS portal_private.owner_outgoing_payment_facts(id uuid,fact_id text,payment_at timestamp with time zone,beneficiary_name text,beneficiary_role text,amount numeric,currency character(3),purpose text,bank_document text,deal_ids text[],deal_allocation_status text,flow_kind text,bank_fact_status text,source_document text,source_version text,source_timestamp timestamp with time zone,authority_state text,lifecycle_state text,created_at timestamp with time zone,updated_at timestamp with time zone);

CREATE TABLE IF NOT EXISTS portal_private.payment_passport_finance_allocations_v7(id uuid,proposal_record_id uuid,finance_conclusion_id uuid,approval_record_id uuid,deal_key uuid,deal_id text,payment_key uuid,payment_id text,calculated_funding_amount numeric,funding_currency text,conversion_event_id text,actual_conversion_rate numeric,calculation_method text,authority_status text,funding_allocation_status text,source_locked boolean,source_version text,source_timestamp timestamp with time zone,source_refs jsonb,created_at timestamp with time zone);
ALTER TABLE portal_private.payments ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now();
CREATE TABLE IF NOT EXISTS portal_private.deal_execution_resource_authority_v8(deal_key uuid,lifecycle_state text,authority_state text);
CREATE OR REPLACE FUNCTION portal_private.finance_counterparty_normalize_name_v1(p_value text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog'
AS $function$
  select nullif(
    btrim(
      regexp_replace(
        regexp_replace(
          upper(btrim(coalesce(p_value,''))),
          '[«»“”"''´]+',
          ' ',
          'g'
        ),
        '[[:space:]]+',
        ' ',
        'g'
      )
    ),
    ''
  );
$function$;

CREATE OR REPLACE FUNCTION portal_private.finance_cash_reversal_purpose_key_v1(p_purpose text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'pg_catalog'
AS $function$
  select nullif(
    regexp_replace(
      regexp_replace(upper(btrim(coalesce(p_purpose,''))),'^СТОРНО[[:space:]]+','','g'),
      '[[:space:]]+',' ','g'
    ),
    ''
  );
$function$;

CREATE OR REPLACE FUNCTION portal_private.finance_cash_explicit_bank_return_original_date_v1(p_purpose text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE STRICT
 SET search_path TO 'pg_catalog'
AS $function$
WITH parsed AS (
  SELECT regexp_match(upper(p_purpose),
    'ВОЗВРАТ[[:space:]]+П[.]П[.][[:space:]]+[+]?BA([0-9]{6})-[0-9]+[[:space:]]+ОТ[[:space:]]+([0-9]{2}[.][0-9]{2}[.][0-9]{4})') AS parts
)
SELECT CASE WHEN upper(p_purpose) ~ 'ПЕРЕВОД[[:space:]]+FINLINE'
 AND upper(p_purpose) ~ 'БЕЗ[[:space:]]+ИСПОЛНЕНИЯ'
 AND upper(p_purpose) ~ 'ЗАЧИСЛЕНИЕ[[:space:]]+НЕВОЗМОЖНО'
 AND parts[1] = substr(parts[2],9,2)||substr(parts[2],4,2)||substr(parts[2],1,2)
 THEN parts[2] ELSE NULL END FROM parsed;
$function$;
CREATE OR REPLACE VIEW portal_private.finance_cash_operations_current_v1 WITH (security_invoker=true) AS
WITH ranked AS (
         SELECT o.id,
            o.statement_source_id,
            o.operation_fingerprint,
            o.source_set_identity,
            o.account_identity,
            o.currency,
            o.operation_date,
            o.executed_at_local,
            o.bank_document_number,
            o.direction,
            o.amount,
            o.operation_type,
            o.source_counterparty,
            o.purpose,
            o.running_balance,
            o.source_ref,
            o.source_locked,
            o.created_at,
            s.source_uid,
            s.source_filename,
            s.source_checksum_sha256,
            s.bank_name,
            s.statement_date,
            s.period_start,
            s.period_end,
            s.generated_at_local,
            row_number() OVER (PARTITION BY o.operation_fingerprint ORDER BY s.period_end DESC, s.generated_at_local DESC NULLS LAST, s.source_uid DESC, o.created_at DESC, o.id DESC) AS rn
           FROM portal_private.finance_cash_operations_v1 o
             JOIN portal_private.finance_cash_statement_sources_v1 s ON s.id = o.statement_source_id
          WHERE o.source_locked = true AND s.source_locked = true
        ), dedup AS (
         SELECT ranked.id,
            ranked.statement_source_id,
            ranked.operation_fingerprint,
            ranked.source_set_identity,
            ranked.account_identity,
            ranked.currency,
            ranked.operation_date,
            ranked.executed_at_local,
            ranked.bank_document_number,
            ranked.direction,
            ranked.amount,
            ranked.operation_type,
            ranked.source_counterparty,
            ranked.purpose,
            ranked.running_balance,
            ranked.source_ref,
            ranked.source_locked,
            ranked.created_at,
            ranked.source_uid,
            ranked.source_filename,
            ranked.source_checksum_sha256,
            ranked.bank_name,
            ranked.statement_date,
            ranked.period_start,
            ranked.period_end,
            ranked.generated_at_local,
            ranked.rn
           FROM ranked
          WHERE ranked.rn = 1
        )
 SELECT d.id,
    d.operation_fingerprint,
    d.account_identity,
    btrim(d.currency::text) AS currency,
    d.operation_date,
    d.executed_at_local,
    d.bank_document_number,
    d.direction,
    d.amount,
        CASE
            WHEN upper(btrim(COALESCE(d.purpose, ''::text))) ~ '^СТОРНО([[:space:]]|$)'::text THEN 'REVERSAL'::text
            WHEN d.direction = 'INCOMING'::text AND (d.operation_type = ANY (ARRAY['OWN_ACCOUNT_TRANSFER'::text, 'EXTERNAL_INFLOW'::text])) AND portal_private.finance_cash_explicit_bank_return_original_date_v1(d.purpose) IS NOT NULL THEN 'REVERSAL'::text
            WHEN d.operation_type = 'FX_CONVERSION'::text THEN 'FX_CONVERSION'::text
            WHEN pm.payment_kind = 'FX_CONVERSION'::text THEN 'FX_CONVERSION'::text
            WHEN d.operation_type = 'OWN_ACCOUNT_TRANSFER'::text THEN 'OWN_ACCOUNT_TRANSFER'::text
            WHEN pm.payment_kind = 'INTERNAL_TRANSFER'::text THEN 'OWN_ACCOUNT_TRANSFER'::text
            ELSE d.operation_type
        END AS operation_type,
    COALESCE(pm.counterparty_name, d.source_counterparty) AS counterparty,
    d.source_counterparty,
    d.purpose,
    d.running_balance,
    d.source_ref,
    d.source_set_identity,
    d.source_uid,
    d.source_filename,
    d.source_checksum_sha256,
    d.bank_name,
    d.statement_date,
    d.period_start,
    d.period_end,
    d.generated_at_local,
    pm.payment_id AS finance_payment_id,
    d.source_locked,
    pm.payment_kind AS finance_payment_kind
   FROM dedup d
     LEFT JOIN LATERAL ( SELECT p.payment_id,
            p.counterparty_name,
            p.payment_kind::text AS payment_kind
           FROM portal_private.payments p
          WHERE p.lifecycle_state::text = 'ACTIVE'::text AND p.authority_state::text = 'CONFIRMED'::text AND p.bank_fact_status::text = 'BANK_CONFIRMED'::text AND upper(p.payment_direction::text) = d.direction AND btrim(p.currency::text) = btrim(d.currency::text) AND p.amount = d.amount AND d.bank_document_number IS NOT NULL AND regexp_replace(COALESCE(p.bank_transaction_reference, ''::text), '[^0-9]'::text, ''::text, 'g'::text) = regexp_replace(d.bank_document_number, '[^0-9]'::text, ''::text, 'g'::text)
          ORDER BY p.source_timestamp DESC NULLS LAST, p.created_at DESC
         LIMIT 1) pm ON true;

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
             LEFT JOIN portal_private.payments p ON p.payment_id = o.finance_payment_id AND p.authority_state::text = 'CONFIRMED'::text AND p.lifecycle_state::text = 'ACTIVE'::text AND p.bank_fact_status::text = 'BANK_CONFIRMED'::text AND p.finance_verification_status::text = 'VERIFIED'::text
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
                  WHERE a.lifecycle_state = 'ACTIVE'::text AND a.source_locked = true AND (b.bank_fee_flag AND a.alias_scope = 'SOURCE_BANK'::text AND a.normalized_alias = portal_private.finance_counterparty_normalize_name_v1(b.bank_name) OR NOT b.bank_fee_flag AND b.finance_payment_id IS NOT NULL AND a.alias_scope = 'PAYMENT_COUNTERPARTY'::text AND a.normalized_alias = portal_private.finance_counterparty_normalize_name_v1(b.payment_counterparty_name) OR NOT b.bank_fee_flag AND a.alias_scope = 'RAW_SOURCE'::text AND a.normalized_alias = portal_private.finance_counterparty_normalize_name_v1(b.source_counterparty) OR NOT b.bank_fee_flag AND b.operation_type = 'FX_CONVERSION'::text AND a.alias_scope = 'SOURCE_BANK'::text AND a.normalized_alias = portal_private.finance_counterparty_normalize_name_v1(b.bank_name)) AND (a.required_purpose_regex IS NULL OR COALESCE(b.purpose, ''::text) ~* a.required_purpose_regex) AND (a.direction IS NULL OR a.direction = b.direction) AND (a.currency IS NULL OR btrim(a.currency::text) = b.currency)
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

CREATE OR REPLACE VIEW portal_private.finance_cash_reversal_pairs_v1 WITH (security_invoker=true) AS
WITH reversals AS (
         SELECT r_1.id,
            r_1.operation_fingerprint,
            r_1.account_identity,
            r_1.currency,
            r_1.operation_date,
            r_1.executed_at_local,
            r_1.bank_document_number,
            r_1.direction,
            r_1.amount,
            r_1.operation_type,
            r_1.counterparty,
            r_1.source_counterparty,
            r_1.purpose,
            r_1.running_balance,
            r_1.source_ref,
            r_1.source_set_identity,
            r_1.source_uid,
            r_1.source_filename,
            r_1.source_checksum_sha256,
            r_1.bank_name,
            r_1.statement_date,
            r_1.period_start,
            r_1.period_end,
            r_1.generated_at_local,
            r_1.finance_payment_id,
            r_1.source_locked,
            r_1.finance_payment_kind,
            r_1.bank_fee,
            r_1.fargona,
            r_1.sgtrans,
            r_1.orient,
            r_1.bnk,
            r_1.canonical_counterparty_id,
            r_1.canonical_counterparty_name,
            r_1.counterparty_role,
            r_1.raw_source_counterparty,
            r_1.bank_intermediary_name,
            r_1.counterparty_identity_source,
            r_1.counterparty_resolution_status,
            r_1.counterparty_resolution_source,
            r_1.counterparty_resolution_evidence_refs,
            r_1.source_bank_name,
            r_1.intermediary_name,
            portal_private.finance_cash_reversal_purpose_key_v1(r_1.purpose) AS reversal_purpose_key,
            portal_private.finance_counterparty_normalize_name_v1(r_1.source_counterparty) AS raw_party_key,
            COALESCE(r_1.executed_at_local, r_1.operation_date::timestamp without time zone + '23:59:59'::interval) AS reversal_at
           FROM portal_private.finance_cash_operations_identity_v1 r_1
          WHERE r_1.operation_type = 'REVERSAL'::text AND r_1.direction = 'INCOMING'::text AND r_1.source_locked = true
        ), payments AS (
         SELECT p.id,
            p.operation_fingerprint,
            p.account_identity,
            p.currency,
            p.operation_date,
            p.executed_at_local,
            p.bank_document_number,
            p.direction,
            p.amount,
            p.operation_type,
            p.counterparty,
            p.source_counterparty,
            p.purpose,
            p.running_balance,
            p.source_ref,
            p.source_set_identity,
            p.source_uid,
            p.source_filename,
            p.source_checksum_sha256,
            p.bank_name,
            p.statement_date,
            p.period_start,
            p.period_end,
            p.generated_at_local,
            p.finance_payment_id,
            p.source_locked,
            p.finance_payment_kind,
            p.bank_fee,
            p.fargona,
            p.sgtrans,
            p.orient,
            p.bnk,
            p.canonical_counterparty_id,
            p.canonical_counterparty_name,
            p.counterparty_role,
            p.raw_source_counterparty,
            p.bank_intermediary_name,
            p.counterparty_identity_source,
            p.counterparty_resolution_status,
            p.counterparty_resolution_source,
            p.counterparty_resolution_evidence_refs,
            p.source_bank_name,
            p.intermediary_name,
            portal_private.finance_cash_reversal_purpose_key_v1(p.purpose) AS payment_purpose_key,
            portal_private.finance_counterparty_normalize_name_v1(p.source_counterparty) AS raw_party_key,
            COALESCE(p.executed_at_local, p.operation_date::timestamp without time zone + '23:59:59'::interval) AS payment_at
           FROM portal_private.finance_cash_operations_identity_v1 p
          WHERE p.operation_type = 'EXTERNAL_PAYMENT'::text AND p.direction = 'OUTGOING'::text AND p.source_locked = true
        ), candidates AS (
         SELECT r_1.operation_fingerprint AS reversal_operation_fingerprint,
            r_1.source_ref AS reversal_source_ref,
            r_1.bank_document_number AS reversal_bank_document_number,
            r_1.operation_date AS reversal_operation_date,
            r_1.reversal_at,
            r_1.amount AS reversal_amount,
            r_1.currency,
            r_1.bank_fee,
            r_1.canonical_counterparty_id,
            r_1.canonical_counterparty_name,
            r_1.source_bank_name,
            r_1.raw_party_key,
            r_1.reversal_purpose_key,
            p.operation_fingerprint AS original_operation_fingerprint,
            p.source_ref AS original_source_ref,
            p.bank_document_number AS original_bank_document_number,
            p.operation_date AS original_operation_date,
            p.payment_at,
            p.amount AS original_amount
           FROM reversals r_1
             JOIN payments p ON p.account_identity = r_1.account_identity AND p.currency = r_1.currency AND NOT p.bank_fee IS DISTINCT FROM r_1.bank_fee AND r_1.raw_party_key IS NOT NULL AND p.raw_party_key = r_1.raw_party_key AND NOT p.source_bank_name IS DISTINCT FROM r_1.source_bank_name AND p.payment_at <= r_1.reversal_at AND (r_1.canonical_counterparty_id IS NOT NULL AND p.canonical_counterparty_id = r_1.canonical_counterparty_id AND r_1.reversal_purpose_key IS NOT NULL AND p.payment_purpose_key = r_1.reversal_purpose_key AND p.amount >= r_1.amount OR portal_private.finance_cash_explicit_bank_return_original_date_v1(r_1.reversal_purpose_key) IS NOT NULL AND r_1.bank_fee IS FALSE AND p.bank_fee IS FALSE AND p.canonical_counterparty_id IS NOT NULL AND (r_1.canonical_counterparty_id IS NULL OR p.canonical_counterparty_id = r_1.canonical_counterparty_id) AND p.finance_payment_id IS NOT NULL AND r_1.source_bank_name IS NOT NULL AND p.amount = r_1.amount AND p.operation_date < r_1.operation_date AND to_char(p.operation_date::timestamp with time zone, 'DD.MM.YYYY'::text) = portal_private.finance_cash_explicit_bank_return_original_date_v1(r_1.reversal_purpose_key))
        ), candidate_grouped AS (
         SELECT c.reversal_operation_fingerprint,
            count(*)::integer AS candidate_count,
            (array_agg(c.original_operation_fingerprint ORDER BY c.payment_at DESC, c.original_operation_fingerprint))[1] AS candidate_original_operation_fingerprint,
            (array_agg(c.original_source_ref ORDER BY c.payment_at DESC, c.original_operation_fingerprint))[1] AS candidate_original_source_ref,
            (array_agg(c.original_bank_document_number ORDER BY c.payment_at DESC, c.original_operation_fingerprint))[1] AS candidate_original_bank_document_number,
            (array_agg(c.original_operation_date ORDER BY c.payment_at DESC, c.original_operation_fingerprint))[1] AS candidate_original_operation_date,
            (array_agg(c.original_amount ORDER BY c.payment_at DESC, c.original_operation_fingerprint))[1] AS candidate_original_amount
           FROM candidates c
          GROUP BY c.reversal_operation_fingerprint
        )
 SELECT r.operation_fingerprint AS reversal_operation_fingerprint,
    r.source_ref AS reversal_source_ref,
    r.bank_document_number AS reversal_bank_document_number,
    r.operation_date AS reversal_operation_date,
    r.reversal_at,
    r.amount AS reversal_amount,
    r.currency,
    r.bank_fee,
    r.canonical_counterparty_id,
    r.canonical_counterparty_name,
    r.source_bank_name,
    r.source_counterparty AS raw_source_counterparty,
    r.reversal_purpose_key,
    COALESCE(g.candidate_count, 0) AS candidate_count,
        CASE
            WHEN g.candidate_count = 1 THEN g.candidate_original_operation_fingerprint
            ELSE NULL::text
        END AS matched_original_operation_fingerprint,
        CASE
            WHEN g.candidate_count = 1 THEN g.candidate_original_source_ref
            ELSE NULL::text
        END AS matched_original_operation_ref,
        CASE
            WHEN g.candidate_count = 1 THEN g.candidate_original_bank_document_number
            ELSE NULL::text
        END AS matched_original_bank_document_number,
        CASE
            WHEN g.candidate_count = 1 THEN g.candidate_original_operation_date
            ELSE NULL::date
        END AS matched_original_operation_date,
        CASE
            WHEN g.candidate_count = 1 THEN g.candidate_original_amount
            ELSE NULL::numeric
        END AS matched_original_amount,
        CASE
            WHEN g.candidate_count = 1 THEN 'MATCHED'::text
            WHEN COALESCE(g.candidate_count, 0) = 0 THEN 'UNMATCHED'::text
            ELSE 'AMBIGUOUS'::text
        END AS reversal_pair_status,
    jsonb_build_object('method',
        CASE
            WHEN portal_private.finance_cash_explicit_bank_return_original_date_v1(r.reversal_purpose_key) IS NOT NULL THEN 'EXPLICIT_BANK_RETURN_UNEXECUTED_ORDER_V1'::text
            ELSE 'EXACT_SOURCE_LOCKED_REVERSAL_PURPOSE_V1'::text
        END, 'candidate_count', COALESCE(g.candidate_count, 0), 'reversal_source_ref', r.source_ref, 'matched_original_source_ref',
        CASE
            WHEN g.candidate_count = 1 THEN g.candidate_original_source_ref
            ELSE NULL::text
        END, 'matched_original_operation_fingerprint',
        CASE
            WHEN g.candidate_count = 1 THEN g.candidate_original_operation_fingerprint
            ELSE NULL::text
        END, 'criteria', jsonb_build_array('source_locked', 'account_identity', 'currency', 'principal_vs_fee', 'stable_canonical_counterparty_id', 'raw_source_counterparty', 'source_bank', 'exact_normalized_purpose_after_leading_reversal_marker', 'original_precedes_reversal', 'reversal_amount_not_greater_than_original') ||
        CASE
            WHEN portal_private.finance_cash_explicit_bank_return_original_date_v1(r.reversal_purpose_key) IS NOT NULL THEN jsonb_build_array('explicit_unexecuted_bank_return', 'encoded_original_order_date', 'exact_full_amount', 'unique_confirmed_original_payment', 'same_source_bank_and_account', 'no_fee')
            ELSE '[]'::jsonb
        END) AS reversal_pair_evidence
   FROM reversals r
     LEFT JOIN candidate_grouped g ON g.reversal_operation_fingerprint = r.operation_fingerprint;

CREATE OR REPLACE VIEW portal_private.finance_cash_operations_effective_v1 WITH (security_invoker=true) AS
WITH reversed_by_original AS (
         SELECT p.matched_original_operation_fingerprint AS original_operation_fingerprint,
            sum(p.reversal_amount)::numeric(30,8) AS matched_reversed_amount,
            jsonb_agg(jsonb_build_object('reversal_operation_fingerprint', p.reversal_operation_fingerprint, 'reversal_source_ref', p.reversal_source_ref, 'reversal_bank_document_number', p.reversal_bank_document_number, 'reversal_operation_date', p.reversal_operation_date, 'reversal_amount', p.reversal_amount) ORDER BY p.reversal_at, p.reversal_operation_fingerprint) AS matched_reversal_operation_refs,
            jsonb_agg(p.reversal_pair_evidence ORDER BY p.reversal_at, p.reversal_operation_fingerprint) AS reversal_pair_evidence
           FROM portal_private.finance_cash_reversal_pairs_v1 p
          WHERE p.reversal_pair_status = 'MATCHED'::text
          GROUP BY p.matched_original_operation_fingerprint
        )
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
    o.bank_fee,
    o.fargona,
    o.sgtrans,
    o.orient,
    o.bnk,
    o.canonical_counterparty_id,
    o.canonical_counterparty_name,
    o.counterparty_role,
    o.raw_source_counterparty,
    o.bank_intermediary_name,
    o.counterparty_identity_source,
    o.counterparty_resolution_status,
    o.counterparty_resolution_source,
    o.counterparty_resolution_evidence_refs,
    o.source_bank_name,
    o.intermediary_name,
    o.operation_type AS raw_operation_type,
    o.amount AS gross_amount,
        CASE
            WHEN o.operation_type = 'EXTERNAL_PAYMENT'::text AND o.direction = 'OUTGOING'::text THEN COALESCE(rb.matched_reversed_amount, 0::numeric)::numeric(30,8)
            WHEN o.operation_type = 'REVERSAL'::text AND rp.reversal_pair_status = 'MATCHED'::text THEN o.amount
            ELSE 0::numeric(30,8)
        END AS reversed_amount,
        CASE
            WHEN o.operation_type = 'EXTERNAL_PAYMENT'::text AND o.direction = 'OUTGOING'::text AND COALESCE(rb.matched_reversed_amount, 0::numeric) > o.amount THEN NULL::numeric
            WHEN o.operation_type = 'EXTERNAL_PAYMENT'::text AND o.direction = 'OUTGOING'::text THEN (o.amount - COALESCE(rb.matched_reversed_amount, 0::numeric))::numeric(30,8)
            ELSE 0::numeric(30,8)
        END AS effective_external_payment_amount,
        CASE
            WHEN o.operation_type = 'EXTERNAL_PAYMENT'::text AND o.direction = 'OUTGOING'::text AND COALESCE(rb.matched_reversed_amount, 0::numeric) > o.amount THEN 'TO_VERIFY'::text
            WHEN o.operation_type = 'EXTERNAL_PAYMENT'::text AND o.direction = 'OUTGOING'::text AND COALESCE(rb.matched_reversed_amount, 0::numeric) = o.amount AND COALESCE(rb.matched_reversed_amount, 0::numeric) > 0::numeric THEN 'REVERSED'::text
            WHEN o.operation_type = 'EXTERNAL_PAYMENT'::text AND o.direction = 'OUTGOING'::text AND COALESCE(rb.matched_reversed_amount, 0::numeric) > 0::numeric THEN 'PARTIALLY_REVERSED'::text
            WHEN o.operation_type = 'EXTERNAL_PAYMENT'::text AND o.direction = 'OUTGOING'::text THEN 'SETTLED'::text
            ELSE 'NOT_APPLICABLE'::text
        END AS effective_payment_status,
        CASE
            WHEN o.operation_type = 'REVERSAL'::text THEN rp.matched_original_operation_fingerprint
            ELSE NULL::text
        END AS matched_original_operation_fingerprint,
        CASE
            WHEN o.operation_type = 'REVERSAL'::text THEN rp.matched_original_operation_ref
            ELSE NULL::text
        END AS matched_original_operation_ref,
        CASE
            WHEN o.operation_type = 'EXTERNAL_PAYMENT'::text AND o.direction = 'OUTGOING'::text THEN COALESCE(rb.matched_reversal_operation_refs, '[]'::jsonb)
            ELSE '[]'::jsonb
        END AS matched_reversal_operation_refs,
        CASE
            WHEN o.operation_type = 'EXTERNAL_PAYMENT'::text AND o.direction = 'OUTGOING'::text AND COALESCE(rb.matched_reversed_amount, 0::numeric) > o.amount THEN 'CONFLICT'::text
            WHEN o.operation_type = 'EXTERNAL_PAYMENT'::text AND o.direction = 'OUTGOING'::text AND COALESCE(rb.matched_reversed_amount, 0::numeric) > 0::numeric THEN 'MATCHED'::text
            WHEN o.operation_type = 'EXTERNAL_PAYMENT'::text AND o.direction = 'OUTGOING'::text THEN 'NO_REVERSAL'::text
            WHEN o.operation_type = 'REVERSAL'::text THEN COALESCE(rp.reversal_pair_status, 'UNMATCHED'::text)
            ELSE 'NOT_APPLICABLE'::text
        END AS reversal_pair_status,
        CASE
            WHEN o.operation_type = 'EXTERNAL_PAYMENT'::text AND o.direction = 'OUTGOING'::text THEN COALESCE(rb.reversal_pair_evidence, '[]'::jsonb)
            WHEN o.operation_type = 'REVERSAL'::text THEN COALESCE(jsonb_build_array(rp.reversal_pair_evidence), '[]'::jsonb)
            ELSE '[]'::jsonb
        END AS reversal_pair_evidence
   FROM portal_private.finance_cash_operations_identity_v1 o
     LEFT JOIN reversed_by_original rb ON rb.original_operation_fingerprint = o.operation_fingerprint
     LEFT JOIN portal_private.finance_cash_reversal_pairs_v1 rp ON rp.reversal_operation_fingerprint = o.operation_fingerprint;

CREATE OR REPLACE VIEW portal_private.payment_resource_chains_effective_v8 AS
SELECT id,
    payment_key,
    deal_key,
    native_amount,
    native_currency,
    accounting_amount,
    accounting_currency,
    conversion_source_basis,
    source_locked,
    authority_state,
    lifecycle_state,
    effective_at,
    supersedes_id,
    supersedes_authority_refs,
    source_refs,
    source_version,
    source_timestamp,
    actor_id,
    actor_role,
    correlation_id,
    idempotency_key,
    created_at,
        CASE
            WHEN (EXISTS ( SELECT 1
               FROM portal_private.payment_resource_chains_v7 child
              WHERE child.supersedes_id = c.id)) THEN 'SUPERSEDED'::text
            WHEN (EXISTS ( SELECT 1
               FROM portal_private.deal_execution_resource_authority_v8 e
              WHERE e.deal_key = c.deal_key AND e.lifecycle_state = 'CURRENT'::text AND e.authority_state = 'AUTHORITATIVE'::text)) THEN 'SUPERSEDED_FOR_EXECUTION'::text
            ELSE lifecycle_state
        END AS effective_lifecycle_state,
        CASE
            WHEN (EXISTS ( SELECT 1
               FROM portal_private.payment_resource_chains_v7 child
              WHERE child.supersedes_id = c.id)) THEN false
            WHEN (EXISTS ( SELECT 1
               FROM portal_private.deal_execution_resource_authority_v8 e
              WHERE e.deal_key = c.deal_key AND e.lifecycle_state = 'CURRENT'::text AND e.authority_state = 'AUTHORITATIVE'::text)) THEN false
            ELSE authority_state = 'AUTHORITATIVE'::text AND lifecycle_state = 'CURRENT'::text AND source_locked = true
        END AS is_effective_execution_authority,
    'SECONDARY_PAYMENT_PROVENANCE'::text AS execution_role
   FROM portal_private.payment_resource_chains_v7 c;

CREATE OR REPLACE VIEW portal_private.payment_passport_finance_allocations_current_v7 AS
SELECT DISTINCT ON (deal_key, payment_key) id,
    proposal_record_id,
    finance_conclusion_id,
    approval_record_id,
    deal_key,
    deal_id,
    payment_key,
    payment_id,
    calculated_funding_amount,
    funding_currency,
    conversion_event_id,
    actual_conversion_rate,
    calculation_method,
    authority_status,
    funding_allocation_status,
    source_locked,
    source_version,
    source_timestamp,
    source_refs,
    created_at
   FROM portal_private.payment_passport_finance_allocations_v7
  WHERE source_locked = true AND funding_allocation_status = 'AUTHORITATIVE'::text
  ORDER BY deal_key, payment_key, source_timestamp DESC, created_at DESC, id DESC;
CREATE OR REPLACE FUNCTION portal_private.finance_payments_current_payload_v1()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'portal_private'
AS $function$
with allocation_rollup as (
  select p.id as payment_key,
         coalesce(sum(pa.allocated_amount) filter(where pa.lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum and pa.allocation_status='VERIFIED'::portal_private.payment_allocation_state_enum),0) as verified_allocated_total,
         coalesce(count(*) filter(where pa.lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum and pa.allocation_status<>'VERIFIED'::portal_private.payment_allocation_state_enum and pa.allocation_status<>'REVERSED'::portal_private.payment_allocation_state_enum),0) as nonverified_active_count,
         coalesce(jsonb_agg(jsonb_build_object(
           'dealId',d.deal_id,
           'clientId',c.client_id,
           'contractId',ct.contract_id,
           'allocatedAmount',pa.allocated_amount,
           'allocationStatus',pa.allocation_status::text,
           'financeStatus',pa.finance_status::text,
           'accountingClosureStatus',pa.accounting_closure_status::text,
           'allocationReference',pa.allocation_reference,
           'sourceSystem',pa.source_system,
           'sourceVersion',pa.source_version,
           'sourceTimestamp',pa.source_timestamp,
           'authorityState',pa.authority_state::text
         ) order by d.deal_id) filter(where pa.id is not null and pa.lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum),'[]'::jsonb) as allocations
  from portal_private.payments p
  left join portal_private.payment_allocations pa on pa.payment_key=p.id
  left join portal_private.deals d on d.id=pa.deal_key
  left join portal_private.clients c on c.id=pa.client_key
  left join portal_private.contracts ct on ct.id=pa.contract_key
  where p.lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum
  group by p.id
), rows as (
  select p.payment_at,p.payment_id,
    jsonb_build_object(
      'paymentId',p.payment_id,
      'paymentDirection',p.payment_direction::text,
      'paymentKind',p.payment_kind::text,
      'paymentAt',p.payment_at,
      'amount',p.amount,
      'currency',btrim(p.currency),
      'bankFactStatus',p.bank_fact_status::text,
      'bankTransactionReference',p.bank_transaction_reference,
      'bankAccountReference',p.bank_account_reference,
      'bankStatementDate',p.bank_statement_date,
      'payerName',p.payer_name,
      'beneficiaryName',p.beneficiary_name,
      'counterpartyName',p.counterparty_name,
      'counterpartyRole',p.counterparty_role,
      'paymentPurpose',p.original_payment_purpose,
      'financeVerificationStatus',p.finance_verification_status::text,
      'financeVerifiedAt',p.finance_verified_at,
      'financeStatus',p.finance_status::text,
      'accountingClosureStatus',p.accounting_closure_status::text,
      'dealAllocationApplicability',p.deal_allocation_applicability::text,
      'allocationReviewStatus',p.allocation_review_status::text,
      'candidateDealIds',to_jsonb(p.candidate_deal_ids),
      'allocatedTotal',ar.verified_allocated_total,
      'unallocatedAmount',case when p.deal_allocation_applicability='NOT_APPLICABLE'::portal_private.deal_allocation_applicability_enum then 0 else greatest(p.amount-ar.verified_allocated_total,0) end,
      'allocationState',case
        when p.deal_allocation_applicability='NOT_APPLICABLE'::portal_private.deal_allocation_applicability_enum then 'NOT_APPLICABLE'
        when p.allocation_review_status='TO_VERIFY'::portal_private.allocation_review_state_enum then 'TO_VERIFY'
        when ar.verified_allocated_total=0 then 'UNALLOCATED'
        when ar.verified_allocated_total<p.amount then 'PARTIAL'
        when ar.verified_allocated_total=p.amount and ar.nonverified_active_count=0 then 'VERIFIED'
        else 'TO_VERIFY' end,
      'fxEquivalent',case when p.fx_equivalent_amount is null then null else jsonb_build_object('amount',p.fx_equivalent_amount,'currency',btrim(p.fx_equivalent_currency),'rate',p.fx_rate,'sourceReference',p.fx_source_reference) end,
      'allocations',ar.allocations,
      'sourceSystem',p.source_system,
      'sourceVersion',p.source_version,
      'sourceTimestamp',p.source_timestamp,
      'authorityState',p.authority_state::text,
      'lifecycleState',p.lifecycle_state::text
    ) as payload
  from portal_private.payments p
  join allocation_rollup ar on ar.payment_key=p.id
  where p.lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum
)
select jsonb_build_object(
  'generatedAt',now(),
  'modelVersion','FINANCE_PAYMENT_AUTHORITATIVE_V1',
  'authoritativeSource','FINANCE',
  'payments',coalesce(jsonb_agg(payload order by payment_at desc,payment_id desc),'[]'::jsonb)
) from rows;
$function$;
