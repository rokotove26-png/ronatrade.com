
-- Materialize the exact already registered Owner instruction; no changes to document bytes,
-- contracts, document registry history, signatures, prices, or role permissions.
DO $guard$
DECLARE d portal_private.assistant_document_register_v1%rowtype; v portal_private.assistant_document_versions_v1%rowtype;
BEGIN
 SELECT * INTO STRICT d FROM portal_private.assistant_document_register_v1
 WHERE id='ef4c3788-ea1d-4d42-a271-3027dd126906' AND registry_number='RONA-DOC-2026-000016';
 SELECT * INTO STRICT v FROM portal_private.assistant_document_versions_v1 WHERE document_registry_id=d.id AND version_number=2;
 IF d.status IS DISTINCT FROM 'REGISTERED' OR d.document_type IS DISTINCT FROM 'CONTRACT_TEMPLATE'
 OR d.drive_file_id IS DISTINCT FROM '1AbxflFeRJ-oRK03vvn139XmX4hl04IXG'
 OR d.sha256 IS DISTINCT FROM 'a9624635ad136007ee235fc51a2419a55ca68e88d7856e136d06fcb9a9cc30c3' OR v.drive_file_id IS DISTINCT FROM d.drive_file_id OR v.sha256 IS DISTINCT FROM d.sha256
 OR d.mime_type IS DISTINCT FROM 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
 OR position('OWNER_INSTRUCTION:2026-12-09:SOLE_CANONICAL_BUYER_CONTRACT_TEMPLATE_RU_EN' in coalesce(v.source_ref,''))=0
 OR position('PDF_REFERENCE_DRIVE:1bwXFwvR5AR8zBIo11k--_bXNfAexJIyy' in coalesce(v.source_ref,''))=0
 OR position('PDF_SHA256:f069e6a24a1f4667efd52c4955772bf613e169555212c2da6235de67476a03b5' in coalesce(v.source_ref,''))=0
 OR position('ALL_PRIOR_TEMPLATES_PROHIBITED' in coalesce(v.source_ref,''))=0
 OR EXISTS(SELECT 1 FROM portal_private.assistant_document_versions_v1 WHERE document_registry_id=d.id AND version_number>2)
 THEN RAISE EXCEPTION 'OWNER_BUYER_TEMPLATE_SOURCE_LOCK_MISMATCH'; END IF;
 IF NOT EXISTS(SELECT 1 FROM portal_private.ai_coordination_records r WHERE r.record_id='46d69dfb-9e3d-4522-8055-d9b97b050441'
 AND r.record_type='HANDOFF_REQUEST' AND r.functional_role::text='ASSISTANT' AND r.target_role::text='SYSTEM_ADMIN'
 AND r.target_id=d.id::text AND r.source_refs ? 'OWNER_INSTRUCTION:2026-12-09:SOLE_CANONICAL_BUYER_CONTRACT_TEMPLATE_RU_EN' AND NOT r.qa_only)
 THEN RAISE EXCEPTION 'OWNER_BUYER_TEMPLATE_INSTRUCTION_LINEAGE_MISSING'; END IF;
END $guard$;

