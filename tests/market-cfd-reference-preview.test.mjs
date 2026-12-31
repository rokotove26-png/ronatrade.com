import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {onRequest} from '../functions/market-cfd-reference/[[path]].js';
const request=(path,method='GET',headers={})=>onRequest({request:new Request('https://ronaoil.com/market-cfd-reference/'+path,{method,headers})});
test('public preview HTML embeds only three fixed opaque sandbox frames, no third-party parent script, no user supplied data',async()=>{
 const r=request('preview','GET',{cookie:'QA_PRIVATE_SENTINEL'}),html=await r.text();assert.equal(r.status,200);assert.equal(r.headers.get('x-rona-market-cfd-reference'),'isolated-preview-v1');assert.equal(r.headers.get('referrer-policy'),'no-referrer');assert.equal(r.headers.get('x-frame-options'),'DENY');assert.match(r.headers.get('content-security-policy'),/frame-src 'self'/);assert.doesNotMatch(html,/<script|QA_PRIVATE_SENTINEL|https?:\/\//);assert.equal((html.match(/sandbox="allow-scripts"/g)||[]).length,3);assert.equal((html.match(/referrerpolicy="no-referrer"/g)||[]).length,3);assert.doesNotMatch(html,/allow-same-origin|allow-popups|allow-forms|allow-top-navigation/);
});
test('exact child symbols and official components only; restrict all access to fixed no-account vendor hosts, no wildcard/source URL/query interpolation',async()=>{
 for(const [id,symbol] of Object.entries({brent:'OANDA:BCOUSD',wti:'OANDA:WTICOUSD',gas:'OANDA:NATGASUSD'})){
  const r=request(id,'GET',{cookie:'QA_PRIVATE_SENTINEL'}),html=await r.text(),csp=r.headers.get('content-security-policy');assert.equal(r.status,200);assert.match(csp,/default-src 'none'/);assert.match(csp,/sandbox allow-scripts/);assert.match(csp,/frame-ancestors 'self'/);assert.match(csp,/form-action 'none'/);assert.match(csp,/script-src https:\/\/widgets\.tradingview-widget\.com/);assert.doesNotMatch(csp,/\*|allow-same-origin|allow-popups|'unsafe-eval'/);assert.equal(r.headers.get('x-frame-options'),'SAMEORIGIN');assert.equal(r.headers.get('referrer-policy'),'no-referrer');assert.equal(r.headers.get('cache-control'),'no-store');assert.ok(html.includes('symbol="'+symbol+'" theme="dark" transparent'));assert.equal((html.match(/<script/g)||[]).length,1);assert.match(html,/https:\/\/widgets\.tradingview-widget\.com\/w\/en\/tv-single-ticker\.js/);assert.doesNotMatch(html,/QA_PRIVATE_SENTINEL|\/portal\/|api_key|office_kg/);
 }
 assert.equal(request('brent?symbol=OTHER').status,400);assert.equal(request('preview?account=1').status,400);assert.equal(request('constructor').status,404);assert.equal(request('nope').status,404);assert.equal(request('brent','POST').status,405);
});

test('isolated preview route is explicitly included by Pages without widening portal or assets rules',()=>{const r=JSON.parse(readFileSync(new URL('../_routes.json',import.meta.url)));assert.ok(r.include.includes('/market-cfd-reference/*'));assert.ok(r.exclude.includes('/assets/*'));assert.ok(r.include.includes('/portal/*'));assert.ok(!r.include.includes('/*'));});
