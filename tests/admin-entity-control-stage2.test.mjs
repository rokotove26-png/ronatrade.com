import assert from 'node:assert/strict';
import {verifyOwnerApprovedReleaseScope} from '../scripts/qa-owner-approved-release-scope.mjs';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {impersonationEnterPostAllowed} from '../functions/portal/admin-authority/[[path]].js';

const BASE=process.env.STAGE2_BASE_SHA||'08f7b5b7b6cd810a212f24befd2aef5004b25694';
const read=p=>readFileSync(p,'utf8');
const show=p=>execFileSync('git',['show',`${BASE}:${p}`],{encoding:'utf8'});
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const assertIncludes=(src,needle,label)=>assert.ok(src.includes(needle),`${label}: missing ${needle}`);
const assertNotIncludes=(src,needle,label)=>assert.ok(!src.includes(needle),`${label}: forbidden ${needle}`);

const head=git('rev-parse','HEAD');
assert.equal(git('merge-base',head,BASE),BASE,'feature branch must descend from exact Stage 2 base');
const releaseBase=process.env.STAGE2_CURRENT_RELEASE_BASE_SHA||git('merge-base',head,'origin/release/public-go-live-v1.1');
const showRelease=p=>execFileSync('git',['show',`${releaseBase}:${p}`],{encoding:'utf8'});

const ui=read('functions/portal/clients-agents-current-ui.js');
const baseUi=showRelease('functions/portal/clients-agents-current-ui.js');
const shell=read('functions/portal/[[path]].js');
const ownerProxy=read('functions/portal/owner-api.js');
const logout=read('functions/portal/logout.js');
const cp=read('supabase/functions/rona-admin-control-plane/index.ts');
const control=read('supabase/functions/rona-admin-control-plane/admin-entity-control-v1.ts');
const imp=read('supabase/functions/_shared/admin-impersonation-authority-v1.ts');
const shared=read('supabase/functions/rona-portal-api/shared.ts');
const client=read('supabase/functions/rona-portal-api/client.ts');
const phase5d=read('supabase/functions/rona-portal-api/phase5d.ts');
const communications=read('supabase/functions/rona-portal-api/client-communications.ts');
const events=read('supabase/functions/rona-portal-api/events.ts');
const agent=read('supabase/functions/rona-portal-api/agent.ts');
const portalApi=read('supabase/functions/rona-portal-api/index.ts');
const owner=read('supabase/functions/rona-owner-acceptance/index.ts');
const claims=read('supabase/functions/rona-owner-acceptance/claims.ts');
const appBusiness=read('supabase/functions/_shared/client-application-business-v2/handler.mjs');
const paymentsEntry=read('supabase/functions/rona-portal-api/payments-v8-production-hardening.ts');
const applicationEntry=read('supabase/functions/rona-portal-api/application-business-bootstrap-v2.ts');
const stage21Entry=read('supabase/functions/rona-portal-api/stage21-bootstrap.ts');
const controlPlaneEntry=read('supabase/functions/rona-admin-control-plane/owner-auth-fallback-wrapper.ts');
const ownerAcceptanceEntry=read('supabase/functions/rona-owner-acceptance/application-owner-boundary-bootstrap-v3.ts');
const migration=read('supabase/migrations/20260919223000_admin_impersonation_entity_retirement_v1.sql');

