\set ON_ERROR_STOP on
\ir finance-execution-authority-v2.sql
\ir bank-reversal-production-shaped-fixture.sql
\ir ../../scripts/finance_outgoing_bank_reversal_v7.sql
\ir ../../scripts/finance_outgoing_bank_reversal_v7.projections.sql

-- Synthetic bank statement with one returned principal, a repeat, four other payments and a separate fee.
INSERT INTO portal_private.finance_cash_statement_sources_v1(id,source_uid,source_ref,source_filename,source_checksum_sha256,source_set_identity,bank_name,account_identity,currency,statement_date,period_start,period_end,generated_at_local,opening_balance,closing_balance,total_credit,total_debit,source_locked,created_at)
VALUES('c1000000-0000-4000-8000-000000000001',777,'QA:STATEMENT','qa.xlsx',repeat('a',64),'QA:SET','QA BANK','QA:ACCOUNT','RUB','2026-01-31','2026-01-01','2026-01-31','2026-01-31 17:00',0,0,100,307,true,'2026-02-01T00:00:00Z');

INSERT INTO portal_private.finance_counterparty_identities_v1(canonical_counterparty_id,canonical_counterparty_name,counterparty_role,identity_authority_type,identity_authority_ref,evidence_refs,source_locked,lifecycle_state,created_at)
VALUES('QA:SUPPLIER','QA SUPPLIER','SUPPLIER','QA','QA:SUPPLIER','[]',true,'ACTIVE',now());
INSERT INTO portal_private.finance_counterparty_aliases_v1(alias_id,canonical_counterparty_id,alias_scope,raw_alias,normalized_alias,intermediary_from_raw,priority,resolution_source,evidence_refs,source_locked,lifecycle_state,created_at)
VALUES('QA:ALIAS','QA:SUPPLIER','PAYMENT_COUNTERPARTY','QA SUPPLIER','QA SUPPLIER',true,100,'QA','[]',true,'ACTIVE',now());

CREATE TEMP TABLE qa_reversal_seed(payment_id text,document_no text,operation_date date,amount numeric,fp text,kind portal_private.payment_kind_enum);
INSERT INTO qa_reversal_seed VALUES
 ('QA-REV-ORIGINAL','91101','2026-01-13',100,repeat('1',64),'COUNTERPARTY_PAYMENT'),
 ('QA-REV-REISSUE','91103','2026-01-15',100,repeat('3',64),'COUNTERPARTY_PAYMENT'),
 ('QA-REV-OTHER1','91104','2026-01-10',10,repeat('4',64),'COUNTERPARTY_PAYMENT'),
 ('QA-REV-OTHER2','91105','2026-01-11',20,repeat('5',64),'COUNTERPARTY_PAYMENT'),
 ('QA-REV-OTHER3','91106','2026-01-12',30,repeat('6',64),'COUNTERPARTY_PAYMENT'),
 ('QA-REV-OTHER4','91107','2026-01-16',40,repeat('7',64),'COUNTERPARTY_PAYMENT'),
 ('QA-REV-FEE','91108','2026-01-13',7,repeat('8',64),'BANK_FEE');

INSERT INTO portal_private.payments(id,payment_id,bank_transaction_reference,bank_fact_status,payment_at,amount,currency,payer_name,beneficiary_name,original_payment_purpose,finance_status,accounting_closure_status,source_system,source_version,source_timestamp,authority_state,lifecycle_state,payment_direction,payment_kind,counterparty_name,counterparty_role,bank_account_reference,bank_statement_date,bank_statement_line_fingerprint,finance_verification_status,finance_verified_at,deal_allocation_applicability,allocation_review_status,candidate_deal_ids)
SELECT gen_random_uuid(),payment_id,document_no,'BANK_CONFIRMED',operation_date::timestamp AT TIME ZONE 'UTC',amount,'RUB','QA PAYER','QA SUPPLIER','QA PRINCIPAL','PAID','OPEN','QA_BANK','QA_SOURCE','2026-02-01T00:00:00Z','CONFIRMED','ACTIVE','OUTGOING',kind,'QA SUPPLIER','SUPPLIER','QA:ACCOUNT','2026-01-31',fp,'VERIFIED',now(),
 CASE WHEN kind='BANK_FEE' THEN 'NOT_APPLICABLE' ELSE 'DEAL_ALLOCATABLE' END::portal_private.deal_allocation_applicability_enum,
 CASE WHEN kind='BANK_FEE' THEN 'NOT_APPLICABLE' ELSE 'VERIFIED' END::portal_private.allocation_review_state_enum,
 CASE WHEN payment_id='QA-REV-ORIGINAL' THEN ARRAY['DEAL-TEST-1','DEAL-TEST-2'] ELSE ARRAY[]::text[] END
 FROM qa_reversal_seed;
