-- Only before a real reversal has been registered; after posting use a forward correction, never erase history.
DO $guard$ BEGIN IF EXISTS(SELECT 1 FROM portal_private.finance_events_v7 WHERE event_type='OUTGOING_PAYMENT_BANK_REVERSAL_CONFIRMED') THEN RAISE EXCEPTION 'BANK_REVERSAL_HISTORY_EXISTS_FORWARD_FIX_REQUIRED'; END IF; END $guard$;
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
CREATE OR REPLACE FUNCTION portal_private.persist_finance_event_v7(p_actor jsonb, p_event jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'portal_private'
AS $function$
declare
  v_event_type text:=upper(coalesce(p_event->>'event_type',''));
  v_actor_id text:=coalesce(p_actor->>'identity_id','');
  v_actor_role text:=upper(coalesce(p_actor->>'role',''));
  v_correlation uuid;
  v_idem text:=coalesce(p_event->>'idempotency_key','');
  v_payload jsonb:=coalesce(p_event->'payload','{}'::jsonb);
  v_source_refs jsonb:=coalesce(p_event->'source_refs','[]'::jsonb);
  v_source_version text:=coalesce(p_event->>'source_version','');
  v_source_timestamp timestamptz;
  v_effective_at timestamptz;
  v_payload_hash text:=md5(coalesce(p_event::text,''));
  v_existing portal_private.finance_events_v7%rowtype;
  v_deal portal_private.deals%rowtype;
  v_current portal_private.deal_finance_authority_v7%rowtype;
  v_current_count integer:=0;
  v_expected uuid;
  v_new_authority uuid;
  v_result jsonb;
  v_currency text;
  v_actual_status text;
  v_remaining_status text;
  v_execution_status text;
  v_actual numeric;
  v_remaining numeric;
begin
  if v_event_type<>'DEAL_EXECUTION_STATE_CONFIRMED' then
    return portal_private.persist_finance_event_v7_pre_execution_authority(p_actor,p_event);
  end if;

  if v_actor_role<>'FINANCE' or v_actor_id<>'AI-FINANCE' then
    return jsonb_build_object('accepted',false,'reason_code','FINANCE_ROLE_BINDING_REQUIRED','action_class','TECHNICAL_MATERIALIZATION_REQUIRED');
  end if;
  begin v_correlation:=(p_actor->>'correlation_id')::uuid; exception when others then
    return jsonb_build_object('accepted',false,'reason_code','CORRELATION_ID_REQUIRED','action_class','TECHNICAL_MATERIALIZATION_REQUIRED');
  end;
  if v_idem !~ '^[A-Za-z0-9][A-Za-z0-9._:/-]{7,159}$' then
    return jsonb_build_object('accepted',false,'reason_code','IDEMPOTENCY_KEY_INVALID','action_class','FINANCE_ACTION_REQUIRED');
  end if;
  if jsonb_typeof(v_payload)<>'object' or jsonb_typeof(v_source_refs)<>'array' or jsonb_array_length(v_source_refs)=0 or btrim(v_source_version)='' then
    return jsonb_build_object('accepted',false,'reason_code','SOURCE_LOCK_INCOMPLETE','action_class','FINANCE_ACTION_REQUIRED');
  end if;
  begin v_source_timestamp:=(p_event->>'source_timestamp')::timestamptz; exception when others then
    return jsonb_build_object('accepted',false,'reason_code','SOURCE_TIMESTAMP_INVALID','action_class','FINANCE_ACTION_REQUIRED');
  end;
  begin v_effective_at:=(p_event->>'effective_at')::timestamptz; exception when others then
    return jsonb_build_object('accepted',false,'reason_code','EFFECTIVE_AT_INVALID','action_class','FINANCE_ACTION_REQUIRED');
  end;
  begin v_expected:=nullif(p_event->>'expected_current_authority_id','')::uuid; exception when others then
    return jsonb_build_object('accepted',false,'reason_code','EXPECTED_AUTHORITY_ID_INVALID','action_class','FINANCE_ACTION_REQUIRED');
  end;

  perform pg_advisory_xact_lock(hashtext('finance-v7:'||v_actor_id||':'||v_idem));
  select * into v_existing from portal_private.finance_events_v7 where actor_id=v_actor_id and idempotency_key=v_idem limit 1;
  if found then
    if v_existing.payload_hash<>v_payload_hash then
      return jsonb_build_object('accepted',false,'reason_code','FINANCE_EVENT_IDEMPOTENCY_CONFLICT','action_class','FINANCE_ACTION_REQUIRED');
    end if;
    return v_existing.result_snapshot||jsonb_build_object('idempotent_replay',true,'finance_event_id',v_existing.id);
  end if;

  select * into v_deal
    from portal_private.deals
   where deal_id=nullif(btrim(coalesce(p_event->>'deal_id','')),'')
     and lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum
   order by updated_at desc
   limit 1;
  if not found then
    return jsonb_build_object('accepted',false,'reason_code','DEAL_NOT_FOUND','action_class','FINANCE_ACTION_REQUIRED');
  end if;

  select count(*) into v_current_count
    from portal_private.deal_finance_authority_v7 a
   where a.deal_key=v_deal.id and a.source_locked=true
     and upper(a.authority_state) not in ('SUPERSEDED','REJECTED','REVERSED','INVALID','INACTIVE')
     and upper(a.lifecycle_state) not in ('SUPERSEDED','REJECTED','REVERSED','ARCHIVED','INACTIVE')
     and not exists(
       select 1 from portal_private.deal_finance_authority_v7 n
        where n.supersedes_id=a.id and n.source_locked=true
          and upper(n.authority_state) not in ('SUPERSEDED','REJECTED','REVERSED','INVALID','INACTIVE')
          and upper(n.lifecycle_state) not in ('SUPERSEDED','REJECTED','REVERSED','ARCHIVED','INACTIVE')
     );
  if v_current_count<>1 then
    return jsonb_build_object('accepted',false,'reason_code',case when v_current_count=0 then 'CURRENT_FINANCE_AUTHORITY_REQUIRED' else 'FINANCE_AUTHORITY_CONFLICT' end,'action_class','FINANCE_ACTION_REQUIRED');
  end if;

  select * into v_current
    from portal_private.deal_finance_authority_v7 a
   where a.deal_key=v_deal.id and a.source_locked=true
     and upper(a.authority_state) not in ('SUPERSEDED','REJECTED','REVERSED','INVALID','INACTIVE')
     and upper(a.lifecycle_state) not in ('SUPERSEDED','REJECTED','REVERSED','ARCHIVED','INACTIVE')
     and not exists(
       select 1 from portal_private.deal_finance_authority_v7 n
        where n.supersedes_id=a.id and n.source_locked=true
          and upper(n.authority_state) not in ('SUPERSEDED','REJECTED','REVERSED','INVALID','INACTIVE')
          and upper(n.lifecycle_state) not in ('SUPERSEDED','REJECTED','REVERSED','ARCHIVED','INACTIVE')
     )
   limit 1;
  if v_expected is null or v_expected<>v_current.id then
    return jsonb_build_object('accepted',false,'reason_code','STALE_AUTHORITY','action_class','FINANCE_ACTION_REQUIRED','current_authority_id',v_current.id);
  end if;

  v_currency:=upper(btrim(coalesce(v_payload->>'currency','')));
  v_actual_status:=upper(coalesce(nullif(v_payload->>'actual_spend_status',''),case when upper(coalesce(v_payload->>'actual_spend',''))='TO_VERIFY' then 'TO_VERIFY' else 'AUTHORITATIVE' end));
  v_remaining_status:=upper(coalesce(nullif(v_payload->>'remaining_execution_status',''),case when upper(coalesce(v_payload->>'remaining_execution',''))='TO_VERIFY' then 'TO_VERIFY' else 'AUTHORITATIVE' end));
  v_execution_status:=nullif(btrim(coalesce(v_payload->>'execution_status','')),'');

  if v_currency!~'^[A-Z]{3}$' or v_execution_status is null
     or v_actual_status not in ('AUTHORITATIVE','TO_VERIFY')
     or v_remaining_status not in ('AUTHORITATIVE','TO_VERIFY') then
    return jsonb_build_object('accepted',false,'reason_code','FINANCE_EXECUTION_PAYLOAD_INVALID','action_class','FINANCE_ACTION_REQUIRED');
  end if;

  if v_actual_status='AUTHORITATIVE' then
    begin v_actual:=(v_payload->>'actual_spend')::numeric; exception when others then
      return jsonb_build_object('accepted',false,'reason_code','ACTUAL_SPEND_INVALID','action_class','FINANCE_ACTION_REQUIRED');
    end;
    if v_actual is null or v_actual<0 then
      return jsonb_build_object('accepted',false,'reason_code','ACTUAL_SPEND_INVALID','action_class','FINANCE_ACTION_REQUIRED');
    end if;
  else
    v_actual:=null;
  end if;

  if v_remaining_status='AUTHORITATIVE' then
    begin v_remaining:=(v_payload->>'remaining_execution')::numeric; exception when others then
      return jsonb_build_object('accepted',false,'reason_code','REMAINING_EXECUTION_INVALID','action_class','FINANCE_ACTION_REQUIRED');
    end;
    if v_remaining is null then
      return jsonb_build_object('accepted',false,'reason_code','REMAINING_EXECUTION_INVALID','action_class','FINANCE_ACTION_REQUIRED');
    end if;
  else
    v_remaining:=null;
  end if;

  v_new_authority:=gen_random_uuid();
  insert into portal_private.deal_finance_authority_v7(
    id,deal_key,total_to_receive,due_now,expected_not_due,future_conditional,
    obligation_currency,contractual_payment_currency,mixed_inbound_accounting_currency,
    actual_spend,actual_spend_status,remaining_execution,remaining_execution_status,execution_currency,execution_status,
    finance_status,documentary_status,authority_state,lifecycle_state,effective_at,
    supersedes_id,supersedes_authority_refs,source_version,source_timestamp,source_refs,source_locked,
    actor_id,actor_role,correlation_id,idempotency_key
  ) values(
    v_new_authority,v_current.deal_key,v_current.total_to_receive,v_current.due_now,v_current.expected_not_due,v_current.future_conditional,
    v_current.obligation_currency,v_current.contractual_payment_currency,v_current.mixed_inbound_accounting_currency,
    v_actual,v_actual_status,v_remaining,v_remaining_status,v_currency::char(3),v_execution_status,
    v_current.finance_status,v_current.documentary_status,'AUTHORITATIVE','CURRENT',v_effective_at,
    v_current.id,
    coalesce(v_current.supersedes_authority_refs,'[]'::jsonb)||jsonb_build_array(jsonb_build_object('source_type','FINANCE_AUTHORITY','source_id',v_current.id::text)),
    v_source_version,v_source_timestamp,v_source_refs,true,
    v_actor_id,v_actor_role,v_correlation,v_idem
  );

  v_result:=jsonb_build_object(
    'accepted',true,
    'event_type',v_event_type,
    'deal_id',v_deal.deal_id,
    'authority_id',v_new_authority,
    'supersedes_id',v_current.id,
    'actual_spend_status',v_actual_status,
    'remaining_execution_status',v_remaining_status,
    'projection_refresh_required',true
  );

  insert into portal_private.finance_events_v7(
    id,event_type,event_identity,deal_key,payment_key,actor_id,actor_role,correlation_id,idempotency_key,
    payload_hash,expected_current_authority_id,source_refs,source_version,source_timestamp,effective_at,
    request_snapshot,result_snapshot
  ) values(
    gen_random_uuid(),v_event_type,v_event_type||':'||v_deal.deal_id||':'||v_idem,v_deal.id,null,
    v_actor_id,v_actor_role,v_correlation,v_idem,v_payload_hash,v_expected,
    v_source_refs,v_source_version,v_source_timestamp,v_effective_at,p_event,v_result
  );

  return v_result;
end
$function$;

CREATE OR REPLACE FUNCTION portal_private.materialize_finance_manifest_v7_pre_execution_authority(p_actor jsonb, p_request jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'portal_private'
AS $function$
declare
  v_actor_role text:=upper(coalesce(p_actor->>'role',''));
  v_actor_id text:=coalesce(p_actor->>'identity_id','');
  v_correlation uuid;
  v_manifest_id uuid;
  v_conclusion_id uuid;
  v_manifest record;
  v_conclusion record;
  v_manifest_state jsonb;
  v_events jsonb;
  v_task_id text;
  v_lock_ids jsonb;
  v_manifest_sha text;
  v_request_sha text:=encode(sha256(convert_to(coalesce(p_request,'{}'::jsonb)::text,'UTF8')),'hex');
  v_global_reason text;
  v_event_item jsonb;
  v_event jsonb;
  v_event_payload jsonb;
  v_confirmation text;
  v_event_type text;
  v_idem text;
  v_source_refs jsonb;
  v_source_version text;
  v_source_timestamp timestamptz;
  v_event_sha text;
  v_result jsonb;
  v_persist_actor jsonb;
  v_persist_invoked boolean;
  v_any_persist_invoked boolean:=false;
  v_outcome text;
  v_reason text;
  v_index integer:=0;
  v_materialized integer:=0;
  v_skipped integer:=0;
  v_denied integer:=0;
  v_errors integer:=0;
  v_event_results jsonb:='[]'::jsonb;
  v_lock_count integer:=0;
  v_lock_distinct integer:=0;
  v_lock_valid integer:=0;
  v_lock_ref_count integer:=0;
  v_audit_id uuid;
begin
  if v_actor_role<>'FINANCE' or v_actor_id<>'AI-FINANCE' then
    v_global_reason:='FINANCE_ROLE_BINDING_REQUIRED';
  end if;

  if v_global_reason is null then
    begin
      v_correlation:=(p_actor->>'correlation_id')::uuid;
    exception when others then
      v_global_reason:='CORRELATION_ID_REQUIRED';
    end;
  end if;

  if v_global_reason is null and (
       p_request is null
       or jsonb_typeof(p_request)<>'object'
       or not (p_request ? 'manifest_id')
       or not (p_request ? 'conclusion_id')
       or exists(select 1 from jsonb_object_keys(p_request) k where k not in ('manifest_id','conclusion_id'))
     ) then
    v_global_reason:='CALLER_PAYLOAD_OVERRIDE_FORBIDDEN';
  end if;

  if v_global_reason is null then
    begin
      v_manifest_id:=(p_request->>'manifest_id')::uuid;
      v_conclusion_id:=(p_request->>'conclusion_id')::uuid;
    exception when others then
      v_global_reason:='MANIFEST_IDS_INVALID';
    end;
  end if;

  if v_global_reason is not null then
    v_audit_id:=gen_random_uuid();
    insert into portal_private.finance_materializer_audit_v7(
      id,actor_role,actor_id,correlation_id,manifest_record_id,conclusion_record_id,
      request_hash,request_snapshot,persist_invoked,outcome,reason_code,persist_result
    ) values(
      v_audit_id,nullif(v_actor_role,''),nullif(v_actor_id,''),v_correlation,v_manifest_id,v_conclusion_id,
      v_request_sha,coalesce(p_request,'{}'::jsonb),false,'DENIED',v_global_reason,
      jsonb_build_object('accepted',false,'materialized',false,'reason_code',v_global_reason)
    );
    return jsonb_build_object(
      'accepted',false,'materialized',false,'reason_code',v_global_reason,
      'materializer_audit_id',v_audit_id,'persist_invoked',false
    );
  end if;

  select r.* into v_manifest
    from portal_private.ai_coordination_records r
   where r.record_id=v_manifest_id
   limit 1;

  if not found
     or v_manifest.record_type<>'BUSINESS_CHANGE_PROPOSAL'
     or v_manifest.functional_role::text<>'FINANCE'
     or v_manifest.identity_id<>'AI-FINANCE'
     or coalesce(v_manifest.tool_name,'')<>'business_change_proposal_submit'
     or coalesce(v_manifest.status,'')<>'PROPOSED'
     or coalesce(v_manifest.qa_only,false)=true
     or coalesce(v_manifest.target_type,'')<>'TASK'
     or upper(coalesce(v_manifest.payload->>'target_entity_type',''))<>'TASK'
     or coalesce(v_manifest.payload->>'target_entity_id','')<>coalesce(v_manifest.target_id,'')
     or upper(coalesce(v_manifest.payload->>'proposed_action',''))<>'PAYMENTS_V7_MATERIALIZE'
     or lower(coalesce(v_manifest.payload->>'proposed_field',''))<>'payments_v7_materialization_manifest' then
    v_global_reason:='FINANCE_MANIFEST_INVALID';
  else
    v_task_id:=v_manifest.target_id;
    v_manifest_state:=v_manifest.payload->'proposed_state';
  end if;

  if v_global_reason is null and (
       jsonb_typeof(v_manifest_state)<>'object'
       or coalesce(v_manifest_state->>'schema','')<>'PAYMENTS_V7_MATERIALIZATION_MANIFEST_V1'
       or coalesce(v_manifest_state->>'source_lock_task_id','')<>v_task_id
       or jsonb_typeof(v_manifest_state->'source_lock_record_ids')<>'array'
       or jsonb_array_length(v_manifest_state->'source_lock_record_ids')=0
       or jsonb_typeof(v_manifest_state->'events')<>'array'
       or jsonb_array_length(v_manifest_state->'events')=0
       or jsonb_array_length(v_manifest_state->'events')>100
     ) then
    v_global_reason:='FINANCE_MANIFEST_SCHEMA_INVALID';
  end if;

  if v_global_reason is null then
    v_lock_ids:=v_manifest_state->'source_lock_record_ids';
    v_events:=v_manifest_state->'events';
    v_manifest_sha:=encode(sha256(convert_to(v_manifest_state::text,'UTF8')),'hex');

    if not exists(
      select 1 from portal_private.staff_tasks t
       where t.task_id=v_task_id
         and upper(coalesce(t.authority_domain,''))='FINANCE'
         and coalesce(t.assigned_functional_role::text,'')='FINANCE'
    ) then
      v_global_reason:='FINANCE_SOURCE_LOCK_TASK_REQUIRED';
    end if;
  end if;

  if v_global_reason is null and exists(
    select 1 from portal_private.ai_coordination_records n
     where n.supersedes_id=v_manifest_id
  ) then
    v_global_reason:='MANIFEST_SUPERSEDED';
  end if;

  if v_global_reason is null and exists(
    select 1 from portal_private.ai_coordination_records n
     where n.record_type='BUSINESS_CHANGE_PROPOSAL'
       and n.functional_role::text='FINANCE'
       and n.identity_id='AI-FINANCE'
       and n.target_type='TASK'
       and n.target_id=v_task_id
       and upper(coalesce(n.payload->>'proposed_action',''))='PAYMENTS_V7_MATERIALIZE'
       and lower(coalesce(n.payload->>'proposed_field',''))='payments_v7_materialization_manifest'
       and (n.created_at,n.record_id)>(v_manifest.created_at,v_manifest.record_id)
  ) then
    v_global_reason:='MANIFEST_NOT_CURRENT';
  end if;

  if v_global_reason is null then
    select count(*),count(distinct x.value)
      into v_lock_count,v_lock_distinct
      from jsonb_array_elements_text(v_lock_ids) x(value);
    if v_lock_count=0 or v_lock_count<>v_lock_distinct then
      v_global_reason:='SOURCE_LOCK_RECORD_IDS_INVALID';
    end if;
  end if;

  if v_global_reason is null then
    select count(*) into v_lock_valid
      from jsonb_array_elements_text(v_lock_ids) x(value)
      join portal_private.ai_coordination_records r on r.record_id::text=x.value
     where r.functional_role::text='FINANCE'
       and r.identity_id='AI-FINANCE'
       and coalesce(r.qa_only,false)=false
       and (
         (r.record_type='FUNCTIONAL_CONCLUSION'
          and r.status in ('APPROVED','APPROVED_WITH_CONDITIONS')
          and lower(coalesce(r.payload->>'confirmed','false'))='true')
         or (r.record_type='BUSINESS_CHANGE_PROPOSAL' and r.status='PROPOSED')
       );
    if v_lock_valid<>v_lock_count then
      v_global_reason:='FINANCE_SOURCE_LOCK_RECORD_INVALID';
    end if;
  end if;

  if v_global_reason is null and not exists(
    select 1 from jsonb_array_elements_text(coalesce(v_manifest.evidence_refs,'[]'::jsonb)) e(value)
     where e.value=v_task_id or e.value=('TASK:'||v_task_id)
  ) then
    v_global_reason:='MANIFEST_TASK_EVIDENCE_REQUIRED';
  end if;

  if v_global_reason is null then
    select count(*) into v_lock_ref_count
      from jsonb_array_elements_text(v_lock_ids) x(value)
     where exists(
       select 1 from jsonb_array_elements_text(coalesce(v_manifest.evidence_refs,'[]'::jsonb)) e(value)
        where e.value=x.value
           or e.value=('FINANCE_CONCLUSION:'||x.value)
           or e.value=('BUSINESS_CHANGE_PROPOSAL:'||x.value)
           or e.value=('FINANCE_SOURCE_LOCK:'||x.value)
     );
    if v_lock_ref_count<>v_lock_count then
      v_global_reason:='MANIFEST_SOURCE_LOCK_EVIDENCE_REQUIRED';
    end if;
  end if;

  select r.* into v_conclusion
    from portal_private.ai_coordination_records r
   where r.record_id=v_conclusion_id
   limit 1;

  if v_global_reason is null and (
       not found
       or v_conclusion.record_type<>'FUNCTIONAL_CONCLUSION'
       or v_conclusion.functional_role::text<>'FINANCE'
       or v_conclusion.identity_id<>'AI-FINANCE'
       or coalesce(v_conclusion.tool_name,'')<>'functional_conclusion_submit'
       or coalesce(v_conclusion.qa_only,false)=true
       or v_conclusion.status not in ('APPROVED','APPROVED_WITH_CONDITIONS')
       or lower(coalesce(v_conclusion.payload->>'confirmed','false'))<>'true'
       or coalesce(v_conclusion.target_type,'')<>'TASK'
       or coalesce(v_conclusion.target_id,'')<>v_task_id
       or upper(coalesce(v_conclusion.payload->>'entity_type',''))<>'TASK'
       or coalesce(v_conclusion.payload->>'entity_id','')<>v_task_id
       or v_conclusion.created_at<v_manifest.created_at
     ) then
    v_global_reason:='MANIFEST_CONCLUSION_NOT_CONFIRMED';
  end if;

  if v_global_reason is null and not exists(
    select 1 from jsonb_array_elements_text(coalesce(v_conclusion.source_refs,'[]'::jsonb)) s(value)
     where s.value=v_manifest_id::text
        or s.value=('BUSINESS_CHANGE_PROPOSAL:'||v_manifest_id::text)
        or s.value=('PAYMENTS_V7_MANIFEST:'||v_manifest_id::text)
  ) then
    v_global_reason:='CONCLUSION_MANIFEST_BINDING_REQUIRED';
  end if;

  if v_global_reason is null and exists(
    select 1 from portal_private.ai_coordination_records n
     where n.supersedes_id=v_conclusion_id
  ) then
    v_global_reason:='MANIFEST_CONCLUSION_SUPERSEDED';
  end if;

  if v_global_reason is null and exists(
    select 1 from portal_private.ai_coordination_records n
     where n.record_type='FUNCTIONAL_CONCLUSION'
       and n.functional_role::text='FINANCE'
       and n.target_type='TASK'
       and n.target_id=v_task_id
       and n.version>v_conclusion.version
  ) then
    v_global_reason:='MANIFEST_CONCLUSION_NOT_CURRENT';
  end if;

  if v_global_reason is not null then
    v_audit_id:=gen_random_uuid();
    insert into portal_private.finance_materializer_audit_v7(
      id,actor_role,actor_id,correlation_id,source_lock_task_id,manifest_record_id,conclusion_record_id,
      manifest_record_payload_hash,manifest_payload_sha256,request_hash,request_snapshot,
      persist_invoked,outcome,reason_code,persist_result
    ) values(
      v_audit_id,v_actor_role,v_actor_id,v_correlation,v_task_id,v_manifest_id,v_conclusion_id,
      v_manifest.payload_hash,v_manifest_sha,v_request_sha,p_request,false,'DENIED',v_global_reason,
      jsonb_build_object('accepted',false,'materialized',false,'reason_code',v_global_reason)
    );
    return jsonb_build_object(
      'accepted',false,'materialized',false,'reason_code',v_global_reason,
      'manifest_id',v_manifest_id,'conclusion_id',v_conclusion_id,
      'manifest_payload_sha256',v_manifest_sha,
      'materializer_audit_id',v_audit_id,'persist_invoked',false
    );
  end if;

  v_persist_actor:=jsonb_build_object(
    'role','FINANCE','identity_id','AI-FINANCE','correlation_id',v_correlation,
    'execution_contour','SERVER_MATERIALIZER_MANIFEST_BOUND'
  );

  for v_event_item in select value from jsonb_array_elements(v_events)
  loop
    v_index:=v_index+1;
    v_result:=null;
    v_reason:=null;
    v_outcome:='DENIED';
    v_persist_invoked:=false;
    v_source_timestamp:=null;
    v_event:=case when jsonb_typeof(v_event_item)='object' then v_event_item->'event' else null end;
    v_confirmation:=upper(coalesce(v_event_item->>'confirmation_status',''));

    if jsonb_typeof(v_event_item)<>'object'
       or v_confirmation not in ('CONFIRMED','TO_VERIFY')
       or jsonb_typeof(v_event)<>'object' then
      v_reason:='MANIFEST_EVENT_SCHEMA_INVALID';
    end if;

    v_event_type:=upper(coalesce(v_event->>'event_type',''));
    v_idem:=coalesce(v_event->>'idempotency_key','');
    v_source_refs:=coalesce(v_event->'source_refs','[]'::jsonb);
    v_source_version:=coalesce(v_event->>'source_version','');
    v_event_payload:=coalesce(v_event->'payload','{}'::jsonb);
    v_event_sha:=case when v_event is null then null else encode(sha256(convert_to(v_event::text,'UTF8')),'hex') end;

    if v_reason is null and (
         v_event_type=''
         or jsonb_typeof(v_source_refs)<>'array'
         or jsonb_array_length(v_source_refs)=0
         or btrim(v_source_version)=''
         or v_idem !~ '^[A-Za-z0-9][A-Za-z0-9._:/-]{7,159}$'
       ) then
      v_reason:='SOURCE_LOCK_INCOMPLETE';
    end if;

    if v_reason is null and exists(
      select 1 from jsonb_array_elements(v_source_refs) r(value)
       where jsonb_typeof(r.value)<>'object'
          or btrim(coalesce(r.value->>'source_type',''))=''
          or btrim(coalesce(r.value->>'source_id',''))=''
    ) then
      v_reason:='SOURCE_REFS_INVALID';
    end if;

    if v_reason is null then
      begin
        v_source_timestamp:=(v_event->>'source_timestamp')::timestamptz;
      exception when others then
        v_reason:='SOURCE_TIMESTAMP_INVALID';
      end;
    end if;

    if v_reason is null and not exists(
      select 1 from jsonb_array_elements(v_source_refs) r(value)
       where upper(coalesce(r.value->>'source_type','')) in ('TASK','SOURCE_LOCK_TASK')
         and r.value->>'source_id'=v_task_id
    ) then
      v_reason:='SOURCE_LOCK_TASK_REF_REQUIRED';
    end if;

    if v_reason is null then
      select count(*) into v_lock_ref_count
        from jsonb_array_elements_text(v_lock_ids) x(value)
       where exists(
         select 1 from jsonb_array_elements(v_source_refs) r(value)
          where upper(coalesce(r.value->>'source_type','')) in ('FINANCE_CONCLUSION','FINANCE_SOURCE_LOCK','BUSINESS_CHANGE_PROPOSAL')
            and r.value->>'source_id'=x.value
       );
      if v_lock_ref_count<>v_lock_count then
        v_reason:='FINANCE_SOURCE_LOCK_REF_REQUIRED';
      end if;
    end if;

    if v_reason is null and (
         v_confirmation='TO_VERIFY'
         or v_event_payload::text ~ '(:|\[)[[:space:]]*"TO_VERIFY"'
       ) then
      v_outcome:='SKIPPED';
      v_reason:='TO_VERIFY_NOT_MATERIALIZED';
      v_result:=jsonb_build_object('accepted',true,'materialized',false,'skipped',true,'reason_code',v_reason);
      v_skipped:=v_skipped+1;
    end if;

    if v_reason is null and v_event_type='PAYMENT_RESOURCE_CHAIN_CONFIRMED' then
      if upper(btrim(coalesce(v_event_payload->>'conversion_source_basis','')))=''
         or upper(coalesce(v_event_payload->>'conversion_source_basis','')) like '%CBR%'
         or upper(coalesce(v_event_payload->>'conversion_source_basis','')) like '%MARKET%'
         or upper(coalesce(v_event_payload->>'conversion_source_basis','')) like '%CONTRACTUAL_FX%'
         or upper(coalesce(v_event_payload->>'conversion_source_basis','')) like '%APPROX%'
         or upper(coalesce(v_event_payload->>'conversion_source_basis','')) like '%SYNTHETIC%' then
        v_reason:='SYNTHETIC_FX_FORBIDDEN';
      end if;
    end if;

    if v_reason is null then
      v_persist_invoked:=true;
      v_any_persist_invoked:=true;
      begin
        v_result:=portal_private.persist_finance_event_v7(v_persist_actor,v_event);
        if coalesce((v_result->>'accepted')::boolean,false) then
          v_outcome:='MATERIALIZED';
          v_materialized:=v_materialized+1;
          v_result:=v_result||jsonb_build_object('materialized',true);
        else
          v_outcome:='DENIED';
          v_reason:=coalesce(v_result->>'reason_code','FINANCE_EVENT_NOT_MATERIALIZED');
          v_denied:=v_denied+1;
          v_result:=v_result||jsonb_build_object('materialized',false);
        end if;
      exception when others then
        v_outcome:='ERROR';
        v_reason:='FINANCE_EVENT_PERSISTENCE_FAILED';
        v_errors:=v_errors+1;
        v_result:=jsonb_build_object('accepted',false,'materialized',false,'reason_code',v_reason);
      end;
    elsif v_outcome<>'SKIPPED' then
      v_outcome:='DENIED';
      v_denied:=v_denied+1;
      v_result:=jsonb_build_object('accepted',false,'materialized',false,'reason_code',v_reason);
    end if;

    v_audit_id:=gen_random_uuid();
    insert into portal_private.finance_materializer_audit_v7(
      id,actor_role,actor_id,correlation_id,source_lock_task_id,manifest_record_id,conclusion_record_id,
      manifest_record_payload_hash,manifest_payload_sha256,event_index,event_payload_sha256,
      confirmation_status,event_type,idempotency_key,source_refs,source_version,source_timestamp,
      request_hash,request_snapshot,event_snapshot,persist_invoked,outcome,reason_code,persist_result
    ) values(
      v_audit_id,v_actor_role,v_actor_id,v_correlation,v_task_id,v_manifest_id,v_conclusion_id,
      v_manifest.payload_hash,v_manifest_sha,v_index,v_event_sha,
      nullif(v_confirmation,''),nullif(v_event_type,''),nullif(v_idem,''),v_source_refs,nullif(v_source_version,''),v_source_timestamp,
      v_request_sha,p_request,v_event_item,v_persist_invoked,v_outcome,v_reason,v_result
    );

    v_event_results:=v_event_results||jsonb_build_array(jsonb_build_object(
      'event_index',v_index,'event_payload_sha256',v_event_sha,'outcome',v_outcome,
      'reason_code',v_reason,'persist_invoked',v_persist_invoked,'result',v_result,
      'materializer_audit_id',v_audit_id
    ));
  end loop;

  return jsonb_build_object(
    'accepted',(v_denied=0 and v_errors=0),
    'materialized',(v_materialized>0),
    'skipped',(v_skipped>0),
    'manifest_id',v_manifest_id,
    'conclusion_id',v_conclusion_id,
    'manifest_payload_sha256',v_manifest_sha,
    'counts',jsonb_build_object(
      'total',v_index,'materialized',v_materialized,'skipped',v_skipped,'denied',v_denied,'errors',v_errors
    ),
    'events',v_event_results,
    'persist_invoked',v_any_persist_invoked
  );
end
$function$;

CREATE OR REPLACE FUNCTION portal_private.persist_finance_event_v7_pre_execution_authority(p_actor jsonb, p_event jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'portal_private'
AS $function$
declare
  v_event_type text:=upper(coalesce(p_event->>'event_type',''));
  v_actor_id text:=coalesce(p_actor->>'identity_id','');
  v_actor_role text:=upper(coalesce(p_actor->>'role',''));
  v_correlation uuid;
  v_idem text:=coalesce(p_event->>'idempotency_key','');
  v_payload jsonb:=coalesce(p_event->'payload','{}'::jsonb);
  v_source_refs jsonb:=coalesce(p_event->'source_refs','[]'::jsonb);
  v_source_version text:=coalesce(p_event->>'source_version','');
  v_source_timestamp timestamptz;
  v_effective_at timestamptz;
  v_payload_hash text:=md5(coalesce(p_event::text,''));
  v_existing portal_private.finance_events_v7%rowtype;
  v_deal portal_private.deals%rowtype;
  v_deal_id text:=nullif(btrim(coalesce(p_event->>'deal_id','')),'');
  v_payment portal_private.payments%rowtype;
  v_payment_id text:=nullif(btrim(coalesce(p_event->>'payment_id','')),'');
  v_payment_key uuid;
  v_expected uuid;
  v_current_finance portal_private.deal_finance_authority_v7%rowtype;
  v_current_finance_count integer:=0;
  v_current_attr portal_private.payment_business_attributions_v7%rowtype;
  v_current_attr_count integer:=0;
  v_current_chain portal_private.payment_resource_chains_v7%rowtype;
  v_current_chain_count integer:=0;
  v_new_authority uuid;
  v_new_payment uuid;
  v_new_allocation uuid;
  v_new_attr uuid;
  v_new_chain uuid;
  v_total numeric;
  v_due numeric;
  v_expected_amount numeric;
  v_conditional numeric;
  v_currency text;
  v_contract_currency text;
  v_finance_status text;
  v_documentary_status text;
  v_amount numeric;
  v_payment_currency text;
  v_payment_kind text;
  v_bank_reference text;
  v_counterparty text;
  v_attribution_mode text;
  v_lines jsonb:='[]'::jsonb;
  v_scope uuid[]:='{}'::uuid[];
  v_scope_count integer:=0;
  v_line_count integer:=0;
  v_line_sum numeric:=0;
  v_result jsonb;
  v_native_amount numeric;
  v_accounting_amount numeric;
  v_accounting_currency text;
  v_basis text;
  v_line_amount numeric;
begin
  if v_actor_role<>'FINANCE' or v_actor_id<>'AI-FINANCE' then
    return jsonb_build_object('accepted',false,'reason_code','FINANCE_ROLE_BINDING_REQUIRED','action_class','TECHNICAL_MATERIALIZATION_REQUIRED');
  end if;
  begin v_correlation:=(p_actor->>'correlation_id')::uuid; exception when others then
    return jsonb_build_object('accepted',false,'reason_code','CORRELATION_ID_REQUIRED','action_class','TECHNICAL_MATERIALIZATION_REQUIRED');
  end;
  if v_event_type not in ('CLIENT_PAYMENT_CONFIRMED','DEAL_FINANCIAL_OBLIGATION_CONFIRMED','DEAL_PAYMENT_SCHEDULE_CONFIRMED','PAYMENT_TRIGGER_CONFIRMED','OUTGOING_PAYMENT_CONFIRMED','OUTGOING_PAYMENT_DEAL_ALLOCATION_CONFIRMED','PAYMENT_RESOURCE_CHAIN_CONFIRMED','DOCUMENTARY_STATUS_CONFIRMED') then
    return jsonb_build_object('accepted',false,'reason_code','FINANCE_EVENT_TYPE_UNSUPPORTED','action_class','FINANCE_ACTION_REQUIRED');
  end if;
  if v_idem !~ '^[A-Za-z0-9][A-Za-z0-9._:/-]{7,159}$' then
    return jsonb_build_object('accepted',false,'reason_code','IDEMPOTENCY_KEY_INVALID','action_class','FINANCE_ACTION_REQUIRED');
  end if;
  if jsonb_typeof(v_payload)<>'object' or jsonb_typeof(v_source_refs)<>'array' or jsonb_array_length(v_source_refs)=0 or btrim(v_source_version)='' then
    return jsonb_build_object('accepted',false,'reason_code','SOURCE_LOCK_INCOMPLETE','action_class','FINANCE_ACTION_REQUIRED');
  end if;
  begin v_source_timestamp:=(p_event->>'source_timestamp')::timestamptz; exception when others then
    return jsonb_build_object('accepted',false,'reason_code','SOURCE_TIMESTAMP_INVALID','action_class','FINANCE_ACTION_REQUIRED');
  end;
  begin v_effective_at:=(p_event->>'effective_at')::timestamptz; exception when others then
    return jsonb_build_object('accepted',false,'reason_code','EFFECTIVE_AT_INVALID','action_class','FINANCE_ACTION_REQUIRED');
  end;
  begin v_expected:=nullif(p_event->>'expected_current_authority_id','')::uuid; exception when others then
    return jsonb_build_object('accepted',false,'reason_code','EXPECTED_AUTHORITY_ID_INVALID','action_class','FINANCE_ACTION_REQUIRED');
  end;

  perform pg_advisory_xact_lock(hashtext('finance-v7:'||v_actor_id||':'||v_idem));
  select * into v_existing from portal_private.finance_events_v7 where actor_id=v_actor_id and idempotency_key=v_idem limit 1;
  if found then
    if v_existing.payload_hash<>v_payload_hash then
      return jsonb_build_object('accepted',false,'reason_code','FINANCE_EVENT_IDEMPOTENCY_CONFLICT','action_class','FINANCE_ACTION_REQUIRED');
    end if;
    return v_existing.result_snapshot||jsonb_build_object('idempotent_replay',true,'finance_event_id',v_existing.id);
  end if;

  if v_deal_id is not null then
    select * into v_deal from portal_private.deals where deal_id=v_deal_id and lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum order by updated_at desc limit 1;
    if not found then
      return jsonb_build_object('accepted',false,'reason_code','DEAL_NOT_FOUND','action_class','FINANCE_ACTION_REQUIRED');
    end if;
  end if;
  if v_payment_id is not null then
    select * into v_payment from portal_private.payments where payment_id=v_payment_id and lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum limit 1;
    if found then v_payment_key:=v_payment.id; end if;
  end if;

  if v_event_type in ('DEAL_FINANCIAL_OBLIGATION_CONFIRMED','DEAL_PAYMENT_SCHEDULE_CONFIRMED','PAYMENT_TRIGGER_CONFIRMED','DOCUMENTARY_STATUS_CONFIRMED') then
    if v_deal_id is null then return jsonb_build_object('accepted',false,'reason_code','DEAL_REQUIRED','action_class','FINANCE_ACTION_REQUIRED'); end if;
    select count(*) into v_current_finance_count
      from portal_private.deal_finance_authority_v7 a
     where a.deal_key=v_deal.id and a.source_locked=true
       and upper(a.authority_state) not in ('SUPERSEDED','REJECTED','REVERSED','INVALID','INACTIVE')
       and upper(a.lifecycle_state) not in ('SUPERSEDED','REJECTED','REVERSED','ARCHIVED','INACTIVE')
       and not exists(select 1 from portal_private.deal_finance_authority_v7 n where n.supersedes_id=a.id and n.source_locked=true and upper(n.authority_state) not in ('SUPERSEDED','REJECTED','REVERSED','INVALID','INACTIVE') and upper(n.lifecycle_state) not in ('SUPERSEDED','REJECTED','REVERSED','ARCHIVED','INACTIVE'));
    if v_current_finance_count<>1 then return jsonb_build_object('accepted',false,'reason_code',case when v_current_finance_count=0 then 'CURRENT_FINANCE_AUTHORITY_REQUIRED' else 'FINANCE_AUTHORITY_CONFLICT' end,'action_class','FINANCE_ACTION_REQUIRED'); end if;
    select * into v_current_finance
      from portal_private.deal_finance_authority_v7 a
     where a.deal_key=v_deal.id and a.source_locked=true
       and upper(a.authority_state) not in ('SUPERSEDED','REJECTED','REVERSED','INVALID','INACTIVE')
       and upper(a.lifecycle_state) not in ('SUPERSEDED','REJECTED','REVERSED','ARCHIVED','INACTIVE')
       and not exists(select 1 from portal_private.deal_finance_authority_v7 n where n.supersedes_id=a.id and n.source_locked=true and upper(n.authority_state) not in ('SUPERSEDED','REJECTED','REVERSED','INVALID','INACTIVE') and upper(n.lifecycle_state) not in ('SUPERSEDED','REJECTED','REVERSED','ARCHIVED','INACTIVE'))
     limit 1;
    if v_expected is null or v_expected<>v_current_finance.id then
      return jsonb_build_object('accepted',false,'reason_code','STALE_AUTHORITY','action_class','FINANCE_ACTION_REQUIRED','current_authority_id',v_current_finance.id);
    end if;

    v_total:=v_current_finance.total_to_receive;
    v_due:=v_current_finance.due_now;
    v_expected_amount:=v_current_finance.expected_not_due;
    v_conditional:=v_current_finance.future_conditional;
    v_currency:=upper(btrim(v_current_finance.obligation_currency::text));
    v_contract_currency:=upper(btrim(coalesce(v_current_finance.contractual_payment_currency::text,v_currency)));
    v_finance_status:=v_current_finance.finance_status;
    v_documentary_status:=v_current_finance.documentary_status;

    if v_event_type='DEAL_FINANCIAL_OBLIGATION_CONFIRMED' then
      if jsonb_typeof(v_payload->'total_to_receive')<>'number' then return jsonb_build_object('accepted',false,'reason_code','TOTAL_TO_RECEIVE_REQUIRED','action_class','FINANCE_ACTION_REQUIRED'); end if;
      v_total:=(v_payload->>'total_to_receive')::numeric;
      v_currency:=upper(coalesce(v_payload->>'currency',''));
      v_contract_currency:=upper(coalesce(v_payload->>'contractual_payment_currency',v_currency));
      v_finance_status:=coalesce(nullif(upper(v_payload->>'finance_status'),''),v_finance_status);
      if v_currency!~'^[A-Z]{3}$' or v_contract_currency!~'^[A-Z]{3}$' or v_total<0 then return jsonb_build_object('accepted',false,'reason_code','OBLIGATION_PAYLOAD_INVALID','action_class','FINANCE_ACTION_REQUIRED'); end if;
      if v_currency<>upper(btrim(v_current_finance.obligation_currency::text)) and (v_due<>0 or v_expected_amount<>0 or v_conditional<>0) then
        return jsonb_build_object('accepted',false,'reason_code','SCHEDULE_RECONFIRM_REQUIRED_FOR_CURRENCY_CHANGE','action_class','FINANCE_ACTION_REQUIRED');
      end if;
    elsif v_event_type in ('DEAL_PAYMENT_SCHEDULE_CONFIRMED','PAYMENT_TRIGGER_CONFIRMED') then
      if jsonb_typeof(v_payload->'due_now')<>'number' or jsonb_typeof(v_payload->'expected_not_due')<>'number' or jsonb_typeof(v_payload->'future_conditional')<>'number' then return jsonb_build_object('accepted',false,'reason_code','PAYMENT_SCHEDULE_REQUIRED','action_class','FINANCE_ACTION_REQUIRED'); end if;
      v_due:=(v_payload->>'due_now')::numeric;
      v_expected_amount:=(v_payload->>'expected_not_due')::numeric;
      v_conditional:=(v_payload->>'future_conditional')::numeric;
      v_finance_status:=coalesce(nullif(upper(v_payload->>'finance_status'),''),v_finance_status);
    elsif v_event_type='DOCUMENTARY_STATUS_CONFIRMED' then
      v_documentary_status:=upper(coalesce(v_payload->>'documentary_status',''));
      if v_documentary_status not in ('CONFIRMED','TO_VERIFY','NOT_APPLICABLE') then return jsonb_build_object('accepted',false,'reason_code','DOCUMENTARY_STATUS_INVALID','action_class','FINANCE_ACTION_REQUIRED'); end if;
    end if;
    if v_total<0 or v_due<0 or v_expected_amount<0 or v_conditional<0 or v_due+v_expected_amount+v_conditional>v_total then
      return jsonb_build_object('accepted',false,'reason_code','FINANCE_BUCKET_INTEGRITY_ERROR','action_class','FINANCE_ACTION_REQUIRED');
    end if;

    v_new_authority:=gen_random_uuid();
    insert into portal_private.deal_finance_authority_v7(
      id,deal_key,total_to_receive,due_now,expected_not_due,future_conditional,obligation_currency,contractual_payment_currency,mixed_inbound_accounting_currency,
      finance_status,documentary_status,authority_state,lifecycle_state,effective_at,supersedes_id,supersedes_authority_refs,source_version,source_timestamp,source_refs,source_locked,
      actor_id,actor_role,correlation_id,idempotency_key
    ) values(
      v_new_authority,v_deal.id,v_total,v_due,v_expected_amount,v_conditional,v_currency::char(3),v_contract_currency::char(3),v_current_finance.mixed_inbound_accounting_currency,
      v_finance_status,v_documentary_status,'AUTHORITATIVE','CURRENT',v_effective_at,v_current_finance.id,
      jsonb_build_array(jsonb_build_object('source_type','FINANCE_AUTHORITY','source_id',v_current_finance.id::text)),v_source_version,v_source_timestamp,v_source_refs,true,
      v_actor_id,v_actor_role,v_correlation,v_idem
    );
    v_result:=jsonb_build_object('accepted',true,'event_type',v_event_type,'deal_id',v_deal_id,'authority_id',v_new_authority,'supersedes_id',v_current_finance.id,'projection_refresh_required',true);

  elsif v_event_type='CLIENT_PAYMENT_CONFIRMED' then
    if v_deal_id is null or v_payment_id is null then return jsonb_build_object('accepted',false,'reason_code','DEAL_AND_PAYMENT_ID_REQUIRED','action_class','FINANCE_ACTION_REQUIRED'); end if;
    if v_payment_key is not null then return jsonb_build_object('accepted',false,'reason_code','PAYMENT_ID_ALREADY_EXISTS','action_class','FINANCE_ACTION_REQUIRED','payment_id',v_payment_id); end if;
    if jsonb_typeof(v_payload->'amount')<>'number' then return jsonb_build_object('accepted',false,'reason_code','PAYMENT_AMOUNT_REQUIRED','action_class','FINANCE_ACTION_REQUIRED'); end if;
    v_amount:=(v_payload->>'amount')::numeric; v_payment_currency:=upper(coalesce(v_payload->>'currency','')); v_bank_reference:=nullif(btrim(coalesce(v_payload->>'bank_transaction_reference','')),''); v_counterparty:=nullif(btrim(coalesce(v_payload->>'counterparty_name','')),'');
    if v_amount<=0 or v_payment_currency!~'^[A-Z]{3}$' or v_bank_reference is null then return jsonb_build_object('accepted',false,'reason_code','CLIENT_PAYMENT_PAYLOAD_INVALID','action_class','FINANCE_ACTION_REQUIRED'); end if;
    if to_regprocedure('portal_private.resolve_deal_resource_state(uuid)') is not null and exists(select 1 from portal_private.resolve_deal_resource_state(v_deal.id) r where coalesce(r.resource_status,'RESOURCE_PENDING')<>'RESOURCE_CONFIRMED') then
      return jsonb_build_object('accepted',false,'reason_code','RESOURCE_CONFIRMATION_REQUIRED_BEFORE_PAYMENT','action_class','FINANCE_ACTION_REQUIRED');
    end if;
    v_new_payment:=gen_random_uuid(); v_new_allocation:=gen_random_uuid();
    insert into portal_private.payments(id,payment_id,bank_transaction_reference,bank_fact_status,payment_at,amount,currency,payer_name,beneficiary_name,original_payment_purpose,finance_status,accounting_closure_status,source_system,source_version,source_timestamp,authority_state,lifecycle_state,payment_direction,payment_kind,counterparty_name,counterparty_role,bank_account_reference,bank_statement_date,bank_statement_line_fingerprint,finance_verification_status,finance_verified_at,finance_verification_note,fx_equivalent_amount,fx_equivalent_currency,fx_rate,fx_source_reference,deal_allocation_applicability,allocation_review_status,candidate_deal_ids)
    values(v_new_payment,v_payment_id,v_bank_reference,'BANK_CONFIRMED',v_effective_at,v_amount,v_payment_currency::char(3),v_counterparty,nullif(v_payload->>'beneficiary_name',''),nullif(v_payload->>'payment_purpose',''),'PAID','OPEN','FINANCE_AI_V7',v_source_version,v_source_timestamp,'CONFIRMED','ACTIVE','INCOMING','CLIENT_PAYMENT',v_counterparty,'CLIENT',nullif(v_payload->>'bank_account_reference',''),case when nullif(v_payload->>'bank_statement_date','') is null then null else (v_payload->>'bank_statement_date')::date end,nullif(v_payload->>'bank_statement_line_fingerprint',''),'VERIFIED',v_effective_at,'AI-FINANCE source-locked confirmation',null,null,null,null,'DEAL_ALLOCATABLE','VERIFIED',array[v_deal_id]);
    insert into portal_private.payment_allocations(id,payment_key,client_key,contract_key,deal_key,allocated_amount,allocation_status,finance_status,accounting_closure_status,allocation_reference,allocated_at,allocated_by,source_system,source_version,source_timestamp,authority_state,lifecycle_state)
    values(v_new_allocation,v_new_payment,v_deal.client_key,v_deal.contract_key,v_deal.id,v_amount,'VERIFIED','PAID','OPEN','FINANCE_EVENT:'||v_idem,v_effective_at,null,'FINANCE_AI_V7',v_source_version,v_source_timestamp,'CONFIRMED','ACTIVE');
    v_payment_key:=v_new_payment;
    v_result:=jsonb_build_object('accepted',true,'event_type',v_event_type,'deal_id',v_deal_id,'payment_id',v_payment_id,'payment_key',v_new_payment,'allocation_id',v_new_allocation,'projection_refresh_required',true);

  elsif v_event_type='OUTGOING_PAYMENT_CONFIRMED' then
    if v_payment_id is null then return jsonb_build_object('accepted',false,'reason_code','PAYMENT_ID_REQUIRED','action_class','FINANCE_ACTION_REQUIRED'); end if;
    if v_payment_key is not null then return jsonb_build_object('accepted',false,'reason_code','PAYMENT_ID_ALREADY_EXISTS','action_class','FINANCE_ACTION_REQUIRED','payment_id',v_payment_id); end if;
    if jsonb_typeof(v_payload->'amount')<>'number' then return jsonb_build_object('accepted',false,'reason_code','PAYMENT_AMOUNT_REQUIRED','action_class','FINANCE_ACTION_REQUIRED'); end if;
    v_amount:=(v_payload->>'amount')::numeric; v_payment_currency:=upper(coalesce(v_payload->>'currency','')); v_payment_kind:=upper(coalesce(v_payload->>'payment_kind','COUNTERPARTY_PAYMENT')); v_bank_reference:=nullif(btrim(coalesce(v_payload->>'bank_transaction_reference','')),''); v_counterparty:=nullif(btrim(coalesce(v_payload->>'beneficiary','')),''); v_attribution_mode:=upper(coalesce(v_payload->>'attribution_mode',''));
    if v_amount<=0 or v_payment_currency!~'^[A-Z]{3}$' or v_bank_reference is null or v_payment_kind not in ('COUNTERPARTY_PAYMENT','BANK_FEE','OTHER','INTERNAL_TRANSFER') or v_attribution_mode not in ('EXACT','SCOPE_ONLY') then return jsonb_build_object('accepted',false,'reason_code','OUTGOING_PAYMENT_PAYLOAD_INVALID','action_class','FINANCE_ACTION_REQUIRED'); end if;
    if v_attribution_mode='EXACT' then
      if jsonb_typeof(v_payload->'lines')<>'array' or jsonb_array_length(v_payload->'lines')=0 then return jsonb_build_object('accepted',false,'reason_code','EXACT_ALLOCATION_REQUIRED','action_class','FINANCE_ACTION_REQUIRED'); end if;
      select coalesce(jsonb_agg(jsonb_build_object('deal_key',d.id::text,'amount',(x->>'amount')::numeric,'currency',v_payment_currency,'amount_status','EXACT','source_refs',v_source_refs) order by x->>'deal_id'),'[]'::jsonb),coalesce(array_agg(d.id order by x->>'deal_id'),'{}'::uuid[]),count(*),coalesce(sum((x->>'amount')::numeric),0)
        into v_lines,v_scope,v_line_count,v_line_sum from jsonb_array_elements(v_payload->'lines') x join portal_private.deals d on d.deal_id=x->>'deal_id' and d.lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum;
      if v_line_count<>jsonb_array_length(v_payload->'lines') or v_line_sum<>v_amount then return jsonb_build_object('accepted',false,'reason_code','EXACT_ALLOCATION_INVALID','action_class','FINANCE_ACTION_REQUIRED'); end if;
    else
      if jsonb_typeof(v_payload->'scope_deal_ids')<>'array' or jsonb_array_length(v_payload->'scope_deal_ids')=0 then return jsonb_build_object('accepted',false,'reason_code','KNOWN_SCOPE_REQUIRED','action_class','FINANCE_ACTION_REQUIRED'); end if;
      select coalesce(array_agg(d.id order by j.value),'{}'::uuid[]),count(*) into v_scope,v_scope_count from jsonb_array_elements_text(v_payload->'scope_deal_ids') j(value) join portal_private.deals d on d.deal_id=j.value and d.lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum;
      if v_scope_count<>jsonb_array_length(v_payload->'scope_deal_ids') then return jsonb_build_object('accepted',false,'reason_code','KNOWN_SCOPE_DEAL_NOT_FOUND','action_class','FINANCE_ACTION_REQUIRED'); end if;
    end if;
    v_new_payment:=gen_random_uuid(); v_new_attr:=gen_random_uuid();
    insert into portal_private.payments(id,payment_id,bank_transaction_reference,bank_fact_status,payment_at,amount,currency,payer_name,beneficiary_name,original_payment_purpose,finance_status,accounting_closure_status,source_system,source_version,source_timestamp,authority_state,lifecycle_state,payment_direction,payment_kind,counterparty_name,counterparty_role,bank_account_reference,bank_statement_date,bank_statement_line_fingerprint,finance_verification_status,finance_verified_at,finance_verification_note,fx_equivalent_amount,fx_equivalent_currency,fx_rate,fx_source_reference,deal_allocation_applicability,allocation_review_status,candidate_deal_ids)
    values(v_new_payment,v_payment_id,v_bank_reference,'BANK_CONFIRMED',v_effective_at,v_amount,v_payment_currency::char(3),null,v_counterparty,nullif(v_payload->>'payment_purpose',''),'PAID','OPEN','FINANCE_AI_V7',v_source_version,v_source_timestamp,'CONFIRMED','ACTIVE','OUTGOING',v_payment_kind::portal_private.payment_kind_enum,v_counterparty,'COUNTERPARTY',nullif(v_payload->>'bank_account_reference',''),case when nullif(v_payload->>'bank_statement_date','') is null then null else (v_payload->>'bank_statement_date')::date end,nullif(v_payload->>'bank_statement_line_fingerprint',''),'VERIFIED',v_effective_at,'AI-FINANCE source-locked confirmation',null,null,null,null,'DEAL_ALLOCATABLE',(case when v_attribution_mode='EXACT' then 'VERIFIED' else 'TO_VERIFY' end)::portal_private.allocation_review_state_enum,array(select d.deal_id from portal_private.deals d where d.id=any(v_scope) order by d.deal_id));
    insert into portal_private.payment_business_attributions_v7(id,payment_key,classification,attribution_mode,decision_type,authority_kind,authority_source_ref,business_scope_refs,scope_deal_keys,lines_snapshot,materialization_status,authority_state,lifecycle_state,effective_at,supersedes_authority_refs,source_version,source_timestamp,source_refs,source_locked,actor_id,actor_role,idempotency_key,correlation_id)
    values(v_new_attr,v_new_payment,case when v_attribution_mode='EXACT' and cardinality(v_scope)>1 then 'KNOWN_MULTI_DEAL_EXACT_SPLIT' when v_attribution_mode='EXACT' then 'RESOLVED' else 'SHARED_DEAL_SCOPE_SPLIT_TO_VERIFY' end,v_attribution_mode,null,'FINANCE_AI','FINANCE_EVENT:'||v_idem,array['FINANCE_EVENT:'||v_idem],v_scope,v_lines,'MATERIALIZED','AUTHORITATIVE','CURRENT',v_effective_at,'[]'::jsonb,v_source_version,v_source_timestamp,v_source_refs,true,v_actor_id,v_actor_role,v_idem,v_correlation);
    v_payment_key:=v_new_payment;
    v_result:=jsonb_build_object('accepted',true,'event_type',v_event_type,'payment_id',v_payment_id,'payment_key',v_new_payment,'attribution_id',v_new_attr,'attribution_mode',v_attribution_mode,'projection_refresh_required',true);

  elsif v_event_type='OUTGOING_PAYMENT_DEAL_ALLOCATION_CONFIRMED' then
    if v_payment_key is null then return jsonb_build_object('accepted',false,'reason_code','PAYMENT_NOT_FOUND','action_class','FINANCE_ACTION_REQUIRED'); end if;
    if upper(v_payment.payment_direction::text)<>'OUTGOING' then return jsonb_build_object('accepted',false,'reason_code','OUTGOING_PAYMENT_REQUIRED','action_class','FINANCE_ACTION_REQUIRED'); end if;
    select count(*) into v_current_attr_count from portal_private.payment_business_attributions_v7 a where a.payment_key=v_payment_key and a.source_locked=true and upper(a.authority_state) not in ('SUPERSEDED','REJECTED','REVERSED','INVALID','INACTIVE') and upper(a.lifecycle_state) not in ('SUPERSEDED','REJECTED','REVERSED','ARCHIVED','INACTIVE') and not exists(select 1 from portal_private.payment_business_attributions_v7 n where n.supersedes_id=a.id and n.source_locked=true and upper(n.authority_state) not in ('SUPERSEDED','REJECTED','REVERSED','INVALID','INACTIVE') and upper(n.lifecycle_state) not in ('SUPERSEDED','REJECTED','REVERSED','ARCHIVED','INACTIVE'));
    if v_current_attr_count>1 then return jsonb_build_object('accepted',false,'reason_code','PAYMENT_ATTRIBUTION_CONFLICT','action_class','FINANCE_ACTION_REQUIRED'); end if;
    if v_current_attr_count=1 then
      select * into v_current_attr from portal_private.payment_business_attributions_v7 a where a.payment_key=v_payment_key and a.source_locked=true and upper(a.authority_state) not in ('SUPERSEDED','REJECTED','REVERSED','INVALID','INACTIVE') and upper(a.lifecycle_state) not in ('SUPERSEDED','REJECTED','REVERSED','ARCHIVED','INACTIVE') and not exists(select 1 from portal_private.payment_business_attributions_v7 n where n.supersedes_id=a.id and n.source_locked=true and upper(n.authority_state) not in ('SUPERSEDED','REJECTED','REVERSED','INVALID','INACTIVE') and upper(n.lifecycle_state) not in ('SUPERSEDED','REJECTED','REVERSED','ARCHIVED','INACTIVE')) limit 1;
      if v_expected is null or v_expected<>v_current_attr.id then return jsonb_build_object('accepted',false,'reason_code','STALE_AUTHORITY','action_class','FINANCE_ACTION_REQUIRED','current_authority_id',v_current_attr.id); end if;
    elsif v_expected is not null then return jsonb_build_object('accepted',false,'reason_code','STALE_AUTHORITY','action_class','FINANCE_ACTION_REQUIRED','current_authority_id',null); end if;
    v_amount:=v_payment.amount; v_payment_currency:=upper(btrim(v_payment.currency::text)); v_attribution_mode:=upper(coalesce(v_payload->>'attribution_mode',''));
    if v_attribution_mode='EXACT' then
      if jsonb_typeof(v_payload->'lines')<>'array' or jsonb_array_length(v_payload->'lines')=0 then return jsonb_build_object('accepted',false,'reason_code','EXACT_ALLOCATION_REQUIRED','action_class','FINANCE_ACTION_REQUIRED'); end if;
      select coalesce(jsonb_agg(jsonb_build_object('deal_key',d.id::text,'amount',(x->>'amount')::numeric,'currency',v_payment_currency,'amount_status','EXACT','source_refs',v_source_refs) order by x->>'deal_id'),'[]'::jsonb),coalesce(array_agg(d.id order by x->>'deal_id'),'{}'::uuid[]),count(*),coalesce(sum((x->>'amount')::numeric),0) into v_lines,v_scope,v_line_count,v_line_sum from jsonb_array_elements(v_payload->'lines') x join portal_private.deals d on d.deal_id=x->>'deal_id' and d.lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum;
      if v_line_count<>jsonb_array_length(v_payload->'lines') or v_line_sum<>v_amount then return jsonb_build_object('accepted',false,'reason_code','EXACT_ALLOCATION_INVALID','action_class','FINANCE_ACTION_REQUIRED'); end if;
    elsif v_attribution_mode='SCOPE_ONLY' then
      if jsonb_typeof(v_payload->'scope_deal_ids')<>'array' or jsonb_array_length(v_payload->'scope_deal_ids')=0 then return jsonb_build_object('accepted',false,'reason_code','KNOWN_SCOPE_REQUIRED','action_class','FINANCE_ACTION_REQUIRED'); end if;
      select coalesce(array_agg(d.id order by j.value),'{}'::uuid[]),count(*) into v_scope,v_scope_count from jsonb_array_elements_text(v_payload->'scope_deal_ids') j(value) join portal_private.deals d on d.deal_id=j.value and d.lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum;
      if v_scope_count<>jsonb_array_length(v_payload->'scope_deal_ids') then return jsonb_build_object('accepted',false,'reason_code','KNOWN_SCOPE_DEAL_NOT_FOUND','action_class','FINANCE_ACTION_REQUIRED'); end if;
    else return jsonb_build_object('accepted',false,'reason_code','ATTRIBUTION_MODE_INVALID','action_class','FINANCE_ACTION_REQUIRED'); end if;
    v_new_attr:=gen_random_uuid();
    insert into portal_private.payment_business_attributions_v7(id,payment_key,classification,attribution_mode,decision_type,authority_kind,authority_source_ref,business_scope_refs,scope_deal_keys,lines_snapshot,materialization_status,authority_state,lifecycle_state,effective_at,supersedes_id,supersedes_authority_refs,source_version,source_timestamp,source_refs,source_locked,actor_id,actor_role,idempotency_key,correlation_id)
    values(v_new_attr,v_payment_key,case when v_attribution_mode='EXACT' and cardinality(v_scope)>1 then 'KNOWN_MULTI_DEAL_EXACT_SPLIT' when v_attribution_mode='EXACT' then 'RESOLVED' else 'SHARED_DEAL_SCOPE_SPLIT_TO_VERIFY' end,v_attribution_mode,null,'FINANCE_AI','FINANCE_EVENT:'||v_idem,array['FINANCE_EVENT:'||v_idem],v_scope,v_lines,'MATERIALIZED','AUTHORITATIVE','CURRENT',v_effective_at,case when v_current_attr_count=1 then v_current_attr.id else null end,case when v_current_attr_count=1 then jsonb_build_array(jsonb_build_object('source_type','PAYMENT_ATTRIBUTION','source_id',v_current_attr.id::text)) else '[]'::jsonb end,v_source_version,v_source_timestamp,v_source_refs,true,v_actor_id,v_actor_role,v_idem,v_correlation);
    v_result:=jsonb_build_object('accepted',true,'event_type',v_event_type,'payment_id',v_payment_id,'payment_key',v_payment_key,'attribution_id',v_new_attr,'supersedes_id',case when v_current_attr_count=1 then v_current_attr.id else null end,'projection_refresh_required',true);

  elsif v_event_type='PAYMENT_RESOURCE_CHAIN_CONFIRMED' then
    if v_payment_key is null or v_deal_id is null then return jsonb_build_object('accepted',false,'reason_code','PAYMENT_AND_DEAL_REQUIRED','action_class','FINANCE_ACTION_REQUIRED'); end if;
    if upper(v_payment.payment_direction::text)<>'OUTGOING' then return jsonb_build_object('accepted',false,'reason_code','OUTGOING_PAYMENT_REQUIRED','action_class','FINANCE_ACTION_REQUIRED'); end if;
    select count(*) into v_current_attr_count from portal_private.payment_business_attributions_v7 a where a.payment_key=v_payment_key and a.source_locked=true and a.attribution_mode='EXACT' and upper(a.authority_state) not in ('SUPERSEDED','REJECTED','REVERSED','INVALID','INACTIVE') and upper(a.lifecycle_state) not in ('SUPERSEDED','REJECTED','REVERSED','ARCHIVED','INACTIVE') and not exists(select 1 from portal_private.payment_business_attributions_v7 n where n.supersedes_id=a.id and n.source_locked=true and upper(n.authority_state) not in ('SUPERSEDED','REJECTED','REVERSED','INVALID','INACTIVE') and upper(n.lifecycle_state) not in ('SUPERSEDED','REJECTED','REVERSED','ARCHIVED','INACTIVE'));
    if v_current_attr_count<>1 then return jsonb_build_object('accepted',false,'reason_code','EXACT_PAYMENT_ATTRIBUTION_REQUIRED','action_class','FINANCE_ACTION_REQUIRED'); end if;
    select * into v_current_attr from portal_private.payment_business_attributions_v7 a where a.payment_key=v_payment_key and a.source_locked=true and a.attribution_mode='EXACT' and upper(a.authority_state) not in ('SUPERSEDED','REJECTED','REVERSED','INVALID','INACTIVE') and upper(a.lifecycle_state) not in ('SUPERSEDED','REJECTED','REVERSED','ARCHIVED','INACTIVE') and not exists(select 1 from portal_private.payment_business_attributions_v7 n where n.supersedes_id=a.id and n.source_locked=true and upper(n.authority_state) not in ('SUPERSEDED','REJECTED','REVERSED','INVALID','INACTIVE') and upper(n.lifecycle_state) not in ('SUPERSEDED','REJECTED','REVERSED','ARCHIVED','INACTIVE')) limit 1;
    select (x->>'amount')::numeric into v_line_amount from jsonb_array_elements(v_current_attr.lines_snapshot)x where (x->>'deal_key')::uuid=v_deal.id limit 1;
    if v_line_amount is null then return jsonb_build_object('accepted',false,'reason_code','PAYMENT_DEAL_LINE_REQUIRED','action_class','FINANCE_ACTION_REQUIRED'); end if;
    select count(*) into v_current_finance_count from portal_private.deal_finance_authority_v7 a where a.deal_key=v_deal.id and a.source_locked=true and upper(a.authority_state) not in ('SUPERSEDED','REJECTED','REVERSED','INVALID','INACTIVE') and upper(a.lifecycle_state) not in ('SUPERSEDED','REJECTED','REVERSED','ARCHIVED','INACTIVE') and not exists(select 1 from portal_private.deal_finance_authority_v7 n where n.supersedes_id=a.id and n.source_locked=true and upper(n.authority_state) not in ('SUPERSEDED','REJECTED','REVERSED','INVALID','INACTIVE') and upper(n.lifecycle_state) not in ('SUPERSEDED','REJECTED','REVERSED','ARCHIVED','INACTIVE'));
    if v_current_finance_count<>1 then return jsonb_build_object('accepted',false,'reason_code','CURRENT_FINANCE_AUTHORITY_REQUIRED','action_class','FINANCE_ACTION_REQUIRED'); end if;
    select * into v_current_finance from portal_private.deal_finance_authority_v7 a where a.deal_key=v_deal.id and a.source_locked=true and upper(a.authority_state) not in ('SUPERSEDED','REJECTED','REVERSED','INVALID','INACTIVE') and upper(a.lifecycle_state) not in ('SUPERSEDED','REJECTED','REVERSED','ARCHIVED','INACTIVE') and not exists(select 1 from portal_private.deal_finance_authority_v7 n where n.supersedes_id=a.id and n.source_locked=true and upper(n.authority_state) not in ('SUPERSEDED','REJECTED','REVERSED','INVALID','INACTIVE') and upper(n.lifecycle_state) not in ('SUPERSEDED','REJECTED','REVERSED','ARCHIVED','INACTIVE')) limit 1;
    if jsonb_typeof(v_payload->'native_amount')<>'number' or jsonb_typeof(v_payload->'accounting_amount')<>'number' then return jsonb_build_object('accepted',false,'reason_code','RESOURCE_CHAIN_AMOUNTS_REQUIRED','action_class','FINANCE_ACTION_REQUIRED'); end if;
    v_native_amount:=(v_payload->>'native_amount')::numeric; v_payment_currency:=upper(coalesce(v_payload->>'native_currency','')); v_accounting_amount:=(v_payload->>'accounting_amount')::numeric; v_accounting_currency:=upper(coalesce(v_payload->>'accounting_currency','')); v_basis:=upper(btrim(coalesce(v_payload->>'conversion_source_basis','')));
    if v_native_amount<>v_line_amount or v_payment_currency<>upper(btrim(v_payment.currency::text)) or v_accounting_currency<>upper(btrim(v_current_finance.obligation_currency::text)) or v_accounting_amount<=0 or v_basis='' then return jsonb_build_object('accepted',false,'reason_code','RESOURCE_CHAIN_SCOPE_MISMATCH','action_class','FINANCE_ACTION_REQUIRED'); end if;
    if v_basis like '%CBR%' or v_basis like '%MARKET%' or v_basis like '%CONTRACTUAL_FX%' or v_basis like '%APPROX%' then return jsonb_build_object('accepted',false,'reason_code','SYNTHETIC_FX_FORBIDDEN','action_class','FINANCE_ACTION_REQUIRED'); end if;
    select count(*) into v_current_chain_count from portal_private.payment_resource_chains_v7 a where a.payment_key=v_payment_key and a.deal_key=v_deal.id and a.source_locked=true and not exists(select 1 from portal_private.payment_resource_chains_v7 n where n.supersedes_id=a.id and n.source_locked=true);
    if v_current_chain_count>1 then return jsonb_build_object('accepted',false,'reason_code','RESOURCE_CHAIN_AUTHORITY_CONFLICT','action_class','FINANCE_ACTION_REQUIRED'); end if;
    if v_current_chain_count=1 then select * into v_current_chain from portal_private.payment_resource_chains_v7 a where a.payment_key=v_payment_key and a.deal_key=v_deal.id and a.source_locked=true and not exists(select 1 from portal_private.payment_resource_chains_v7 n where n.supersedes_id=a.id and n.source_locked=true) limit 1; if v_expected is null or v_expected<>v_current_chain.id then return jsonb_build_object('accepted',false,'reason_code','STALE_AUTHORITY','action_class','FINANCE_ACTION_REQUIRED','current_authority_id',v_current_chain.id); end if; elsif v_expected is not null then return jsonb_build_object('accepted',false,'reason_code','STALE_AUTHORITY','action_class','FINANCE_ACTION_REQUIRED','current_authority_id',null); end if;
    v_new_chain:=gen_random_uuid();
    insert into portal_private.payment_resource_chains_v7(id,payment_key,deal_key,native_amount,native_currency,accounting_amount,accounting_currency,conversion_source_basis,source_locked,authority_state,lifecycle_state,effective_at,supersedes_id,supersedes_authority_refs,source_refs,source_version,source_timestamp,actor_id,actor_role,correlation_id,idempotency_key)
    values(v_new_chain,v_payment_key,v_deal.id,v_native_amount,v_payment_currency::char(3),v_accounting_amount,v_accounting_currency::char(3),v_basis,true,'AUTHORITATIVE','CURRENT',v_effective_at,case when v_current_chain_count=1 then v_current_chain.id else null end,case when v_current_chain_count=1 then jsonb_build_array(jsonb_build_object('source_type','RESOURCE_CHAIN','source_id',v_current_chain.id::text)) else '[]'::jsonb end,v_source_refs,v_source_version,v_source_timestamp,v_actor_id,v_actor_role,v_correlation,v_idem);
    v_result:=jsonb_build_object('accepted',true,'event_type',v_event_type,'deal_id',v_deal_id,'payment_id',v_payment_id,'resource_chain_id',v_new_chain,'supersedes_id',case when v_current_chain_count=1 then v_current_chain.id else null end,'projection_refresh_required',true);
  end if;

  if v_result is null then return jsonb_build_object('accepted',false,'reason_code','FINANCE_EVENT_NOT_MATERIALIZED','action_class','TECHNICAL_MATERIALIZATION_REQUIRED'); end if;
  insert into portal_private.finance_events_v7(event_type,event_identity,deal_key,payment_key,actor_id,actor_role,correlation_id,idempotency_key,payload_hash,expected_current_authority_id,source_refs,source_version,source_timestamp,effective_at,request_snapshot,result_snapshot)
  values(v_event_type,coalesce(v_payment_id,v_deal_id,v_event_type),case when v_deal_id is null then null else v_deal.id end,v_payment_key,v_actor_id,v_actor_role,v_correlation,v_idem,v_payload_hash,v_expected,v_source_refs,v_source_version,v_source_timestamp,v_effective_at,p_event,v_result);
  return v_result||jsonb_build_object('idempotent_replay',false);
end
$function$;
ALTER TABLE portal_private.finance_events_v7 DROP CONSTRAINT finance_events_v7_event_type_check, ADD CONSTRAINT finance_events_v7_event_type_check CHECK ((event_type = ANY (ARRAY['CLIENT_PAYMENT_CONFIRMED'::text, 'DEAL_FINANCIAL_OBLIGATION_CONFIRMED'::text, 'DEAL_PAYMENT_SCHEDULE_CONFIRMED'::text, 'PAYMENT_TRIGGER_CONFIRMED'::text, 'OUTGOING_PAYMENT_CONFIRMED'::text, 'OUTGOING_PAYMENT_DEAL_ALLOCATION_CONFIRMED'::text, 'PAYMENT_RESOURCE_CHAIN_CONFIRMED'::text, 'DOCUMENTARY_STATUS_CONFIRMED'::text, 'DEAL_EXECUTION_STATE_CONFIRMED'::text, 'OWNER_CONFIRMED_RECEIPT_MATERIALIZED'::text, 'OWNER_CONFIRMED_RECEIPT_BANK_RECONCILED'::text, 'DEAL_FINANCE_CANONICAL_STATE_MATERIALIZED'::text])));
DROP INDEX IF EXISTS portal_private.finance_events_v7_outgoing_bank_reversal_payment_uq;
DROP INDEX IF EXISTS portal_private.finance_events_v7_outgoing_bank_reversal_source_uq;
DROP FUNCTION portal_private.persist_outgoing_payment_bank_reversal_v7(jsonb,jsonb);
DROP FUNCTION portal_private.finance_outgoing_bank_reversal_preflight_v7(jsonb);
