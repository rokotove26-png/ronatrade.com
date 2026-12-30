import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readClientPublishedPrices,readAgentPublishedPrices} from '../supabase/functions/rona-portal-api/published-prices-v1.mjs';
import {PGlite} from '@electric-sql/pglite';
const file=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',auth='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',sid='cccccccc-cccc-4ccc-8ccc-cccccccccccc',other='dddddddd-dddd-4ddd-8ddd-dddddddddddd',requestId='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const fixture=()=>({product:'SYNTHETIC PRODUCT',producer:'SYNTHETIC MAKER',supplier:'SYNTHETIC INTERNAL SUPPLIER',currency:'USD',unit:'TONNE',transport:'RAIL',minimumWagons:1,originCountryCode:'AA',destinationCountryCode:'BB',destination:'SYNTHETIC DESTINATION',border:'SYNTHETIC BORDER',basis:'DAP',formula:{indexCode:'QA_INDEX1',purchasePremium:'12.345678',salePremium:'23.456789',pricingDateBasis:'SHIPMENT_DATE'},fixedPrice:null,paymentDeadlineBankingDays:null,validFrom:'2030-01-01',validTo:'2030-01-31',buyerPayments:[{advancePercent:20,balancePercent:80,balanceTrigger:'DAP_DELIVERY'},{advancePercent:0,balancePercent:100,balanceTrigger:'DAP_DELIVERY'}],supplierPayment:{advancePercent:20,balancePercent:80,balanceTrigger:null},qualityPassportRegistryId:null,sourceReference:null,sourceDate:null});
const q=(db,s,p=[])=>db.query(s,p).then(x=>x.rows);
async function setup(){const db=new PGlite();await db.exec(`
create role anon;create role authenticated;create role service_role;
create table public.rona_admin_operations_invalidation_v1(domain text primary key check(domain in ('OPERATIONS','DEALS','DOCUMENTS','FINANCE','RAIL','REGISTRY','PRICES')),version bigint not null,updated_at timestamptz not null);
insert into public.rona_admin_operations_invalidation_v1 values('PRICES',11,now());
alter table public.rona_admin_operations_invalidation_v1 enable row level security; grant select on public.rona_admin_operations_invalidation_v1 to anon,authenticated; create policy marker_read on public.rona_admin_operations_invalidation_v1 for select using(true);
create schema portal_private;grant usage on schema portal_private to anon,authenticated,service_role;
create schema auth;
create table auth.users(id uuid primary key,email text,raw_app_meta_data jsonb);
create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
insert into auth.users values('${auth}','office_kg@ronaoil.com','{"portal_identity":"OWNER_ADMIN"}');
insert into auth.sessions values('${sid}','${auth}',now()+interval '1 day');
create function portal_private.resolve_portal_auth(p_auth uuid,p_sid text) returns table(portal_user_id uuid,roles text[],session_allowed boolean)
language sql stable as $$ select '${owner}'::uuid,array['ADMIN'],true where p_auth='${auth}' and p_sid='${sid}' $$;
`);await db.exec(file('supabase/migrations/20261230202500_admin_formula_price_drafts_v1.sql'));await db.exec(file('supabase/migrations/20261230230000_admin_formula_price_publication_v1.sql'));return db;}
const list=(db,actor=owner,session=sid)=>q(db,'select portal_private.formula_price_draft_list_v1($1,$2,$3) as j',[actor,auth,session]).then(r=>r[0].j);
const create=(db,p=fixture(),rid=requestId,confirm=true,actor=owner,session=sid)=>q(db,'select portal_private.formula_price_draft_create_v1($1,$2,$3::jsonb,$4,$5,$6) as j',[rid,confirm,JSON.stringify(p),actor,auth,session]).then(r=>r[0].j);

