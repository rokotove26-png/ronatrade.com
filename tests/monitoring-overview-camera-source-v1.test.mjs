import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync('portal-src/ecosystem-v2/assets/monitoring-native-v1/mon-native.js','utf8');
test('approved 2.2-second opening and genuine navigation remain exact',()=>{
 assert.match(source,/flyO = \{ a: \{ \.\.\.O3\.cam, d: O3\.cam\.d \* 1\.55, p: min\(1\.45, O3\.cam\.p \+ \.45\), y: -\.35 \}, b: \{ \.\.\.O3\.cam \}, r: 1, t: now\(\) \+ \.1, n: 2\.2 \}/);
 assert.match(source,/else if \(radTo !== was \|\| !d\) flyO = \{ a: \{ \.\.\.O3\.cam \}, b, r: rad, t: now\(\), n: radTo !== was \? 1\.5 : 1\.1 \}/);
 assert.match(source,/function pick\(i, v\).*?go\(/);
});
test('ordinary unchanged overview refresh does not dispatch camera navigation',()=>{
 const replace=source.slice(source.indexOf('function replace(next'),source.indexOf('for(const node of',source.indexOf('function replace(next')));
 assert.match(replace,/const selected=cur\(\)\?\.id/);assert.match(replace,/k=A\.findIndex\(d=>d\.id===selected\)/);
 assert.match(replace,/feed\(\);all\(\);world\(\);.*?if\(selected\|\|cur\(\)\|\|radTo!==1\)go\(\);else wake\(\);onSelection\(cur\(\)\?\.id\?\?null\)/);
 assert.equal((replace.match(/go\(\)/g)||[]).length,1);
});
