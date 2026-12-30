import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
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
`);await db.exec(file('supabase/migrations/20261230202500_admin_formula_price_drafts_v1.sql'));await db.exec(file('supabase/migrations/20261230230000_admin_formula_price_publication_v1.sql'));await db.exec(`create function portal_private.formula_price_event_touch_v1() returns void language sql as $$ update public.rona_admin_operations_invalidation_v1 set version=version+1 where domain='PRICES' $$;`);await db.exec(file('supabase/migrations/20261230233000_admin_price_procurement_details_v1.sql'));return db;}
const list=(db,actor=owner,session=sid)=>q(db,'select portal_private.formula_price_draft_list_v1($1,$2,$3) as j',[actor,auth,session]).then(r=>r[0].j);
const create=(db,p=fixture(),rid=requestId,confirm=true,actor=owner,session=sid)=>q(db,'select portal_private.formula_price_draft_create_v1($1,$2,$3::jsonb,$4,$5,$6) as j',[rid,confirm,JSON.stringify(p),actor,auth,session]).then(r=>r[0].j);

const preview=(db,actor=owner,session=sid)=>q(db,'select portal_private.formula_price_publication_preview_v1($1,$2,$3) as j',[actor,auth,session]).then(r=>r[0].j);
const publish=(db,fp,confirm=true,audience=['CLIENT','AGENT'],actor=owner,session=sid)=>q(db,'select portal_private.formula_price_publish_v1($1,$2,$3::text[],$4,$5,$6) as j',[fp,confirm,audience,actor,auth,session]).then(r=>r[0].j);
const marker=db=>q(db,'select domain,version::int from public.rona_admin_operations_invalidation_v1 order by domain');
const sales=(db,role='CLIENT')=>q(db,'select portal_private.formula_price_published_sales_v1($1) as j',[role]).then(r=>r[0].j);
const exactKeys=['product','producer','originCountryCode','destinationCountryCode','destination','border','basis','currency','unit','transport','minimumWagons','formula','fixedPrice','validFrom','validTo','buyerPayments','paymentDeadlineBankingDays','availability'].sort();

test('owner-only procurement data supplement is invisible in client/agent snapshots, no publication change or signal',async()=>{const db=await setup();try{
 const a=fixture();a.product='SYNTHETIC FIXED';a.formula=null;a.fixedPrice='99.01';a.supplier=null;a.supplierPayment=null;a.validFrom='2000-01-01';a.validTo='2999-01-31';const draft=await create(db,a);
 const p=await preview(db);const book=await publish(db,p.fingerprint);const before=await sales(db);const prior=await marker(db);
 assert.equal((await list(db)).items[0].procurement,undefined);
 await db.query("insert into portal_private.formula_price_procurement_details_v1(draft_id,supplier,basis,destination,price_usd,settled_price_rub,settlement_date,advance_percent,balance_percent,balance_trigger,deadline_banking_days,source_reference,approval_reference) values($1,'QA PRIVATE SUPPLIER','FCA','QA ORIGIN','12.34','1234.56','2030-01-01',100,0,'PREPAYMENT',4,'QA SOURCE','QA APPROVAL')",[draft.id]);
 const d=(await list(db)).items[0].procurement;assert.equal(d.supplier,'QA PRIVATE SUPPLIER');assert.equal(d.priceUsd,'12.34');assert.equal(d.settledPriceRub,'1234.56');assert.equal(d.deadlineBankingDays,4);assert.equal(d.basis,'FCA');
 assert.equal((await preview(db)).fingerprint,p.fingerprint);assert.equal((await preview(db)).alreadyPublished,true);
 assert.deepEqual(await sales(db),before);assert.deepEqual(await sales(db,'AGENT'),before);assert.doesNotMatch(JSON.stringify(before),/QA PRIVATE|procurement|QA SOURCE|1234.56/);
 const post=await marker(db);assert.equal(post.find(x=>x.domain==='PRICES').version,prior.find(x=>x.domain==='PRICES').version+1);assert.equal(post.find(x=>x.domain==='PRICE_PUBLICATIONS').version,prior.find(x=>x.domain==='PRICE_PUBLICATIONS').version);
 await db.query('update portal_private.formula_price_procurement_details_v1 set supplier=supplier where draft_id=$1',[draft.id]);assert.deepEqual(await marker(db),post);
 assert.equal((await publish(db,p.fingerprint)).publishedAt,book.publishedAt);
 await assert.rejects(list(db,other),/OWNER_REQUIRED/);for(const role of ['anon','authenticated','service_role']){await db.exec('set role '+role);await assert.rejects(db.exec('select * from portal_private.formula_price_procurement_details_v1'),/permission denied/);await assert.rejects(list(db),/permission denied/);await db.exec('reset role');}
 }finally{await db.close();}});
