
DO $test$
DECLARE v jsonb; p jsonb; r text; rejected boolean:=false; expected jsonb:='{"registry_number":"RONA-DOC-2026-000016","version_number":2,"registry_id":"ef4c3788-ea1d-4d42-a271-3027dd126906","docx_drive_id":"1AbxflFeRJ-oRK03vvn139XmX4hl04IXG","docx_sha256":"a9624635ad136007ee235fc51a2419a55ca68e88d7856e136d06fcb9a9cc30c3","pdf_reference_drive_id":"1bwXFwvR5AR8zBIo11k--_bXNfAexJIyy","pdf_reference_sha256":"f069e6a24a1f4667efd52c4955772bf613e169555212c2da6235de67476a03b5","previous_versions":"ARCHIVE_ONLY","sole_template":true,"source_ref":"OWNER_INSTRUCTION:2026-12-09:SOLE_CANONICAL_BUYER_CONTRACT_TEMPLATE_RU_EN","change_requires_owner":true}'::jsonb;
BEGIN
 v:=portal_private.owner_buyer_contract_template_current_v1();
 IF v->>'ready' IS DISTINCT FROM 'true' OR NOT ((v->'template') @> expected) OR v->>'fallback_allowed' IS DISTINCT FROM 'false'
 THEN RAISE EXCEPTION 'BUYER_TEMPLATE_READBACK_FAILED: %',v; END IF;
 p:=portal_private.owner_document_generation_preflight_v1('BUYER_CONTRACT');
 IF p->>'ready' IS DISTINCT FROM 'true' OR p->'buyer_contract_template' IS DISTINCT FROM v OR p#>>'{generation_rules,buyer_contract_exact_template_assertion_required}' IS DISTINCT FROM 'true'
 THEN RAISE EXCEPTION 'BUYER_TEMPLATE_PREFLIGHT_FAILED'; END IF;
 IF portal_private.owner_document_generation_preflight_v1(NULL)->>'ready' IS DISTINCT FROM 'true' OR jsonb_array_length(portal_private.owner_document_generation_preflight_v1(NULL)->'assets')<>3
 THEN RAISE EXCEPTION 'UNRELATED_DOCUMENT_PREFLIGHT_REGRESSION'; END IF;
 IF portal_private.ai_canonical_document_resources_v1()->'buyer_contract_template' IS DISTINCT FROM v THEN RAISE EXCEPTION 'BUYER_TEMPLATE_CATALOG_FAILED'; END IF;
 PERFORM portal_private.owner_buyer_contract_template_assert_v1('RONA-DOC-2026-000016',2,'a9624635ad136007ee235fc51a2419a55ca68e88d7856e136d06fcb9a9cc30c3','f069e6a24a1f4667efd52c4955772bf613e169555212c2da6235de67476a03b5');
 BEGIN
  PERFORM portal_private.owner_buyer_contract_template_assert_v1('RONA-DOC-2026-000016',1,'72a2df2de930c970b2cb1b2658ebaad349487c6fa1819ae611b620e23f704533','f069e6a24a1f4667efd52c4955772bf613e169555212c2da6235de67476a03b5');
 EXCEPTION WHEN raise_exception THEN rejected:=SQLERRM='SOLE_CANONICAL_BUYER_CONTRACT_TEMPLATE_REQUIRED'; END;
 IF NOT rejected THEN RAISE EXCEPTION 'ARCHIVED_TEMPLATE_NOT_REJECTED'; END IF;
 rejected:=false;
 BEGIN PERFORM portal_private.owner_buyer_contract_template_assert_v1('RONA-DOC-2026-000016',2,'a9624635ad136007ee235fc51a2419a55ca68e88d7856e136d06fcb9a9cc30c3',repeat('0',64));
 EXCEPTION WHEN raise_exception THEN rejected:=SQLERRM='SOLE_CANONICAL_BUYER_CONTRACT_TEMPLATE_REQUIRED'; END;
 IF NOT rejected THEN RAISE EXCEPTION 'INCORRECT_PDF_HASH_NOT_REJECTED'; END IF;
 FOREACH r IN ARRAY ARRAY['SYSTEM_ADMIN','OPERATIONS_DIRECTOR','FINANCE','LEGAL','RAIL_LOGISTICS','COMMERCIAL_DIRECTOR','ASSISTANT'] LOOP
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(portal_private.ai_role_global_policies_current_v1(r::portal_private.ai_business_role_enum)) e WHERE e->>'policy_key'='RONA_CANONICAL_BUYER_CONTRACT_TEMPLATE' AND e->'policy'->'template'=expected) THEN RAISE EXCEPTION 'ROLE_POLICY_MISSING: %',r; END IF;
 END LOOP;
 FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role','rona_payments_v7_reader'] LOOP
 IF has_function_privilege(r,'portal_private.owner_buyer_contract_template_current_v1()','EXECUTE') OR has_function_privilege(r,'portal_private.owner_buyer_contract_template_assert_v1(text,integer,text,text)','EXECUTE')
 THEN RAISE EXCEPTION 'UNEXPECTED_TEMPLATE_ASSERTION_ACCESS: %',r; END IF;
 END LOOP;
END $test$;
