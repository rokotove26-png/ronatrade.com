import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('current production owner acceptance keeps active boundaries and expects retired Claims absent',async()=>{
  const workflow=read('.github/workflows/owner-acceptance-live-production-qa.yml');
  const semantic=read('scripts/verify-admin-current-only-production.mjs');
  assert.match(workflow,/node scripts\/verify-admin-current-only-production\.mjs/);
  assert.match(semantic,/assert\(!t\.includes\('\/portal\/claims-r2-ui'\)/);
  assert.match(semantic,/claims:'retired'/);
  const block=workflow.match(/node <<'NODE'\n([\s\S]*?)\n          NODE/);assert.ok(block);
  const source=block[1].split('\n').map(l=>l.slice(10)).join('\n');
  const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
  const run=new AsyncFunction('fetch','console',source);
  const statuses=new Map([['/portal/admin',302],['/portal/admin-authority/bootstrap',401],['/portal/owner-acceptance-api/admin/bootstrap',401],['/portal/main-ui',200],['/portal/clients-agents-current-ui',200],['/portal/remaining-sections-ui',200],['/portal/claims-r2-ui',404],['/functions/v1/rona-owner-acceptance/admin/bootstrap',401]]);
  async function simulate(overrides={}){const hits=[];await run(async(raw,options)=>{const u=new URL(raw);assert.ok(['ronaoil.com','sxawrwzeobaqwwmlkzws.supabase.co'].includes(u.hostname));assert.ok(options.method===undefined||options.method==='GET');assert.ok(!options.headers);assert.equal(options.redirect,'manual');hits.push(u.pathname);assert.ok(statuses.has(u.pathname));const status=overrides[u.pathname]??statuses.get(u.pathname);return {status,ok:status>=200&&status<300};},{log(){}});assert.deepEqual(hits,[...statuses.keys()]);}
  await simulate();
  for(const status of [200,302,401,500])await assert.rejects(simulate({'/portal/claims-r2-ui':status}),/retired Claims public module must remain absent/);
  await assert.rejects(simulate({'/portal/admin':200}),/Admin protected/);
  await assert.rejects(simulate({'/portal/admin-authority/bootstrap':200}),/must reject unauthenticated/);
  await assert.rejects(simulate({'/portal/main-ui':404}),/unavailable/);
  await assert.rejects(simulate({'/functions/v1/rona-owner-acceptance/admin/bootstrap':200}),/edge must reject unauthenticated/);
});