WITH roles(role) AS (VALUES ('SYSTEM_ADMIN'),('OPERATIONS_DIRECTOR'),('FINANCE'),('LEGAL'),('RAIL_LOGISTICS'),('COMMERCIAL_DIRECTOR'),('ASSISTANT')),
basis AS (SELECT role,'GLOBAL_'||role||'_ROLE' AS scope,'RONA_CANONICAL_BUYER_CONTRACT_TEMPLATE_V1_'||role AS pid FROM roles)
INSERT INTO portal_private.ai_role_global_policies_v1(policy_id,policy_key,policy_version,functional_role,scope,task_scoped,authority_kind,owner_instruction_ref,effective_at,supersedes_policy_id,policy)
SELECT pid,'RONA_CANONICAL_BUYER_CONTRACT_TEMPLATE',1,role::portal_private.ai_business_role_enum,scope,false,'OWNER_INSTRUCTION','OWNER_INSTRUCTION:2026-12-09:SOLE_CANONICAL_BUYER_CONTRACT_TEMPLATE_RU_EN:'||role,
 '2026-12-09T15:08:35.466018Z'::timestamptz,NULL,
 jsonb_build_object('policy_id',pid,'policy_key','RONA_CANONICAL_BUYER_CONTRACT_TEMPLATE','version',1,'scope',scope,'task_scoped',false,
 'authority','OWNER_INSTRUCTION','owner_instruction_family','OWNER_INSTRUCTION:2026-12-09:SOLE_CANONICAL_BUYER_CONTRACT_TEMPLATE_RU_EN',
 'title_ru','Единственный канонический шаблон договора с покупателем RU/EN',
 'template','{"registry_number":"RONA-DOC-2026-000016","version_number":2,"registry_id":"ef4c3788-ea1d-4d42-a271-3027dd126906","docx_drive_id":"1AbxflFeRJ-oRK03vvn139XmX4hl04IXG","docx_sha256":"a9624635ad136007ee235fc51a2419a55ca68e88d7856e136d06fcb9a9cc30c3","pdf_reference_drive_id":"1bwXFwvR5AR8zBIo11k--_bXNfAexJIyy","pdf_reference_sha256":"f069e6a24a1f4667efd52c4955772bf613e169555212c2da6235de67476a03b5","previous_versions":"ARCHIVE_ONLY","sole_template":true,"source_ref":"OWNER_INSTRUCTION:2026-12-09:SOLE_CANONICAL_BUYER_CONTRACT_TEMPLATE_RU_EN","change_requires_owner":true}'::jsonb,
 'rules',jsonb_build_object('MUST_LOAD_CANONICAL_DOCUMENT_RESOURCES_BEFORE_BUYER_CONTRACT',true,
 'MUST_VERIFY_EXACT_TEMPLATE_VERSION_AND_SHA256',true,'ALL_PRIOR_TEMPLATES_ARCHIVE_ONLY',true,'NO_FALLBACK_OR_SUBSTITUTION',true,
 'DOCX_FILL_MASTER_PDF_REFERENCE_ONLY',true,'CHANGE_REQUIRES_EXPLICIT_OWNER_INSTRUCTION',true,
 'NO_AUTHORITY_EXPANSION',true,'NO_CONTRACT_OR_BUSINESS_FACT_CREATION',true,
 'assertion_contract','owner_buyer_contract_template_assert_v1'),
 'durability',jsonb_build_object('survives_new_chat',true,'bootstrap_required',true,'load_before_active_task',true,'survives_task_closure',true),
 'supersession',jsonb_build_object('mode','APPEND_VERSION_ONLY','required_authority','NEW_VERSIONED_OWNER_INSTRUCTION'))
FROM basis
ON CONFLICT(policy_id) DO NOTHING;

-- Reject an unexpected existing version or conflicting per-role materialization.
DO $pol$
DECLARE r text; actual jsonb;
BEGIN
 FOREACH r IN ARRAY ARRAY['SYSTEM_ADMIN','OPERATIONS_DIRECTOR','FINANCE','LEGAL','RAIL_LOGISTICS','COMMERCIAL_DIRECTOR','ASSISTANT'] LOOP
  SELECT e->'policy'->'template' INTO actual FROM jsonb_array_elements(portal_private.ai_role_global_policies_current_v1(r::portal_private.ai_business_role_enum)) e WHERE e->>'policy_key'='RONA_CANONICAL_BUYER_CONTRACT_TEMPLATE';
  IF actual IS DISTINCT FROM '{"registry_number":"RONA-DOC-2026-000016","version_number":2,"registry_id":"ef4c3788-ea1d-4d42-a271-3027dd126906","docx_drive_id":"1AbxflFeRJ-oRK03vvn139XmX4hl04IXG","docx_sha256":"a9624635ad136007ee235fc51a2419a55ca68e88d7856e136d06fcb9a9cc30c3","pdf_reference_drive_id":"1bwXFwvR5AR8zBIo11k--_bXNfAexJIyy","pdf_reference_sha256":"f069e6a24a1f4667efd52c4955772bf613e169555212c2da6235de67476a03b5","previous_versions":"ARCHIVE_ONLY","sole_template":true,"source_ref":"OWNER_INSTRUCTION:2026-12-09:SOLE_CANONICAL_BUYER_CONTRACT_TEMPLATE_RU_EN","change_requires_owner":true}'::jsonb THEN RAISE EXCEPTION 'BUYER_TEMPLATE_POLICY_PARITY_FAILED: %',r; END IF;
 END LOOP;
