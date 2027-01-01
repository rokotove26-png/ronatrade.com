import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import vm from 'node:vm';
import {plattsReferenceFixture} from './fixtures/lpg-reference-browser-qa.mjs';
import {validLpgReferenceDto} from '../supabase/functions/_shared/lpg-reference-dto-v2.mjs';
const file=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const q=(db,s,p=[])=>db.query(s,p).then(x=>x.rows);
const hashText=s=>createHash('sha256').update(s).digest('hex');
const scope1='ONE_PUBLIC_POLAND_KAS_NBP_2026_JAN_DEC_2027_JAN_SCENARIO',scope2='ONE_DERIVED_ORLEN_MIX_PLOCK_MOZYR_DAP_KIRGILI_DAILY_2026_2027_01_01';
const day=t=>new Date(t).toISOString().slice(0,10),DAY=86400000;
const round=(c,x,ceil=false)=>{const a=BigInt(c)*100000n,b=BigInt(x)*541n;return Number(ceil?(a+b-1n)/b:(2n*a+b)/(2n*b));};
const fxDay=d=>{let t=new Date(d+'T00:00:00Z');t.setUTCDate(t.getUTCDate()-1);while([0,6].includes(t.getUTCDay()))t.setUTCDate(t.getUTCDate()-1);return day(t);};
// Synthetic values only; not ORLEN, Platts, RONA sales or freight.
function monthly(){const observations=Array.from({length:12},(_,i)=>{const date=day(Date.UTC(2026,i,1)),plnCentsPerM3=110500+2500*i+(i%3)*4000,fxPlnPerUsdX10000=39000+i*370;return {date,period:date.slice(0,7),valueUsdT:round(plnCentsPerM3,fxPlnPerUsdX10000),type:'HISTORICAL_CONVERTED_PUBLIC_REFERENCE',plnCentsPerM3,fxPlnPerUsdX10000,fxDate:fxDay(date)};});const last=observations.at(-1),date='2027-01-01',fxPlnPerUsdX10000=45000,valueUsdT=round(last.plnCentsPerM3,fxPlnPerUsdX10000),margin=Math.max(...observations.slice(3).map((o,i)=>round(Math.abs(o.plnCentsPerM3-observations[i+2].plnCentsPerM3),o.fxPlnPerUsdX10000,true)));return {source:'RONA_LPG_MARKET_REFERENCE_V1',status:'PUBLISHED_EXTERNAL_REFERENCE',method:'PL_KAS_VAT_MONTHLY_USD_T_V1',unit:'USD/t',retrievedOn:'2027-01-01',densityKgM3:541,observations,forecast:{date,asOf:fxDay(date),valueUsdT,lowUsdT:valueUsdT-margin,highUsdT:valueUsdT+margin,type:'FORECAST_SCENARIO',method:'LAST_PLN_M3_CARRY_FORWARD_REVALUE_NBP',intervalKind:'SCENARIO_SENSITIVITY_NOT_CONFIDENCE_INTERVAL',plnCentsPerM3:last.plnCentsPerM3,fxPlnPerUsdX10000,fxDate:fxDay(date)}};}
function derived(){return {source:'RONA_LPG_MARKET_REFERENCE_V2',status:'PUBLISHED_DERIVED_REFERENCE',method:'PL_ORLEN_MIX_PLOCK_EXPERT_NETBACK_MOZYR_DAP_KIRGILI_V1',unit:'USD/t',basis:'DAP ст. Киргили',retrievedOn:'2027-01-01',asOf:'2027-01-01',observations:Array.from({length:366},(_,i)=>({date:day(Date.UTC(2026,0,1)+i*DAY),valueUsdTCents:67000+i*13+(i%11)*822,type:'DAILY_CALCULATED_REFERENCE'}))};}
const proof=(h,prior=null)=>({contract:'RONA_LPG_WORKER_SCOPE_APPROVAL_V1',ownerApprovalType:'VERIFIED_OWNER_VOICE_SOURCE_SCOPE',approvedScope:prior?scope2:scope1,ownerScopeReference:'QA SYNTHETIC OWNER SCOPE',ownerScopeProofSha256:hashText('QA SYNTHETIC SCOPE'),operatorReviewType:prior?'EXACT_DERIVED_DTO_SOURCE_NETBACK_REVIEW':'EXACT_PUBLIC_DTO_SOURCE_REVIEW',operatorReviewReference:'QA SYNTHETIC OPERATOR REVIEW',sourceReviewReference:'QA SYNTHETIC SOURCE REVIEW',sourceReviewSha256:hashText('QA SYNTHETIC REVIEW'),payloadSha256:h,...(prior?{priorPayloadSha256:prior}:{})});
test('daily derived V2 and V3 one-time replacements validate exact DTO, prior digest and revision, no raw leakage, authority and one marker per release',async()=>{const db=new PGlite();try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema portal_private;grant usage on schema portal_private to anon,authenticated,service_role;create function portal_private.formula_price_draft_owner_v1(uuid,uuid,uuid) returns boolean language sql stable as $$ select true $$;create table public.rona_admin_operations_invalidation_v1(domain text primary key check(domain in ('OPERATIONS','DEALS','DOCUMENTS','FINANCE','RAIL','REGISTRY','PRICES','PRICE_PUBLICATIONS','PRICE_PUBLICATION_ASSETS','AGENT_CP')),version bigint not null,updated_at timestamptz not null);insert into public.rona_admin_operations_invalidation_v1 values('PRICES',11,now()),('PRICE_PUBLICATIONS',7,now());`);
 await db.exec(file('supabase/migrations/20270101002500_lpg_public_reference_publications_v1.sql'));await db.exec(file('supabase/migrations/20270101015500_lpg_reference_event_marker_v1.sql'));await db.exec(file('supabase/migrations/20270101151628_lpg_derived_daily_reference_v2.sql'));
 const sha=async x=>(await q(db,"select encode(sha256(convert_to(($1::jsonb)::text,'UTF8')),'hex') h",[JSON.stringify(x)]))[0].h;
 const valid=async x=>(await q(db,'select portal_private.lpg_reference_payload_valid_v1($1::jsonb) v',[JSON.stringify(x)]))[0].v;
 const marker=()=>q(db,'select domain,version::int from public.rona_admin_operations_invalidation_v1 order by domain');
 const current=async()=>(await q(db,'select portal_private.lpg_market_reference_current_v1() j'))[0].j;
 const call=async(name,p,pr,confirm=true,h=null,ph=null)=>(await q(db,`select portal_private.${name}($1::jsonb,$2,$3::jsonb,$4,$5) revision`,[JSON.stringify(p),h??await sha(p),JSON.stringify(pr),ph??await sha(pr),confirm]))[0].revision;
 const p1=monthly(),h1=await sha(p1),pr1=proof(h1),p2=derived(),h2=await sha(p2),pr2=proof(h2,h1),v1='lpg_market_reference_publish_worker_v1',v2='lpg_market_reference_publish_derived_worker_v2';
 assert.equal(await valid(p1),true);assert.equal(await valid(p2),true);assert.equal(await current(),null);
 for(const mutate of [x=>x.rawSourcePrice=902,x=>x.forecast={},x=>x.basis='FCA QA',x=>x.asOf='2027-01-02',x=>x.retrievedOn='2027-01-02',x=>x.observations.pop(),x=>x.observations[10].date=x.observations[9].date,x=>x.observations[10].valueUsdTCents=1.5,x=>x.observations[10].valueUsdTCents='500',x=>x.observations[10].sourceFx=4,x=>x.observations[10].type='ACTUAL_EXCHANGE_TRADE',x=>x.method='OTHER']){let bad=structuredClone(p2);mutate(bad);assert.equal(await valid(bad),false);}
 await assert.rejects(call(v2,p2,pr2),/LPG_DERIVED_REQUIRES_INITIAL_REFERENCE/);await assert.rejects(call(v1,p1,proof(h1,h1)),/INVALID_LPG_WORKER_SCOPE_APPROVAL/);
 assert.equal(Number(await call(v1,p1,pr1)),1);assert.deepEqual(await current(),p1);const before=await marker();
 await assert.rejects(call(v2,p2,pr1),/INVALID_LPG_DERIVED_WORKER_SCOPE_APPROVAL/);await assert.rejects(call(v2,p2,pr2,false),/INVALID_LPG_DERIVED_WORKER_SCOPE_APPROVAL/);await assert.rejects(call(v2,p2,pr2,true,'0'.repeat(64)),/INVALID_LPG_DERIVED_WORKER_SCOPE_APPROVAL/);await assert.rejects(call(v2,p2,{...pr2,priorPayloadSha256:'0'.repeat(64)}),/LPG_DERIVED_PRIOR_REFERENCE_MISMATCH/);
 for(const role of ['anon','authenticated','service_role']){await db.exec('set role '+role);await assert.rejects(db.exec('select * from portal_private.lpg_market_reference_publications_v1'),/permission denied/);await assert.rejects(current(),/permission denied/);await assert.rejects(call(v2,p2,pr2),/permission denied/);await db.exec('reset role');}
 await db.exec('create role qa_worker;grant usage on schema portal_private to qa_worker;grant execute on function portal_private.lpg_market_reference_publish_derived_worker_v2(jsonb,text,jsonb,text,boolean) to qa_worker;set role qa_worker');await assert.rejects(call(v2,p2,pr2),/TRUSTED_POSTGRES_WORKER_REQUIRED/);await db.exec('reset role');
 await db.exec('alter table portal_private.lpg_market_reference_publications_v1 disable trigger lpg_reference_publication_signal_v1');await assert.rejects(call(v2,p2,pr2),/LPG_REFERENCE_EVENT_NOT_READY/);assert.deepEqual(await current(),p1);await db.exec('alter table portal_private.lpg_market_reference_publications_v1 enable trigger lpg_reference_publication_signal_v1');
 const rev=await call(v2,p2,pr2);assert.ok(Number(rev)>1);assert.equal(await call(v2,p2,pr2),rev);assert.deepEqual(await current(),p2);
 const after=await marker();assert.deepEqual(after.filter(x=>x.domain!=='LPG_REFERENCE_PUBLICATIONS'),before.filter(x=>x.domain!=='LPG_REFERENCE_PUBLICATIONS'));assert.equal(after.find(x=>x.domain==='LPG_REFERENCE_PUBLICATIONS').version,before.find(x=>x.domain==='LPG_REFERENCE_PUBLICATIONS').version+1);
 const revised=structuredClone(p2);revised.observations[100].valueUsdTCents++;const rh=await sha(revised);await assert.rejects(call(v2,revised,proof(rh,h1)),/LPG_DERIVED_WORKER_SCOPE_ALREADY_USED/);
 const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';await assert.rejects(q(db,'select portal_private.lpg_market_reference_publish_v1($1::jsonb,$2,$3,$4,true,$5,$5,$5)',[JSON.stringify(p1),h1,'QA','QA',id]),/LPG_DERIVED_REFERENCE_DOWNGRADE_NOT_ALLOWED/);await assert.rejects(q(db,'select portal_private.lpg_market_reference_publish_v1($1::jsonb,$2,$3,$4,true,$5,$5,$5)',[JSON.stringify(p2),h2,'QA','QA',id]),/INVALID_LPG_PUBLIC_REFERENCE_APPROVAL/);
 await assert.rejects(db.exec('update portal_private.lpg_market_reference_publications_v1 set payload=payload'),/LPG_REFERENCE_IMMUTABLE/);assert.equal((await q(db,'select count(*)::int n from portal_private.lpg_market_reference_publications_v1'))[0].n,2);
 // Upgrade the pre-existing V2 ledger with the new private migration.
 await db.exec(file('supabase/migrations/20270101190000_lpg_platts_derived_reference_v3.sql'));
 const context={module:{exports:{}}};vm.runInNewContext(file('portal-src/ecosystem-v2/assets/lpg-reference-view.js'),context);const view=context.module.exports;
 const p3=plattsReferenceFixture(),h3=await sha(p3),pr3={...proof(h3,h2),approvedScope:'ONE_DERIVED_PLATTS_PROPANE_CIF_NWE_M1_MOZYR_DAP_KIRGILI_DAILY_2026_2027_01_01',operatorReviewType:'EXACT_PLATTS_DERIVED_DTO_SOURCE_NETBACK_REVIEW',priorPublicationRevision:String(rev)},v3='lpg_market_reference_publish_platts_worker_v3';
 assert.equal(await valid(p1),true);assert.equal(await valid(p2),true);assert.equal(await valid(p3),true);assert.equal(validLpgReferenceDto(p3),true);assert.ok(view.parse(p3));assert.deepEqual(await current(),p2);
 for(const mutate of [x=>x.rawSourcePrice=902,x=>x.forecast={},x=>x.basis='FCA QA',x=>x.asOf='2027-01-01',x=>x.retrievedOn='2027-01-02',x=>x.observations.shift(),x=>x.observations[10].date='2026-02-31',x=>x.observations[1].sourceDate='2026-01-29',x=>x.observations[1].valueUsdTCents++,x=>x.observations[0].type='LAST_CONFIRMED_REFERENCE_CARRY',x=>x.observations.at(-1).type='DAILY_CALCULATED_REFERENCE',x=>x.observations[10].valueUsdTCents=1.5,x=>x.observations[10].raw=1,x=>x.observations[10].type='FORECAST',x=>x.method='OTHER']){
  const bad=structuredClone(p3);mutate(bad);assert.equal(await valid(bad),false);assert.equal(validLpgReferenceDto(bad),false);assert.equal(view.parse(bad),null);
 }
 const before3=await marker();
 await assert.rejects(call(v3,p3,pr3,false),/INVALID_LPG_PLATTS_WORKER_SCOPE_APPROVAL/);
 await assert.rejects(call(v3,p3,pr3,true,'0'.repeat(64)),/INVALID_LPG_PLATTS_WORKER_SCOPE_APPROVAL/);
 await assert.rejects(call(v3,p3,pr3,true,null,'0'.repeat(64)),/INVALID_LPG_PLATTS_WORKER_SCOPE_APPROVAL/);
 await assert.rejects(call(v3,p3,{...pr3,priorPayloadSha256:'0'.repeat(64)}),/LPG_PLATTS_PRIOR_REFERENCE_MISMATCH/);
 await assert.rejects(call(v3,p3,{...pr3,priorPublicationRevision:'1'}),/LPG_PLATTS_PRIOR_REFERENCE_MISMATCH/);
 for(const role of ['anon','authenticated','service_role']){await db.exec('set role '+role);await assert.rejects(call(v3,p3,pr3),/permission denied/);await db.exec('reset role');}
 await db.exec('grant execute on function portal_private.lpg_market_reference_publish_platts_worker_v3(jsonb,text,jsonb,text,boolean) to qa_worker;set role qa_worker');await assert.rejects(call(v3,p3,pr3),/TRUSTED_POSTGRES_WORKER_REQUIRED/);await db.exec('reset role');
 await db.exec('alter table portal_private.lpg_market_reference_publications_v1 disable trigger lpg_reference_publication_signal_v1');await assert.rejects(call(v3,p3,pr3),/LPG_REFERENCE_EVENT_NOT_READY/);assert.deepEqual(await current(),p2);await db.exec('alter table portal_private.lpg_market_reference_publications_v1 enable trigger lpg_reference_publication_signal_v1');
 const rev3=await call(v3,p3,pr3);assert.ok(Number(rev3)>Number(rev));assert.equal(await call(v3,p3,pr3),rev3);assert.deepEqual(await current(),p3);
 const after3=await marker();assert.deepEqual(after3.filter(x=>x.domain!=='LPG_REFERENCE_PUBLICATIONS'),before3.filter(x=>x.domain!=='LPG_REFERENCE_PUBLICATIONS'));assert.equal(after3.find(x=>x.domain==='LPG_REFERENCE_PUBLICATIONS').version,before3.find(x=>x.domain==='LPG_REFERENCE_PUBLICATIONS').version+1);
 const changed=plattsReferenceFixture(100),changedSha=await sha(changed);await assert.rejects(call(v3,changed,{...pr3,payloadSha256:changedSha}),/LPG_PLATTS_WORKER_SCOPE_ALREADY_USED/);
 await assert.rejects(call(v2,p2,pr2),/LPG_DERIVED_PRIOR_REFERENCE_MISMATCH/);
 await assert.rejects(q(db,'select portal_private.lpg_market_reference_publish_v1($1::jsonb,$2,$3,$4,true,$5,$5,$5)',[JSON.stringify(p1),h1,'QA','QA',id]),/LPG_DERIVED_REFERENCE_DOWNGRADE_NOT_ALLOWED/);
 assert.equal((await q(db,'select count(*)::int n from portal_private.lpg_market_reference_publications_v1'))[0].n,3);

 }finally{await db.close();}});
