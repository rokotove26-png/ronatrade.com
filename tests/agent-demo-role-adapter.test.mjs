import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {onRequest} from '../functions/portal/agent.js';
const source=fs.readFileSync('dist/portal/agent.html','utf8');
const realFetch=globalThis.fetch,realRewriter=globalThis.HTMLRewriter;
const moduleSource=fs.readFileSync('dist/assets/portal-ecosystem-v2/agent-canonical-live.js','utf8');
test('real Agent route authorizes and serves exact canonical shell without old injection',async()=>{
 globalThis.HTMLRewriter=class{on(){return this}transform(r){return r}};
 const run=async(role)=>{let hits=0;globalThis.fetch=async()=>Response.json({ok:true,authority:'PORTAL_SESSION_AUTHORITY_V1',user:{roles:[role]}});const r=await onRequest({request:new Request('https://ronaoil.com/portal/agent',{headers:{cookie:'rona_portal_at=qa-only'}}),next:async()=>{hits++;return new Response(source,{headers:{'content-type':'text/html'}})}});return {r,hits};};
 try{const a=await run('AGENT');assert.equal(a.r.status,200);assert.equal(a.hits,1);assert.equal(a.r.headers.get('x-rona-visual-canon'),'ecosystem-v2');const html=await a.r.text();assert.match(html,/agent-canonical-live\.js/);assert.doesNotMatch(html,/rona-main-ui-loader|rona-agent-cp-inline|rona-market-news-global-loader|Рабочее пространство агента/);const d=await run('CLIENT');assert.equal(d.r.status,403);assert.equal(d.hits,0);}finally{globalThis.fetch=realFetch;if(realRewriter===undefined)delete globalThis.HTMLRewriter;else globalThis.HTMLRewriter=realRewriter;}
});

test('complete original Agent renderer preserved with cleared immutable demo sources and strictly current directory',()=>{
 assert.match(moduleSource,/const DEALS=\[\],CO=\[\],APPS=\[\],REW=\[\],TODO=\[\],FEED=\[\],MAIL=\[\],KPS=\[\]/);
 assert.match(moduleSource,/const NW=\[\]/);
 assert.match(moduleSource,/Q4=\[\],F4=\[\],NP=0,SER=\[\]/);
 assert.doesNotMatch(moduleSource,/DEMO-\d|DEMO-AG|agent@example\.com|Клиент А|base64,/);
 for(const k of ['home','people','deals','stats','news','econ','reward','msgs','me'])assert.match(moduleSource,new RegExp('X\\.'+k+'\\s*='));
 assert.match(moduleSource,/const LIQUID =/);assert.match(moduleSource,/function hold\(z\)/);
 const gate=moduleSource.slice(moduleSource.indexOf('function fillDirectory('),moduleSource.indexOf('async function startBootstrap('));
 assert.match(gate,/p\.directoryStatus!=='READY'/);assert.match(gate,/p\.directoryClients/);assert.match(gate,/x\.deals\.length/);
 assert.doesNotMatch(gate,/p\.(clients|deals|applications|settlements|documents)/);
 assert.match(moduleSource,/fetch\('\/portal\/api\/v1\/agent\/bootstrap'/);
});
