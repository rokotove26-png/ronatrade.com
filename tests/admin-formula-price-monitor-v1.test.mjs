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
test('private confirmed physical benchmark only, exact decimal premium, duplicate dates collapsed and conflicting dates excluded; fixed level has no history',async()=>{
 const db=await setup();try{
 await db.exec(`
 create table portal_private.market_intelligence_source_documents(source_doc_id text primary key,source_family text,data_status text,source_date date);
 create table portal_private.market_intelligence_facts(source_doc_id text,as_of_date date,publication_date date,product text,market_family text,index_name text,basis text,value_type text,currency text,unit text,data_status text,quality_status text,assessment_value numeric);
 insert into portal_private.market_intelligence_source_documents values ('qa-p','PLATTS','CONFIRMED',current_date-2),('qa-i','RONA_INTERNAL','CONFIRMED',current_date-2),('qa-bad','PLATTS','INDICATIVE',current_date-2);
 `);
 await db.exec(file('supabase/migrations/20261230213000_admin_formula_price_monitor_v1.sql'));
 const p=fixture(),formula=await create(db,{...p,formula:{...p.formula,indexCode:'AAWZA00'}});
 const fixed=await create(db,{...p,formula:null,fixedPrice:'555.123456'},other);
 const unsupported=await create(db,p,'ffffffff-ffff-4fff-8fff-ffffffffffff');
 const add=async(doc,days,val,opts={})=>q(db,`insert into portal_private.market_intelligence_facts values($1,current_date-$2::int,current_date-$2::int,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,[doc,days,opts.product||'QA-A',opts.family||'GASOLINE',opts.index||'Gasoline Prem Unleaded 10 ppm',opts.basis||'FOB Med (Italy)',opts.type||'PHYSICAL',opts.currency||'USD',opts.unit||'USD/т',opts.status||'CONFIRMED',opts.quality||'CONFIRMED',val]);
 await add('qa-p',2,'100.000001');await add('qa-p',2,'100.000001',{product:'QA-B'});
 await add('qa-p',1,'120.987654');await add('qa-p',3,'101.00');await add('qa-p',3,'102.00');
 await add('qa-i',4,'200');await add('qa-bad',5,'201');await add('qa-p',6,'202',{type:'FORWARD'});await add('qa-p',7,'203',{basis:'CIF Test'});await add('qa-p',8,'204',{index:'QA WRONG'});await add('qa-p',9,'205',{quality:'INDICATIVE'});await add('qa-p',10,'206',{unit:'USD/bbl'});await add('qa-p',-1,'207');await add('qa-p',250,'208');
 const read=(actor=owner,session=sid)=>q(db,'select portal_private.formula_price_monitor_v1($1,$2,$3) as j',[actor,auth,session]).then(r=>r[0].j);
 const data=await read();assert.equal(data.source,'FORMULA_DRAFT_MONITOR_V1');assert.equal(data.items.length,3);
 const m=data.monitors[formula.id];assert.equal(m.kind,'FORMULA_HISTORY');assert.equal(m.historicalSales,false);assert.equal(m.ohlc,false);assert.equal(m.points.length,2);
 assert.deepEqual(m.points.map(v=>[v.indexValue,v.value]),[['100.000001','123.456790'],['120.987654','144.444443']]);
 assert.equal(m.points[0].date<data.asOf,true);assert.deepEqual(data.monitors[fixed.id],{kind:'FIXED_LEVEL',currentValue:'555.123456',points:[]});
 assert.deepEqual(data.monitors[unsupported.id],{kind:'NO_INDEX',points:[]});
 assert.deepEqual(await read(),data);assert.equal((await list(db)).items.some(x=>x.monitors),false);
 await assert.rejects(read(other),/OWNER_REQUIRED/);for(const role of ['anon','authenticated','service_role']){await db.exec('set role '+role);await assert.rejects(read(),/permission denied/);await db.exec('reset role');}
 await db.exec("update auth.sessions set not_after=now()-interval '1 second'");await assert.rejects(read(),/OWNER_REQUIRED/);
 }finally{await db.close();}
});
test('existing same-origin gateway / monitor endpoint accepts owner GET only, no fallback or mutation',async()=>{
 const {onRequest:gateway}=await import('../functions/portal/admin-authority/[[path]].js');
 const path='/prices/formula-monitor',src=file('supabase/functions/rona-admin-control-plane/index.ts'),start=src.indexOf('    if(path==="/prices/formula-monitor"){'),end=src.indexOf('    if(path==="/prices/formula-drafts"){',start);
 assert.ok(start>=0&&end>start);
 const handler=vm.runInNewContext('(async(req,ctx,path,sql)=>{const send=(status,body)=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json","cache-control":"no-store"}});'+src.slice(start,end)+'})',{Response});
 const ctx={email:'office_kg@ronaoil.com',portalIdentity:'OWNER_ADMIN',user:owner,auth,sid};let role='ADMIN',identity=ctx,calls=0,broken=false;
 const request=(cookie='rona_portal_at=synthetic-admin',method='GET')=>new Request('https://ronaoil.com/portal/admin-authority'+path,{method,headers:{origin:'https://ronaoil.com',cookie},...(method==='POST'?{body:'{}'}:{})});
 const sql=(strings,...values)=>{calls++;assert.match(strings.join('?'),/formula_price_monitor_v1/);assert.deepEqual(Array.from(values),[owner,auth,sid]);if(broken)throw Error('SQL UNAVAILABLE');return [{data:{source:'FORMULA_DRAFT_MONITOR_V1',items:[],monitors:{},asOf:'2030-01-01'}}];};
 const original=globalThis.fetch;try{globalThis.fetch=async (url,init={})=>{if(String(url).endsWith('/session/me'))return new Response(JSON.stringify({ok:true,user:{roles:[role]}}),{status:200,headers:{'content-type':'application/json'}});assert.ok(String(url).endsWith('/rona-admin-control-plane'+path));return handler(new Request('https://synthetic.invalid'+path,init),identity,path,sql);};
 assert.equal((await gateway({request:request('')})).status,401);role='CLIENT';assert.equal((await gateway({request:request()})).status,403);role='AGENT';assert.equal((await gateway({request:request()})).status,403);role='ADMIN';identity={...ctx,portalIdentity:'ADMIN'};assert.equal((await gateway({request:request()})).status,403);identity=ctx;
 assert.equal((await gateway({request:request('rona_portal_at=synthetic-admin','POST')})).status,405);assert.equal(calls,0);
 let resp=await gateway({request:request()});assert.equal(resp.status,200);assert.equal(resp.headers.get('cache-control'),'no-store');broken=true;resp=await gateway({request:request()});assert.equal(resp.status,503);assert.equal(calls,2);
 }finally{globalThis.fetch=original;}
});
test('PRICES marker only on substantive exact visible draft/quote changes; no other domain or permissions altered',async()=>{
 const db=await setup();try{
 await db.exec(`
 create table public.rona_admin_operations_invalidation_v1(domain text primary key check(domain in ('OPERATIONS','DEALS','DOCUMENTS','FINANCE','RAIL','REGISTRY')),version bigint,updated_at timestamptz);
 insert into public.rona_admin_operations_invalidation_v1 values ('REGISTRY',9,now()),('OPERATIONS',10,now());
 alter table public.rona_admin_operations_invalidation_v1 enable row level security;
 create policy read_marker on public.rona_admin_operations_invalidation_v1 for select using(true);
 grant select on public.rona_admin_operations_invalidation_v1 to anon,authenticated;
 create table portal_private.market_intelligence_source_documents(source_doc_id text primary key,source_family text,data_status text,source_date date);
 create table portal_private.market_intelligence_facts(fact_id text primary key,source_doc_id text,as_of_date date,publication_date date,product text,market_family text,index_name text,basis text,value_type text,currency text,unit text,data_status text,quality_status text,assessment_value numeric);
 insert into portal_private.market_intelligence_source_documents values ('qa-p','PLATTS','CONFIRMED',current_date-2),('qa-i','RONA_INTERNAL','CONFIRMED',current_date-2);
 `);
 await db.exec(file('supabase/migrations/20261230213100_admin_formula_price_events_v1.sql'));
 const marker=()=>q(db,"select version from public.rona_admin_operations_invalidation_v1 where domain='PRICES'").then(r=>Number(r[0].version));
 const add=async(id,doc,days,val,opts={})=>q(db,`insert into portal_private.market_intelligence_facts values($1,$2,current_date-$3::int,current_date-$3::int,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,[id,doc,days,opts.product||'QA-A',opts.family||'GASOLINE',opts.index||'Gasoline Prem Unleaded 10 ppm',opts.basis||'FOB Med (Italy)',opts.type||'PHYSICAL',opts.currency||'USD',opts.unit||'USD/т',opts.status||'CONFIRMED',opts.quality||'CONFIRMED',val]);
 const p=fixture();let v=await marker();await add('qa-before','qa-p',2,'100.0');assert.equal(await marker(),v,'no applicable draft');
 const receipt=await create(db,{...p,formula:{...p.formula,indexCode:'AAWZA00'}});assert.equal(await marker(),++v);
 await db.exec("update portal_private.formula_price_drafts_v1 set payload=payload");assert.equal(await marker(),v);
 await add('qa-duplicate','qa-p',2,'100.0',{product:'QA-B'});assert.equal(await marker(),v);
 await add('qa-internal','qa-i',3,'123');await add('qa-forward','qa-p',4,'123',{type:'FORWARD'});assert.equal(await marker(),v);
 await add('qa-new','qa-p',3,'101.0');assert.equal(await marker(),++v);
 await db.exec("update portal_private.market_intelligence_facts set assessment_value=assessment_value where fact_id='qa-new'");assert.equal(await marker(),v);
 await db.exec("update portal_private.market_intelligence_facts set assessment_value=102.0 where fact_id='qa-new'");assert.equal(await marker(),++v);
 await add('qa-conflict','qa-p',3,'103.0');assert.equal(await marker(),++v,'conflict removes effective observation');
 await db.exec("delete from portal_private.market_intelligence_facts where fact_id='qa-conflict'");assert.equal(await marker(),++v,'resolved conflict restores observation');
 await db.exec("delete from portal_private.market_intelligence_facts where fact_id='qa-duplicate'");assert.equal(await marker(),v);
 await db.exec("update portal_private.market_intelligence_source_documents set data_status='INDICATIVE' where source_doc_id='qa-p'");assert.equal(await marker(),++v);
 await db.exec("update portal_private.market_intelligence_source_documents set data_status=data_status where source_doc_id='qa-p'");assert.equal(await marker(),v);
 await db.exec("delete from portal_private.formula_price_drafts_v1");assert.equal(await marker(),++v);
 const other=await q(db,"select domain,version from public.rona_admin_operations_invalidation_v1 where domain<>'PRICES' order by domain");assert.deepEqual(other.map(x=>[x.domain,Number(x.version)]),[['OPERATIONS',10],['REGISTRY',9]]);
 await db.exec('set role anon');assert.equal(await marker(),v);await assert.rejects(q(db,"update public.rona_admin_operations_invalidation_v1 set version=99 where domain='PRICES'"),/permission denied/);await db.exec('reset role');
 }finally{await db.close();}
});
test('technical websocket only sends PRICES event, no duplicate event, only active view, transport heartbeat not GET',async()=>{
 const {makePriceMonitorEvents}=await import('../portal-src/ecosystem-v2/assets/price-monitor-events.js');let visible=true,ws,joins=0,changes=0,heartbeats=[];
 const c=makePriceMonitorEvents({socketFactory:()=>ws={readyState:1,sent:[],send(x){this.sent.push(JSON.parse(x));},close(){this.closed=true;}},isVisible:()=>visible,joined:()=>joins++,changed:()=>changes++,interval:fn=>{heartbeats.push(fn);return 1},clearEvery:()=>{},later:()=>1,cancel:()=>{}});
 c.connect();ws.onopen();const join=ws.sent[0];assert.deepEqual(join.payload.config.postgres_changes.map(x=>x.filter),['domain=eq.PRICES','domain=eq.PRICE_PUBLICATIONS']);
 const message=(domain,version)=>ws.onmessage({data:JSON.stringify({topic:join.topic,event:'postgres_changes',payload:{data:{record:{domain,version}}}})});
 ws.onmessage({data:JSON.stringify({topic:join.topic,event:'phx_reply',ref:join.ref,payload:{status:'ok'}})});assert.equal(joins,1);
 message('REGISTRY',100);message('PRICES',2);message('PRICES',2);message('PRICES',1);assert.equal(changes,1);
 heartbeats[0]();assert.equal(ws.sent.at(-1).event,'heartbeat');assert.equal(changes,1);
 visible=false;message('PRICES',3);assert.equal(changes,1);c.stop();assert.equal(ws.closed,true);
 const stage=file('portal-src/ecosystem-v2/assets/ecosystem-stage.js');const section=stage.slice(stage.indexOf('/* Private admin monitor:'),stage.indexOf('function adminPricesVisual()'));
 assert.doesNotMatch(section,/setInterval\(/);assert.match(section,/priceLastPayload=fingerprint/);
 // The previous equal-fingerprint early return is now the equivalent positive
 // guard on the ONLY draft DOM repaint. Publication status can refresh separately
 // without repainting unchanged monitor rows or triggering any API timer.
 const load=section.slice(section.indexOf('async function loadPriceDrafts()'));
 assert.match(load,/if\(fingerprint!==priceLastPayload\)\{priceLastPayload=fingerprint;priceMonitorData=result\.data;if\(monitorVisible\(\)\)renderPriceDrafts\(result\.data\.items\);\}/);
 assert.equal((load.match(/renderPriceDrafts\(result\.data\.items\)/g)||[]).length,1);
 assert.match(load,/if\(itemsChanged\)\{pricePubPending=true;invalidatePublication\(\);\}/);assert.match(section,/priceSessionLive\(\)/);assert.doesNotMatch(stage,/window\.addEventListener\('focus',[^\n]*loadPriceDrafts/);
});
