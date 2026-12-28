import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { onRequest } from '../functions/portal/_middleware.js';

const html='<!doctype html><html data-rona-visual-canon="claude-v4"><head></head><body><canvas id="bg"></canvas></body></html>';
const ctx=(path,headers={},status=200,reqHeaders={})=>({request:new Request(`https://ronaoil.com${path}`,{headers:reqHeaders}),next:async()=>new Response(html,{status,headers:{'content-type':'text/html',...headers}})});
const off=globalThis.HTMLRewriter; // exercise the documented Node fallback, no network

test('approved visual inputs retain byte hashes', async()=>{
 const hashes=JSON.parse(await readFile('portal-src/claude-canon-v4/visual-assets.sha256.json','utf8'));
 assert.equal(Object.keys(hashes).length,20);
 for(const [path,want] of Object.entries(hashes))assert.equal(createHash('sha256').update(await readFile('assets/portal-canon-v4/'+path)).digest('hex'),want,path);
});
test('new protected client retains tenant authority but no legacy visual injectors',async()=>{
 const r=await onRequest(ctx('/portal/client',{'x-rona-visual-canon':'claude-v4'}));
 assert.equal(r.status,200);assert.equal(r.headers.get('x-rona-client-tenant-context'),'server-session-authority-v3');assert.match(r.headers.get('cache-control'),/no-store/);
 const s=await r.text();assert.match(s,/rona-client-server-tenant-guard-v1/);
 for(const forbidden of ['client-price-sync-loader','client-application-form-v3-loader','client-shell-guard-v3','client-deal-canonical-visual-v2-loader','client-contract-download-v3-loader','rona-client-canonical-prepaint-v5'])assert.ok(!s.includes(forbidden),forbidden);
});
test('request headers cannot bypass legacy client middleware; old entry stays unchanged',async()=>{
 const r=await onRequest(ctx('/portal/client',{},200,{'x-rona-visual-canon':'claude-v4'}));const s=await r.text();
 assert.match(s,/rona-client-server-tenant-guard-v1/);assert.match(s,/rona-client-price-sync-loader/);assert.match(s,/client-deal-canonical-visual-v2-loader/);
});
test('access-denied or unauthenticated response remains untouched',async()=>{
 for(const status of [401,403,503]){const r=await onRequest(ctx('/portal/client',{'x-rona-visual-canon':'claude-v4'},status));assert.equal(r.status,status);assert.equal(await r.text(),html)}
});
test('visual header can only be emitted downstream after the real role and client-context checks',async()=>{
 const s=await readFile('functions/portal/[[path]].js','utf8');const fn=s.slice(s.indexOf('async function serveStaticProtected'),s.indexOf('async function serveStaff'));
 const role=fn.indexOf("if(!normalAllowed&&!impersonation?.data)return html(deniedPage('ROLE_MISMATCH')");const context=fn.indexOf('const gate = await requireRealClientContext');const marker=fn.indexOf("headers.set('x-rona-visual-canon','claude-v4')");
 assert.ok(role>=0&&context>role&&marker>context);assert.match(fn,/if \(!gate\.ok\)/);assert.match(fn,/return html\(deniedPage\('CLIENT_CONTEXT_NOT_AUTHORIZED'\), 403/);assert.match(fn,/if\(impersonation\?\.data\)rewriter\.on\('head',new HeadPrepend\(bridge\)\)/);
});

test('owner-only Admin runtime uses exact protected session authority; no public asset alias',async()=>{
 const {onRequest:runtime}=await import('../functions/portal/admin-canon-runtime.js');
 const prev=globalThis.fetch;let assetReads=0;
 const fake=(role)=>({request:new Request('https://ronaoil.com/portal/admin-canon-runtime.js',{headers:{cookie:'rona_portal_at=synthetic-'+role}}),env:{ASSETS:{fetch:async r=>{assert.equal(new URL(r.url).pathname,'/portal/admin-canon-runtime.js');assetReads++;return new Response('/* admin-only fixture */',{headers:{'content-type':'application/javascript'}})}}}});
 try{
  const noSession=await runtime({request:new Request('https://ronaoil.com/portal/admin-canon-runtime.js'),next:()=>{throw Error('unauthenticated static read')}});assert.equal(noSession.status,401);assert.equal(assetReads,0);
  globalThis.fetch=async(url,opt)=>new Response(JSON.stringify({ok:true,user:{roles:[String(opt.headers.authorization).split('synthetic-')[1]]}}),{status:200,headers:{'content-type':'application/json'}});
  const client=await runtime(fake('CLIENT'));assert.equal(client.status,403);assert.equal(assetReads,0);
  const admin=await runtime(fake('ADMIN'));assert.equal(admin.status,200);assert.equal(assetReads,1);assert.match(admin.headers.get('cache-control'),/no-store/);assert.match(await admin.text(),/admin-only fixture/);
  const adminHtml=await readFile('portal-src/claude-canon-v4/admin-canon.html','utf8');assert.match(adminHtml,/src="\/portal\/admin-canon-runtime\.js"/);assert.doesNotMatch(adminHtml,/\/assets\/portal-canon-v4\/admin-canon\.js/);
  await assert.rejects(readFile('assets/portal-canon-v4/admin-canon.js'),{code:'ENOENT'});
 } finally {globalThis.fetch=prev}
});

test('real Pages catch-all .js URL delegates to the protected Admin runtime, never to HTML login or 404',async()=>{
 const {onRequest:router}=await import('../functions/portal/[[path]].js');
 const prev=globalThis.fetch;let reads=0;
 function fixture(role,method='GET'){return {request:new Request('https://ronaoil.com/portal/admin-canon-runtime.js?v=canonical',{method,headers:role?{cookie:'rona_portal_at=synthetic-'+role}: {}}),env:{ASSETS:{fetch:async r=>{assert.equal(new URL(r.url).pathname,'/portal/admin-canon-runtime.js');reads++;return new Response('/* CANON_ADMIN_SCRIPT */',{headers:{'content-type':'application/javascript'}});}}},next:()=>{throw Error('UNSAFE_UNPROTECTED_ASSET_FALLBACK')}};}
 try{globalThis.fetch=async(url,opt)=>Response.json({ok:true,user:{roles:[String(opt.headers.authorization).split('synthetic-')[1]]}});
  for(const [role,status] of [[null,401],['CLIENT',403],['AGENT',403],['RONA_OPERATOR',403]]){const r=await router(fixture(role));assert.equal(r.status,status);assert.match(r.headers.get('content-type'),/application\/json/);assert.equal(reads,0);}
  const a=await router(fixture('ADMIN'));assert.equal(a.status,200);assert.match(a.headers.get('content-type'),/application\/javascript/);assert.match(a.headers.get('cache-control'),/no-store/);assert.equal(await a.text(),'/* CANON_ADMIN_SCRIPT */');assert.equal(reads,1);
  const h=await router(fixture('ADMIN','HEAD'));assert.equal(h.status,200);assert.equal(await h.text(),'');assert.equal(reads,2);
  const p=await router(fixture('ADMIN','POST'));assert.equal(p.status,405);assert.equal(reads,2);
 }finally{globalThis.fetch=prev}
});

test('new source contains no duplicated specific deal ID or signed document hash; exact owner exception is build-derived',async()=>{
 const s=await readFile('portal-src/claude-canon-v4/admin-canon-runtime.js','utf8');
 assert.doesNotMatch(s,/DEAL-20\d{2}-\d{3}|RONA-C\d{3}|[a-f0-9]{64}/i);
 assert.equal(s.split('__RONA_AUTH_DSID__').length,4);assert.equal(s.split('__RONA_AUTH_DSSHA__').length,2);
 const build=await readFile('scripts/build-claude-visual-canon-v4.mjs','utf8');assert.match(build,/functions\/portal\/agent-rewards-v1-ui\.js/);assert.match(build,/OWNER_SIGNED_DS_AUTHORITY_BINDING_MISMATCH/);assert.match(build,/dist\/portal\/admin-canon-runtime\.js/);
 const client=await readFile('assets/portal-canon-v4/client-canon.js','utf8');assert.doesNotMatch(client,/DEAL-20\d{2}-\d{3}|RONA-C\d{3}|DEMO-\d{3}/);
});

test('deployed edge wrappers retain the live Payments V8 and Owner acceptance chain',async()=>{
 const config=await readFile('supabase/config.toml','utf8');assert.match(config,/\[functions\.rona-portal-api\]\nverify_jwt = true\nentrypoint = "\.\/functions\/rona-portal-api\/payments-v8-production-hardening\.ts"/);assert.match(config,/\[functions\.rona-owner-acceptance\]\nverify_jwt = true\nentrypoint = "\.\/functions\/rona-owner-acceptance\/application-owner-boundary-bootstrap-v3\.ts"/);
 const payment=await readFile('supabase/functions/rona-portal-api/payments-v8-production-hardening.ts','utf8');assert.match(payment,/await import\('\.\/application-business-bootstrap-v2\.ts'\)/);assert.match(payment,/ADMIN_PAYMENTS_EXECUTION_ACTIVE_ONLY_V1/);
 const owner=await readFile('supabase/functions/rona-owner-acceptance/application-owner-boundary-bootstrap-v3.ts','utf8');assert.match(owner,/await import\("\.\/index\.ts"\)/);assert.doesNotMatch(owner,/raw\.githubusercontent\.com/);assert.match(owner,/overlayRailReadModel/);
});