INSERT INTO portal_private.finance_cash_operations_v1(id,statement_source_id,operation_fingerprint,source_set_identity,account_identity,currency,operation_date,executed_at_local,bank_document_number,direction,amount,operation_type,source_counterparty,purpose,source_ref,source_locked,created_at)
SELECT gen_random_uuid(),'c1000000-0000-4000-8000-000000000001',fp,'QA:SET','QA:ACCOUNT','RUB',operation_date,operation_date::timestamp+interval '10 hours',document_no,'OUTGOING',amount,'EXTERNAL_PAYMENT','QA INTERMEDIARY',CASE WHEN kind='BANK_FEE' THEN 'КОМИССИЯ ЗА ПЕРЕВОД' ELSE 'QA PRINCIPAL' END,'QA:DOC'||document_no,true,now() FROM qa_reversal_seed;
INSERT INTO portal_private.finance_cash_operations_v1(id,statement_source_id,operation_fingerprint,source_set_identity,account_identity,currency,operation_date,executed_at_local,bank_document_number,direction,amount,operation_type,source_counterparty,purpose,source_ref,source_locked,created_at)
VALUES(gen_random_uuid(),'c1000000-0000-4000-8000-000000000001',repeat('2',64),'QA:SET','QA:ACCOUNT','RUB','2026-01-14','2026-01-14 11:00','91102','INCOMING',100,'OWN_ACCOUNT_TRANSFER','QA INTERMEDIARY','Перевод FinLine, Возврат п.п. +BA260113-1234 от 13.01.2026г. Без исполнения. Зачисление невозможно.','QA:DOC91102',true,now());

INSERT INTO portal_private.payment_allocations(id,payment_key,deal_key,allocated_amount,allocation_status,finance_status,accounting_closure_status,source_system,source_version,source_timestamp,authority_state,lifecycle_state)
SELECT gen_random_uuid(),p.id,d.id,v.amount,'VERIFIED','PAID','OPEN','QA_CONFIRMED_BANK_ALLOCATION','QA_SOURCE','2026-02-01T00:00:00Z','CONFIRMED','ACTIVE'
FROM portal_private.payments p CROSS JOIN (VALUES('DEAL-TEST-1',60::numeric),('DEAL-TEST-2',40::numeric)) v(deal_id,amount) JOIN portal_private.deals d ON d.deal_id=v.deal_id
WHERE p.payment_id='QA-REV-ORIGINAL';
INSERT INTO portal_private.payment_resource_chains_v7(payment_key,deal_key,native_amount,native_currency,accounting_amount,accounting_currency,conversion_source_basis,source_locked,authority_state,lifecycle_state,effective_at,source_version,source_timestamp,source_refs,actor_id,actor_role,correlation_id,idempotency_key)
SELECT p.id,d.id,60,'RUB',1,'USD','QA_BANK_FUNDING',true,'AUTHORITATIVE','CURRENT','2026-01-13T00:00:00Z','QA_SOURCE','2026-02-01T00:00:00Z','[{"source_type":"BANK_OPERATION","source_id":"QA:DOC91101"}]','AI-FINANCE','FINANCE',gen_random_uuid(),'qa-reversal-resource-chain'
FROM portal_private.payments p CROSS JOIN portal_private.deals d WHERE p.payment_id='QA-REV-ORIGINAL' AND d.deal_id='DEAL-TEST-1';
INSERT INTO portal_private.payment_passport_finance_allocations_v7(id,payment_key,payment_id,deal_key,deal_id,calculated_funding_amount,funding_currency,funding_allocation_status,source_locked,source_version,source_timestamp,created_at)
SELECT gen_random_uuid(),p.id,p.payment_id,d.id,d.deal_id,1,'USD','AUTHORITATIVE',true,'QA_SOURCE','2026-02-01T00:00:00Z',now()
FROM portal_private.payments p CROSS JOIN portal_private.deals d WHERE p.payment_id='QA-REV-ORIGINAL' AND d.deal_id='DEAL-TEST-1';

