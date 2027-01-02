import {safePublishedOfferRequest,safeAlternativeInquiryRequest,safeRequestResponse,safeMonitoringRegistration} from '../client-published-offer-projection-v1.js';
import { validateApplicationProjection, projectionFromData } from '../application-business-contract-v2.js';
const SUPABASE_URL='https://sxawrwzeobaqwwmlkzws.supabase.co';
const SUPABASE_PUBLISHABLE_KEY='sb_publishable_W2MxTx00ILiugSyZKp8uyQ_zBzcyorL';
const PORTAL_API=`${SUPABASE_URL}/functions/v1/rona-portal-api`;
const CANDIDATE_API=`${SUPABASE_URL}/functions/v1/rona-portal-api-candidate-20260817`;
// Existing production slot hosts the canonical Client deal-document service while the project Edge Function quota is full.
const CLIENT_DEAL_DOCUMENTS_API=`${SUPABASE_URL}/functions/v1/rona-temp-upload-order-20260816`;
const CLIENT_CLOSEOUT_API=`${SUPABASE_URL}/functions/v1/rona-owner-acceptance`;
const EDGE_REGION='eu-central-1';
const ACCESS_COOKIE='rona_portal_at';
const REFRESH_COOKIE='rona_portal_rt';
const IMPERSONATION_COOKIE='rona_admin_imp';
const UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PREVIEW_SELECTOR='PR431_PREVIEW_HOST_SELECTOR_V2_AUTHORITATIVE';
const SECURITY_HEADERS=Object.freeze({'cache-control':'no-store, no-cache, must-revalidate','pragma':'no-cache','referrer-policy':'no-referrer','x-content-type-options':'nosniff','x-frame-options':'DENY','permissions-policy':'camera=(), microphone=(), geolocation=(), payment=()','cross-origin-opener-policy':'same-origin','cross-origin-resource-policy':'same-origin'});
const EXTERNAL_DOCUMENT_TYPES=new Set(['CONTRACT','КОНТРАКТ','ADDENDUM','SIGNED_ADDENDUM','INVOICE','CLOSING_DOCUMENT']);
const AGENT_AMOUNT_VISIBLE_STAGES=new Set(['APPROVED','PAYABLE_CONFIRMED','PAID']);
function parseCookies(header){const out={};for(const item of String(header||'').split(';')){const i=item.indexOf('=');if(i<1)continue;const k=item.slice(0,i).trim(),v=item.slice(i+1).trim();if(k)out[k]=v}return out}
function accessCookie(token,maxAge=3600){return `${ACCESS_COOKIE}=${token}; Max-Age=${Math.max(0,Number(maxAge)||0)}; Path=/portal; Secure; HttpOnly; SameSite=Lax`}
function refreshCookie(token,maxAge=604800){return `${REFRESH_COOKIE}=${token}; Max-Age=${Math.max(0,Number(maxAge)||0)}; Path=/portal; Secure; HttpOnly; SameSite=Lax`}
function clearCookies(){return[`${ACCESS_COOKIE}=; Max-Age=0; Path=/portal; Secure; HttpOnly; SameSite=Lax`,`${REFRESH_COOKIE}=; Max-Age=0; Path=/portal; Secure; HttpOnly; SameSite=Lax`]}
function tokenCookies(t){const e=Math.min(Math.max(Number(t?.expires_in||3600),60),7200);return[accessCookie(t.access_token,e),refreshCookie(t.refresh_token,604800)]}
function secureHeaders(base=new Headers()){const h=new Headers(base);for(const[k,v]of Object.entries(SECURITY_HEADERS))h.set(k,v);h.delete('access-control-allow-origin');h.delete('access-control-allow-credentials');h.delete('content-length');h.delete('etag');return h}
function json(body,status=200,cookies=[]){const h=secureHeaders(new Headers({'content-type':'application/json; charset=utf-8'}));for(const c of cookies)h.append('set-cookie',c);return new Response(JSON.stringify(body),{status,headers:h})}
function sameOrigin(request){const u=new URL(request.url),origin=request.headers.get('origin');if(origin)return origin===u.origin;const ref=request.headers.get('referer');if(!ref)return ['GET','HEAD'].includes(request.method);try{return new URL(ref).origin===u.origin}catch{return false}}
async function authRefresh(refreshToken,signal){signal?.throwIfAborted();const r=await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`,{method:'POST',headers:{apikey:SUPABASE_PUBLISHABLE_KEY,'content-type':'application/json'},body:JSON.stringify({refresh_token:refreshToken}),...(signal?{signal}:{})});signal?.throwIfAborted();const data=await r.json().catch(()=>({}));signal?.throwIfAborted();return{ok:r.ok,data}}
function hostName(host){return String(host||'').trim().toLowerCase()}
function isProductionHost(host){return hostName(host)==='rona-trade-public.pages.dev'}
function isPreviewHost(host){const h=hostName(host);return h.endsWith('.rona-trade-public.pages.dev')&&!isProductionHost(h)}
function isCandidateOverlayRead(path,method){return method==='GET'&&(path==='/v1/client/bootstrap'||path==='/v1/client/context')}
function backendSelection(_context,url,path,method){
  const overlayRead=isCandidateOverlayRead(path,method),host=url?.hostname||'';
  if(method==='GET'&&path==='/v1/client/rail-canonical')return{slot:'candidate',fn:'rona-portal-api-candidate-20260817',base:CANDIDATE_API,selector:'CLIENT_RAIL_ISOLATED_BACKEND_V1'};
  if(method==='GET'&&path==='/v1/client/deal-state')return{slot:'candidate',fn:'rona-portal-api-candidate-20260817',base:CANDIDATE_API,selector:'CLIENT_DEAL_STATE_CANONICAL_V1'};
  if(overlayRead&&isPreviewHost(host))return{slot:'candidate',fn:'rona-portal-api-candidate-20260817',base:CANDIDATE_API,selector:PREVIEW_SELECTOR};
  return{slot:'production',fn:'rona-portal-api',base:PORTAL_API,selector:isProductionHost(host)?'PRODUCTION_HOST_PIN':'PRODUCTION_DEFAULT'};
}
function clientTransport(row){const v=row?.v;if(v!=='rail'&&v!=='road')return{};return{v,...(v==='road'&&typeof row?.destination_address==='string'?{destination_address:row.destination_address}:{}),...(v==='road'&&Number.isSafeInteger(row?.wag)&&row.wag>0?{wag:row.wag}:{}),...(v==='road'&&typeof row?.gu==='string'?{gu:row.gu}:{})}}
function safePrice(p){return{id:p?.id??p?.publication_item_id??null,publication_item_id:p?.publication_item_id??p?.id??null,publication_id:p?.publication_id??null,product:p?.product??null,producer:p?.producer??null,basis:p?.basis??null,final_station:p?.final_station??null,sale_price:p?.sale_price??p?.price??null,price:p?.price??p?.sale_price??null,currency:p?.currency??null,payment_terms:p?.payment_terms??null,commercial_terms:p?.commercial_terms??null,published_at:p?.published_at??null,valid_from:p?.valid_from??null,valid_to:p?.valid_to??null,delivery_period_from:p?.delivery_period_from??null,delivery_period_to:p?.delivery_period_to??null}}
function safePriceAuthority(a){const publicationStatus=String(a?.publication_status??'').toUpperCase(),publicationAuthority=String(a?.publication_authority_state??'').toUpperCase(),publicationLifecycle=String(a?.publication_lifecycle_state??'').toUpperCase(),itemAuthority=String(a?.item_authority_state??'').toUpperCase(),itemLifecycle=String(a?.item_lifecycle_state??'').toUpperCase(),businessStatus=String(a?.business_status??'').toUpperCase();if(publicationStatus!=='PUBLISHED'||!['CONFIRMED','VERIFIED'].includes(publicationAuthority)||publicationLifecycle!=='ACTIVE'||!['CONFIRMED','VERIFIED'].includes(itemAuthority)||itemLifecycle!=='ACTIVE'||businessStatus!=='PUBLISHED'||a?.publish_client!==true)return null;return{publication_item_id:a?.publication_item_id??null,publication_id:a?.publication_id??null,publication_status:publicationStatus,publication_authority_state:publicationAuthority,publication_lifecycle_state:publicationLifecycle,item_authority_state:itemAuthority,item_lifecycle_state:itemLifecycle,product:a?.product??null,producer:a?.producer??null,supplier:a?.supplier??null,snapshot_basis:a?.snapshot_basis??null,final_station:a?.final_station??null,snapshot_price:a?.snapshot_price??null,snapshot_currency:a?.snapshot_currency??null,payment_terms:a?.payment_terms??null,commercial_terms:a?.commercial_terms??null,business_status:businessStatus,publish_client:true,client_published_at:a?.client_published_at??null,updated_at:a?.updated_at??null}}
function safeDocument(d,{includeStorage=false}={}){const type=String(d?.document_type??d?.documentType??d?.type??'').toUpperCase();if(type&&type!=='CMR'&&!EXTERNAL_DOCUMENT_TYPES.has(type))return null;const authority=String(d?.authority_state??d?.authorityState??'');if(authority&&!['VERIFIED','CONFIRMED'].includes(authority))return null;const lifecycle=String(d?.lifecycle_state??d?.lifecycleState??'');if(lifecycle&&lifecycle!=='ACTIVE')return null;const out={document_id:d?.document_id??d?.documentId??null,document_type:type||null,authoritative_filename:d?.authoritative_filename??d?.filename??null,deal_id:d?.deal_id??d?.dealId??null,lifecycle_state:lifecycle||'ACTIVE',authority_state:authority||null,updated_at:d?.updated_at??null};if(includeStorage)out.storage_object_id=d?.storage_object_id??d?.storageObjectId??null;return out}
function safeApplicationPdf(a){const d=a?.application_attachment;return d&&Object.keys(d).sort().join('|')==='filename|sha256|size|version'&&typeof d.filename==='string'&&d.filename===d.filename.trim()&&/^.+\.pdf$/i.test(d.filename)&&!/[\x00-\x1f\x7f/\\<>:"|?*]/.test(d.filename)&&new TextEncoder().encode(d.filename).length<=255&&/^[a-f0-9]{64}$/.test(d.sha256)&&Number.isSafeInteger(d.size)&&d.size>=12&&d.size<=16777216&&d.version===1?{application_attachment:{filename:d.filename,sha256:d.sha256,size:d.size,version:1}}:{};}
function safeClientApplication(a){return {...safeApplicationPdf(a),...safePublishedOfferRequest(a),...safeAlternativeInquiryRequest(a),...safeRequestResponse(a),...safeMonitoringRegistration(a),application_id:a?.application_id??null,business_contract:a?.business_contract??null,record_kind:a?.record_kind??null,client_id:a?.client_id??null,client_name:a?.client_name??null,legal_name:a?.legal_name??null,contract_id:a?.contract_id??null,product:a?.product??null,quantity_tonnes:a?.quantity_tonnes??null,delivery_period_from:a?.delivery_period_from??null,delivery_period_to:a?.delivery_period_to??null,delivery_basis:a?.delivery_basis??null,destination:a?.destination??null,payment_terms:a?.payment_terms??null,price_mode:['ACCEPT_PUBLISHED_PRICE','CLIENT_PROPOSED_PRICE','REQUEST_DELIVERED_PRICE','REQUEST_PUBLISHED_OFFER','REQUEST_ALTERNATIVE_INQUIRY'].includes(a?.price_mode)?a.price_mode:null,application_price:a?.application_price??null,application_currency:a?.application_currency??null,price_is_agreed:a?.price_is_agreed??null,price_is_owner_agreed:a?.price_is_owner_agreed??null,price_source:a?.price_source??null,price_unit:a?.price_unit??null,counter_offer_active:a?.counter_offer_active??null,counter_price:a?.counter_price??null,counter_currency:a?.counter_currency??null,client_counter_response:a?.client_counter_response??null,supplier_approved_at:a?.supplier_approved_at??null,resource_status:a?.resource_status??null,resource_label:a?.resource_label??null,resource_source:a?.resource_source??null,resource_confirmed_at:a?.resource_confirmed_at??null,status:a?.status??null,owner_status:a?.owner_status??null,business_bucket:a?.business_bucket??null,lifecycle_state:a?.lifecycle_state??null,deal_id:a?.deal_id??null,submitted_at:a?.submitted_at??null,updated_at:a?.updated_at??null,intake_id:a?.intake_id??null,durable_id:a?.durable_id??null,source_id:a?.source_id??null}}
function safeCompanyMetrics(m){if(!m||typeof m!=='object')return null;return{applications_total:m.applications_total??null,deals_total:m.deals_total??null,monitoring_deals_total:Number.isSafeInteger(m.monitoring_deals_total)&&m.monitoring_deals_total>=0?m.monitoring_deals_total:null,documents_total:m.documents_total??null,documents_predicate:m.documents_predicate??null,source:m.source??null}}
function safeSignedContract(c){if(!c||typeof c!=='object')return null;return{document_id:c.document_id??null,storage_object_id:c.storage_object_id??null,authoritative_filename:c.authoritative_filename??null}}
function safeCompanyDirectoryEntry(d){if(!d||typeof d!=='object')return null;return{client_id:d.client_id??null,legal_name:d.legal_name??null,registration_country:d.registration_country??null,registered_address:d.registered_address??null,contact_phone:d.contact_phone??null,contract_id:d.contract_id??null,current_external_contract_number:d.current_external_contract_number??null,contract_status:d.contract_status??null,effective_from:d.effective_from??null,effective_to:d.effective_to??null,applications_total:d.applications_total??null,deals_total:d.deals_total??null,monitoring_deals_total:Number.isSafeInteger(d.monitoring_deals_total)&&d.monitoring_deals_total>=0?d.monitoring_deals_total:null,documents_total:d.documents_total??null,documents_predicate:d.documents_predicate??null,source:d.source??null,current_signed_contract:safeSignedContract(d.current_signed_contract)}}
function safeClientContext(data){const out={};if(data?.projection_contract)out.projection_contract=data.projection_contract;if(data?.contract)out.contract={client_id:data.contract.client_id??null,legal_name:data.contract.legal_name??null,contract_id:data.contract.contract_id??data.contract.contractId??null,current_external_contract_number:data.contract.current_external_contract_number??data.contract.currentExternalContractNumber??null,contract_status:data.contract.contract_status??data.contract.status??null,effective_from:data.contract.effective_from??null,effective_to:data.contract.effective_to??null,verification_status:'CONFIRMED_CURRENT',verification_source:'AUTHORITATIVE_CONTRACT_ACCESS_GATE'};validateApplicationProjection(projectionFromData(data));out.application_business_contract=data.application_business_contract;out.application_kpi=data.application_kpi;out.applications=(Array.isArray(data?.applications)?data.applications:[]).map(a=>({...safeClientApplication(a),...clientTransport(a)}));if(data?.application)out.application=safeClientApplication(data.application);out.deals=(Array.isArray(data?.deals)?data.deals:[]).map(d=>({deal_id:d?.deal_id??d?.dealId??null,...clientTransport(d),business_status:d?.business_status??d?.status??null,status:d?.business_status??d?.status??null,lifecycle_state:d?.lifecycle_state??null,accounting_closure_status:d?.accounting_closure_status??null,client_deal_stage:d?.client_deal_stage??null,client_deal_stage_label:d?.client_deal_stage_label??null,client_deal_stage_source:d?.client_deal_stage_source??null,post_rail_completion_attention:d?.post_rail_completion_attention===true,rail_monitoring_completed_at:d?.rail_monitoring_completed_at??null,stage:d?.stage??null,current_status:d?.current_status??null,current_status_label:d?.current_status_label??null,status_source:d?.status_source??null,payment_status:d?.payment_status??null,payment_label:d?.payment_label??null,payment_received_amount:d?.payment_received_amount??null,payment_obligation_amount:d?.payment_obligation_amount??null,payment_currency:d?.payment_currency??null,payment_percent:d?.payment_percent??null,payment_source:d?.payment_source??null,client_payments_monitoring_active:d?.client_payments_monitoring_active??null,client_payments_monitoring_exclusion_reason:d?.client_payments_monitoring_exclusion_reason??null,client_payments_monitoring_source:d?.client_payments_monitoring_source??null,closeout_stage:d?.closeout_stage??null,closeout_product_status:d?.closeout_product_status??null,closeout_product_status_label:d?.closeout_product_status_label??null,closeout_projection_state:d?.closeout_projection_state??null,closeout_actual_quantity_tonnes:d?.closeout_actual_quantity_tonnes??null,closeout_deal_unit_price:d?.closeout_deal_unit_price??null,closeout_currency:d?.closeout_currency??null,closeout_paid_amount:d?.closeout_paid_amount??null,closeout_actual_amount:d?.closeout_actual_amount??null,closeout_balance_amount:d?.closeout_balance_amount??null,closeout_balance_direction:d?.closeout_balance_direction??null,closeout_contract_number:d?.closeout_contract_number??null,closeout_delivery_basis:d?.closeout_delivery_basis??null,closeout_product:d?.closeout_product??null,closeout_quantity_source:d?.closeout_quantity_source??null,closeout_price_source:d?.closeout_price_source??null,closeout_projection_source:d?.closeout_projection_source??null,resource_status:d?.resource_status??null,resource_label:d?.resource_label??null,resource_source:d?.resource_source??null,passport_amount:d?.passport_amount??null,passport_currency:d?.passport_currency??null,passport_amount_source:d?.passport_amount_source??null,passport_application_id:d?.passport_application_id??null,opened_at:d?.opened_at??null,closed_at:d?.closed_at??null,updated_at:d?.updated_at??null}));out.documents=(Array.isArray(data?.documents)?data.documents:[]).map(d=>safeDocument(d,{includeStorage:true})).filter(Boolean);out.payments=(Array.isArray(data?.payments)?data.payments:[]).map(p=>({payment_id:p?.payment_id??p?.paymentId??null,deal_id:p?.deal_id??p?.dealId??null,amount:p?.amount??null,currency:p?.currency??null,bank_fact_status:p?.bank_state??p?.payment_bank_state??p?.bankFactStatus??null,bank_confirmed_at:p?.bank_confirmed_at??p?.confirmed_at??null,payment_at:p?.payment_at??null,received_at:p?.received_at??p?.payment_at??null,updated_at:p?.updated_at??null}));out.prices=[];if(out.contract&&data?.contract?.road_monitoring_supported===true)out.contract.road_monitoring_supported=true;const metrics=safeCompanyMetrics(data?.company_metrics);if(metrics)out.company_metrics=metrics;out.shipments=[];out.railPublicationGate={status:'FAIL_CLOSED',reason:'AUTHORITATIVE_SHIPMENT_REQUIRED'};return out}
function safeClientBootstrap(data){const contexts=(Array.isArray(data?.contexts)?data.contexts:[]).map(c=>({client_id:c?.client_id??null,legal_name:c?.legal_name??null,registration_country:c?.registration_country??null,registered_address:c?.registered_address??null,contact_phone:c?.contact_phone??null,contract_id:c?.contract_id??null,current_external_contract_number:c?.current_external_contract_number??null,contract_status:c?.contract_status??null,effective_from:c?.effective_from??null,effective_to:c?.effective_to??null,verification_status:'CONFIRMED_CURRENT',verification_source:'AUTHORITATIVE_CONTRACT_ACCESS_GATE'}));const price_authority=[];const company_directory=(Array.isArray(data?.company_directory)?data.company_directory:[]).map(safeCompanyDirectoryEntry).filter(Boolean);return{generated_at:data?.generated_at??null,data_contract:data?.data_contract??null,requires_context_selection:Boolean(data?.requires_context_selection??contexts.length>1),contexts,price_authority,company_directory,company_directory_source:data?.company_directory_source??null}}
function safeAgentSettlement(s){const stage=String(s?.stage??s?.settlement_state??s?.status??'');const visible=AGENT_AMOUNT_VISIBLE_STAGES.has(stage);return{dealId:s?.dealId??s?.deal_id??null,clientId:s?.clientId??s?.client_id??null,stage,amount:visible?(s?.amount??null):null,currency:visible?(s?.currency??null):null,publicModel:s?.publicModel??s?.calculation_basis??null,calculationVisible:visible&&Boolean(s?.calculationVisible??s?.calculatedAmountVisible??s?.amount!=null),paymentObligationConfirmed:!!(s?.paymentObligationConfirmed??s?.payable_confirmed_at),paymentFactConfirmed:!!(s?.paymentFactConfirmed??s?.paid_at),agentPersonId:s?.agentPersonId??null,updatedAt:s?.updatedAt??s?.updated_at??null}}
function safeAgentDocument(d){if(!d||typeof d!=='object')return null;const type=String(d?.documentType??d?.document_type??d?.type??'').toUpperCase();if(type&&!EXTERNAL_DOCUMENT_TYPES.has(type))return null;return{documentId:d?.documentId??d?.document_id??null,documentType:type||null,type:type||null,clientId:d?.clientId??d?.client_id??null,contractId:d?.contractId??d?.contract_id??null,dealId:d?.dealId??d?.deal_id??null,authoritativeFilename:d?.authoritativeFilename??d?.authoritative_filename??null,status:d?.status??null,agentPersonId:d?.agentPersonId??null,updatedAt:d?.updatedAt??d?.updated_at??null}}
function safeAgentMessage(m){if(!m||typeof m!=='object')return null;return{eventId:m?.eventId??m?.event_id??null,agentPersonId:m?.agentPersonId??m?.agent_person_id??null,subject:m?.subject??null,text:m?.text??m?.message??null,relatedObject:m?.relatedObject??m?.related_object??null,direction:m?.direction??null,processingState:m?.processingState??m?.processing_state??null,acknowledgementState:m?.acknowledgementState??m?.acknowledgement_state??null,createdAt:m?.createdAt??m?.created_at??null,updatedAt:m?.updatedAt??m?.updated_at??null}}
// Only owner-approved metadata; never expose storage/contract/deal identifiers.
const validContractDate=v=>v===null||(typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v);
function projectAgentClientContract(v){
 if(!v||typeof v.number!=='string'||!v.number.trim()||v.number.length>320||v.status!=='ACTIVE'||!validContractDate(v.effectiveFrom)||!validContractDate(v.effectiveTo)||(v.effectiveFrom&&v.effectiveTo&&v.effectiveFrom>v.effectiveTo))return null;
 return {number:v.number.trim(),status:v.status,effectiveFrom:v.effectiveFrom,effectiveTo:v.effectiveTo};
}
function safeAgentBootstrap(data){
  const legal=data?.legalEntity&&typeof data.legalEntity==='object'?{id:data.legalEntity.id??null,name:data.legalEntity.name??null}:null;
  const clients=(Array.isArray(data?.clients)?data.clients:[]).map(x=>({clientId:x?.clientId??x?.client_id??null,name:x?.name??x?.legalName??x?.legal_name??null,deals:Array.isArray(x?.deals)?x.deals.map(String):[],agentPersonId:x?.agentPersonId??null}));
  const deals=(Array.isArray(data?.deals)?data.deals:[]).map(d=>({dealId:d?.dealId??d?.deal_id??null,clientId:d?.clientId??d?.client_id??null,contractId:d?.contractId??d?.contract_id??null,status:d?.status??d?.business_status??null,financeStatus:d?.financeStatus??null,accountingClosureStatus:d?.accountingClosureStatus??null,openedAt:d?.openedAt??d?.opened_at??null,closedAt:d?.closedAt??d?.closed_at??null,agentPersonId:d?.agentPersonId??null}));
  const applications=(Array.isArray(data?.applications)?data.applications:[]).map(a=>({applicationId:a?.applicationId??a?.application_id??null,dealId:a?.dealId??a?.deal_id??null,clientId:a?.clientId??a?.client_id??null,product:a?.product??null,qty:a?.qty??a?.quantity_tonnes??null,status:a?.status??null,agentPersonId:a?.agentPersonId??null}));
  const directoryStatus=['READY','AMBIGUOUS','NOT_AVAILABLE'].includes(data?.directoryStatus)?data.directoryStatus:'NOT_AVAILABLE';
  const directoryClients=directoryStatus==='READY'&&Array.isArray(data?.directoryClients)?data.directoryClients.filter(x=>typeof x?.clientId==='string'&&typeof x?.name==='string').map(x=>({clientId:x.clientId,name:x.name,country:typeof x.country==='string'?x.country:null,deals:Array.isArray(x.deals)?x.deals.map(String):[],contract:projectAgentClientContract(x.contract)})):[];
  const directoryLegalEntity=directoryStatus==='READY'&&data?.directoryLegalEntity&&typeof data.directoryLegalEntity==='object'?{id:data.directoryLegalEntity.id??null,name:data.directoryLegalEntity.name??null}:null;
  const out={
    userId:data?.userId??null,
    agentPersonId:data?.agentPersonId??null,
    directoryStatus,directoryClients,directoryLegalEntity,
    displayAlias:data?.displayAlias??null,
    legalEntity:legal,
    dataUpdatedAt:data?.dataUpdatedAt??null,
    clients,
    deals,
    applications,
    settlements:(Array.isArray(data?.settlements)?data.settlements:[]).map(safeAgentSettlement),
    economics:[],
    documents:(Array.isArray(data?.documents)?data.documents:[]).map(safeAgentDocument).filter(Boolean),
    messages:(Array.isArray(data?.messages)?data.messages:[]).map(safeAgentMessage).filter(Boolean)
  };
  out.pricePublication={publicationStatus:'NOT_PUBLISHED',items:[]};
  return out
}
function safeAgentPayment(data){return{paymentId:data?.paymentId??data?.payment_id??null,dealId:data?.dealId??data?.deal_id??null,amount:data?.amount??null,currency:data?.currency??null,bankFactStatus:data?.bankFactStatus??data?.bank_state??data?.payment_bank_state??null,bankConfirmedAt:data?.bankConfirmedAt??data?.bank_confirmed_at??null,receivedAt:data?.receivedAt??data?.received_at??data?.payment_at??null}}
function isClientDealDocumentsPath(path){return path==='/v1/client/deal-documents/state'||/^\/v1\/client\/deals\/DEAL-\d{4}-\d{3,}\/documents\/[^/]+\/downloaded$/.test(path)||/^\/v1\/client\/deals\/DEAL-\d{4}-\d{3,}\/signed-addendum$/.test(path)}
function isSignedAddendumUpload(path,method){return method==='POST'&&/^\/v1\/client\/deals\/DEAL-\d{4}-\d{3,}\/signed-addendum$/.test(path)}
function isClientCloseoutPath(path){return /^\/v1\/client\/deals\/DEAL-\d{4}-\d{3,}\/closeout-documents(?:\/(?:delivery-stamp|empty-wagons))?$/.test(path)||/^\/v1\/client\/documents\/[^/]+\/download$/.test(path)}
function isClientCloseoutUpload(path,method){return method==='POST'&&/^\/v1\/client\/deals\/DEAL-\d{4}-\d{3,}\/closeout-documents\/(delivery-stamp|empty-wagons)$/.test(path)}
function clientCloseoutOwnerPath(path){return path.replace(/^\/v1(?=\/client\/)/,'')}
const CLIENT_EXECUTION_EXIT_EDGE_CONTRACT='CLIENT_DEAL_RAIL_COMPLETION_ATTENTION_AND_PAYMENTS_EXIT_EDGE_V2';
function finiteMoney(value){const n=Number(value);return Number.isFinite(n)?n:null}
function clientDealTerminalForExit(deal){const business=String(deal?.business_status||deal?.current_status||'').trim().toUpperCase(),accounting=String(deal?.accounting_closure_status||'').trim().toUpperCase(),life=String(deal?.lifecycle_state||'').trim().toUpperCase();return['CLOSED','COMPLETED','DONE','CANCELLED','RESOURCE_DENIED','REJECTED'].includes(business)||['CLOSED','COMPLETED','DONE'].includes(accounting)||['ARCHIVED','SUPERSEDED'].includes(life)||Boolean(deal?.closed_at)}
function clientDealFullyPaidForExit(deal){const total=finiteMoney(deal?.payment_obligation_amount),received=finiteMoney(deal?.payment_received_amount),remaining=finiteMoney(deal?.payment_remaining_amount),percent=finiteMoney(deal?.payment_percent),source=String(deal?.payment_source||'').trim().toUpperCase(),authority=String(deal?.payment_authority_state||'').trim().toUpperCase(),status=String(deal?.payment_status||'').trim().toUpperCase();if(status!=='PAID'||total===null||total<=0||received===null||received+0.01<total)return false;if(source==='FINANCE_V7_AUTHORITATIVE')return authority==='AUTHORITATIVE'&&remaining!==null&&Math.abs(remaining)<=0.01;if(source==='OWNER_DEAL_FINANCE_SUMMARY')return percent!==null&&percent>=100;return false}
async function enrichClientExecutionExitAtEdge(response,access,query,request,impersonationToken,impersonationTab){if(!response.ok||request.method!=='GET')return response;const ct=String(response.headers.get('content-type')||'');if(!ct.includes('application/json'))return response;const payload=await response.clone().json().catch(()=>null);const data=payload?.data,contract=data?.contract;if(!data||!contract||!Array.isArray(data.deals))return response;const params=new URLSearchParams(query.startsWith('?')?query.slice(1):query),clientId=String(params.get('clientId')||'').trim(),contractId=String(params.get('contractId')||'').trim();if(!clientId||!contractId||String(contract.client_id||'').trim()!==clientId||String(contract.contract_id||'').trim()!==contractId)return response;const headers=new Headers({authorization:`Bearer ${access}`,accept:'application/json','x-region':EDGE_REGION,'x-rona-client-source':'client-execution-exit-edge-v1'});for(const name of['x-request-id','x-correlation-id']){const v=request.headers.get(name);if(v)headers.set(name,v)}if(impersonationToken){headers.set('x-rona-admin-impersonation-token',impersonationToken);headers.set('x-rona-impersonation-tab',impersonationTab)}let railResponse;try{railResponse=await fetch(`${CANDIDATE_API}/v1/client/rail-canonical?clientId=${encodeURIComponent(clientId)}&contractId=${encodeURIComponent(contractId)}`,{method:'GET',headers})}catch{return response}if(!railResponse.ok)return response;const railPayload=await railResponse.json().catch(()=>null),authority=railPayload?.data?.clientRailAuthority,railDeals=Array.isArray(railPayload?.data?.deals)?railPayload.data.deals:null;if(!railPayload||railPayload.ok===false||!railDeals||String(authority?.clientId||'')!==clientId||String(authority?.contractId||'')!==contractId||authority?.serverDerived!==true)return response;const railByDeal=new Map(railDeals.map(row=>[String(row?.deal_id||row?.dealId||'').trim(),row]));for(const deal of data.deals){const dealId=String(deal?.deal_id||'').trim(),rail=railByDeal.get(dealId);if(!dealId||!rail||deal.v==='road')continue;const railCompleted=String(rail?.monitoring_state||rail?.monitoringState||'').trim().toUpperCase()==='COMPLETED',terminal=clientDealTerminalForExit(deal),fullyPaid=clientDealFullyPaidForExit(deal),closeout=railCompleted&&fullyPaid&&!terminal;deal.rail_monitoring_completed_at=rail?.completedAt||rail?.completed_at||deal?.rail_monitoring_completed_at||null;deal.post_rail_completion_attention=closeout;if(closeout){deal.client_deal_stage='ATTENTION';deal.client_deal_stage_label='Требует внимания';deal.client_deal_stage_source='RAIL_COMPLETED_AND_100_PERCENT_PAID_OWNER_RULE_EDGE_V2'}const paymentsExit=railCompleted&&fullyPaid;deal.client_payments_monitoring_active=!paymentsExit;deal.client_payments_monitoring_exclusion_reason=paymentsExit?'RAIL_COMPLETED_AND_100_PERCENT_PAID':null;deal.client_payments_monitoring_source=CLIENT_EXECUTION_EXIT_EDGE_CONTRACT}const h=new Headers(response.headers);h.delete('content-length');h.set('content-type','application/json; charset=utf-8');h.set('cache-control','no-store');h.set('x-rona-client-deal-execution-exit-edge',CLIENT_EXECUTION_EXIT_EDGE_CONTRACT);return new Response(JSON.stringify(payload),{status:response.status,statusText:response.statusText,headers:h})}
async function sanitize(path,response){if(!response.ok)return response;
  if(path==='/v1/client/prices')return json({ok:false,code:'LEGACY_PRICE_ROUTE_RETIRED'},410);
  if(path==='/v1/client/market'){
    const payload=await response.json().catch(()=>null);if(payload?.ok!==true||!Array.isArray(payload.market))return json({ok:false,code:'EXTERNAL_PROJECTION_INVALID'},502);
    payload.market=payload.market.filter(r=>r&&typeof r.item_type==='string'&&typeof r.publication_type==='string'&&String(r.item_type).toUpperCase()!=='PRICE'&&String(r.publication_type).toUpperCase()!=='PRICE');
    const h=new Headers(response.headers);h.delete('content-length');h.set('content-type','application/json; charset=utf-8');return new Response(JSON.stringify(payload),{status:response.status,statusText:response.statusText,headers:h});
  }
  if(path==='/v1/client/cooperation-status'||path==='/v1/agent/cooperation-status'){
    const payload=await response.json().catch(()=>null),d=payload?.data;
    const valid=(v,max)=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=max;
    if(payload?.ok!==true||typeof d?.suspended!=='boolean')return json({ok:false,code:'COOPERATION_SCOPE_UNAVAILABLE'},503);
    if(path==='/v1/client/cooperation-status'){
      if(!valid(d.client_id,80)||!valid(d.contract_id,120))return json({ok:false,code:'COOPERATION_SCOPE_UNAVAILABLE'},503);
      return json({ok:true,data:{client_id:d.client_id,contract_id:d.contract_id,suspended:d.suspended}});
    }
    if(!valid(d.agent_person_id,160))return json({ok:false,code:'COOPERATION_SCOPE_UNAVAILABLE'},503);
    return json({ok:true,data:{agent_person_id:d.agent_person_id,suspended:d.suspended}});
  }const ct=String(response.headers.get('content-type')||'');if(!ct.includes('application/json'))return response;const target=path==='/v1/client/bootstrap'||path==='/v1/client/context'||path==='/v1/agent/bootstrap'||/^\/v1\/agent\/payments\//.test(path);if(!target)return response;const payload=await response.json().catch(()=>null);if(!payload||typeof payload!=='object')return json({ok:false,code:'EXTERNAL_PROJECTION_INVALID'},502);if(payload.data&&typeof payload.data==='object'){if(path==='/v1/client/bootstrap')payload.data=safeClientBootstrap(payload.data);else if(path==='/v1/client/context'){try{payload.data=safeClientContext(payload.data)}catch{return json({ok:false,code:'APPLICATION_CANONICAL_PROJECTION_REQUIRED'},503)}}else if(path==='/v1/agent/bootstrap')payload.data=safeAgentBootstrap(payload.data);else payload.data=safeAgentPayment(payload.data)}const h=new Headers(response.headers);h.set('content-type','application/json; charset=utf-8');return new Response(JSON.stringify(payload),{status:response.status,statusText:response.statusText,headers:h})}
export async function onRequest(context){
  const request=context.request;
  if(!sameOrigin(request))return json({ok:false,code:'ORIGIN_DENIED'},403);
  const url=new URL(request.url);
  const prefix='/portal/api';
  const path=url.pathname.startsWith(prefix)?url.pathname.slice(prefix.length):'';
  if(!path.startsWith('/')||path.includes('..'))return json({ok:false,code:'ROUTE_NOT_ALLOWED'},404);
  const query=url.search||'';
  const cookies=parseCookies(request.headers.get('cookie'));
  const impersonationTabHeader=String(request.headers.get('x-rona-impersonation-tab')||'').trim();
  // Passive informational profile proof: never compete with canonical Market/session cookie recovery or terminate a preview on a status read.
  const headerProfileRead=request.method==='GET'&&path==='/session/authority'&&request.headers.get('x-rona-client-source')==='CASH_HEADER_PROFILE_V1';
  const applicationPdfPath=/^\/v1\/(admin|client)\/applications\/[^/]+\/attachment\/pdf$/.test(path);
  const analyticsReadPath=path==='/v1/client/market-intelligence';
  const monitoringSignal=(context.monitoringReadSignal===true||applicationPdfPath||analyticsReadPath)&&request.method==='GET'?request.signal:undefined;
  if(analyticsReadPath)monitoringSignal?.throwIfAborted();
  const targetRoleRoute=/^\/v1\/(client|agent)(\/|$)/.test(path)||path==='/v1/events'||(headerProfileRead&&!!impersonationTabHeader);
  const impersonationToken=targetRoleRoute?String(cookies[IMPERSONATION_COOKIE]||'').trim():'';
  const impersonationTab=impersonationToken&&UUID_RE.test(impersonationTabHeader)?impersonationTabHeader:'';
  // A tab identifier is never an authorization credential. Losing the short-lived
  // preview cookie must not silently turn a scoped request into a normal role read.
  if(targetRoleRoute&&impersonationTabHeader&&!impersonationToken){
    if(headerProfileRead)return json({ok:false,code:'IMPERSONATION_SESSION_INVALID'},409);
    const endedHeaders=secureHeaders(new Headers({'content-type':'application/json; charset=utf-8','x-rona-impersonation-ended':'1'}));
    return new Response(JSON.stringify({ok:false,code:'IMPERSONATION_SESSION_INVALID',returnTo:'/portal/admin'}),{status:409,headers:endedHeaders});
  }
  if(impersonationToken&&!impersonationTab)return json({ok:false,code:'IMPERSONATION_TAB_INVALID',returnTo:'/portal/admin'},409);
  let access=cookies[ACCESS_COOKIE]||'',refresh=cookies[REFRESH_COOKIE]||'',setCookies=[];
  if(!headerProfileRead&&!access&&refresh){const next=await authRefresh(refresh,monitoringSignal);if(next.ok&&next.data?.access_token&&next.data?.refresh_token){access=next.data.access_token;refresh=next.data.refresh_token;setCookies=tokenCookies(next.data)}}
  if(!access)return json({ok:false,code:'PORTAL_ACCESS_DENIED'},401,headerProfileRead?[]:clearCookies());
  const signedAddendumUpload=isSignedAddendumUpload(path,request.method);
  const closeoutUpload=isClientCloseoutUpload(path,request.method);
  const multipartUpload=signedAddendumUpload||closeoutUpload;
  let body=null,uploadParts=null;
  if(multipartUpload){
    let form;
    try{form=await request.formData()}catch{return json({ok:false,code:'INVALID_MULTIPART'},400)}
    const file=form.get('file'),source=form.get('sourceUnsignedDocumentId');
    const fileLike=!!file&&typeof file==='object'&&typeof file.arrayBuffer==='function'&&Number.isFinite(Number(file.size));
    if(!fileLike)return json({ok:false,code:'PDF_REQUIRED'},400);
    if(signedAddendumUpload&&(typeof source!=='string'||!source.trim()))return json({ok:false,code:'SOURCE_ADDENDUM_REQUIRED'},400);
    let bytes;
    try{bytes=await file.arrayBuffer()}catch{return json({ok:false,code:'PDF_READ_FAILED'},400)}
    uploadParts={bytes,name:String(file.name||(closeoutUpload?'closeout.pdf':'signed-addendum.pdf')),type:String(file.type||'application/pdf'),source:signedAddendumUpload?source.trim():null};
  }else if(request.method==='POST'&&/^\/v1\/client\/applications\/(published-offer|alternative-inquiry)$/.test(path)&&/^multipart\/form-data\s*;/i.test(request.headers.get('content-type')||'')){
    const max=16*1024*1024+65536,n=request.headers.get('content-length'),reader=request.body?.getReader();
    if(!reader||n!==null&&(!/^\d+$/.test(n)||Number(n)>max))return json({ok:false,code:'APPLICATION_PDF_SIZE_INVALID'},413);
    let len=0,chunks=[];try{for(;;){const {done,value}=await reader.read();if(done)break;len+=value.byteLength;if(len>max){await reader.cancel();return json({ok:false,code:'APPLICATION_PDF_SIZE_INVALID'},413)}chunks.push(value);}}finally{reader.releaseLock();}
    body=new Uint8Array(len);let offset=0;for(const c of chunks){body.set(c,offset);offset+=c.byteLength;}
  }else if(!['GET','HEAD'].includes(request.method))body=await request.clone().arrayBuffer();
  const selection=backendSelection(context,url,path,request.method);
  const forward=async token=>{
    const h=new Headers({authorization:`Bearer ${token}`,accept:request.headers.get('accept')||'application/json','x-region':EDGE_REGION});
    for(const name of['content-type','x-request-id','x-correlation-id','x-idempotency-key','x-current-document-id','x-rona-client-source','x-rona-client-refresh-reason']){const v=request.headers.get(name);if(v)h.set(name,v)}
    if(impersonationToken){
      h.set('x-rona-admin-impersonation-token',impersonationToken);
      h.set('x-rona-impersonation-tab',impersonationTab);
      if(!h.has('x-request-id'))h.set('x-request-id',crypto.randomUUID());
      if(!h.has('x-correlation-id'))h.set('x-correlation-id',crypto.randomUUID());
    }
    const init={method:request.method,headers:h,...(monitoringSignal?{signal:monitoringSignal}:{})};monitoringSignal?.throwIfAborted();
    // Only the internal market authority call uses this fixed, credential-bearing
    // canonical proxy transport with no redirect or expired-session refresh.
    if((headerProfileRead||(context.marketAuthorityOnly===true&&path==='/session/authority')||(context.marketNativeReferenceOnly===true&&path==='/v1/market-native-reference'))&&request.method==='GET'){init.redirect='manual';init.signal=request.signal;}
    if(uploadParts){
      h.delete('content-type');
      const fd=new FormData();
      const blob=new Blob([uploadParts.bytes],{type:uploadParts.type||'application/pdf'});
      fd.append('file',blob,uploadParts.name||'upload.pdf');
      if(uploadParts.source)fd.append('sourceUnsignedDocumentId',uploadParts.source);
      init.body=fd;
    }else if(body!==null)init.body=body;
    const target=isClientCloseoutPath(path)
      ?`${CLIENT_CLOSEOUT_API}${clientCloseoutOwnerPath(path)}${query}`
      :isClientDealDocumentsPath(path)
        ?`${CLIENT_DEAL_DOCUMENTS_API}${path}${query}`
        :`${selection.base}${path}${query}`;
    return fetch(target,init);
  };
  if(request.method==='POST'&&(path==='/v1/client/applications'||path==='/v1/events')){
    const candidate=await request.clone().json().catch(()=>null);
    const requiresAtomic=path==='/v1/client/applications'||candidate?.payload?.message_type==='DELIVERED_PRICE_CALCULATION_REQUEST_V1';
    if(requiresAtomic){
      const readCapability=token=>fetch(`${selection.base}/v1/client/applications/capabilities`,{headers:{authorization:`Bearer ${token}`,accept:'application/json'}});
      let capability=await readCapability(access);
      if(capability.status===401&&refresh){const next=await authRefresh(refresh);if(next.ok&&next.data?.access_token&&next.data?.refresh_token){access=next.data.access_token;refresh=next.data.refresh_token;setCookies=tokenCookies(next.data);capability=await readCapability(access)}}
      const contract=await capability.json().catch(()=>null);
      if(!capability.ok||contract?.business_contract!=='RONA_APPLICATION_BUSINESS_V2'||contract?.atomic_submit!==true)return json({ok:false,code:'ATOMIC_APPLICATION_BACKEND_NOT_READY'},503,setCookies);
    }
  }
  let response=await forward(access);
  if(response.status===401&&refresh&&!headerProfileRead){const next=await authRefresh(refresh,monitoringSignal);if(next.ok&&next.data?.access_token&&next.data?.refresh_token){access=next.data.access_token;setCookies=tokenCookies(next.data);response=await forward(access)}}
  monitoringSignal?.throwIfAborted();
  // Only the same DB-backed authority result, narrowed to what the approved label needs.
  // A revoked/expired or malformed proof leaves the label off; the normal business route remains owner of session recovery.
  if(headerProfileRead){
    if(!response.ok)return json({ok:false,code:'HEADER_SESSION_AUTHORITY_UNAVAILABLE'},response.status);
    const j=await response.json().catch(()=>null);
    if(j?.ok!==true||j.authority!=='PORTAL_SESSION_AUTHORITY_V1'||j.session?.state!=='ACTIVE'||!Array.isArray(j.user?.roles)||!j.user.roles.every(v=>typeof v==='string')||typeof j.user.display_name!=='string')return json({ok:false,code:'HEADER_SESSION_AUTHORITY_INVALID'},502);
    return json({ok:true,authority:j.authority,user:{display_name:j.user.display_name,roles:j.user.roles},session:{state:'ACTIVE'}},200);
  }
  if(impersonationToken&&response.status===401){const endedHeaders=secureHeaders(new Headers({'content-type':'application/json; charset=utf-8','x-rona-impersonation-ended':'1'}));for(const cookie of setCookies)endedHeaders.append('set-cookie',cookie);return new Response(JSON.stringify({ok:false,code:'IMPERSONATION_SESSION_INVALID',returnTo:'/portal/admin'}),{status:409,headers:endedHeaders})}
  if(path==='/v1/client/context')response=await enrichClientExecutionExitAtEdge(response,access,query,request,impersonationToken,impersonationTab);
  response=await sanitize(path,response);
  if(analyticsReadPath)monitoringSignal?.throwIfAborted();
  const h=secureHeaders(response.headers);
  // The personal CP reader requires an explicit private, no-store PDF. The
  // generic portal security policy must not erase the upstream private marker.
  // A malformed successful upstream response remains fail-closed and cannot
  // be treated as an authorized document just because it crossed this gateway.
  if((path==='/v1/agent/commercial-proposal-file'||applicationPdfPath)&&response.ok){
    const cc=(response.headers.get('cache-control')||'').toLowerCase().split(',').map(x=>x.trim());
    if(request.method!=='GET'||response.status!==200||!cc.includes('private')||!cc.includes('no-store')||!/^application\/pdf(?:;|$)/i.test(response.headers.get('content-type')||'')||!/^[a-f0-9]{64}$/.test(response.headers.get('x-rona-pdf-sha256')||'')||!/(?:^|;)\s*filename\*=UTF-8''[^;]+/i.test(response.headers.get('content-disposition')||''))return json({ok:false,code:applicationPdfPath?'APPLICATION_PDF_UNAVAILABLE':'AGENT_CP_UNAVAILABLE'},502,setCookies);
    h.set('cache-control','private, no-store, no-cache, must-revalidate');
  }
  if(isClientCloseoutPath(path)){
    h.set('x-rona-portal-backend-slot','client-closeout-service');
    h.set('x-rona-portal-backend-function','rona-owner-acceptance');
    h.set('x-rona-portal-backend-selector','CLIENT_CLOSEOUT_OWNER_ACCEPTANCE_V1');
  }else if(isClientDealDocumentsPath(path)){
    h.set('x-rona-portal-backend-slot','deal-documents-service');
    h.set('x-rona-portal-backend-function','rona-temp-upload-order-20260816');
    h.set('x-rona-portal-backend-selector','CLIENT_DEAL_DOCUMENTS_API');
  }else{
    if(!h.has('x-rona-portal-backend-slot'))h.set('x-rona-portal-backend-slot',selection.slot);
    if(!h.has('x-rona-portal-backend-function'))h.set('x-rona-portal-backend-function',selection.fn);
    h.set('x-rona-portal-backend-selector',selection.selector);
  }
  for(const c of setCookies)h.append('set-cookie',c);
  if(response.status===401&&!setCookies.length)for(const c of clearCookies())h.append('set-cookie',c);
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers:h});
}
