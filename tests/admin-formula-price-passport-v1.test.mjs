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
import {createHash,webcrypto} from 'node:crypto';
const registry='11111111-1111-4111-8111-111111111111',version='22222222-2222-4222-8222-222222222222',version2='33333333-3333-4333-8333-333333333333',otherRegistry='44444444-4444-4444-8444-444444444444',otherVersion='55555555-5555-4555-8555-555555555555';
const bytes=Buffer.from('%PDF-1.4\nQA SYNTHETIC PASSPORT\n%%EOF\n'),sha=createHash('sha256').update(bytes).digest('hex');
test('private exact product/producer/current registry passport; staged bytes, checksum, stale version/identity, ACL and owner read fail closed',async()=>{
 const db=await setup();try{
 await db.exec(`
 create table portal_private.assistant_document_register_v1(id uuid primary key,status text,document_type text,mime_type text,authoritative_filename text,drive_file_id text,drive_revision_id text,sha256 text,source_ref text);
 create table portal_private.assistant_document_versions_v1(id uuid primary key,document_registry_id uuid references portal_private.assistant_document_register_v1,version_number integer,authoritative_filename text,drive_file_id text,drive_revision_id text,sha256 text,source_ref text);
 insert into portal_private.assistant_document_register_v1 values('${registry}','REGISTERED','QUALITY_PASSPORT / RONA_TRADE','application/pdf','QA.pdf','QA_DRIVE','QA_REV','${sha}','RONA BRANDED QUALITY PASSPORT ORIGINAL ANNEX'),('${otherRegistry}','REGISTERED','CONTRACT','application/pdf','QA.pdf','QA_OTHER','QA_REV','${sha}','RONA BRANDED QUALITY PASSPORT ORIGINAL ANNEX');
 insert into portal_private.assistant_document_versions_v1 values('${version}','${registry}',1,'QA.pdf','QA_DRIVE','QA_REV','${sha}','RONA BRANDED QUALITY PASSPORT ORIGINAL ANNEX'),('${otherVersion}','${otherRegistry}',1,'QA.pdf','QA_OTHER','QA_REV','${sha}','RONA BRANDED QUALITY PASSPORT ORIGINAL ANNEX');
 `);
 await db.exec(file('supabase/migrations/20261230223000_admin_formula_price_passport_v1.sql'));
 const p=fixture(),d=await create(db,p),d2=await create(db,{...p,product:'QA OTHER PRODUCT'},other);
 const stage=(opts={})=>q(db,'select portal_private.formula_price_passport_begin_v1($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) as j',[opts.draft||d.id,opts.product||p.product,opts.producer||p.producer,opts.origin||p.originCountryCode,opts.registry||registry,opts.version||version,opts.sha||sha,opts.size||bytes.length,opts.ref||'QA OWNER INSTRUCTION',opts.prior||null]).then(r=>r[0].j);
 const append=(offset,chunk)=>q(db,'select portal_private.formula_price_passport_append_v1($1,$2,$3,$4) as j',[d.id,sha,offset,chunk.toString('base64')]).then(r=>r[0].j);
 const finalize=()=>q(db,'select portal_private.formula_price_passport_finalize_v1($1,$2) as j',[d.id,sha]).then(r=>r[0].j);
 const read=(id=d.id,actor=owner,session=sid)=>q(db,'select portal_private.formula_price_passport_read_v1($1,$2,$3,$4) as j',[id,actor,auth,session]).then(r=>r[0].j);
 const before=await list(db);assert.equal(before.items.every(x=>x.qualityPassportRegistryId===null),true);
 await assert.rejects(stage({product:'WRONG'}),/DRAFT_CHANGED/);await assert.rejects(stage({producer:'WRONG'}),/DRAFT_CHANGED/);await assert.rejects(stage({origin:'ZZ'}),/DRAFT_CHANGED/);await assert.rejects(stage({registry:otherRegistry,version:otherVersion}),/SOURCE_CHANGED/);
 await assert.rejects(read(),/NOT_CURRENT/);await assert.rejects(read(d.id,other),/OWNER_REQUIRED/);assert.deepEqual(await stage(),{ready:false,offset:0});
 await assert.rejects(read(),/NOT_READY/);await assert.rejects(finalize(),/CHECKSUM_MISMATCH/);await assert.rejects(append(1,bytes.subarray(0,8)),/CHUNK_ORDER/);
 assert.equal((await append(0,bytes.subarray(0,8))).offset,8);assert.equal((await append(0,bytes.subarray(0,8))).offset,8);await assert.rejects(append(0,Buffer.from('WRONG')),/CHUNK_ORDER/);
 assert.equal((await append(8,bytes.subarray(8))).offset,bytes.length);assert.equal((await finalize()).ready,true);
 const result=await read();assert.equal(result.filename,'QA.pdf');assert.equal(result.sha256,sha);assert.equal(Buffer.from(result.bytes64,'base64').equals(bytes),true);assert.equal(result.expectedBytes,bytes.length);assert.equal(result.drive_file_id,undefined);
 await assert.rejects(read(d2.id),/NOT_CURRENT/);assert.deepEqual(await list(db),before);
 for(const role of ['anon','authenticated','service_role']){await db.exec('set role '+role);await assert.rejects(read(),/permission denied/);await assert.rejects(stage(),/permission denied/);await assert.rejects(append(0,bytes),/permission denied/);await assert.rejects(finalize(),/permission denied/);await assert.rejects(q(db,'select pdf from portal_private.formula_price_passport_v1'),/permission denied/);await db.exec('reset role');}
 // Exact new registered version invalidates the previously ready cache.
 await q(db,"insert into portal_private.assistant_document_versions_v1 values($1,$2,2,'QA.pdf','QA_DRIVE','QA_REV',$3,'RONA BRANDED QUALITY PASSPORT ORIGINAL ANNEX')",[version2,registry,sha]);
 await assert.rejects(read(),/NOT_CURRENT/);await assert.rejects(stage({version:version2}),/BINDING_EXISTS/);assert.deepEqual(await stage({version:version2,prior:version}),{ready:false,offset:0});
 await append(0,bytes);await finalize();assert.equal((await read()).sha256,sha);
 await db.exec("update portal_private.formula_price_drafts_v1 set payload=jsonb_set(payload,'{producer}','\"QA DIFFERENT\"') where draft_id='"+d.id+"'");await assert.rejects(read(),/NOT_CURRENT/);
 await db.exec("update auth.sessions set not_after=now()-interval '1 second'");await assert.rejects(read(d2.id),/OWNER_REQUIRED/);
 }finally{await db.close();}
});
test('same-origin owner-only exact draft PDF GET verifies bytes and rejects extra lookup, nonowner, stale or corrupt PDF',async()=>{
 const {onRequest:gateway}=await import('../functions/portal/admin-authority/[[path]].js');
 const path='/prices/quality-passport/'+registry,src=file('supabase/functions/rona-admin-control-plane/index.ts'),start=src.indexOf('    if(path.startsWith("/prices/quality-passport/")){'),end=src.indexOf('    if(path==="/prices/formula-monitor"){',start);
 assert.ok(start>=0&&end>start);
 const handler=vm.runInNewContext('(async(req,ctx,path,sql)=>{const UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;const send=(status,body)=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json","cache-control":"no-store"}});'+src.slice(start,end)+'})',{Response,URL,Uint8Array,TextDecoder,TextEncoder,atob,crypto:webcrypto});
 const ctx={email:'office_kg@ronaoil.com',portalIdentity:'OWNER_ADMIN',user:owner,auth,sid};let role='ADMIN',identity=ctx,calls=0,mode='ok';
 const request=(cookie='rona_portal_at=synthetic-admin',method='GET',suffix='')=>new Request('https://ronaoil.com/portal/admin-authority'+path+suffix,{method,headers:{origin:'https://ronaoil.com',cookie},...(method==='POST'?{body:'{}'}:{})});
 const sql=(strings,...values)=>{calls++;assert.match(strings.join('?'),/formula_price_passport_read_v1/);assert.deepEqual(Array.from(values),[registry,owner,auth,sid]);if(mode==='stale')throw Error('QUALITY_PASSPORT_NOT_CURRENT');return [{data:{filename:'QA паспорт.pdf',bytes64:bytes.toString('base64'),sha256:mode==='bad'?'a'.repeat(64):sha,expectedBytes:bytes.length}}];};
 const original=globalThis.fetch;try{globalThis.fetch=async (url,init={})=>{if(String(url).endsWith('/session/me'))return new Response(JSON.stringify({ok:true,user:{roles:[role]}}),{status:200,headers:{'content-type':'application/json'}});const u=new URL(String(url));assert.ok(u.pathname.endsWith('/rona-admin-control-plane'+path));return handler(new Request('https://synthetic.invalid'+path+u.search,init),identity,path,sql);};
 assert.equal((await gateway({request:request('')})).status,401);role='CLIENT';assert.equal((await gateway({request:request()})).status,403);role='AGENT';assert.equal((await gateway({request:request()})).status,403);role='ADMIN';identity={...ctx,portalIdentity:'ADMIN'};assert.equal((await gateway({request:request()})).status,403);identity=ctx;
 assert.equal((await gateway({request:request('rona_portal_at=synthetic-admin','POST')})).status,405);assert.equal((await gateway({request:request('rona_portal_at=synthetic-admin','GET','?registry=arbitrary')})).status,400);assert.equal(calls,0);
 let resp=await gateway({request:request()});assert.equal(resp.status,200);assert.equal(resp.headers.get('content-type'),'application/pdf');assert.equal(resp.headers.get('x-rona-pdf-sha256'),sha);assert.equal(decodeURIComponent(resp.headers.get('content-disposition').split("UTF-8''")[1]),'QA паспорт.pdf');assert.equal(resp.headers.get('cache-control'),'no-store');assert.equal(Buffer.from(await resp.arrayBuffer()).equals(bytes),true);
 mode='bad';resp=await gateway({request:request()});assert.equal(resp.status,409);mode='stale';resp=await gateway({request:request()});assert.equal(resp.status,409);assert.equal(calls,3);
 }finally{globalThis.fetch=original;}
});
