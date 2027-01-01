// The existing generic bridge accepts only the private opaque wake UUID.
// Never forward the CP job key, caller requestId, company, price or any
// other domain data. This transport hint is not issuance authority.
import {dispatchDocumentAiWake} from '../rona-admin-client-authority/document-ai-wake-dispatch.mjs';
const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
export function isAgentCpAccepted(path,method,data){
 return path==='/v1/agent/commercial-proposal-request'&&method==='POST'&&data?.source==='AGENT_CP_REQUEST_V1'&&data?.state==='ACCEPTED'&&sha(data.key)&&Object.keys(data).sort().join('|')==='key|source|state';
}
export async function dispatchAgentCpWake({sql,projectUrl,key,fetcher}){
 if(!sha(key))return;
 try{
  // SQL issued the lookup UUID only for a newly inserted signal and a live,
  // still-PENDING job. Existing dispatch performs an atomic prepare again.
  const wake=(await sql`select portal_private.agent_cp_wake_id_v1(${key}) as id`)[0]?.id;
  await dispatchDocumentAiWake({sql,projectUrl,requestId:wake,fetcher});
 }catch{} // Missing migration/transport never prevents CP intake.
}
export function scheduleAgentCpWake({sql,projectUrl,path,method,data,waitUntil,fetcher}){
 if(!isAgentCpAccepted(path,method,data))return false;
 try{
  const edge=globalThis.EdgeRuntime;if(waitUntil===undefined&&typeof edge?.waitUntil==='function')waitUntil=edge.waitUntil.bind(edge);
  if(typeof waitUntil!=='function')return false;
  waitUntil(dispatchAgentCpWake({sql,projectUrl,key:data.key,fetcher}));
  return true;
 }catch{return false;}
}
