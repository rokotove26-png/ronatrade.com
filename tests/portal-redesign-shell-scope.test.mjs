import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const route=readFileSync('assets/portal-redesign/rail-route-adapter.js','utf8');
test('route adapter accepts coordinates only, has no fetch or persistence, retains canonical fallback',()=>{
 const context={window:{},document:{body:{},addEventListener(){}},MutationObserver:class{observe(){}},setTimeout(){return 1},clearTimeout(){},cancelAnimationFrame(){}};
 vm.runInNewContext(route,context);
 const f=context.window.RONA_ROUTE;
 assert.equal(f('fixture-a',{plan:[[44,55],[45,56]],fact:[]}),true);
 assert.equal(f('fixture-a',{plan:[[null,55],['',56],[200,0]],fact:[]}),false);
 assert.equal(f('',{plan:[[44,55],[45,56]]}),false);
 assert.equal(f('fixture-b',{plan:[],fact:[[45,56],[46,57]]}),true);
 assert.doesNotMatch(route,/\bfetch\(|localStorage|sessionStorage|DEMO-\d/);
 assert.match(route,/__ronaRailMapState/);
 assert.match(route,/mapData/);
 assert.match(route,/Подробная карта 2D/);
});
test('shell retains admin and client logout contracts and avoids fake empty data',()=>{
 const s=readFileSync('assets/portal-redesign/portal-shell.js','utf8');
 assert.match(s,/admin\?'\/portal\/auth\/logout':'\/portal\/logout'/);
 assert.match(s,/impSession/);
 assert.match(s,/ronaClientDealsPaintState/);
 assert.match(s,/ronaClientPaymentsPaintState/);
 assert.match(s,/window\.RONA_RETRY/);
 assert.doesNotMatch(s,/DEMO-\d|localStorage|sessionStorage/);
});
