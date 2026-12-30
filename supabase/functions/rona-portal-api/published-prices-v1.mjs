// Published selling data: scope and suspension checked in same SQL statement.
// No draft, historic book, source, supplier, purchase or passport reference.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const valid=(v,max)=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=max;
function roleScope(c,role){
 if(!c||!Array.isArray(c.roles)||!c.roles.includes(role)||!uuid.test(String(c.user||'')))return null;
 const imp=c.impersonation;if(!imp)return {bound:null,adminEntity:false};
 const bound=role==='CLIENT'?imp.targetClientKey:imp.targetAgentPersonKey;
 if(imp.effectiveRole!==role||!uuid.test(String(bound||''))||!['PORTAL_USER','ADMIN_ENTITY'].includes(imp.subjectMode))return null;
 return {bound,adminEntity:imp.subjectMode==='ADMIN_ENTITY'};
}
export async function readClientPublishedPrices(db,c,clientId,contractId){
 const scope=roleScope(c,'CLIENT');if(!scope||!valid(clientId,80)||!valid(contractId,120))return null;
 const rows=scope.adminEntity?await db`
   select distinct cl.client_id,ct.contract_id,case when not portal_private.risk_monitor_company_suspended_v1(cl.id) then portal_private.formula_price_published_sales_v1('CLIENT') end data
   from portal_private.clients cl join portal_private.contracts ct on ct.client_key=cl.id
   where cl.id=${scope.bound}::uuid and cl.client_id=${clientId} and ct.contract_id=${contractId}
    and cl.lifecycle_state='ACTIVE' and cl.authority_state in ('CONFIRMED','VERIFIED')
    and ct.contract_status='ACTIVE' and ct.lifecycle_state='ACTIVE' and ct.authority_state in ('CONFIRMED','VERIFIED')
    and ct.signed_contract_confirmed_at is not null and nullif(btrim(ct.current_external_contract_number),'') is not null
    and (ct.effective_from is null or ct.effective_from<=now()::date) and (ct.effective_to is null or ct.effective_to>=now()::date)
    and exists(select 1 from portal_private.client_card_profiles cp where cp.client_key=cl.id)
   limit 2
 `:await db`
   select distinct cl.client_id,ct.contract_id,case when not portal_private.risk_monitor_company_suspended_v1(cl.id) then portal_private.formula_price_published_sales_v1('CLIENT') end data
   from portal_private.client_user_bindings b join portal_private.clients cl on cl.id=b.client_key
   join portal_private.contracts ct on ct.id=b.contract_key and ct.client_key=cl.id
   where b.user_id=${c.user}::uuid and cl.client_id=${clientId} and ct.contract_id=${contractId}
    and (${scope.bound}::uuid is null or cl.id=${scope.bound}::uuid)
    and portal_private.client_user_has_contract_access(${c.user}::uuid,ct.id,now())
    and cl.lifecycle_state='ACTIVE' and cl.authority_state not in ('REJECTED','SUPERSEDED')
    and exists(select 1 from portal_private.client_card_profiles cp where cp.client_key=cl.id)
   limit 2
 `;
 if(rows.length!==1||rows[0].client_id!==clientId||rows[0].contract_id!==contractId||rows[0].data?.source!=='FORMULA_PRICE_PUBLICATION_V1')return null;
 return rows[0].data;
}
export async function readAgentPublishedPrices(db,c){
 const scope=roleScope(c,'AGENT');if(!scope)return null;
 const rows=await db`select a.agent_person_id,case when not portal_private.risk_monitor_agent_suspended_v1(a.agent_card_id) then portal_private.formula_price_published_sales_v1('AGENT') end data
  from portal_private.risk_monitor_agent_card_scope_v7(${c.user}::uuid,${scope.bound}::uuid,${scope.adminEntity}::boolean) a limit 2`;
 if(rows.length!==1||!valid(rows[0].agent_person_id,160)||rows[0].data?.source!=='FORMULA_PRICE_PUBLICATION_V1')return null;
 return rows[0].data;
}
