-- Technical read-projection correction. No writes to source cash, payments, allocations or finance events.
CREATE OR REPLACE FUNCTION portal_private.finance_cash_explicit_bank_return_original_date_v1(p_purpose text)
RETURNS text LANGUAGE sql IMMUTABLE STRICT SET search_path TO pg_catalog
AS $fn$
WITH parsed AS (
  SELECT regexp_match(upper(p_purpose),
    'ВОЗВРАТ[[:space:]]+П[.]П[.][[:space:]]+[+]?BA([0-9]{6})-[0-9]+[[:space:]]+ОТ[[:space:]]+([0-9]{2}[.][0-9]{2}[.][0-9]{4})') AS parts
)
SELECT CASE WHEN upper(p_purpose) ~ 'ПЕРЕВОД[[:space:]]+FINLINE'
 AND upper(p_purpose) ~ 'БЕЗ[[:space:]]+ИСПОЛНЕНИЯ'
 AND upper(p_purpose) ~ 'ЗАЧИСЛЕНИЕ[[:space:]]+НЕВОЗМОЖНО'
 AND parts[1] = substr(parts[2],9,2)||substr(parts[2],4,2)||substr(parts[2],1,2)
 THEN parts[2] ELSE NULL END FROM parsed;
$fn$;
REVOKE ALL ON FUNCTION portal_private.finance_cash_explicit_bank_return_original_date_v1(text) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION portal_private.finance_cash_classify_bank_operation_v1(p_direction text, p_purpose text, p_counterparty text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog'
AS $function$
  select case
    when upper(btrim(coalesce(p_purpose,''))) ~ '^СТОРНО([[:space:]]|$)'
      then 'REVERSAL'
    when upper(coalesce(p_direction,'')) = 'INCOMING'
      and portal_private.finance_cash_explicit_bank_return_original_date_v1(p_purpose) IS NOT NULL
      then 'REVERSAL'
    when upper(coalesce(p_purpose,'') || ' ' || coalesce(p_counterparty,'')) ~
      '(КОНВЕРТ|FX[[:space:]_-]*CONVERSION|ОБМЕН[[:space:]]+ВАЛЮТ|ПОКУПКА[[:space:]].*(USD|RUB|KZT|EUR|CNY))'
      then 'FX_CONVERSION'
    when upper(coalesce(p_purpose,'') || ' ' || coalesce(p_counterparty,'')) ~
      '(МЕЖДУ[[:space:]]+СВОИМИ|СОБСТВЕНН.*СЧЕТ|ВНУТРЕНН.*СЧЕТ|RONA[[:space:]]+TRADE|РОНА[[:space:]]+ТРЕЙД)'
      then 'OWN_ACCOUNT_TRANSFER'
    when upper(coalesce(p_direction,'')) = 'INCOMING' then 'EXTERNAL_INFLOW'
    when upper(coalesce(p_direction,'')) = 'OUTGOING' then 'EXTERNAL_PAYMENT'
    else 'UNCLASSIFIED'
  end;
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
            WHEN d.direction = 'INCOMING'::text AND d.operation_type IN ('OWN_ACCOUNT_TRANSFER','EXTERNAL_INFLOW') AND portal_private.finance_cash_explicit_bank_return_original_date_v1(d.purpose) IS NOT NULL THEN 'REVERSAL'::text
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
             JOIN payments p ON p.account_identity = r_1.account_identity AND p.currency = r_1.currency AND NOT p.bank_fee IS DISTINCT FROM r_1.bank_fee AND r_1.raw_party_key IS NOT NULL AND p.raw_party_key = r_1.raw_party_key AND NOT p.source_bank_name IS DISTINCT FROM r_1.source_bank_name AND p.payment_at <= r_1.reversal_at AND (
 (r_1.canonical_counterparty_id IS NOT NULL AND p.canonical_counterparty_id = r_1.canonical_counterparty_id AND r_1.reversal_purpose_key IS NOT NULL AND p.payment_purpose_key = r_1.reversal_purpose_key AND p.amount >= r_1.amount)
 OR (portal_private.finance_cash_explicit_bank_return_original_date_v1(r_1.reversal_purpose_key) IS NOT NULL
   AND r_1.bank_fee IS FALSE AND p.bank_fee IS FALSE AND p.canonical_counterparty_id IS NOT NULL
   AND (r_1.canonical_counterparty_id IS NULL OR p.canonical_counterparty_id = r_1.canonical_counterparty_id)
   AND p.finance_payment_id IS NOT NULL AND r_1.source_bank_name IS NOT NULL AND p.amount = r_1.amount
   AND p.operation_date < r_1.operation_date AND to_char(p.operation_date,'DD.MM.YYYY') = portal_private.finance_cash_explicit_bank_return_original_date_v1(r_1.reversal_purpose_key)))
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
    jsonb_build_object('method', CASE WHEN portal_private.finance_cash_explicit_bank_return_original_date_v1(r.reversal_purpose_key) IS NOT NULL THEN 'EXPLICIT_BANK_RETURN_UNEXECUTED_ORDER_V1' ELSE 'EXACT_SOURCE_LOCKED_REVERSAL_PURPOSE_V1' END, 'candidate_count', COALESCE(g.candidate_count, 0), 'reversal_source_ref', r.source_ref, 'matched_original_source_ref',
        CASE
            WHEN g.candidate_count = 1 THEN g.candidate_original_source_ref
            ELSE NULL::text
        END, 'matched_original_operation_fingerprint',
        CASE
            WHEN g.candidate_count = 1 THEN g.candidate_original_operation_fingerprint
            ELSE NULL::text
        END, 'criteria', jsonb_build_array('source_locked', 'account_identity', 'currency', 'principal_vs_fee', 'stable_canonical_counterparty_id', 'raw_source_counterparty', 'source_bank', 'exact_normalized_purpose_after_leading_reversal_marker', 'original_precedes_reversal', 'reversal_amount_not_greater_than_original') || CASE WHEN portal_private.finance_cash_explicit_bank_return_original_date_v1(r.reversal_purpose_key) IS NOT NULL THEN jsonb_build_array('explicit_unexecuted_bank_return','encoded_original_order_date','exact_full_amount','unique_confirmed_original_payment','same_source_bank_and_account','no_fee') ELSE '[]'::jsonb END) AS reversal_pair_evidence
   FROM reversals r
     LEFT JOIN candidate_grouped g ON g.reversal_operation_fingerprint = r.operation_fingerprint;

DO $qa$ BEGIN
 IF portal_private.finance_cash_explicit_bank_return_original_date_v1('Перевод FinLine, Возврат п.п. +BA261001-1234 от 01.10.2026г. Без исполнения. Зачисление невозможно.') IS DISTINCT FROM '01.10.2026' THEN RAISE EXCEPTION 'EXPLICIT_RETURN_PARSE_FAIL'; END IF;
 IF portal_private.finance_cash_explicit_bank_return_original_date_v1('Перевод FinLine, Возврат п.п. +BA261001-1234 от 02.10.2026г. Без исполнения. Зачисление невозможно.') IS NOT NULL THEN RAISE EXCEPTION 'INCONSISTENT_ORDER_DATE_MUST_FAIL_CLOSED'; END IF;
 IF portal_private.finance_cash_explicit_bank_return_original_date_v1('Перевод FinLine, возврат аванса по договору.') IS NOT NULL THEN RAISE EXCEPTION 'ORDINARY_REFUND_MUST_NOT_PAIR'; END IF;
 IF portal_private.finance_cash_classify_bank_operation_v1('INCOMING','Перевод FinLine, Возврат п.п. +BA261001-1234 от 01.10.2026г. Без исполнения. Зачисление невозможно. РОНА Трейд','Bank') IS DISTINCT FROM 'REVERSAL' THEN RAISE EXCEPTION 'EXPLICIT_RETURN_CLASSIFICATION_FAIL'; END IF;
 IF portal_private.finance_cash_classify_bank_operation_v1('INCOMING','Перевод между своими счетами РОНА Трейд','Bank') IS DISTINCT FROM 'OWN_ACCOUNT_TRANSFER' THEN RAISE EXCEPTION 'INTERNAL_TRANSFER_REGRESSION'; END IF;
 IF portal_private.finance_cash_classify_bank_operation_v1('INCOMING','СТОРНО Комиссия за перевод','Bank') IS DISTINCT FROM 'REVERSAL' THEN RAISE EXCEPTION 'LEGACY_STORNO_REGRESSION'; END IF;
 IF portal_private.finance_cash_classify_bank_operation_v1('OUTGOING','Конвертация USD','Bank') IS DISTINCT FROM 'FX_CONVERSION' THEN RAISE EXCEPTION 'FX_REGRESSION'; END IF;
 IF has_function_privilege('anon','portal_private.finance_cash_explicit_bank_return_original_date_v1(text)','EXECUTE') OR has_function_privilege('authenticated','portal_private.finance_cash_explicit_bank_return_original_date_v1(text)','EXECUTE') THEN RAISE EXCEPTION 'PUBLIC_HELPER_ACCESS'; END IF;
END $qa$;