const preview=(db,actor=owner,session=sid)=>q(db,'select portal_private.formula_price_publication_preview_v1($1,$2,$3) as j',[actor,auth,session]).then(r=>r[0].j);
const publish=(db,fp,confirm=true,audience=['CLIENT','AGENT'],actor=owner,session=sid)=>q(db,'select portal_private.formula_price_publish_v1($1,$2,$3::text[],$4,$5,$6) as j',[fp,confirm,audience,actor,auth,session]).then(r=>r[0].j);
const marker=db=>q(db,'select domain,version::int from public.rona_admin_operations_invalidation_v1 order by domain');
const sales=(db,role='CLIENT')=>q(db,'select portal_private.formula_price_published_sales_v1($1) as j',[role]).then(r=>r[0].j);
const exactKeys=['product','producer','originCountryCode','destinationCountryCode','destination','border','basis','currency','unit','transport','minimumWagons','formula','fixedPrice','validFrom','validTo','buyerPayments','paymentDeadlineBankingDays','availability'].sort();
test('no initial book, atomic exact approval, upcoming, idempotency, stale, nested commercial whitelist and private ACL',async()=>{const db=await setup();try{
 assert.deepEqual((await sales(db)).items,[]);assert.equal((await sales(db)).publishedAt,null);assert.deepEqual(await marker(db),[{domain:'PRICES',version:11},{domain:'PRICE_PUBLICATIONS',version:1}]);
 const a=fixture();a.validFrom='2999-01-01';a.validTo='2999-01-31';a.sourceReference='INTERNAL_SOURCE';await create(db,a);
 const p=await preview(db);assert.equal(p.items.length,1);assert.match(p.fingerprint,/^[a-f0-9]{64}$/);assert.equal(p.alreadyPublished,false);
 assert.deepEqual((await sales(db)).items,[]);
 await assert.rejects(publish(db,p.fingerprint,false),/INVALID_PRICE_PUBLICATION/);await assert.rejects(publish(db,p.fingerprint,true,['CLIENT']),/INVALID_PRICE_PUBLICATION/);await assert.rejects(publish(db,p.fingerprint,true,['CLIENT','AGENT'],other),/OWNER_REQUIRED/);await assert.rejects(preview(db,other),/OWNER_REQUIRED/);
 const b=fixture();b.validFrom='2000-01-01';b.validTo='2999-01-31';b.product='SYNTHETIC FIXED';b.formula=null;b.fixedPrice='99.01';await create(db,b,'11111111-1111-4111-8111-111111111111');
 await assert.rejects(publish(db,p.fingerprint),/PRICE_PUBLICATION_CHANGED/);const next=await preview(db);
 assert.deepEqual(await marker(db),[{domain:'PRICES',version:11},{domain:'PRICE_PUBLICATIONS',version:1}]);
 const res=await publish(db,next.fingerprint);assert.equal(res.itemCount,2);assert.equal(res.alreadyPublished,false);
 const again=await publish(db,next.fingerprint);assert.equal(again.publishedAt,res.publishedAt);assert.equal(again.alreadyPublished,true);assert.equal((await preview(db)).alreadyPublished,true);
 assert.deepEqual(await marker(db),[{domain:'PRICES',version:11},{domain:'PRICE_PUBLICATIONS',version:2}]);
 const c=await sales(db),g=await sales(db,'AGENT');assert.deepEqual(c,g);assert.equal(c.items.length,2);assert.equal(await sales(db,'ADMIN'),null);
 for(const row of c.items){assert.deepEqual(Object.keys(row).sort(),exactKeys);assert.equal(row.buyerPayments.length,2);assert.deepEqual(Object.keys(row.buyerPayments[0]).sort(),['advancePercent','balancePercent','balanceTrigger']);}
 const f=c.items.find(x=>x.formula);assert.equal(f.availability,'UPCOMING');assert.deepEqual(f.formula,{indexCode:'QA_INDEX1',salePremium:'23.456789',pricingDateBasis:'SHIPMENT_DATE'});assert.equal(c.items.find(x=>!x.formula).availability,'CURRENT');
 assert.doesNotMatch(JSON.stringify(c),/INTERNAL|purchasePremium|supplierPayment|sourceReference|draft_id|registry/i);
 const expired=fixture();expired.product='EXPIRED';expired.validFrom='2000-01-01';expired.validTo='2000-02-01';await create(db,expired,'22222222-2222-4222-8222-222222222222');assert.equal((await preview(db)).items.length,2);
 const rows=await q(db,'select count(*)::int n from portal_private.formula_price_publications_v1');assert.equal(rows[0].n,1);
 await db.exec('set role anon');await assert.rejects(sales(db),/permission denied/);await assert.rejects(db.exec("update public.rona_admin_operations_invalidation_v1 set version=99 where domain='PRICE_PUBLICATIONS'"),/permission denied/);await db.exec('reset role');await db.exec('set role authenticated');await assert.rejects(preview(db),/permission denied/);await db.exec('reset role');await db.exec('set role service_role');await assert.rejects(publish(db,next.fingerprint),/permission denied/);await db.exec('reset role');
 await db.exec(`update auth.sessions set not_after=now()-interval '1 day'`);await assert.rejects(publish(db,next.fingerprint),/OWNER_REQUIRED/);
 }finally{await db.close();}});
