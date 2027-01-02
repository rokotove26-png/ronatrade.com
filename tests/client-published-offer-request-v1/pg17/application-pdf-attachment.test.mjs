import assert from 'node:assert/strict';import test from 'node:test';import {createHash,randomUUID,randomBytes} from 'node:crypto';
const allowed=process.env.RONA_QA_DISPOSABLE_ONLY==='SYNTHETIC_PG17'&&process.env.PGHOST==='127.0.0.1'&&/^55\d{3}$/.test(process.env.PGPORT||'')&&process.env.PGDATABASE==='qa_admin_entity'&&process.env.PGUSER==='postgres'&&process.env.RONA_QA_PG_DRIVER_MODULE;
test('exact canonical structured Rail/Road + optional immutable PDF on disposable PG17',{skip:!allowed},async()=>{
 const {default:pg}=await import(process.env.RONA_QA_PG_DRIVER_MODULE),db=new pg.Client({host:process.env.PGHOST,port:Number(process.env.PGPORT),user:process.env.PGUSER,database:process.env.PGDATABASE});await db.connect();
 const query=async(q,a=[])=>db.query(q,a),value=async(q,a=[])=>Object.values((await query(q,a)).rows[0])[0];
 const err=async(fn,pattern)=>{await query('savepoint deny');try{await assert.rejects(fn,pattern);}finally{await query('rollback to deny');await query('release savepoint deny');}};
 try{
  assert.equal(await value("select current_database()='qa_admin_entity' and not (select rolsuper from pg_roles where rolname=current_user) and to_regclass('test_requests_v1.f') is not null and to_regclass('portal_private.qa_registration_delta') is not null and not exists(select 1 from portal_private.clients where client_id not like 'QA-%')"),true);
  await query('begin');
  const ids=(await query("select test_application_v2.get('user1') client,test_application_v2.get('auth1') cauth,test_application_v2.get('session1') csid,test_application_v2.get('user2') foreignuser,test_application_v2.get('auth2') fauth,test_application_v2.get('session2') fsid,test_application_v2.get('user3') admin,test_application_v2.get('auth3') aauth,test_application_v2.get('session3') asid,(test_requests_v1.get('imp')#>>'{}') imp")).rows[0];
  await query("update auth.sessions set not_after=now()+interval '1 day' where id in($1,$2,$3)",[ids.csid,ids.fsid,ids.asid]);
  await query("update portal_private.admin_impersonation_sessions set expires_at=now()+interval '1 hour',status='ACTIVE',ended_at=null,metadata='{\"subjectMode\":\"PORTAL_USER\",\"readOnly\":false}', effective_portal_user_id=$2::uuid where id=$1::uuid",[ids.imp,ids.client]);
  const rail=await value("select test_requests_v1.get('body')||jsonb_build_object('publishedAt',p.published_at,'sale',portal_private.formula_price_sale_projection_v1(e),'paymentOption',e->'buyerPayments'->0,'idempotencyKey','QA-PDF-RAIL','planning',portal_private.client_vehicle_planning_estimate_v1(portal_private.formula_price_sale_projection_v1(e),55.125)) from(select * from portal_private.formula_price_publications_v1 order by publication_revision desc limit 1)p cross join lateral jsonb_array_elements(p.items)e where e->>'product'='QA SOURCE LPG'");
  assert.ok(rail);rail.consigneeCode='00127';
  const bytes=Buffer.from('%PDF-1.7\nsynthetic PostgreSQL boundary fixture\n%%EOF\n'),sha=createHash('sha256').update(bytes).digest('hex'),name='QA Заявка.pdf',direct=[ids.client,ids.cauth,ids.csid,ids.client,null],preview=[ids.admin,ids.aauth,ids.asid,ids.client,ids.imp],admin=[ids.admin,ids.aauth,ids.asid,ids.admin,null],foreign=[ids.foreignuser,ids.fauth,ids.fsid,ids.foreignuser,null];
  const submit=(a,b,alt=false,file=true,n=name,h=sha,data=bytes)=>value('select portal_private.client_submit_application_with_pdf_v1($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)',[...a,b,randomUUID(),randomUUID(),alt,file?n:null,file?h:null,file?data:null]);
  const read=(a,role,b,app,h=sha,include=true)=>query('select descriptor,pdf_bytes from portal_private.client_application_pdf_read_v1($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',[...a,role,b.clientId,b.contractId,app,h,include]);
  const descriptor={filename:name,sha256:sha,size:bytes.length,version:1};
  const before=await value('select count(*)::int from portal_private.client_applications');
  await err(()=>submit(direct,{...rail,idempotencyKey:'QA-PDF-BAD'},false,true,name,'0'.repeat(64)),/APPLICATION_PDF_CONFLICT/);
  assert.equal(await value('select count(*)::int from portal_private.client_applications'),before);
  let r=await submit(direct,rail);assert.deepEqual(r.application_attachment,descriptor);assert.deepEqual(await submit(direct,rail),r);assert.equal(await value('select consignee_code from portal_private.client_published_offer_requests_v1 where application_id=$1',[r.application_id]),'00127');
  assert.equal(await value('select count(*)::int from portal_private.client_applications'),before+1);
  assert.equal(await value("select count(*)::int from portal_private.client_application_pdf_attachments_v1 where application_id=$1 and actor_user_id=$2 and effective_user_id=$2 and impersonation_id is null",[r.application_id,ids.client]),1);
  for(const [a,role] of [[direct,'CLIENT'],[preview,'CLIENT'],[admin,'ADMIN']]){const rows=(await read(a,role,rail,r.application_id)).rows;assert.equal(rows.length,1);assert.deepEqual(rows[0].descriptor,descriptor);assert.deepEqual(rows[0].pdf_bytes,bytes);}
  assert.equal((await read(direct,'CLIENT',rail,r.application_id,'0'.repeat(64))).rows.length,0);
  await err(()=>read(foreign,'CLIENT',rail,r.application_id),/SCOPE_DENIED/);
  await err(()=>read(admin,'AGENT',rail,r.application_id),/SCOPE_DENIED/);
  await err(()=>submit(direct,rail,false,false),/APPLICATION_PDF_IDEMPOTENCY_CONFLICT/);
  await err(()=>submit(direct,rail,false,true,'Changed.pdf'),/APPLICATION_PDF_IDEMPOTENCY_CONFLICT/);
  const naked={...rail,idempotencyKey:'QA-PDF-NONE'};const n=await submit(direct,naked,false,false);assert.equal(n.application_attachment,null);await err(()=>submit(direct,naked),/APPLICATION_PDF_IDEMPOTENCY_CONFLICT/);
  await err(()=>submit(direct,{...rail,idempotencyKey:'QA-PDF-INVALID-APP',quantityTonnes:'0'}),/PUBLISHED_OFFER/);
  assert.equal(await value("select count(*)::int from portal_private.client_application_pdf_attachments_v1"),1);
  const header=Buffer.from('%PDF-1.7\n'),footer=Buffer.from('\n%%EOF\n'),big=Buffer.concat([header,randomBytes(16777216-header.length-footer.length),footer]),bigSha=createHash('sha256').update(big).digest('hex');
  const bigReceipt=await submit(direct,{...rail,idempotencyKey:'QA-PDF-BYTEA-MAX'},false,true,'QA max.pdf',bigSha,big);
  assert.equal(bigReceipt.application_attachment.size,16777216);
  assert.deepEqual((await read(direct,'CLIENT',rail,bigReceipt.application_id,bigSha)).rows[0].pdf_bytes,big);
  await err(()=>submit(direct,{...rail,idempotencyKey:'QA-PDF-BYTEA-OVER'},false,true,'QA max.pdf',createHash('sha256').update(Buffer.concat([big,Buffer.from(' ')])).digest('hex'),Buffer.concat([big,Buffer.from(' ')])),/APPLICATION_PDF_CONFLICT/);
  const pr=await submit(preview,{...rail,idempotencyKey:'QA-PDF-ADMIN-PREVIEW'});assert.deepEqual(pr.application_attachment,descriptor);
  assert.equal(await value("select count(*)::int from portal_private.client_application_pdf_attachments_v1 where application_id=$1 and actor_user_id=$2 and effective_user_id=$3 and impersonation_id=$4",[pr.application_id,ids.admin,ids.client,ids.imp]),1);
  // Verified ROAD is an independent current sale; real canonical preview sets
  // its numeric plan. Both transport variants preserve optional file intent.
  await query(`insert into portal_private.client_vehicle_planning_source_v1(effective_at,approved_at,approval_reference,product_classes,rail_norms,road_oils_norm,alternative_transports) values(now(),now(),'QA PDF transport planning','{"QA SOURCE LPG":"LPG"}','{"GASOLINE":57,"DIESEL":61,"LPG":34}',20,'{"QA SOURCE LPG":["RAIL","ROAD"]}')`);
  await query("insert into portal_private.road_planning_norm_v1(product_class,tonnes_per_vehicle,authority_reference,approved_at) values('LPG',20,'QA PDF road norm',now()) on conflict(product_class) do nothing");
  const release=await value("select (test_requests_v1.get('draft')||jsonb_build_object('validFrom',(now() at time zone 'Asia/Bishkek')::date,'validTo',(now() at time zone 'Asia/Bishkek')::date+5))");
  const roadSale={...release,transport:'ROAD',minimumWagons:null,destination:'QA PDF road address',fixedPrice:'714.01'};
  const published=(await query("insert into portal_private.formula_price_publications_v1(fingerprint,audience,items,actor_portal_user_id,actor_auth_user_id,actor_session_id) select repeat('e',64),audience,$1::jsonb,actor_portal_user_id,actor_auth_user_id,actor_session_id from portal_private.formula_price_publications_v1 order by publication_revision desc limit 1 returning published_at::text published,portal_private.formula_price_sale_projection_v1(items->0) rail,portal_private.formula_price_sale_projection_v1(items->1) road",[JSON.stringify([release,roadSale])])).rows[0];
  const stamp=published.published.replace(' ','T').replace(/([+-]\d{2})$/,'$1:00'),road={...rail,publishedAt:stamp,sale:published.road,paymentOption:published.road.buyerPayments[0],idempotencyKey:'QA-PDF-ROAD',consigneeDestination:null,quantityTonnes:null,vehicleCount:null,planning:null};delete road.wagonCount;delete road.consigneeCode;
  const prev=(a,mode,b)=>value('select portal_private.client_request_preview_v1($1,$2,$3,$4,$5,$6,$7)',[...a,mode,b]);const roadPlan=(await prev(direct,'PUBLISHED',road)).planning;Object.assign(road,{vehicleCount:roadPlan.plannedVehicleCount,quantityTonnes:String(roadPlan.submissionTonnes),planning:roadPlan});
  const rr=await submit(direct,road);assert.deepEqual(rr.application_attachment,descriptor);assert.equal(await value("select v from portal_private.client_applications where application_id=$1",[rr.application_id]),'road');assert.equal(await value('select consignee_code from portal_private.client_published_offer_requests_v1 where application_id=$1',[rr.application_id]),null);
  const alt={...await value("select test_requests_v1.get('ownUsd')"),idempotencyKey:'QA-PDF-ROAD-ALTERNATIVE',product:'QA SOURCE LPG',transport:'ROAD',reference:null,destination:{kind:'ROAD_ADDRESS',countryCode:'BB',name:'QA PDF alternative address',stationCode:null},quantityTonnes:null,vehicleCount:null,planning:null,deferralPreview:null,clientProposedPrice:null};
  const ap=await prev(direct,'ALTERNATIVE',alt);Object.assign(alt,{quantityTonnes:String(ap.planning.submissionTonnes),vehicleCount:ap.planning.plannedVehicleCount,planning:ap.planning,deferralPreview:ap.deferralEstimate});
  const ar=await submit(direct,alt,true);assert.deepEqual(ar.application_attachment,descriptor);assert.equal(ar.price_mode,'REQUEST_ALTERNATIVE_INQUIRY');
  // No-user entity selection is permitted by the prior exact migration;
  // actual Admin remains actor/effective, no imaginary Client principal.
  await query(`update portal_private.admin_impersonation_sessions set metadata='{"subjectMode":"ADMIN_ENTITY","readOnly":true}',effective_portal_user_id=$2::uuid where id=$1::uuid`,[ids.imp,ids.admin]);
  await query(`update portal_private.client_user_bindings set revoked_at=now() where client_key=test_application_v2.get('client1')::uuid and status='ACTIVE'`);
  const entity=[ids.admin,ids.aauth,ids.asid,ids.admin,ids.imp],er=await submit(entity,{...road,idempotencyKey:'QA-PDF-ENTITY'});
  assert.deepEqual(er.application_attachment,descriptor);
  assert.equal(await value("select count(*)::int from portal_private.client_application_pdf_attachments_v1 f join portal_private.client_published_offer_requests_v1 a on a.application_key=f.application_key where f.application_id=$1 and f.actor_user_id=$2 and f.effective_user_id=$2 and f.impersonation_id=$3 and a.request_subject_mode='ADMIN_ENTITY'",[er.application_id,ids.admin,ids.imp]),1);
  assert.deepEqual((await read(entity,'CLIENT',road,er.application_id)).rows[0].pdf_bytes,bytes);
  await query("update portal_private.admin_impersonation_sessions set expires_at=now()-interval '1 second',started_at=now()-interval '1 hour' where id=$1",[ids.imp]);
  await err(()=>read(entity,'CLIENT',road,er.application_id),/DENIED/);
  await err(()=>read(preview,'CLIENT',rail,pr.application_id),/DENIED/);
  await err(()=>query("update portal_private.client_application_pdf_attachments_v1 set filename='mutated.pdf' where application_id=$1",[r.application_id]),/APPEND_ONLY|IMMUTABLE/);
  assert.equal(await value("select not has_table_privilege('authenticated','portal_private.client_application_pdf_attachments_v1','select') and not has_table_privilege('anon','portal_private.client_application_pdf_attachments_v1','select')"),true);
  await query('set constraints all immediate');
  await query('rollback');
 }finally{await query('rollback').catch(()=>{});await db.end();}
});
