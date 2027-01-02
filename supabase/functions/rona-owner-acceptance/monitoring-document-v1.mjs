import {readMonitoringSmgsRows,smgsProjection} from './monitoring-smgs-read-v1.mjs';
/* Monitoring uses a distinct exact deal/contract document reader. No new
   document authority, upload, download receipt or commercial transition. */
const kinds=new Set(['ADDENDUM','SIGNED_ADDENDUM','INVOICE','CMR','SMGS_DELIVERY_STAMP','SMGS_EMPTY_WAGONS','EMPTY_WAGON_RETURN_INSTRUCTION','EMPTY_WAGON_RETURN_RAIL_CODES']);
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[0-9a-f]{12}$/i;
const txt=(x,max)=>typeof x==='string'&&x===x.trim()&&x.length>0&&x.length<=max&&!/[\x00-\x1f\x7f]/.test(x);
const deny=(code='MONITORING_DOCUMENT_ACCESS_DENIED',status=403)=>Object.assign(new Error(code),{status});
export const monitoringDocumentPath=path=>{const m=path.match(/^\/(admin|client)\/monitoring\/deals\/([^/]+)\/([^/]+)\/([^/]+)\/documents\/([^/]+)\/download$/);if(!m)return null;try{const [clientId,contractId,dealId,documentId]=m.slice(2).map(decodeURIComponent);if(!txt(clientId,80)||!txt(contractId,120)||!/^DEAL-\d{4}-\d{3,}$/.test(dealId)||!txt(documentId,240))throw Error();return {role:m[1],clientId,contractId,dealId,documentId};}catch{throw deny('MONITORING_DOCUMENT_SCOPE_INVALID',400);}};
export async function readMonitoringDocument({sql,clientScope,signPdf,storageOrigin,bucket,getBytes},ctx,input){
 if(!input||!['admin','client'].includes(input.role)||!txt(input.clientId,80)||!txt(input.contractId,120)||!/^DEAL-\d{4}-\d{3,}$/.test(input.dealId)||!txt(input.documentId,240)||!ctx?.roles?.includes(input.role.toUpperCase())||!uuid.test(ctx.userId||'')||!uuid.test(ctx.actorUserId||'')||!uuid.test(ctx.sessionId||'')||!uuid.test(ctx.actorAuthUserId||''))throw deny();
 const admin=input.role==='admin',imp=ctx.impersonation;
 if(admin&&(imp||ctx.actorUserId!==ctx.userId)||!admin&&!imp&&ctx.actorUserId!==ctx.userId)throw deny();
 let scope=null,entity=false;
 if(!admin){if(imp&&(imp.effectiveRole!=='CLIENT'||!['ADMIN_ENTITY','PORTAL_USER'].includes(imp.subjectMode)||!uuid.test(imp.targetClientKey||'')||!ctx.actorRoles?.includes('ADMIN')))throw deny();entity=imp?.subjectMode==='ADMIN_ENTITY';const scopes=(await clientScope(ctx)).filter(s=>s.client_id===input.clientId&&s.contract_id===input.contractId&&uuid.test(s.client_key||'')&&uuid.test(s.contract_key||'')&&(!imp||s.client_key===imp.targetClientKey));if(scopes.length!==1)throw deny();scope=scopes[0];}
 // Every row is joined by exact same current deal AND contract, immutable
 // verified PDF version/storage, and explicit owner deal-document relation.
 // No generic client-key-only lookup or arbitrary storage URL is accepted.
 const smgs=input.documentId.startsWith(input.dealId+'-SMGS-')&&/^[a-f0-9]{32}$/.test(input.documentId.slice(input.dealId.length+6));
 if(smgs&&!admin)throw deny();
 const rows=smgs?await readMonitoringSmgsRows(sql,input,bucket):await sql`select doc.document_id,doc.authoritative_filename,odd.document_kind,so.object_name,so.bucket_id
  from portal_private.deals d
  join portal_private.clients cl on cl.id=d.client_key
  join portal_private.contracts ct on ct.id=d.contract_key and ct.client_key=d.client_key
  join portal_private.owner_deal_documents odd on odd.deal_key=d.id
  join portal_private.documents doc on doc.id=odd.document_key and doc.deal_key=d.id and doc.client_key=d.client_key and doc.contract_key=d.contract_key
  join portal_private.document_versions dv on dv.id=doc.current_version_id and dv.document_key=doc.id
  join portal_private.storage_objects so on so.document_version_key=dv.id and so.client_key=d.client_key and so.contract_key=d.contract_key and so.deal_key=d.id
  where cl.client_id=${input.clientId} and ct.contract_id=${input.contractId} and d.deal_id=${input.dealId} and doc.document_id=${input.documentId}
    and d.lifecycle_state::text in ('ACTIVE','CLOSED') and ((doc.document_type='INVOICE' and doc.source_version='MONITORING_INVOICE_SEND_V1' and portal_private.monitoring_invoice_registered_deal_v1(d.id)) or (not (doc.document_type='INVOICE' and coalesce(doc.source_version,'')='MONITORING_INVOICE_SEND_V1') and d.authority_state::text in ('CONFIRMED','VERIFIED')))
    and upper(doc.document_type)=odd.document_kind and odd.document_kind=any(${[...kinds]}::text[])
    and doc.lifecycle_state::text='ACTIVE' and doc.authority_state::text in ('CONFIRMED','VERIFIED')
    and dv.lifecycle_state::text='ACTIVE' and dv.authority_state::text in ('CONFIRMED','VERIFIED') and dv.is_current and dv.is_effective
    and doc.authoritative_filename=dv.authoritative_filename and so.object_kind='DOCUMENT' and so.storage_state='VERIFIED' and so.content_type='application/pdf' and so.byte_size>0
    and so.bucket_id=${bucket} and so.object_name=dv.storage_path and so.sha256=dv.sha256 and dv.sha256~'^[a-f0-9]{64}$'
    and (odd.document_kind<>'CMR' or d.v='road')
    and (${admin}::boolean or (not (coalesce(doc.source_version,'') IN ('MONITORING_DS_EXTERNAL_ORIGINAL_V1','MONITORING_DS_EXCHANGE_V1') or (upper(doc.document_type) IN ('ADDENDUM','SIGNED_ADDENDUM') and exists(select 1 from portal_private.monitoring_deal_registrations_v1 mon where mon.deal_key=doc.deal_key))) and d.lifecycle_state::text='ACTIVE' and d.client_key=${scope?.client_key??null}::uuid and d.contract_key=${scope?.contract_key??null}::uuid
     and cl.lifecycle_state::text='ACTIVE' and cl.authority_state::text not in ('REJECTED','SUPERSEDED') and ct.lifecycle_state::text not in ('ARCHIVED','SUPERSEDED') and ct.authority_state::text<>'REJECTED'
     and portal_private.risk_monitor_company_suspended_v1(d.client_key) is false
     and (${entity}::boolean or portal_private.client_user_has_deal_access(${ctx.userId}::uuid,d.id,now()))))`;
 if(rows.length!==1)throw deny();const row=rows[0];if(row.document_id!==input.documentId||!(smgs?row.document_kind==='SMGS':kinds.has(row.document_kind))||row.bucket_id!==bucket||!txt(row.authoritative_filename,240)||!row.authoritative_filename.toLowerCase().endsWith('.pdf')||/[\\/]/.test(row.authoritative_filename)||!txt(row.object_name,2000))throw deny('MONITORING_DOCUMENT_SOURCE_CONFLICT',409);
 if(smgs){let proof;try{[proof]=smgsProjection(rows);}catch{throw deny('MONITORING_DOCUMENT_SOURCE_CONFLICT',409);}if(proof?.dealId!==input.dealId||proof.clientId!==input.clientId||proof.contractId!==input.contractId||!getBytes||!/^([a-f0-9]{64})$/.test(row.sha256||''))throw deny('MONITORING_DOCUMENT_SOURCE_CONFLICT',409);
 const bytes=await getBytes(row.object_name);if(!(bytes instanceof Uint8Array)||bytes.length!==Number(row.byte_size)||bytes.length<6||bytes.length>20971520||new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-')throw deny('MONITORING_DOCUMENT_SOURCE_CONFLICT',409);
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(x=>x.toString(16).padStart(2,'0')).join('');if(digest!==row.sha256)throw deny('MONITORING_DOCUMENT_SOURCE_CONFLICT',409);
 // Storage read and hash verification are asynchronous. Revalidate exact current
 // scope, registration, cooperation, version/event and private object before
 // issuing the signed URL; a superseded/revoked source must never be signed.
 const current=await readMonitoringSmgsRows(sql,input,bucket),keys=['deal_key','client_key','contract_key','application_key','event_id','document_key','version_key','object_id','source_version','version_source','deal_id','client_id','contract_id','document_id','authoritative_filename','document_kind','object_name','bucket_id','sha256','byte_size','verified_at'];
 if(current.length!==1||keys.some(k=>row[k]==null||current[0][k]==null||String(row[k])!==String(current[0][k])))throw deny('MONITORING_DOCUMENT_SOURCE_CONFLICT',409);}

 const href=await signPdf(row.bucket_id,row.object_name,row.authoritative_filename,120);let u;try{u=new URL(href);}catch{throw deny('MONITORING_DOCUMENT_SIGNED_URL_FAILED',502);}if(u.protocol!=='https:'||u.origin!==storageOrigin||u.username||u.password||!u.pathname.startsWith('/storage/v1/object/sign/'+bucket+'/')||!u.searchParams.get('token'))throw deny('MONITORING_DOCUMENT_SIGNED_URL_FAILED',502);
 return {clientId:input.clientId,contractId:input.contractId,dealId:input.dealId,documentId:row.document_id,documentKind:row.document_kind,filename:row.authoritative_filename,url:u.href,expiresIn:120};
}
