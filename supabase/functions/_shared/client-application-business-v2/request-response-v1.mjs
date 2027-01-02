import {requestAuthority} from './published-offer-request-v1.mjs';
// Narrow trusted transport for new optional nonbinding response ledger only.
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const id=/^.+-IN-[0-9]{4}-[0-9]{3,}$/;
const hash=/^[a-f0-9]{64}$/;
const exact=(v,k)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join('|')===[...k].sort().join('|');
const decimal=(v,signed=false)=>typeof v==='string'&&(signed?/^-?[0-9]{1,12}(?:\.[0-9]{1,6})?$/:/^[0-9]{1,12}(?:\.[0-9]{1,6})?$/).test(v);
const txt=(v,n)=>typeof v==='string'&&v===v.trim()&&v.length>0&&v.length<=n&&!/[\x00-\x1f\x7f]/.test(v);
export function validResponsePrice(p){return exact(p,['kind','currency','unitPrice'])&&p.kind==='FIXED'&&/^[A-Z]{3}$/.test(p.currency)&&decimal(p.unitPrice)&&Number(p.unitPrice)>0||exact(p,['kind','currency','indexCode','salePremium','pricingDateBasis'])&&p.kind==='FORMULA'&&/^[A-Z]{3}$/.test(p.currency)&&typeof p.indexCode==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,39}$/.test(p.indexCode)&&decimal(p.salePremium)&&p.pricingDateBasis==='SHIPMENT_DATE';}
export function responseInput(b,admin){
 if(!exact(b,admin?['applicationId','expectedRevision','expectedEventId','expectedTermsSha256','action','price','annualRatePercent','resourceReference','idempotencyKey']:['applicationId','clientId','contractId','expectedRevision','expectedEventId','expectedTermsSha256','action','idempotencyKey'])||!txt(b.applicationId,160)||!id.test(b.applicationId)||!Number.isSafeInteger(b.expectedRevision)||b.expectedRevision<0||b.expectedRevision>999999999||!(b.expectedEventId===null||typeof b.expectedEventId==='string'&&uuid.test(b.expectedEventId))||(b.expectedRevision===0)!==(b.expectedEventId===null)||typeof b.expectedTermsSha256!=='string'||!hash.test(b.expectedTermsSha256)||typeof b.idempotencyKey!=='string'||!/^[A-Za-z0-9._:-]{1,150}$/.test(b.idempotencyKey)||JSON.stringify(b).length>16000)return null;
 if(admin){if(!['DECIDE','REJECT','CONFIRM_RESOURCE','REFUSE_RESOURCE'].includes(b.action)||!(b.resourceReference===null||txt(b.resourceReference,500))||!(b.annualRatePercent===null||decimal(b.annualRatePercent))||!(b.price===null||validResponsePrice(b.price)))return null;
 if(b.action==='DECIDE'&&(b.price===null||b.resourceReference!==null)||b.action!=='DECIDE'&&(b.price!==null||b.annualRatePercent!==null)||b.action!=='CONFIRM_RESOURCE'&&b.resourceReference!==null)return null;
 }else if(!['CLIENT_ACCEPT','CLIENT_DECLINE','ADMIN_ON_BEHALF_ACCEPT','ADMIN_ON_BEHALF_DECLINE'].includes(b.action)||!txt(b.clientId,80)||!txt(b.contractId,120)||b.expectedRevision<1)return null;
 return b;
}
export async function submitRequestResponse(db,c,b,requestId,correlationId,admin){
 if(!responseInput(b,admin)||!uuid.test(requestId)||!uuid.test(correlationId)||!c)return null;
 const a=!admin&&requestAuthority(c),onBehalf=b.action.startsWith('ADMIN_ON_BEHALF_');
 if(onBehalf?!(a?.i):c.impersonation||!Array.isArray(c.roles)||!c.roles.includes(admin?'ADMIN':'CLIENT')||!uuid.test(c.user)||!uuid.test(c.auth)||!uuid.test(c.sid)||c.actorUser!==c.user||c.actorAuth!==c.auth)return null;
 const rows=onBehalf?await db`select portal_private.client_request_admin_on_behalf_response_v1(${a.actor}::uuid,${a.actorAuth}::uuid,${c.sid}::uuid,${c.user}::uuid,${a.i.id}::uuid,${JSON.stringify(b)}::text::jsonb,${requestId}::uuid,${correlationId}::uuid) receipt`:admin?await db`select portal_private.client_request_admin_response_v1(${c.user}::uuid,${c.auth}::uuid,${c.sid}::uuid,null::uuid,${JSON.stringify(b)}::text::jsonb,${requestId}::uuid,${correlationId}::uuid) receipt`:await db`select portal_private.client_request_client_response_v1(${c.user}::uuid,${c.auth}::uuid,${c.sid}::uuid,null::uuid,${JSON.stringify(b)}::text::jsonb,${requestId}::uuid,${correlationId}::uuid) receipt`;
 const r=rows[0]?.receipt;
 return rows.length===1&&exact(r,['eventId','revision','state','termsSha256','nonbindingWorkflow','dealAuthorized'])&&uuid.test(r.eventId)&&Number.isSafeInteger(r.revision)&&r.revision>0&&['COUNTER_PENDING','RESOURCE_PENDING','RESOURCE_CONFIRMED','CLOSED'].includes(r.state)&&hash.test(r.termsSha256)&&r.nonbindingWorkflow===true&&r.dealAuthorized===false?r:null;
}

