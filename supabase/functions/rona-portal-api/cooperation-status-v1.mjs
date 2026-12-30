// Display-only, exact current cooperation state. Never return private risk
// facts, reasons, findings, timestamps, suspension event/identity or card UUID.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const valid=(v,max)=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=max;
function roleScope(c,role){
 if(!c||!Array.isArray(c.roles)||!c.roles.includes(role)||!uuid.test(String(c.user||'')))return null;
 const imp=c.impersonation;if(!imp)return {bound:null,adminEntity:false};
 const bound=role==='CLIENT'?imp.targetClientKey:imp.targetAgentPersonKey;
 if(imp.effectiveRole!==role||!uuid.test(String(bound||''))||!['PORTAL_USER','ADMIN_ENTITY'].includes(imp.subjectMode))return null;
 return {bound,adminEntity:imp.subjectMode==='ADMIN_ENTITY'};
}
export async function readClientCooperationStatus(db,c,clientId,contractId){
 const scope=roleScope(c,'CLIENT');if(!scope||!valid(clientId,80)||!valid(contractId,120))return null;
 const rows=scope.adminEntity?await db`
   select distinct cl.client_id,ct.contract_id,portal_private.risk_monitor_company_suspended_v1(cl.id) suspended
   from portal_private.clients cl join portal_private.contracts ct on ct.client_key=cl.id
   where cl.id=${scope.bound}::uuid and cl.client_id=${clientId} and ct.contract_id=${contractId}
    and cl.lifecycle_state='ACTIVE' and cl.authority_state not in ('REJECTED','SUPERSEDED')
    and ct.lifecycle_state not in ('ARCHIVED','SUPERSEDED') and ct.authority_state<>'REJECTED'
    and exists(select 1 from portal_private.client_card_profiles cp where cp.client_key=cl.id)
   limit 2
 `:await db`
   select distinct cl.client_id,ct.contract_id,portal_private.risk_monitor_company_suspended_v1(cl.id) suspended
   from portal_private.client_user_bindings b join portal_private.clients cl on cl.id=b.client_key
   join portal_private.contracts ct on ct.id=b.contract_key and ct.client_key=cl.id
   where b.user_id=${c.user}::uuid and cl.client_id=${clientId} and ct.contract_id=${contractId}
    and (${scope.bound}::uuid is null or cl.id=${scope.bound}::uuid)
    and portal_private.client_user_has_contract_access(${c.user}::uuid,ct.id,now())
    and cl.lifecycle_state='ACTIVE' and cl.authority_state not in ('REJECTED','SUPERSEDED')
    and exists(select 1 from portal_private.client_card_profiles cp where cp.client_key=cl.id)
   limit 2
 `;
 if(rows.length!==1||rows[0].client_id!==clientId||rows[0].contract_id!==contractId||typeof rows[0].suspended!=='boolean')return null;
 return {client_id:clientId,contract_id:contractId,suspended:rows[0].suspended};
}
export async function readAgentCooperationStatus(db,c){
 const scope=roleScope(c,'AGENT');if(!scope)return null;
 const rows=await db`select a.agent_person_id,portal_private.risk_monitor_agent_suspended_v1(a.agent_card_id) suspended
  from portal_private.risk_monitor_agent_card_scope_v7(${c.user}::uuid,${scope.bound}::uuid,${scope.adminEntity}::boolean) a limit 2`;
 if(rows.length!==1||!valid(rows[0].agent_person_id,160)||typeof rows[0].suspended!=='boolean')return null;
 return {agent_person_id:rows[0].agent_person_id,suspended:rows[0].suspended};
}