END $pol$;

CREATE OR REPLACE FUNCTION portal_private.owner_buyer_contract_template_current_v1()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path TO pg_catalog,portal_private AS $f$
DECLARE pol jsonb; t jsonb; d portal_private.assistant_document_register_v1%rowtype; v portal_private.assistant_document_versions_v1%rowtype; issues jsonb:='[]'; policy_id text;
BEGIN
 SELECT e->'policy',e->>'policy_id' INTO pol,policy_id
 FROM jsonb_array_elements(portal_private.ai_role_global_policies_current_v1('SYSTEM_ADMIN'::portal_private.ai_business_role_enum)) e
 WHERE e->>'policy_key'='RONA_CANONICAL_BUYER_CONTRACT_TEMPLATE';
 t:=pol->'template';
 IF jsonb_typeof(t) IS DISTINCT FROM 'object' OR t->>'sole_template' IS DISTINCT FROM 'true'
 OR coalesce(t->>'docx_sha256','') !~ '^[0-9a-f]{64}$' OR coalesce(t->>'pdf_reference_sha256','') !~ '^[0-9a-f]{64}$'
 OR coalesce(t->>'version_number','') !~ '^[1-9][0-9]*$'
 OR t->>'previous_versions' IS DISTINCT FROM 'ARCHIVE_ONLY' THEN
 RETURN jsonb_build_object('contract','RONA_BUYER_CONTRACT_TEMPLATE_V1','ready',false,'issues',jsonb_build_array('SOLE_BUYER_TEMPLATE_POLICY_MISSING_OR_INVALID'),'fallback_allowed',false);
 END IF;
 SELECT * INTO d FROM portal_private.assistant_document_register_v1 WHERE registry_number=t->>'registry_number';
 IF NOT FOUND OR d.id::text IS DISTINCT FROM t->>'registry_id' OR d.status IS DISTINCT FROM 'REGISTERED'
 OR d.document_type IS DISTINCT FROM 'CONTRACT_TEMPLATE' OR d.mime_type IS DISTINCT FROM 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
 OR d.drive_file_id IS DISTINCT FROM t->>'docx_drive_id' OR d.sha256 IS DISTINCT FROM t->>'docx_sha256' THEN
  issues:=issues||jsonb_build_array('BUYER_TEMPLATE_REGISTRY_MISMATCH');
 ELSE
  SELECT * INTO v FROM portal_private.assistant_document_versions_v1 WHERE document_registry_id=d.id ORDER BY version_number DESC LIMIT 1;
  IF NOT FOUND OR v.version_number::text IS DISTINCT FROM t->>'version_number'
  OR v.drive_file_id IS DISTINCT FROM t->>'docx_drive_id' OR v.sha256 IS DISTINCT FROM t->>'docx_sha256'
  OR v.authoritative_filename IS DISTINCT FROM d.authoritative_filename
  OR position(coalesce(t->>'source_ref','MISSING') in coalesce(v.source_ref,''))=0
  OR position('PDF_REFERENCE_DRIVE:'||coalesce(t->>'pdf_reference_drive_id','MISSING') in coalesce(v.source_ref,''))=0
  OR position('PDF_SHA256:'||coalesce(t->>'pdf_reference_sha256','MISSING') in coalesce(v.source_ref,''))=0
  THEN issues:=issues||jsonb_build_array('BUYER_TEMPLATE_VERSION_OR_PDF_REFERENCE_MISMATCH'); END IF;
 END IF;
 RETURN jsonb_build_object('contract','RONA_BUYER_CONTRACT_TEMPLATE_V1','ready',jsonb_array_length(issues)=0,
 'policy_id',policy_id,'issues',issues,'fallback_allowed',false,'archive_only_previous_versions',true,
 'selection_must_match_registry_version_and_hashes',true,'assertion_contract','owner_buyer_contract_template_assert_v1',
 'template',CASE WHEN jsonb_array_length(issues)=0 THEN t||jsonb_build_object('authoritative_filename',d.authoritative_filename,'mime_type',d.mime_type) ELSE NULL END,
 'source_verification','EXACT_REGISTERED_VERSION_AND_OWNER_APPROVED_HASHES; verify actual retrieved bytes before generation');
