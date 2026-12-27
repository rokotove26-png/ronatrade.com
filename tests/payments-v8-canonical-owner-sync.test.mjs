import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
test('Payments V8 reads the existing owner sync, never legacy bootstrap raw payments',async()=>{
 const source=await read('functions/portal/payments-v8-ui.js');
 assert.match(source,/const ENDPOINT='\/portal\/owner-api\?path=%2Fadmin%2Fai-sync'/);
 assert.match(source,/fetch\(ENDPOINT,\{credentials:'same-origin',cache:'no-store'/);
 assert.match(source,/direct\?\.contract==='ADMIN_PAYMENTS_V7'&&Array\.isArray\(direct\.deals\)/);
 assert.doesNotMatch(source,/const ENDPOINT='\/portal\/api\/v1\/admin\/bootstrap'/);
});
test('Empty execution-only scope is explained, not presented as an absent financial register',async()=>{
 const source=await read('functions/portal/main-ui/payments-v7-authoritative-aggregate-ui.js');
 assert.match(source,/if\(!deals\.length&&projection\.execution_monitoring_scope==='ADMIN_PAYMENTS_EXECUTION_ACTIVE_ONLY_V1'\)/);
 assert.match(source,/Это не означает отсутствия платежей или незакрытых расчётов/);
 assert.match(source,/else root\.append\(kpis\)/);
 assert.match(source,/for\(const deal of deals\)board\.append\(paymentsV7Deal\(deal\)\)/);
});