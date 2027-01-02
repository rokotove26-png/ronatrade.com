import assert from 'node:assert/strict';import test from 'node:test';
import {createApplicationBusinessHandler} from '../../supabase/functions/_shared/client-application-business-v2/handler.mjs';
import {safeRequestResponse} from '../../functions/portal/client-published-offer-projection-v1.js';
const id=n=>'90000000-0000-4000-8000-'+String(n).padStart(12,'0'),h='a'.repeat(64);
const direct={user:id(1),auth:id(2),sid:id(3),actorUser:id(1),actorAuth:id(2),roles:['CLIENT'],actorRoles:['CLIENT'],impersonation:null};
const admin={user:id(4),auth:id(5),sid:id(6),actorUser:id(4),actorAuth:id(5),roles:['ADMIN'],actorRoles:['ADMIN'],impersonation:null};
const customer={applicationId:'QA-C-IN-2027-001',clientId:'QA-C',contractId:'QA-CTR',expectedRevision:1,expectedEventId:id(7),expectedTermsSha256:h,action:'CLIENT_ACCEPT',idempotencyKey:'QA-CONSENT'};
const owner={applicationId:customer.applicationId,expectedRevision:0,expectedEventId:null,expectedTermsSha256:h,action:'DECIDE',price:{kind:'FORMULA',currency:'USD',indexCode:'QA_INDEX',salePremium:'3.125',pricingDateBasis:'SHIPMENT_DATE'},annualRatePercent:null,resourceReference:null,idempotencyKey:'QA-OWNER-PROPOSAL'};
const rr={eventId:id(8),revision:2,state:'RESOURCE_PENDING',termsSha256:h,nonbindingWorkflow:true,dealAuthorized:false};
function harness(c,result=rr){const calls=[];const sql=async(q,...a)=>{calls.push({q:q.join('?'),a});return [{receipt:result}]};return {calls,h:createApplicationBusinessHandler(async()=>{throw Error('delegate must not receive response route')},{sql,authenticate:async()=>c,apiRoute:u=>u.pathname})}}
function req(b,isAdmin,header=b.idempotencyKey){return new Request('https://ronaoil.com/v1/'+(isAdmin?'admin':'client')+'/applications/request-response',{method:'POST',headers:{'content-type':'application/json','x-idempotency-key':header},body:JSON.stringify(b)});}
test('new response routes exact Admin and direct-client authority; no fake agreement or impersonation',async()=>{
 let x=harness(admin);assert.equal((await x.h(req(owner,true))).status,200);assert.match(x.calls[0].q,/client_request_admin_response_v1/);assert.deepEqual(JSON.parse(x.calls[0].a[3]),owner);
 x=harness(direct);assert.equal((await x.h(req(customer,false))).status,200);assert.match(x.calls[0].q,/client_request_client_response_v1/);assert.deepEqual(JSON.parse(x.calls[0].a[3]),customer);
 for(const c of [admin,{...direct,actorUser:admin.user},{...direct,impersonation:{id:id(9),subjectMode:'PORTAL_USER'}},{...direct,impersonation:{id:id(9),subjectMode:'ADMIN_ENTITY'}}]){x=harness(c);assert.equal((await x.h(req(customer,false))).status,403);assert.equal(x.calls.length,0);}
 for(const b of [{...owner,action:'CLIENT_ACCEPT'},{...owner,price:{...owner.price,price:8}},{...owner,price:{...owner.price,salePremium:'-1'}},{...owner,annualRatePercent:0},{...owner,expectedRevision:1},{...owner,resourceReference:'QA extra'},{...owner,basis:'CPT'},{...owner,dealAuthorized:true}]){x=harness(admin);assert.equal((await x.h(req(b,true))).status,400);assert.equal(x.calls.length,0)}
 x=harness(admin);assert.equal((await x.h(req(owner,true,'wrong'))).status,400);assert.equal(x.calls.length,0);
 x=harness(direct,{...rr,dealAuthorized:true});assert.equal((await x.h(req(customer,false))).status,403);
});
test('safe response projection retains formula, exact consent and only owner attestation, rejects fake legacy money',()=>{
 const t={product:'QA product',transport:'RAIL',originCountryCode:'AA',basis:'DAP',destination:{kind:'PUBLISHED',countryCode:'BB',name:'QA station',stationCode:null},quantityTonnes:'55.125',vehicleCount:2,deliveryPeriod:{from:'2027-01-01',to:'2027-01-30'},consignee:null,consigneeDestination:null,payment:{kind:'PUBLISHED',option:{advancePercent:20,balancePercent:80,balanceTrigger:'DAP_DELIVERY'},bankingDays:null,prepaymentPercent:20,deferralDays:null},price:owner.price,annualRatePercent:null,dayCountBasis:null};
 const r={state:'RESOURCE_PENDING',revision:2,eventId:id(8),terms:t,termsSha256:h,originalTerms:t,originalTermsSha256:h,originalSourceCurrent:true,rateBase:null,clientConsent:{kind:'AUTHENTIC_CLIENT_ACCEPTANCE',revision:2,eventId:id(8),termsSha256:h,at:'2027-01-01T10:00:00.123456Z'},resource:null,termsAgreed:true,amountPreview:null,dealAuthorized:false,closed:false};
 const a={product:t.product,application_price:null,price_is_agreed:false,request_response:r};assert.deepEqual(safeRequestResponse(a),{request_response:r});
 for(const invalid of [{...r,dealAuthorized:true},{...r,clientConsent:null},{...r,resource:{kind:'OWNER_ATTESTATION',revision:2,eventId:id(8),at:'2027-01-01T10:00:00Z'}},{...r,terms:{...t,price:{...t.price,provider:'PRIVATE'}}},{...r,termsSha256:'0'.repeat(64)}])assert.throws(()=>safeRequestResponse({...a,request_response:invalid}),/PROJECTION_CONFLICT/);
 assert.throws(()=>safeRequestResponse({...a,application_price:1}),/PROJECTION_CONFLICT/);
});
test('read-only Deal draft requires current direct Admin and exact immutable resource CAS; no registration write',async()=>{
 const b={applicationId:customer.applicationId,expectedRevision:3,expectedEventId:id(9),expectedTermsSha256:h};
 const d={applicationId:b.applicationId,revision:b.expectedRevision,eventId:b.expectedEventId,termsSha256:h,state:'RESOURCE_CONFIRMED',client:{clientId:'QA-C',legalName:'QA COMPANY'},contract:{contractId:'QA-CTR',externalNumber:'QA-EXT',status:'ACTIVE',effectiveFrom:null,effectiveTo:null},terms:{price:owner.price},planning:{planningOnly:true,actualLoadConfirmed:false},resource:{kind:'OWNER_ATTESTATION',externalProofVerified:false,at:'2031-01-30T12:00:00Z'},clientConsent:{kind:'AUTHENTIC_CLIENT_ACCEPTANCE',revision:2,eventId:id(15),termsSha256:h,at:'2031-01-30T10:00:00Z'},amountPreview:null,missingInputs:['OWNER_DEAL_REGISTRATION','VERIFIED_SHIPMENT_DATE_INDEX_OBSERVATION'],nonbinding:true,dealAuthorized:false,dealId:null};
 const calls=[];const make=(c,result=d)=>createApplicationBusinessHandler(async()=>{throw Error('delegate must not receive draft route')},{sql:async(q,...a)=>{calls.push({q:q.join('?'),a});return [{draft:result}]},authenticate:async()=>c,apiRoute:u=>u.pathname});
 const request=x=>new Request('https://ronaoil.com/v1/admin/applications/deal-draft-preview',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(x)});
 let result=await make(admin)(request(b));assert.equal(result.status,200);assert.deepEqual(await result.json(),{ok:true,draft:d});assert.match(calls[0].q,/^select portal_private.client_request_deal_draft_preview_v1/);assert.deepEqual(JSON.parse(calls[0].a[3]),b);assert.equal(result.headers.get('cache-control'),'no-store');
 const n=calls.length;for(const c of [direct,{...admin,actorUser:direct.user},{...admin,impersonation:{id:id(11)}}])assert.equal((await make(c)(request(b))).status,403);
 for(const body of [{...b,expectedRevision:0},{...b,expectedEventId:null},{...b,dealAuthorized:true},{...b,expectedTermsSha256:'bad'}])assert.equal((await make(admin)(request(body))).status,400);
 assert.equal(calls.length,n);assert.equal((await make(admin,{...d,dealAuthorized:true})(request(b))).status,403);assert.equal((await make(admin,{...d,dealId:'DEAL-QA'})(request(b))).status,403);
 for(const kind of ['ORIGINAL_TERMS_ALREADY_REQUESTED','ADMIN_ON_BEHALF']){const x=make(admin,{...d,clientConsent:{...d.clientConsent,kind}});assert.equal((await x(request(b))).status,200);}
 for(const bad of [{kind:'FAKE'},{termsSha256:'f'.repeat(64)},{revision:d.revision},{eventId:d.eventId},{at:'2031-01-30T13:00:00Z'}]){const x=make(admin,{...d,clientConsent:{...d.clientConsent,...bad}});assert.equal((await x(request(b))).status,403);}

});
test('actual Admin capability is direct scope and exact per-request state; manual hold cannot fake DECIDE',async()=>{
 const cap={source:'RONA_ADMIN_REQUEST_CAPABILITIES_V1',enabled:true,applicationId:customer.applicationId,state:'REVIEW',revision:0,eventId:null,termsSha256:h,actions:{decide:false,reject:true,confirmResource:false,refuseResource:false,dealDraftPreview:false}};
 const calls=[];const make=(c,result=cap)=>createApplicationBusinessHandler(async()=>{throw Error('delegate must not receive Admin capability')},{sql:async(q,...a)=>{calls.push(q.join('?'));return [{data:result}]},authenticate:async()=>c,apiRoute:u=>u.pathname});const req=new Request('https://ronaoil.com/v1/admin/applications/request-capabilities?applicationId='+customer.applicationId);
 const res=await make(admin)(req);assert.equal(res.status,200);assert.deepEqual(await res.json(),{ok:true,data:cap});assert.match(calls[0],/client_request_admin_capabilities_v1/);assert.equal(res.headers.get('cache-control'),'no-store');const n=calls.length;assert.equal((await make(direct)(req)).status,403);assert.equal((await make({...admin,impersonation:{id:id(9)}})(req)).status,403);assert.equal((await make(admin)(new Request(req.url+'&unexpected=x'))).status,400);assert.equal(calls.length,n);
 assert.equal((await make(admin,{...cap,actions:{...cap.actions,dealDraftPreview:true}})(req)).status,403);assert.equal((await make(admin,{...cap,enabled:false})(req)).status,403);
});
test('explicit Admin-on-behalf action binds authenticated actor, effective user, exact Client preview and rejects direct/agent/ambiguous roles',async()=>{
 const b={...customer,action:'ADMIN_ON_BEHALF_ACCEPT'};
 const preview={...direct,auth:admin.auth,sid:admin.sid,actorUser:admin.user,actorAuth:admin.auth,actorRoles:['ADMIN'],impersonation:{id:id(9),subjectMode:'PORTAL_USER',readOnly:false,effectiveRole:'CLIENT',effectiveUserId:direct.user,targetClientKey:id(10),targetAgentPersonKey:null}};
 for(const c of [preview,{...preview,user:admin.user,impersonation:{...preview.impersonation,subjectMode:'ADMIN_ENTITY',readOnly:true,effectiveUserId:admin.user}}]){
  const x=harness(c);assert.equal((await x.h(req(b,false))).status,200);assert.match(x.calls[0].q,/client_request_admin_on_behalf_response_v1/);assert.deepEqual(x.calls[0].a.slice(0,5),[admin.user,admin.auth,admin.sid,c.user,id(9)]);assert.deepEqual(JSON.parse(x.calls[0].a[5]),b);
  assert.equal((await x.h(req(customer,false))).status,403);assert.equal(x.calls.length,1);
 }
 for(const c of [admin,direct,{...preview,actorRoles:['CLIENT']},{...preview,impersonation:{...preview.impersonation,effectiveRole:'AGENT',targetAgentPersonKey:id(11)}},{...preview,impersonation:{...preview.impersonation,subjectMode:'ADMIN_ENTITY',readOnly:true}}]){
  const x=harness(c);assert.equal((await x.h(req(b,false))).status,403);assert.equal(x.calls.length,0);
 }
});
