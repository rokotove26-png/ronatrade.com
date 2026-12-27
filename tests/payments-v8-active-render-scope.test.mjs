import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {onRequest as mainUi} from '../functions/portal/main-ui/index.js';
import {onRequest as middleware} from '../functions/portal/main-ui/_middleware.js';

test('live middleware active local renderer explains canonical empty scope and preserves active deal cards',async()=>{
  const request=new Request('https://example.test/portal/main-ui?v=20261006-agent-rewards-retire-v3&rona_retry=1&rona_build=20261005_lazy_selected_page_v2');
  const response=await middleware({request,next:()=>mainUi({request})});
  assert.equal(response.status,200);
  assert.equal(response.headers.get('x-rona-operations-refresh'),'realtime-invalidation-v12');
  assert.equal(response.headers.get('x-rona-cash-single-owner'),'enforced');
  const source=await response.text();
  new vm.Script(source);
  const marker='function renderPayments(){paymentsV7InstallStyle();const projection=paymentsV7Projection();';
  const start=source.indexOf(marker);
  assert.ok(start>=0,'active local renderer missing');
  const end=source.indexOf('\n',start);
  assert.ok(end>start);
  const renderer=source.slice(start,end);
  assert.ok(renderer.includes('data-payments-empty-scope'),'active renderer, not appended override, must explain scope');
  function run(projection){
    let output=null;
    const e=(tag,attrs,...children)=>({tag,attrs:attrs||{},children,append(...parts){this.children.push(...parts)}});
    const rows={rows:[],verify:false};
    const context=vm.createContext({
      e, window:{}, page:()=>null, paymentsV7InstallStyle:()=>{},
      paymentsV7Projection:()=>projection,paymentsV7Array:v=>Array.isArray(v)?v:[],
      paymentsV7Aggregate:()=>rows,paymentsV7AggregateExpected:()=>rows,paymentsV7MoneyLines:()=>e('money'),
      paymentsV7Kpi:()=>e('kpi'),paymentsV7Upper:v=>String(v||'').toUpperCase(),
      paymentsV7Deal:d=>e('article',{'data-deal-id':d.deal_id}),
      replacePage:(id,node)=>{assert.equal(id,'payments');output=node},
    });
    vm.runInContext(renderer+'\nrenderPayments();',context);
    return JSON.stringify(output);
  }
  const scope='ADMIN_PAYMENTS_EXECUTION_ACTIVE_ONLY_V1';
  const empty=run({contract:'ADMIN_PAYMENTS_V7',execution_monitoring_scope:scope,deals:[]});
  assert.match(empty,/data-payments-empty-scope/);
  assert.doesNotMatch(empty,/rona-payments-v7-kpis/);
  const active=run({contract:'ADMIN_PAYMENTS_V7',execution_monitoring_scope:scope,deals:[{deal_id:'DEMO-1'}]});
  assert.doesNotMatch(active,/data-payments-empty-scope/);
  assert.match(active,/rona-payments-v7-kpis/);
  assert.match(active,/DEMO-1/);
  const unscoped=run({contract:'ADMIN_PAYMENTS_V7',deals:[]});
  assert.doesNotMatch(unscoped,/data-payments-empty-scope/);
  assert.match(unscoped,/rona-payments-v7-kpis/);
});