INSERT INTO portal_private.ai_coordination_records(record_id,record_type,functional_role,identity_id,tool_name,target_type,target_id,target_role,version,source_refs,evidence_refs,payload,status,correlation_id,qa_only,created_at,payload_hash)
VALUES('c2000000-0000-4000-8000-000000000001','FUNCTIONAL_CONCLUSION','FINANCE','AI-FINANCE','functional_conclusion_submit','DEAL','DEAL-TEST-1','OPERATIONS_DIRECTOR',500,'["QA:DOC91101","QA:DOC91102"]','[]','{"confirmed":true,"summary":"Synthetic source-lock evidence"}','APPROVED',gen_random_uuid(),false,'2026-02-02T00:00:00Z',repeat('c',64));

CREATE OR REPLACE FUNCTION portal_private.qa_bank_reversal_event(task_id text,idem text)
RETURNS jsonb LANGUAGE sql AS $qa$
SELECT jsonb_build_object('event_type','OUTGOING_PAYMENT_BANK_REVERSAL_CONFIRMED','payment_id','QA-REV-ORIGINAL','idempotency_key',idem,
 'source_version','BANK_STATEMENT_SHA256:'||repeat('a',64),'source_timestamp','2026-02-01T00:00:00Z','effective_at','2026-01-14T00:00:00Z',
 'source_refs',jsonb_build_array(jsonb_build_object('source_type','TASK','source_id',task_id),jsonb_build_object('source_type','FINANCE_CONCLUSION','source_id','c2000000-0000-4000-8000-000000000001'),jsonb_build_object('source_type','BANK_OPERATION','source_id','QA:DOC91101'),jsonb_build_object('source_type','BANK_OPERATION','source_id','QA:DOC91102')),
 'payload',jsonb_build_object('amount',100,'currency','RUB','original_operation_fingerprint',repeat('1',64),'reversal_operation_fingerprint',repeat('2',64),'original_bank_document_number','91101','reversal_bank_document_number','91102'))
$qa$;

