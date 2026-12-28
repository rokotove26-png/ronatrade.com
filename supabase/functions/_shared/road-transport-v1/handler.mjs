import {roadProjection} from './projection.mjs';
const origins=new Set(['https://ronaoil.com','https://www.ronaoil.com']);
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const pick=(r)=>String(r||'').trim();
function respond(body,status=200,base){const h=new Headers(base?.headers);h.delete('content-length');h.delete('etag');h.set('cache-control','no-store');h.set('content-type','application/json; charset=utf-8');return new Response(JSON.stringify(body),{status,headers:h})}
async function scopes(sql,ctx,clientId,contractId){
 if(!clientId||!contractId||!ctx?.roles?.includes('CLIENT'))return [];
 const imp=ctx.impersonation?.effectiveRole==='CLIENT'?ctx.impersonation:null,bound=imp?.targetClientKey||null;
 if(imp&&!uuid.test(bound))return [];
 if(imp?.subjectMode==='ADMIN_ENTITY'&&imp.readOnly===true){return sql`select cl.id::text client_key,ct.id::text contract_key,true as preview from portal_private.clients cl join portal_private.contracts ct on ct.client_key=cl.id where cl.id=${bound}::uuid and cl.client_id=${clientId} and ct.contract_id=${contractId} and cl.lifecycle_state::text='ACTIVE' and cl.authority_state::text not in ('REJECTED','SUPERSEDED') and ct.lifecycle_state::text not in ('ARCHIVED','SUPERSEDED') and ct.authority_state::text<>'REJECTED' limit 2`;}
 if(!uuid.test(ctx.user))return [];
 return sql`select distinct cl.id::text client_key,ct.id::text contract_key,false as preview from portal_private.client_user_bindings b join portal_private.clients cl on cl.id=b.client_key join portal_private.contracts ct on ct.id=b.contract_key and ct.client_key=cl.id where b.user_id=${ctx.user}::uuid and (${bound}::uuid is null or cl.id=${bound}::uuid) and b.status::text='ACTIVE' and b.revoked_at is null and cl.client_id=${clientId} and ct.contract_id=${contractId} and portal_private.client_user_has_contract_access(${ctx.user}::uuid,ct.id,now()) limit 2`;
}
async function roadRows(sql,ctx,scope,admin){
 const deals=admin?await sql`select id::text id,deal_id,v,road_destination_address from portal_private.deals where v='road' and lifecycle_state::text='ACTIVE'`:
 scope.preview?await sql`select id::text id,deal_id,v,road_destination_address from portal_private.deals where v='road' and client_key=${scope.client_key}::uuid and contract_key=${scope.contract_key}::uuid and lifecycle_state::text='ACTIVE'`:
 await sql`select id::text id,deal_id,v,road_destination_address from portal_private.deals where v='road' and client_key=${scope.client_key}::uuid and contract_key=${scope.contract_key}::uuid and lifecycle_state::text='ACTIVE' and portal_private.client_user_has_deal_access(${ctx.user}::uuid,id,now())`;
 const keys=deals.map(d=>d.id);if(!keys.length)return {deals,assignments:[],positions:[],plans:[]};
 const assignments=await sql`select va.id::text id,va.deal_key::text deal_key,va.vehicle_number,va.actual_load_tonnes,va.cmr_number,va.active_from,va.active_until,va.revoked_at from portal_private.road_vehicle_assignments_v1 va where va.deal_key=any(${keys}::uuid[])`;
 const ids=assignments.map(a=>a.id);
 // Bound each individual actual-only route (latest verified 500 points per vehicle), never a global/unscoped query.
 const positions=ids.length?await sql`select assignment_key::text assignment_key,source_kind,observed_at,longitude,latitude from (select p.*,row_number() over(partition by assignment_key order by observed_at desc,received_at desc) rn from portal_private.road_positions_v1 p where assignment_key=any(${ids}::uuid[])) q where rn<=500 order by observed_at asc,received_at asc`:[];
 const plans=await sql`select deal_key::text deal_key,plan_geojson from portal_private.road_route_authority_v1 where deal_key=any(${keys}::uuid[])`;
 return {deals,assignments,positions,plans};
}
// Internal management is deliberately separate from client monitoring: no credential or private source is returned to a client.
async function roadManagement(sql,dealId){
 if(!dealId||dealId.length>160)return null;
 const rows=await sql`select id::text id,deal_id from portal_private.deals where deal_id=${dealId} and v='road' and lifecycle_state::text='ACTIVE' and closed_at is null`;
 if(rows.length!==1)return null;const key=rows[0].id;
 const documents=await sql`select doc.id::text document_key,doc.document_id,doc.authoritative_filename,upper(doc.document_type) document_kind,coalesce(odd.checked_by_admin,false) checked_by_admin from portal_private.deals d join portal_private.documents doc on doc.deal_key=d.id and doc.client_key=d.client_key and doc.contract_key=d.contract_key join portal_private.document_versions dv on dv.id=doc.current_version_id and dv.document_key=doc.id left join portal_private.owner_deal_documents odd on odd.document_key=doc.id and odd.deal_key=d.id and odd.document_kind='CMR' where d.id=${key}::uuid and doc.lifecycle_state::text='ACTIVE' and doc.authority_state::text in ('CONFIRMED','VERIFIED') and dv.is_current and dv.is_effective and dv.lifecycle_state::text='ACTIVE' and dv.authority_state::text in ('CONFIRMED','VERIFIED') and upper(doc.document_type) in ('CMR','ROAD_VEHICLE_ASSIGNMENT_SOURCE','ROAD_ROUTE_SOURCE','ROAD_CARRIER_POSITION_REPORT','ROAD_TRACKING_CONSENT','ROAD_DELIVERY_MANIFEST') order by doc.created_at desc`;
 const assignments=await sql`select id::text assignment_id,vehicle_number,actual_load_tonnes,cmr_number,active_from,active_until,revoked_at,(device_token_sha256 is not null) device_enrolled from portal_private.road_vehicle_assignments_v1 where deal_key=${key}::uuid order by vehicle_number`;
 return {contract:'RONA_ADMIN_ROAD_MANAGEMENT_V1',dealId,documents,assignments};
}
async function roadAdminDocuments(sql){return sql`select d.deal_id,doc.document_id,doc.authoritative_filename,'CMR'::text document_kind,odd.checked_by_admin,odd.checked_at,doc.created_at from portal_private.owner_deal_documents odd join portal_private.deals d on d.id=odd.deal_key and d.v='road' join portal_private.documents doc on doc.id=odd.document_key and doc.deal_key=d.id and doc.client_key=d.client_key and doc.contract_key=d.contract_key join portal_private.document_versions dv on dv.id=doc.current_version_id and dv.document_key=doc.id where odd.document_kind='CMR' and upper(doc.document_type)='CMR' and doc.lifecycle_state::text='ACTIVE' and doc.authority_state::text in ('CONFIRMED','VERIFIED') and dv.is_current and dv.is_effective and dv.lifecycle_state::text='ACTIVE' and dv.authority_state::text in ('CONFIRMED','VERIFIED') order by doc.created_at desc`;}
const mode=v=>v==='road'?'road':v==='rail'?'rail':null;
function attachTransport(rows,index,key){for(const x of Array.isArray(rows)?rows:[]){const id=pick(x[key]);const m=index.get(id);if(!m||!mode(m.v))throw new Error('TRANSPORT_PROJECTION_MISMATCH');x.v=m.v;if(m.v==='road'&&Object.hasOwn(m,'road_destination_address'))x.destination_address=m.road_destination_address;}}
export function createRoadTransportHandler(delegate,{sql,authenticate,apiRoute,enabled=false,applicationsReady=false,deliveredReady=false,adminWritesReady=false}){
 return async(req,info)=>{
  const url=new URL(req.url),route=apiRoute(url),get=req.method==='GET';
  // A disabled capability is an API boundary, not just a disabled browser button.
  // Keep the existing rail path and unrelated events exactly delegated.
  if(req.method==='POST'&&['/v1/client/applications','/v1/events'].includes(route)){
   const body=await req.clone().json().catch(()=>null),standard=route==='/v1/client/applications',delivered=!standard&&(body?.payload?.message_type==='DELIVERED_PRICE_CALCULATION_REQUEST_V1'||body?.authority_domain==='PRICE_CALCULATION');
   if(standard||delivered){const top=standard?body?.v:undefined,nested=standard?body?.applicationDetails?.v:body?.payload?.v;
    if([top,nested].some(x=>x!==undefined&&x!=='rail'&&x!=='road'))return respond({ok:false,code:'TRANSPORT_MODE_INVALID'},400);
    if(standard&&(top??'rail')!==(nested??'rail'))return respond({ok:false,code:'TRANSPORT_SOURCE_CONFLICT'},409);
    if((top==='road'||nested==='road')&&(!enabled||!applicationsReady||(delivered&&!deliveredReady)))return respond({ok:false,code:'TRANSPORT_WRITE_CONTRACT_NOT_CONFIRMED'},409);
   }
  }
  const adminCap=get&&route==='/v1/admin/road-capabilities',management=get&&route==='/v1/admin/road-management',documents=get&&route==='/v1/admin/road-documents',canonical=get&&['/v1/client/road-canonical','/v1/admin/road-canonical'].includes(route),cap=get&&route==='/v1/client/applications/capabilities'&&!!url.searchParams.get('clientId');
  const enrich=get&&['/v1/client/context','/v1/client/prices','/v1/client/bootstrap','/v1/client/deals'].includes(route);
  if(!adminCap&&(!enabled||(!canonical&&!management&&!documents&&!cap&&!enrich)))return delegate(req,info);
  const origin=req.headers.get('origin');if(origin&&!origins.has(origin))return respond({ok:false,code:'ORIGIN_DENIED'},403);
  try{
   const ctx=await authenticate(req);if(!ctx?.auth||!ctx?.sid)return respond({ok:false,code:'PORTAL_ACCESS_DENIED'},401);
   const admin=adminCap||management||documents||route==='/v1/admin/road-canonical',clientId=pick(url.searchParams.get('clientId')),contractId=pick(url.searchParams.get('contractId'));
   if(admin){if(!ctx.roles?.includes('ADMIN')||ctx.impersonation)return respond({ok:false,code:'ROLE_MISMATCH'},403);}
   else if(!ctx.roles?.includes('CLIENT'))return respond({ok:false,code:'ROLE_MISMATCH'},403);
   if(adminCap)return respond({ok:true,data:{contract:'RONA_ADMIN_ROAD_CAPABILITIES_V1',road_admin_write_supported:Boolean(enabled&&applicationsReady&&adminWritesReady),road_document_upload_supported:Boolean(enabled&&adminWritesReady)}});
   if(management){if(!adminWritesReady||!applicationsReady)return respond({ok:false,code:'TRANSPORT_WRITE_CONTRACT_NOT_CONFIRMED'},409);const data=await roadManagement(sql,pick(url.searchParams.get('dealId')));return data?respond({ok:true,data}):respond({ok:false,code:'ROAD_DEAL_REQUIRED'},404);}
   if(documents)return respond({ok:true,data:{contract:'RONA_ADMIN_ROAD_DOCUMENTS_V1',documents:await roadAdminDocuments(sql)}});
   let scope=null;if(!admin&&route!=='/v1/client/bootstrap'){const rows=await scopes(sql,ctx,clientId,contractId);if(rows.length!==1)return respond({ok:false,code:'CLIENT_CONTEXT_NOT_AUTHORIZED'},403);scope=rows[0]}
   if(canonical){const {deals,assignments,positions,plans}=await roadRows(sql,ctx,scope,admin);const data=roadProjection(deals,assignments,positions,plans,{clientId,contractId});if(admin){delete data.clientRoadAuthority;data.roadAuthority={scope:'AUTHENTICATED_ADMIN'};}return respond({ok:true,data});}
   const base=await delegate(req,info);if(!base.ok)return base;const payload=await base.clone().json();
   if(cap){const writable=scope&&!scope.preview&&!ctx.impersonation?.readOnly;payload.data={client_id:clientId,contract_id:contractId,road_application_supported:Boolean(writable&&applicationsReady),road_delivered_quote_supported:Boolean(writable&&deliveredReady)};return respond(payload,base.status,base);}
   // Only append transport to IDs already present in the authenticated canonical response; no new rows exposed.
   const data=payload.data||payload;
   const priceRows=[...(Array.isArray(data.prices)?data.prices:[]),...(Array.isArray(data.price_authority)?data.price_authority:[])];
   const priceIds=[...new Set(priceRows.map(p=>pick(p.publication_item_id||p.id)))];
   if(priceIds.length){if(priceIds.some(id=>!uuid.test(id)))throw new Error('TRANSPORT_PRICE_ID_INVALID');const rows=await sql`select id::text id,v from portal_private.publication_items where id=any(${priceIds}::uuid[])`;
    const index=new Map(rows.map(x=>[x.id,x]));for(const p of priceRows){const v=index.get(pick(p.publication_item_id||p.id))?.v;if(!mode(v))throw new Error('TRANSPORT_PRICE_PROJECTION_MISMATCH');p.v=v;}}
   if(route!=='/v1/client/bootstrap'){
    const deals=Array.isArray(data.deals)?data.deals:[];const dealIds=[...new Set(deals.map(d=>pick(d.deal_id)).filter(Boolean))];
    if(dealIds.length){const rows=await sql`select deal_id,v,road_destination_address from portal_private.deals where deal_id=any(${dealIds}::text[]) and client_key=${scope.client_key}::uuid and contract_key=${scope.contract_key}::uuid`;attachTransport(deals,new Map(rows.map(d=>[d.deal_id,d])),'deal_id');}
    if(data.contract)data.contract.road_monitoring_supported=true;
   }
   return respond(payload,base.status,base);
  }catch(_error){return respond({ok:false,code:'ROAD_TRANSPORT_AUTHORITY_UNAVAILABLE'},503)}
 };
}
