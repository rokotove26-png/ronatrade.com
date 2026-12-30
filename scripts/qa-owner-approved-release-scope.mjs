import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const blob=(ref,path)=>execFileSync('git',['show',`${ref}:${path}`],{maxBuffer:32*1024*1024});
const digest=b=>createHash('sha256').update(b).digest('hex');
export const APPROVAL_FILE='governance/owner-approved-canonical-risk-release-20261230.json';
// This is an exact release-specific approval, not a path-prefix exception.
// Compare committed bytes (never a build-mutated working tree) and every
// changed path against the owner's reviewed manifest. No fallback on mismatch.
export function verifyOwnerApprovedReleaseScope(base,head=git('rev-parse','HEAD')){
 assert.match(base,/^[0-9a-f]{40}$/);assert.match(head,/^[0-9a-f]{40}$/);
 const approval=JSON.parse(blob(head,APPROVAL_FILE).toString('utf8'));
 assert.equal(approval.version,'RONA_OWNER_APPROVED_EXACT_DELTA_V1');
 assert.equal(approval.productionBase,base,'owner approval must bind the exact current release');
 assert.equal(git('merge-base',base,head),base,'candidate must descend from approved release');
 const actual=git('diff','--name-only',base,head).split('\n').filter(Boolean).sort();
 const expected=[...Object.keys(approval.files),APPROVAL_FILE].sort();
 assert.deepEqual(actual,expected,'unexpected changed/absent file outside exact owner approval');
 for(const [path,sha] of Object.entries(approval.files)){
  assert.match(sha,/^[0-9a-f]{64}$/);assert.equal(digest(blob(head,path)),sha,`owner-approved bytes changed: ${path}`);
 }
 return {base,head,files:actual.length,approval:APPROVAL_FILE};
}
if(import.meta.url===pathToFileURL(process.argv[1]||'').href){const proof=verifyOwnerApprovedReleaseScope(process.argv[2],process.argv[3]||undefined);console.log('OWNER_APPROVED_EXACT_RELEASE_DELTA=PASS',JSON.stringify(proof));}
