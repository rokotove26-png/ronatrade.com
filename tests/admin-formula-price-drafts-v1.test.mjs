import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {PGlite} from '@electric-sql/pglite';
const file=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',auth='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',sid='cccccccc-cccc-4ccc-8ccc-cccccccccccc',other='dddddddd-dddd-4ddd-8ddd-dddddddddddd',requestId='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const fixture=()=>({product:'SYNTHETIC PRODUCT',producer:'SYNTHETIC MAKER',supplier:'SYNTHETIC INTERNAL SUPPLIER',currency:'USD',unit:'TONNE',transport:'RAIL',minimumWagons:1,originCountryCode:'AA',destinationCountryCode:'BB',destination:'SYNTHETIC DESTINATION',border:'SYNTHETIC BORDER',basis:'DAP',formula:{indexCode:'QA_INDEX1',purchasePremium:'12.345678',salePremium:'23.456789',pricingDateBasis:'SHIPMENT_DATE'},fixedPrice:null,paymentDeadlineBankingDays:null,validFrom:'2030-01-01',validTo:'2030-01-31',buyerPayments:[{advancePercent:20,balancePercent:80,balanceTrigger:'DAP_DELIVERY'},{advancePercent:0,balancePercent:100,balanceTrigger:'DAP_DELIVERY'}],supplierPayment:{advancePercent:20,balancePercent:80,balanceTrigger:null},qualityPassportRegistryId:null,sourceReference:null,sourceDate:null});
const q=(db,s,p=[])=>db.query(s,p).then(x=>x.rows);
async function setup(){const db=new PGlite();await db.exec(`
create role anon;create role authenticated;create role service_role;
create schema portal_private;grant usage on schema portal_private to anon,authenticated,service_role;
create schema auth;
create table auth.users(id uuid primary key,email text,raw_app_meta_data jsonb);
create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
insert into auth.users values('${auth}','office_kg@ronaoil.com','{"portal_identity":"OWNER_ADMIN"}');
insert into auth.sessions values('${sid}','${auth}',now()+interval '1 day');
create function portal_private.resolve_portal_auth(p_auth uuid,p_sid text) returns table(portal_user_id uuid,roles text[],session_allowed boolean)
language sql stable as $$ select '${owner}'::uuid,array['ADMIN'],true where p_auth='${auth}' and p_sid='${sid}' $$;
`);await db.exec(file('supabase/migrations/20261230202500_admin_formula_price_drafts_v1.sql'));return db;}
const list=(db,actor=owner,session=sid)=>q(db,'select portal_private.formula_price_draft_list_v1($1,$2,$3) as j',[actor,auth,session]).then(r=>r[0].j);
const create=(db,p=fixture(),rid=requestId,confirm=true,actor=owner,session=sid)=>q(db,'select portal_private.formula_price_draft_create_v1($1,$2,$3::jsonb,$4,$5,$6) as j',[rid,confirm,JSON.stringify(p),actor,auth,session]).then(r=>r[0].j);
test('new registry empty by default; supervised owner-only exact private draft, immutable revision and idempotency',async()=>{
 const db=await setup();try{
 assert.deepEqual(await list(db),{source:'FORMULA_DRAFT_V1',items:[]});
 await assert.rejects(create(db,fixture(),requestId,false),/INVALID_FORMULA_DRAFT/);
 await assert.rejects(list(db,other),/OWNER_REQUIRED/);await assert.rejects(create(db,fixture(),requestId,true,other),/OWNER_REQUIRED/);
 const p=fixture(),receipt=await create(db,p);assert.equal(receipt.status,'DRAFT');assert.equal(receipt.revision,1);assert.deepEqual(await create(db,p),receipt);
 await assert.rejects(create(db,{...p,product:'QA OTHER'}),/FORMULA_DRAFT_REQUEST_CONFLICT/);
 const data=await list(db);assert.equal(data.items.length,1);const {id,revision,status,createdAt,...draft}=data.items[0];
 assert.deepEqual({id,revision,status,createdAt},receipt);assert.deepEqual(draft,p);
 const audit=(await q(db,'select * from portal_private.formula_price_drafts_v1'))[0];assert.equal(audit.actor_portal_user_id,owner);assert.equal(audit.actor_auth_user_id,auth);assert.equal(audit.actor_session_id,sid);
 for(const role of ['anon','authenticated','service_role']){await db.exec('set role '+role);await assert.rejects(list(db),/permission denied/);await assert.rejects(create(db),/permission denied/);await assert.rejects(q(db,'select * from portal_private.formula_price_drafts_v1'),/permission denied/);await db.exec('reset role');}
 await db.exec("update auth.sessions set not_after=now()-interval '1 second'");await assert.rejects(list(db),/OWNER_REQUIRED/);await assert.rejects(create(db),/OWNER_REQUIRED/);
 }finally{await db.close();}
});
test('strict decimal text and canonical fields; unsupported or ambiguous terms never become valid',async()=>{
 const db=await setup();try{
 const p=fixture();
 for(const bad of [{...p,publish:true},{...p,status:'PUBLISHED'},{...p,formula:{...p.formula,salePremium:23.4}},{...p,formula:{...p.formula,salePremium:'1e3'}},{...p,formula:{...p.formula,purchasePremium:'1.1234567'}},{...p,formula:{...p.formula,pricingDateBasis:'TODAY'}},{...p,validFrom:'2030-02-31'},{...p,validTo:'2029-01-01'},{...p,transport:'AUTO'},{...p,minimumWagons:0},{...p,buyerPayments:[]},{...p,buyerPayments:[p.buyerPayments[0],p.buyerPayments[0]]},{...p,buyerPayments:[{...p.buyerPayments[0],balancePercent:79}]},{...p,basis:'CPT'},{...p,transport:'ROAD'},{...p,supplierPayment:{...p.supplierPayment,balancePercent:79}},{...p,supplierPayment:{...p.supplierPayment,balanceTrigger:'ASSUMED'}},{...p,qualityPassportRegistryId:'QA-NOT-LINKED'},{...p,supplier:' '},{...p,destinationCountryCode:'abc'},{...p,sourceDate:'yesterday'}]){
   await assert.rejects(create(db,bad),/INVALID_FORMULA_DRAFT/);
 }
 assert.equal((await list(db)).items.length,0);
 const alternate=await create(db,{...p,transport:'ROAD',minimumWagons:null,basis:'FCA',buyerPayments:[{advancePercent:100,balancePercent:0,balanceTrigger:'PREPAYMENT'}]},other);assert.ok(alternate.id);
 const fixed=await create(db,{...p,formula:null,fixedPrice:'555.25',supplier:null,border:null,supplierPayment:null,paymentDeadlineBankingDays:3,buyerPayments:[{advancePercent:100,balancePercent:0,balanceTrigger:'PREPAYMENT'}]},'ffffffff-ffff-4fff-8fff-ffffffffffff');assert.ok(fixed.id);
 await assert.rejects(create(db,{...p,fixedPrice:'555.25'}),/INVALID_FORMULA_DRAFT/);
 const accepted=await create(db,{...p,formula:{...p.formula,purchasePremium:'-0.123456',salePremium:'100.000000'},sourceDate:'2029-12-30',sourceReference:'QA PRIVATE SOURCE'});
 assert.ok(accepted.id);assert.equal((await list(db)).items[0].formula.salePremium,'100.000000');
 }finally{await db.close();}
});
test('existing admin gateway + exact edge branch: GET only, role and owner checked, no old fallback',async()=>{
 const {onRequest:gateway}=await import('../functions/portal/admin-authority/[[path]].js');
 const path='/prices/formula-drafts',src=file('supabase/functions/rona-admin-control-plane/index.ts'),start=src.indexOf('    if(path==="/prices/formula-drafts"){'),end=src.indexOf('    if(path==="/companies/risk-monitor/manual-suspend"){',start);
 assert.ok(start>=0&&end>start);
 const handler=vm.runInNewContext('(async(req,ctx,path,sql)=>{const send=(status,body)=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json","cache-control":"no-store"}});'+src.slice(start,end)+'})',{Response});
 const ctx={email:'office_kg@ronaoil.com',portalIdentity:'OWNER_ADMIN',user:owner,auth,sid};
 let role='ADMIN',identity=ctx,upstreams=0,calls=0,broken=false;
 const request=(cookie='rona_portal_at=synthetic-admin',method='GET')=>new Request('https://ronaoil.com/portal/admin-authority'+path,{method,headers:{origin:'https://ronaoil.com',cookie},...(method==='POST'?{body:'{}'}:{})});
 const sql=(strings,...values)=>{calls++;assert.match(strings.join('?'),/formula_price_draft_list_v1/);assert.deepEqual(Array.from(values),[owner,auth,sid]);if(broken)throw Error('SQL UNAVAILABLE');return [{data:{source:'FORMULA_DRAFT_V1',items:[]}}];};
 const original=globalThis.fetch;
 try{globalThis.fetch=async (url,init={})=>{if(String(url).endsWith('/session/me'))return new Response(JSON.stringify({ok:true,user:{roles:[role]}}),{status:200,headers:{'content-type':'application/json'}});assert.ok(String(url).endsWith('/rona-admin-control-plane'+path));upstreams++;return handler(new Request('https://synthetic.invalid'+path,init),identity,path,sql);};
 assert.equal((await gateway({request:request('')})).status,401);role='CLIENT';assert.equal((await gateway({request:request()})).status,403);role='AGENT';assert.equal((await gateway({request:request()})).status,403);assert.equal(upstreams,0);
 role='ADMIN';identity={...ctx,portalIdentity:'ADMIN'};assert.equal((await gateway({request:request()})).status,403);identity=ctx;
 assert.equal((await gateway({request:request('rona_portal_at=synthetic-admin','POST')})).status,405);assert.equal(calls,0);
 let resp=await gateway({request:request()});assert.equal(resp.status,200);assert.deepEqual((await resp.json()).data,{source:'FORMULA_DRAFT_V1',items:[]});assert.equal(resp.headers.get('cache-control'),'no-store');
 broken=true;resp=await gateway({request:request()});assert.equal(resp.status,503);assert.equal((await resp.json()).code,'FORMULA_PRICE_DRAFTS_UNAVAILABLE');assert.equal(calls,2);
 }finally{globalThis.fetch=original;}
});
test('supervised DB-owner instruction provenance is honest, isolated, not a Portal session or executable by app roles',async()=>{
 const db=await setup();try{
 const p=fixture(),ref='QA-OWNER-INSTRUCTION-EXAMPLE';
 const createInstruction=(payload=p,reference=ref,rid=requestId,confirm=true)=>q(db,'select portal_private.formula_price_draft_create_owner_instruction_v1($1,$2,$3::jsonb,$4) as j',[rid,confirm,JSON.stringify(payload),reference]).then(r=>r[0].j);
 await assert.rejects(createInstruction(p,''),/INVALID_FORMULA_DRAFT/);
 await assert.rejects(createInstruction(p,ref,requestId,false),/INVALID_FORMULA_DRAFT/);
 for(const role of ['anon','authenticated','service_role']){await db.exec('set role '+role);await assert.rejects(createInstruction(),/permission denied/);await db.exec('reset role');}
 const receipt=await createInstruction();assert.deepEqual(await createInstruction(),receipt);
 const audit=(await q(db,'select * from portal_private.formula_price_drafts_v1'))[0];
 assert.equal(audit.actor_source,'OWNER_INSTRUCTION_DOT');assert.equal(audit.approval_reference,ref);assert.ok(audit.actor_database_role);
 assert.equal(audit.actor_portal_user_id,null);assert.equal(audit.actor_auth_user_id,null);assert.equal(audit.actor_session_id,null);
 assert.equal((await list(db)).items[0].approval_reference,undefined);
 await assert.rejects(createInstruction(p,'QA-OTHER-INSTRUCTION'),/FORMULA_DRAFT_REQUEST_CONFLICT/);
 await assert.rejects(create(db),/FORMULA_DRAFT_REQUEST_CONFLICT/);
 }finally{await db.close();}
});
