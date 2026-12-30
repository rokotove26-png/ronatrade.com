import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {onRequest} from '../functions/portal/_middleware.js';
const html=await readFile('portal-src/ecosystem-v2/client.html','utf8');
const ctx=(path,headers={},status=200,reqHeaders={})=>({request:new Request('https://ronaoil.com'+path,{headers:reqHeaders}),next:async()=>new Response(html,{status,headers:{'content-type':'text/html',...headers}})});
const forbidden=['client-price-sync-loader','client-shell-guard-v3','client-deal-canonical-visual-v2-loader','client-contract-download-v3-loader','rona-client-canonical-prepaint-v5'];
test('canonical client middleware preserves icon-only owner-approved power button and tenant authority',async()=>{
 const r=await onRequest(ctx('/portal/client',{'x-rona-visual-canon':'ecosystem-v2'}));
 assert.equal(r.status,200);assert.equal(r.headers.get('x-rona-client-tenant-context'),'server-session-authority-v3');assert.match(r.headers.get('cache-control'),/no-store/);
 const s=await r.text();assert.match(s,/rona-client-server-tenant-guard-v1/);assert.match(s,/<button class="power"[^>]+id="exit"[^>]*><svg[^>]*>/);
 for(const legacy of forbidden)assert.ok(!s.includes(legacy),legacy);
});
test('legacy client and denied requests remain unchanged; request headers cannot spoof the canonical shell',async()=>{
 const r=await onRequest(ctx('/portal/client',{},200,{'x-rona-visual-canon':'ecosystem-v2'}));const s=await r.text();
 assert.match(s,/client-shell-guard-v3/);assert.match(s,/client-price-sync-loader/);
 for(const status of [401,403,503]){const r=await onRequest(ctx('/portal/client',{'x-rona-visual-canon':'ecosystem-v2'},status));assert.equal(r.status,status);assert.equal(await r.text(),html)}
});
test('presentation-only fit does not wrap legacy or other canonical role shells',async()=>{
 for(const role of ['admin','agent'])assert.doesNotMatch(await readFile(`portal-src/ecosystem-v2/${role}.html`,'utf8'),/client-live-fit/);
 const s=await readFile('portal-src/ecosystem-v2/assets/client-canonical-live.js','utf8');
 assert.match(s,/safe\(companyLabel\(q\)\)/);assert.match(s,/safe\(q.full\)/);assert.match(s,/context:Object.freeze\(\{client_id:norm\(c.client_id\),contract_id:norm\(c.contract_id\),legal_name:norm\(c.legal_name\)\}\)/);
 assert.match(s,/window\.RONA_LOGOUT=async/);
});

test('actual protected client entry permits only session-authorized client context before middleware bypass',async()=>{
 const {onRequest:router}=await import('../functions/portal/[[path]].js');
 const prev=globalThis.fetch,prevRewriter=globalThis.HTMLRewriter;
 // Minimal synthetic rewriter: the Node middleware fallback is exercised
 // above; this verifies the actual protected Pages handler and role gate.
 globalThis.HTMLRewriter=class{on(){return this}transform(r){return r}};
 const run=async(role,authorized)=>{let staticReads=0;globalThis.fetch=async input=>{
  const url=String(input);if(url.endsWith('/session/authority'))return Response.json({ok:true,authority:'PORTAL_SESSION_AUTHORITY_V1',user:{roles:[role]}});
  if(url.endsWith('/v1/client/bootstrap'))return Response.json({ok:true,data:{contexts:authorized?[{client_id:'TEST-A',contract_id:'SYNTH-01',legal_name:'Synthetic company'}]:[]}});
  throw Error('unexpected upstream '+url);
 };const r=await router({request:new Request('https://ronaoil.com/portal/client',{headers:{cookie:'rona_portal_at=synthetic-only'}}),next:async()=>{staticReads++;return new Response(html,{headers:{'content-type':'text/html'}})}});return {r,staticReads};};
 try{
  const allowed=await run('CLIENT',true);assert.equal(allowed.r.status,200);assert.equal(allowed.r.headers.get('x-rona-visual-canon'),'ecosystem-v2');assert.equal(allowed.staticReads,1);
  for(const [role,auth] of [['CLIENT',false],['AGENT',true]]){const denied=await run(role,auth);assert.equal(denied.r.status,403);assert.equal(denied.staticReads,0);assert.equal(denied.r.headers.get('x-rona-visual-canon'),null)}
 }finally{globalThis.fetch=prev;if(prevRewriter===undefined)delete globalThis.HTMLRewriter;else globalThis.HTMLRewriter=prevRewriter;}
});
