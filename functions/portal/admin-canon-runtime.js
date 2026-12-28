import { ensureAdminSession, adminRolesOf, adminSecurityHeaders, clearAdminCookies } from './admin.js';
// A static Admin-only JavaScript artifact; no business/API mutation and no public /assets alias.
function denied(status,code,cookies=[]){return new Response(JSON.stringify({ok:false,code}),{status,headers:adminSecurityHeaders({'content-type':'application/json; charset=utf-8'},cookies)});}
export async function onRequest(context){
  const request=context.request;
  if(!['GET','HEAD'].includes(request.method))return denied(405,'METHOD_NOT_ALLOWED');
  const session=await ensureAdminSession(request);
  if(session?.unavailable)return denied(503,'ADMIN_SESSION_AUTHORITY_UNAVAILABLE',session.setCookies);
  if(!session)return denied(401,'AUTH_REQUIRED',clearAdminCookies());
  if(!adminRolesOf(session.me).includes('ADMIN'))return denied(403,'ROLE_MISMATCH',session.setCookies);
  const response=context.env?.ASSETS?.fetch?await context.env.ASSETS.fetch(new Request(new URL('/portal/admin-canon-runtime.js',request.url),{method:request.method,headers:{accept:'application/javascript'}})):await context.next();
  if(!response.ok||!/javascript|text\/plain/i.test(response.headers.get('content-type')||''))return denied(503,'ADMIN_RUNTIME_UNAVAILABLE',session.setCookies);
  const headers=adminSecurityHeaders(response.headers,session.setCookies);headers.set('content-type','application/javascript; charset=utf-8');
  return new Response(request.method==='HEAD'?null:response.body,{status:response.status,headers});
}
