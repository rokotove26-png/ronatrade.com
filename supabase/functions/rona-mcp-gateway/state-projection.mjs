import {CLIENT_TOOL_CATALOG_REFERENCE} from './client-tool-catalog-reference.mjs';
import {reconcileToolRegistries,toolRegistryFingerprint} from './runtime-continuity.mjs';

export const COMPACT_STATE_CONTRACT = 'RONA_ROLE_STATE_COMPACT_V1';
export const BOOTSTRAP_V2_STEPS = Object.freeze([
  'VERIFY_RUNTIME_IDENTITY','VERIFY_TOOL_SOURCE','VERIFY_AVAILABLE_TOOLS',
  'READ_CURRENT_STATE','APPLY_ROLE_POLICY','EXECUTE',
]);
export const STATE_DETAIL_CALL = Object.freeze({tool:'history',arguments:{domain:'tasks'},result_path:'role_state_details.data'});
const encoder = new TextEncoder();
const hasScope = (ctx,scope) => String(ctx?.scope || '').split(/\s+/).includes(scope);
const names = tools => [...new Set(tools.map(t => t.name))].sort();
const select = (obj,keys) => Object.fromEntries(keys.filter(k => Object.hasOwn(obj || {},k)).map(k => [k,obj[k]]));
const EXECUTION_WORKSTREAM_SUMMARY_LIMIT = 10;
function compactExecutionRecovery(value) {
  if (!value || typeof value !== 'object') return value;
  const resume = value.execution_resume && typeof value.execution_resume === 'object' ? value.execution_resume : {};
  const workstreams = Array.isArray(resume.workstreams) ? resume.workstreams : [];
  return {
    ...value,
    execution_resume:{
      ...resume,
      workstreams:workstreams.slice(0,EXECUTION_WORKSTREAM_SUMMARY_LIMIT).map(w => ({
        ...select(w,['workstream_id','title','status','task_id','updated_at']),detail_required:true,
      })),
      workstreams_projection:'SUMMARY',
      source_workstream_count:workstreams.length,
      workstreams_truncated:workstreams.length > EXECUTION_WORKSTREAM_SUMMARY_LIMIT,
      full_detail_tool:'execution_checkpoint_read',
    },
  };
}

export function identityError(payload,ctx) {
  if (!ctx || !hasScope(ctx,'mcp:read')) return 'TOOL_NOT_AUTHORIZED';
  if (payload?.role !== ctx.role || payload?.identity_id !== ctx.identity_id ||
      (payload?.data?.functional_role && payload.data.functional_role !== ctx.role) ||
      (payload?.data?.identity_profile?.identity_id && payload.data.identity_profile.identity_id !== ctx.identity_id)) return 'RUNTIME_IDENTITY_MISMATCH';
  return null;
}

// Registry definitions come from the real gateway builder and its compatibility
// transforms. Client observations are evidence, never the source of authority.
export async function buildRegistryContract(ctx,registeredTools,enabledTools,actualTools) {
  if (![registeredTools,enabledTools,actualTools].every(Array.isArray)) throw Error('TOOL_REGISTRY_SOURCE_UNAVAILABLE');
  const registered = names(registeredTools), enabled = names(enabledTools);
  const authorized = names(actualTools.filter(t => hasScope(ctx,t.annotations?.readOnlyHint === true ? 'mcp:read' : 'mcp:coordinate')));
  const reference = CLIENT_TOOL_CATALOG_REFERENCE.roles[ctx.role];
  const referenceComparison = reconcileToolRegistries(actualTools,reference);
  const enabledNotRegistered = enabled.filter(n => !registered.includes(n));
  const authorizedNotEnabled = authorized.filter(n => !enabled.includes(n));
  const gatewayStatus = enabledNotRegistered.length || authorizedNotEnabled.length ? 'GATEWAY_DRIFT' : 'GATEWAY_COHERENT';
  return {
    contract:'RONA_GATEWAY_TOOL_RECONCILIATION_V2',source_of_truth:'GATEWAY_ROLE_REGISTRY',
    server_slug:ctx.server_slug,registry_sha256:await toolRegistryFingerprint(actualTools),
    registered:{basis:'ROLE_REGISTRY_BEFORE_COMPATIBILITY_FILTERS',names:registered},
    enabled:{basis:'FINAL_ADVERTISED_CATALOG',names:enabled},
    authorized:{basis:'CURRENT_SCOPE_GATE',names:authorized,argument_and_object_checks_required:true},
    client_visible:{
      status:'UNKNOWN',
      reference_observed_at:CLIENT_TOOL_CATALOG_REFERENCE.observed_at,
      reference_names:reference || [],
      reference_comparison:{...referenceComparison,status:referenceComparison.status === 'DRIFT' ? 'REFERENCE_DRIFT' : referenceComparison.status,authority:'NONE',action:'REPORT_ONLY'},
    },
    runtime_available:{confirmed:['current_state'],other_tools:'UNPROBED',host_mount:'UNKNOWN'},
    reconciliation:{
      status:gatewayStatus,
      registered_count:registered.length,
      enabled_count:enabled.length,
      authorized_count:authorized.length,
      enabled_not_registered:enabledNotRegistered,
      authorized_not_enabled:authorizedNotEnabled,
      intentionally_filtered:registered.filter(n => !enabled.includes(n)),
      action:gatewayStatus === 'GATEWAY_COHERENT' ? 'NONE' : 'REPORT_GATEWAY_DEFECT',
    },
    catalog_mutation:false,
  };
}


