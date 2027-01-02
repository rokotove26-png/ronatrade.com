/* Current authoritative schedule is independent of the accepted request's
 * nonbinding paymentPlan, and never an invoice-specific receipt. */
const exact=(v,k)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join('|')===[...k].sort().join('|');
const text=(v,n)=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=n&&!/[\x00-\x1f\x7f]/.test(v), stamp=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i.test(v)&&Number.isFinite(Date.parse(v));
const amount=v=>{if(typeof v!=='string')return null;const m=v.match(/^(\d{1,30})(?:\.(\d{1,12}))?$/);return m?BigInt(m[1])*1000000000000n+BigInt((m[2]||'').padEnd(12,'0')):null;};
const min=(a,b)=>a<b?a:b,max=(a,b)=>a>b?a:b;
const keys=['dealId','clientId','contractId','source','recognition','currency','obligationAmount','recognizedAmount','dueNow','expectedNotDue','futureConditional','asOf','rows'];
const rowKeys=['trancheNo','shareText','amount','recognizedAmount','remainingAmount','dueState','triggerType','triggerState','dueAt','status','receiptState','invoiceDocumentId','invoicePaymentStatus'];
export function validMonitoringPaymentSchedule(s,now=null){
 if(!exact(s,keys)||!/^DEAL-\d{4}-\d{3,}$/.test(s.dealId||'')||!text(s.clientId,80)||!text(s.contractId,120)||s.source!=='FINANCE_V8_CURRENT_SIGNED_SCHEDULE'||s.recognition!=='CANONICAL_DEAL_FIFO_NOT_INVOICE_ALLOCATION'||!/^[A-Z]{3}$/.test(s.currency||'')||!stamp(s.asOf)||!Array.isArray(s.rows)||!s.rows.length)return false;
 const [total,received,due,expected,conditional]=['obligationAmount','recognizedAmount','dueNow','expectedNotDue','futureConditional'].map(k=>amount(s[k]));if([total,received,due,expected,conditional].includes(null)||received+due+expected+conditional!==total)return false;
 let last=0,left=received,all=0n,sumReceived=0n,sumDue=0n,sumExpected=0n,sumConditional=0n;
 for(const r of s.rows){if(!exact(r,rowKeys)||!Number.isSafeInteger(r.trancheNo)||r.trancheNo<=last||!(r.shareText===null||text(r.shareText,500))||!(r.triggerType===null||text(r.triggerType,160))||!['CURRENT_DUE','DEFERRED_NOT_DUE','NOT_APPLICABLE'].includes(r.dueState)||!['CONFIRMED','NOT_CONFIRMED','NOT_APPLICABLE'].includes(r.triggerState)||!(r.dueAt===null||stamp(r.dueAt))||r.invoiceDocumentId!==null||r.invoicePaymentStatus!==null)return false;
  const [a,rec,rem]=['amount','recognizedAmount','remainingAmount'].map(k=>amount(r[k]));if([a,rec,rem].includes(null)||a!==rec+rem||rec!==min(a,left))return false;last=r.trancheNo;left=max(0n,left-rec);all+=a;sumReceived+=rec;
  if(r.triggerType!==null&&r.triggerState==='NOT_CONFIRMED'&&r.dueState!=='DEFERRED_NOT_DUE'||r.triggerState==='CONFIRMED'&&r.dueState!=='CURRENT_DUE')return false;
  const conditionalRow=r.dueState==='DEFERRED_NOT_DUE'&&r.triggerType!==null&&r.triggerState==='NOT_CONFIRMED';if(r.dueState==='CURRENT_DUE')sumDue+=rem;else if(conditionalRow)sumConditional+=rem;else if(r.dueState==='DEFERRED_NOT_DUE')sumExpected+=rem;
  const receipt=rec===0n?'UNRECOGNIZED':rem===0n?'FULLY_RECOGNIZED':'PARTIALLY_RECOGNIZED';if(r.receiptState!==receipt)return false;
  if(rem===0n?r.status!=='RECOGNIZED':r.dueState==='CURRENT_DUE'?!(r.status==='DUE'||r.status==='OVERDUE'&&r.dueAt!==null):r.status!==(conditionalRow?'CONDITIONAL':'NOT_DUE'))return false;
  if(now instanceof Date&&Number.isFinite(now.getTime())&&rem>0n&&r.dueState==='CURRENT_DUE'&&r.dueAt!==null){const fmt=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Bishkek',year:'numeric',month:'2-digit',day:'2-digit'});if((r.status==='OVERDUE')!==(fmt.format(new Date(r.dueAt))<fmt.format(now)))return false;}
 }
 return all===total&&sumReceived===received&&sumDue===due&&sumExpected===expected&&sumConditional===conditional;
}
export function applyMonitoringPaymentSchedules(deals,source,role,scope,now=null){
 if(role==='agent'||source==null||!Object.hasOwn(source,'paymentSchedules'))return deals;if(!['admin','client'].includes(role)||source.role!==role||!Array.isArray(source.paymentSchedules)||(role==='admin'?source.scope!==null:source.scope?.clientId!==scope?.clientId||source.scope?.contractId!==scope?.contractId))throw Error('MONITORING_PAYMENT_SCHEDULE_SCOPE_MISMATCH');
 const by=new Map();for(const s of source.paymentSchedules){if(!validMonitoringPaymentSchedule(s,now)||role==='client'&&(s.clientId!==scope.clientId||s.contractId!==scope.contractId)||by.has(s.dealId))throw Error('MONITORING_PAYMENT_SCHEDULE_SCOPE_MISMATCH');by.set(s.dealId,s);}
 return deals.map(old=>{const s=by.get(old.id);if(!s)return old;if(s.clientId!==old.evidence?.scope?.clientId||s.contractId!==old.evidence?.scope?.contractId)throw Error('MONITORING_PAYMENT_SCHEDULE_SCOPE_MISMATCH');
  // The aggregate is read independently; if a supersession happened between
  // the two bounded reads, never mix the snapshots. Keep the existing aggregate
  // and accepted plan; a later neutral Finance source event will refresh.
  const p=old.evidence.payment;if(p&&(p.currency!==s.currency||amount(String(p.obligation))!==amount(s.obligationAmount)||amount(String(p.received))!==amount(s.recognizedAmount)||p.due!=null&&amount(String(p.due))!==amount(s.dueNow)||p.notDue!=null&&amount(String(p.notDue))!==amount(s.expectedNotDue)||p.future!=null&&amount(String(p.future))!==amount(s.futureConditional)))return old;
  const d=structuredClone(old);d.evidence.financeSchedule=structuredClone(s);return d;
 });
}
