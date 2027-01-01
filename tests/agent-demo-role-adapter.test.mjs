import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';import {runInNewContext} from 'node:vm';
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
 assert.doesNotMatch(moduleSource,/const LIQUID =/);assert.match(moduleSource,/RONA_AGENT_CLIENTS_V2\.mount/);assert.match(source,/agent-clients-sea-v2\.js/);assert.match(moduleSource,/function hold\(z\)/);
 const gate=moduleSource.slice(moduleSource.indexOf('function fillDirectory('),moduleSource.indexOf('async function startBootstrap('));
 assert.match(gate,/p\.directoryStatus!=='READY'/);assert.match(gate,/p\.directoryClients/);assert.match(gate,/x\.deals\.length/);
 assert.doesNotMatch(gate,/p\.(clients|deals|applications|settlements|documents)/);
 assert.match(moduleSource,/fetch\('\/portal\/api\/v1\/agent\/bootstrap'/);
});


test('approved native Agent Clients source bytes and exact authorized projection, no private or demonstration values',()=>{
 const dir='dist/assets/portal-ecosystem-v2/',digest=x=>createHash('sha256').update(x).digest('hex'),manifest=JSON.parse(fs.readFileSync('governance/agent-clients-native-v2-source.json','utf8'));
 for(const [name,sha] of Object.entries(manifest.runtime_sha256))assert.equal(digest(fs.readFileSync(dir+name)),sha);
 assert.equal(digest(fs.readFileSync(dir+'agent-clients-tank-v2.js')),manifest.reference_sha256['clients-tank.js']);
 const priorCss=fs.readFileSync(dir+'agent-people-visual.css','utf8');assert.equal(digest(priorCss.slice(priorCss.indexOf('/* Agent Prices & КП visual-only setup.'))),'1b9b5b33859c0bd7e6a92dfeda64efc649774bc06467f3663280009b53c751d2');
 const native=fs.readFileSync(dir+'agent-clients-native-v2.js','utf8');assert.doesNotMatch(native,/CL_DEMO|Кандидат|Компания на рассмотрении|fetch\(/);assert.match(native,/Math|function threads\(t, age\)|function routes\(t, age\)/);
 const source=native.slice(native.indexOf('const project='),native.indexOf('let CO=[]'));const ctx={tr:ru=>ru,unavailable:()=> 'unavailable',clamp:x=>Math.max(0,Math.min(1,x)),Number};runInNewContext(source+'\n;globalThis.projectTest=project;globalThis.allTest=all;globalThis.doneTest=done;globalThis.wayTest=way;globalThis.partTest=part;',ctx);
 const client={id:'QA-A',n:'QA assigned',land:'QA',contract:null},foreign={id:'QA-B',n:'QA not assigned'},deals=[{clientId:'QA-A',id:'QA-1',t:100,step:'ddddddw',shut:false,procurement:'NEVER SEND'},{clientId:'QA-A',id:'QA-2',t:50,step:'ddddcww',shut:false,margin:'NEVER SEND'},{clientId:'QA-A',id:'QA-cancelled',t:900,step:'ddddorr',shut:true},{clientId:'QA-B',id:'QA-private',t:1000,step:'ddddddd',supplier:'NEVER SEND'},{clientId:'QA-A',id:'QA-invalid',t:'900',step:'ddddddd'}];
 const rows=ctx.projectTest([client],deals,[{clientId:'QA-B',id:'PRIVATE APP'}],q=>q.n);assert.equal(rows.length,1);assert.equal(rows[0].plan,false);assert.equal(rows[0].deals.length,3);assert.equal(ctx.allTest(rows[0]),150);assert.equal(ctx.doneTest(rows[0]),100);assert.equal(ctx.wayTest(rows[0]),50);assert.equal(ctx.partTest(rows[0]),2/3);assert.doesNotMatch(JSON.stringify(rows),/NEVER SEND|QA-private|PRIVATE APP|QA-invalid/);
 const empty=ctx.projectTest([client],[],[],q=>q.n)[0];assert.equal(ctx.allTest(empty),0);assert.equal(ctx.doneTest(empty),0);assert.equal(ctx.wayTest(empty),0);assert.equal(ctx.partTest(empty),0);
});