END $f$;
REVOKE ALL ON FUNCTION portal_private.owner_buyer_contract_template_current_v1() FROM PUBLIC,anon,authenticated,service_role,rona_payments_v7_reader;

CREATE OR REPLACE FUNCTION portal_private.owner_buyer_contract_template_assert_v1(p_registry_number text,p_version integer,p_docx_sha256 text,p_pdf_reference_sha256 text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path TO pg_catalog,portal_private AS $f$
DECLARE x jsonb:=portal_private.owner_buyer_contract_template_current_v1(); t jsonb:=x->'template';
BEGIN
 IF x->>'ready' IS DISTINCT FROM 'true' OR t->>'registry_number' IS DISTINCT FROM p_registry_number
 OR t->>'version_number' IS DISTINCT FROM p_version::text OR t->>'docx_sha256' IS DISTINCT FROM p_docx_sha256
 OR t->>'pdf_reference_sha256' IS DISTINCT FROM p_pdf_reference_sha256
 THEN RAISE EXCEPTION 'SOLE_CANONICAL_BUYER_CONTRACT_TEMPLATE_REQUIRED'; END IF;
 RETURN x;
END $f$;
REVOKE ALL ON FUNCTION portal_private.owner_buyer_contract_template_assert_v1(text,integer,text,text) FROM PUBLIC,anon,authenticated,service_role,rona_payments_v7_reader;

CREATE OR REPLACE FUNCTION portal_private.owner_document_generation_preflight_v1(p_document_kind text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'portal_private', 'extensions'
AS $function$
declare
  v_asset_preflight jsonb;
  v_standard portal_private.owner_canonical_document_standards%rowtype;
  v_assets jsonb;
  v_buyer_template jsonb;
  v_issues jsonb:='[]'::jsonb;
  v_kind text:=nullif(btrim(coalesce(p_document_kind,'')),'');
begin
  v_asset_preflight:=portal_private.owner_document_standard_v2_preflight_v1();

  select *
    into v_standard
  from portal_private.owner_canonical_document_standards
  where standard_key='RONA-DOC-STANDARD'
    and status='ACTIVE'
  order by version desc,updated_at desc
  limit 1;

  if not found then
    v_issues:=v_issues||jsonb_build_array('ACTIVE_DOCUMENT_STANDARD_MISSING');
  elsif v_standard.version<>2 then
    v_issues:=v_issues||jsonb_build_array('ACTIVE_DOCUMENT_STANDARD_NOT_V2');
  end if;

  if coalesce((v_asset_preflight->>'ready')::boolean,false) is not true then
    v_issues:=v_issues||jsonb_build_array('CANONICAL_ASSET_PREFLIGHT_NOT_READY');
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'asset_key',a.asset_key,
    'version',a.version,
    'asset_type',a.asset_type,
    'status',a.status,
    'mime_type',a.mime_type,
    'sha256',a.sha256,
    'width_px',a.width_px,
    'height_px',a.height_px,
    'physical_width_mm',a.physical_width_mm,
    'physical_height_mm',a.physical_height_mm,
    'source_ref',a.source_ref
  ) order by a.asset_key),'[]'::jsonb)
    into v_assets
  from portal_private.owner_canonical_document_assets a
  where a.status='ACTIVE'
    and a.asset_key in (
      'RONA-CANONICAL-LETTERHEAD',
      'RONA-CANONICAL-SEAL',
      'RONA-CANONICAL-SIGNATURE'
    );

  if jsonb_array_length(v_assets)<>3 then
    v_issues:=v_issues||jsonb_build_array('CANONICAL_ASSET_SET_INCOMPLETE');
  end if;

  v_buyer_template:=portal_private.owner_buyer_contract_template_current_v1();
  IF upper(coalesce(v_kind,'')) IN ('BUYER_CONTRACT','BUYER_CONTRACT_RU_EN','BUYER_CONTRACT_TEMPLATE','CONTRACT_WITH_BUYER','SALES_CONTRACT')
    AND v_buyer_template->>'ready' IS DISTINCT FROM 'true' THEN
    v_issues:=v_issues||jsonb_build_array('SOLE_BUYER_CONTRACT_TEMPLATE_NOT_READY');
  END IF;
  return jsonb_build_object(
    'buyer_contract_template',v_buyer_template,
    'contract','RONA_DOCUMENT_GENERATION_PREFLIGHT_V1',
    'ready',jsonb_array_length(v_issues)=0,
    'document_kind',coalesce(v_kind,'GENERIC_EXTERNAL_DOCUMENT'),
    'issues',v_issues,
    'active_standard',case when v_standard.standard_key is null then '{}'::jsonb else jsonb_build_object(
      'standard_key',v_standard.standard_key,
      'version',v_standard.version,
      'status',v_standard.status,
      'scope',v_standard.scope,
      'title',v_standard.title,
      'master_filename',v_standard.master_filename,
      'master_sha256',v_standard.master_sha256,
      'source_ref',v_standard.source_ref,
      'rules',v_standard.rules
    ) end,
    'assets',v_assets,
    'source_lock_required',true,
    'binary_assets_exposed_in_projection',false,
    'generation_rules',jsonb_build_object(
      'must_assert_before_generation_or_issuance',true,
      'buyer_contract_exact_template_assertion_required',true,
      'buyer_contract_fallback_prohibited',true,
      'canonical_assets_only',true,
      'invent_assets_prohibited',true,
      'redraw_assets_prohibited',true,
      'silent_asset_substitution_prohibited',true,
      'fail_closed_on_missing_or_conflicting_standard',true
    )
  );
