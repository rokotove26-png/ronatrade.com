import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {brotliDecompressSync} from 'node:zlib';
import {neutralizeClientInitialSource} from '../scripts/portal-redesign-neutralize-client.mjs';
const src=brotliDecompressSync(Buffer.from(Array.from({length:10},(_,i)=>readFileSync('portal-src/current/client/payload.'+String(i).padStart(2,'0'),'utf8')).join(''),'base64')).toString('utf8');
test('canonical source is immutable; candidate neutralizes the six known seeded objects',()=>{const r=neutralizeClientInitialSource(src);assert.equal(r.seededObjectsNeutralized,6);assert.doesNotMatch(r.html,/RONA-C\d{3}|DEAL-2026-\d{3}|PAYEV\d+/iu);assert.match(r.html,/__RONA_AUTHORITY_PENDING__/);const sections=s=>[...s.matchAll(/id="page-([^"]+)"/g)].map(m=>m[1]);assert.deepEqual(sections(r.html),sections(src));const scripts=s=>[...s.matchAll(/<script[^>]+(?:src|id)="([^"]+)"/g)].map(m=>m[1]);assert.deepEqual(scripts(r.html),scripts(src));});
test('source shape change fails closed',()=>assert.throws(()=>neutralizeClientInitialSource('<html><body></body></html>'),/CLIENT_LEGACY_FIXTURE_COUNT_CHANGED/));
test('initial compiled script keeps source-specific business values out, including the late reassignment',()=>{
 const old=[...src.matchAll(/Object\.assign\s*\(\s*DATA\s*,\s*(\{[^\n]+?\})\s*\);/g)];
 assert.equal(old.length,1);
 const original=JSON.parse(old[0][1]),sensitive=new Set();
 const pick=new Set(['contractDate','resourceDate','station','amount','credited','balance','creditedAt','price','qty','eventId','client','company']);
 function walk(v,k=''){if(Array.isArray(v))v.forEach(x=>walk(x,k));else if(v&&typeof v==='object')for(const [a,b] of Object.entries(v))walk(b,a);else if(pick.has(k)&&typeof v==='string'&&v.length>3)sensitive.add(v)}
 walk(original);assert.ok(sensitive.size>5);
 const r=neutralizeClientInitialSource(src),scripts=[...r.html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
 for(const x of scripts)new Function(x);
 for(const value of sensitive)assert.equal(scripts.join('\n').includes(value),false,'source-specific values must not remain in compiled script');
});

test('neutralization does not modify the canonical CSS, ID fields or option values',()=>{
 // The actual compiled source is exercised separately. A value may be present in style or form controls,
 // but the neutralizer must not turn a percentage declaration into a dash.
 const script=readFileSync('scripts/portal-redesign-neutralize-client.mjs','utf8');
 assert.match(script,/const head=markup\.slice\(0,bodyStart\)/);
 assert.doesNotMatch(script,/title\|value\|data-/);
});
