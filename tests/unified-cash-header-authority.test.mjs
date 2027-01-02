import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {onRequest} from '../functions/portal/api/[[path]].js';
const tab='ab000000-0000-4000-8000-000000000001';
const origin='https://ronaoil.com';
const cookie='rona_portal_at=synthetic-access; rona_admin_imp=synthetic-preview';
const req=(headers={},method='GET',path='/portal/api/session/authority')=>new Request(origin+path,{method,headers:{cookie,'x-rona-client-source':'CASH_HEADER_PROFILE_V1',...headers}});
const prove=role=>({ok:true,authority:'PORTAL_SESSION_AUTHORITY_V1',session:{state:'ACTIVE'},user:{roles:[role],display_name:'Synthetic target'}});
const result=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}});
test('current session authority forwards explicit exact impersonation tab only for this GET, never direct no-tab or another route',async t=>{
 const calls=[];t.mock.method(globalThis,'fetch',async(u,init)=>{const h=new Headers(init.headers);calls.push({url:String(u),method:init.method,headers:h});return result(prove(h.get('x-rona-impersonation-tab')?'CLIENT':'ADMIN'));});
 let r=await onRequest({request:req()});assert.equal(r.status,200);assert.equal(calls.length,1);assert.equal(calls[0].headers.get('x-rona-admin-impersonation-token'),null);assert.equal(calls[0].headers.get('x-rona-impersonation-tab'),null);assert.equal((await r.json()).user.roles[0],'ADMIN');
 r=await onRequest({request:req({'x-rona-impersonation-tab':tab})});assert.equal(r.status,200);assert.equal(calls.length,2);assert.equal(calls[1].headers.get('x-rona-admin-impersonation-token'),'synthetic-preview');assert.equal(calls[1].headers.get('x-rona-impersonation-tab'),tab);assert.equal(calls[1].headers.get('authorization'),'Bearer synthetic-access');assert.deepEqual((await r.json()).user,{display_name:'Synthetic target',roles:['CLIENT']});assert.equal(r.headers.getSetCookie().length,0);
 await onRequest({request:req({'x-rona-impersonation-tab':tab},'GET','/portal/api/v1/admin/bootstrap')});assert.equal(calls[2].headers.get('x-rona-admin-impersonation-token'),null);assert.equal(calls[2].headers.get('x-rona-impersonation-tab'),null);
 await onRequest({request:req({'x-rona-impersonation-tab':tab,origin},'POST')});assert.equal(calls[3].headers.get('x-rona-admin-impersonation-token'),null);assert.equal(calls[3].headers.get('x-rona-impersonation-tab'),null);
});
test('missing preview cookie or malformed tab never devolves into actor profile',async t=>{
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;return result(prove('ADMIN'));});
 let r=await onRequest({request:req({'x-rona-impersonation-tab':tab,cookie:'rona_portal_at=synthetic-access'})});assert.equal(r.status,409);assert.equal(r.headers.get('x-rona-impersonation-ended'),null);assert.equal(r.headers.getSetCookie().length,0);assert.equal((await r.json()).code,'IMPERSONATION_SESSION_INVALID');
 r=await onRequest({request:req({'x-rona-impersonation-tab':'forged'})});assert.equal(r.status,409);assert.equal((await r.json()).code,'IMPERSONATION_TAB_INVALID');assert.equal(calls,0);
});
test('expired or denied exact target never returns a substituted role',async t=>{
 let calls=0;t.mock.method(globalThis,'fetch',async(u,init)=>{calls++;assert.equal(new Headers(init.headers).get('x-rona-impersonation-tab'),tab);return result({ok:false,code:'PORTAL_ACCESS_DENIED'},401);});
 const r=await onRequest({request:req({'x-rona-impersonation-tab':tab,cookie:cookie+'; rona_portal_rt=synthetic-refresh'})});assert.equal(r.status,401);assert.equal(r.headers.get('x-rona-impersonation-ended'),null);assert.equal(r.headers.getSetCookie().length,0);assert.equal(calls,1);assert.ok(!(await r.text()).includes('Synthetic target'));
});
test('Cash shader has exact approved source hash and explicit supersession lineage, all labels use existing read-only role/selection authority',()=>{
 const assets='portal-src/ecosystem-v2/assets/',manifest=JSON.parse(readFileSync('portal-src/ecosystem-v2/visual-assets.sha256.json','utf8')),key='monitoring-native-v1/nav.js',hash=createHash('sha256').update(readFileSync(assets+key)).digest('hex');
 assert.equal(hash,'80af13985fabd592c873be26d9ecb98cb0b63469152eefff9c3acb6cdc81eac0');assert.equal(manifest.source[key],hash);assert.equal(manifest.owner_approved_source_replacements[key].previous_sha256,'faa94567a44d8ac6ca1fbcf24e5e5fca1124621daa6408c63561582d6db37a66');assert.equal(manifest.owner_approved_source_replacements[key].source_archive_sha256,'c1a34bbd6487e74bf402f02c16d9020606264ae1220f1ecbdbb45210596375e1');
 const s=readFileSync(assets+'monitoring-native-v1/navigation.js','utf8');assert.match(s,/fetch\('\/portal\/api\/session\/authority',\{method:'GET',credentials:'same-origin',cache:'no-store'/);assert.match(s,/j\.session\?\.state!=='ACTIVE'/);assert.match(s,/!j\.user\.roles\.includes\(expectedRole\)/);assert.match(s,/previewTab&&j\.user\.roles\.length!==1/);assert.doesNotMatch(s,/localStorage\.|sessionStorage\.|method:'POST'|authorization:|service_role|Синтетич/);assert.match(s,/role==='agent'&&who9\.profileReady&&typeof openProfile==='function'/);
 for(const role of ['client','agent']){const c=readFileSync(assets+role+'-canonical-live.js','utf8');assert.match(c,/cooperation\.state\(\)/);if(role==='client'){assert.match(c,/pairKey\(q\.context\)===id/);assert.match(c,/void chooseFirm\(i\)/);}else assert.match(c,/openProfile:\(\)=>\{if\(cooperation\.active\(\)&&ME\.id\)go\('me'\)/);}
});

test('passive label never refreshes or clears an absent access cookie, while ordinary no-marker authority is untouched',async t=>{let calls=0;t.mock.method(globalThis,'fetch',async(u,init)=>{calls++;assert.ok(!String(u).includes('/auth/v1/token'));const h=new Headers(init.headers);assert.equal(h.get('x-rona-admin-impersonation-token'),null);return result(prove('ADMIN'));});let r=await onRequest({request:req({cookie:'rona_portal_rt=synthetic-refresh'})});assert.equal(r.status,401);assert.equal(r.headers.getSetCookie().length,0);assert.equal(calls,0);r=await onRequest({request:req({'x-rona-client-source':'different','x-rona-impersonation-tab':tab})});assert.equal(r.status,200);assert.equal(calls,1);assert.equal((await r.json()).user.roles[0],'ADMIN');});
