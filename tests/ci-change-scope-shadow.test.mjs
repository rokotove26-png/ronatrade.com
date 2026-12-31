import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as file} from 'node:fs';
import {createHash} from 'node:crypto';
import {inspect,inspectGit} from '../scripts/qa-ci-change-scope-shadow.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const base='1'.repeat(40),head='2'.repeat(40);
const old="RONA_LANG.lang==='zh'?'呼叫中心':RONA_LANG.lang==='en'?'Call center':'Колл-центр'";
const next="RONA_LANG.lang==='zh'?'联系中心':RONA_LANG.lang==='en'?'Contact center':'Контакт-центр'";
function fixture(roles=['client','agent']){
 const map=new Map(),newMap=new Map(),changes=[];
 const add=(path,bytes)=>{map.set(path,file(path));newMap.set(path,bytes);changes.push({path,oldMode:'100644',newMode:'100644',status:'M'});};
 for(const role of roles){
  const js='portal-src/ecosystem-v2/assets/'+(role==='admin'?'admin-sections':role+'-canonical-live')+'.js';
  const html='portal-src/ecosystem-v2/'+role+'.html';
  const script=Buffer.from(file(js,'utf8').replaceAll(old,next));add(js,script);
  const stem=js.split('/').pop().replace('.js','');const n=role==='admin'?12:16;
  add(html,Buffer.from(file(html,'utf8').replace(new RegExp(stem+'\\.js\\?v=[a-f0-9]{'+(role==='client'?'16,17':n)+'}'),stem+'.js?v='+sha(script).slice(0,n))));
 }
 const focused=roles[0]==='admin'?'tests/admin-call-center-label.test.mjs':'tests/client-agent-call-center-label.test.mjs';
 add(focused,Buffer.from(file(focused,'utf8').replaceAll('Call center','Contact center')));
 return {base,head,changes,map,newMap,read:(side,p)=>(side==='base'?map:newMap).get(p)};
}
function extra(f,path,content='synthetic'){
 f.changes.push({path,status:'A',oldMode:'000000',newMode:'100644'});f.newMap.set(path,Buffer.from(content));return f;
}
const fail=f=>{const r=inspect(f);assert.equal(r.effectiveProfile,'FULL');assert.equal(r.shadowHint,'FULL',JSON.stringify(r));};
for(const roles of [['admin'],['client','agent']])test('exact canonical label delta only gives a non-routing shadow hint: '+roles.join('+'),()=>{
 const f=fixture(roles),r=inspect(f);assert.equal(r.effectiveProfile,'FULL');assert.equal(r.shadowHint,'LABEL_ONLY_STRUCTURAL_CANDIDATE',JSON.stringify(r));assert.equal(r.reviewed,false);
});
for(const p of ['supabase/migrations/unknown.sql','functions/portal/main-ui/index.js','assets/business-record.json','.github/workflows/payment.yml','package-lock.json','unknown.txt'])test('unknown or security/business addition forced full: '+p,()=>fail(extra(fixture(),p)));
test('paired roles must both change',()=>fail(fixture(['client'])));
test('extra JS appended, route change, altered cache, unsafe literal',()=>{
 for(const [path,change] of [
  ['portal-src/ecosystem-v2/assets/client-canonical-live.js',s=>s+'\nwindow.badAuth=true;'],
  ['portal-src/ecosystem-v2/assets/client-canonical-live.js',s=>s.replace("['msgs'","['other'")],
  ['portal-src/ecosystem-v2/client.html',s=>s.replace('</head>','<script>bad()</script></head>')],
  ['portal-src/ecosystem-v2/assets/client-canonical-live.js',s=>s.replaceAll('Contact center','<script>')]
 ]){const f=fixture();f.newMap.set(path,Buffer.from(change(f.newMap.get(path).toString())));fail(f);}
});
test('symlink, executable mode, missing test and deletion fail',()=>{
 for(const change of [f=>f.changes[0].newMode='120000',f=>f.changes[0].newMode='100755',f=>f.changes[0].status='D',f=>f.changes.pop()]){const f=fixture();change(f);fail(f);}
});
test('independent exact policy verifies bytes but never changes effective full profile',()=>{
 const f=fixture(),m={base,head,kind:'paired',version:'RONA_CI_EXACT_REVIEW_V1',files:Object.fromEntries(f.changes.map(x=>[x.path,sha(f.read('head',x.path))]))};
 f.approvedPolicyBytes=Buffer.from(JSON.stringify(m));f.approvedPolicySha256=sha(f.approvedPolicyBytes);assert.equal(inspect(f).reviewed,true);assert.equal(inspect(f).effectiveProfile,'FULL');
 f.newMap.set('tests/client-agent-call-center-label.test.mjs',Buffer.from('altered synthetic test'));fail(f);
});
test('forged/missing independent policy digest fails closed',()=>{
 const f=fixture();f.approvedPolicyBytes=Buffer.from('{}');f.approvedPolicySha256='0'.repeat(64);fail(f);
});
test('unknown git commits fail closed',()=>assert.equal(inspectGit(base,head).effectiveProfile,'FULL'));

test('live queues are independent while production stages remain serial',()=>{
 const flow=n=>file('.github/workflows/'+n+'.yml','utf8');
 const names=['owner-acceptance-live-production-qa','g82-real-browser-qa','final-production-activation-synchronized-v2','production-live-qa-serialized'];
 const groups=names.map(n=>flow(n).match(/  group: (.+)/)[1]);assert.equal(new Set(groups).size,4);
 const orchestrator=flow(names[3]);
 for(const [a,b] of [['owner-acceptance-live','public-home-auth-boundary'],['g82-real-browser-qa','owner-acceptance-live'],['final-production-activation','g82-real-browser-qa']])assert.ok(orchestrator.includes('  '+a+':\n    needs: '+b));
 const owner=flow('client-owner-targeted-remediation-qa');
 assert.equal(sha(Buffer.from(owner)),'04ac4d64aaf4c4bd94d5d449a4f1488cbd13578adc35adf6f072031a3521c066','owner-approved current-only QA workflow must remain exact');
 assert.match(owner,/CF_PAGES=1 CF_PAGES_BRANCH=release\/public-go-live-v1\.1 npm run build/);
 for(const sha of ['4e07ad9f2591c6135e6de651bdaa06bb80a82e78','d2a4bd75400cfb5f1f095ee997def21b936bceb2','0d205bcf32ea7910ce8be5f30718399cc725f910','77588541119bb1a96375beed3e853e067ab1422f'])assert.ok(!owner.includes(sha),'historical fixed revision must not be built automatically');
 assert.match(owner,/node scripts\/qa-client-canonical-functional\.mjs/);assert.match(owner,/tests\/current-portal-ci-no-legacy-browser\.test\.mjs/);
});