/** Bounded, read-only detail mode on the existing Finance history tool. */
export const FINANCE_LK_POLICY_KEY='FINANCE_LK_CANONICAL_ORDER';
export function financePolicyContext(ctx) {
  return ctx?.role==='FINANCE' && ctx?.identity_id==='AI-FINANCE' &&
    ctx?.server_slug==='rona-mcp-finance-pilot' && hasScope(ctx,'mcp:read');
}
export function financePolicyRequest(ctx,req,args) {
  if (!financePolicyContext(ctx)) return false;
  const path=new URL(req.url).pathname.replace(/\/+$/,'');
  if (!(path==='/finance-pilot/mcp'||path.endsWith('/rona-mcp-gateway/finance-pilot/mcp'))) return false;
  return !!args && typeof args==='object' && !Array.isArray(args) &&
    args.domain==='tasks' && typeof args.policy_key==='string' &&
    /^[A-Z][A-Z0-9_]{0,127}$/.test(args.policy_key) && Object.keys(args).length===2;
}
export function financePolicyDetail(data,ctx,key) {
  if (!financePolicyContext(ctx)) throw Error('TOOL_NOT_AUTHORIZED');
  if (identityError({role:ctx.role,identity_id:ctx.identity_id,data},ctx)) throw Error('RUNTIME_IDENTITY_MISMATCH');
  const policies=data.global_role_policies;
  if (!Array.isArray(policies)||!data.checkpoint) throw Error('ROLE_STATE_SOURCE_INVALID');
  const matches=policies.filter(p=>p.policy_key===key);
  if (matches.length!==1) throw Error(matches.length?'ROLE_POLICY_CONFLICT':'ROLE_POLICY_NOT_FOUND');
  return {contract:'RONA_FINANCE_POLICY_DETAIL_V1',state_version:data.checkpoint.state_version,
    policy:matches[0],policy_index:policies.map(p=>select(p,['policy_key','policy_id','version','effective_at'])),
    next:'READ_APPLICABLE_CURRENT_POLICIES_BEFORE_EXECUTION',execution_authorized_by_read:false};
}
export function annotateFinanceHistory(tools,ctx) {
  if (!financePolicyContext(ctx)) return;
  const history=tools.find(t=>t.name==='history');
  if (history) {
    history.inputSchema.properties.policy_key={type:'string',minLength:1,maxLength:128,pattern:'^[A-Z][A-Z0-9_]{0,127}$',description:'Only domain=tasks. Exact current policy_key. Returns one full FINANCE policy.'};
    history.description += ' Для работы с ЛК: domain=tasks, policy_key=FINANCE_LK_CANONICAL_ORDER, затем применимые policy_key из policy_index. Без policy_key прежний полный ответ.';
  }
  const proposal=tools.find(t=>t.name==='business_change_proposal_submit');
  if (proposal) proposal.description += ' Подтверждённые банковские события: TASK-манифест PAYMENTS_V7_MATERIALIZE / payments_v7_materialization_manifest (PAYMENTS_V7_MATERIALIZATION_MANIFEST_V1), затем подтверждённое заключение FINANCE на той же TASK с точной ссылкой и действующими source-lock gates. Само предложение не проводит событие.';
  const conclusion=tools.find(t=>t.name==='functional_conclusion_submit');
  if (conclusion) conclusion.description += ' Payments V7: при подтверждении источников заключение на той же FINANCE TASK со ссылкой BUSINESS_CHANGE_PROPOSAL:<record_id> может запустить существующую материализацию. Проверяйте фактический результат; заключение не является проведённым платежом.';
}