// Visual payload freeze: user-approved current-release CSS remains byte-for-byte unchanged.
const releaseUi=showRelease('functions/portal/clients-agents-current-ui.js');
const stylePayload=src=>{
  const fn=src.indexOf('  function style(){');
  const a=src.indexOf('s.textContent=[',fn);
  const b=src.indexOf("].join('')",a);
  assert.ok(fn>=0&&a>=fn&&b>a,'style payload boundaries must be present');
  return src.slice(a,b+"].join('')".length);
};
assert.equal(stylePayload(ui),stylePayload(releaseUi),'Companies/Agents visual CSS payload must remain unchanged from current release base');
for(const p of [
  'portal-src/current/admin.html',
  'assets/portal-admin-shell-fast-v1.js',
  'assets/portal-admin-runtime-watchdog-v1.js'
]){
  const base=showRelease(p);
  if(p==='portal-src/current/admin.html'){
    // Explicit owner-approved Analytics V6 exception is exactly ONE obsolete
    // visual script loader removed; the security/access shell stays identical.
    const approval=JSON.parse(read('governance/analytics-v6-single-owner-retirement-20261011.json'));
    const retired='<script id="rona-admin-approved-analytics-v455-loader" src="/portal/admin-approved-analytics-v455-ui?v=20260827-v455" defer></script>\n';
    // Pre-V6 release contained the obsolete tag; post-V6 release has it
    // physically removed. In BOTH cases allow only the exact V6 transition.
    // Never require a retired script to exist in an already clean baseline.
    assert.equal(read(p),base.includes(retired)?base.replace(retired,''):base,
      'V6/V7 Admin HTML must equal current release minus only the retired Analytics visual script');
    assert.ok(!read(p).includes('rona-admin-approved-analytics-v455-loader'),
      'Old Analytics V455 loader resurfaced in protected Admin HTML');
    assert.equal(approval.source_locks.admin_html_pre,'5dc87d5a350d57a0fe70bb2371d0a2ab235a1b99');
    assert.equal(approval.source_locks.admin_html_post,'cca468590d2353f64d30300284a302479a2b972c');
  }else assert.equal(read(p),base,`${p} must remain unchanged from current release base`);
}

// Only the canonical .ca-head receives the compact Options control.
assertIncludes(ui,"const head=el('div','ca-head')",'Company/Agent header');
assertIncludes(ui,"el('button','ca-btn ca-option','Опция')",'Options button');
assertIncludes(ui,"dataset.ronaEntityOptions='company'",'Company Options');
assertIncludes(ui,"dataset.ronaEntityOptions='agent'",'Agent Options');
assertIncludes(ui,"'Войти в кабинет'",'Options enter');
assertIncludes(ui,"'Удалить компанию'",'Company delete');
assertIncludes(ui,"remove.dataset.ronaDangerAction='entity-delete'",'Company/Agent delete destructive marker');
assertIncludes(ui,"remove.style.setProperty('background','linear-gradient",'Company/Agent delete inline destructive paint');
assertIncludes(ui,"'Удалить агента'",'Agent delete');
assertIncludes(ui,'await confirmBox(','second confirmation modal');
assertNotIncludes(ui,'.ca-card-head','legacy/noncanonical header class');
assertIncludes(ui,"const save=el('button','ca-primary','Сохранить')",'existing Save button preserved');

// HttpOnly opaque cookie is owned by the same-origin server, not browser JS.
assertIncludes(shell,"const IMPERSONATION_COOKIE = 'rona_admin_imp'",'impersonation cookie');
assertIncludes(shell,'HttpOnly; SameSite=Strict','strict HttpOnly cookie');
assertIncludes(shell,"delete payload.data.impersonationToken",'opaque token not exposed to browser JS');
assertIncludes(shell,"roles.includes('ADMIN')",'real Admin session gate');
assertIncludes(shell,"impersonationReturnBridge",'Admin-only return bridge');
assertIncludes(shell,'Вернуться в раздел администратора','return label');
assertIncludes(shell,"x-rona-impersonation-tab",'tab consistency binding');
assertIncludes(shell,"searchParams.get('impSession')",'tab-bound target validation');
assertIncludes(shell,"upstreamPath==='/impersonation/enter'",'top-level impersonation handoff');
assertIncludes(shell,"impersonationCookie(opaque,maxAge)",'top-level handoff owns opaque HttpOnly cookie');
assertIncludes(ui,"await auth('/impersonation/start'",'Admin UI uses canonical JSON handoff');
assertIncludes(ui,"'x-rona-admin-handoff':'clients-agents-v8'",'Admin UI sends explicit handoff intent');
assertNotIncludes(ui,"form.action=AUTH+'/impersonation/enter'",'fragile browser form handoff retired');
assertIncludes(shell,"upstreamPath==='/impersonation/enter'",'top-level shell handoff remains present');
const authorityProxy=read('functions/portal/admin-authority/[[path]].js');
assertIncludes(authorityProxy,"path === '/impersonation/enter'",'specific admin-authority route owns browser handoff');
assertIncludes(authorityProxy,"PORTAL_ORIGIN_HOSTS",'portal canonical host normalization guard');
assertIncludes(authorityProxy,"path === '/impersonation/start'",'specific admin-authority route owns JSON impersonation start');
assertIncludes(authorityProxy,"impersonationStartPostAllowed(request)",'JSON start has dedicated CSRF guard');
assertIncludes(authorityProxy,"x-rona-admin-handoff",'JSON start requires explicit custom handoff header');
assertIncludes(authorityProxy,"delete payload.data.impersonationToken",'specific route strips opaque token before browser response');
assertIncludes(authorityProxy,"impersonationCookie(opaque, maxAge)",'specific route sets opaque HttpOnly impersonation cookie');