const contextA='11111111-1111-4111-8111-111111111111',contextB='22222222-2222-4222-8222-222222222222';
const actualData={source:'FORMULA_PRICE_PUBLICATION_V1',items:[],asOf:'2030-01-01',publishedAt:null};
test('role scope selection, same statement suspension gate, invalid/foreign/ambiguous fail closed',async()=>{
 let calls=[];const db=(parts,...args)=>{calls.push({sql:parts.join('?'),args});return Promise.resolve([{client_id:'QA-A',contract_id:'QC-A',data:actualData}]);};
 const c={roles:['CLIENT'],user:owner};assert.equal(await readClientPublishedPrices(db,c,'QA-A','QC-A'),actualData);assert.match(calls[0].sql,/client_user_has_contract_access/);assert.match(calls[0].sql,/case when not portal_private.risk_monitor_company_suspended_v1/);assert.equal(await readClientPublishedPrices(db,c,'QA-B','QC-B'),null);
 assert.equal(await readClientPublishedPrices(db,{...c,roles:['AGENT']},'QA-A','QC-A'),null);
 const imp={...c,impersonation:{effectiveRole:'CLIENT',subjectMode:'PORTAL_USER',targetClientKey:contextA}};assert.equal(await readClientPublishedPrices(db,imp,'QA-A','QC-A'),actualData);assert.ok(calls.at(-1).args.includes(contextA));
 assert.equal(await readClientPublishedPrices(async()=>[{client_id:'QA-A',contract_id:'QC-A',data:null}],c,'QA-A','QC-A'),null);
 assert.equal(await readClientPublishedPrices(async()=>[{},{}],c,'QA-A','QC-A'),null);
 const a={user:owner,roles:['AGENT']};const ad=(p,...args)=>{calls.push({sql:p.join('?'),args});return Promise.resolve([{agent_person_id:'QA-AGENT',data:actualData}]);};assert.equal(await readAgentPublishedPrices(ad,a),actualData);assert.match(calls.at(-1).sql,/risk_monitor_agent_card_scope_v7/);assert.match(calls.at(-1).sql,/case when not portal_private.risk_monitor_agent_suspended_v1/);
 assert.equal(await readAgentPublishedPrices(async()=>[{agent_person_id:'QA-AGENT',data:null}],a),null);assert.equal(await readAgentPublishedPrices(ad,{...a,impersonation:{effectiveRole:'CLIENT',subjectMode:'PORTAL_USER',targetClientKey:contextB}}),null);
});

