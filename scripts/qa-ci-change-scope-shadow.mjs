import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
const sha=b=>createHash('sha256').update(b).digest('hex');
const SHA=/^[a-f0-9]{40}$/;
const root='portal-src/ecosystem-v2/';
const profiles={
 admin:{roles:['admin'],test:'tests/admin-call-center-label.test.mjs'},
 paired:{roles:['client','agent'],test:'tests/client-agent-call-center-label.test.mjs'}
};
const rolePaths=role=>({js:root+'assets/'+(role==='admin'?'admin-sections':role+'-canonical-live')+'.js',html:root+role+'.html'});
const exprPattern=/^RONA_LANG\.lang==='zh'\?'([\p{L}\p{N}\p{Zs}.\-–—]+)':RONA_LANG\.lang==='en'\?'([\p{L}\p{N}\p{Zs}.\-–—]+)':'([\p{L}\p{N}\p{Zs}.\-–—]+)'$/u;
function unique(source,regex){const a=[...source.matchAll(regex)];assert.equal(a.length,1);return a[0];}
function replaceOnce(source,old,next){const i=source.indexOf(old);assert(i>=0&&source.indexOf(old,i+old.length)<0);return source.slice(0,i)+next+source.slice(i+old.length);}
function label(role,oldJS,newJS){
 // Only the existing Call-center section may change. Not arbitrary routes,
 // HTML, labels, JS expressions, translations or business strings.
 const nav=role==='admin'?/\['radio', ([^\]]+)\]/g:/\['msgs',\(([^\]]+)\)\]/g;
 const before=unique(oldJS,nav),after=unique(newJS,nav);
 const oldExpr=exprPattern.exec(before[1]),newExpr=exprPattern.exec(after[1]);
 assert(oldExpr&&newExpr&&oldExpr[0]!==newExpr[0]);
 assert(newExpr.slice(1).every(s=>[...s].length<=40&&s.trim()===s&&s.length>0));
 let expected=replaceOnce(oldJS,before[0],after[0]);
 if(role!=='admin'){
  const title=/X\.msgs = \{ name: \(([^,]+)\), sub:/g;
  const oldTitle=unique(oldJS,title),newTitle=unique(newJS,title);
  assert.equal(oldTitle[1],before[1]);assert.equal(newTitle[1],after[1]);
  expected=replaceOnce(expected,oldTitle[0],newTitle[0]);
 }
 assert.equal(newJS,expected,'non-label source delta');
 return newExpr.slice(1);
}
export function inspect({base,head,changes,read,approvedPolicyBytes,approvedPolicySha256}){
 // Effective profile deliberately FULL for every shadow result, even if an
 // independently pinned policy matches. No test routing until separate review.
 const full=reason=>({effectiveProfile:'FULL',shadowHint:'FULL',base,head,reason});
 try{
  assert(SHA.test(base)&&SHA.test(head)&&base!==head);
  const files=changes.map(x=>x.path).sort();assert.equal(new Set(files).size,files.length);
  const profile=Object.entries(profiles).find(([,v])=>v.roles.every(r=>Object.values(rolePaths(r)).every(p=>files.includes(p))));
  assert(profile,'unknown source scope');
  const [kind,p]=profile,allowed=new Set(p.roles.flatMap(r=>Object.values(rolePaths(r))));
  let names;
  for(const role of p.roles){
   const {js,html}=rolePaths(role);
   const before=read('base',js).toString('utf8'),after=read('head',js).toString('utf8');
   assert(Buffer.from(before).equals(read('base',js))&&Buffer.from(after).equals(read('head',js)));
   const next=label(role,before,after);if(names)assert.deepEqual(next,names);names=next;
   const oldHtml=read('base',html).toString('utf8'),newHtml=read('head',html).toString('utf8');
   const stem=js.split('/').pop().replace('.js',''),n=role==='admin'?12:16;
   const oldWidth=role==='client'?'16,17':String(n); // Existing #1379 Client cache marker has 17 hex chars.
   const version=unique(oldHtml,new RegExp(stem+'\\.js\\?v=[a-f0-9]{'+oldWidth+'}(?=")','g'))[0];
   assert.equal(newHtml,replaceOnce(oldHtml,version,stem+'.js?v='+sha(read('head',js)).slice(0,n)),'non-cache HTML delta');
  }
  assert(files.includes(p.test),'focused label regression missing');
  for(const c of changes){
   assert(c.newMode==='100644'&&['100644','000000'].includes(c.oldMode));
   assert(c.status===(c.oldMode==='000000'?'A':'M'));
   if(allowed.has(c.path))assert.equal(c.oldMode,'100644');
   else assert(c.path===p.test||c.path==='scripts/qa-owner-approved-release-scope.mjs'||/^governance\/owner-approved-[a-z0-9-]+-release-[0-9]{8}\.json$/.test(c.path),'unknown change');
  }
  // An exact reviewed manifest digest must come from an independent trusted
  // controller, never a PR-authored hash or policy. This workflow supplies none.
  let reviewed=false;
  if(approvedPolicyBytes||approvedPolicySha256){
   assert(approvedPolicyBytes&&/^[a-f0-9]{64}$/.test(approvedPolicySha256)&&sha(approvedPolicyBytes)===approvedPolicySha256,'invalid independent approval');
   const m=JSON.parse(approvedPolicyBytes);assert.deepEqual(Object.keys(m).sort(),['base','files','head','kind','version']);assert.equal(m.version,'RONA_CI_EXACT_REVIEW_V1');assert.equal(m.base,base);assert.equal(m.head,head);assert.equal(m.kind,kind);
   assert.deepEqual(Object.keys(m.files).sort(),files);
   for(const f of files)assert.equal(m.files[f],sha(read('head',f)),'approved byte mismatch');
   reviewed=true;
  }
  return {effectiveProfile:'FULL',shadowHint:'LABEL_ONLY_STRUCTURAL_CANDIDATE',base,head,kind,labels:names,reviewed,files,notice:'All existing checks remain mandatory; no deployment or routing authorization.'};
 }catch(e){return full(e.message);}
}
export function inspectGit(base,head){
 try{
  assert(SHA.test(base)&&SHA.test(head));const git=(...args)=>execFileSync('git',args,{maxBuffer:32*1024*1024});
  assert.equal(git('rev-parse',base+'^{commit}').toString().trim(),base);
  assert.equal(git('rev-parse',head+'^{commit}').toString().trim(),head);
  assert.equal(git('merge-base',base,head).toString().trim(),base);
  assert.equal(git('rev-parse','HEAD').toString().trim(),base,'must run from trusted base');
  const parts=git('diff','--raw','-z','--no-renames','--no-ext-diff',base,head).toString().split('\0');
  assert.equal(parts.pop(),'');assert.equal(parts.length%2,0);
  const changes=[];for(let i=0;i<parts.length;i+=2){const m=/^:(\d{6}) (\d{6}) [a-f0-9]+ [a-f0-9]+ ([AM])$/.exec(parts[i]);assert(m);changes.push({oldMode:m[1],newMode:m[2],status:m[3],path:parts[i+1]});}
  return inspect({base,head,changes,read:(side,path)=>git('show',(side==='base'?base:head)+':'+path)});
 }catch(e){return {effectiveProfile:'FULL',shadowHint:'FULL',base,head,reason:e.message};}
}
if(import.meta.url===pathToFileURL(process.argv[1]||'').href)console.log(JSON.stringify(inspectGit(process.argv[2],process.argv[3])));