const noReferrerSameOrigin=new Request('https://ronaoil.com/portal/admin-authority/impersonation/enter',{
  method:'POST',
  headers:{'sec-fetch-site':'same-origin'}
});
assert.equal(impersonationEnterPostAllowed(noReferrerSameOrigin),true,'same-origin form POST without Origin/Referer must be accepted');

const explicitSameOrigin=new Request('https://ronaoil.com/portal/admin-authority/impersonation/enter',{
  method:'POST',
  headers:{origin:'https://ronaoil.com','sec-fetch-site':'same-origin'}
});
assert.equal(impersonationEnterPostAllowed(explicitSameOrigin),true,'explicit same-origin POST must be accepted');

const foreignOrigin=new Request('https://ronaoil.com/portal/admin-authority/impersonation/enter',{
  method:'POST',
  headers:{origin:'https://example.com','sec-fetch-site':'cross-site'}
});
assert.equal(impersonationEnterPostAllowed(foreignOrigin),false,'foreign origin must remain denied');

const explicitCrossSite=new Request('https://ronaoil.com/portal/admin-authority/impersonation/enter',{
  method:'POST',
  headers:{'sec-fetch-site':'cross-site'}
});
assert.equal(impersonationEnterPostAllowed(explicitCrossSite),false,'explicit cross-site legacy form POST must remain denied');

const absentFetchMetadata=new Request('https://ronaoil.com/portal/admin-authority/impersonation/enter',{method:'POST'});
assert.equal(impersonationEnterPostAllowed(absentFetchMetadata),true,'legacy authenticated form POST may omit Origin/Referer/Fetch Metadata and must reach the ADMIN session gate');

const nonCanonicalHost=new Request('https://evil.example/portal/admin-authority/impersonation/enter',{
  method:'POST',
  headers:{'sec-fetch-site':'same-origin'}
});
assert.equal(impersonationEnterPostAllowed(nonCanonicalHost),false,'same-origin metadata on a non-canonical host must remain denied');
assertIncludes(ui,"window.location.assign(targetPath+'?impSession='",'JSON handoff navigates only after server-owned cookie is set');
assertIncludes(logout,"clearCookie('rona_admin_imp')",'logout clears impersonation');
assertNotIncludes(shell,"request.headers.get('x-rona-admin-impersonation-token')",'browser must not supply trusted impersonation token');
assertNotIncludes(ownerProxy,"request.headers.get('x-rona-admin-impersonation-token')",'owner proxy must not trust browser impersonation token');

// Dual identity is explicit and immutable provenance is append-only.
for(const marker of [
  'actor_admin_portal_user_id',
  'actor_admin_auth_user_id',
  'actor_admin_session_id',
  'effective_portal_user_id',
  'effective_role',
  'impersonation_session_id',
  'target_client_key',
  'target_agent_person_key',
  'correlation_id'
]) assertIncludes(migration,marker,'migration audit contract');
assertIncludes(migration,'admin_impersonation_events_immutable','immutable impersonation event trigger');
assertIncludes(shared,'actorAuth:string;actorUser:string;actorName:string;actorRoles:string[]','Portal dual identity');
assertIncludes(shared,'user:impersonation.effectiveUserId','effective target identity');
assertIncludes(shared,'roles:[impersonation.effectiveRole]','no Admin privilege bleed');
assertIncludes(owner,'actorUserId=ctx.actorUserId||ctx.userId','owner audit real actor');
assertIncludes(owner,'impersonationMetadata','owner audit effective subject provenance');
assertIncludes(portalApi,'recordImpersonationEvent','Portal API immutable request provenance');