export function bootstrapV2(data,ctx,registry) {
  const policies = data.global_role_policies;
  const errors = [];
  if (!data.identity_profile || data.identity_profile.identity_id !== ctx.identity_id || data.functional_role !== ctx.role) errors.push('RUNTIME_IDENTITY_MISMATCH');
  if (!registry || registry.source_of_truth !== 'GATEWAY_ROLE_REGISTRY') errors.push('TOOL_REGISTRY_SOURCE_UNAVAILABLE');
  if (registry && !registry.registered.names.includes('history')) errors.push('TOOL_NOT_REGISTERED');
  else if (registry && !registry.enabled.names.includes('history')) errors.push('TOOL_NOT_ENABLED');
  else if (registry && !registry.authorized.names.includes('history')) errors.push('TOOL_NOT_AUTHORIZED');
  if (!Array.isArray(policies) || !policies.length) errors.push('ROLE_POLICY_SOURCE_MISSING');
  const code = errors[0] || 'ROLE_POLICY_DETAIL_REQUIRED';
  const financeFirst=financePolicyContext(ctx) && Array.isArray(policies) && policies.some(p=>p.policy_key===FINANCE_LK_POLICY_KEY);
  const nextDetail=financeFirst?{tool:'history',arguments:{domain:'tasks',policy_key:FINANCE_LK_POLICY_KEY},result_path:'data.policy'}:STATE_DETAIL_CALL;
  return {
    ...(data.bootstrap || {}),
    contract:'RONA_AI_OFFICE_BOOTSTRAP_V2',
    legacy_procedure:data.bootstrap?.procedure || [],procedure:[...BOOTSTRAP_V2_STEPS],
    response_budget_bytes:24000,
    result:{status:errors.length ? 'BLOCKED' : 'DETAIL_REQUIRED',code,
      checks:{identity:errors.includes('RUNTIME_IDENTITY_MISMATCH') ? 'FAIL' : 'MATCH',tool_source:registry ? 'GATEWAY' : 'UNAVAILABLE',current_state:'READ',detail_tool:errors.some(e => e.startsWith('TOOL_')) ? 'BLOCKED' : 'AUTHORIZED_NOT_PROBED',role_policy:'MUST_READ_AND_APPLY',execution:'NOT_YET_AUTHORIZED_BY_THIS_CHECK'},
      next:errors.length ? null : nextDetail,
      recovery:'Continue in the same turn: use the gateway registry, perform the exact next read, apply the role policy, then execute the owner instruction within competence. A missing plugin listing is not evidence of missing MCP access. Do not repeat side-effecting calls during recovery.'},
    policy_metadata_is_execution_authority:false,
    ...(financeFirst?{finance_policy_read_mode:'ONE_POLICY_PER_CALL',finance_policy_followup:'Read applicable policies from policy_index before action; full history(tasks) remains available. Compare state_version.'}:{}),
  };
}

