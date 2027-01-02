import {createMonitoringPdfValidator} from '../../rona-owner-acceptance/monitoring-ds-pdf-v1.mjs';
import {requestAuthority} from './published-offer-request-v1.mjs';
export const APPLICATION_PDF_MAX=16*1024*1024;
const hash=/^[a-f0-9]{64}$/,key=/^.+-IN-[0-9]{4}-[0-9]{3,}$/,uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const valid=(s,n)=>typeof s==='string'&&s===s.trim()&&s.length>0&&s.length<=n&&!/[\x00-\x1f\x7f]/.test(s);
export const validApplicationPdfName=s=>valid(s,255)&&new TextEncoder().encode(s).length<=255&&/^.+\.pdf$/i.test(s)&&!/[\/\\<>:"|?*]/.test(s)&&!/^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(s);
const error=(message,status)=>Object.assign(Error(message),{status});
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
export const validAttachment=d=>d&&Object.keys(d).sort().join('|')==='filename|sha256|size|version'&&validApplicationPdfName(d.filename)&&hash.test(d.sha256)&&Number.isSafeInteger(d.size)&&d.size>=12&&d.size<=APPLICATION_PDF_MAX&&d.version===1;
export function createApplicationPdfValidator(lib){const validate=createMonitoringPdfValidator(lib);return async bytes=>{
 if(bytes.length>APPLICATION_PDF_MAX)throw error('APPLICATION_PDF_SIZE_INVALID',413);
 try{
  await validate(bytes);
  const doc=await lib.PDFDocument.load(bytes,{ignoreEncryption:false,throwOnInvalidObject:true,updateMetadata:false,capNumbers:true});
  if(doc.getPageCount()>100)throw Error();
  // Request attachments are a single passive PDF, not a document portfolio.
  // Associated files and annotation FileSpecs can bypass the usual
  // EmbeddedFiles name tree, so examine every decoded object/stream dict.
  const badKeys=new Set(['EmbeddedFiles','EF','AF','AFRelationship','FS','RF','Collection']),badTypes=new Set(['EmbeddedFile','FileAttachment','Filespec']),seen=new Set();
  const walk=(o,depth=0)=>{if(!o||seen.has(o))return;if(depth>100||seen.size>200000)throw Error();seen.add(o);
   if(o instanceof lib.PDFDict){for(const [k,v] of o.entries()){const key=k.decodeText(),type=['Type','Subtype'].includes(key)?doc.context.lookup(v):null;if(badKeys.has(key)||type instanceof lib.PDFName&&badTypes.has(type.decodeText()))throw Error();walk(v,depth+1);}}
   else if(o instanceof lib.PDFArray){for(let i=0;i<o.size();i++)walk(o.get(i),depth+1);}
   else if(o.dict instanceof lib.PDFDict)walk(o.dict,depth+1);
  };
  for(const [,o] of doc.context.enumerateIndirectObjects())walk(o);
 }catch{throw error('APPLICATION_PDF_INVALID',400);}
};}
export async function readApplicationSubmission(request,alternative,validatePdf){
 const ct=request.headers.get('content-type')||'',n=request.headers.get('content-length'),max=alternative?24000:16000;
 if(n!==null&&(!/^\d+$/.test(n)||Number(n)>APPLICATION_PDF_MAX+65536))throw error('APPLICATION_PDF_SIZE_INVALID',413);
 if(/^application\/json(?:;|$)/i.test(ct)){const raw=await request.text();if(raw.length>max)throw error('PUBLISHED_OFFER_REQUEST_INVALID',400);return {raw,file:null};}
 if(!/^multipart\/form-data\s*;/i.test(ct)||typeof validatePdf!=='function')throw error('PUBLISHED_OFFER_REQUEST_INVALID',400);
 // Bound actual streamed bytes even without Content-Length, before multipart parsing.
 const reader=request.body?.getReader();if(!reader)throw error('APPLICATION_PDF_INVALID',400);
 let size=0,chunks=[];try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>APPLICATION_PDF_MAX+65536){await reader.cancel();throw error('APPLICATION_PDF_SIZE_INVALID',413);}chunks.push(value);}}finally{reader.releaseLock();}
 const body=new Uint8Array(size);let offset=0;for(const c of chunks){body.set(c,offset);offset+=c.byteLength;}chunks=[];
 let f;try{f=await new Response(body,{headers:{'content-type':ct}}).formData();}catch{throw error('APPLICATION_PDF_INVALID',400);}
 const names=[...f.keys()],raw=f.get('application'),file=f.get('attachment');
 if(names.length!==2||!names.includes('application')||!names.includes('attachment')||typeof raw!=='string'||raw.length>max||!file||typeof file.arrayBuffer!=='function'||file.type!=='application/pdf'||!validApplicationPdfName(file.name)||file.size<12)throw error('APPLICATION_PDF_INVALID',400);
 if(file.size>APPLICATION_PDF_MAX)throw error('APPLICATION_PDF_SIZE_INVALID',413);
 const bytes=new Uint8Array(await file.arrayBuffer());await validatePdf(bytes);return {raw,file:{filename:file.name,sha256:await digest(bytes),bytes}};
}
export async function submitApplicationPdf(db,c,b,requestId,correlationId,alternative,file){
 const a=requestAuthority(c);if(!a||!uuid.test(requestId)||!uuid.test(correlationId))return null;
 const rows=await db`select portal_private.client_submit_application_with_pdf_v1(${a.actor}::uuid,${a.actorAuth}::uuid,${c.sid}::uuid,${c.user}::uuid,${a.i?.id??null}::uuid,${JSON.stringify(b)}::text::jsonb,${requestId}::uuid,${correlationId}::uuid,${alternative}::boolean,${file?.filename??null}::text,${file?.sha256??null}::text,${file?.bytes??null}::bytea) receipt`;
 const r=rows[0]?.receipt,d=r?.application_attachment;
 if(rows.length!==1||!key.test(r?.application_id||'')||r.bundle_complete!==true||r.nonbinding!==true||r.price_mode!==(alternative?'REQUEST_ALTERNATIVE_INQUIRY':'REQUEST_PUBLISHED_OFFER')||!uuid.test(r.intake_id)||!uuid.test(r.durable_id)||r.business_contract!=='RONA_APPLICATION_BUSINESS_V2'||(file?!(validAttachment(d)&&d.filename===file.filename&&d.sha256===file.sha256&&d.size===file.bytes.length):d!==null))throw Error('APPLICATION_PDF_RECEIPT_INVALID');
 if(!file){const {application_attachment,...legacyReceipt}=r;return legacyReceipt;}
 return r;
}
export async function addApplicationPdfDescriptors(db,data){
 const ids=data.applications.filter(a=>['REQUEST_PUBLISHED_OFFER','REQUEST_ALTERNATIVE_INQUIRY'].includes(a.price_mode)).map(a=>a.application_id);if(!ids.length)return data;
 const rows=await db`select a.application_id,c.client_id,t.contract_id,portal_private.client_application_pdf_descriptor_v1(f) descriptor from portal_private.client_application_pdf_attachments_v1 f join portal_private.client_applications a on a.id=f.application_key and a.application_id=f.application_id and a.client_key=f.client_key and a.contract_key=f.contract_key join portal_private.clients c on c.id=a.client_key join portal_private.contracts t on t.id=a.contract_key and t.client_key=c.id where a.application_id in(select value from jsonb_array_elements_text(${JSON.stringify(ids)}::text::jsonb)) and a.lifecycle_state::text in ('ACTIVE','ARCHIVED')`;
 const byId=new Map(rows.map(r=>[r.application_id,r]));
 for(const a of data.applications){const r=byId.get(a.application_id);if(r&&r.client_id===a.client_id&&r.contract_id===a.contract_id&&validAttachment(r.descriptor))a.application_attachment=r.descriptor;}
 return data;
}
export async function readApplicationPdf(db,c,role,id,url,validatePdf){
 const q=url.searchParams,params=[...q.keys()];if(params.length!==3||!['clientId','contractId','sha256'].every(k=>params.includes(k))||!valid(q.get('clientId'),80)||!valid(q.get('contractId'),120)||!key.test(id)||!hash.test(q.get('sha256')||''))throw error('APPLICATION_PDF_INVALID',400);
 const a=role==='client'?requestAuthority(c):!c.impersonation&&c.roles.includes('ADMIN')&&c.actorUser===c.user&&c.actorAuth===c.auth&&uuid.test(c.user)&&uuid.test(c.auth)&&uuid.test(c.sid)?{actor:c.actorUser,actorAuth:c.actorAuth,i:null}:null;
 if(!a)throw error('APPLICATION_PDF_SCOPE_DENIED',403);
 const read=async bytes=>db`select descriptor,pdf_bytes from portal_private.client_application_pdf_read_v1(${a.actor}::uuid,${a.actorAuth}::uuid,${c.sid}::uuid,${c.user}::uuid,${a.i?.id??null}::uuid,${role.toUpperCase()},${q.get('clientId')},${q.get('contractId')},${id},${q.get('sha256')},${bytes})`;
 const rows=await read(true);if(rows.length!==1)throw error('APPLICATION_PDF_NOT_FOUND',404);
 const d=rows[0].descriptor,bytes=rows[0].pdf_bytes;if(!validAttachment(d)||d.sha256!==q.get('sha256')||!(bytes instanceof Uint8Array)||bytes.length!==d.size||await digest(bytes)!==d.sha256)throw error('APPLICATION_PDF_UNAVAILABLE',502);
 await validatePdf(bytes);const latest=await read(false);if(latest.length!==1||JSON.stringify(latest[0].descriptor)!==JSON.stringify(d))throw error('APPLICATION_PDF_SCOPE_DENIED',403);
 return new Response(bytes,{headers:{'content-type':'application/pdf','content-disposition':`attachment; filename="application.pdf"; filename*=UTF-8''${encodeURIComponent(d.filename).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16))}`,'cache-control':'private, no-store','content-length':String(bytes.length),'x-rona-pdf-sha256':d.sha256,'x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; sandbox"}});
}