// Company is hard-bound even when a Client user owns more than one Company.
for(const src of [imp,client,shared,portalApi,owner,claims]){
  assertIncludes(src,'targetClientKey','hard-bound Client context');
}
assertIncludes(control,'TARGET_PORTAL_USER_SELECTION_REQUIRED','multi-user deterministic Company entry');
assertIncludes(control,'subjectMode:users.length?"PORTAL_USER":"ADMIN_ENTITY"','Company without Portal user receives explicit Admin entity preview');
assertIncludes(control,'const adminEntity=users.length===0','Client or Agent no-user preview is deterministic');
assertIncludes(control,'readOnly:adminEntity','Company no-user preview is read-only');
assertIncludes(imp,'subjectMode: "PORTAL_USER" | "ADMIN_ENTITY"','impersonation subject mode is explicit');
assertIncludes(imp,"coalesce(ais.metadata->>'subjectMode','PORTAL_USER')='ADMIN_ENTITY'",'resolver recognizes Admin entity preview');
assertIncludes(shared,'isAdminEntityClient','Portal read scope recognizes Admin entity preview');
assertIncludes(shared,'isAdminEntityAgent','Portal read scope recognizes no-user Agent Admin entity preview');
assertNotIncludes(shared,'targetClientKey\\n    ?await sql','Portal shared runtime must not contain escaped source newlines');
assertIncludes(control,'canImpersonate:users.length<=1','Agent without Portal user remains enterable by Admin');
assertIncludes(control,'canImpersonate:true','Company without Portal user remains enterable by Admin');
assertIncludes(ui,"Открытие кабинета агента в административном режиме просмотра.",'Agent no-user Admin preview is visible in UI');
assertIncludes(agent,'isAdminEntityAgent','Agent read projection supports Admin entity preview');
assertIncludes(portalApi,'route.startsWith("/v1/agent/")','Agent Admin entity mutations are fail-closed');
assertIncludes(portalApi,'ADMIN_ENTITY_PREVIEW_READ_ONLY','Admin entity mutations fail closed');
assertIncludes(owner,'b.client_key = any(${keys}::uuid[])','owner Client bootstrap Company bound');
assertIncludes(claims,'boundClient(ctx)','claims Company bound');

// Agent Person V2 remains the authority. Nullable legal entity is not reintroduced as identity.
assertIncludes(control,'agentPersonId','Agent Person target');
assertIncludes(agent,'targetAgentPersonKey','Agent Person hard-bound');
assertIncludes(imp,'agent_person_key','Agent Person resolver');
assertIncludes(control,'AGENT_PORTAL_USER_INVARIANT_VIOLATION','Agent >1 fail closed');
assertNotIncludes(control,'AGENT_PROFILE','no legacy Agent Profile authority');

// Full target mutations are preserved while actor attribution remains Admin.
assertIncludes(phase5d,'server_admin_impersonated_client_submit_application_v12','Client application mutation under impersonation');
assertIncludes(communications,'server_admin_impersonated_submit_reverse_event','Client message mutation under impersonation');
assertIncludes(events,'server_admin_impersonated_submit_reverse_event','Client/Agent event mutation under impersonation');
assertIncludes(migration,"'APPLICATION_SUBMIT_V12_IMPERSONATED'",'Client application Admin audit');
assertIncludes(migration,"'REVERSE_EVENT_SUBMIT_IMPERSONATED'",'Client/Agent event Admin audit');
assertIncludes(claims,'actorUser(ctx)','claim actor attribution');
assertIncludes(owner,'ctx.impersonation?ctx.actorUserId:ctx.userId','document upload Admin actor attribution');

