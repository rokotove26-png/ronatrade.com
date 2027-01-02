/* Owner-attested operational dates are not independent rail/road/finance facts.
 * This adapter preserves legacy evidence and rejects cross-scope input. */
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join('|')===[...k].sort().join('|');
const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const text=(s,n)=>typeof s==='string'&&s.trim()===s&&s.length>0&&s.length<=n&&!/[\x00-\x1f\x7f]/.test(s);
const fail=()=>{throw Error('MONITORING_OPERATION_SCOPE_MISMATCH');};
const fields={GU12:['number'],LOADING_DATE:[],WAYBILL:['number','currentDocument'],DISPATCH:['loadingDate'],ARRIVAL:[],UNLOAD:[]};
export function applyMonitoringOperations(deals,source,role,scope){
 // Agent never consumes owner events. Existing bootstrap remains the only source
 // of authorized Agent deals; no legacy association-derived eligibility.
 if(role==='agent')return deals;if(source==null)return deals;
 if(!(exact(source,['contract','role','scope','deals'])||exact(source,['contract','role','scope','deals','decisions'])||exact(source,['contract','role','scope','deals','decisions','invoiceAvailability'])||exact(source,['contract','role','scope','deals','decisions','invoiceAvailability','formulaQuotes'])||exact(source,['contract','role','scope','deals','decisions','invoiceAvailability','paymentSchedules'])||exact(source,['contract','role','scope','deals','decisions','invoiceAvailability','formulaQuotes','paymentSchedules']))||source.contract!=='RONA_MONITORING_OPERATION_READ_V1'||source.role!==role||!Array.isArray(source.deals)||(role==='admin'?source.scope!==null:!exact(source.scope,['clientId','contractId'])||source.scope.clientId!==scope.clientId||source.scope.contractId!==scope.contractId))fail();
 const seen=new Set(),by=new Map();for(const d of source.deals){if(!exact(d,['dealId','clientId','contractId','transport','events','independentMilestone','independentPosition','independentGu12'])||!/^DEAL-\d{4}-\d{3,}$/.test(d.dealId||'')||seen.has(d.dealId)||!text(d.clientId,80)||!text(d.contractId,120)||!['rail','road'].includes(d.transport)||!Array.isArray(d.events)||!['independentMilestone','independentPosition','independentGu12'].every(k=>typeof d[k]==='boolean')||role==='client'&&(d.clientId!==scope.clientId||d.contractId!==scope.contractId))fail();seen.add(d.dealId);
  for(const [i,e] of d.events.entries()){if(!Object.hasOwn(fields,e?.action)||!exact(e,['revision','action','date','sourceKind','recordedAt',...fields[e.action]])||e.revision!==i+1||e.sourceKind!=='OWNER_ATTESTATION'||!date(e.date)||!text(e.recordedAt,80)||!Number.isFinite(Date.parse(e.recordedAt))||(['GU12','WAYBILL'].includes(e.action)&&!text(e.number,120))||(e.action==='WAYBILL'&&typeof e.currentDocument!=='boolean')||(e.action==='DISPATCH'&&(!date(e.loadingDate)||e.loadingDate>e.date)))fail();}by.set(d.dealId,d);
 }
 const decisions=new Map(),allowed=role==='admin'?new Set(['GU12','LOADING_DATE','DS_SEND','DS_UPLOAD_READY','DS_REVIEW']):new Set(['DS_DOWNLOAD','DS_UPLOAD']);
 if(Object.hasOwn(source,'decisions')){if(!Array.isArray(source.decisions))fail();for(const q of source.decisions){if(!exact(q,['dealId','clientId','contractId','action'])||!/^DEAL-\d{4}-\d{3,}$/.test(q.dealId||'')||decisions.has(q.dealId)||!allowed.has(q.action)||!text(q.clientId,80)||!text(q.contractId,120)||role==='client'&&(q.clientId!==scope.clientId||q.contractId!==scope.contractId))fail();decisions.set(q.dealId,q);}}
 const invoices=new Map();if(Object.hasOwn(source,'invoiceAvailability')){if(!Array.isArray(source.invoiceAvailability))fail();for(const q of source.invoiceAvailability){if(!exact(q,['dealId','clientId','contractId','action'])||!/^DEAL-\d{4}-\d{3,}$/.test(q.dealId||'')||invoices.has(q.dealId)||q.action!==(role==='admin'?'INVOICE_UPLOAD_READY':'INVOICE_DOWNLOAD')||!text(q.clientId,80)||!text(q.contractId,120)||role==='client'&&(q.clientId!==scope.clientId||q.contractId!==scope.contractId))fail();invoices.set(q.dealId,q);}}
 const quotes=new Map(),num=v=>typeof v==='string'&&/^\d{1,12}(?:\.\d{1,12})?$/.test(v)&&Number(v)>0;
 if(Object.hasOwn(source,'formulaQuotes')){if(!Array.isArray(source.formulaQuotes))fail();for(const q of source.formulaQuotes){const keys=['dealId','clientId','contractId','termsSha256','indexCode','pricingDate','loadingSource','marketSource','computedUnitValue','currency','status','finalPriceConfirmed',...(role==='admin'?['marketIndexValue']:[])];if(!exact(q,keys)||!/^DEAL-\d{4}-\d{3,}$/.test(q.dealId||'')||quotes.has(q.dealId)||!text(q.clientId,80)||!text(q.contractId,120)||!/^[a-f0-9]{64}$/.test(q.termsSha256||'')||q.indexCode!=='AAWZA00'||!date(q.pricingDate)||q.loadingSource!=='OWNER_ATTESTATION'||q.marketSource!=='CONFIRMED_PLATTS_PHYSICAL'||!num(q.computedUnitValue)||q.currency!=='USD'||q.status!=='READ_ONLY_SAME_DATE'||q.finalPriceConfirmed!==false||role==='admin'&&!num(q.marketIndexValue)||role==='client'&&(q.clientId!==scope.clientId||q.contractId!==scope.contractId))fail();quotes.set(q.dealId,q);}}
 const add=(a,b,c)=>{const values=[a,b,c].map(x=>String(x).split('.'));if(values.some(x=>x.length>2||!/^\d{1,12}$/.test(x[0])||x[1]&&!/^\d{1,12}$/.test(x[1])))return false;const scale=Math.max(...values.map(x=>x[1]?.length||0));const n=values.map(x=>BigInt(x[0]+(x[1]||'').padEnd(scale,'0')));return n[0]+n[1]===n[2];};
 return deals.map(old=>{const s=by.get(old.id),decision=decisions.get(old.id),invoice=invoices.get(old.id),quote=quotes.get(old.id);if(!s&&!decision&&!invoice&&!quote)return old;for(const x of [s,decision,invoice,quote].filter(Boolean))if(x.clientId!==old.evidence?.scope?.clientId||x.contractId!==old.evidence?.scope?.contractId)fail();if(s&&old.v&&s.transport!==old.v)fail();const d=structuredClone(old),ev=d.evidence;if(decision)ev.decisionAction=decision.action;if(invoice)ev.invoiceAvailability=invoice.action;if(!s)return d;const last=a=>s.events.findLast(e=>e.action===a);const gu=last('GU12'),load=last('LOADING_DATE'),bills=s.events.filter(e=>e.action==='WAYBILL'&&e.currentDocument),dispatch=last('DISPATCH'),arrival=last('ARRIVAL'),unload=last('UNLOAD');
  // Retain exact authorized attestation evidence in current native role only.
  // No PDF identifiers, hashes, actor/registry data, prices or financial changes.
  const useful=[gu,load,...bills,dispatch,arrival,unload].filter(Boolean).map(e=>({...e}));ev.operationAttestations=useful;ev.operationSource='OWNER_ATTESTATION';ev.operationFactSources={};
  if(!d.v)d.v=s.transport;
  if(gu&&!d.gu&&!s.independentGu12){d.gu={no:gu.number,on:gu.date};ev.operationFactSources.gu='OWNER_ATTESTATION';}
  if(load&&!d.load){d.load=load.date;ev.operationFactSources.load='OWNER_ATTESTATION';}
  // Multiple CMR/waybills are not one document. Keep distinct in provenance.
  if(bills.length===1&&!d.bill){d.bill={no:bills[0].number,on:bills[0].date};ev.operationFactSources.bill='OWNER_ATTESTATION';}
  if(!s.independentMilestone&&!s.independentPosition&&!ev.observations?.length&&!d.fact[5]){
   // Native step 2=departure (actual loading date kept separately); step 3=arrival.
   // Existing canonical dates always win, even if a later owner statement differs.
   for(const [i,e] of [[2,dispatch],[3,arrival],[4,unload]])if(e&&!d.fact[i]){d.fact[i]=e.date;ev.operationFactSources[i]='OWNER_ATTESTATION';}
   if(dispatch&&ev.operationFactSources[2])d.loaded=dispatch.loadingDate;
   if(dispatch){const next=unload?5:arrival?4:3;ev.stageIndex=Math.max(ev.stageIndex??0,next);}
  }
  // Market calculation remains an evidence-only read. Do not assign price.v,
  // price.q or price.on: those fields represent final commercial determination.
  const accepted=ev.acceptedTerms?.price;
  if(quote&&dispatch&&dispatch.loadingDate===quote.pricingDate&&bills.length&&ev.registration?.termsSha256===quote.termsSha256&&accepted?.kind==='FORMULA'&&accepted.indexCode==='AAWZA00'&&accepted.pricingDateBasis==='SHIPMENT_DATE'&&accepted.currency==='USD'&&d.price?.v===null&&(role!=='admin'||add(quote.marketIndexValue,accepted.salePremium,quote.computedUnitValue))){const {dealId,clientId,contractId,termsSha256,...safe}=quote;ev.formulaQuote=safe;}
  // Never alter `way`, `here`, `obs`, `units`, positionState/railAsOf, actual
  // payment totals, actual business status, registration or closure evidence.
  return d;
 });
}
