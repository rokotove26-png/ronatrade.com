import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequest as portalRouter} from '../functions/portal/[[path]].js';
import {onRequest as adminRoute} from '../functions/portal/admin.js';

const realFetch=globalThis.fetch,realRewriter=globalThis.HTMLRewriter;
const fake=(role,hasContext=true)=>async(u)=>{
 const path=new URL(String(u)).pathname;
 if(path.endsWith('/session/me')||path.endsWith('/session/authority'))return Response.json({ok:true,authority:'PORTAL_SESSION_AUTHORITY_V1',user:{roles:[role]}});
 if(path.endsWith('/v1/client/bootstrap'))return Response.json({ok:true,data:{contexts:hasContext?[{client_id:'QA-CLIENT',contract_id:'QA-CONTRACT'}]:[]}});
 throw new Error('UNEXPECTED_TEST_FETCH:'+path);
};
function ctx(path){let hits=0;const asset=async()=>{hits++;return new Response('<html data-rona-redesign="v1"><body>synthetic portal asset</body></html>',{headers:{'content-type':'text/html'}})};return{request:new Request('https://ronaoil.com'+path,{headers:{cookie:'rona_portal_at=qa-only'}}),next:asset,env:{ASSETS:{fetch:asset}},hits:()=>hits}}
function csp(response){const p=response.headers.get('content-security-policy');assert.ok(p);assert.match(p,/script-src 'self'/);assert.match(p,/style-src 'self'/);assert.match(p,/img-src 'self' data: blob:/);assert.match(p,/font-src 'self' data:/);assert.match(p,/connect-src 'self'/);assert.match(p,/object-src 'none'/);assert.match(p,/frame-ancestors 'none'/);assert.match(p,/base-uri 'none'/)}
test.afterEach(()=>{globalThis.fetch=realFetch;if(realRewriter===undefined)delete globalThis.HTMLRewriter;else globalThis.HTMLRewriter=realRewriter});
test('dedicated Admin Function authorizes before serving asset and returns compatible existing CSP',async()=>{
 globalThis.fetch=fake('ADMIN');const a=ctx('/portal/admin');const r=await adminRoute(a);assert.equal(r.status,200);assert.equal(a.hits(),1);assert.match(await r.text(),/data-rona-redesign/);csp(r);
 globalThis.fetch=fake('CLIENT');const d=ctx('/portal/admin');const denied=await adminRoute(d);assert.equal(denied.status,403);assert.equal(d.hits(),0);
});
test('Client Function checks current authorized context before serving asset and returns compatible existing CSP',async()=>{
 // Headers/guard tested through real function; Cloudflare HTMLRewriter itself
 // is a platform primitive, simulated here solely as a response passthrough.
 globalThis.HTMLRewriter=class{on(){return this}transform(r){return r}};
 globalThis.fetch=fake('CLIENT');const a=ctx('/portal/client');const r=await portalRouter(a);assert.equal(r.status,200);assert.equal(a.hits(),1);assert.match(await r.text(),/data-rona-redesign/);csp(r);
 globalThis.fetch=fake('CLIENT',false);const d=ctx('/portal/client');const denied=await portalRouter(d);assert.equal(denied.status,403);assert.equal(d.hits(),0);
});
