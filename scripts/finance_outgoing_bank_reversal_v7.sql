-- Source-locked Finance bank reversal. Technical migration only; no event is submitted by deployment.

-- Read-only validation of a full source-locked outgoing principal return.
CREATE OR REPLACE FUNCTION portal_private.finance_outgoing_bank_reversal_preflight_v7(p_event jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path TO pg_catalog,portal_private AS $fn$
DECLARE
 p portal_private.payments%rowtype;
 o portal_private.finance_cash_operations_effective_v1%rowtype;
 r portal_private.finance_cash_operations_effective_v1%rowtype;
 pair portal_private.finance_cash_reversal_pairs_v1%rowtype;
 pl jsonb:=p_event->'payload';
 refs jsonb:=p_event->'source_refs';
 original_fp text:=pl->>'original_operation_fingerprint';
 return_fp text:=pl->>'reversal_operation_fingerprint';
 source_time timestamptz; effective_time timestamptz; statement_time timestamptz;
 statement_sha text; pair_count integer; allocation_count integer; allocated numeric;
 affected_deals jsonb;
BEGIN
 IF jsonb_typeof(p_event) IS DISTINCT FROM 'object' OR p_event->>'event_type' IS DISTINCT FROM 'OUTGOING_PAYMENT_BANK_REVERSAL_CONFIRMED'
 OR jsonb_typeof(pl) IS DISTINCT FROM 'object' OR jsonb_typeof(refs) IS DISTINCT FROM 'array'
 OR jsonb_typeof(pl->'amount') IS DISTINCT FROM 'number'
 OR coalesce(original_fp,'') !~ '^[0-9a-f]{64}$' OR coalesce(return_fp,'') !~ '^[0-9a-f]{64}$'
 OR original_fp=return_fp OR coalesce(pl->>'currency','') !~ '^[A-Z]{3}$'
 OR coalesce(p_event->>'payment_id','')='' OR coalesce(pl->>'original_bank_document_number','')=''
 OR coalesce(pl->>'reversal_bank_document_number','')='' THEN
  RETURN jsonb_build_object('accepted',false,'reason_code','BANK_REVERSAL_PAYLOAD_INVALID'); END IF;
 BEGIN source_time:=(p_event->>'source_timestamp')::timestamptz; effective_time:=(p_event->>'effective_at')::timestamptz;
 EXCEPTION WHEN others THEN RETURN jsonb_build_object('accepted',false,'reason_code','BANK_REVERSAL_TIMESTAMP_INVALID'); END;
 IF source_time IS NULL OR effective_time IS NULL THEN RETURN jsonb_build_object('accepted',false,'reason_code','BANK_REVERSAL_TIMESTAMP_REQUIRED'); END IF;
 SELECT * INTO p FROM portal_private.payments WHERE payment_id=p_event->>'payment_id';
 IF NOT FOUND THEN RETURN jsonb_build_object('accepted',false,'reason_code','PAYMENT_NOT_FOUND'); END IF;
 IF p.payment_direction::text IS DISTINCT FROM 'OUTGOING' OR p.payment_kind::text IS DISTINCT FROM 'COUNTERPARTY_PAYMENT'
 OR p.bank_fact_status::text IS DISTINCT FROM 'BANK_CONFIRMED' OR p.finance_verification_status::text IS DISTINCT FROM 'VERIFIED'
 OR p.finance_status::text IS DISTINCT FROM 'PAID' OR p.lifecycle_state::text IS DISTINCT FROM 'ACTIVE'
 OR p.authority_state::text IS DISTINCT FROM 'CONFIRMED' OR p.accounting_closure_status::text NOT IN ('OPEN','PENDING_RECONCILIATION')
 OR p.bank_statement_line_fingerprint IS DISTINCT FROM original_fp
 OR p.amount IS DISTINCT FROM (pl->>'amount')::numeric OR btrim(p.currency::text) IS DISTINCT FROM pl->>'currency'
 OR p.bank_transaction_reference IS DISTINCT FROM pl->>'original_bank_document_number' THEN
  RETURN jsonb_build_object('accepted',false,'reason_code','BANK_REVERSAL_ORIGINAL_NOT_ELIGIBLE'); END IF;
 SELECT count(*) INTO pair_count FROM portal_private.finance_cash_reversal_pairs_v1
 WHERE matched_original_operation_fingerprint=original_fp AND reversal_pair_status='MATCHED';
 IF pair_count<>1 THEN RETURN jsonb_build_object('accepted',false,'reason_code','BANK_REVERSAL_ORIGINAL_PAIR_NOT_UNIQUE'); END IF;
 SELECT * INTO pair FROM portal_private.finance_cash_reversal_pairs_v1
 WHERE reversal_operation_fingerprint=return_fp AND matched_original_operation_fingerprint=original_fp
 AND reversal_pair_status='MATCHED' AND candidate_count=1;
 IF NOT FOUND OR pair.bank_fee IS DISTINCT FROM false OR pair.reversal_amount IS DISTINCT FROM p.amount
 OR pair.matched_original_amount IS DISTINCT FROM p.amount OR pair.currency IS DISTINCT FROM btrim(p.currency::text)
 OR pair.reversal_bank_document_number IS DISTINCT FROM pl->>'reversal_bank_document_number'
 OR pair.matched_original_bank_document_number IS DISTINCT FROM p.bank_transaction_reference
 OR (effective_time AT TIME ZONE 'UTC')::date IS DISTINCT FROM pair.reversal_operation_date THEN
  RETURN jsonb_build_object('accepted',false,'reason_code','BANK_REVERSAL_EXACT_FULL_PAIR_REQUIRED'); END IF;
 SELECT * INTO o FROM portal_private.finance_cash_operations_effective_v1 WHERE operation_fingerprint=original_fp;
 IF NOT FOUND OR o.source_locked IS DISTINCT FROM true OR o.bank_fee IS DISTINCT FROM false
 OR o.direction IS DISTINCT FROM 'OUTGOING' OR o.operation_type IS DISTINCT FROM 'EXTERNAL_PAYMENT'
 OR o.finance_payment_id IS DISTINCT FROM p.payment_id OR o.effective_payment_status IS DISTINCT FROM 'REVERSED'
 OR o.effective_external_payment_amount IS DISTINCT FROM 0::numeric OR o.amount IS DISTINCT FROM p.amount THEN
  RETURN jsonb_build_object('accepted',false,'reason_code','BANK_REVERSAL_ORIGINAL_SOURCE_MISMATCH'); END IF;
 SELECT * INTO r FROM portal_private.finance_cash_operations_effective_v1 WHERE operation_fingerprint=return_fp;
 IF NOT FOUND OR r.source_locked IS DISTINCT FROM true OR r.bank_fee IS DISTINCT FROM false
 OR r.direction IS DISTINCT FROM 'INCOMING' OR r.operation_type IS DISTINCT FROM 'REVERSAL'
 OR r.amount IS DISTINCT FROM p.amount OR r.account_identity IS DISTINCT FROM o.account_identity
 OR r.currency IS DISTINCT FROM o.currency OR r.source_bank_name IS DISTINCT FROM o.source_bank_name
 OR r.matched_original_operation_fingerprint IS DISTINCT FROM original_fp
 OR r.source_ref IS DISTINCT FROM pair.reversal_source_ref OR o.source_ref IS DISTINCT FROM pair.matched_original_operation_ref
 THEN RETURN jsonb_build_object('accepted',false,'reason_code','BANK_REVERSAL_RETURN_SOURCE_MISMATCH'); END IF;
 SELECT s.source_checksum_sha256,s.created_at INTO statement_sha,statement_time
 FROM portal_private.finance_cash_operations_v1 x JOIN portal_private.finance_cash_statement_sources_v1 s ON s.id=x.statement_source_id
 WHERE x.id=r.id AND x.source_locked AND s.source_locked;
 IF NOT FOUND OR statement_sha IS NULL OR p_event->>'source_version' IS DISTINCT FROM 'BANK_STATEMENT_SHA256:'||statement_sha
 OR source_time IS DISTINCT FROM statement_time THEN
  RETURN jsonb_build_object('accepted',false,'reason_code','BANK_REVERSAL_STATEMENT_VERSION_MISMATCH'); END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(refs) e WHERE e->>'source_type'='BANK_OPERATION' AND e->>'source_id'=o.source_ref)
 OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(refs) e WHERE e->>'source_type'='BANK_OPERATION' AND e->>'source_id'=r.source_ref) THEN
  RETURN jsonb_build_object('accepted',false,'reason_code','BANK_REVERSAL_EXACT_SOURCE_REFS_REQUIRED'); END IF;
 -- Fresh incoming-allocation supersession uses a different immutable-ledger contract.
 -- Fail closed rather than bypassing it or a closed accounting period.
 IF EXISTS(SELECT 1 FROM portal_private.payment_allocations a WHERE a.payment_key=p.id AND a.lifecycle_state::text='ACTIVE'
 AND (a.source_system IS NULL OR a.source_system='FINANCE_SOURCE_LOCKED_RECONCILIATION'
 OR a.authority_state::text IS DISTINCT FROM 'CONFIRMED' OR a.allocation_status::text IS DISTINCT FROM 'VERIFIED'
 OR a.accounting_closure_status::text='CLOSED')) THEN
  RETURN jsonb_build_object('accepted',false,'reason_code','BANK_REVERSAL_ALLOCATION_REVIEW_REQUIRED'); END IF;
 SELECT count(*),coalesce(sum(a.allocated_amount),0) INTO allocation_count,allocated
 FROM portal_private.payment_allocations a WHERE a.payment_key=p.id AND a.lifecycle_state::text='ACTIVE';
 IF allocated>p.amount THEN RETURN jsonb_build_object('accepted',false,'reason_code','BANK_REVERSAL_ALLOCATION_OVERFLOW'); END IF;
 IF EXISTS(SELECT 1 FROM portal_private.owner_outgoing_payment_facts f WHERE f.lifecycle_state::text='ACTIVE'
 AND f.bank_fact_status::text='BANK_CONFIRMED' AND f.amount=p.amount AND btrim(f.currency::text)=btrim(p.currency::text)
 AND regexp_replace(coalesce(f.bank_document,''),'[^0-9]','','g')=regexp_replace(p.bank_transaction_reference,'[^0-9]','','g')) THEN
  RETURN jsonb_build_object('accepted',false,'reason_code','BANK_REVERSAL_LEGACY_FACT_RECONCILIATION_REQUIRED'); END IF;
 SELECT coalesce(jsonb_agg(deal_id ORDER BY deal_id),'[]'::jsonb) INTO affected_deals FROM (
 SELECT unnest(p.candidate_deal_ids) AS deal_id UNION
 SELECT d.deal_id FROM portal_private.payment_allocations a JOIN portal_private.deals d ON d.id=a.deal_key WHERE a.payment_key=p.id AND a.lifecycle_state::text='ACTIVE'
 UNION SELECT d.deal_id FROM portal_private.payment_resource_chains_v7 c JOIN portal_private.deals d ON d.id=c.deal_key WHERE c.payment_key=p.id
 ) q WHERE deal_id IS NOT NULL;
 RETURN jsonb_build_object('accepted',true,'payment_id',p.payment_id,'payment_key',p.id,'amount',p.amount,'currency',btrim(p.currency::text),
 'original_operation_fingerprint',original_fp,'reversal_operation_fingerprint',return_fp,'original_source_ref',o.source_ref,'reversal_source_ref',r.source_ref,
 'reversal_bank_document_number',r.bank_document_number,'reversal_operation_date',r.operation_date,'reversal_executed_at_local',r.executed_at_local,
 'statement_sha256',statement_sha,'source_timestamp',statement_time,'allocation_count',allocation_count,'allocated_amount',allocated,'affected_deal_ids',affected_deals);
