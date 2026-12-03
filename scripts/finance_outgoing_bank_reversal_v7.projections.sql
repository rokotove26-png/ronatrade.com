-- Preserve original source links after the confirmed bank state changes; current Payments excludes reversed principal.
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
          WHERE p.lifecycle_state::text = 'ACTIVE'::text AND p.authority_state::text = 'CONFIRMED'::text AND (p.bank_fact_status::text = 'BANK_CONFIRMED'::text OR (p.bank_fact_status::text = 'REVERSED'::text AND EXISTS (SELECT 1 FROM portal_private.finance_events_v7 e WHERE e.payment_key=p.id AND e.event_type='OUTGOING_PAYMENT_BANK_REVERSAL_CONFIRMED' AND e.request_snapshot#>>'{payload,original_operation_fingerprint}'=d.operation_fingerprint))) AND upper(p.payment_direction::text) = d.direction AND btrim(p.currency::text) = btrim(d.currency::text) AND p.amount = d.amount AND d.bank_document_number IS NOT NULL AND regexp_replace(COALESCE(p.bank_transaction_reference, ''::text), '[^0-9]'::text, ''::text, 'g'::text) = regexp_replace(d.bank_document_number, '[^0-9]'::text, ''::text, 'g'::text)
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
             LEFT JOIN portal_private.payments p ON p.payment_id = o.finance_payment_id AND p.authority_state::text = 'CONFIRMED'::text AND p.lifecycle_state::text = 'ACTIVE'::text AND (p.bank_fact_status::text = 'BANK_CONFIRMED'::text OR (p.bank_fact_status::text = 'REVERSED'::text AND EXISTS (SELECT 1 FROM portal_private.finance_events_v7 e WHERE e.payment_key=p.id AND e.event_type='OUTGOING_PAYMENT_BANK_REVERSAL_CONFIRMED' AND e.request_snapshot#>>'{payload,original_operation_fingerprint}'=o.operation_fingerprint))) AND p.finance_verification_status::text = 'VERIFIED'::text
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
            WHEN EXISTS (SELECT 1 FROM portal_private.finance_events_v7 e WHERE e.payment_key=c.payment_key AND e.event_type='OUTGOING_PAYMENT_BANK_REVERSAL_CONFIRMED') THEN 'REVERSED'::text
            WHEN (EXISTS ( SELECT 1
               FROM portal_private.payment_resource_chains_v7 child
              WHERE child.supersedes_id = c.id)) THEN 'SUPERSEDED'::text
            WHEN (EXISTS ( SELECT 1
               FROM portal_private.deal_execution_resource_authority_v8 e
              WHERE e.deal_key = c.deal_key AND e.lifecycle_state = 'CURRENT'::text AND e.authority_state = 'AUTHORITATIVE'::text)) THEN 'SUPERSEDED_FOR_EXECUTION'::text
            ELSE lifecycle_state
        END AS effective_lifecycle_state,
        CASE
            WHEN EXISTS (SELECT 1 FROM portal_private.finance_events_v7 e WHERE e.payment_key=c.payment_key AND e.event_type='OUTGOING_PAYMENT_BANK_REVERSAL_CONFIRMED') THEN false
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
  WHERE source_locked = true AND funding_allocation_status = 'AUTHORITATIVE'::text AND NOT EXISTS (SELECT 1 FROM portal_private.payments p WHERE p.id=payment_passport_finance_allocations_v7.payment_key AND p.bank_fact_status::text='REVERSED')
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
  select p.payment_at,p.payment_id,p.bank_fact_status::text AS bank_fact_status,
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
    ) || CASE WHEN p.bank_fact_status::text='REVERSED' THEN jsonb_build_object('effectivePaymentAmount',0,'effectivePaymentStatus','REVERSED','historicalFinanceStatus',p.finance_status::text,'reversalEventId',(SELECT e.id FROM portal_private.finance_events_v7 e WHERE e.payment_key=p.id AND e.event_type='OUTGOING_PAYMENT_BANK_REVERSAL_CONFIRMED' LIMIT 1)) ELSE '{}'::jsonb END as payload
  from portal_private.payments p
  join allocation_rollup ar on ar.payment_key=p.id
  where p.lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum
)
select jsonb_build_object(
  'generatedAt',now(),
  'modelVersion','FINANCE_PAYMENT_AUTHORITATIVE_V1',
  'authoritativeSource','FINANCE',
  'payments',coalesce(jsonb_agg(payload order by payment_at desc,payment_id desc) FILTER (WHERE bank_fact_status<>'REVERSED'),'[]'::jsonb),
  'reversedPayments',coalesce(jsonb_agg(payload order by payment_at desc,payment_id desc) FILTER (WHERE bank_fact_status='REVERSED'),'[]'::jsonb)
) from rows;
$function$;