export function dealDraftInput(b){return exact(b,['applicationId','expectedRevision','expectedEventId','expectedTermsSha256'])&&txt(b.applicationId,160)&&id.test(b.applicationId)&&Number.isSafeInteger(b.expectedRevision)&&b.expectedRevision>0&&b.expectedRevision<=999999999&&typeof b.expectedEventId==='string'&&uuid.test(b.expectedEventId)&&typeof b.expectedTermsSha256==='string'&&hash.test(b.expectedTermsSha256)?b:null;}
// Consent is immutable evidence from the exact selected terms revision, not a
// display inference. Known historical genuine Client kinds remain valid.
function validDraftConsent(r){const c=r?.clientConsent;return exact(c,['kind','revision','eventId','termsSha256','at'])&&['AUTHENTIC_CLIENT_ACCEPTANCE','ORIGINAL_TERMS_ALREADY_REQUESTED','ADMIN_ON_BEHALF'].includes(c.kind)&&Number.isSafeInteger(c.revision)&&c.revision>0&&c.revision<r.revision&&uuid.test(c.eventId)&&c.eventId!==r.eventId&&c.termsSha256===r.termsSha256&&typeof c.at==='string'&&Number.isFinite(Date.parse(c.at))&&typeof r.resource?.at==='string'&&Number.isFinite(Date.parse(r.resource.at))&&Date.parse(c.at)<=Date.parse(r.resource.at);}
export function validDealDraft(r,b){return exact(r,['applicationId','revision','eventId','termsSha256','state','client','contract','terms','planning','resource','clientConsent','amountPreview','missingInputs','nonbinding','dealAuthorized','dealId'])&&r.applicationId===b.applicationId&&r.revision===b.expectedRevision&&r.eventId===b.expectedEventId&&r.termsSha256===b.expectedTermsSha256&&r.state==='RESOURCE_CONFIRMED'&&r.nonbinding===true&&r.dealAuthorized===false&&r.dealId===null&&r.resource?.kind==='OWNER_ATTESTATION'&&r.resource.externalProofVerified===false&&validDraftConsent(r)&&r.planning?.planningOnly===true&&r.planning.actualLoadConfirmed===false&&Array.isArray(r.missingInputs)&&r.missingInputs.includes('OWNER_DEAL_REGISTRATION');}
export async function readDealDraft(db,c,b){
 if(!dealDraftInput(b)||!c||c.impersonation||!Array.isArray(c.roles)||!c.roles.includes('ADMIN')||!uuid.test(c.user)||!uuid.test(c.auth)||!uuid.test(c.sid)||c.actorUser!==c.user||c.actorAuth!==c.auth)return null;
 const rows=await db`select portal_private.client_request_deal_draft_preview_v1(${c.user}::uuid,${c.auth}::uuid,${c.sid}::uuid,null::uuid,${JSON.stringify(b)}::text::jsonb) draft`;
 const r=rows[0]?.draft;
 return rows.length===1&&validDealDraft(r,b)?r:null;
}

export async function readAdminRequestCapabilities(db,c,applicationId){
 if(!txt(applicationId,160)||!id.test(applicationId)||!c||c.impersonation||!Array.isArray(c.roles)||!c.roles.includes('ADMIN')||!uuid.test(c.user)||!uuid.test(c.auth)||!uuid.test(c.sid)||c.actorUser!==c.user||c.actorAuth!==c.auth)return null;
 const rows=await db`select portal_private.client_request_admin_capabilities_v1(${c.user}::uuid,${c.auth}::uuid,${c.sid}::uuid,null::uuid,${applicationId}) data`;const r=rows[0]?.data;
 return rows.length===1&&exact(r,['source','enabled','applicationId','state','revision','eventId','termsSha256','actions'])&&r.source==='RONA_ADMIN_REQUEST_CAPABILITIES_V1'&&r.applicationId===applicationId&&typeof r.enabled==='boolean'&&['REVIEW','COUNTER_PENDING','RESOURCE_PENDING','RESOURCE_CONFIRMED','CLOSED'].includes(r.state)&&Number.isSafeInteger(r.revision)&&r.revision>=0&&(r.state==='REVIEW')===(r.revision===0)&&(r.revision===0?r.eventId===null:uuid.test(r.eventId))&&hash.test(r.termsSha256)&&exact(r.actions,['decide','reject','confirmResource','refuseResource','dealDraftPreview'])&&Object.values(r.actions).every(x=>typeof x==='boolean')&&(r.enabled||!Object.values(r.actions).some(Boolean))&&(!r.actions.decide||r.state==='REVIEW')&&(!r.actions.reject||['REVIEW','COUNTER_PENDING'].includes(r.state))&&(!r.actions.confirmResource||r.state==='RESOURCE_PENDING')&&(!r.actions.refuseResource||r.state==='RESOURCE_PENDING')&&(!r.actions.dealDraftPreview||r.state==='RESOURCE_CONFIRMED')?r:null;
}