test('real synthetic scoped SELECT: two companies, denied sibling/contract, suspension and resume, current agent only',async()=>{const db=await setup();try{
 const p=fixture();p.validFrom='2000-01-01';p.validTo='2999-01-01';await create(db,p);await publish(db,(await preview(db)).fingerprint);
 await db.exec(`create table portal_private.clients(id uuid primary key,client_id text,lifecycle_state text,authority_state text,suspended boolean);
 create table portal_private.contracts(id uuid primary key,client_key uuid,contract_id text,contract_status text,lifecycle_state text,authority_state text,signed_contract_confirmed_at timestamptz,current_external_contract_number text,effective_from date,effective_to date);
 create table portal_private.client_card_profiles(client_key uuid);
 create table portal_private.client_user_bindings(user_id uuid,client_key uuid,contract_key uuid,active boolean);
 insert into portal_private.clients values('${contextA}','QA-A','ACTIVE','CONFIRMED',true),('${contextB}','QA-B','ACTIVE','VERIFIED',false);
 insert into portal_private.contracts values('${requestId}','${contextA}','QC-A','ACTIVE','ACTIVE','CONFIRMED',now(),'QA-A',null,null),('${other}','${contextB}','QC-B','ACTIVE','ACTIVE','CONFIRMED',now(),'QA-B',null,null);
 insert into portal_private.client_card_profiles values('${contextA}'),('${contextB}');
 insert into portal_private.client_user_bindings values('${owner}','${contextA}','${requestId}',true),('${owner}','${contextB}','${other}',true);
 create function portal_private.client_user_has_contract_access(p_user uuid,p_contract uuid,p_at timestamptz) returns boolean language sql stable as $$ select exists(select 1 from portal_private.client_user_bindings where user_id=p_user and contract_key=p_contract and active) $$;
 create function portal_private.risk_monitor_company_suspended_v1(p_id uuid) returns boolean language sql stable as $$ select suspended from portal_private.clients where id=p_id $$;
 create table portal_private.qa_agent(id uuid,person text,user_id uuid,suspended boolean,active boolean);
 insert into portal_private.qa_agent values('${contextA}','QA-AGENT','${owner}',true,true);
 create function portal_private.risk_monitor_agent_card_scope_v7(p_user uuid,p_bound uuid,p_admin boolean) returns table(agent_person_id text,agent_card_id uuid) language sql stable as $$ select person,id from portal_private.qa_agent where active and ((not p_admin and user_id=p_user and (p_bound is null or id=p_bound)) or (p_admin and id=p_bound)) $$;
 create function portal_private.risk_monitor_agent_suspended_v1(p_id uuid) returns boolean language sql stable as $$ select suspended from portal_private.qa_agent where id=p_id $$;`);
 const sql=(parts,...args)=>q(db,parts.reduce((s,p,i)=>s+(i?'$'+i:'')+p,''),args);
 const c={roles:['CLIENT'],user:owner};assert.equal(await readClientPublishedPrices(sql,c,'QA-A','QC-A'),null);assert.equal((await readClientPublishedPrices(sql,c,'QA-B','QC-B')).items.length,1);
 assert.equal(await readClientPublishedPrices(sql,c,'QA-A','QC-B'),null);
 const imp={...c,impersonation:{effectiveRole:'CLIENT',subjectMode:'PORTAL_USER',targetClientKey:contextA}};assert.equal(await readClientPublishedPrices(sql,imp,'QA-B','QC-B'),null);
 await db.exec(`update portal_private.clients set suspended=false where id='${contextA}'`);assert.equal((await readClientPublishedPrices(sql,imp,'QA-A','QC-A')).items.length,1);
 await db.exec(`update portal_private.client_user_bindings set active=false where client_key='${contextA}'`);assert.equal(await readClientPublishedPrices(sql,c,'QA-A','QC-A'),null);
 const a={roles:['AGENT'],user:owner};assert.equal(await readAgentPublishedPrices(sql,a),null);await db.exec('update portal_private.qa_agent set suspended=false');assert.equal((await readAgentPublishedPrices(sql,a)).items.length,1);await db.exec('update portal_private.qa_agent set active=false');assert.equal(await readAgentPublishedPrices(sql,a),null);
 }finally{await db.close();}});
