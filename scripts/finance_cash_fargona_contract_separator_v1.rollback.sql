-- Restore prior projection only; retain source evidence and original alias.
DELETE FROM portal_private.finance_counterparty_aliases_v1 WHERE alias_id='FARGONA_RAW_1_SPACE_SEPARATOR_V1' AND canonical_counterparty_id='CLIENT:RONA-C002' AND required_purpose_regex='\m01[[:space:]]+(PT|РТ)-01-1926\M';
SELECT portal_private.refresh_finance_cash_projection_cache_v1(true);
