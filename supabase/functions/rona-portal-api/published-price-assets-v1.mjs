// Role-scoped computed selling history and reviewed passport. The same
// authorized contract/card and suspension predicates as published sales.
import { validLpgReferenceDto } from "../_shared/lpg-reference-dto-v2.mjs";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const valid=(v,max)=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=max;
const source=k=>k==='MONITOR'?'FORMULA_PRICE_PUBLISHED_MONITOR_V1':k==='VERSIONS'?'FORMULA_PRICE_PUBLISHED_VERSIONS_V1':'FORMULA_PRICE_PUBLISHED_PASSPORT_V1';
const validSource=(kind,data)=>kind==='LPG_REFERENCE'?validLpgReferenceDto(data):data?.source===source(kind);
const validRequest=(kind,key)=>['MONITOR','VERSIONS','LPG_REFERENCE'].includes(kind)?key===null:kind==='PASSPORT'&&typeof key==='string'&&/^[a-f0-9]{64}$/.test(key);
// Marker and public reference originate from the same authorized SQL snapshot.
function projection(kind,row){if(kind!=='LPG_REFERENCE')return row.data;const version=Number(row.reference_version);return Number.isSafeInteger(version)&&version>=1?{payload:row.data,referenceVersion:version}:null;}
function roleScope(c,role){
 if(!c||!Array.isArray(c.roles)||!c.roles.includes(role)||!uuid.test(String(c.user||'')))return null;
 const imp=c.impersonation;if(!imp)return {bound:null,adminEntity:false};
 const bound=role==='CLIENT'?imp.targetClientKey:imp.targetAgentPersonKey;
 if(imp.effectiveRole!==role||!uuid.test(String(bound||''))||!['PORTAL_USER','ADMIN_ENTITY'].includes(imp.subjectMode))return null;
 return {bound,adminEntity:imp.subjectMode==='ADMIN_ENTITY'};
}
/** @param {string|null} [key] */
export async function readClientPublishedPriceAssets(db,c,clientId,contractId,kind,key=null){
 const scope=roleScope(c,'CLIENT');if(!scope||!valid(clientId,80)||!valid(contractId,120)||!validRequest(kind,key))return null;
 const rows=scope.adminEntity?await db`
   select distinct cl.client_id,ct.contract_id,case when not portal_private.risk_monitor_company_suspended_v1(cl.id) then case when ${kind}='LPG_REFERENCE' then portal_private.lpg_market_reference_current_v1() when ${kind}='MONITOR' then portal_private.formula_price_published_monitor_v1('CLIENT') when ${kind}='VERSIONS' then portal_private.formula_price_published_versions_v1('CLIENT') else portal_private.formula_price_published_passport_v1('CLIENT',${key}) end end data,case when ${kind}='LPG_REFERENCE' then (select version from public.rona_admin_operations_invalidation_v1 where domain='LPG_REFERENCE_PUBLICATIONS') end reference_version
   from portal_private.clients cl join portal_private.contracts ct on ct.client_key=cl.id
   where cl.id=${scope.bound}::uuid and cl.client_id=${clientId} and ct.contract_id=${contractId}
    and cl.lifecycle_state='ACTIVE' and cl.authority_state in ('CONFIRMED','VERIFIED')
    and ct.contract_status='ACTIVE' and ct.lifecycle_state='ACTIVE' and ct.authority_state in ('CONFIRMED','VERIFIED')
    and ct.signed_contract_confirmed_at is not null and nullif(btrim(ct.current_external_contract_number),'') is not null
    and (ct.effective_from is null or ct.effective_from<=now()::date) and (ct.effective_to is null or ct.effective_to>=now()::date)
    and exists(select 1 from portal_private.client_card_profiles cp where cp.client_key=cl.id)
   limit 2
 `:await db`
   select distinct cl.client_id,ct.contract_id,case when not portal_private.risk_monitor_company_suspended_v1(cl.id) then case when ${kind}='LPG_REFERENCE' then portal_private.lpg_market_reference_current_v1() when ${kind}='MONITOR' then portal_private.formula_price_published_monitor_v1('CLIENT') when ${kind}='VERSIONS' then portal_private.formula_price_published_versions_v1('CLIENT') else portal_private.formula_price_published_passport_v1('CLIENT',${key}) end end data,case when ${kind}='LPG_REFERENCE' then (select version from public.rona_admin_operations_invalidation_v1 where domain='LPG_REFERENCE_PUBLICATIONS') end reference_version
   from portal_private.client_user_bindings b join portal_private.clients cl on cl.id=b.client_key
   join portal_private.contracts ct on ct.id=b.contract_key and ct.client_key=cl.id
   where b.user_id=${c.user}::uuid and cl.client_id=${clientId} and ct.contract_id=${contractId}
    and (${scope.bound}::uuid is null or cl.id=${scope.bound}::uuid)
    and portal_private.client_user_has_contract_access(${c.user}::uuid,ct.id,now())
    and cl.lifecycle_state='ACTIVE' and cl.authority_state not in ('REJECTED','SUPERSEDED')
    and exists(select 1 from portal_private.client_card_profiles cp where cp.client_key=cl.id)
   limit 2
 `;
 if(rows.length!==1||rows[0].client_id!==clientId||rows[0].contract_id!==contractId||!validSource(kind,rows[0].data))return null;
 return projection(kind,rows[0]);
}
/** @param {string|null} [key] */
export async function readAgentPublishedPriceAssets(db,c,kind,key=null){
 const scope=roleScope(c,'AGENT');if(!scope||!validRequest(kind,key))return null;
 const rows=await db`select a.agent_person_id,case when not portal_private.risk_monitor_agent_suspended_v1(a.agent_card_id) then case when ${kind}='LPG_REFERENCE' then portal_private.lpg_market_reference_current_v1() when ${kind}='MONITOR' then portal_private.formula_price_published_monitor_v1('AGENT') when ${kind}='VERSIONS' then portal_private.formula_price_published_versions_v1('AGENT') else portal_private.formula_price_published_passport_v1('AGENT',${key}) end end data,case when ${kind}='LPG_REFERENCE' then (select version from public.rona_admin_operations_invalidation_v1 where domain='LPG_REFERENCE_PUBLICATIONS') end reference_version
  from portal_private.risk_monitor_agent_card_scope_v7(${c.user}::uuid,${scope.bound}::uuid,${scope.adminEntity}::boolean) a limit 2`;
 if(rows.length!==1||!valid(rows[0].agent_person_id,160)||!validSource(kind,rows[0].data))return null;
 return projection(kind,rows[0]);
}