// Application Business V2 impersonation writes stay atomic and server-only.
assertIncludes(appBusiness,'submit_admin_impersonated_client_application_bundle_v2','atomic impersonated Application Business create');
assertIncludes(appBusiness,'submit_admin_impersonated_delivered_application_bundle_v2','atomic impersonated delivered-price command');
assertIncludes(appBusiness,"ctx?.impersonation?.effectiveRole==='CLIENT'",'effective Client write switch');
assertNotIncludes(appBusiness,'APPLICATION_IMPERSONATION_WORKFLOW_OUT_OF_STAGE3_SCOPE','temporary Stage 3 gap removed');
for(const marker of [
  'assert_admin_client_impersonation_business_v2',
  'submit_admin_impersonated_client_application_bundle_v2',
  'submit_admin_impersonated_delivered_application_bundle_v2',
  'APPLICATION_BUSINESS_V2_SUBMIT_IMPERSONATED',
  'APPLICATION_BUSINESS_V2_DELIVERED_PRICE_IMPERSONATED',
  'APPLICATION_IMPERSONATION_AUTHORITY_DENIED',
  'IMPERSONATION_TARGET_CLIENT_KEY_MISMATCH'
]) assertIncludes(migration,marker,'Application Business V2 impersonation completion');
assertIncludes(migration,"from public,anon,authenticated,service_role",'server-only Application Business authority');
assertIncludes(migration,"target_client_key',authz.client_key",'hard Company audit provenance');
assertIncludes(migration,"'effective_portal_user_id',p_effective_portal_user_id",'effective Client audit provenance');

// Retirement is fail-closed, atomic, non-destructive to historical business data.
for(const state of ['PREFLIGHT','RETIRING','AUTH_CLEANUP_PENDING','VERIFYING','COMPLETED','FAILED_RETRYABLE']){
  assertIncludes(migration,state,'retirement operation lifecycle');
}
assertIncludes(control,'ACTIVE_DEALS_DECISION_REQUIRED','active Deal hard blocker');
assertIncludes(control,'NONTERMINAL_APPLICATIONS_DECISION_REQUIRED','nonterminal Application hard blocker');
assertIncludes(control,'for update','retirement row/entity locks');
assertIncludes(control,'await sql.begin(async(tx:any)=>','single DB transaction');
assertIncludes(control,"lifecycle_state='ARCHIVED'::portal_private.lifecycle_state_enum",'master archive semantics');
assertIncludes(control,'admin_auth_cleanup_outbox','post-commit Auth cleanup');
assertIncludes(control,'AUTH_CLEANUP_RETRY_REQUIRED','Auth cleanup retry without resurrection');
assertNotIncludes(control,'delete from portal_private.clients','no physical Company delete');
assertNotIncludes(control,'delete from portal_private.agent_persons','no physical Agent delete');
for(const historical of [
  'update portal_private.deals set',
  'delete from portal_private.deals',
  'update portal_private.documents set',
  'delete from portal_private.documents',
  'update portal_private.payment_allocations set',
  'delete from portal_private.payment_allocations',
  'update portal_private.rail_documents set',
  'delete from portal_private.rail_documents'
]) assertNotIncludes(control,historical,'historical archive must be untouched');

// Shared Client user survives when another valid Client scope remains.
assertIncludes(control,'clientScope.length','shared Client user conditional retirement');
assertIncludes(control,'stillActive.length','Portal user preserved when another role remains');

// Browser cannot forge authority; service role is never shipped to browser.
assertNotIncludes(shell,'service_role','no service role in portal shell');
assertNotIncludes(ownerProxy,'service_role','no service role in owner proxy');
assertIncludes(shell,"headers.set('x-rona-admin-impersonation-token',impersonationToken)",'server adds impersonation context');
assertIncludes(shell,"const impersonationToken=String(cookies[IMPERSONATION_COOKIE]",'authority sourced from HttpOnly cookie');
assertIncludes(ownerProxy,"const impersonationToken=targetPath?cookieImpersonation:''",'Admin tabs isolated from target impersonation');

// Production entrypoint wrappers must resolve to this reconciled Stage 2 tree, not stale remote cores.
assertIncludes(paymentsEntry,"await import('./application-business-bootstrap-v2.ts');",'Portal API payments wrapper uses local application entry');
assertNotIncludes(paymentsEntry,'5aceffe2725a904e8e0ded562e483f012e861085/supabase/functions/rona-portal-api/application-business-bootstrap-v2.ts','stale Portal application pin');
assertIncludes(applicationEntry,"from './shared.ts'",'Application wrapper uses local shared authority');
assertIncludes(applicationEntry,"await import('./stage24-bootstrap.ts');",'Application wrapper uses local lifecycle chain');
assertIncludes(stage21Entry,'await import("./bootstrap.ts");','Stage21 uses local reconciled bootstrap');
assertIncludes(controlPlaneEntry,"await import('./index.ts');",'Admin control-plane wrapper uses local Stage 2 core');
assertIncludes(ownerAcceptanceEntry,'await import("./index.ts");','Owner acceptance wrapper uses local Stage 2 core');

