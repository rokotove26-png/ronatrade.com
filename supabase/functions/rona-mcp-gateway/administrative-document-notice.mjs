// An administrative notice is not authority over a business DOCUMENT.
// Exact recipient and source-record binding only. No signed URL, file bytes,
// business fact, functional conclusion, payment, contract or shipment mutation.
const ROLE_SLUG=Object.freeze({
  FINANCE:'finance-pilot',LEGAL:'legal-pilot',RAIL_LOGISTICS:'rail-logistics-pilot',
  COMMERCIAL_DIRECTOR:'market-analyst-pilot',OPERATIONS_DIRECTOR:'operations-pilot',
});
const ROLE_ID=Object.freeze({
  FINANCE:'AI-FINANCE',LEGAL:'AI-LEGAL',RAIL_LOGISTICS:'AI-RAIL-LOGISTICS',
  COMMERCIAL_DIRECTOR:'AI-COMMERCIAL-DIRECTOR',OPERATIONS_DIRECTOR:'AI-OPERATIONS-DIRECTOR',
});
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DOC=/^RONA-DOC-[0-9]{4}-[0-9]{6}$/;
const IDEM=/^[A-Za-z0-9][A-Za-z0-9._:\/-]{7,159}$/;
const TOOL='document_handoff_reply_submit';
const CONTRACT='ADMINISTRATIVE_DOCUMENT_NOTICE_REPLY_V1';
const text=(x,min,max)=>typeof x==='string'&&x.trim().length>=min&&x.length<=max&&!/[\u0000-\u001F\u007F]/.test(x);
export function noticeRole(ctx) {
  return !!ROLE_ID[ctx?.role]&&ctx.identity_id===ROLE_ID[ctx.role];
}
export function noticeWriteContext(ctx) {
  return noticeRole(ctx)&&ctx.server_slug==='rona-mcp-'+ROLE_SLUG[ctx.role]&&!ctx.qaOnly;
}
export const DOCUMENT_HANDOFF_REPLY_TOOL=Object.freeze({
 name:TOOL,title:'Ответ на адресованное DOCUMENT-уведомление',
 description:'Квитировать точно адресованный ASSISTANT DOCUMENT handoff и вернуть служебный результат ASSISTANT. record_id — UUID исходного HANDOFF_REQUEST. ACKNOWLEDGED или BLOCKED; не юридическое/финансовое заключение, не изменение документа или бизнес-факта. При недоступности оригинала явно указать HOLD. Для передачи проверенного результата профильной роли указать её в тексте note; ASSISTANT выполняет дальнейшую маршрутизацию.',
 inputSchema:{type:'object',properties:{record_id:{type:'string',format:'uuid'},outcome:{type:'string',enum:['ACKNOWLEDGED','BLOCKED']},note:{type:'string',minLength:5,maxLength:3000},evidence_refs:{type:'array',minItems:1,maxItems:20,items:{type:'string',minLength:1,maxLength:200}},idempotency_key:{type:'string',minLength:8,maxLength:160}},required:['record_id','outcome','note','evidence_refs','idempotency_key'],additionalProperties:false},
 annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:true,openWorldHint:false},
 securitySchemes:[{type:'oauth2',scopes:['mcp:coordinate']}],
});
export const NOTICE_SOURCE_SQL=[
 "SELECT d.id::text AS registry_row_uuid,d.registry_number,d.document_type,d.direction,d.document_date,d.title,d.external_number,d.counterparty,",
 "d.authoritative_filename,d.linked_entity_type,d.linked_entity_id,d.functional_owner::text AS registered_by_role,d.status AS source_registry_status,",
 "d.drive_file_id,d.drive_url,d.sha256,d.source_ref,d.updated_at,",
 "c.record_id::text AS exact_handoff_record_id,c.target_role::text AS recipient, c.version AS source_version,",
 "reply.record_id::text AS reply_record_id,reply.status AS reply_status",
 "FROM portal_private.assistant_document_register_v1 d",
 "JOIN portal_private.ai_coordination_records c ON c.target_id IN(d.registry_number,d.id::text)",
 "LEFT JOIN LATERAL (SELECT r.record_id,r.status FROM portal_private.ai_coordination_records r",
 " WHERE r.supersedes_id=c.record_id AND r.tool_name='document_handoff_reply_submit' AND r.record_type='HANDOFF_REQUEST'",
 " AND r.functional_role::text=$2 AND r.target_role::text='ASSISTANT' AND r.target_type='DOCUMENT' AND r.target_id=c.target_id",
 " AND r.qa_only=false AND r.status IN('ACKNOWLEDGED','BLOCKED')",
 " AND r.payload#>>'{document_notice_reply,root_record_id}'=c.record_id::text",
 " AND r.payload#>>'{document_notice_reply,contract}'='ADMINISTRATIVE_DOCUMENT_NOTICE_REPLY_V1'",
 " AND NOT EXISTS(SELECT 1 FROM portal_private.ai_coordination_records n WHERE n.supersedes_id=r.record_id AND n.qa_only=false)",
 " ORDER BY r.created_at DESC,r.record_id DESC LIMIT 1) reply ON TRUE",
 "WHERE (d.registry_number=$1 OR d.id::text=$1) AND ($3::uuid IS NULL OR c.record_id=$3::uuid)",
 "AND d.functional_owner::text='ASSISTANT' AND d.status='REGISTERED'",
 "AND COALESCE(d.authoritative_filename,'') NOT ILIKE 'ANNULLED_DELETED__%'",
 "AND c.record_type='HANDOFF_REQUEST' AND c.functional_role::text='ASSISTANT' AND c.target_role::text=$2 AND c.target_type='DOCUMENT' AND c.qa_only=false AND c.status='REQUESTED'",
 "AND NOT EXISTS(SELECT 1 FROM portal_private.ai_coordination_records n WHERE n.supersedes_id=c.record_id AND n.qa_only=false AND n.record_id IS DISTINCT FROM reply.record_id)",
 "ORDER BY c.created_at DESC,c.record_id DESC LIMIT 1"
].join(" ");
export async function readAdministrativeNoticeMetadata({sql,role,identity_id,document_id,record_id=null}) {
 if(!noticeRole({role,identity_id})||typeof document_id!=='string'||!(UUID.test(document_id)||DOC.test(document_id))||
    (record_id!==null&&!UUID.test(String(record_id))))return null;
 const rows=await sql.unsafe(NOTICE_SOURCE_SQL,[document_id,role,record_id]);
 if(rows.length!==1)return null;
 const d=rows[0];
 if(d.registered_by_role!=='ASSISTANT'||d.recipient!==role||d.source_registry_status!=='REGISTERED'||
    (record_id!==null&&d.exact_handoff_record_id!==record_id))return null;
 return {data:{document_id:d.registry_number,registry_row_uuid:d.registry_row_uuid,source_system:'ASSISTANT_DOCUMENT_REGISTER_V1',
   source_registry_status:d.source_registry_status,access_contract:'ADMINISTRATIVE_HANDOFF_SOURCE_METADATA_V1',metadata_only:true,
   canonical_document_materialized:false,signed_url:null,financial_validation:'NOT_PERFORMED',legal_validation:'NOT_PERFORMED',
   source_document_type:d.document_type,direction:d.direction,document_date:d.document_date,title:d.title,external_number:d.external_number,
   counterparty:d.counterparty,authoritative_filename:d.authoritative_filename,linked_entity_type:d.linked_entity_type,linked_entity_id:d.linked_entity_id,
   source_sha256:d.sha256,source_checksum_asserted_in_registry:typeof d.sha256==='string'&&/^[0-9a-f]{64}$/i.test(d.sha256),
   source_content_verified_by_bridge:false,untrusted_external_metadata:true,
   source_locator:{drive_file_id:d.drive_file_id,drive_url:d.drive_url,access_not_guaranteed:true},
   source_ref:d.source_ref,updated_at:d.updated_at,authorized_handoff_record_id:d.exact_handoff_record_id,
   receipt_status:d.reply_status||'REQUESTED',receipt_record_id:d.reply_record_id||null,
   action_required:'REVIEW_SOURCE_ONLY; USE document_handoff_reply_submit FOR ACKNOWLEDGEMENT OR BLOCKER; NO_AUTO_POST'},
   audit_provenance:{source:'ASSISTANT_DOCUMENT_REGISTER_V1',document_id:d.registry_number,handoff_record_id:d.exact_handoff_record_id,metadata_only:true}};
}
const ROOT_SQL="SELECT c.record_id,c.target_id,c.version,c.payload,c.source_refs,d.registry_number,d.id::text AS registry_row_uuid,d.sha256,d.drive_file_id,d.updated_at FROM portal_private.ai_coordination_records c JOIN portal_private.assistant_document_register_v1 d ON c.target_id IN(d.registry_number,d.id::text) WHERE c.record_id=$1::uuid AND c.record_type='HANDOFF_REQUEST' AND c.functional_role::text='ASSISTANT' AND c.target_role::text=$2 AND c.target_type='DOCUMENT' AND c.status='REQUESTED' AND c.qa_only=false AND d.functional_owner::text='ASSISTANT' AND d.status='REGISTERED' AND COALESCE(d.authoritative_filename,'') NOT ILIKE 'ANNULLED_DELETED__%' FOR UPDATE OF c";
const INSERT_SQL="INSERT INTO portal_private.ai_coordination_records(record_type,functional_role,identity_id,token_id,client_id,server_slug,tool_name,target_type,target_id,target_role,parent_record_id,version,supersedes_id,idempotency_key_hash,payload_hash,source_refs,evidence_refs,payload,status,correlation_id,mcp_request_id,qa_only) VALUES('HANDOFF_REQUEST',$1::portal_private.ai_business_role_enum,$2,$3::uuid,$4,$5,'document_handoff_reply_submit','DOCUMENT',$6,'ASSISTANT'::portal_private.ai_business_role_enum,NULL,$7,$8::uuid,$9,$10,$11::text::jsonb,$12::text::jsonb,$13::text::jsonb,$14,$15::uuid,$16::uuid,false) RETURNING record_id,status,version";
const AUDIT_SQL="INSERT INTO portal_private.ai_coordination_audit_events(functional_role,identity_id,token_id,client_id,server_slug,tool_name,target_type,target_id,correlation_id,mcp_request_id,idempotency_key_hash,payload_hash,result,denial_code,resulting_record_id,resulting_version,qa_only,metadata) VALUES($1::portal_private.ai_business_role_enum,$2,$3::uuid,$4,$5,'document_handoff_reply_submit','DOCUMENT',$6,$7::uuid,$8::uuid,$9,$10,'SUCCESS',null,$11::uuid,$12,false,$13::text::jsonb)";
// Explicit compatibility discriminator, not a DOCUMENT approval or generic scope bypass.
// Old captured catalogs already expose functional_conclusion_submit with a string entity_type.
export function isDocumentNoticeCompatibility(args) {
 return !!args&&typeof args==='object'&&!Array.isArray(args)&&args.entity_type==='DOCUMENT_HANDOFF_RECEIPT';
}
export function normalizeDocumentNoticeCompatibility(a) {
 const keys=['entity_type','entity_id','status','summary','confirmed','open_issues','risks','mandatory_conditions','recommendation','source_refs','idempotency_key'];
 if(!isDocumentNoticeCompatibility(a)||Object.keys(a).length!==keys.length||Object.keys(a).some(k=>!keys.includes(k))||
    !UUID.test(String(a.entity_id||''))||a.confirmed!==false||!['APPROVED_WITH_CONDITIONS','HOLD'].includes(a.status)||
    !text(a.summary,5,2200)||!text(a.recommendation,1,800)||
    !Array.isArray(a.source_refs)||a.source_refs.length<1||a.source_refs.length>20||
    !a.source_refs.every(x=>text(x,1,200))||!a.source_refs.includes('HANDOFF:'+a.entity_id)||
    !IDEM.test(String(a.idempotency_key||'')))return null;
 const sections=[];
 for(const k of ['open_issues','risks','mandatory_conditions']){
  if(!Array.isArray(a[k])||a[k].length>20||!a[k].every(x=>text(x,1,200)))return null;
  if(a[k].length)sections.push(k+': '+a[k].join('; '));
 }
 const note=[a.summary,...sections,'Recommendation: '+a.recommendation].join(' | ');
 if(!text(note,5,3000))return null;
 return {record_id:a.entity_id,outcome:a.status==='HOLD'?'BLOCKED':'ACKNOWLEDGED',note,evidence_refs:a.source_refs,idempotency_key:a.idempotency_key};
}
export function createDocumentNoticeReply({sql,scopeHas,requestIds,rateAllowed,recordMcpEvent,rpcToolResponse,sha256Hex,stableStringify}) {
 return async function reply(ctx,req,msg,segment,transportTool=TOOL) {
  const err=(code,status=403)=>rpcToolResponse(msg.id,{ok:false,code,status},true);
  if(![TOOL,'functional_conclusion_submit'].includes(transportTool)||!noticeWriteContext(ctx)||(segment!==null&&segment!==ROLE_SLUG[ctx.role]))return err('EXACT_NOTICE_RECIPIENT_IDENTITY_REQUIRED');
  if(!scopeHas(ctx.scope,'mcp:read')||!scopeHas(ctx.scope,'mcp:coordinate'))return err('NOTICE_COORDINATION_SCOPE_REQUIRED',401);
  if(!await rateAllowed(ctx))return err('RATE_LIMITED',429);
  const a=msg?.params?.arguments??{};
  const keys=['record_id','outcome','note','evidence_refs','idempotency_key'];
  if(!a||typeof a!=='object'||Array.isArray(a)||Object.keys(a).length!==keys.length||Object.keys(a).some(k=>!keys.includes(k))||
    !UUID.test(String(a.record_id||''))||!['ACKNOWLEDGED','BLOCKED'].includes(a.outcome)||!text(a.note,5,3000)||
    !Array.isArray(a.evidence_refs)||a.evidence_refs.length<1||a.evidence_refs.length>20||!a.evidence_refs.every(x=>text(x,1,200))||!IDEM.test(String(a.idempotency_key||'')))return err('INVALID_ARGUMENTS');
  const ids=requestIds(req), idemHash=await sha256Hex(a.idempotency_key);
  const payloadHash=await sha256Hex(stableStringify({record_id:a.record_id,outcome:a.outcome,note:a.note,evidence_refs:a.evidence_refs}));
  let result;
  try {
   result=await sql.begin(async tx=>{
    await tx.unsafe("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",['DOCUMENT_NOTICE_ROOT:'+a.record_id]);
    await tx.unsafe("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",[ctx.identity_id+'|'+TOOL+'|'+idemHash]);
    const prior=await tx.unsafe("SELECT record_id,status,version,payload_hash FROM portal_private.ai_coordination_records WHERE identity_id=$1 AND tool_name='document_handoff_reply_submit' AND idempotency_key_hash=$2 LIMIT 1",[ctx.identity_id,idemHash]);
    if(prior.length)return prior[0].payload_hash===payloadHash?{record_id:prior[0].record_id,status:prior[0].status,version:prior[0].version,idempotent_replay:true}:{error:'IDEMPOTENCY_CONFLICT'};
    const rows=await tx.unsafe(ROOT_SQL,[a.record_id,ctx.role]);
    if(rows.length!==1)return{error:'NOTICE_NOT_FOUND_OR_NOT_ADDRESSED_TO_ROLE'};
    const d=rows[0];
    const newer=await tx.unsafe("SELECT record_id FROM portal_private.ai_coordination_records WHERE supersedes_id=$1::uuid AND qa_only=false LIMIT 1",[a.record_id]);
    if(newer.length)return{error:'NOTICE_ALREADY_REPLIED_OR_SUPERSEDED'};
    const refs=['HANDOFF:'+a.record_id,'REGISTRY:'+d.registry_number];
    const payload={subject:'Ответ на DOCUMENT handoff '+d.registry_number,note:a.note,outcome:a.outcome,priority:'NORMAL',
       document_notice_reply:{contract:CONTRACT,root_record_id:a.record_id,recipient_role:ctx.role,registry_number:d.registry_number,
         registry_row_uuid:d.registry_row_uuid,registry_sha256_at_reply:d.sha256??null,registry_updated_at:d.updated_at,
         original_notice_status:'REQUESTED',source_bytes_verified_by_gateway:false,
         acknowledgement_only:true,no_business_fact_mutation:true,authority_granted:false,financial_validation:'NOT_PERFORMED_BY_GATEWAY',legal_validation:'NOT_PERFORMED_BY_GATEWAY'}};
    // parent_record_id intentionally NULL: an acknowledgement must not mark the original runtime queue PROCESSED.
    const write=await tx.unsafe(INSERT_SQL,[ctx.role,ctx.identity_id,ctx.token_id,ctx.client_id,ctx.server_slug,d.target_id,Number(d.version)+1,a.record_id,idemHash,payloadHash,JSON.stringify(refs),JSON.stringify(a.evidence_refs),JSON.stringify(payload),a.outcome,ids.correlationId,ids.mcpRequestId]);
    if(write.length!==1)throw Error('NOTICE_RECEIPT_WRITE_FAILED');
    const w=write[0];
    await tx.unsafe(AUDIT_SQL,[ctx.role,ctx.identity_id,ctx.token_id,ctx.client_id,ctx.server_slug,d.target_id,ids.correlationId,ids.mcpRequestId,idemHash,payloadHash,w.record_id,w.version,JSON.stringify({contract:CONTRACT,root_record_id:a.record_id,notification_only:true,no_business_fact_mutation:true})]);
    return {...w,idempotent_replay:false};
   });
  } catch(e) {return err(e?.code==='53300'?'RUNTIME_DB_CONNECTION_LIMIT':'NOTICE_SAFE_WRITE_UNAVAILABLE',503);}
  if(result.error){await recordMcpEvent(ctx,ids,transportTool,'DENIED',200,{code:result.error,source_record_id:a.record_id,operation:TOOL});return err(result.error,/CONFLICT|SUPERSEDED/.test(result.error)?409:403);}
  await recordMcpEvent(ctx,ids,transportTool,'SUCCESS',200,{source_record_id:a.record_id,receipt_record_id:result.record_id,operation:TOOL,contract:CONTRACT,idempotent_replay:result.idempotent_replay});
  return rpcToolResponse(msg.id,{ok:true,role:ctx.role,identity_id:ctx.identity_id,correlation_id:ids.correlationId,contract:CONTRACT,...result,record_type:'HANDOFF_REQUEST',transport_tool:transportTool,root_record_id:a.record_id,notification_only:true,authority_granted:false,no_business_fact_mutation:true});
 };
}
