import test from 'node:test';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import {pathToFileURL} from 'node:url';
const mod=process.env.QA_MONITORING_PGLITE;
const id=n=>`90000000-0000-4000-8000-${String(n).padStart(12,'0')}`;const sha=b=>createHash('sha256').update(b).digest('hex'),pdf=x=>Buffer.from('%PDF-1.7\nSynthetic QA fixture '+x+'\n%%EOF');
const dep=process.env.QA_MONITORING_DS_SOURCE;const docModule=process.env.QA_MONITORING_DOCUMENT_SOURCE;
test('isolated PG17 exact direct ordinary SMGS attachment, readback, duplicate and role scope; no finance changes',{skip:!mod},async()=>{const {PGlite}=await import(pathToFileURL(mod).href),db=new PGlite();try{
 assert.match((await db.query('show server_version')).rows[0].server_version,/^17/);
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema storage;create schema portal_private;
 create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);create table portal_private.portal_users(id uuid primary key);
 create table portal_private.clients(id uuid primary key,client_id text,lifecycle_state text,authority_state text,suspended boolean default false);
 create table portal_private.contracts(id uuid primary key,client_key uuid,contract_id text,lifecycle_state text,authority_state text,contract_status text,signed_contract_confirmed_at timestamptz,current_external_contract_number text,effective_from date,effective_to date);
 create table portal_private.deals(id uuid primary key,deal_id text,client_key uuid,contract_key uuid,lifecycle_state text,authority_state text,closed_at timestamptz,business_status text,v text);
 create table portal_private.client_applications(id uuid primary key,linked_deal_key uuid,client_key uuid,contract_key uuid,lifecycle_state text,authority_state text,status text);create table portal_private.deal_registrations(id uuid primary key,application_key uuid,deal_key uuid,registered_at timestamptz,registration_mode text,source_system text,source_version text);
 create table portal_private.documents(id uuid primary key,document_id text,document_type text,client_key uuid,contract_key uuid,deal_key uuid,authoritative_filename text,source_system text,source_version text,source_timestamp timestamptz,authority_state text,lifecycle_state text,current_version_id uuid,updated_at timestamptz);
 create table portal_private.document_versions(id uuid primary key,document_key uuid,version_number integer,authoritative_filename text,sha256 text,storage_path text,uploaded_by uuid,is_current boolean,is_effective boolean,source_system text,source_version text,source_timestamp timestamptz,authority_state text,lifecycle_state text,superseded_by uuid);
 create table portal_private.owner_deal_documents(deal_key uuid,document_key uuid,document_kind text,checked_by_admin boolean,checked_at timestamptz,checked_by uuid);
 create table portal_private.storage_objects(bucket_id text,object_name text,storage_object_id uuid,object_kind text,client_key uuid,contract_key uuid,deal_key uuid,document_version_key uuid,content_type text,byte_size bigint,sha256 text,storage_state text,created_by uuid,verified_by uuid,verified_at timestamptz);
 create table portal_private.owner_deal_workflow(deal_key uuid primary key,signed_supplement_document_key uuid,signed_supplement_checked_at timestamptz,signed_supplement_checked_by uuid,updated_at timestamptz,payment_handoff_state text default 'NOT_SENT');
 create table portal_private.audit_events(actor_user_id uuid,actor_role text,action text,entity_type text,entity_id text,metadata jsonb);create table portal_private.payments(id uuid);create table portal_private.payment_allocations(id uuid);create table portal_private.deal_finance_authority_v7(id uuid);
 create table storage.buckets(id text primary key,public boolean);create table storage.objects(id uuid primary key,bucket_id text,name text,metadata jsonb);
 create table portal_private.test_auth(actor uuid,auth uuid,sid uuid,roles text[],allowed boolean);
 create function portal_private.resolve_portal_auth(uuid,uuid) returns table(portal_user_id uuid,roles text[],session_allowed boolean) language sql as $$select actor,roles,allowed from portal_private.test_auth where auth=$1 and sid=$2$$;
 create table portal_private.qa_grants(user_id uuid,deal_key uuid);insert into portal_private.qa_grants values('${id(1)}','${id(9)}');create function portal_private.client_user_has_deal_access(uuid,uuid,timestamptz) returns boolean language sql as $$select exists(select 1 from portal_private.qa_grants where user_id=$1 and deal_key=$2)$$;
 create function portal_private.risk_monitor_company_suspended_v1(uuid) returns boolean language sql as $$select suspended from portal_private.clients where id=$1$$;
 create function portal_private.assert_new_business_cooperation_v1(uuid) returns void language plpgsql as $$begin if not exists(select 1 from portal_private.clients where id=$1 and not suspended) then raise exception 'COOPERATION_SUSPENDED';end if;end$$;
 create table portal_private.signal(n int);create function portal_private.rona_admin_operations_touch_v1() returns trigger language plpgsql as $$begin insert into portal_private.signal values(1);return new;end$$;`);
 await db.exec(`create table portal_private.monitoring_deal_registrations_v1(application_key uuid,deal_key uuid);create function portal_private.monitoring_registration_link_valid_v1(uuid,uuid) returns boolean language sql as $$select exists(select 1 from portal_private.monitoring_deal_registrations_v1 m join portal_private.deal_registrations r on r.application_key=m.application_key and r.deal_key=m.deal_key join portal_private.client_applications a on a.id=m.application_key join portal_private.deals d on d.id=m.deal_key where m.application_key=$1 and m.deal_key=$2 and a.linked_deal_key=d.id and a.client_key=d.client_key and a.contract_key=d.contract_key and a.status='DEAL_REGISTERED')$$;create table portal_private.monitoring_operation_events_v1(deal_key uuid,revision integer,event_id uuid,action text);create table portal_private.shipments(deal_key uuid,actual_departure_at timestamptz,actual_arrival_at timestamptz,closed_at timestamptz);create table portal_private.rail_xlsx_dislocation_current_position_v1(effective_deal_key uuid,position_status text);`);
 await db.exec(await fs.readFile(new URL('../supabase/migrations/20270102064000_monitoring_smgs_upload_v1.sql',import.meta.url),'utf8'));
 // Use the actual existing canonical SHA lookup, unchanged, to prove the
 // ordinary SMGS attachment can feed the separate WAYBILL action.
 await db.exec(`create function portal_private.owner_r1_actor(text) returns uuid language sql as $$select '${id(2)}'::uuid$$;`);
 const operations=await fs.readFile(new URL('../supabase/migrations/20270102062000_monitoring_operation_attestations_v1.sql',import.meta.url),'utf8');
 const start=operations.indexOf('CREATE FUNCTION public.owner_monitoring_waybill_lookup_v1('),end=operations.indexOf('-- Typed owner entry',start);
 assert.ok(start>=0&&end>start);await db.exec(operations.slice(start,end));

 await db.exec(`insert into portal_private.portal_users values('${id(1)}'),('${id(2)}'),('${id(3)}');insert into auth.sessions values('${id(11)}','${id(21)}',null),('${id(12)}','${id(22)}',null),('${id(13)}','${id(23)}',null);insert into portal_private.test_auth values('${id(1)}','${id(21)}','${id(11)}',array['CLIENT'],true),('${id(2)}','${id(22)}','${id(12)}',array['ADMIN'],true),('${id(3)}','${id(23)}','${id(13)}',array['AGENT'],true);
 insert into portal_private.clients values('${id(7)}','QA-CLIENT','ACTIVE','CONFIRMED',false),('${id(17)}','QA-OTHER','ACTIVE','CONFIRMED',false);insert into portal_private.contracts values('${id(8)}','${id(7)}','QA-CTR','ACTIVE','CONFIRMED','ACTIVE'),('${id(18)}','${id(17)}','QA-OTHER-CTR','ACTIVE','CONFIRMED','ACTIVE');update portal_private.contracts set signed_contract_confirmed_at=now(),current_external_contract_number='QA-CONFIRMED';insert into portal_private.deals values('${id(9)}','DEAL-2099-001','${id(7)}','${id(8)}','ACTIVE','CONFIRMED',null,'REGISTERED','rail'),('${id(19)}','DEAL-2099-002','${id(17)}','${id(18)}','ACTIVE','CONFIRMED',null,'REGISTERED','road');insert into portal_private.client_applications values('${id(40)}','${id(9)}','${id(7)}','${id(8)}','ARCHIVED','CONFIRMED','DEAL_REGISTERED'),('${id(41)}','${id(19)}','${id(17)}','${id(18)}','ACTIVE','CONFIRMED','DEAL_REGISTERED');insert into portal_private.deal_registrations values('${id(42)}','${id(40)}','${id(9)}',now(),'OPERATIONS_REGISTRATION','STAFF_WORKSPACE','MONITORING_REGISTRATION_V1'),('${id(43)}','${id(41)}','${id(19)}',now(),'OPERATIONS_REGISTRATION','STAFF_WORKSPACE','MONITORING_REGISTRATION_V1');insert into storage.buckets values('rona-portal-private',false);insert into portal_private.owner_deal_workflow(deal_key) values('${id(9)}');`);
 const args=(actor=2,other=false,imp=null)=>[id(actor),id(actor+20),id(actor+10),imp,other?'QA-OTHER':'QA-CLIENT',other?'QA-OTHER-CTR':'QA-CTR',other?'DEAL-2099-002':'DEAL-2099-001'];
 const query=async(name,a)=> (await db.query('select portal_private.'+name+'('+a.map((_,i)=>'$'+(i+1)).join(',')+') result',a)).rows[0].result;
 const scope=(a=args())=>query('monitoring_smgs_upload_scope_v1',a);const send=(obj,key,raw,a=args(),over={})=>query('monitoring_smgs_upload_v1',[...a,key,over.confirm??true,id(obj),over.sha??sha(raw),over.name??'QA waybill.pdf',over.size??raw.length,raw,over.revision??0,over.event??null]);
 const put=async(obj,key,raw,other=false,extra={})=>{const d=id(other?19:9),path='monitoring-smgs/'+d+'/'+sha(['MONITOR_SMGS_UPLOAD_V1',id(2),d,key,sha(raw)].join('|'))+'.pdf';await db.query('insert into storage.objects values($1,$2,$3,$4)',[id(obj),'rona-portal-private',extra.path??path,JSON.stringify({size:raw.length,mimetype:extra.mime??'application/pdf'})]);return path;};
 await db.exec(`insert into portal_private.monitoring_deal_registrations_v1 values('${id(40)}','${id(9)}'),('${id(41)}','${id(19)}')`);
 await assert.rejects(scope(),/NOT_ENABLED/);await db.exec("update portal_private.monitoring_smgs_activation_v1 set enabled=true,approval_reference='QA-SYNTHETIC'");
 for(const actor of [1,3])await assert.rejects(scope(args(actor)),/SCOPE_DENIED/);await assert.rejects(scope(args(2,false,id(999))),/SCOPE_DENIED/);await assert.rejects(scope(args(2,true)),/SCOPE_DENIED/);
 await assert.rejects(scope([...args().slice(0,5),'wrong','DEAL-2099-001']),/SCOPE_DENIED/);
 await db.exec(`update portal_private.contracts set signed_contract_confirmed_at=null where id='${id(8)}'`);await assert.rejects(scope(),/SCOPE_DENIED/);await db.exec(`update portal_private.contracts set signed_contract_confirmed_at=now() where id='${id(8)}'`);
 await db.exec(`update portal_private.clients set suspended=true where id='${id(7)}'`);await assert.rejects(scope(),/COOPERATION_SUSPENDED/);await db.exec(`update portal_private.clients set suspended=false where id='${id(7)}'`);
 await db.exec(`update portal_private.client_applications set linked_deal_key=null where id='${id(40)}'`);await assert.rejects(scope(),/SCOPE_DENIED/);await db.exec(`update portal_private.client_applications set linked_deal_key='${id(9)}' where id='${id(40)}'`);
 assert.equal((await scope()).uploadAvailable,true);
 for(const role of ['anon','authenticated','service_role']) assert.equal((await db.query(`select has_function_privilege('${role}','portal_private.monitoring_smgs_upload_v1(uuid,uuid,uuid,uuid,text,text,text,text,boolean,uuid,text,text,integer,bytea,integer,uuid)','EXECUTE') x`)).rows[0].x,false);
 const one=pdf('one');await assert.rejects(send(30,'first',one),/STORAGE_UNAVAILABLE/);await put(30,'first',one);await assert.rejects(send(30,'first',one,args(),{confirm:false}),/INVALID/);await assert.rejects(send(30,'first',one,args(),{sha:'f'.repeat(64)}),/FILE_HASH_MISMATCH/);await assert.rejects(send(30,'first',one,args(),{revision:1,event:id(60)}),/REVISION_CONFLICT/);
 const first=await send(30,'first',one);assert.equal(first.state,'ATTACHED');assert.equal(first.kind,'SMGS');assert.equal(first.sha256,sha(one));assert.deepEqual(await send(30,'first',one),first);
 const {readMonitoringSmgsRows,smgsProjection}=await import('../supabase/functions/rona-owner-acceptance/monitoring-smgs-read-v1.mjs');
 const {readMonitoringDocument}=await import('../supabase/functions/rona-owner-acceptance/monitoring-document-v1.mjs');
 const sql=async(q,...a)=>(await db.query(q.reduce((x,v,i)=>x+(i?'$'+i:'')+v,''),a)).rows;
 const selected={role:'admin',clientId:'QA-CLIENT',contractId:'QA-CTR',dealId:'DEAL-2099-001',documentId:first.documentId};
 const projected=smgsProjection(await readMonitoringSmgsRows(sql));assert.equal(projected.length,1);assert.deepEqual(Object.keys(projected[0]).sort(),['clientId','contractId','dealId','id','name','verifiedAt']);assert.equal(projected[0].id,first.documentId);
 const actor={roles:['ADMIN'],userId:id(2),actorUserId:id(2),actorAuthUserId:id(22),sessionId:id(12)},origin='https://qa-storage.invalid',bucket='rona-portal-private';let bytes=one,reads=0,signs=0;
 const deps={sql,bucket,storageOrigin:origin,clientScope:async()=>[{client_id:'QA-CLIENT',contract_id:'QA-CTR',client_key:id(7),contract_key:id(8)}],getBytes:async()=>{reads++;return bytes},signPdf:async()=>{signs++;return origin+'/storage/v1/object/sign/'+bucket+'/qa.pdf?token=synthetic'}};
 assert.equal((await readMonitoringDocument(deps,actor,selected)).documentId,first.documentId);assert.equal(signs,1);
 for(const bad of [{...selected,clientId:'QA-OTHER'},{...selected,contractId:'QA-OTHER-CTR'},{...selected,documentId:selected.dealId+'-SMGS-'+'f'.repeat(32)}])await assert.rejects(readMonitoringDocument(deps,actor,bad),/ACCESS_DENIED/);
 await assert.rejects(readMonitoringDocument(deps,{...actor,roles:['CLIENT']},{...selected,role:'client'}),/ACCESS_DENIED/);
 await assert.rejects(readMonitoringDocument(deps,{...actor,roles:['AGENT']},selected),/ACCESS_DENIED/);
 await assert.rejects(readMonitoringDocument(deps,{...actor,impersonation:{subjectMode:'ADMIN_ENTITY'}},selected),/ACCESS_DENIED/);
 bytes=Buffer.from(one);bytes[8]^=1;await assert.rejects(readMonitoringDocument(deps,actor,selected),/SOURCE_CONFLICT/);bytes=one;assert.equal(signs,1);
 await db.exec("update portal_private.clients set suspended=true");assert.equal((await readMonitoringSmgsRows(sql)).length,0);await db.exec("update portal_private.clients set suspended=false");
 await db.exec("update portal_private.document_versions set source_version='LEGACY'");assert.equal((await readMonitoringSmgsRows(sql)).length,0);await db.exec("update portal_private.document_versions set source_version='MONITORING_SMGS_UPLOAD_V1'");
 await db.exec("update storage.objects set metadata=jsonb_set(metadata,'{size}','1')");assert.equal((await readMonitoringSmgsRows(sql)).length,0);await db.query("update storage.objects set metadata=jsonb_set(metadata,'{size}',to_jsonb($1::int))",[one.length]);
 assert.equal((await readMonitoringSmgsRows(sql)).length,1);assert.equal(reads,2);
 // Simulate real revocation/concurrent source mutation in the async byte read,
 // after the initial authorized read but before signed URL issuance.
 for(const [change,restore] of [
  ["update portal_private.clients set suspended=true","update portal_private.clients set suspended=false"],
  ["update portal_private.contracts set signed_contract_confirmed_at=null","update portal_private.contracts set signed_contract_confirmed_at=now()"],
  ["update portal_private.document_versions set is_current=false","update portal_private.document_versions set is_current=true"],
  ["update portal_private.storage_objects set verified_at=verified_at+interval '1 second'","update portal_private.storage_objects set verified_at=verified_at-interval '1 second'"]
 ]){const race={...deps,getBytes:async()=>{await db.exec(change);return one;}};await assert.rejects(readMonitoringDocument(race,actor,selected),/SOURCE_CONFLICT/);assert.equal(signs,1);await db.exec(restore);}
 assert.equal((await readMonitoringDocument(deps,actor,selected)).documentId,first.documentId);assert.equal(signs,2);

 const proof=(await db.query('select public.owner_monitoring_waybill_lookup_v1($1,$2) result',['DEAL-2099-001',sha(one)])).rows[0].result;
 assert.deepEqual(proof.document,{documentId:first.documentId,kind:'SMGS',dealId:'DEAL-2099-001',sha256:sha(one)});

 assert.equal((await db.query('select count(*)::int n from portal_private.monitoring_operation_events_v1')).rows[0].n,0);
 assert.equal((await db.query('select count(*)::int n from portal_private.owner_deal_documents')).rows[0].n,0);
 assert.equal((await db.query("select count(*)::int n from portal_private.documents where document_type='SMGS'")).rows[0].n,1);
 await put(31,'duplicate',one);await assert.rejects(send(31,'duplicate',one),/DUPLICATE_FILE/);
 const two=pdf('two');await put(33,'second',two);
 await db.exec(`insert into portal_private.monitoring_operation_events_v1 values('${id(9)}',1,'${id(61)}','GU12')`);await assert.rejects(send(33,'second',two),/REVISION_CONFLICT/);const second=await send(33,'second',two,args(),{revision:1,event:id(61)});assert.notEqual(first.documentId,second.documentId);
 assert.equal((await db.query('select count(*)::int n from portal_private.monitoring_operation_events_v1')).rows[0].n,1);
 for(const x of ['payments','payment_allocations','deal_finance_authority_v7','shipments'])assert.equal((await db.query('select count(*)::int n from portal_private.'+x)).rows[0].n,0);
 await db.exec(`insert into portal_private.monitoring_operation_events_v1 values('${id(9)}',2,'${id(62)}','DISPATCH')`);await assert.rejects(scope(),/SCOPE_DENIED/);
 }finally{await db.close();}});