END $fn$;
REVOKE ALL ON FUNCTION portal_private.finance_outgoing_bank_reversal_preflight_v7(jsonb) FROM PUBLIC,anon,authenticated,service_role,rona_payments_v7_reader;

CREATE OR REPLACE FUNCTION portal_private.persist_outgoing_payment_bank_reversal_v7(p_actor jsonb,p_event jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path TO pg_catalog,portal_private AS $fn$
DECLARE
 v_correlation uuid; v_manifest uuid; v_conclusion uuid; v_task text;
 v_idem text:=coalesce(p_event->>'idempotency_key',''); v_hash text:=md5(coalesce(p_event::text,''));
 existing portal_private.finance_events_v7%rowtype;
 p portal_private.payments%rowtype;
 validation jsonb; before_allocations jsonb; chain_ids jsonb; attribution_ids jsonb;
 correction_id uuid; result jsonb; updated_n integer;
 return_fp text:=p_event#>>'{payload,reversal_operation_fingerprint}';
BEGIN
 IF p_actor->>'role' IS DISTINCT FROM 'FINANCE' OR p_actor->>'identity_id' IS DISTINCT FROM 'AI-FINANCE'
 OR p_actor->>'execution_contour' IS DISTINCT FROM 'SERVER_MATERIALIZER_MANIFEST_BOUND'
 THEN RETURN jsonb_build_object('accepted',false,'reason_code','FINANCE_MANIFEST_BINDING_REQUIRED'); END IF;
 BEGIN v_correlation:=(p_actor->>'correlation_id')::uuid; v_manifest:=(p_actor->>'manifest_id')::uuid; v_conclusion:=(p_actor->>'conclusion_id')::uuid;
 EXCEPTION WHEN others THEN RETURN jsonb_build_object('accepted',false,'reason_code','FINANCE_MANIFEST_BINDING_INVALID'); END;
 v_task:=p_actor->>'source_lock_task_id';
 IF v_correlation IS NULL OR v_manifest IS NULL OR v_conclusion IS NULL OR coalesce(v_task,'')='' OR v_idem !~ '^[A-Za-z0-9][A-Za-z0-9._:/-]{7,159}$' THEN
 RETURN jsonb_build_object('accepted',false,'reason_code','FINANCE_MANIFEST_BINDING_INVALID'); END IF;
 -- The existing materializer validates the entire task, source lock and conclusion first.
 -- Bind this new mutation to its exact approved event; never accept a free-standing caller payload.
 IF NOT EXISTS(
 SELECT 1 FROM portal_private.ai_coordination_records m JOIN portal_private.ai_coordination_records c ON c.record_id=v_conclusion
 JOIN portal_private.staff_tasks t ON t.task_id=v_task
 WHERE m.record_id=v_manifest AND m.record_type='BUSINESS_CHANGE_PROPOSAL' AND m.functional_role::text='FINANCE' AND m.identity_id='AI-FINANCE'
 AND m.target_type='TASK' AND m.target_id=v_task AND m.status='PROPOSED' AND NOT m.qa_only
 AND m.payload->>'proposed_action'='PAYMENTS_V7_MATERIALIZE'
 AND m.payload#>>'{proposed_state,schema}'='PAYMENTS_V7_MATERIALIZATION_MANIFEST_V1'
 AND EXISTS(SELECT 1 FROM jsonb_array_elements(m.payload#>'{proposed_state,events}') x WHERE x->>'confirmation_status'='CONFIRMED' AND x->'event'=p_event)
 AND c.record_type='FUNCTIONAL_CONCLUSION' AND c.functional_role::text='FINANCE' AND c.identity_id='AI-FINANCE' AND NOT c.qa_only
 AND c.target_type='TASK' AND c.target_id=v_task AND c.status IN('APPROVED','APPROVED_WITH_CONDITIONS') AND c.payload->>'confirmed'='true'
 AND (c.source_refs ? v_manifest::text OR c.source_refs ? ('BUSINESS_CHANGE_PROPOSAL:'||v_manifest::text) OR c.source_refs ? ('PAYMENTS_V7_MANIFEST:'||v_manifest::text))
 AND t.assigned_functional_role::text='FINANCE' AND upper(t.authority_domain)='FINANCE'
 AND NOT EXISTS(SELECT 1 FROM portal_private.ai_coordination_records n WHERE n.supersedes_id IN(m.record_id,c.record_id))
 ) THEN RETURN jsonb_build_object('accepted',false,'reason_code','FINANCE_EXACT_APPROVED_MANIFEST_REQUIRED'); END IF;
 PERFORM pg_advisory_xact_lock(hashtext('finance-v7:AI-FINANCE:'||v_idem));
 SELECT * INTO existing FROM portal_private.finance_events_v7 WHERE actor_id='AI-FINANCE' AND idempotency_key=v_idem;
 IF FOUND THEN
  IF existing.event_type IS DISTINCT FROM 'OUTGOING_PAYMENT_BANK_REVERSAL_CONFIRMED' OR existing.payload_hash IS DISTINCT FROM v_hash THEN
   RETURN jsonb_build_object('accepted',false,'reason_code','FINANCE_EVENT_IDEMPOTENCY_CONFLICT'); END IF;
  RETURN existing.result_snapshot||jsonb_build_object('idempotent_replay',true,'finance_event_id',existing.id);
 END IF;
 IF coalesce(return_fp,'') !~ '^[0-9a-f]{64}$' THEN RETURN jsonb_build_object('accepted',false,'reason_code','BANK_REVERSAL_FINGERPRINT_INVALID'); END IF;
 PERFORM pg_advisory_xact_lock(hashtext('finance-v7:bank-return:'||return_fp));
 SELECT * INTO p FROM portal_private.payments WHERE payment_id=p_event->>'payment_id' FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('accepted',false,'reason_code','PAYMENT_NOT_FOUND'); END IF;
 SELECT * INTO existing FROM portal_private.finance_events_v7 WHERE event_type='OUTGOING_PAYMENT_BANK_REVERSAL_CONFIRMED'
 AND (payment_key=p.id OR request_snapshot#>>'{payload,reversal_operation_fingerprint}'=return_fp) LIMIT 1;
 IF FOUND THEN RETURN jsonb_build_object('accepted',false,'reason_code','BANK_REVERSAL_ALREADY_REGISTERED','finance_event_id',existing.id); END IF;
 PERFORM 1 FROM portal_private.payment_allocations WHERE payment_key=p.id FOR UPDATE;
 validation:=portal_private.finance_outgoing_bank_reversal_preflight_v7(p_event);
 IF validation->>'accepted' IS DISTINCT FROM 'true' THEN RETURN validation; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(a) ORDER BY a.id),'[]'::jsonb) INTO before_allocations
 FROM portal_private.payment_allocations a WHERE a.payment_key=p.id AND a.lifecycle_state::text='ACTIVE';
 SELECT coalesce(jsonb_agg(c.id ORDER BY c.id),'[]'::jsonb) INTO chain_ids FROM portal_private.payment_resource_chains_v7 c WHERE c.payment_key=p.id;
 SELECT coalesce(jsonb_agg(a.id ORDER BY a.id),'[]'::jsonb) INTO attribution_ids FROM portal_private.payment_business_attributions_v7 a WHERE a.payment_key=p.id;
 correction_id:=gen_random_uuid();
 -- Supersede only the original payment's verified legacy allocations. Keep all values and audit rows.
 -- Do this while the original bank state is confirmed, so existing allocation guards remain effective.
 UPDATE portal_private.payment_allocations SET lifecycle_state='SUPERSEDED'::portal_private.lifecycle_state_enum,
 authority_state='SUPERSEDED'::portal_private.authority_state_enum WHERE payment_key=p.id AND lifecycle_state::text='ACTIVE';
 GET DIAGNOSTICS updated_n=ROW_COUNT;
 IF updated_n<>jsonb_array_length(before_allocations) THEN RAISE EXCEPTION 'BANK_REVERSAL_ALLOCATION_SET_CHANGED'; END IF;
 -- Keep ACTIVE identity/fingerprint for ingestion deduplication and retain the historical PAID finance status.
 -- Current payment consumers must use bank_fact_status; projection exposes the return separately.
 UPDATE portal_private.payments SET bank_fact_status='REVERSED'::portal_private.payment_bank_state_enum
 WHERE id=p.id AND bank_fact_status::text='BANK_CONFIRMED';
 GET DIAGNOSTICS updated_n=ROW_COUNT;
 IF updated_n<>1 THEN RAISE EXCEPTION 'BANK_REVERSAL_PAYMENT_STATE_CHANGED'; END IF;
 result:=validation||jsonb_build_object('event_type','OUTGOING_PAYMENT_BANK_REVERSAL_CONFIRMED','finance_event_id',correction_id,'correction_id',correction_id,
 'bank_fact_status','REVERSED','effective_payment_amount',0,'original_gross_amount',p.amount,
 'payment_before',jsonb_build_object('bank_fact_status',p.bank_fact_status::text,'finance_status',p.finance_status::text,'authority_state',p.authority_state::text,'lifecycle_state',p.lifecycle_state::text,'amount',p.amount,'currency',btrim(p.currency::text)),
 'superseded_allocations',before_allocations,'historical_resource_chain_ids',chain_ids,'historical_attribution_ids',attribution_ids,
 'manifest_id',v_manifest,'conclusion_id',v_conclusion,'source_lock_task_id',v_task,
 'deal_finance_reconciliation_required',jsonb_array_length(validation->'affected_deal_ids')>0,'projection_refresh_required',true,'idempotent_replay',false);
 INSERT INTO portal_private.finance_events_v7(id,event_type,event_identity,deal_key,payment_key,actor_id,actor_role,correlation_id,idempotency_key,payload_hash,expected_current_authority_id,source_refs,source_version,source_timestamp,effective_at,request_snapshot,result_snapshot)
 VALUES(correction_id,'OUTGOING_PAYMENT_BANK_REVERSAL_CONFIRMED','OUTGOING_PAYMENT_BANK_REVERSAL_CONFIRMED:'||p.payment_id||':'||return_fp,NULL,p.id,'AI-FINANCE','FINANCE',v_correlation,v_idem,v_hash,NULL,p_event->'source_refs',p_event->>'source_version',(p_event->>'source_timestamp')::timestamptz,(p_event->>'effective_at')::timestamptz,p_event,result);
 RETURN result;
END $fn$;
REVOKE ALL ON FUNCTION portal_private.persist_outgoing_payment_bank_reversal_v7(jsonb,jsonb) FROM PUBLIC,anon,authenticated,service_role,rona_payments_v7_reader;

CREATE UNIQUE INDEX IF NOT EXISTS finance_events_v7_outgoing_bank_reversal_payment_uq ON portal_private.finance_events_v7(payment_key) WHERE event_type='OUTGOING_PAYMENT_BANK_REVERSAL_CONFIRMED';
CREATE UNIQUE INDEX IF NOT EXISTS finance_events_v7_outgoing_bank_reversal_source_uq ON portal_private.finance_events_v7((request_snapshot#>>'{payload,reversal_operation_fingerprint}')) WHERE event_type='OUTGOING_PAYMENT_BANK_REVERSAL_CONFIRMED';

DO $constraint$ DECLARE d text; BEGIN
 SELECT pg_get_constraintdef(oid) INTO d FROM pg_constraint WHERE conrelid='portal_private.finance_events_v7'::regclass AND conname='finance_events_v7_event_type_check';
 IF d IS NULL OR left(d,7)<>'CHECK (' OR right(d,1)<>')' THEN RAISE EXCEPTION 'FINANCE_EVENT_TYPE_CONSTRAINT_SOURCE_MISSING'; END IF;
 IF position('OUTGOING_PAYMENT_BANK_REVERSAL_CONFIRMED' in d)=0 THEN
  EXECUTE 'ALTER TABLE portal_private.finance_events_v7 DROP CONSTRAINT finance_events_v7_event_type_check, ADD CONSTRAINT finance_events_v7_event_type_check CHECK ('||substr(d,8,length(d)-8)||' OR event_type='||quote_literal('OUTGOING_PAYMENT_BANK_REVERSAL_CONFIRMED')||')';
 END IF;
END $constraint$;

DO $patch0$ DECLARE d text; old_text text:=$old$  if v_event_type<>'DEAL_EXECUTION_STATE_CONFIRMED' then$old$; new_text text:=$new$  if v_event_type='OUTGOING_PAYMENT_BANK_REVERSAL_CONFIRMED' then
    return portal_private.persist_outgoing_payment_bank_reversal_v7(p_actor,p_event);
  end if;
  if v_event_type<>'DEAL_EXECUTION_STATE_CONFIRMED' then$new$; BEGIN
 SELECT pg_get_functiondef('portal_private.persist_finance_event_v7(jsonb,jsonb)'::regprocedure) INTO d;
 IF position(new_text in d)>0 THEN RETURN; END IF;
 IF (length(d)-length(replace(d,old_text,'')))<>length(old_text) THEN RAISE EXCEPTION 'BANK_REVERSAL_SOURCE_CONTRACT_MISMATCH_0'; END IF;
 EXECUTE replace(d,old_text,new_text);
END $patch0$;

DO $patch1$ DECLARE d text; old_text text:=$old$'execution_contour','SERVER_MATERIALIZER_MANIFEST_BOUND'
  );$old$; new_text text:=$new$'execution_contour','SERVER_MATERIALIZER_MANIFEST_BOUND',
    'manifest_id',v_manifest_id,'conclusion_id',v_conclusion_id,'source_lock_task_id',v_task_id
  );$new$; BEGIN
 SELECT pg_get_functiondef('portal_private.materialize_finance_manifest_v7_pre_execution_authority(jsonb,jsonb)'::regprocedure) INTO d;
 IF position(new_text in d)>0 THEN RETURN; END IF;
 IF (length(d)-length(replace(d,old_text,'')))<>length(old_text) THEN RAISE EXCEPTION 'BANK_REVERSAL_SOURCE_CONTRACT_MISMATCH_1'; END IF;
 EXECUTE replace(d,old_text,new_text);
END $patch1$;

DO $patch2$ DECLARE d text; old_text text:=$old$    select * into v_payment from portal_private.payments where payment_id=v_payment_id and lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum limit 1;
    if found then v_payment_key:=v_payment.id; end if;$old$; new_text text:=$new$    select * into v_payment from portal_private.payments where payment_id=v_payment_id and lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum limit 1 for update;
    if found then
      v_payment_key:=v_payment.id;
      if v_payment.bank_fact_status::text='REVERSED' and v_event_type in ('OUTGOING_PAYMENT_DEAL_ALLOCATION_CONFIRMED','PAYMENT_RESOURCE_CHAIN_CONFIRMED') then
        return jsonb_build_object('accepted',false,'reason_code','PAYMENT_ALREADY_REVERSED','action_class','FINANCE_ACTION_REQUIRED');
      end if;
    end if;$new$; BEGIN
 SELECT pg_get_functiondef('portal_private.persist_finance_event_v7_pre_execution_authority(jsonb,jsonb)'::regprocedure) INTO d;
 IF position(new_text in d)>0 THEN RETURN; END IF;
 IF (length(d)-length(replace(d,old_text,'')))<>length(old_text) THEN RAISE EXCEPTION 'BANK_REVERSAL_SOURCE_CONTRACT_MISMATCH_2'; END IF;
 EXECUTE replace(d,old_text,new_text);
END $patch2$;