CREATE OR REPLACE FUNCTION portal_private.qa_submit_bank_reversal(task_id text,manifest uuid,conclusion uuid,event jsonb,confirmation text DEFAULT 'CONFIRMED')
RETURNS void LANGUAGE plpgsql AS $qa$
DECLARE proposal jsonb;
BEGIN
 INSERT INTO portal_private.staff_tasks(task_id,title,status,priority,authority_domain,assigned_functional_role,source_type,qa_only)
 VALUES(task_id,'Synthetic bank return','IN_PROGRESS','HIGH','FINANCE','FINANCE','OWNER_INSTRUCTION',false);
 proposal:=jsonb_build_object('target_entity_type','TASK','target_entity_id',task_id,'proposed_action','PAYMENTS_V7_MATERIALIZE','proposed_field','payments_v7_materialization_manifest',
 'proposed_state',jsonb_build_object('schema','PAYMENTS_V7_MATERIALIZATION_MANIFEST_V1','source_lock_task_id',task_id,'source_lock_record_ids',jsonb_build_array('c2000000-0000-4000-8000-000000000001'),'events',jsonb_build_array(jsonb_build_object('confirmation_status',confirmation,'event',event))));
 INSERT INTO portal_private.ai_coordination_records(record_id,record_type,functional_role,identity_id,tool_name,target_type,target_id,target_role,version,source_refs,evidence_refs,payload,status,correlation_id,qa_only,created_at,payload_hash)
 VALUES(manifest,'BUSINESS_CHANGE_PROPOSAL','FINANCE','AI-FINANCE','business_change_proposal_submit','TASK',task_id,'OPERATIONS_DIRECTOR',1,'[]',jsonb_build_array(task_id,'FINANCE_CONCLUSION:c2000000-0000-4000-8000-000000000001'),proposal,'PROPOSED',gen_random_uuid(),false,'2026-02-02T00:01:00Z',encode(sha256(convert_to(proposal::text,'UTF8')),'hex'));
 INSERT INTO portal_private.ai_coordination_records(record_id,record_type,functional_role,identity_id,tool_name,target_type,target_id,target_role,version,source_refs,evidence_refs,payload,status,correlation_id,qa_only,created_at,payload_hash)
 VALUES(conclusion,'FUNCTIONAL_CONCLUSION','FINANCE','AI-FINANCE','functional_conclusion_submit','TASK',task_id,'OPERATIONS_DIRECTOR',2,jsonb_build_array('BUSINESS_CHANGE_PROPOSAL:'||manifest::text),'[]',
 jsonb_build_object('entity_type','TASK','entity_id',task_id,'confirmed',true,'status','APPROVED','summary','Synthetic source-locked return'), 'APPROVED',gen_random_uuid(),false,'2026-02-02T00:02:00Z',repeat('d',64));
END $qa$;

CREATE TEMP TABLE qa_reversal_before_payments AS SELECT * FROM portal_private.payments;
CREATE TEMP TABLE qa_reversal_before_allocations AS SELECT * FROM portal_private.payment_allocations;
CREATE TEMP TABLE qa_reversal_before_chains AS SELECT * FROM portal_private.payment_resource_chains_v7;
CREATE TEMP TABLE qa_reversal_before_attributions AS SELECT * FROM portal_private.payment_business_attributions_v7;
CREATE TEMP TABLE qa_reversal_before_cash AS SELECT * FROM portal_private.finance_cash_operations_v1;

