/* Same-origin read-only Monitoring gateway. Existing canonical read handlers retain auth/role/scope. */
import {onRequest as portalRead} from './api/[[path]].js';
import {onRequest as clientContextRead} from './api/v1/client/context.js';
import {onRequest as ownerRead} from './owner-api.js';
import {projectMonitoring} from './monitoring-projection-v1.js';
const safe=(v,n)=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=n&&!/[\x00-\x1f\x7f]/.test(v);
const security={'content-type':'application/json; charset=utf-8','cache-control':'no-store, no-cache, must-revalidate','pragma':'no-cache','x-content-type-options':'nosniff','x-frame-options':'DENY','referrer-policy':'no-referrer'};
function cookiesOf(headers){if(typeof headers.getSetCookie==='function')return headers.getSetCookie();return String(headers.get('set-cookie')||'').split(/,\s*(?=[A-Za-z0-9_-]+=)/).filter(Boolean);}
function response(value,status=200,cookies=[],ended=false){const headers=new Headers(security);for(const c of cookies)headers.append('set-cookie',c);if(ended)headers.set('x-rona-impersonation-ended','1');return new Response(JSON.stringify(value),{status,headers});}
export function createMonitoringReadHandler({portal=portalRead,owner=ownerRead,clientContext=clientContextRead,clock=()=>new Date()}={}){
 return async function handler(context){const request=context.request,url=new URL(request.url),role=url.searchParams.get('role'),keys=[...url.searchParams.keys()],allowed=role==='client'?['role','clientId','contractId']:['role'];if(request.method!=='GET')return response({ok:false,code:'METHOD_NOT_ALLOWED'},405);if(request.headers.get('origin')&&request.headers.get('origin')!==url.origin)return response({ok:false,code:'ORIGIN_DENIED'},403);if(!['admin','client','agent'].includes(role)||keys.length!==allowed.length||allowed.some(x=>!keys.includes(x))||role==='admin'&&request.headers.has('x-rona-impersonation-tab'))return response({ok:false,code:'MONITORING_SCOPE_INVALID'},400);
 const scope=role==='client'?{clientId:url.searchParams.get('clientId'),contractId:url.searchParams.get('contractId')}:null;if(scope&&(!safe(scope.clientId,80)||!safe(scope.contractId,120)))return response({ok:false,code:'MONITORING_SCOPE_INVALID'},400);
 const jar=new Map(String(request.headers.get('cookie')||'').split(';').map(x=>x.trim()).filter(x=>x.includes('=')).map(x=>[x.slice(0,x.indexOf('=')),x.slice(x.indexOf('=')+1)])),updates=new Map();let ended=false;
 async function read(kind,path,query={},optional=false){const u=new URL(kind==='owner'?'/portal/owner-api':'/portal/api'+path,url.origin);if(kind==='owner')u.searchParams.set('path',path);for(const[k,v]of Object.entries(query))u.searchParams.set(k,v);
  const headers=new Headers({'accept':'application/json'});for(const name of ['x-rona-impersonation-tab','x-request-id','x-correlation-id']){const v=request.headers.get(name);if(v)headers.set(name,v);}if(jar.size)headers.set('cookie',[...jar].map(([k,v])=>k+'='+v).join('; '));let r;try{r=await(kind==='owner'?owner:path==='/v1/client/context'?clientContext:portal)({...context,request:new Request(u,{method:'GET',headers,signal:request.signal})});}catch(e){if(optional&&!request.signal.aborted)return null;throw e;}for(const c of cookiesOf(r.headers)){const pair=c.split(';')[0],i=pair.indexOf('=');if(i>0){const k=pair.slice(0,i);updates.set(k,c);if(/Max-Age=0(?:;|$)/i.test(c))jar.delete(k);else jar.set(k,pair.slice(i+1));}}if(r.headers.get('x-rona-impersonation-ended')==='1')ended=true;
  const j=await r.json().catch(()=>null);if(!r.ok||j?.ok!==true){if(optional&&!ended&&![401,403,409].includes(r.status))return null;throw Object.assign(Error('MONITORING_READ_DENIED'),{status:[401,403,409].includes(r.status)?r.status:503});}return j;}
 async function cooperation(){if(role==='admin')return null;const j=await read('portal','/v1/'+role+'/cooperation-status',scope||{}),d=j.data;if(d?.suspended!==false||role==='client'&&(d.client_id!==scope.clientId||d.contract_id!==scope.contractId)||role==='agent'&&!safe(d.agent_person_id,160))throw Object.assign(Error('MONITORING_COOPERATION_DENIED'),{status:403});return d;}
 try{const before=await cooperation();let input={role,scope,now:clock()};if(role==='admin'){const d=await read('owner','/admin/deals-current-v4'),r=await read('owner','/admin/bootstrap',{},true),a=await read('portal','/v1/admin/bootstrap',{},true);const o=await read('owner','/admin/monitoring/operations');input={...input,adminDeals:d.data,rail:r?.data,admin:a?.data,operations:o.data};}
 else if(role==='client'){const c=await read('portal','/v1/client/context',scope),r=await read('portal','/v1/client/rail-canonical',scope,true),w=await read('portal','/v1/client/deal-documents/state',scope,true);const o=await read('owner','/client/monitoring/operations/'+encodeURIComponent(scope.clientId)+'/'+encodeURIComponent(scope.contractId));input={...input,client:c.data,rail:r?.data??r,workflow:w,operations:o.data};}
 else{const a=await read('portal','/v1/agent/bootstrap');if(a.data?.agentPersonId!==before.agent_person_id)throw Object.assign(Error('MONITORING_AGENT_SCOPE_MISMATCH'),{status:403});input={...input,agent:a.data};}
 const after=await cooperation();if(role==='agent'&&after.agent_person_id!==before.agent_person_id)throw Object.assign(Error('MONITORING_AGENT_SCOPE_MISMATCH'),{status:403});if(request.signal.aborted)throw Error('MONITORING_ABORTED');const data=projectMonitoring(input);
 // New Monitoring starts exclusively from its own immutable registration.
 // The existing application projection emits evidence.registration only after
 // checking the canonical DB registration link and exact current consent/scope.
 // Legacy deals remain intact in their existing authoritative routes.
 // Agent currently has no canonical deal entitlement (bootstrap is empty);
 // do not interpret a client assignment or historical deal as a new grant.
 data.deals=role==='agent'?[]:data.deals.filter(d=>d.evidence?.registration?.dealId===d.id);
 return response({ok:true,data},200,[...updates.values()]);
 }catch(e){return response({ok:false,code:e.status===403?'MONITORING_ACCESS_DENIED':'MONITORING_SOURCE_UNAVAILABLE'},e.status||503,[...updates.values()],ended);}
 };
}
export const onRequest=createMonitoringReadHandler();
