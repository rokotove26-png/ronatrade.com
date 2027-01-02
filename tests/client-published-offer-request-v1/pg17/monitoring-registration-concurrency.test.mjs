import assert from 'node:assert/strict';import test from 'node:test';import {readFileSync} from 'node:fs';import {spawnSync} from 'node:child_process';
// Run ONLY on the disposable post-historical registration fixture, which is
// throwaway after this test. Setup from the exact transaction regression.
const allowed=process.env.RONA_QA_DISPOSABLE_ONLY==='SYNTHETIC_PG17'&&process.env.PGHOST==='127.0.0.1'&&/^55\d{3}$/.test(process.env.PGPORT||'')&&process.env.PGDATABASE==='qa_monitoring_draft'&&process.env.PGUSER==='postgres'&&process.env.PSQL_BIN&&process.env.RONA_QA_PG_DRIVER_MODULE;
test('concurrent exact explicit registrations allocate one canonical number, task and audit',{skip:!allowed},async()=>{
 const {default:pg}=await import(process.env.RONA_QA_PG_DRIVER_MODULE),db=()=>new pg.Client({host:process.env.PGHOST,port:Number(process.env.PGPORT),user:process.env.PGUSER,database:process.env.PGDATABASE});const a=db(),b=db();await a.connect();await b.connect();
 try{
  const schema=await a.query("select current_database() db,to_regclass('test_requests_v1.f') is not null fixture,to_regclass('portal_private.qa_registration_delta') is not null synthetic,(select count(*)=0 from portal_private.monitoring_deal_registrations_v1) clean");assert.deepEqual(schema.rows[0],{db:'qa_monitoring_draft',fixture:true,synthetic:true,clean:true});
  const setup=readFileSync(new URL('./monitoring-registration-regression.sql',import.meta.url),'utf8').split("select set_config('rona.qa_registration_fail_delta','1',true);");assert.equal(setup.length,2);
  const run=spawnSync(process.env.PSQL_BIN,['-v','ON_ERROR_STOP=1'],{input:setup[0]+'\ncommit;\n',encoding:'utf8',env:process.env});assert.equal(run.status,0,run.stderr);
  // The new year starts independently of an existing historical number;
  // no global counter is reset or any earlier deal modified.
  await a.query("insert into portal_private.deal_id_counters(calendar_year,last_number) values(extract(year from current_date)::int-1,16)");
  const year=(await a.query("select extract(year from current_date)::int as calendar_year")).rows[0].calendar_year;
  const params=(await a.query("select test_requests_v1.get('regBody') body,test_application_v2.get('user3') actor,test_application_v2.get('auth3') auth,test_application_v2.get('session3') sid")).rows[0];
  const sql="select portal_private.monitoring_deal_register_v1($1::uuid,$2::uuid,$3::uuid,null,$4::jsonb,gen_random_uuid(),gen_random_uuid()) result";const args=[params.actor,params.auth,params.sid,JSON.stringify(params.body)];const [x,y]=await Promise.all([a.query(sql,args),b.query(sql,args)]);assert.deepEqual(x.rows[0].result,y.rows[0].result);assert.equal(x.rows[0].result.dealId,'DEAL-'+year+'-001');
  const counts=(await a.query("select count(*)::int registrations,(select last_number from portal_private.deal_id_counters where calendar_year=extract(year from current_date)::int) counter,(select last_number from portal_private.deal_id_counters where calendar_year=extract(year from current_date)::int-1) prior,(select count(*)::int from portal_private.qa_registration_delta) deltas,(select count(*)::int from portal_private.client_intake_audit_v1 where event_type='MONITORING_DEAL_REGISTERED') task_audit from portal_private.monitoring_deal_registrations_v1")).rows[0];assert.deepEqual(counts,{registrations:1,counter:1,prior:16,deltas:1,task_audit:1});
  await assert.rejects(a.query(sql,[params.actor,params.auth,params.sid,JSON.stringify({...params.body,idempotencyKey:'QA-REG-CONCURRENT-LATE'})]),/MONITORING_REGISTRATION_ALREADY_REGISTERED/);
 }finally{await a.end();await b.end();}
});
