DO $qa$
DECLARE n integer; total numeric;
BEGIN
 IF EXISTS(SELECT 1 FROM (VALUES ('2623921','2287942'),('2483998','1634783'),('1689714','2097565'),('2198456','2332210')) x(orig,ret)
 WHERE NOT EXISTS(SELECT 1 FROM portal_private.finance_cash_reversal_pairs_v1 p WHERE p.matched_original_bank_document_number=x.orig AND p.reversal_bank_document_number=x.ret AND p.reversal_pair_status='MATCHED' AND p.candidate_count=1 AND p.canonical_counterparty_id='CLIENT:RONA-C002' AND NOT p.bank_fee AND p.reversal_amount=164000 AND p.matched_original_amount=164000))
 THEN RAISE EXCEPTION 'FARGONA_EXACT_PAIR_TEST_FAILED'; END IF;
 SELECT count(*) FILTER(WHERE effective_external_payment_amount>0),sum(effective_external_payment_amount) INTO n,total
 FROM portal_private.finance_cash_operations_effective_v1 WHERE raw_source_counterparty='FARGONA GAZ TULDIRISH STANTSIYASI LLC' AND currency='USD' AND purpose ~* '\m01[[:space:]]+(PT|РТ)-01-1926\M' AND NOT bank_fee;
 IF n<>1 OR total<>164000 OR NOT EXISTS(SELECT 1 FROM portal_private.finance_cash_operations_effective_v1 WHERE bank_document_number='228045' AND effective_payment_status='SETTLED' AND effective_external_payment_amount=164000 AND canonical_counterparty_id='CLIENT:RONA-C002')
 THEN RAISE EXCEPTION 'FARGONA_EFFECTIVE_TOTAL_FAILED n=% sum=%',n,total; END IF;
END $qa$;