// Parallel tabs: a new start revokes prior session; stale tab cannot terminate/clear the newer one.
assertIncludes(control,"end_reason='REPLACED_BY_NEW_SESSION'",'new session revokes old session');
assertIncludes(control,'if(tabId!==imp.id)fail("IMPERSONATION_TAB_INVALID",409)','stale tab cannot end current session');
assertIncludes(shell,"tabSession!==String(impersonation.data?.id||'')",'tab URL is bound to current session');
assertIncludes(shell,"upstreamPath==='/impersonation/end'&&UUID_RE.test(tabId)",'return requires tab id');

// Stage 2 must not modify forbidden subsystem sources.
const historicalHead='99b956171fb803963dfa92e1452095be4e2cd15f';
assert.equal(git('merge-base',historicalHead,releaseBase),historicalHead,'current production must contain accepted Stage 2 release');
const changed=git('diff','--name-only',BASE,historicalHead).split('\n').filter(Boolean);
const releaseProof=verifyOwnerApprovedReleaseScope(releaseBase,head);
const currentChanged=git('diff','--name-only',releaseBase,head).split('\n').filter(Boolean);
const allowedStage2EntrypointBridges=new Set([
  'supabase/functions/rona-portal-api/payments-v8-production-hardening.ts',
]);
const forbidden=[
  /^supabase\/functions\/.*rail/i,
  /^supabase\/functions\/.*finance/i,
  /^supabase\/functions\/.*payments/i,
  /^supabase\/migrations\/.*rail/i,
  /^supabase\/migrations\/.*finance/i,
  /^supabase\/migrations\/.*payments/i,
];
// Only the approved Client Requests individual-load review migration has "rail"
// in its filename. It is not a Rail subsystem edit. The historical Stage 2
// check never receives this exception; the current release must first pass the
// exact full owner approval contract, including this migration's frozen bytes.
const individualLoadReviewPath='supabase/migrations/20270101220800_client_request_individual_rail_load_v1.sql';
const individualLoadReviewApproval='governance/owner-approved-applications-owner-feedback-release-20270102.json';
const individualLoadReviewBase='d3054e93f69e940307fde2b57b408d138803cd10';
const individualLoadReviewSha='b81bbb6a202721b481f4a85f1d1549ade92e71066d6d8ea2b02e04a395fb4a23';
function isExactIndividualLoadReview(path,proof){
  if(path!==individualLoadReviewPath||releaseBase!==individualLoadReviewBase||proof.base!==individualLoadReviewBase||proof.head!==head||proof.approval!==individualLoadReviewApproval)return false;
  const approved=JSON.parse(execFileSync('git',['show',`${head}:${individualLoadReviewApproval}`],{encoding:'utf8'}));
  return approved.productionBase===individualLoadReviewBase&&approved.files[path]===individualLoadReviewSha;
}
// New Monitoring closeout is an independently approved exact source, not a
// modification of the historical Stage 2 rail subsystem. No sibling exception.
const monitoringCloseoutPath='supabase/functions/rona-owner-acceptance/monitoring-rail-closeout-v1.mjs';
const monitoringCloseoutBase='ca8766f4856727f67eb967b5b0e1defe839447aa';
const monitoringCloseoutApproval='governance/owner-approved-native-monitoring-center-release-20270102.json';
const monitoringCloseoutSha='c9e4f3bb1843dc6e9904685f32082b51d60a8dc8c295ef752d21e911fa74add8';
const monitoringFinalEvidencePath='supabase/functions/rona-owner-acceptance/monitoring-rail-final-evidence-v1.mjs';
const monitoringFinalEvidenceSha='156401cde5d055a3d148c2258e67401c8ea653ece0c57599cde7e2c00797195c';
const monitoringFinalEvidenceMigration='supabase/migrations/20270102065000_monitoring_rail_final_evidence_v1.sql';
const monitoringFinalEvidenceMigrationSha='e3b735f726c6c3209d69c3b541e4bc8f25b1d75b4d5c006189b2ecf9d7af65b3';