export async function publishedPassportResponse(data,headers={}){
 if(!data||data.source!=='FORMULA_PRICE_PUBLISHED_PASSPORT_V1'||typeof data.bytes64!=='string'||!Number.isInteger(data.expectedBytes)||data.expectedBytes<5||data.expectedBytes>16777216||!/^[a-f0-9]{64}$/.test(data.sha256)||data.bytes64.length>24000000)throw Error('QUALITY_PASSPORT_UNAVAILABLE');
 const bytes=Uint8Array.from(atob(data.bytes64.replace(/\s/g,'')),ch=>ch.charCodeAt(0));
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
 if(bytes.length!==data.expectedBytes||digest!==data.sha256||new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-')throw Error('QUALITY_PASSPORT_UNAVAILABLE');
 const name=data.filename;if(typeof name!=='string'||name!==name.trim()||!/^.+\.pdf$/i.test(name)||/[\x00-\x1f\x7f/\\<>:"|?*]/.test(name)||new TextEncoder().encode(name).length>255||/^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(name))throw Error('QUALITY_PASSPORT_UNAVAILABLE');
 const h=new Headers(headers);h.set('content-type','application/pdf');h.set('content-disposition','inline; filename*=UTF-8\'\''+encodeURIComponent(name).replace(/['()*]/g,ch=>'%'+ch.charCodeAt(0).toString(16).toUpperCase()));h.set('cache-control','private,no-store');h.set('x-content-type-options','nosniff');h.set('x-rona-pdf-sha256',digest);
 return new Response(bytes,{status:200,headers:h});
}
