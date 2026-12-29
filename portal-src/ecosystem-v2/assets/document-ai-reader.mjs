import {boundedOperation,READ_TIMEOUTS} from './document-read-watchdog.js?v=0e86dc62f751b994';
// Same-origin, user-initiated AI recognition queue; no public provider or background browser secret.
export const AI_MAX=25*1024*1024,AI_PART=262144,AI_COUNT=8,AI_WAIT_MS=25*60*1000;
const MIME={pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'};
const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const aborted=()=>new DOMException('Cancelled','AbortError');
function check(signal){if(signal?.aborted)throw aborted();}
function sleep(ms,signal){return new Promise((resolve,reject)=>{if(signal?.aborted){reject(aborted());return}const stop=()=>{clearTimeout(timer);signal?.removeEventListener('abort',stop);reject(aborted())};const timer=setTimeout(()=>{signal?.removeEventListener('abort',stop);resolve()},ms);signal?.addEventListener('abort',stop,{once:true})})}
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
function b64(bytes){let raw='';for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(raw)}
async function call(path,body,signal){
 check(signal);const ctl=new AbortController(),stop=()=>ctl.abort(),timer=setTimeout(stop,30000);
 signal?.addEventListener('abort',stop,{once:true});
 try{
  const r=await fetch('/portal/admin-authority/document-ai'+path,{method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',headers:{accept:'application/json',...(body===undefined?{}:{'content-type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:ctl.signal});
  const j=await r.json().catch(()=>null);check(signal);
  if(!r.ok||!j?.ok)throw Error(j?.code||'AI_HTTP_'+r.status);return j.data;
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',stop)}
}
export function normalizeIdentity(v){return String(v||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'')}
export const sameValue=(a,b)=>normalizeIdentity(a)===normalizeIdentity(b);
// Bounded automatic preview: small textual office/PDF files only; background
// AI still receives the complete original request and remains authoritative.
export function eligibleTextPreviewFiles(files){
 const picked=[];let total=0;for(const f of files||[]){if(!/\.(?:docx|xlsx|pdf)$/i.test(f.name)||!f.size||f.size>8*1024*1024||picked.length>=3||total+f.size>10*1024*1024)continue;picked.push(f);total+=f.size;}return picked;
}
export function mergeAiField(current,candidates,{manual=false}={}){
 const unique=[...new Map((candidates||[]).filter(o=>o?.v?.trim()).map(o=>[normalizeIdentity(o.v),o])).values()];
 if(manual||!unique.length)return {};
 if(current&&unique.every(o=>sameValue(o.v,current)))return {};
 if(!current&&unique.length===1&&unique[0].sure===true)return {value:unique[0]};
 return {choices:[...(current?[{v:current,from:'',locator:'',sure:false,externalLabel:'Текущее значение'}]:[]),...unique.filter(o=>!current||!sameValue(o.v,current)).map(o=>({...o,externalLabel:o.from+' · '+o.locator}))]};
}
export function validateAiResult(r,files,kind){
 const keys=new Set(kind==='agent'?['name','country','registration','tax','address','representative','phone','email','bank','account','bic','website']:['legalName','shortName','registrationCountry','registrationIdentifier','taxIdentifier','registeredAddress','director','phone','email','bank','account','bik','website']);
 const candidate=(o,key,pdf=false)=>{
  const max=['country','registrationCountry','tax','taxIdentifier'].includes(key)?80:key==='registrationIdentifier'?100:['registration'].includes(key)?120:['address','registeredAddress','website'].includes(key)?500:['account','phone','bic','bik'].includes(key)?120:key==='contractNumber'?180:320;
  if(!o||typeof o.v!=='string'||!o.v.trim()||o.v.length>max||typeof o.locator!=='string'||!o.locator.trim()||o.locator.length>160||typeof o.sure!=='boolean'||!files.some(f=>f.name===o.from&&(!pdf||/\.pdf$/i.test(f.name))))throw Error('AI_INVALID_RESULT');
  return {v:o.v.trim(),from:o.from,locator:o.locator,sure:o.sure,method:'ai'};
 };
 if(!r||!r.fields||!r.conflicts||typeof r.fields!=='object'||typeof r.conflicts!=='object'||Array.isArray(r.fields)||Array.isArray(r.conflicts)||typeof r.contractNumberConflict!=='boolean'||!Object.hasOwn(r,'contractNumber'))throw Error('AI_INVALID_RESULT');
 const fields={},conflicts={};
 for(const [k,o] of Object.entries(r.fields)){if(!keys.has(k)||Object.hasOwn(r.conflicts,k))throw Error('AI_INVALID_RESULT');fields[k]=candidate(o,k)}
 for(const [k,items] of Object.entries(r.conflicts)){if(!keys.has(k)||!Array.isArray(items)||items.length<2||items.length>5)throw Error('AI_INVALID_RESULT');conflicts[k]=items.map(o=>candidate(o,k))}
 if(r.contractNumber&&r.contractNumberConflict)throw Error('AI_INVALID_RESULT');
 const contractNumber=r.contractNumber===null?null:candidate(r.contractNumber,'contractNumber');
 // AI completion can NEVER attest authentic signatures, complete KYC, assign companies or rates.
 return {fields,conflicts,contractNumber,contractNumberConflict:r.contractNumberConflict,kit:[],failures:[],partyKind:kind==='agent'&&['LEGAL_ENTITY','INDIVIDUAL'].includes(r.partyKind)?r.partyKind:undefined,source:'ai'};
}
export async function readAiDocuments(files,{kind,signal,progress=()=>{}}={}){
 check(signal);if(!['client','agent'].includes(kind)||!files.length||files.length>AI_COUNT)throw Error('AI_FILES_LIMIT');
 const total=files.reduce((n,f)=>n+f.size,0);if(total<1||total>AI_MAX)throw Error('AI_FILES_LIMIT');
 const names=new Set(),manifest=[],buffers=[];let requestId=null,complete=false,finalized=false;
 try{
  progress('Готовим защищённую передачу документов…');
  for(const f of files){check(signal);const mime=MIME[f.name.split('.').pop().toLowerCase()];if(!mime||f.size<1||!f.name.trim()||f.name.length>180||names.has(f.name))throw Error('AI_INVALID_FILE');names.add(f.name);
   const bytes=new Uint8Array(await boundedOperation(()=>f.arrayBuffer(),{signal,timeoutMs:READ_TIMEOUTS.fileBytes,code:'AI_FILE_READ_TIMEOUT'}));check(signal);if(bytes.length!==f.size)throw Error('AI_INVALID_FILE');
   manifest.push({filename:f.name,mime,bytes:bytes.length,sha256:hex(await boundedOperation(()=>crypto.subtle.digest('SHA-256',bytes),{signal,timeoutMs:READ_TIMEOUTS.fileBytes,code:'AI_DIGEST_TIMEOUT'}))});buffers.push(bytes);
  }
  check(signal);
  const started=await call('',{kind,files:manifest},signal);if(!ID.test(started?.requestId||'')||started.status!=='UPLOADING')throw Error('AI_INVALID_RESPONSE');requestId=started.requestId;
  let sent=0;
  for(let ordinal=0;ordinal<buffers.length;ordinal++){const bytes=buffers[ordinal];for(let off=0,part=0;off<bytes.length;off+=AI_PART,part++){
   check(signal);const slice=bytes.subarray(off,off+AI_PART);
   const ack=await call('/'+requestId+'/chunk',{ordinal,part,payload:b64(slice)},signal);
   if(ack?.requestId!==requestId||ack.status!=='UPLOADING')throw Error('AI_INVALID_RESPONSE');
   sent+=slice.length;progress('Передача документов: '+Math.round(100*sent/total)+'%');
  }}
  // The actual source File objects remain in the current draft; no permanent AI copy.
  buffers.length=0;
  let r=await call('/'+requestId+'/finalize',{},signal);
  finalized=r?.requestId===requestId&&['PENDING','PROCESSING','COMPLETE','FAILED','CANCELLED','EXPIRED'].includes(r.status);
  const queuedAt=Date.now(),deadline=queuedAt+AI_WAIT_MS;
  const elapsed=()=>{const t=Math.max(0,Math.floor((Date.now()-queuedAt)/1000));return Math.floor(t/60)+' мин '+String(t%60).padStart(2,'0')+' сек';};
    while(Date.now()<deadline){
   check(signal);if(r?.requestId!==requestId)throw Error('AI_INVALID_RESPONSE');
   if(r.status==='COMPLETE'){const out=validateAiResult(r.result,files,kind);complete=true;return out;}
   if(['FAILED','CANCELLED','EXPIRED'].includes(r.status))throw Error(r.result?.error||'AI_'+r.status);
   if(!['PENDING','PROCESSING'].includes(r.status))throw Error('AI_INVALID_RESPONSE');
   progress(r.status==='PROCESSING'?'Лео распознаёт документ · прошло '+elapsed()+'. Реквизиты появятся автоматически.':'Документы в очереди · прошло '+elapsed()+'. Лео получит сигнал для фоновой обработки; результат заполнит карточку автоматически. Можно продолжать заполнение или свернуть черновик в этой вкладке. При недоступности сигнала работает резервная проверка.');
   // A temporary network interruption must not discard an already queued job.
   for(;;){
    await sleep(5000,signal);check(signal);
    try{r=await call('/'+requestId,undefined,signal);break;}
    catch(e){check(signal);const code=String(e?.message||'');if(/^(?:AI_REQUEST_NOT_FOUND|ADMIN_SESSION_REQUIRED|ROLE_MISMATCH|PORTAL_ACCESS_DENIED|AI_HTTP_4[0-9]{2})$/.test(code)||Date.now()>=deadline)throw e;progress('Связь с кабинетом прервалась · прошло '+elapsed()+'. Проверяем тот же запрос, повторная загрузка не нужна.');}
   }
  }
  throw Error('AI_TIMEOUT');
 }finally{
  buffers.length=0;
  // Cancel only explicit user abort or incomplete upload. A finalized request
  // remains authoritative on network failure/timeout and expires server-side.
  if(requestId&&!complete&&(signal?.aborted||!finalized))void call('/'+requestId+'/cancel',{}).catch(()=>{});
 }
}
