import {PGlite} from '@electric-sql/pglite';import assert from 'node:assert/strict';import test from 'node:test';import {readFileSync} from 'node:fs';
const file=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8'),q=(db,s,p=[])=>db.query(s,p).then(x=>x.rows);
const sale=(product,transport='RAIL',minimum=1)=>({product,transport,unit:'TONNE',minimumWagons:transport==='RAIL'?minimum:null});
test('versioned owner planning reference only: ceiling, requested tonnes untouched, rail rounding, exact confirmation, no rail oils/unknown norm or cap',async()=>{const db=new PGlite();try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema portal_private;create function portal_private.guard_application_append_only_v2() returns trigger language plpgsql as $$begin raise exception 'IMMUTABLE_RECORD';end$$;create table portal_private.road_planning_norm_v1(product_class text primary key,tonnes_per_vehicle numeric,authority_reference text,approved_at timestamptz);insert into portal_private.road_planning_norm_v1 values('GASOLINE',24,'QA synthetic approval',now()),('DIESEL',27,'QA synthetic approval',now()),('LPG',19,'QA synthetic approval',now())");
 await db.exec(file('supabase/migrations/20270101220050_client_application_vehicle_planning_v1.sql'));
 const estimate=(r,n)=>q(db,'select portal_private.client_vehicle_planning_estimate_v1($1::jsonb,$2::numeric) r',[JSON.stringify(r),n]).then(x=>x[0].r);
 assert.equal(await estimate(sale('QA GAS'),'56'),null,'no approved source means no plan');
 const insert=(classes,norms)=>q(db,"insert into portal_private.client_vehicle_planning_source_v1(effective_at,approved_at,approval_reference,product_classes,rail_norms,road_oils_norm) values(now(),now(),'QA synthetic owner approval',$1::jsonb,$2::jsonb,17) returning version_id",[JSON.stringify(classes),JSON.stringify(norms)]);
 const classes={'QA GAS':'GASOLINE','QA DIESEL':'DIESEL','QA LPG':'LPG','QA OIL':'OILS'},norms={GASOLINE:57,DIESEL:61,LPG:34};
 await assert.rejects(insert({...classes,'QA OTHER':'UNKNOWN'},norms),/SOURCE_INVALID/);
 await assert.rejects(insert(classes,{...norms,LPG:0}),/SOURCE_INVALID/);
 const source=(await insert(classes,norms))[0].version_id;
 for(const [product,mode,qty,count,cap] of [['QA GAS','RAIL','57.001',2,114],['QA DIESEL','RAIL','61',1,61],['QA LPG','RAIL','68.001',3,102],['QA GAS','ROAD','24.001',2,48],['QA DIESEL','ROAD','27',1,27],['QA LPG','ROAD','38.001',3,57],['QA GAS','RAIL','1426',26,1482]]){
  const r=await estimate(sale(product,mode),qty);assert.equal(r.versionId,source);assert.equal(r.plannedVehicleCount,count);assert.equal(r.planningCapacityTonnes,cap);assert.equal(r.requestedTonnes,Number(qty));assert.equal(r.submissionTonnes,mode==='RAIL'?cap:Number(qty));assert.equal(r.planningOnly,true);assert.equal(r.actualLoadConfirmed,false);assert.match(r.normSourceSha256,/^[a-f0-9]{64}$/);
 }
 const min=await estimate(sale('QA LPG','RAIL',3),'1');assert.equal(min.plannedVehicleCount,3);assert.equal(min.requestedTonnes,1);assert.equal(min.planningCapacityTonnes,102);
 assert.equal(await estimate(sale('QA OIL'),'20'),null);const oil=await estimate(sale('QA OIL','ROAD'),'20');assert.equal(oil.plannedVehicleCount,2);assert.equal(oil.submissionTonnes,20);assert.equal(oil.planningCapacityTonnes,34);assert.equal(await estimate(sale('unknown'),'20'),null);
 const plan=await estimate(sale('QA GAS'),'100');assert.equal(plan.submissionTonnes,114);
 const confirm=(r,n,x)=>q(db,'select portal_private.client_vehicle_planning_confirm_v1($1::jsonb,$2::numeric,$3::jsonb) r',[JSON.stringify(r),n,JSON.stringify(x)]).then(x=>x[0].r);
 assert.deepEqual(await confirm(sale('QA GAS'),'100',plan),plan);
 await assert.rejects(confirm(sale('QA GAS'),'100',{...plan,submissionTonnes:100}),/STALE_OR_MISMATCH/);
 await assert.rejects(confirm(sale('QA GAS'),'100',{...plan,plannedVehicleCount:1}),/STALE_OR_MISMATCH/);
 await assert.rejects(confirm(sale('QA GAS'),'100',{...plan,normSourceSha256:'0'.repeat(64)}),/STALE_OR_MISMATCH/);
 await assert.rejects(confirm(sale('QA OIL'),'100',plan),/SOURCE_MISSING/);
 await assert.rejects(estimate(sale('QA GAS'),'0'),/INPUT_INVALID/);
 await assert.rejects(db.exec("update portal_private.client_vehicle_planning_source_v1 set rail_norms='{}'"),/IMMUTABLE_RECORD/);
 for(const role of ['anon','authenticated','service_role']){await db.exec('set role '+role);await assert.rejects(estimate(sale('QA GAS'),'56'),/permission denied/);await db.exec('reset role');}
 }finally{await db.close();}});
