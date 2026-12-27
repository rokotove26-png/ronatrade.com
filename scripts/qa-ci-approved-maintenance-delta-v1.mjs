// Proposed narrowly bound exception for the exact owner-approved technical PR1298
// package only. Not a generic workflow allowlist. Must be reviewed as a whole.
import {execFileSync} from 'node:child_process';
const BASE='287b3ebd3129698f920e3144b77f1bef19cb3e83';
const APPROVED='9a3c115ea3b7cec9877cd54f137f9972fc98cc69';
const RELEASE='90b5be8c92ae32e93a4be90e7e20d2c4a1dd8772';
const HEAD_REF='ci/rona-workflow-recovery-phase1';
const ADDITIONS=[
 '.github/workflows/issue430-owner-authorized-browser-qa.yml',
 'scripts/qa-issue430-archived-source-denial-20261227.mjs',
 '.github/workflows/client-application-business-v2-qa.yml',
 'scripts/qa-client-deals-first-paint-parity-v1.mjs',
 '.github/workflows/issue670-client-online-rail-parity.yml',
 'scripts/qa-client-deal-passport-authoritative-economics-v1.mjs',
 'tests/admin-entity-control-stage2.test.mjs',
 'tests/admin-operations-current-v2/single-owner-static.test.mjs',
 'tests/client-application-business-v2/runtime/build-proof.mjs',
 'tests/client-deal-closeout-projection-v1.test.mjs',
 '.github/workflows/issue430-resource-company-corrective-qa.yml',
 '.github/workflows/client-multiclient-parity-430-qa.yml',
 'scripts/qa-issue430-resource-company-current-local.mjs',
 'scripts/qa-client-owner-retest-current-local-v6.mjs',
 'governance/client-qa-semantic-maintenance-20261227.json',
 '.github/workflows/admin-prices-premium-visual-only-qa.yml',
 'scripts/qa-ci-approved-maintenance-delta-v1.mjs',
 'tests/admin-prices-premium-current-regression.test.mjs'
].sort();
const REVISED_APPROVED_WORKFLOW_BLOBS={".github/workflows/admin-entity-control-stage2-qa.yml":"6c7318ffa6435cd7ebd89ee96455daa8b310f19d",".github/workflows/client-owner-targeted-remediation-qa.yml":"89d73d618d3927b18c3b0b871b2b4d7fe87f34a9","scripts/qa-client-portal-visual-freeze.mjs":"875636e8bf0e26142cc592bf081165f42203f93d"};
function git(args){return execFileSync('git',args,{encoding:'utf8'}).trim()}
function paths(base,head){return git(['diff','--name-only',base,head]).split('\n').filter(Boolean).sort()}
function blob(ref,path){return git(['rev-parse',ref+':'+path])}
function assert(cond,msg){if(!cond)throw Error(msg)}
export function verify({base,head,branch,release}){
 assert(branch===HEAD_REF,'NOT_APPROVED_MAINTENANCE_BRANCH');
 assert(base===BASE||base===RELEASE,'MAINTENANCE_BASE_MISMATCH');
 assert(release===RELEASE,'CURRENT_RELEASE_DRIFT');
 assert(git(['merge-base',release,head])===base,'CURRENT_RELEASE_MERGE_BASE_MISMATCH');
 assert(/^[a-f0-9]{40}$/.test(head),'HEAD_NOT_EXACT_SHA');
 assert(git(['merge-base',APPROVED,head])===APPROVED,'APPROVED_HEAD_NOT_ANCESTOR');
 const allowed=paths(BASE,APPROVED);
 assert(allowed.length===33,'APPROVED_PACKAGE_COUNT_MISMATCH');
 const actual=paths(base,head);
 const expected=[...new Set([...allowed,...ADDITIONS])].sort();
 assert(JSON.stringify(actual)===JSON.stringify(expected),'MAINTENANCE_PATH_SET_MISMATCH');
 for(const path of allowed)assert((REVISED_APPROVED_WORKFLOW_BLOBS[path]||blob(APPROVED,path))===blob(head,path),'MAINTENANCE_BLOB_MISMATCH '+path);
 // The two protected Prices runtime sources/API wrapper + owner API must remain exactly baseline.
 for(const path of ['functions/portal/prices-current-ui.js','functions/portal/price-updates-api.js','functions/portal/owner-api.js'])assert(blob(release,path)===blob(head,path),'PRICES_AUTHORITY_BLOB_CHANGED '+path);
 // Existing 33-path immutable package contains previously verified 7 type-only files.
 // Reject any additional backend file, migration, business source or arbitrary path.
 const backend=actual.filter(x=>x.startsWith('supabase/'));
 const oldBackend=allowed.filter(x=>x.startsWith('supabase/'));
 assert(JSON.stringify(backend)===JSON.stringify(oldBackend),'BACKEND_SCOPE_CHANGED');
 return {base,head,release,approved:APPROVED,changedCount:actual.length,baselineCount:allowed.length};
}
if(process.argv[1]?.endsWith('qa-ci-approved-maintenance-delta-v1.mjs')){
 try{console.log('CI_APPROVED_MAINTENANCE_DELTA=PASS',JSON.stringify(verify({base:process.argv[2],head:process.argv[3],branch:process.argv[4],release:process.argv[5]})))}catch(e){console.error('CI_APPROVED_MAINTENANCE_DELTA=FAIL',e.message);process.exit(1)}
}
