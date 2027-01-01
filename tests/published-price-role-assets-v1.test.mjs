import {plattsReferenceFixture} from './fixtures/lpg-reference-browser-qa.mjs';
import { validLpgReferenceDto } from '../supabase/functions/_shared/lpg-reference-dto-v2.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readClientPublishedPriceAssets,readAgentPublishedPriceAssets,publishedPassportResponse} from '../supabase/functions/rona-portal-api/published-price-assets-v1.mjs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import {PGlite} from '@electric-sql/pglite';
import {filename as clientFilename} from '../portal-src/ecosystem-v2/assets/published-price-passport.js';
import {filename as adminFilename} from '../portal-src/ecosystem-v2/assets/price-quality-passport.js';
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
`);await db.exec(file('supabase/migrations/20261230202500_admin_formula_price_drafts_v1.sql'));await db.exec(file('supabase/migrations/20261230230000_admin_formula_price_publication_v1.sql'));await db.exec(`
 create table portal_private.assistant_document_register_v1(id uuid primary key,status text,document_type text,mime_type text,authoritative_filename text,drive_file_id text,drive_revision_id text,sha256 text,source_ref text);
 create table portal_private.assistant_document_versions_v1(id uuid primary key,document_registry_id uuid references portal_private.assistant_document_register_v1,version_number integer,authoritative_filename text,drive_file_id text,drive_revision_id text,sha256 text,source_ref text);
 create table portal_private.market_intelligence_source_documents(source_doc_id text primary key,source_family text,data_status text,source_date date);
 create table portal_private.market_intelligence_facts(source_doc_id text,as_of_date date,publication_date date,data_status text,quality_status text,market_family text,value_type text,index_name text,basis text,currency text,unit text,assessment_value numeric);
 `);await db.exec(file('supabase/migrations/20261230223000_admin_formula_price_passport_v1.sql'));await db.exec(file('supabase/migrations/20261230231500_published_price_role_assets_v1.sql'));await db.exec(file('supabase/migrations/20261231094318_published_price_role_assets_exact_filename_v1.sql'));await db.exec(file('supabase/migrations/20270101002500_lpg_public_reference_publications_v1.sql'));return db;}
const list=(db,actor=owner,session=sid)=>q(db,'select portal_private.formula_price_draft_list_v1($1,$2,$3) as j',[actor,auth,session]).then(r=>r[0].j);
const create=(db,p=fixture(),rid=requestId,confirm=true,actor=owner,session=sid)=>q(db,'select portal_private.formula_price_draft_create_v1($1,$2,$3::jsonb,$4,$5,$6) as j',[rid,confirm,JSON.stringify(p),actor,auth,session]).then(r=>r[0].j);

const preview=(db,actor=owner,session=sid)=>q(db,'select portal_private.formula_price_publication_preview_v1($1,$2,$3) as j',[actor,auth,session]).then(r=>r[0].j);
const publish=(db,fp,confirm=true,audience=['CLIENT','AGENT'],actor=owner,session=sid)=>q(db,'select portal_private.formula_price_publish_v1($1,$2,$3::text[],$4,$5,$6) as j',[fp,confirm,audience,actor,auth,session]).then(r=>r[0].j);
const marker=db=>q(db,'select domain,version::int from public.rona_admin_operations_invalidation_v1 order by domain');
const sales=(db,role='CLIENT')=>q(db,'select portal_private.formula_price_published_sales_v1($1) as j',[role]).then(r=>r[0].j);

const registry='11111111-1111-4111-8111-111111111111',version='22222222-2222-4222-8222-222222222222',version2='33333333-3333-4333-8333-333333333333';
const bytes=Buffer.from('%PDF-1.4\nQA SYNTHETIC PASSPORT\n%%EOF\n'),sha=createHash('sha256').update(bytes).digest('hex');
const monitor=(db,role='CLIENT')=>q(db,'select portal_private.formula_price_published_monitor_v1($1) as j',[role]).then(r=>r[0].j);
const passport=(db,key,role='CLIENT')=>q(db,'select portal_private.formula_price_published_passport_v1($1,$2) as j',[role,key]).then(r=>r[0].j);
const approve=(db,draft,confirmation=true,sh=sha)=>q(db,'select portal_private.formula_price_passport_role_approve_v1($1,$2,$3,$4,$5) as j',[draft.id,version,sh,'QA OWNER APPROVAL',confirmation]).then(r=>r[0].j);
async function seed(db){
 let f=fixture();f.formula.indexCode='AAWZA00';f.validFrom='2999-01-01';f.validTo='2999-01-31';const draft=await create(db,f);
 const fixed={...f,product:'QA FIXED',formula:null,fixedPrice:'555.123456'};await create(db,fixed,'44444444-4444-4444-8444-444444444444');
 const unsupported={...f,product:'QA NO INDEX',formula:{...f.formula,indexCode:'QA_OTHER'}};await create(db,unsupported,'55555555-5555-4555-8555-555555555555');
 await db.exec(`insert into portal_private.assistant_document_register_v1 values('${registry}','REGISTERED','QUALITY_PASSPORT / RONA_TRADE','application/pdf','QA Passport (версия 2).PDF','QA_DRIVE','QA_REV','${sha}','RONA BRANDED QUALITY PASSPORT ORIGINAL ANNEX');
 insert into portal_private.assistant_document_versions_v1 values('${version}','${registry}',1,'QA Passport (версия 2).PDF','QA_DRIVE','QA_REV','${sha}','RONA BRANDED QUALITY PASSPORT ORIGINAL ANNEX');
 insert into portal_private.market_intelligence_source_documents values('qa-p','PLATTS','CONFIRMED',current_date-1),('qa-i','RONA_INTERNAL','CONFIRMED',current_date-1),('qa-bad','PLATTS','INDICATIVE',current_date-1);`);
 const add=(src,days,v,opts={})=>q(db,`insert into portal_private.market_intelligence_facts values($1,(now() at time zone 'Asia/Bishkek')::date-$2::int,(now() at time zone 'Asia/Bishkek')::date-$2::int,'CONFIRMED',$3,'GASOLINE',$4,$5,$6,'USD',$7,$8)`,[src,days,opts.quality||'CONFIRMED',opts.type||'PHYSICAL',opts.index||'Gasoline Prem Unleaded 10 ppm',opts.basis||'FOB Med (Italy)',opts.unit||'USD/т',v]);
 await add('qa-p',2,'100.000001');await add('qa-p',2,'100.000001');await add('qa-p',1,'120.987654');await add('qa-p',3,'101.00');await add('qa-p',3,'102.00');await add('qa-i',4,'200');await add('qa-bad',5,'201');await add('qa-p',6,'202',{type:'FORWARD'});await add('qa-p',7,'203',{basis:'CIF Test'});await add('qa-p',8,'204',{index:'QA WRONG'});await add('qa-p',9,'205',{quality:'INDICATIVE'});await add('qa-p',10,'206',{unit:'USD/bbl'});await add('qa-p',-1,'207');
 await q(db,'select portal_private.formula_price_passport_begin_v1($1,$2,$3,$4,$5,$6,$7,$8,$9)',[draft.id,f.product,f.producer,f.originCountryCode,registry,version,sha,bytes.length,'QA OWNER APPROVAL']);
 await q(db,'select portal_private.formula_price_passport_append_v1($1,$2,$3,$4)',[draft.id,sha,0,bytes.toString('base64')]);await q(db,'select portal_private.formula_price_passport_finalize_v1($1,$2)',[draft.id,sha]);
 return {draft,f};
}
test('safe exact selling history, no raw quotes, unpublished rows absent, approved current passport only and stale version denied',async()=>{const db=await setup();try{
 const {draft,f}=await seed(db);assert.deepEqual((await monitor(db)).items,[]);assert.equal(await passport(db,'a'.repeat(64)),null);
 await assert.rejects(approve(db,draft,false),/INVALID_PASSPORT_ROLE_APPROVAL/);await assert.rejects(approve(db,draft,true,'a'.repeat(64)),/QUALITY_PASSPORT_NOT_CURRENT/);
 await publish(db,(await preview(db)).fingerprint);const data=await monitor(db),g=await monitor(db,'AGENT');assert.deepEqual(g,data);assert.deepEqual(data.versions,{publications:2,assets:1});assert.equal(data.items.length,3);assert.equal(await monitor(db,'ADMIN'),null);assert.deepEqual(Object.keys(data).sort(),['asOf','items','publishedAt','source','versions']);
 const m=data.items.find(x=>x.offer.product===f.product);assert.equal(m.offer.availability,'UPCOMING');assert.deepEqual(m.monitor,{kind:'FORMULA_HISTORY',currentValue:null,points:[{date:m.monitor.points[0].date,value:'123.456790'},{date:m.monitor.points[1].date,value:'144.444443'}]});assert.equal(m.passportKey,null);
 assert.deepEqual(data.items.find(x=>x.offer.product==='QA FIXED').monitor,{kind:'FIXED_LEVEL',currentValue:'555.123456',points:[]});assert.deepEqual(data.items.find(x=>x.offer.product==='QA NO INDEX').monitor,{kind:'NO_INDEX',currentValue:null,points:[]});
 assert.doesNotMatch(JSON.stringify(data),/indexValue|purchasePremium|supplierPayment|INTERNAL|sourceReference|registry|draft_id/);
 assert.equal(await approve(db,draft),true);assert.equal(await approve(db,draft),true);assert.equal((await monitor(db)).versions.assets,2);const reviewed=(await monitor(db)).items.find(x=>x.offer.product===f.product);assert.match(reviewed.passportKey,/^[a-f0-9]{64}$/);
 const doc=await passport(db,reviewed.passportKey);assert.equal(doc.filename,'QA Passport (версия 2).PDF');assert.equal(doc.sha256,sha);assert.equal(Buffer.from(doc.bytes64,'base64').equals(bytes),true);assert.deepEqual(await passport(db,reviewed.passportKey,'AGENT'),doc);assert.equal(await passport(db,'b'.repeat(64)),null);assert.equal(await passport(db,reviewed.passportKey,'ADMIN'),null);
 const resp=await publishedPassportResponse(doc);assert.equal(resp.status,200);assert.equal(clientFilename(resp.headers.get('content-disposition')),doc.filename);assert.equal(adminFilename(resp.headers.get('content-disposition')),doc.filename);assert.equal(resp.headers.get('x-rona-pdf-sha256'),sha);assert.equal(resp.headers.get('cache-control'),'private,no-store');assert.equal(Buffer.from(await resp.arrayBuffer()).equals(bytes),true);await assert.rejects(publishedPassportResponse({...doc,sha256:'f'.repeat(64)}),/QUALITY_PASSPORT_UNAVAILABLE/);
 await q(db,`update portal_private.formula_price_drafts_v1 set payload=jsonb_set(payload,'{formula,purchasePremium}','"99.000000"'::jsonb) where draft_id=$1`,[draft.id]);assert.equal((await monitor(db)).items.find(x=>x.offer.product===f.product).passportKey,reviewed.passportKey);assert.equal((await monitor(db)).versions.assets,2);
 await publish(db,(await preview(db)).fingerprint);const newKey=(await monitor(db)).items.find(x=>x.offer.product===f.product).passportKey;assert.notEqual(newKey,reviewed.passportKey);assert.deepEqual((await monitor(db)).versions,{publications:3,assets:2});assert.equal(await passport(db,reviewed.passportKey),null);
 await db.exec(`insert into portal_private.assistant_document_versions_v1 values('${version2}','${registry}',2,'QA Passport (версия 2).PDF','QA_DRIVE','QA_REV2','${sha}','RONA BRANDED QUALITY PASSPORT ORIGINAL ANNEX');update portal_private.assistant_document_register_v1 set drive_revision_id='QA_REV2' where id='${registry}'`);assert.equal(await passport(db,newKey),null);assert.equal((await monitor(db)).items.find(x=>x.offer.product===f.product).passportKey,null);assert.equal((await monitor(db)).versions.assets,3);
 await db.exec(`update portal_private.market_intelligence_facts set assessment_value=130.01 where assessment_value=120.987654`);assert.equal((await monitor(db)).versions.assets,4);
 await db.exec(`update portal_private.market_intelligence_facts set assessment_value=130.01 where assessment_value=130.01`);assert.equal((await monitor(db)).versions.assets,4);
 await db.exec(`update portal_private.market_intelligence_facts set assessment_value=999 where value_type='FORWARD'`);assert.equal((await monitor(db)).versions.assets,4);
 await db.exec(`update portal_private.market_intelligence_source_documents set data_status='INDICATIVE' where source_doc_id='qa-p'`);assert.equal((await monitor(db)).versions.assets,5);
 for(const role of ['anon','authenticated','service_role']){await db.exec('set role '+role);await assert.rejects(monitor(db),/permission denied/);await assert.rejects(passport(db,newKey),/permission denied/);await assert.rejects(approve(db,draft),/permission denied/);await db.exec('reset role');}
 }finally{await db.close();}});

const contextA='11111111-1111-4111-8111-111111111111',contextB='22222222-2222-4222-8222-222222222222';
async function scopes(db){await db.exec(`create table portal_private.clients(id uuid primary key,client_id text,lifecycle_state text,authority_state text,suspended boolean);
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
 create function portal_private.risk_monitor_agent_suspended_v1(p_id uuid) returns boolean language sql stable as $$ select suspended from portal_private.qa_agent where id=p_id $$;`);}
test('current role/contract and exact target scope for monitor, passport and version; gateway denies unauthenticated/foreign origin',async()=>{const db=await setup();try{
 const {draft}=await seed(db);await publish(db,(await preview(db)).fingerprint);await approve(db,draft);await scopes(db);
 const sql=(parts,...args)=>q(db,parts.reduce((s,p,i)=>s+(i?'$'+i:'')+p,''),args);const c={roles:['CLIENT'],user:owner},a={roles:['AGENT'],user:owner};
 const m=await readClientPublishedPriceAssets(sql,c,'QA-B','QC-B','MONITOR'),key=m.items.find(x=>x.passportKey).passportKey;assert.ok(m.items.length);assert.equal(await readClientPublishedPriceAssets(sql,c,'QA-A','QC-A','MONITOR'),null);assert.equal(await readClientPublishedPriceAssets(sql,c,'QA-A','QC-A','PASSPORT',key),null);assert.equal(await readClientPublishedPriceAssets(sql,c,'QA-A','QC-A','VERSIONS'),null);
 assert.equal(await readClientPublishedPriceAssets(sql,c,'QA-B','QC-A','MONITOR'),null);assert.equal(await readClientPublishedPriceAssets(sql,c,'QA-B','QC-B','PASSPORT','b'.repeat(64)),null);assert.equal((await readClientPublishedPriceAssets(sql,c,'QA-B','QC-B','PASSPORT',key)).sha256,sha);assert.deepEqual((await readClientPublishedPriceAssets(sql,c,'QA-B','QC-B','VERSIONS')).versions,m.versions);
 const imp={...c,impersonation:{effectiveRole:'CLIENT',subjectMode:'PORTAL_USER',targetClientKey:contextA}};assert.equal(await readClientPublishedPriceAssets(sql,imp,'QA-B','QC-B','PASSPORT',key),null);assert.equal(await readClientPublishedPriceAssets(sql,imp,'QA-B','QC-B','VERSIONS'),null);
 assert.equal(await readAgentPublishedPriceAssets(sql,a,'VERSIONS'),null);await db.exec('update portal_private.qa_agent set suspended=false');assert.equal((await readAgentPublishedPriceAssets(sql,a,'PASSPORT',key)).sha256,sha);assert.deepEqual((await readAgentPublishedPriceAssets(sql,a,'VERSIONS')).versions,m.versions);await db.exec('update portal_private.qa_agent set active=false');assert.equal(await readAgentPublishedPriceAssets(sql,a,'MONITOR'),null);
 const src=file('supabase/functions/rona-portal-api/index.ts'),start=src.indexOf("if(['/v1/client/published-prices-monitor'"),end=src.indexOf('if(route==="/v1/client/published-prices"',start);assert.ok(start>0&&end>start);
 const handler=vm.runInNewContext('(async(req,c,route,sql)=>{const url=new URL(req.url),origin=null,headers=()=>({}),reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json"}});'+src.slice(start,end)+'})',{Response,URL,readClientPublishedPriceAssets,readAgentPublishedPriceAssets,publishedPassportResponse});
 const {onRequest:gateway}=await import('../functions/portal/api/[[path]].js');const realFetch=globalThis.fetch;let calls=0;
 globalThis.fetch=async(u,opts)=>{calls++;let url=new URL(u),route=url.pathname.split('/rona-portal-api')[1];assert.ok(route);return handler(new Request('https://qa.invalid'+route+url.search,{method:opts.method,headers:opts.headers}),c,route,sql);};
 const req=(route,cookie='rona_portal_at=qa',method='GET',origin='https://ronaoil.com')=>new Request('https://ronaoil.com/portal/api/v1/client/'+route,{method,headers:{cookie,origin,...(method==='POST'?{'content-type':'application/json'}:{})}});
 try{let res=await gateway({request:req('published-prices-versions?clientId=QA-B&contractId=QC-B','')});assert.equal(res.status,401);assert.equal(calls,0);res=await gateway({request:req('published-prices-versions?clientId=QA-B&contractId=QC-B','rona_portal_at=qa','GET','https://foreign.invalid')});assert.equal(res.status,403);assert.equal(calls,0);
 res=await gateway({request:req('published-prices-versions?clientId=QA-B&contractId=QC-B')});assert.equal(res.status,200);assert.deepEqual((await res.json()).data,m.versions);
 res=await gateway({request:req('published-prices-versions?clientId=QA-A&contractId=QC-A')});assert.equal(res.status,404);
 res=await gateway({request:req('published-price-passport?clientId=QA-B&contractId=QC-B&key='+key)});assert.equal(res.status,200);assert.equal(clientFilename(res.headers.get('content-disposition')),'QA Passport (версия 2).PDF');assert.equal(res.headers.get('x-rona-pdf-sha256'),sha);assert.match(res.headers.get('cache-control'),/no-store/);assert.equal(Buffer.from(await res.arrayBuffer()).equals(bytes),true);
 res=await gateway({request:req('published-price-passport?clientId=QA-B&contractId=QC-B&key='+key+'&registry=foreign')});assert.equal(res.status,400);
 res=await gateway({request:req('published-prices-monitor?clientId=QA-A&contractId=QC-A')});assert.equal(res.status,404);
 await db.exec(`update portal_private.client_user_bindings set active=false where client_key='${contextB}'`);assert.equal(await readClientPublishedPriceAssets(sql,c,'QA-B','QC-B','VERSIONS'),null);assert.equal(await readClientPublishedPriceAssets(sql,c,'QA-B','QC-B','PASSPORT',key),null);
 }finally{globalThis.fetch=realFetch;}
 }finally{await db.close();}});

test('original filename roundtrips exactly; unsafe, absent or generic legacy metadata fails closed',async()=>{
 const base={source:'FORMULA_PRICE_PUBLISHED_PASSPORT_V1',bytes64:bytes.toString('base64'),sha256:sha,expectedBytes:bytes.length};
 for(const name of ["QA Паспорт (O'Hara) % #1.PDF",'q'.repeat(220)+'.pdf','QA original.PdF']){
  const res=await publishedPassportResponse({...base,filename:name});const h=res.headers.get('content-disposition');for(const parser of [clientFilename,adminFilename])assert.equal(parser(h),name);assert.equal(Buffer.from(await res.arrayBuffer()).equals(bytes),true);
 }
 for(const name of [undefined,'','../QA.pdf','QA\\bad.pdf','QA/control.pdf','QA\nname.pdf','CON.pdf','QA.txt','Q'.repeat(256)+'.pdf'])await assert.rejects(publishedPassportResponse({...base,filename:name}),/QUALITY_PASSPORT_UNAVAILABLE/);
 for(const parser of [clientFilename,adminFilename])for(const h of [null,'inline; filename="generic.pdf"',"inline; filename*=UTF-8''%ZZ.pdf","inline; filename*=UTF-8''..%2FQA.pdf","inline; filename*=UTF-8''QA.pdf; filename*=UTF-8''other.pdf"])assert.throws(()=>parser(h),/QUALITY_PASSPORT_UNAVAILABLE/);
});

const lpgView=(()=>{const c={module:{exports:{}}};vm.runInNewContext(file('portal-src/ecosystem-v2/assets/lpg-reference-view.js'),c);return c.module.exports;})();
const lpgRound=(c,x,ceil=false)=>{const a=BigInt(c)*100000n,b=BigInt(x)*541n;return Number(ceil?(a+b-1n)/b:(2n*a+b)/(2n*b));};
const lpgMonth=(m)=>'2026-'+String(m).padStart(2,'0')+'-01';
const lpgFxDay=(d)=>{let t=new Date(d+'T00:00:00Z');t.setUTCDate(t.getUTCDate()-1);while([0,6].includes(t.getUTCDay()))t.setUTCDate(t.getUTCDate()-1);return t.toISOString().slice(0,10);};
// Synthetic input series only. No actual source rows, private tariffs or RONA
// price in test fixtures. Density is a statutory public conversion convention.
const referenceFixture=()=>{
 const observations=Array.from({length:12},(_,i)=>{const date=lpgMonth(i+1),plnCentsPerM3=110500+2500*i+(i%3)*4000,fxPlnPerUsdX10000=39000+i*370;return {date,period:date.slice(0,7),valueUsdT:lpgRound(plnCentsPerM3,fxPlnPerUsdX10000),type:'HISTORICAL_CONVERTED_PUBLIC_REFERENCE',plnCentsPerM3,fxPlnPerUsdX10000,fxDate:lpgFxDay(date)};});
 const last=observations.at(-1),fxPlnPerUsdX10000=45000,date='2027-01-01',fxDate=lpgFxDay(date),valueUsdT=lpgRound(last.plnCentsPerM3,fxPlnPerUsdX10000),margin=Math.max(...observations.slice(3).map((o,i)=>lpgRound(Math.abs(o.plnCentsPerM3-observations[i+2].plnCentsPerM3),o.fxPlnPerUsdX10000,true)));
 return {source:'RONA_LPG_MARKET_REFERENCE_V1',status:'PUBLISHED_EXTERNAL_REFERENCE',method:'PL_KAS_VAT_MONTHLY_USD_T_V1',unit:'USD/t',retrievedOn:'2027-01-01',densityKgM3:541,observations,forecast:{date,asOf:fxDate,valueUsdT,lowUsdT:valueUsdT-margin,highUsdT:valueUsdT+margin,type:'FORECAST_SCENARIO',method:'LAST_PLN_M3_CARRY_FORWARD_REVALUE_NBP',intervalKind:'SCENARIO_SENSITIVITY_NOT_CONFIDENCE_INTERVAL',plnCentsPerM3:last.plnCentsPerM3,fxPlnPerUsdX10000,fxDate}};
};
test('LPG native KAS PLN/m3 + NBP exact conversion, model and scope; synthetic publication only',async()=>{const db=await setup();try{
 const p=referenceFixture(),json=JSON.stringify(p),base=await marker(db),saleBefore=await q(db,'select count(*)::int n from portal_private.formula_price_publications_v1');
 const digest=async x=>(await q(db,"select encode(sha256(convert_to(($1::jsonb)::text,'UTF8')),'hex') sha",[JSON.stringify(x)]))[0].sha;
 const valid=async x=>(await q(db,'select portal_private.lpg_reference_payload_valid_v1($1::jsonb) v',[JSON.stringify(x)]))[0].v;
 const current=async()=>(await q(db,'select portal_private.lpg_market_reference_current_v1() j'))[0].j;
 const release=async(x=p,h=null,actor=owner,session=sid,confirm=true)=>q(db,'select portal_private.lpg_market_reference_publish_v1($1::jsonb,$2,$3,$4,$5,$6,$7,$8) revision',[JSON.stringify(x),h??await digest(x),'QA OWNER EXACT SOURCE DIGEST','QA OFFICIAL SOURCE REVIEW',confirm,actor,auth,session]).then(x=>Number(x[0].revision));
 assert.equal(await current(),null);assert.equal(await valid(p),true);assert.ok(lpgView.parse(p));assert.notEqual(p.forecast.valueUsdT,p.observations.at(-1).valueUsdT);
 const rejected=[
  x=>x.status='REVIEW_ONLY_NOT_PUBLISHED',x=>x.densityKgM3=542,x=>x.forecast.method='LAST_OBSERVATION_CARRY_FORWARD',
  x=>x.forecast.valueUsdT++,x=>x.forecast.lowUsdT--,x=>x.forecast.highUsdT++,x=>x.forecast.plnCentsPerM3++,x=>x.forecast.fxPlnPerUsdX10000+=500,
  x=>x.forecast.fxDate='2026-12-01',x=>x.forecast.asOf='2026-12-30',x=>x.forecast.fxDate=x.forecast.asOf='2026-12-27',
  x=>x.observations[0].valueUsdT++,x=>x.observations[1].fxDate='2026-01-03',x=>x.observations[2].plnCentsPerM3='115000',
  x=>x.observations[3].fxPlnPerUsdX10000=1.5,x=>x.observations[4].date='2026-04-02',x=>x.observations.pop(),
  x=>x.observations[0].privateTariff=8,x=>x.forecast.purchasePremium=5,x=>x.procurement={},x=>x.retrievedOn='2026-11-30'
 ];
 for(const mutate of rejected){const x=JSON.parse(json);mutate(x);assert.equal(await valid(x),false,JSON.stringify(x));assert.equal(lpgView.parse(x),null);}
 await assert.rejects(release(p,'0'.repeat(64)),/INVALID_LPG_PUBLIC_REFERENCE_APPROVAL/);await assert.rejects(release(p,null,other),/OWNER_REQUIRED/);await assert.rejects(release(p,null,owner,other),/OWNER_REQUIRED/);await assert.rejects(release(p,null,owner,sid,false),/INVALID_LPG_PUBLIC_REFERENCE_APPROVAL/);
 await db.exec(file('supabase/migrations/20270101015500_lpg_reference_event_marker_v1.sql'));
 assert.equal(await release(),1);assert.equal(await release(),1);assert.deepEqual(await current(),p);
 assert.deepEqual((await marker(db)).filter(x=>x.domain!=='LPG_REFERENCE_PUBLICATIONS'),base);assert.equal((await q(db,"select version::int n from public.rona_admin_operations_invalidation_v1 where domain='LPG_REFERENCE_PUBLICATIONS'"))[0].n,2);assert.deepEqual(await q(db,'select count(*)::int n from portal_private.formula_price_publications_v1'),saleBefore);
 assert.equal((await q(db,'select count(*)::int n from portal_private.lpg_market_reference_publications_v1'))[0].n,1);
 for(const role of ['anon','authenticated','service_role']){await db.exec('set role '+role);await assert.rejects(db.exec('select * from portal_private.lpg_market_reference_publications_v1'),/permission denied/);await assert.rejects(current(),/permission denied/);await assert.rejects(release(),/permission denied/);await db.exec('reset role');}
 await assert.rejects(db.exec('update portal_private.lpg_market_reference_publications_v1 set payload=payload'),/LPG_REFERENCE_IMMUTABLE/);await assert.rejects(db.exec('delete from portal_private.lpg_market_reference_publications_v1'),/LPG_REFERENCE_IMMUTABLE/);
 const revised=structuredClone(p);revised.retrievedOn='2027-01-02';assert.equal(await release(revised),2);assert.deepEqual(await current(),revised);await assert.rejects(release(),/SUPERSEDED_LPG_REFERENCE/);
 await scopes(db);const sql=(parts,...args)=>q(db,parts.reduce((s,p,i)=>s+(i?'$'+i:'')+p,''),args),c={roles:['CLIENT'],user:owner},a={roles:['AGENT'],user:owner};
 assert.deepEqual(await readClientPublishedPriceAssets(sql,c,'QA-B','QC-B','LPG_REFERENCE'),{payload:revised,referenceVersion:3});assert.equal(await readClientPublishedPriceAssets(sql,c,'QA-A','QC-A','LPG_REFERENCE'),null);assert.equal(await readClientPublishedPriceAssets(sql,c,'QA-B','QC-A','LPG_REFERENCE'),null);assert.equal(await readClientPublishedPriceAssets(sql,c,'QA-B','QC-B','LPG_REFERENCE','0'.repeat(64)),null);
 assert.equal(await readClientPublishedPriceAssets(sql,{...c,impersonation:{effectiveRole:'CLIENT',subjectMode:'PORTAL_USER',targetClientKey:contextA}},'QA-B','QC-B','LPG_REFERENCE'),null);
 assert.equal(await readAgentPublishedPriceAssets(sql,a,'LPG_REFERENCE'),null);await db.exec('update portal_private.qa_agent set suspended=false');assert.deepEqual(await readAgentPublishedPriceAssets(sql,a,'LPG_REFERENCE'),{payload:revised,referenceVersion:3});
 assert.equal(await readAgentPublishedPriceAssets(sql,{...a,impersonation:{effectiveRole:'AGENT',subjectMode:'PORTAL_USER',targetAgentPersonKey:contextB}},'LPG_REFERENCE'),null);
 await db.exec('update portal_private.qa_agent set active=false');assert.equal(await readAgentPublishedPriceAssets(sql,a,'LPG_REFERENCE'),null);
 const src=file('supabase/functions/rona-portal-api/index.ts'),start=src.indexOf("if(['/v1/client/published-prices-monitor'"),end=src.indexOf('if(route==="/v1/client/published-prices"',start);
 const handler=vm.runInNewContext('(async(req,c,route,sql)=>{const url=new URL(req.url),origin=null,headers=()=>({}),reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json"}});'+src.slice(start,end)+'})',{Response,URL,readClientPublishedPriceAssets,readAgentPublishedPriceAssets,publishedPassportResponse});
 const route='/v1/client/lpg-market-reference',req=(s='',method='GET')=>new Request('https://qa.invalid'+route+s,{method});const result=await handler(req('?clientId=QA-B&contractId=QC-B'),c,route,sql);assert.equal(result.status,200);assert.deepEqual(await result.json(),{ok:true,data:revised,referenceVersion:3});assert.equal((await handler(req('?clientId=QA-B&contractId=QC-B&extra=1'),c,route,sql)).status,400);assert.equal((await handler(req('?clientId=QA-B&contractId=QC-B','POST'),c,route,sql)).status,405);assert.equal((await handler(req('?clientId=QA-B&contractId=QC-B'),{...c,roles:['AGENT']},route,sql)).status,403);
 assert.equal(lpgView.parse(p).observations.length,12);assert.ok(lpgView.parse(p).forecast.lowUsdT<lpgView.parse(p).forecast.valueUsdT&&lpgView.parse(p).forecast.valueUsdT<lpgView.parse(p).forecast.highUsdT);assert.equal(lpgView.product('СУГ (СПБТ)'),true);assert.equal(lpgView.product('ECO-93'),false);
 }finally{await db.close();}});

test('LPG trusted postgres initial worker authority records verified source scope, not fake owner session',async()=>{const db=await setup();try{
 const p=referenceFixture(),qsha=async x=>(await q(db,"select encode(sha256(convert_to(($1::jsonb)::text,'UTF8')),'hex') sha",[JSON.stringify(x)]))[0].sha;
 const h=await qsha(p),proof={contract:'RONA_LPG_WORKER_SCOPE_APPROVAL_V1',ownerApprovalType:'VERIFIED_OWNER_VOICE_SOURCE_SCOPE',approvedScope:'ONE_PUBLIC_POLAND_KAS_NBP_2026_JAN_DEC_2027_JAN_SCENARIO',ownerScopeReference:'QA VERIFIED OWNER VOICE SOURCE SCOPE',ownerScopeProofSha256:createHash('sha256').update('QA synthetic voice scope proof').digest('hex'),operatorReviewType:'EXACT_PUBLIC_DTO_SOURCE_REVIEW',operatorReviewReference:'QA EXACT OPERATOR DTO REVIEW',sourceReviewReference:'QA VERIFIED OFFICIAL KAS/NBP SOURCE REVIEW',sourceReviewSha256:createHash('sha256').update('QA synthetic exact source review').digest('hex'),payloadSha256:h};
 const ph=await qsha(proof),sourceBefore=await q(db,'select count(*)::int n from portal_private.formula_price_publications_v1'),markerBefore=await marker(db);
 const worker=async(x=p,d=h,a=proof,ah=ph,confirm=true)=>q(db,'select portal_private.lpg_market_reference_publish_worker_v1($1::jsonb,$2,$3::jsonb,$4,$5) revision',[JSON.stringify(x),d,JSON.stringify(a),ah,confirm]).then(x=>Number(x[0].revision));
 const ownerPath=async(x=p)=>q(db,'select portal_private.lpg_market_reference_publish_v1($1::jsonb,$2,$3,$4,true,$5,$6,$7) revision',[JSON.stringify(x),await qsha(x),'QA EXACT OWNER SESSION APPROVAL','QA SOURCE REVIEW',owner,auth,sid]).then(x=>Number(x[0].revision));
 assert.deepEqual((await q(db,'select current_user::text a,session_user::text b'))[0],{a:'postgres',b:'postgres'});
 await q(db,'update auth.sessions set not_after=now()-interval \'1 second\' where id=$1',[sid]);await assert.rejects(ownerPath(),/OWNER_REQUIRED/);
 for(const a of [{...proof,approvedScope:'RECURRING'},{...proof,ownerApprovalType:'OWNER_APPROVED_NUMERIC_SHA'},{...proof,ownerScopeProofSha256:'not-sha'},{...proof,operatorReviewReference:''},{...proof,sourceReviewReference:' QA '},{...proof,payloadSha256:'0'.repeat(64)},{...proof,ownerSessionId:sid},{...proof,privateUplift:20}])await assert.rejects(worker(p,h,a,await qsha(a)),/INVALID_LPG_WORKER_SCOPE_APPROVAL/);
 await assert.rejects(worker(p,h,proof,'0'.repeat(64)),/INVALID_LPG_WORKER_SCOPE_APPROVAL/);await assert.rejects(worker(p,'0'.repeat(64)),/INVALID_LPG_WORKER_SCOPE_APPROVAL/);await assert.rejects(worker(p,h,proof,ph,false),/INVALID_LPG_WORKER_SCOPE_APPROVAL/);
 const revised=structuredClone(p);revised.retrievedOn='2027-01-02';const rh=await qsha(revised),rp={...proof,payloadSha256:rh};await assert.rejects(worker(revised,rh,rp,await qsha(rp)),/INVALID_LPG_WORKER_SCOPE_APPROVAL/);
 for(const role of ['anon','authenticated','service_role']){await db.exec('set role '+role);await assert.rejects(worker(),/permission denied/);await db.exec('reset role');}
 // Only in isolated QA, grant EXECUTE to demonstrate explicit invoker identity
 // guard still rejects a non-postgres current role even with accidental grant.
 await db.exec('create role qa_worker;grant usage on schema portal_private to qa_worker;grant execute on function portal_private.lpg_market_reference_publish_worker_v1(jsonb,text,jsonb,text,boolean) to qa_worker;set role qa_worker');await assert.rejects(worker(),/TRUSTED_POSTGRES_WORKER_REQUIRED/);await db.exec('reset role');
 await assert.rejects(worker(),/LPG_REFERENCE_EVENT_NOT_READY/);assert.equal((await q(db,'select count(*)::int n from portal_private.lpg_market_reference_publications_v1'))[0].n,0);
 // Apply the exact composite production DDL to the isolated database. A
 // missing trigger must roll back, then the real shared trigger fires once
 // for both publication authorities.
 await db.exec(file('supabase/migrations/20270101015500_lpg_reference_event_marker_v1.sql'));
 await db.exec('alter table portal_private.lpg_market_reference_publications_v1 disable trigger lpg_reference_publication_signal_v1');
 await assert.rejects(worker(),/LPG_REFERENCE_EVENT_NOT_READY/);assert.equal((await q(db,'select count(*)::int n from portal_private.lpg_market_reference_publications_v1'))[0].n,0);
 await db.exec('alter table portal_private.lpg_market_reference_publications_v1 enable trigger lpg_reference_publication_signal_v1');
 const rev=await worker();assert.ok(rev>0);assert.equal(await worker(),rev);
 const m=(await q(db,"select version::int n from public.rona_admin_operations_invalidation_v1 where domain='LPG_REFERENCE_PUBLICATIONS'"))[0].n;assert.equal(m,2);assert.deepEqual((await marker(db)).filter(x=>x.domain!=='LPG_REFERENCE_PUBLICATIONS'),markerBefore);
 const row=(await q(db,'select publication_authority,actor_database_role,actor_database_session_role,actor_portal_user_id,actor_auth_user_id,actor_session_id,worker_approval_sha256,worker_approval_proof,payload_sha256 from portal_private.lpg_market_reference_publications_v1'))[0];
 assert.deepEqual(row,{publication_authority:'TRUSTED_POSTGRES_VOICE_SCOPE',actor_database_role:'postgres',actor_database_session_role:'postgres',actor_portal_user_id:null,actor_auth_user_id:null,actor_session_id:null,worker_approval_sha256:ph,worker_approval_proof:proof,payload_sha256:h});
 const changed={...proof,operatorReviewReference:'QA OTHER OPERATOR REVIEW'};await assert.rejects(worker(p,h,changed,await qsha(changed)),/LPG_WORKER_INITIAL_SCOPE_ALREADY_USED/);await assert.rejects(ownerPath(),/OWNER_REQUIRED/);
 assert.deepEqual(await q(db,'select count(*)::int n from portal_private.formula_price_publications_v1'),sourceBefore);assert.deepEqual((await q(db,'select portal_private.lpg_market_reference_current_v1() j'))[0].j,p);
 await q(db,'update auth.sessions set not_after=now()+interval \'1 day\' where id=$1',[sid]);const r2=await ownerPath(revised);assert.ok(r2>rev);assert.equal((await q(db,"select version::int n from public.rona_admin_operations_invalidation_v1 where domain='LPG_REFERENCE_PUBLICATIONS'"))[0].n,3);
 await assert.rejects(worker(),/LPG_WORKER_INITIAL_SCOPE_ALREADY_USED/);const current=(await q(db,'select publication_authority,actor_portal_user_id,actor_auth_user_id,actor_session_id,worker_approval_proof from portal_private.lpg_market_reference_publications_v1 order by publication_revision desc limit 1'))[0];assert.deepEqual(current,{publication_authority:'OWNER_PORTAL_SESSION',actor_portal_user_id:owner,actor_auth_user_id:auth,actor_session_id:sid,worker_approval_proof:null});
 }finally{await db.close();}});

test('unmounted LPG adapter requires dedicated marked control, real scoped event refresh and unchanged fingerprint',async()=>{
 const ctx={module:{exports:{}},AbortController,Intl};vm.runInNewContext(file('portal-src/ecosystem-v2/assets/lpg-reference-view.js'),ctx);const view=ctx.module.exports;
 const fakeButton=marked=>({hidden:false,disabled:false,onclick:null,attributes:new Map(marked?[['data-lpg-reference-toggle','true']]:[]),getAttribute(k){return this.attributes.get(k)||null},setAttribute(k,v){this.attributes.set(k,v)}});
 const native=fakeButton(false),dedicated=fakeButton(true),nativeAction=()=>true;native.onclick=nativeAction;
 const plot={isConnected:true},C={querySelector:s=>s==='.plot'?plot:null};let selectedControl=native,scopeToken='QA_AGENT_A',reads=0,updates=[];const first=referenceFixture(),later={...first,retrievedOn:'2027-01-02'};let response=first,referenceVersion=1;
 const adapter=view.create({D:{},C,locale:'ru',scope:()=>scopeToken,getToggle:()=>selectedControl,read:async()=>{reads++;return {payload:response,version:referenceVersion};},restore:()=>{},clearNative:()=>{},onReference:r=>updates.push(r)});const row={product:'СУГ (СПБТ)',id:'QA row'};
 const settle=()=>new Promise(r=>setTimeout(r,0));adapter.attach(row);await settle();assert.equal(reads,0);assert.equal(native.onclick,nativeAction);assert.equal(native.disabled,false);
 selectedControl=dedicated;adapter.attach(row);await settle();assert.equal(reads,1);assert.equal(dedicated.hidden,false);assert.equal(dedicated.disabled,false);assert.equal(typeof dedicated.onclick,'function');assert.equal(native.onclick,nativeAction);assert.equal(updates.length,1);assert.equal(updates[0].changed,false);
 adapter.attach(row);await settle();assert.equal(reads,1);adapter.invalidate({refresh:false});await settle();assert.equal(reads,1);assert.equal(dedicated.hidden,true);
 response=later;referenceVersion++;adapter.attach(row);await settle();assert.equal(reads,2);assert.equal(updates.length,2);assert.equal(updates[1].changed,true);assert.notEqual(updates[0].fingerprint,updates[1].fingerprint);
 adapter.invalidate({refresh:true});await settle();assert.equal(reads,3);assert.equal(updates[2].changed,false);assert.equal(native.onclick,nativeAction);
 scopeToken='QA_AGENT_B';adapter.attach(row);await settle();assert.equal(reads,4);assert.equal(updates[3].changed,false);adapter.leave();assert.equal(dedicated.hidden,true);assert.equal(native.onclick,nativeAction);
});

test('dedicated LPG consumer binds the existing native chart and restores native official price',async()=>{
 const ctx={module:{exports:{}},AbortController,Intl};vm.runInNewContext(file('portal-src/ecosystem-v2/assets/lpg-reference-view.js'),ctx);const view=ctx.module.exports;
 class E{constructor(tag){this.tagName=tag;this.children=[];this.attrs=new Map();this.style={};this.dataset={};this.hidden=false;this.disabled=false;this.isConnected=true;this.parent=null;this.map={};this.all={};this.textContent='';}setAttribute(k,v){this.attrs.set(k,String(v));}getAttribute(k){return this.attrs.get(k)||null;}append(...xs){for(const x of xs){if(x&&typeof x==='object'){x.parent=this;this.children.push(x);}}}replaceChildren(...xs){this.children=[];this.append(...xs);}remove(){this.isConnected=false;if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);}querySelector(k){return this.map[k]||this.children.find(x=>x.tagName===k)||null;}querySelectorAll(k){return this.all[k]||[];}getBoundingClientRect(){return {width:380,height:190};}}
 const D={createElement:t=>new E(t),createElementNS:(ns,t)=>new E(t),createTextNode:t=>{const n=new E('#text');n.textContent=t;return n;}};
 const C=new E('root'),head=new E('head'),tick=new E('tick'),heading=new E('h2'),sub=new E('span'),last=new E('last'),dl=new E('dl'),dt1=new E('dt'),dt2=new E('dt'),dd1=new E('dd'),dd2=new E('dd'),cmp=new E('cmp'),plot=new E('plot'),avg=new E('avg'),dedicated=new E('button'),native=new E('button'),period=new E('button'),period3=new E('button'),period6=new E('button'),kind=new E('button'),line=new E('button');const nativeAction=()=>true;native.onclick=nativeAction;
 C.map={'.thead':head,'.cmp':cmp,'.plot':plot};head.map={'.tick':tick,'.last':last,'dl':dl};tick.map={'h2':heading,'span':sub};dl.all={'dt':[dt1,dt2],'dd':[dd1,dd2]};head.all={'.seg button':[period,period3,period6]};cmp.map={'.avg':avg};cmp.all={'.seg:last-child button':[kind,line]};dedicated.setAttribute('data-lpg-reference-toggle','true');
 const nativeValue=()=>{heading.textContent='QA native LPG';sub.textContent='QA original selling offer';last.textContent='731.125';period.disabled=false;kind.disabled=false;};nativeValue();
 let reads=0,clears=0,restores=0,updates=[],bindings=[],scope='QA_CLIENT_CONTRACT_A',payload=referenceFixture(),unavailable=0,referenceVersion=1;const row={product:'СУГ (СПБТ)',id:'QA',fixedPrice:'731.125'};
 const selectReference=(p,span,t)=>{bindings.push({p,span,t});return true;};const adapter=view.create({D,C,locale:'ru',selectReference,scope:()=>scope,getToggle:()=>dedicated,read:async()=>{reads++;return {payload,version:referenceVersion};},restore:()=>{restores++;nativeValue();},clearNative:()=>clears++,onReference:r=>updates.push(r),onUnavailable:()=>unavailable++});const settle=()=>new Promise(r=>setTimeout(r,0));
 adapter.attach(row);await settle();assert.equal(reads,1);assert.equal(dedicated.hidden,false);assert.equal(native.onclick,nativeAction);dedicated.onclick();assert.equal(adapter.active(),true);assert.equal(clears,1);assert.equal(heading.textContent,'СУГ (СПБТ)');assert.equal(sub.textContent,'Польша · ориентир KAS');assert.equal(plot.children.length,0);assert.equal(plot.dataset.lpgReference,'true');
 assert.equal(bindings.at(-1).p.observations.length,12);assert.equal(bindings.at(-1).p.forecast.type,'FORECAST_SCENARIO');assert.equal(bindings.at(-1).span,6);assert.equal(kind.disabled,true);assert.equal(line.disabled,false);for(const [button,span] of [[period,1],[period3,3],[period6,6]]){button.onclick({stopPropagation(){}});assert.equal(bindings.at(-1).span,span);assert.equal(plot.dataset.lpgPeriod,String(span));}assert.equal(native.onclick,nativeAction);
 payload={...payload,retrievedOn:'2027-01-02'};referenceVersion++;adapter.invalidate({preserveMode:true,refresh:true});await settle();assert.equal(reads,2);assert.equal(adapter.active(),true);assert.equal(plot.children.length,0);assert.equal(plot.dataset.lpgReference,'true');assert.equal(updates.at(-1).changed,true);
 dedicated.onclick();assert.equal(adapter.active(),false);assert.equal(plot.children.length,0);assert.equal(last.textContent,'731.125');assert.equal(period.disabled,false);assert.equal(kind.disabled,false);assert.equal(native.onclick,nativeAction);
 adapter.leave();payload={...payload,retrievedOn:'2027-01-03'};referenceVersion++;adapter.invalidate({refresh:false});await settle();assert.equal(reads,2);adapter.resume();adapter.resume();await settle();assert.equal(reads,3);assert.equal(updates.at(-1).changed,true);assert.equal(plot.children.length,0);
 scope='QA_CLIENT_CONTRACT_B';adapter.attach(row);await settle();assert.equal(reads,4);assert.equal(updates.at(-1).changed,false);payload=null;adapter.invalidate({refresh:true});await settle();assert.equal(unavailable,1);assert.equal(adapter.hasBaseline(),false);assert.equal(dedicated.hidden,true);assert.equal(native.onclick,nativeAction);
 // Approved SUG UX: valid independent source defaults to the labelled chart;
 // actual published offer remains in its original native view, directly
 // accessible with the dedicated toggle. A missing source never invents history.
 adapter.reset();payload=referenceFixture();scope='QA_CLIENT_CONTRACT_C';nativeValue();const automatic=view.create({D,C,locale:'ru',selectReference,scope:()=>scope,autoReference:true,getToggle:()=>dedicated,read:async()=>{reads++;return {payload,version:referenceVersion};},restore:nativeValue,clearNative:()=>{},onReference:()=>{}});
 automatic.attach(row);await settle();assert.equal(automatic.active(),true);assert.equal(dedicated.textContent,'Действующая цена RONA');assert.equal(sub.textContent,'Польша · ориентир KAS');dedicated.onclick();assert.equal(automatic.active(),false);assert.equal(last.textContent,'731.125');
 payload={...payload,retrievedOn:'2027-01-02'};referenceVersion++;automatic.invalidate({preserveMode:true,refresh:true});await settle();assert.equal(automatic.active(),false,'manual actual-price choice must survive new source event');assert.equal(last.textContent,'731.125');
 automatic.attach({product:'ECO-93',id:'QA OTHER'});assert.equal(automatic.active(),false);assert.equal(dedicated.hidden,true);automatic.attach({...row,id:'QA SUG SECOND'});assert.equal(automatic.active(),true);
 automatic.reset();nativeValue();payload=null;scope='QA_CLIENT_CONTRACT_D';automatic.attach(row);await settle();assert.equal(automatic.active(),false);assert.equal(last.textContent,'731.125');assert.equal(dedicated.hidden,true);payload=referenceFixture();automatic.invalidate({preserveMode:true,refresh:true});await settle();assert.equal(automatic.active(),true,'first actual published source can enable default chart after initial absence');
 // A resume probe and marker for its included version must be one GET.
 // A genuinely newer marker during flight must cause exactly one followup.
 automatic.reset();scope='QA_CLIENT_CONTRACT_E';payload=referenceFixture();referenceVersion=1;let release=null,delayRead=false,oldAbort=false;
 const coalesced=view.create({D,C,autoReference:true,locale:'ru',selectReference,scope:()=>scope,getToggle:()=>dedicated,read:async signal=>{reads++;const reply={payload,version:referenceVersion};if(delayRead){delayRead=false;signal.addEventListener('abort',()=>{oldAbort=true;});return new Promise(r=>release=r);}return reply;},restore:nativeValue,clearNative:()=>{}});
 const baseReads=reads;coalesced.joined();coalesced.attach(row);await settle();assert.equal(reads,baseReads+1);
 coalesced.leave();coalesced.invalidate({refresh:false});referenceVersion=2;delayRead=true;coalesced.resume();coalesced.attach(row);coalesced.hint(2);coalesced.hint(2);assert.equal(reads,baseReads+2);assert.equal(oldAbort,false);release({payload,version:2});await settle();assert.equal(reads,baseReads+2);assert.equal(coalesced.active(),true);coalesced.hint(2);await settle();assert.equal(reads,baseReads+2);
 delayRead=true;referenceVersion=3;coalesced.hint(3);assert.equal(reads,baseReads+3);payload={...payload,retrievedOn:'2027-01-03'};referenceVersion=4;coalesced.hint(4);coalesced.hint(4);assert.equal(oldAbort,false);release({payload:referenceFixture(),version:3});await settle();assert.equal(reads,baseReads+4);assert.equal(coalesced.active(),true);coalesced.hint(3);coalesced.hint(4);await settle();assert.equal(reads,baseReads+4);
 D.visibilityState='hidden';referenceVersion=5;coalesced.hint(5,{refresh:false});assert.equal(reads,baseReads+4);D.visibilityState='visible';coalesced.resume();await settle();assert.equal(reads,baseReads+5);assert.equal(coalesced.active(),true);
 delayRead=true;referenceVersion=6;coalesced.hint(6);assert.equal(reads,baseReads+6);scope='QA_CLIENT_CONTRACT_F';coalesced.attach(row);await settle();assert.equal(oldAbort,true);assert.equal(reads,baseReads+7);release({payload:referenceFixture(),version:6});await settle();assert.equal(reads,baseReads+7);assert.equal(coalesced.active(),true);
 // A completed HTTP read before the subscription ACK cannot discharge the
 // gap. A newer source without any delivered notice must be fetched once.
 const gapBase=reads;coalesced.disconnected();coalesced.invalidate({preserveMode:true,refresh:true});await settle();assert.equal(reads,gapBase+1);
 payload={...payload,retrievedOn:'2027-01-04'};referenceVersion=7;coalesced.joined();coalesced.joined();coalesced.hint(7);await settle();assert.equal(reads,gapBase+2);assert.equal(coalesced.active(),true);
 // If no HTTP ran before ACK, resume needs only one read, not two.
 coalesced.disconnected();coalesced.leave();coalesced.invalidate({refresh:false});coalesced.joined();await settle();assert.equal(reads,gapBase+3);
 // Scope reset drops the gap and old flight. A late old-scope response can
 // never replace the new role/contract's authoritative result.
 coalesced.attach(row);delayRead=true;oldAbort=false;coalesced.disconnected();coalesced.invalidate({preserveMode:true,refresh:true});assert.equal(reads,gapBase+4);const late=release;scope='QA_CLIENT_CONTRACT_G';coalesced.attach(row);await settle();assert.equal(oldAbort,true);assert.equal(reads,gapBase+5);coalesced.joined();late({payload:referenceFixture(),version:6});await settle();assert.equal(reads,gapBase+6);assert.equal(coalesced.active(),true);
 // Initial ACK may precede or follow first scope/HTTP. Scope reset clears
 // the old obligation; the new authorized scope tracks its own pre-ACK read.
 const initial=view.create({D,C,locale:'ru',scope:()=>scope,getToggle:()=>dedicated,read:async()=>{reads++;return {payload,version:referenceVersion};},restore:nativeValue,clearNative:()=>{}});
 const start=reads;initial.joined();initial.attach(row);await settle();initial.joined();await settle();assert.equal(reads,start+1);
 initial.disconnected();initial.reset();scope='QA_INITIAL_NEW';initial.attach(row);await settle();assert.equal(reads,start+2);initial.joined();await settle();assert.equal(reads,start+3);
 initial.disconnected();initial.reset();initial.joined();scope='QA_INITIAL_AFTER_ACK';initial.attach(row);await settle();assert.equal(reads,start+4);initial.joined();await settle();assert.equal(reads,start+4);
 const cold=view.create({D,C,locale:'ru',scope:()=>scope,getToggle:()=>dedicated,read:async()=>{reads++;return {payload,version:referenceVersion};},restore:nativeValue,clearNative:()=>{}});
 cold.attach(row);await settle();assert.equal(reads,start+5);cold.joined();await settle();assert.equal(reads,start+6);cold.joined();await settle();assert.equal(reads,start+6);
 // A temporary null authority during the reconnect ACK must preserve the
 // same exact scope's gap until authorized again, not leak across scopes.
 const same=scope;cold.disconnected();scope=null;cold.joined();await settle();assert.equal(reads,start+6);scope=same;cold.attach(row);await settle();assert.equal(reads,start+7);cold.attach(row);await settle();assert.equal(reads,start+7);



});

test('all three Prices consumers mount dedicated reference using exact source route and existing socket only',()=>{
 for(const role of ['admin','client','agent']){const shell=file('portal-src/ecosystem-v2/'+role+'.html'),source=file('portal-src/ecosystem-v2/assets/'+(role==='admin'?'ecosystem-stage.js':role+'-canonical-live.js'));assert.match(shell,/lpg-reference-view\.js\?v=[0-9a-f]{16}/);assert.match(shell,/lpg-reference-view\.css\?v=[0-9a-f]{16}/);assert.match(source,/RONA_LPG_REFERENCE\?\.create/);assert.match(source,/autoReference:true/);assert.match(source,/getToggle:\(\)=>C\.querySelector\('\[data-lpg-reference-toggle="true"\]'\)/);assert.match(source,/lpgReference:true/);assert.match(source,/domain==='LPG_REFERENCE_PUBLICATIONS'/);assert.match(source,/observe\('LPG_REFERENCE_PUBLICATIONS',scope,fingerprint\)/);assert.match(source,/clear\('LPG_REFERENCE_PUBLICATIONS'\)/);assert.match(source,/\?\.attach\(/);assert.match(source,/\?\.leave\(\)/);assert.match(source,/selectReference:\(payload,span,words,kind\)=>/);
  if(role==='admin'){assert.match(source,/fetch\('\/portal\/admin-authority\/prices\/lpg-market-reference'/);assert.match(source,/drawAdminPriceHall\(now\)/);}else{assert.match(source,new RegExp(role+"PriceRead\\('lpg-market-reference',signal\\)"));assert.match(source,/impTab/);assert.match(source,/RONA_PRICES_DESIGN_V1\?\.draw/);}}
 const shell=file('portal-src/ecosystem-v2/assets/published-price-view.js');assert.equal((shell.match(/data-lpg-reference-toggle="true"/g)||[]).length,1);assert.match(shell,/data-published-price="row:/);assert.match(file('portal-src/ecosystem-v2/assets/published-price-chart.js'),/hideDecorations/);
 const stage=file('scripts/build-ecosystem-v2-stage.mjs');assert.match(stage,/'lpg-reference-view.js','lpg-reference-view.css'/);assert.doesNotMatch(file('portal-src/ecosystem-v2/assets/lpg-reference-view.js'),/createElementNS|lpg-reference-chart/);assert.match(file('portal-src/ecosystem-v2/assets/published-price-chart.js'),/goldThread=isReference&&!model\.referenceThread\?null/);assert.match(file('portal-src/ecosystem-v2/assets/published-price-chart.js'),/referenceThread:valid.source==='RONA_LPG_MARKET_REFERENCE_V3'/);
});

// The production role and owner endpoint guards must accept the exact V2 DTO
// from the actual immutable SQL ledger, not just mocked browser responses.
test('daily derived V2 and V3 traverse real scoped client, agent and admin reader routes without leaking raw data',async()=>{const db=await setup();try{
 await db.exec(file('supabase/migrations/20270101015500_lpg_reference_event_marker_v1.sql'));
 await db.exec(file('supabase/migrations/20270101151628_lpg_derived_daily_reference_v2.sql'));
 const sha=async x=>(await q(db,"select encode(sha256(convert_to(($1::jsonb)::text,'UTF8')),'hex') h",[JSON.stringify(x)]))[0].h;
 const old=referenceFixture(),prior=await sha(old);await q(db,'select portal_private.lpg_market_reference_publish_v1($1::jsonb,$2,$3,$4,true,$5,$6,$7)',[JSON.stringify(old),prior,'QA OWNER','QA SOURCE',owner,auth,sid]);
 const dto={source:'RONA_LPG_MARKET_REFERENCE_V2',status:'PUBLISHED_DERIVED_REFERENCE',method:'PL_ORLEN_MIX_PLOCK_EXPERT_NETBACK_MOZYR_DAP_KIRGILI_V1',unit:'USD/t',basis:'DAP ст. Киргили',retrievedOn:'2027-01-01',asOf:'2027-01-01',observations:Array.from({length:366},(_,i)=>({date:new Date(Date.UTC(2026,0,i+1)).toISOString().slice(0,10),valueUsdTCents:83000+i*41+(i%11)*101,type:'DAILY_CALCULATED_REFERENCE'}))};
 const hash=await sha(dto),proof={contract:'RONA_LPG_WORKER_SCOPE_APPROVAL_V1',ownerApprovalType:'VERIFIED_OWNER_VOICE_SOURCE_SCOPE',approvedScope:'ONE_DERIVED_ORLEN_MIX_PLOCK_MOZYR_DAP_KIRGILI_DAILY_2026_2027_01_01',ownerScopeReference:'QA SYNTHETIC OWNER SCOPE',ownerScopeProofSha256:createHash('sha256').update('QA scope').digest('hex'),operatorReviewType:'EXACT_DERIVED_DTO_SOURCE_NETBACK_REVIEW',operatorReviewReference:'QA EXACT SYNTHETIC REVIEW',sourceReviewReference:'QA SOURCE',sourceReviewSha256:createHash('sha256').update('QA source').digest('hex'),payloadSha256:hash,priorPayloadSha256:prior};
 await q(db,'select portal_private.lpg_market_reference_publish_derived_worker_v2($1::jsonb,$2,$3::jsonb,$4,true)',[JSON.stringify(dto),hash,JSON.stringify(proof),await sha(proof)]);
 await scopes(db);const sql=(parts,...args)=>q(db,parts.reduce((s,p,i)=>s+(i?'$'+i:'')+p,''),args),c={roles:['CLIENT'],user:owner},a={roles:['AGENT'],user:owner};
 assert.deepEqual(await readClientPublishedPriceAssets(sql,c,'QA-B','QC-B','LPG_REFERENCE'),{payload:dto,referenceVersion:3});assert.equal(await readClientPublishedPriceAssets(sql,c,'QA-A','QC-A','LPG_REFERENCE'),null);assert.equal(await readClientPublishedPriceAssets(sql,c,'QA-B','QC-A','LPG_REFERENCE'),null);assert.equal(await readClientPublishedPriceAssets(sql,{...c,impersonation:{effectiveRole:'CLIENT',subjectMode:'PORTAL_USER',targetClientKey:contextA}},'QA-B','QC-B','LPG_REFERENCE'),null);
 assert.equal(await readAgentPublishedPriceAssets(sql,a,'LPG_REFERENCE'),null);await db.exec('update portal_private.qa_agent set suspended=false');assert.deepEqual(await readAgentPublishedPriceAssets(sql,a,'LPG_REFERENCE'),{payload:dto,referenceVersion:3});assert.equal(await readAgentPublishedPriceAssets(sql,{...a,impersonation:{effectiveRole:'AGENT',subjectMode:'PORTAL_USER',targetAgentPersonKey:contextB}},'LPG_REFERENCE'),null);
 const portal=file('supabase/functions/rona-portal-api/index.ts'),start=portal.indexOf("if(['/v1/client/published-prices-monitor'"),end=portal.indexOf('if(route==="/v1/client/published-prices"',start);
 const edge=vm.runInNewContext('(async(req,c,route,sql)=>{const url=new URL(req.url),origin=null,headers=()=>({}),reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json"}});'+portal.slice(start,end)+'})',{Response,URL,readClientPublishedPriceAssets,readAgentPublishedPriceAssets,publishedPassportResponse});
 let path='/v1/client/lpg-market-reference',req=new Request('https://qa.invalid'+path+'?clientId=QA-B&contractId=QC-B');let res=await edge(req,c,path,sql);assert.equal(res.status,200);assert.deepEqual(await res.json(),{ok:true,data:dto,referenceVersion:3});
 path='/v1/agent/lpg-market-reference';req=new Request('https://qa.invalid'+path);res=await edge(req,a,path,sql);assert.equal(res.status,200);assert.deepEqual(await res.json(),{ok:true,data:dto,referenceVersion:3});assert.equal((await edge(req,c,path,sql)).status,403);
 const admin=file('supabase/functions/rona-admin-control-plane/index.ts'),i=admin.indexOf('if(path==="/prices/lpg-market-reference")'),j=admin.indexOf('if(path==="/prices/versions")',i);assert.ok(i>=0&&j>i);
 const adminEdge=vm.runInNewContext('(async(req,ctx,sql)=>{const path="/prices/lpg-market-reference",send=(status,body)=>new Response(JSON.stringify(body),{status});'+admin.slice(i,j)+'})',{Response,URL,validLpgReferenceDto});const ctx={email:'office_kg@ronaoil.com',portalIdentity:'OWNER_ADMIN',user:owner,auth,sid};
 const ownerReq=new Request('https://qa.invalid/prices/lpg-market-reference');res=await adminEdge(ownerReq,ctx,sql);assert.equal(res.status,200);assert.deepEqual(await res.json(),{ok:true,data:dto,referenceVersion:3});assert.equal((await adminEdge(ownerReq,{...ctx,portalIdentity:'OTHER'},sql)).status,403);assert.equal((await adminEdge(new Request(ownerReq.url+'?x=1'),ctx,sql)).status,400);assert.equal((await adminEdge(new Request(ownerReq.url,{method:'POST'}),ctx,sql)).status,405);
 const invalid={...dto,rawSourcePrice:123};assert.equal(validLpgReferenceDto(invalid),false);assert.equal(await readClientPublishedPriceAssets(async()=>[{client_id:'QA-B',contract_id:'QC-B',data:invalid,reference_version:3}],c,'QA-B','QC-B','LPG_REFERENCE'),null);assert.equal(await readAgentPublishedPriceAssets(async()=>[{agent_person_id:'QA-AGENT',data:invalid,reference_version:3}],a,'LPG_REFERENCE'),null);assert.equal((await adminEdge(ownerReq,ctx,async()=>[{allowed:true,data:invalid,reference_version:3}])).status,404);
 await db.exec(file('supabase/migrations/20270101190000_lpg_platts_derived_reference_v3.sql'));
 const projected=plattsReferenceFixture(),h3=await sha(projected),pr3={...proof,approvedScope:'ONE_DERIVED_PLATTS_PROPANE_CIF_NWE_M1_MOZYR_DAP_KIRGILI_DAILY_2026_2027_01_01',operatorReviewType:'EXACT_PLATTS_DERIVED_DTO_SOURCE_NETBACK_REVIEW',payloadSha256:h3,priorPayloadSha256:hash,priorPublicationRevision:'2'};
 const before=await q(db,'select count(*)::int n from portal_private.formula_price_publications_v1');
 await q(db,'select portal_private.lpg_market_reference_publish_platts_worker_v3($1::jsonb,$2,$3::jsonb,$4,true)',[JSON.stringify(projected),h3,JSON.stringify(pr3),await sha(pr3)]);
 assert.deepEqual(await q(db,'select count(*)::int n from portal_private.formula_price_publications_v1'),before);
 const wanted={ok:true,data:projected,referenceVersion:4};
 path='/v1/client/lpg-market-reference';req=new Request('https://qa.invalid'+path+'?clientId=QA-B&contractId=QC-B');res=await edge(req,c,path,sql);assert.equal(res.status,200);assert.deepEqual(await res.json(),wanted);
 assert.equal(await readClientPublishedPriceAssets(sql,c,'QA-A','QC-A','LPG_REFERENCE'),null);assert.equal(await readClientPublishedPriceAssets(sql,c,'QA-B','QC-A','LPG_REFERENCE'),null);
 path='/v1/agent/lpg-market-reference';req=new Request('https://qa.invalid'+path);res=await edge(req,a,path,sql);assert.equal(res.status,200);assert.deepEqual(await res.json(),wanted);assert.equal((await edge(req,c,path,sql)).status,403);
 assert.equal(await readAgentPublishedPriceAssets(sql,{...a,impersonation:{effectiveRole:'AGENT',subjectMode:'PORTAL_USER',targetAgentPersonKey:contextB}},'LPG_REFERENCE'),null);
 await db.exec('update portal_private.qa_agent set suspended=true');assert.equal(await readAgentPublishedPriceAssets(sql,a,'LPG_REFERENCE'),null);
 res=await adminEdge(ownerReq,ctx,sql);assert.equal(res.status,200);assert.deepEqual(await res.json(),wanted);
 const forged=structuredClone(projected);forged.observations.at(-1).valueUsdTCents++;
 assert.equal(await readClientPublishedPriceAssets(async()=>[{client_id:'QA-B',contract_id:'QC-B',data:forged,reference_version:4}],c,'QA-B','QC-B','LPG_REFERENCE'),null);assert.equal(await readAgentPublishedPriceAssets(async()=>[{agent_person_id:'QA-AGENT',data:forged,reference_version:4}],a,'LPG_REFERENCE'),null);assert.equal((await adminEdge(ownerReq,ctx,async()=>[{allowed:true,data:forged,reference_version:4}])).status,404);

 }finally{await db.close();}});