function isExactMonitoringCloseout(path,proof){
  const expected=path===monitoringCloseoutPath?monitoringCloseoutSha:path===monitoringFinalEvidencePath?monitoringFinalEvidenceSha:path===monitoringFinalEvidenceMigration?monitoringFinalEvidenceMigrationSha:null;
  if(!expected||releaseBase!==monitoringCloseoutBase||proof.base!==monitoringCloseoutBase||proof.head!==head||proof.approval!==monitoringCloseoutApproval)return false;
  const approved=JSON.parse(execFileSync('git',['show',`${head}:${monitoringCloseoutApproval}`],{encoding:'utf8'}));
  return approved.productionBase===monitoringCloseoutBase&&approved.files[path]===expected;
}
function assertNoForbiddenSubsystem(paths,proof=null){
  for(const path of paths){
    if(allowedStage2EntrypointBridges.has(path))continue;
    if(proof&&isExactIndividualLoadReview(path,proof))continue;
    if(proof&&isExactMonitoringCloseout(path,proof))continue;
    for(const re of forbidden)assert.ok(!re.test(path),`forbidden subsystem modified: ${path}`);
  }
}
assertNoForbiddenSubsystem(changed);
assertNoForbiddenSubsystem(currentChanged,releaseProof);
// Negative controls: the same path is still forbidden in historical Stage 2
// and without exact current approval; sibling Rail/Finance/Payments paths
// cannot use the exception even when the real release proof is supplied.
assert.throws(()=>assertNoForbiddenSubsystem([individualLoadReviewPath]),/forbidden subsystem modified/);
assert.throws(()=>assertNoForbiddenSubsystem([monitoringCloseoutPath]),/forbidden subsystem modified/);
assert.throws(()=>assertNoForbiddenSubsystem([monitoringCloseoutPath],{...releaseProof,approval:'other'}),/forbidden subsystem modified/);
for(const approvedPath of [monitoringFinalEvidencePath,monitoringFinalEvidenceMigration]){
  assert.throws(()=>assertNoForbiddenSubsystem([approvedPath]),/forbidden subsystem modified/);
  assert.throws(()=>assertNoForbiddenSubsystem([approvedPath],{...releaseProof,approval:'other'}),/forbidden subsystem modified/);
}
assert.throws(()=>assertNoForbiddenSubsystem(['supabase/functions/rona-owner-acceptance/monitoring-rail-final-evidence-other-v1.mjs'],releaseProof),/forbidden subsystem modified/);

assert.throws(()=>assertNoForbiddenSubsystem(['supabase/functions/rona-owner-acceptance/monitoring-rail-closeout-other-v1.mjs'],releaseProof),/forbidden subsystem modified/);
assert.throws(()=>assertNoForbiddenSubsystem([individualLoadReviewPath],{...releaseProof,approval:'other'}),/forbidden subsystem modified/);
for(const sibling of ['supabase/migrations/20270101220801_client_request_individual_rail_load_v1.sql','supabase/functions/rail-current/index.ts','supabase/migrations/20270101220800_finance.sql','supabase/migrations/20270101220800_payments.sql'])assert.throws(()=>assertNoForbiddenSubsystem([sibling],releaseProof),/forbidden subsystem modified/);

// No production deployment/mutation artifact is introduced by this PR.
assert.ok(changed.some(p=>p==='supabase/migrations/20260919223000_admin_impersonation_entity_retirement_v1.sql'),'Stage 2 migration source is present');
assert.ok(changed.some(p=>p==='supabase/functions/rona-admin-control-plane/admin-entity-control-v1.ts'),'Stage 2 control service is present');

console.log(JSON.stringify({
  stage:'ADMIN_ENTITY_CONTROL_STAGE2_SOURCE',
  base:BASE,
  head,
  changedFiles:changed.length,
  visualFreeze:'PASS',
  optionsUi:'PASS',
  dualIdentity:'PASS',
  hardBoundClient:'PASS',
  agentPersonV2:'PASS',
  retirementSafety:'PASS',
  parallelTabs:'PASS'
},null,2));
