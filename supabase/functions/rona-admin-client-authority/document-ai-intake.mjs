// Admin-only ephemeral intake. This module has no business-table or external network access.
export const AI_MAX=25*1024*1024, AI_PART=256*1024, AI_COUNT=8, AI_BODY=370000;
const TYPES={pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail=(code,status=400)=>{throw Object.assign(Error(code),{status});};
export function validateManifest(b){
 if(!b||!['client','agent'].includes(b.kind)||!Array.isArray(b.files)||!b.files.length||b.files.length>AI_COUNT)fail('AI_FILES_LIMIT');
 let total=0;const names=new Set();
 const files=b.files.map((f,i)=>{
  if(!f||typeof f.filename!=='string'||f.filename.length>180||!f.filename.trim()||f.filename!==f.filename.trim()||/[\u0000-\u001f\u007f/\\]/u.test(f.filename)||names.has(f.filename))fail('AI_INVALID_FILENAME');
  names.add(f.filename);const ext=f.filename.split('.').pop().toLowerCase(),mime=TYPES[ext];
  if(!mime||f.mime!==mime||!Number.isInteger(f.bytes)||f.bytes<1||f.bytes>AI_MAX||!(/^[0-9a-f]{64}$/).test(f.sha256||''))fail('AI_INVALID_FILE');
  total+=f.bytes;return {ordinal:i,filename:f.filename,mime,bytes:f.bytes,sha256:f.sha256};
 });
 if(total>AI_MAX)fail('AI_FILES_LIMIT',413);
 return {kind:b.kind,files};
}
export function validateChunk(b,bytes){
 if(!b||!Number.isInteger(b.part)||b.part<0||b.part>=Math.ceil(bytes/AI_PART)||typeof b.payload!=='string'||b.payload.length>Math.ceil(AI_PART/3)*4||!(/^[A-Za-z0-9+/]+={0,2}$/).test(b.payload))fail('AI_INVALID_CHUNK');
 let decoded;try{decoded=atob(b.payload)}catch{fail('AI_INVALID_CHUNK')}
 const expected=Math.min(AI_PART,bytes-b.part*AI_PART);
 if(decoded.length!==expected||btoa(decoded)!==b.payload)fail('AI_INVALID_CHUNK');
 return b.payload;
}
export function magicForMime(mime,header){
 if(mime==='application/pdf')return header.startsWith('255044462d');
 if(mime==='image/png')return header.startsWith('89504e470d0a1a0a');
 if(mime==='image/jpeg')return header.startsWith('ffd8ff');
 return header.startsWith('504b0304');
}
async function smallJson(req){
 if(Number(req.headers.get('content-length')||0)>AI_BODY)fail('AI_BODY_LIMIT',413);
 const reader=req.body?.getReader();if(!reader)fail('AI_INVALID_REQUEST');
 let bytes=0,parts=[];try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>AI_BODY){await reader.cancel();fail('AI_BODY_LIMIT',413)}parts.push(value)}}finally{reader.releaseLock()}
 const combined=new Uint8Array(bytes);let offset=0;for(const p of parts){combined.set(p,offset);offset+=p.length}
 let b;try{b=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(combined))}catch{fail('AI_INVALID_REQUEST')}
 if(!b||typeof b!=='object'||Array.isArray(b))fail('AI_INVALID_REQUEST');return b;
}
export const isDocumentAiPath=path=>path==='/document-ai'||/^\/document-ai\/[0-9a-f-]+(?:\/(?:chunk|finalize|cancel))?$/i.test(path);
export async function documentAiIntake(sql,ctx,req,path){
 if(!ctx?.user||!UUID.test(ctx.user))fail('ADMIN_SESSION_REQUIRED',403);
 if(path==='/document-ai'&&req.method==='POST'){
  const b=validateManifest(await smallJson(req));
  return sql.begin(async tx=>{
   // Serializes queue admission; no unbounded global raw storage or open upload race.
   await tx`select pg_advisory_xact_lock(hashtext('document-ai-intake-v1'))`;
   const counts=(await tx`select count(*) filter(where expires_at>now() and status in ('UPLOADING','PENDING','PROCESSING'))::int active,
    count(*) filter(where requested_by=${ctx.user}::uuid and expires_at>now() and status in ('UPLOADING','PENDING','PROCESSING'))::int own,
    count(*) filter(where requested_by=${ctx.user}::uuid and requested_at>now()-interval '10 minutes')::int recent
    from portal_private.document_ai_requests_v1`)[0];
   if(counts.active>=8||counts.own>=2||counts.recent>=8)fail('AI_QUEUE_LIMIT',429);
   const r=(await tx`insert into portal_private.document_ai_requests_v1(requested_by,kind) values(${ctx.user}::uuid,${b.kind}) returning id,status,expires_at`)[0];
   for(const f of b.files)await tx`insert into portal_private.document_ai_files_v1(request_id,ordinal,filename,mime,bytes,sha256) values(${r.id}::uuid,${f.ordinal},${f.filename},${f.mime},${f.bytes},${f.sha256})`;
   return {requestId:String(r.id),status:r.status,expiresAt:r.expires_at};
  });
 }
 const m=path.match(/^\/document-ai\/([0-9a-f-]+)(?:\/(chunk|finalize|cancel))?$/i);
 if(!m||!UUID.test(m[1]))fail('AI_REQUEST_NOT_FOUND',404);
 const id=m[1],action=m[2];
 if(!action&&req.method==='GET'){
  const rows=await sql`select status,result,expires_at from portal_private.document_ai_requests_v1 where id=${id}::uuid and requested_by=${ctx.user}::uuid`;
  if(rows.length!==1)fail('AI_REQUEST_NOT_FOUND',404);const r=rows[0];
  const expired=Date.parse(r.expires_at)<=Date.now();
  return {requestId:id,status:expired?'EXPIRED':r.status,result:expired?{}:r.result,expiresAt:r.expires_at};
 }
 if(!action||req.method!=='POST')fail('METHOD_NOT_ALLOWED',405);
 const b=await smallJson(req);
 return sql.begin(async tx=>{
  const rows=await tx`select status,expires_at from portal_private.document_ai_requests_v1 where id=${id}::uuid and requested_by=${ctx.user}::uuid for update`;
  if(rows.length!==1)fail('AI_REQUEST_NOT_FOUND',404);const r=rows[0];
  if(action==='cancel'){
   await tx`update portal_private.document_ai_requests_v1 set status='CANCELLED',lease_token=null,lease_until=null,result='{}',completed_at=now() where id=${id}::uuid`;
   return {requestId:id,status:'CANCELLED'};
  }
  if(Date.parse(r.expires_at)<=Date.now())fail('AI_REQUEST_EXPIRED',409);
  if(r.status!=='UPLOADING')fail('AI_UPLOAD_CLOSED',409);
  if(action==='chunk'){
   if(!Number.isInteger(b.ordinal))fail('AI_INVALID_CHUNK');
   const f=(await tx`select bytes from portal_private.document_ai_files_v1 where request_id=${id}::uuid and ordinal=${b.ordinal}`)[0];
   if(!f)fail('AI_INVALID_CHUNK');
   const payload=validateChunk(b,f.bytes);
   const chunk=await tx`insert into portal_private.document_ai_chunks_v1(request_id,ordinal,part,payload) values(${id}::uuid,${b.ordinal},${b.part},decode(${payload},'base64'))
    on conflict(request_id,ordinal,part) do update set payload=excluded.payload where document_ai_chunks_v1.payload=excluded.payload returning part`;
   if(chunk.length!==1)fail('AI_CHUNK_CONFLICT',409);
   return {requestId:id,status:'UPLOADING'};
  }
  if(action==='finalize'){
   // Decode/aggregate only server-side, compare exact manifest bytes and SHA. No raw bytes in response.
   const fs=await tx`select f.ordinal,f.mime,f.bytes,f.sha256,count(c.part)::int parts,
     coalesce(sum(octet_length(c.payload)),0)::int size,
     encode(sha256(string_agg(c.payload,''::bytea order by c.part)),'hex') computed,
     encode(substring(string_agg(c.payload,''::bytea order by c.part) from 1 for 8),'hex') header
    from portal_private.document_ai_files_v1 f left join portal_private.document_ai_chunks_v1 c on c.request_id=f.request_id and c.ordinal=f.ordinal
    where f.request_id=${id}::uuid group by f.ordinal,f.mime,f.bytes,f.sha256 order by f.ordinal`;
   if(!fs.length||fs.some(f=>f.parts!==Math.ceil(f.bytes/AI_PART)||f.size!==f.bytes||f.computed!==f.sha256||!magicForMime(f.mime,String(f.header||''))))fail('AI_FILE_INTEGRITY_FAILED',409);
   await tx`update portal_private.document_ai_requests_v1 set status='PENDING' where id=${id}::uuid`;
   return {requestId:id,status:'PENDING'};
  }
  fail('AI_REQUEST_NOT_FOUND',404);
 });
}
