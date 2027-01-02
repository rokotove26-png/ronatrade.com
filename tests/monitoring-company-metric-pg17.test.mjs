import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {monitoringCompanyCounts} from '../supabase/functions/rona-portal-api/monitoring-company-metric-v1.mjs';

const enabled=process.env.RONA_QA_DISPOSABLE_ONLY==='SYNTHETIC_PG17'&&process.env.PGHOST==='127.0.0.1'&&/^qa_/.test(process.env.PGDATABASE||'')&&Boolean(process.env.RONA_QA_POSTGRESJS_MODULE);
test('real postgres.js tag, scoped new Monitor count; legacy facts are not counted and suspension denies', {skip:!enabled}, async()=>{
 const postgres=(await import(pathToFileURL(process.env.RONA_QA_POSTGRESJS_MODULE).href)).default;
 const sql=postgres({host:process.env.PGHOST,port:Number(process.env.PGPORT),user:process.env.PGUSER,database:process.env.PGDATABASE,max:1});
 try{
  const rollback=new Error('SYNTHETIC_ROLLBACK');
  await assert.rejects(sql.begin(async tx=>{
   assert.match((await tx`show server_version`)[0].server_version,/^17\./);
   assert.equal((await tx`select jsonb_typeof(${JSON.stringify([{ord:0}])}::text::jsonb) kind`)[0].kind,'array');
   await tx`alter table portal_private.deals add column if not exists closed_at timestamptz`;
   const rows=await tx`select cl.client_id,ct.contract_id,cl.id::text client_key,b.user_id::text user_id,m.deal_key::text deal_key
     from portal_private.monitoring_deal_registrations_v1 m
     join portal_private.clients cl on cl.id=m.client_key
     join portal_private.contracts ct on ct.id=m.contract_key
     join portal_private.client_user_bindings b on b.client_key=cl.id and b.contract_key=ct.id
     where cl.client_id like 'QA-%' and portal_private.client_user_has_contract_access(b.user_id,ct.id,now()) and portal_private.client_user_has_deal_access(b.user_id,m.deal_key,now())
     limit 2`;
   assert.equal(rows.length,1,'dedicated registration fixture required');
   const r=rows[0], context={client_id:r.client_id,contract_id:r.contract_id};
   const c={roles:['CLIENT'],actorRoles:['CLIENT'],user:r.user_id,actorUser:r.user_id,impersonation:null};
   const other='00000000-0000-4000-8000-000000000001';
   const preview={...c,actorUser:other,actorRoles:['ADMIN'],impersonation:{subjectMode:'ADMIN_ENTITY',effectiveRole:'CLIENT',targetClientKey:r.client_key}};
   assert.deepEqual(await monitoringCompanyCounts(tx,c,[context]),[1]);
   assert.deepEqual(await monitoringCompanyCounts(tx,preview,[context]),[1]);
   assert.deepEqual(await monitoringCompanyCounts(tx,c,[{...context,contract_id:'QA-NOT-A-CONTRACT'}]),[null]);
   assert.deepEqual(await monitoringCompanyCounts(tx,{...c,user:other,actorUser:other},[context]),[null]);
   assert.deepEqual(await monitoringCompanyCounts(tx,{...preview,impersonation:{...preview.impersonation,targetClientKey:other}},[context]),[null]);
   assert.equal(await monitoringCompanyCounts(tx,{...c,roles:['AGENT']},[context]),null);
   await tx`update portal_private.deals set closed_at=now() where id=${r.deal_key}::uuid`;
   assert.deepEqual(await monitoringCompanyCounts(tx,c,[context]),[0]);
   assert.deepEqual(await monitoringCompanyCounts(tx,preview,[context]),[0]);
   await tx`update portal_private.deals set closed_at=null where id=${r.deal_key}::uuid`;
   assert.deepEqual(await monitoringCompanyCounts(tx,c,[context]),[1]);
   await tx`insert into portal_private.risk_monitor_suspension_events_v5(kind,card_id,identity_hash,decision,issue_fingerprint,actor_portal_user_id,actor_auth_user_id,actor_session_id,checked_at,issue_snapshot) values('client',${r.client_key}::uuid,${'a'.repeat(64)},'SUSPENDED',${'b'.repeat(64)},${other}::uuid,${other}::uuid,${other}::uuid,now(),'{}'::jsonb)`;
   assert.deepEqual(await monitoringCompanyCounts(tx,c,[context]),[null]);
   assert.deepEqual(await monitoringCompanyCounts(tx,preview,[context]),[null]);
   throw rollback;
  }), e=>e===rollback);
 } finally {await sql.end()}
});
