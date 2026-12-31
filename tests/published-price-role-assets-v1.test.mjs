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
 `);await db.exec(file('supabase/migrations/20261230223000_admin_formula_price_passport_v1.sql'));await db.exec(file('supabase/migrations/20261230231500_published_price_role_assets_v1.sql'));await db.exec(file('supabase/migrations/20261231094318_published_price_role_assets_exact_filename_v1.sql'));return db;}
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
