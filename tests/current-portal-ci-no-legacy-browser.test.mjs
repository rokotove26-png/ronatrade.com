import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=n=>readFileSync('.github/workflows/'+n+'.yml','utf8');
test('the frozen multicontext browser matrix has no automatic release trigger',()=>{
 const s=read('client-multicontext-root-cause-trace-qa');
 const trigger=s.slice(s.indexOf('\non:')+1,s.indexOf('\npermissions:'));
 assert.match(trigger,/workflow_dispatch:/);
 assert.doesNotMatch(trigger,/pull_request:|push:|schedule:/);
});
test('mixed workflows keep current browser/authority proofs without fixed historical application builds',()=>{
 for(const [name,required] of [
 ['client-owner-targeted-remediation-qa',['qa-client-canonical-functional.mjs','client-preview-company-switch.test.mjs','client-ecosystem-canon-fit.test.mjs','ecosystem-v2-stage.test.mjs']],
 ['admin-entity-control-stage2-qa',['qa-client-canonical-functional.mjs','admin-client-impersonation-static-shell.test.mjs','Prove full impersonation and safe retirement','Build isolated authority database']],
 ['client-sidebar-command-nav-v1',['qa-portal-top-navigation-browser.mjs','QA_ROLE=client','qa-client-deals-lifecycle-tabs-v1.mjs','qa-owner-approved-release-scope.mjs']],
 ['admin-sidebar-single-owner-visual-qa',['qa-portal-top-navigation-browser.mjs','QA_ROLE=admin','admin-current-only-shell-contract.test.mjs','admin-shell-resilience.test.mjs','qa-owner-approved-release-scope.mjs']],
 ['admin-prices-premium-visual-only-qa',['Run current-runtime browser regression for Prices','qa-owner-approved-release-scope.mjs','qa-current-price-retirement-v1.mjs']]
 ]){
  const s=read(name);assert.match(s,/pull_request:/);
  assert.doesNotMatch(s,/git worktree add|git archive|PRE_D2A4BD7|PRE_0D205BC|HISTORICAL_\$\{/);
  for(const proof of required)assert.ok(s.includes(proof),name+' missing current proof '+proof);
 }
});
test('current data authorization and mandatory release gates remain present',()=>{
 for(const [name,required] of [
 ['portal-risk-decision-current-qa',['Current portal and authorization regression','Synthetic admin risk decision browser','qa-admin-formula-publication-browser.mjs']],
 ['issue430-owner-authorized-browser-qa',['Actual PostgreSQL 17 authorization, current browser and financial isolation','ISSUE430_AUTHENTICATED_POSTGRES_A_B_A_AUTHORITY_FINANCIAL_ISOLATION=PASS']],
 ['final-production-activation-synchronized-v2',['Verify exact active Claude canon and protected production boundaries','scripts/build-cloudflare-claude-canon.mjs','scripts/verify-claude-v4-production.mjs']],
 ['public-home-auth-boundary-qa',['pull_request:']]
 ]){
  const s=read(name);for(const proof of required)assert.ok(s.includes(proof),name+' missing current proof '+proof);
 }
});