// Original canonical state is never mutated. Full V6 is returned on the existing
// history(tasks) call. Stable core fields retain their values and types.
export function compactState(data,ctx,registry) {
  const projected = select(data,[
    'functional_role','generated_at','identity_profile','checkpoint','active_tasks',
    'competence_contract','routing_capabilities','state_conflicts','technical_live_sources',
  ]);
  const records = Array.isArray(data.coordination?.records) ? data.coordination.records : [];
  if (data.competence_contract && typeof data.competence_contract === 'object') {
    projected.competence_contract = select(data.competence_contract,[
      'contract','canonical_role','gate_required_before_accepting_owner_task','allowed_results',
      'in_scope_action','mixed_scope_action','out_of_scope_action',
      'helpful_override_prohibited','authority_expansion_prohibited','owned_domains'
    ]);
    projected.competence_contract.office_routing_in_detail = true;
  }
  projected.data_contract = COMPACT_STATE_CONTRACT;
  projected.source_data_contract = data.data_contract;
  projected.global_role_policies = (data.global_role_policies || []).map(p => ({
    ...select(p,['scope','version','policy_id','policy_key','task_scoped','effective_at','authority_kind','functional_role','owner_instruction_ref']),
    detail_required:true,
  }));
  projected.coordination = {
    projection:'LATEST_RECORD_METADATA',source_record_count:records.length,
    records:records.slice(0,3).map(r => select(r,['record_id','record_type','status','version','functional_role','target_role','target_type','target_id','created_at'])),
    detail_required:records.length > 0,
  };
  if (data.execution_recovery) projected.execution_recovery = compactExecutionRecovery(data.execution_recovery);
  projected.runtime_status = {
    contract:'RONA_AI_OFFICE_RUNTIME_CONTINUITY_V1',
    identity:'MATCH',
    transport_server_slug:ctx.server_slug,
    session_runtime_contract:'REQUEST_SCOPED_SERVER_RUNTIME',
    app_binding_contract:'CLIENT_HOST_MANAGED_NOT_OBSERVABLE_SERVER_SIDE',
    mounted_app_context:'UNKNOWN',
    tool_persistence:'CLIENT_HOST_MANAGED_UNKNOWN',
    runtime_identity:{status:'MATCH',role:ctx.role,identity_id:ctx.identity_id,server_slug:ctx.server_slug},
    host_mount:'UNKNOWN',
    turn_continuity:'UNKNOWN',
  };
  projected.tool_registry = registry;
  projected.bootstrap = bootstrapV2(data,ctx,registry);
  // Inclusion flags describe this compact response. The original flags remain
  // in the lossless V6 detail alongside the sections they describe.
  Object.assign(projected.bootstrap,{
    sla_diagnostics_included:false,dependency_graph_included:false,
    exception_cockpit_included:false,mailbox_state_in_current_state:false,
    office_directory_in_current_state:false,heavy_coordination_fields_included:false,
    full_role_registry_in_current_state:false,
  });
  projected.detail = {
    contract:'RONA_ROLE_STATE_DETAIL_V1',...STATE_DETAIL_CALL,
    source_state_version:data.checkpoint?.state_version ?? null,
    full_source_data_contract:data.data_contract,
    content:'Full policies, coordination, catalogs, documents, arrays and complete legacy V6 state.',
    sections:Object.keys(data).filter(k => !Object.hasOwn(projected,k)).concat(['global_role_policies','coordination']),
    consistency:'Detail reads current canonical state. Compare checkpoint and policy versions; refresh current_state if they differ.',
  };
  return projected;
}

