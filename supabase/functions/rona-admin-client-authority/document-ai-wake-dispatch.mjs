// A transport hint only. The document queue remains authoritative.
// This module is server-side; never imports or reads document bytes.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function isDocumentAiFinalized(path,method,data){
 return method==='POST'&&/^\/document-ai\/[0-9a-f-]+\/finalize$/i.test(path)&&data?.status==='PENDING'&&UUID.test(data.requestId||'')&&path.split('/')[2].toLowerCase()===data.requestId.toLowerCase();
}
export function isExternalCheckPending(path,method,data){return method==='POST'&&path==='/companies/external-check'&&data?.status==='PENDING'&&UUID.test(data.requestId||'');}
export async function dispatchDocumentAiWake({sql,projectUrl,requestId,fetcher=fetch}){
 if(!UUID.test(requestId||''))return;
 let url;try{
  const base=new URL(projectUrl);
  if(base.protocol!=='https:'||!(/^[a-z0-9]+\.supabase\.co$/).test(base.hostname)||base.username||base.password||base.port) return;
  url=new URL('/functions/v1/rona-mail-bridge',base.origin).href;
 }catch{return;}
 let prepared=false;
 try{
  prepared=(await sql`select portal_private.document_ai_wake_prepare_v1(${requestId}::uuid) ok`)[0]?.ok===true;
  if(!prepared)return;
  // Existing secret, fetched only inside authenticated server runtime. Never
  // put headers in pg_net, log values, or reflect them into a browser response.
  const token=(await sql`select token from private.rona_mail_bridge_runtime_secret where singleton=true limit 1`)[0]?.token;
  if(typeof token!=='string'||!token)throw Error('WAKE_DISABLED');
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
  try{
   const response=await fetcher(url,{method:'POST',headers:{'content-type':'application/json','x-rona-mail-internal-key':token},
    body:JSON.stringify({action:'document-ai-wake',requestId}),signal:controller.signal,redirect:'error'});
   // Never parse/reflect a transport response (or recipient) into portal data.
   if(!response.ok)throw Error('WAKE_TRANSPORT_FAILED');
   try{await response.body?.cancel()}catch{}
  }finally{clearTimeout(timer)}
 }catch{
  if(prepared)try{await sql`select portal_private.document_ai_wake_dispatch_failed_v1(${requestId}::uuid)`}catch{}
 }
}
export function scheduleDocumentAiWake({sql,projectUrl,path,method,data,waitUntil,fetcher}){
 if(!(isDocumentAiFinalized(path,method,data)||isExternalCheckPending(path,method,data))||typeof waitUntil!=='function')return false;
 try{
  // Register only after the intake transaction successfully returned PENDING.
  const work=dispatchDocumentAiWake({sql,projectUrl,requestId:data.requestId,fetcher}).catch(()=>{});
  waitUntil(work);return true;
 }catch{return false;}
}