DO $qa$ DECLARE e jsonb; r jsonb; BEGIN
 e:=portal_private.qa_bank_reversal_event('TASK-QA-REV-SUCCESS','qa-bank-reversal-success-01');
 r:=portal_private.finance_outgoing_bank_reversal_preflight_v7(e);
 IF r->>'accepted' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'PREFLIGHT_FAIL %',r; END IF;
 IF (portal_private.finance_outgoing_bank_reversal_preflight_v7(jsonb_set(e,'{payload,amount}','99'))->>'accepted') IS DISTINCT FROM 'false'
 OR (portal_private.finance_outgoing_bank_reversal_preflight_v7(jsonb_set(e,'{payload,reversal_operation_fingerprint}',to_jsonb(repeat('3',64))))->>'accepted') IS DISTINCT FROM 'false'
 OR (portal_private.finance_outgoing_bank_reversal_preflight_v7(jsonb_set(e,'{payment_id}','"QA-REV-FEE"'))->>'accepted') IS DISTINCT FROM 'false'
 OR (portal_private.finance_outgoing_bank_reversal_preflight_v7(jsonb_set(e,'{payment_id}','"QA-REV-REISSUE"'))->>'accepted') IS DISTINCT FROM 'false'
 OR (portal_private.finance_outgoing_bank_reversal_preflight_v7(jsonb_set(e,'{source_version}','"WRONG"'))->>'accepted') IS DISTINCT FROM 'false'
 OR (portal_private.finance_outgoing_bank_reversal_preflight_v7(jsonb_set(e,'{source_timestamp}','"2026-02-02T00:00:00Z"'))->>'accepted') IS DISTINCT FROM 'false'
 OR (portal_private.finance_outgoing_bank_reversal_preflight_v7(jsonb_set(e,'{source_refs}','[]'))->>'accepted') IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'SOURCE_GUARD_FAIL'; END IF;
 IF portal_private.persist_outgoing_payment_bank_reversal_v7('{"role":"SYSTEM_ADMIN","identity_id":"AI-SYSTEM-ADMIN"}',e)->>'accepted' IS DISTINCT FROM 'false'
 OR portal_private.persist_outgoing_payment_bank_reversal_v7('{"role":"FINANCE","identity_id":"AI-FINANCE"}',e)->>'accepted' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'ACTOR_MANIFEST_GUARD_FAIL'; END IF;
 IF has_function_privilege('anon','portal_private.persist_outgoing_payment_bank_reversal_v7(jsonb,jsonb)','EXECUTE') OR has_function_privilege('authenticated','portal_private.persist_outgoing_payment_bank_reversal_v7(jsonb,jsonb)','EXECUTE') OR has_function_privilege('service_role','portal_private.persist_outgoing_payment_bank_reversal_v7(jsonb,jsonb)','EXECUTE') OR has_function_privilege('rona_payments_v7_reader','portal_private.persist_outgoing_payment_bank_reversal_v7(jsonb,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'WRITER_PRIVILEGE_REGRESSION'; END IF;
END $qa$;

SELECT portal_private.qa_submit_bank_reversal('TASK-QA-REV-SKIP','c3000000-0000-4000-8000-000000000010','c4000000-0000-4000-8000-000000000010',portal_private.qa_bank_reversal_event('TASK-QA-REV-SKIP','qa-bank-reversal-skip-01'),'TO_VERIFY');
SELECT portal_private.qa_submit_bank_reversal('TASK-QA-REV-BAD','c3000000-0000-4000-8000-000000000020','c4000000-0000-4000-8000-000000000020',jsonb_set(portal_private.qa_bank_reversal_event('TASK-QA-REV-BAD','qa-bank-reversal-bad-01'),'{payload,amount}','99'));
DO $qa$ BEGIN
 IF EXISTS(SELECT 1 FROM portal_private.finance_events_v7 WHERE event_type='OUTGOING_PAYMENT_BANK_REVERSAL_CONFIRMED') OR (SELECT bank_fact_status::text FROM portal_private.payments WHERE payment_id='QA-REV-ORIGINAL')<>'BANK_CONFIRMED' THEN RAISE EXCEPTION 'DENIED_OR_SKIPPED_POSTED'; END IF;
END $qa$;

SELECT portal_private.qa_submit_bank_reversal('TASK-QA-REV-SUCCESS','c3000000-0000-4000-8000-000000000001','c4000000-0000-4000-8000-000000000001',portal_private.qa_bank_reversal_event('TASK-QA-REV-SUCCESS','qa-bank-reversal-success-01'));
DO $qa$ DECLARE p jsonb; e portal_private.finance_events_v7%rowtype; target_key uuid; BEGIN
 SELECT id INTO target_key FROM portal_private.payments WHERE payment_id='QA-REV-ORIGINAL';
 SELECT * INTO e FROM portal_private.finance_events_v7 WHERE event_type='OUTGOING_PAYMENT_BANK_REVERSAL_CONFIRMED' AND payment_key=target_key;
 IF NOT FOUND OR e.result_snapshot->>'correction_id' IS DISTINCT FROM e.id::text OR e.result_snapshot->>'effective_payment_amount' IS DISTINCT FROM '0' THEN RAISE EXCEPTION 'REVERSAL_EVENT_MISSING %',(SELECT result_snapshot FROM portal_private.finance_materialization_attempts_v7 WHERE manifest_record_id='c3000000-0000-4000-8000-000000000001' ORDER BY created_at DESC LIMIT 1); END IF;
 IF NOT EXISTS(SELECT 1 FROM portal_private.finance_materialization_jobs_v7 WHERE manifest_record_id='c3000000-0000-4000-8000-000000000001' AND status='MATERIALIZED') THEN RAISE EXCEPTION 'AUTO_JOB_NOT_MATERIALIZED'; END IF;
 IF (SELECT bank_fact_status::text FROM portal_private.payments WHERE id=target_key) IS DISTINCT FROM 'REVERSED' OR (SELECT lifecycle_state::text FROM portal_private.payments WHERE id=target_key) IS DISTINCT FROM 'ACTIVE' OR (SELECT bank_statement_line_fingerprint FROM portal_private.payments WHERE id=target_key) IS DISTINCT FROM repeat('1',64) THEN RAISE EXCEPTION 'ORIGINAL_HISTORY_OR_DEDUP_LOST'; END IF;
 IF (SELECT count(*) FROM portal_private.payments)<>(SELECT count(*) FROM qa_reversal_before_payments) THEN RAISE EXCEPTION 'PAYMENT_CREATED_OR_DELETED'; END IF;
 IF EXISTS ((SELECT to_jsonb(x) FROM portal_private.payments x WHERE x.id<>target_key EXCEPT ALL SELECT to_jsonb(x) FROM qa_reversal_before_payments x WHERE x.id<>target_key) UNION ALL (SELECT to_jsonb(x) FROM qa_reversal_before_payments x WHERE x.id<>target_key EXCEPT ALL SELECT to_jsonb(x) FROM portal_private.payments x WHERE x.id<>target_key)) THEN RAISE EXCEPTION 'OTHER_PAYMENT_OR_FEE_CHANGED'; END IF;
 IF (SELECT count(*) FROM portal_private.payment_allocations WHERE payment_key=target_key AND lifecycle_state::text='SUPERSEDED' AND authority_state::text='SUPERSEDED')<>2 OR (SELECT sum(allocated_amount) FROM portal_private.payment_allocations WHERE payment_key=target_key)<>100 OR jsonb_array_length(e.result_snapshot->'superseded_allocations')<>2 THEN RAISE EXCEPTION 'ALLOCATION_HISTORY_FAIL'; END IF;
 IF EXISTS ((SELECT to_jsonb(x) FROM portal_private.payment_allocations x WHERE x.payment_key<>target_key EXCEPT ALL SELECT to_jsonb(x) FROM qa_reversal_before_allocations x WHERE x.payment_key<>target_key) UNION ALL (SELECT to_jsonb(x) FROM qa_reversal_before_allocations x WHERE x.payment_key<>target_key EXCEPT ALL SELECT to_jsonb(x) FROM portal_private.payment_allocations x WHERE x.payment_key<>target_key)) THEN RAISE EXCEPTION 'OTHER_ALLOCATION_CHANGED'; END IF;
 IF EXISTS (SELECT to_jsonb(x) FROM qa_reversal_before_chains x EXCEPT ALL SELECT to_jsonb(x) FROM portal_private.payment_resource_chains_v7 x) OR EXISTS(SELECT to_jsonb(x) FROM qa_reversal_before_attributions x EXCEPT ALL SELECT to_jsonb(x) FROM portal_private.payment_business_attributions_v7 x) OR EXISTS(SELECT to_jsonb(x) FROM qa_reversal_before_cash x EXCEPT ALL SELECT to_jsonb(x) FROM portal_private.finance_cash_operations_v1 x) THEN RAISE EXCEPTION 'IMMUTABLE_PROVENANCE_CHANGED'; END IF;
 IF EXISTS(SELECT 1 FROM portal_private.payment_resource_chains_effective_v8 WHERE payment_key=target_key AND is_effective_execution_authority) OR EXISTS(SELECT 1 FROM portal_private.payment_passport_finance_allocations_current_v7 WHERE payment_key=target_key) THEN RAISE EXCEPTION 'REVERSED_RESOURCE_STILL_EFFECTIVE'; END IF;
 IF (SELECT count(*) FROM portal_private.finance_cash_reversal_pairs_v1 WHERE reversal_bank_document_number='91102' AND matched_original_bank_document_number='91101' AND reversal_pair_status='MATCHED' AND candidate_count=1)<>1 THEN RAISE EXCEPTION 'CASH_PAIR_LOST_AFTER_POST'; END IF;
 IF (SELECT count(*) FROM portal_private.finance_cash_operations_effective_v1 WHERE canonical_counterparty_id='QA:SUPPLIER' AND NOT bank_fee AND effective_external_payment_amount>0)<>5 OR (SELECT sum(effective_external_payment_amount) FROM portal_private.finance_cash_operations_effective_v1 WHERE canonical_counterparty_id='QA:SUPPLIER' AND NOT bank_fee)<>200 THEN RAISE EXCEPTION 'CASH_EFFECTIVE_TOTAL_FAIL'; END IF;
 p:=portal_private.finance_payments_current_payload_v1();
 IF (SELECT count(*) FROM jsonb_array_elements(p->'payments') x WHERE x->>'paymentId' LIKE 'QA-REV-%' AND x->>'paymentKind'='COUNTERPARTY_PAYMENT')<>5 OR (SELECT sum((x->>'amount')::numeric) FROM jsonb_array_elements(p->'payments') x WHERE x->>'paymentId' LIKE 'QA-REV-%' AND x->>'paymentKind'='COUNTERPARTY_PAYMENT')<>200 THEN RAISE EXCEPTION 'PAYMENTS_EFFECTIVE_TOTAL_FAIL'; END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p->'reversedPayments') x WHERE x->>'paymentId'='QA-REV-ORIGINAL' AND x->>'effectivePaymentStatus'='REVERSED' AND x->>'effectivePaymentAmount'='0' AND x->>'reversalEventId'=e.id::text) THEN RAISE EXCEPTION 'REVERSAL_HISTORY_PAYLOAD_FAIL'; END IF;