end
$function$;

CREATE OR REPLACE FUNCTION portal_private.ai_canonical_document_resources_v1()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'portal_private', 'pg_catalog'
AS $function$
  select jsonb_build_object(
    'buyer_contract_template',portal_private.owner_buyer_contract_template_current_v1(),
    'active_standard',coalesce((
      select jsonb_build_object(
        'standard_key',s.standard_key,
        'version',s.version,
        'status',s.status,
        'scope',s.scope,
        'title',s.title,
        'master_filename',s.master_filename,
        'master_sha256',s.master_sha256,
        'source_ref',s.source_ref,
        'rules',s.rules
      )
      from portal_private.owner_canonical_document_standards s
      where s.status='ACTIVE'
      order by s.version desc,s.updated_at desc
      limit 1
    ),'{}'::jsonb),
    'assets',coalesce((
      select jsonb_agg(jsonb_build_object(
        'asset_key',a.asset_key,
        'version',a.version,
        'asset_type',a.asset_type,
        'status',a.status,
        'mime_type',a.mime_type,
        'sha256',a.sha256,
        'width_px',a.width_px,
        'height_px',a.height_px,
        'physical_width_mm',a.physical_width_mm,
        'physical_height_mm',a.physical_height_mm,
        'source_ref',a.source_ref
      ) order by a.asset_key,a.version desc)
      from portal_private.owner_canonical_document_assets a
      where a.status='ACTIVE'
    ),'[]'::jsonb),
    'generation_preflight',portal_private.owner_document_generation_preflight_v1(null),
    'source_lock_required',true,
    'invent_or_redraw_assets_prohibited',true
  )
$function$;
