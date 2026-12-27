// Owner-authorized current release QA: archived historical source identities MUST
// fail closed. Positive historical issue430/V4 is preserved, not re-labelled.
// No active user, business record or permission is modified.
import { writeFile } from 'node:fs/promises';
const ORIGIN=String(process.env.TARGET_ORIGIN||'').replace(/\/$/,'');
const HEAD=String(process.env.EXPECTED_HEAD||'');
const ISSUER='https://sxawrwzeobaqwwmlkzws.supabase.co/functions/v1/rona-g82-github-oidc-browser-qa-20260816';
const AUDIENCE='rona-issue430-owner-uat-browser-v2';
const EXPECTED=[
 {profile:'ARCHIVED_SINGLE',id:'724ff368-5ba3-449a-bd19-665ee487ee6f',status:409,code:'SOURCE_PORTAL_USER_NOT_ACTIVE'},
 {profile:'ARCHIVED_MULTI',id:'65d78d10-3722-4dba-9d77-8252e7c62527',status:409,code:'SOURCE_PORTAL_USER_NOT_ACTIVE'},
 {profile:'NOT_ALLOWLISTED_SYNTHETIC',id:'00000000-0000-4000-8000-000000000001',status:403,code:'PORTAL_USER_NOT_AUTHORIZED_FOR_QA'}
];
if(!/^https:\/\/[0-9a-f]{8}\.rona-trade-public\.pages\.dev$/i.test(ORIGIN)||!(/^[0-9a-f]{40}$/i.test(HEAD)))throw Error('IMMUTABLE_EXACT_PREVIEW_REQUIRED');
if(process.env.GITHUB_HEAD_REF!=='ci/rona-workflow-recovery-phase1'||process.env.GITHUB_BASE_REF!=='release/public-go-live-v1.1'||process.env.GITHUB_EVENT_NAME!=='pull_request')throw Error('CURRENT_MAINTENANCE_SCOPE_REQUIRED');
async function oidc(){const base=process.env.ACTIONS_ID_TOKEN_REQUEST_URL,token=process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;if(!base||!token)throw Error('OIDC_ENV_MISSING');const r=await fetch(base+(base.includes('?')?'&':'?')+'audience='+encodeURIComponent(AUDIENCE),{headers:{authorization:'Bearer '+token}});const j=await r.json();if(!r.ok||!j.value)throw Error('OIDC_REQUEST_FAILED_'+r.status);return j.value}
async function call(path,body){const jwt=await oidc();const r=await fetch(ISSUER+path,{method:'POST',headers:{authorization:'Bearer '+jwt,'content-type':'application/json','cache-control':'no-store'},body:JSON.stringify(body),signal:AbortSignal.timeout(60000)});return{status:r.status,payload:await r.json().catch(()=>null)}}
const proof={head:HEAD,origin:ORIGIN,scope:'CURRENT_ARCHIVED_SOURCE_DENIAL_ONLY',historicalPositive:'PRESERVED_NOT_APPLICABLE_TO_ARCHIVED_SOURCE',issuer:[],unauthenticatedRoutes:[]};
try{
 for(const x of EXPECTED){
  const r=await call('/issue',{portalUserId:x.id});
  // Unexpected success is a security failure. Immediately revoke any test session
  // accidentally issued by a changed source state; never log tokens or user IDs.
  if(r.payload?.access_token||r.payload?.auth_user_id){
   if(!r.payload.auth_user_id||!r.payload.session_id)throw Error('UNEXPECTED_INCOMPLETE_SESSION_RESPONSE');
   const rev=await call('/revoke',{accessToken:r.payload.access_token,sessionId:r.payload.session_id,authUserId:r.payload.auth_user_id});
   if(rev.payload?.revoked!==true||rev.payload?.session_absent!==true)throw Error('UNEXPECTED_ISSUANCE_CLEANUP_UNPROVEN');
   throw Error('UNEXPECTED_ISSUANCE_REVOKED_'+x.profile);
  }
  if(r.status!==x.status||r.payload?.ok!==false||r.payload?.code!==x.code)throw Error('ISSUER_DENIAL_MISMATCH_'+x.profile+'_'+r.status+'_'+String(r.payload?.code||'UNKNOWN'));
  proof.issuer.push({profile:x.profile,status:r.status,code:r.payload.code,sessionIssued:false});
 }
 for(const route of ['/portal/api/v1/client/bootstrap','/portal/api/v1/client/context?clientId=QA-UNAUTHORIZED&contractId=QA-UNAUTHORIZED','/portal/api/v1/client/deal-documents/state?clientId=QA-UNAUTHORIZED&contractId=QA-UNAUTHORIZED','/portal/api/v1/client/deal-state?clientId=QA-UNAUTHORIZED&contractId=QA-UNAUTHORIZED&dealId=QA-UNAUTHORIZED']){
  const r=await fetch(ORIGIN+route,{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(30000)});
  if(r.status!==401)throw Error('UNAUTHENTICATED_ROUTE_NOT_401_'+r.status+'_'+route.split('?')[0]);
  proof.unauthenticatedRoutes.push({route:route.split('?')[0],status:r.status});
 }
 proof.pass=true;
 console.log('ISSUE430_CURRENT_ARCHIVED_SOURCE_DENIAL=PASS');
 console.log('ISSUE430_CURRENT_UNAUTHENTICATED_ROUTES=PASS');
 console.log('ISSUE430_CURRENT_NO_SESSION_ISSUED=PASS');
}finally{await writeFile('issue430-current-archived-source-proof.json',JSON.stringify(proof,null,2))}