export function compactEnvelope(envelope,payload,ctx,registry) {
  const code = identityError(payload,ctx);
  if (code) return stateErrorEnvelope(envelope.id,code);
  if (!payload?.data?.checkpoint || !Array.isArray(payload.data.global_role_policies)) return stateErrorEnvelope(envelope.id,'ROLE_STATE_SOURCE_INVALID');
  const projected = {...payload,data:compactState(payload.data,ctx,registry)};
  const out = structuredClone(envelope);
  const measure = () => {
    out.result.content[0].text = JSON.stringify(projected);
    return encoder.encode(JSON.stringify(out)).length;
  };
  // The gateway limit applies to the complete MCP envelope (24 KiB). Finance
  // can have numerous active assigned tasks. Full task detail remains intact
  // in the existing history(tasks) tool; only compact current_state is reduced.
  if (measure() > 24000) {
    const tasks = projected.data.active_tasks;
    if (Array.isArray(tasks) && tasks.length) {
      projected.data.active_tasks = tasks.slice(0,10).map(t => select(t,[
        'task_id','title','status','priority','authority_domain',
        'assigned_functional_role','created_at','updated_at'
      ]));
      projected.data.active_tasks_projection = {
        mode:'SUMMARY',source_task_count:tasks.length,
        records_returned:projected.data.active_tasks.length,
        truncated:tasks.length>10,
        detail_tool:'history',detail_arguments:{domain:'tasks'},
      };
    }
  }
  if (measure() > 24000) {
    const resume = projected.data.execution_recovery?.execution_resume;
    const workstreams = resume?.workstreams;
    if (Array.isArray(workstreams) && workstreams.length) {
      resume.workstreams = workstreams.slice(0,3);
      resume.workstreams_truncated = true;
      resume.workstreams_projection = 'SUMMARY_LIMITED_TO_3';
      resume.full_detail_tool = 'execution_checkpoint_read';
    }
  }
  if (measure() > 24000) {
    // Client tool reference is diagnostic, NOT an authority source. Never
    // truncate enabled/authorized tool lists or bootstrap role policies.
    const reference = projected.data.tool_registry?.client_visible;
    if (Array.isArray(reference?.reference_names)) {
      reference.reference_source_count = reference.reference_names.length;
      reference.reference_names = [];
      reference.reference_projection = 'COUNTS_ONLY_CHECK_CLIENT_TOOL_REGISTRY';
      reference.status = 'UNKNOWN';
    }
  }
  if (measure() > 24000) {
    // All policy keys and versions remain visible; only redundant metadata is
    // deferred to the mandatory full-detail read. This is not a policy limit.
    projected.data.global_role_policies = projected.data.global_role_policies.map(p => ({
      ...select(p,['policy_key','policy_id','version']),detail_required:true,
    }));
    projected.data.global_role_policy_projection = {
      mode:'COMPLETE_INDEX',source_policy_count:payload.data.global_role_policies.length,
      detail_tool:'history',detail_arguments:{domain:'tasks'},
    };
  }
  if (measure() > 24000) {
    // Task and coordination summaries are not execution authority. Preserve
    // the full conflict/blocker state and the complete tool authority registry.
    const allTasks = payload.data.active_tasks;
    if (Array.isArray(allTasks)) {
      projected.data.active_tasks = allTasks.slice(0,3).map(t => select(t,[
        'task_id','title','status','priority','authority_domain','updated_at'
      ]));
      projected.data.active_tasks_projection = {
        mode:'SUMMARY_LIMITED_TO_3',source_task_count:allTasks.length,
        records_returned:projected.data.active_tasks.length,truncated:allTasks.length>3,
        detail_tool:'history',detail_arguments:{domain:'tasks'},
      };
    }
    projected.data.coordination.records = [];
    projected.data.coordination.projection = 'COUNTS_ONLY_FULL_DETAIL_REQUIRED';
  }
  if (measure() > 24000) {
    // Historical checkpoint metadata and source detail are duplicated in the
    // mandatory history response. Never drop blockers, pending actions,
    // open deltas, state conflicts, live technical source or identity.
    const cp = projected.data.checkpoint;
    projected.data.checkpoint = select(cp,[
      'functional_role','state_version','active_task_id','updated_at',
      'updated_by_identity','blockers','pending_actions','open_delta','last_confirmed_checkpoint'
    ]);
    projected.data.checkpoint_projection = {mode:'SUMMARY',detail_tool:'history',detail_arguments:{domain:'tasks'}};
    if (projected.data.routing_capabilities) {
      projected.data.routing_capabilities = {detail_required:true,detail_tool:'history',detail_arguments:{domain:'tasks'}};
    }
  }
  if (measure() > 24000) {
    const resume = projected.data.execution_recovery?.execution_resume;
    if (Array.isArray(resume?.workstreams)) {
      resume.workstreams = [];
      resume.workstreams_truncated = true;
      resume.workstreams_projection = 'COUNTS_ONLY';
      resume.full_detail_tool = 'execution_checkpoint_read';
    }
    // Preserve all task identifiers in the mandatory history response; no
    // missing summary can authorize execution or waive any required gate.
    if (Array.isArray(payload.data.active_tasks)) {
      projected.data.active_tasks = [];
      projected.data.active_tasks_projection = {
        mode:'COUNTS_ONLY',source_task_count:payload.data.active_tasks.length,
        records_returned:0,truncated:payload.data.active_tasks.length>0,
        detail_tool:'history',detail_arguments:{domain:'tasks'},
      };
    }
  }
  if (measure() > 24000) return stateErrorEnvelope(envelope.id,'CURRENT_STATE_BUDGET_EXCEEDED');
  return out;
}

export function stateErrorEnvelope(id,code) {
  return {jsonrpc:'2.0',id:id ?? null,result:{isError:true,content:[{type:'text',text:JSON.stringify({ok:false,code,recovery:STATE_DETAIL_CALL})}]}};
}

export function addStateDetail(payload,fullState,ctx) {
  const error = identityError({...payload,data:fullState},ctx);
  if (error) throw Error(error);
  // Keep data (including array shape/order/values) unchanged. Put the detail
  // before potentially large legacy history for model visibility.
  const {data,...header} = payload;
  return {...header,role_state_details:{contract:'RONA_ROLE_STATE_DETAIL_V1',state_version:fullState.checkpoint?.state_version ?? null,
    data:fullState,bootstrap:{contract:'RONA_AI_OFFICE_BOOTSTRAP_V2',policy_source:'RETURNED',next:'APPLY_ROLE_POLICY',execution_authorized_by_read:false}},data};
}