END $qa$;

-- Exact same manifest replay and a different idempotency key for the same bank return.
SELECT portal_private.materialize_finance_manifest_v7(jsonb_build_object('role','FINANCE','identity_id','AI-FINANCE','correlation_id',gen_random_uuid()),jsonb_build_object('manifest_id','c3000000-0000-4000-8000-000000000001','conclusion_id','c4000000-0000-4000-8000-000000000001'));
SELECT portal_private.qa_submit_bank_reversal('TASK-QA-REV-DUP','c3000000-0000-4000-8000-000000000030','c4000000-0000-4000-8000-000000000030',portal_private.qa_bank_reversal_event('TASK-QA-REV-DUP','qa-bank-reversal-duplicate-01'));
DO $qa$ DECLARE r jsonb; BEGIN
 IF (SELECT count(*) FROM portal_private.finance_events_v7 WHERE event_type='OUTGOING_PAYMENT_BANK_REVERSAL_CONFIRMED')<>1 THEN RAISE EXCEPTION 'DUPLICATE_REVERSAL_CREATED'; END IF;
 r:=portal_private.persist_finance_event_v7(jsonb_build_object('role','FINANCE','identity_id','AI-FINANCE','correlation_id',gen_random_uuid()),
 jsonb_build_object('event_type','OUTGOING_PAYMENT_DEAL_ALLOCATION_CONFIRMED','payment_id','QA-REV-ORIGINAL','idempotency_key','qa-post-reversal-alloc-01','source_version','QA','source_timestamp','2026-02-01T00:00:00Z','effective_at','2026-02-02T00:00:00Z','source_refs','[{"source_type":"BANK_OPERATION","source_id":"QA:DOC91101"}]'::jsonb,'payload','{}'::jsonb));
 IF r->>'reason_code' IS DISTINCT FROM 'PAYMENT_ALREADY_REVERSED' THEN RAISE EXCEPTION 'POST_REVERSAL_ALLOCATION_GUARD_FAIL %',r; END IF;
END $qa$;
\echo 'PAYMENTS V7 BANK REVERSAL E2E PASS — five principal payments, fee and repeat preserved, full source history, duplicate denied'
