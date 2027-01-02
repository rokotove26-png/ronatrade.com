import assert from'node:assert/strict';import test from'node:test';import{pathToFileURL}from'node:url';import{createHash}from'node:crypto';
import {createApplicationBusinessHandler} from '../../supabase/functions/_shared/client-application-business-v2/handler.mjs';
import {APPLICATION_PDF_MAX,createApplicationPdfValidator,readApplicationSubmission,validApplicationPdfName} from '../../supabase/functions/_shared/client-application-business-v2/application-pdf-v1.mjs';
import {onRequest} from '../../functions/portal/api/[[path]].js';
const libPath=process.env.QA_MONITORING_PDF_LIB,id=n=>'90000000-0000-4000-8000-'+String(n).padStart(12,'0'),digest=b=>createHash('sha256').update(b).digest('hex');
const sale={product:'QA formula product',producer:'QA producer',originCountryCode:'AA',destinationCountryCode:'BB',destination:'QA border',border:null,basis:'DAP',currency:'USD',unit:'TONNE',transport:'RAIL',minimumWagons:1,formula:{indexCode:'QA_INDEX',salePremium:'8',pricingDateBasis:'SHIPMENT_DATE'},fixedPrice:null,validFrom:'2000-01-01',validTo:'2999-01-30',buyerPayments:[{advancePercent:20,balancePercent:80,balanceTrigger:'DAP_DELIVERY'}],paymentDeadlineBankingDays:null};
const plan={source:'OWNER_APPROVED_VEHICLE_PLANNING_V1',versionId:id(15),normSourceSha256:'a'.repeat(64),transport:'RAIL',productClass:'GASOLINE',planningTonnesPerVehicle:57,requestedTonnes:55.125,plannedVehicleCount:1,planningCapacityTonnes:57,submissionTonnes:57,planningOnly:true,actualLoadConfirmed:false};
const body={clientId:'QA-C',contractId:'QA-CTR',idempotencyKey:'QA-PDF',publishedAt:'2027-01-01T10:00:00.123456Z',sale,paymentOption:sale.buyerPayments[0],originalQuantityTonnes:'55.125',quantityTonnes:'57',wagonCount:1,planning:plan,consignee:null,consigneeCode:'00127',consigneeDestination:null,comment:null};
const direct={user:id(1),auth:id(2),sid:id(3),actorUser:id(1),actorAuth:id(2),roles:['CLIENT'],actorRoles:['CLIENT'],impersonation:null};
const scoped={...direct,actorUser:id(4),actorRoles:['ADMIN'],impersonation:{id:id(5),effectiveUserId:id(1),effectiveRole:'CLIENT',subjectMode:'PORTAL_USER',readOnly:false,targetClientKey:id(6),targetAgentPersonKey:null,correlationId:id(7)}};
const receipt={application_id:'QA-C-IN-2027-001',intake_id:id(8),durable_id:id(9),bundle_complete:true,business_contract:'RONA_APPLICATION_BUSINESS_V2',price_mode:'REQUEST_PUBLISHED_OFFER',nonbinding:true};
const origin='https://ronaoil.com',path='/v1/client/applications/published-offer';
const form=(bytes,name='QA Заявка.pdf',mime='application/pdf',b=body)=>{const f=new FormData();f.append('application',JSON.stringify(b));f.append('attachment',new Blob([bytes],{type:mime}),name);return f;};
test('filename has exact trim, safe characters, byte cap and original extension',()=>{for(const n of [' QA.pdf','QA.pdf ','../x.pdf','CON.pdf','x.png','x\u0000.pdf','ю'.repeat(130)+'.pdf'])assert.equal(validApplicationPdfName(n),false);assert.equal(validApplicationPdfName('QA Заявка.PDF'),true)});
test('actual gateway + Edge PDF validator + exact multipart DTO and private binary read; boundary size, invalid and stale deny',{skip:!libPath},async()=>{
 const raw=await import(pathToFileURL(libPath).href),pdf=raw.default||raw,validate=createApplicationPdfValidator(pdf),doc=await pdf.PDFDocument.create();doc.addPage().drawText('Synthetic application page 1');doc.addPage().drawText('Synthetic application page 2');const small=Buffer.from(await doc.save());const eof=small.lastIndexOf('%%EOF');assert.ok(eof>0);
 const max=Buffer.concat([small.subarray(0,eof),Buffer.alloc(APPLICATION_PDF_MAX-small.length,32),small.subarray(eof)]);assert.equal(max.length,APPLICATION_PDF_MAX);await validate(max);
 const malicious=await pdf.PDFDocument.create();malicious.addPage();malicious.addJavaScript('qa','app.alert("synthetic")');const unsafe=Buffer.from(await malicious.save());
 const embeddedFixture=async associated=>{const d=await pdf.PDFDocument.create(),p=d.addPage(),c=d.context;const embedded=c.register(c.stream('synthetic harmless text',{Type:'EmbeddedFile',Subtype:'text/plain'})),spec=c.register(c.obj({Type:'Filespec',F:pdf.PDFString.of('synthetic.txt'),EF:{F:embedded}}));if(associated){d.catalog.set(pdf.PDFName.of('AF'),c.obj([spec]));}else{const ann=c.register(c.obj({Type:'Annot',Subtype:'FileAttachment',Rect:[0,0,10,10],FS:spec}));p.node.set(pdf.PDFName.of('Annots'),c.obj([ann]));}return Buffer.from(await d.save());};
 const embeddedAnnotation=await embeddedFixture(false),associatedFile=await embeddedFixture(true);for(const attack of [embeddedAnnotation,associatedFile])await assert.rejects(validate(attack),/APPLICATION_PDF_INVALID/);
 const indirect=await pdf.PDFDocument.create();indirect.addPage();const typeRef=indirect.context.register(pdf.PDFName.of('EmbeddedFile'));indirect.context.register(indirect.context.stream('synthetic harmless indirect type',{Type:typeRef}));const indirectEmbedded=Buffer.from(await indirect.save());await assert.rejects(validate(indirectEmbedded),/APPLICATION_PDF_INVALID/);
 const bigpages=await pdf.PDFDocument.create();for(let i=0;i<101;i++)bigpages.addPage();await assert.rejects(validate(new Uint8Array(await bigpages.save())),/APPLICATION_PDF_INVALID/);
 let ctx=direct,previewCtx=scoped,calls=[],stored=null,stale=false,fetches=0;const sql=async(q,...a)=>{const query=q.join('?');calls.push({query,a});if(query.includes('client_submit_application_with_pdf_v1')){assert.deepEqual(JSON.parse(a[5]),body);const file=a[11]===null?null:{filename:a[9],sha256:a[10],size:a[11].length,version:1};if(file)assert.equal(digest(a[11]),file.sha256);stored={descriptor:file,bytes:a[11]};return [{receipt:{...receipt,application_attachment:file}}];}if(query.includes('client_application_pdf_read_v1')){if(stale&&!a[10])return [];assert.equal(a[8],receipt.application_id);return [{descriptor:stored.descriptor,pdf_bytes:a[10]?stored.bytes:null}];}throw Error('QA SQL route denied');};
 const handler=createApplicationBusinessHandler(async()=>new Response(null,{status:404}),{sql,authenticate:async req=>{if(req.headers.has('x-rona-admin-impersonation-token')){assert.equal(req.headers.get('x-rona-impersonation-tab'),scoped.impersonation.id);return previewCtx;}return ctx;},apiRoute:u=>u.pathname.replace('/functions/v1/rona-portal-api',''),validateApplicationPdf:validate});
 const original=globalThis.fetch;
 const gateway=(pathname,{method='GET',body:payload=null,preview=false,headers={}}={})=>onRequest({request:new Request(origin+'/portal/api'+pathname,{method,headers:{cookie:'rona_portal_at=synthetic-local-token'+(preview?'; rona_admin_imp=synthetic-preview':''),...(method==='POST'?{origin,'x-idempotency-key':body.idempotencyKey}:{}),...(preview?{'x-rona-impersonation-tab':scoped.impersonation.id}:{}),...headers},...(payload===null?{}:{body:payload})})});
 try{
  globalThis.fetch=async(u,o)=>{const target=new URL(String(u));if(!target.pathname.startsWith('/functions/v1/rona-portal-api/'))throw Error('QA_NETWORK_DENIED');fetches++;return handler(new Request(target,{method:o.method,headers:o.headers,...(o.body?{body:o.body}:{})}));};
  let r=await gateway(path,{method:'POST',body:form(small)});assert.equal(r.status,200);assert.equal((await r.json()).application.application_attachment.sha256,digest(small));assert.deepEqual(Buffer.from(stored.bytes),small);
  r=await gateway(path,{method:'POST',body:form(max),preview:true});assert.equal(r.status,200);assert.equal((await r.json()).application.application_attachment.size,APPLICATION_PDF_MAX);assert.deepEqual(Buffer.from(stored.bytes),max);assert.deepEqual(calls.at(-1).a.slice(0,5),[scoped.actorUser,scoped.actorAuth,scoped.sid,scoped.user,scoped.impersonation.id]);
  // The committed entity-only authority uses the actual Admin as actor and
  // effective identity, never an invented Client principal.
  previewCtx={...scoped,user:scoped.actorUser,impersonation:{...scoped.impersonation,subjectMode:'ADMIN_ENTITY',readOnly:true,effectiveUserId:scoped.actorUser}};
  r=await gateway(path,{method:'POST',body:form(max),preview:true});assert.equal(r.status,200);assert.deepEqual(calls.at(-1).a.slice(0,5),[previewCtx.actorUser,previewCtx.actorAuth,previewCtx.sid,previewCtx.user,previewCtx.impersonation.id]);previewCtx=scoped;
  const before=calls.length;
  for(const payload of [form(Buffer.alloc(APPLICATION_PDF_MAX+1)),form(small,' QA.pdf'),form(small,'QA.pdf','application/octet-stream'),form(unsafe),form(embeddedAnnotation),form(associatedFile),form(indirectEmbedded),form(Buffer.from('%PDF- fake %%EOF')),form(small,'QA.pdf','application/pdf',{...body,extra:'forbidden'})]){
   r=await gateway(path,{method:'POST',body:payload});assert.ok([400,413].includes(r.status));assert.equal(calls.length,before);
  }
  const read='/v1/client/applications/'+receipt.application_id+'/attachment/pdf?'+new URLSearchParams({clientId:body.clientId,contractId:body.contractId,sha256:digest(max)});
  r=await gateway(read,{preview:true});assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/private, no-store/);assert.equal(r.headers.get('x-rona-pdf-sha256'),digest(max));assert.deepEqual(Buffer.from(await r.arrayBuffer()),max);
  stale=true;r=await gateway(read,{preview:true});assert.equal(r.status,403);stale=false;
  ctx={...direct,roles:['AGENT']};r=await gateway(read);assert.equal(r.status,403);r=await gateway(path,{method:'POST',body:form(small)});assert.equal(r.status,403);
  ctx=direct;r=await gateway(path,{method:'POST',body:JSON.stringify(body),headers:{'content-type':'application/json'}});assert.equal(r.status,200);assert.equal(Object.hasOwn((await r.json()).application,'application_attachment'),false);assert.equal(calls.at(-1).a[11],null);
  assert.ok(fetches>0);
 }finally{globalThis.fetch=original;}
});

// The accepted Header+Cash cancellation guard also covers this new private
// read only. Leaving the PDF must never rotate a session on a late 401.
test('aborted exact application PDF read never refreshes or sets cookies after late 401',async()=>{
 const original=globalThis.fetch,ctl=new AbortController(),calls=[];
 try{globalThis.fetch=async(u,o)=>{const target=new URL(String(u));calls.push(target.pathname);assert.equal(target.pathname,'/functions/v1/rona-portal-api/v1/client/applications/QA-C-IN-2027-001/attachment/pdf');assert.equal(o.signal.aborted,false);ctl.abort();return new Response(null,{status:401});};
 const path='/portal/api/v1/client/applications/QA-C-IN-2027-001/attachment/pdf?clientId=QA-C&contractId=QA-CTR&sha256='+'a'.repeat(64);
 await assert.rejects(onRequest({request:new Request(origin+path,{headers:{cookie:'rona_portal_at=synthetic-local-token; rona_portal_rt=synthetic-refresh'},signal:ctl.signal})}),/abort/i);assert.equal(calls.length,1);
 }finally{globalThis.fetch=original;}
});
