import { patchAdminOperationsCommandCenterV10Clean, OPERATIONS_COMMAND_CENTER_VERSION } from './admin-operations-command-center-v10-clean.js';
import { patchAdminOwnerTaskCockpit } from './admin-owner-task-cockpit-v1.js';
import c0 from './owner-ui-chunks/chunk0.js';
import c1 from './owner-ui-chunks/chunk1.js';
import c2 from './owner-ui-chunks/chunk2.js';
import c3 from './owner-ui-chunks/chunk3.js';
import c4 from './owner-ui-chunks/chunk4.js';
import c5 from './owner-ui-chunks/chunk5.js';
import c6 from './owner-ui-chunks/chunk6.js';
import c7 from './owner-ui-chunks/chunk7.js';
import c8 from './owner-ui-chunks/chunk8.js';
import c9 from './owner-ui-chunks/chunk9.js';
import c10 from './owner-ui-chunks/chunk10.js';
import c11 from './owner-ui-chunks/chunk11.js';
import c12 from './owner-ui-chunks/chunk12.js';
import c13 from './owner-ui-chunks/chunk13.js';
import c14 from './owner-ui-chunks/chunk14.js';
import c15 from './owner-ui-chunks/chunk15.js';
import c16 from './owner-ui-chunks/chunk16.js';

const BUILD='owner-main-v2-20260824-0150';
const RAW=[
  "window.__RONA_MAIN_UI_ENTRY__=true;window.__RONA_UI_BUILD__="+JSON.stringify(BUILD)+";",
  c0,c1,c2,c3,c4,c5,c6,c7,c8,c9,c10,c11,c12,c13,c14,c15,c16,
  "window.__RONA_MAIN_UI_RUNTIME_LOADED__=true;"
].join('');

const DEALS_SHELL="function isolateDealsShell(p){if(!p)return null;let host=q(':scope > .rona-owner-page-content[data-owner-page=\"deals\"]',p)||q(':scope > .rona-owner-page-content',p);for(const child of Array.from(p.children)){if(child===host)continue;child.classList.add('rona-owner-original-hidden');child.setAttribute('aria-hidden','true');child.style.setProperty('display','none','important')}if(host){host.classList.remove('rona-owner-original-hidden');host.removeAttribute('aria-hidden');host.style.removeProperty('display')}return host}function renderDealsCurrentShell(){const p=page('deals');if(!p)return;const ready=window.__RONA_DEALS_CURRENT_STATE__||document.documentElement.classList.contains('rona-deals-current-ready');if(!ready&&!q(':scope > .rona-owner-page-content[data-owner-page=\"deals\"]',p))replacePage('deals',card('Сделки',e('div',{class:'rona-owner-muted',text:'Загрузка актуальных данных…'})));isolateDealsShell(p)}\n";

const RAIL_SHELL="window.__RONA_RAIL_MAIN_UI_FALLBACK_SELF_HEAL__='20260921-dynamic-v1';function renderRailCurrentShell(){const p=page('monitoring');if(!p)return;const primarySelector='[data-rail-current-v4=\"ready\"],[data-rail-current-root=\"ready\"]:not([data-rail-safe-fallback])';let current=q(primarySelector,p);if(current)return;const fallback=q('[data-rail-safe-fallback]',p);if(fallback){fallback.remove();const st=window.__RONA_ADMIN_MODULES__&&window.__RONA_ADMIN_MODULES__.railFallback;if(st){st.status='PENDING';st.promise=null}document.documentElement.dataset.ronaRailOwner='current-v81-main-ui-recovering'}if(window.__RONA_RAIL_CURRENT_V81__&&typeof window.__RONA_RAIL_CURRENT_REPAIR__==='function'){try{window.__RONA_RAIL_CURRENT_REPAIR__()}catch(_e){}current=q(primarySelector,p);if(current){document.documentElement.dataset.ronaRailOwner='current-v81-main-ui-self-healed';return}}let host=q(':scope > .rona-owner-page-content[data-owner-page=\"monitoring\"]',p)||q(':scope > .rona-owner-page-content',p);if(!host){host=e('div',{class:'rona-owner-page-content'});host.dataset.ownerPage='monitoring';p.append(host)}if(!host.querySelector('[data-rona-rail-current-loading]')){const loading=e('div',{class:'rona-owner-muted',text:'Загрузка актуального ЖД-контура…'});loading.setAttribute('data-rona-rail-current-loading','true');host.replaceChildren(card('Онлайн ЖД',loading))}const requestPrimary=()=>{try{if(typeof window.__RONA_RAIL_CURRENT_REPAIR__==='function'){window.__RONA_RAIL_CURRENT_REPAIR__();return}window.dispatchEvent(new CustomEvent('rona:admin-pagechange',{detail:{page:'monitoring',source:'OWNER_MAIN_CURRENT_SHELL_SELF_HEAL'}}))}catch(_e){}};queueMicrotask(requestPrimary);setTimeout(()=>{const live=page('monitoring');if(!live)return;const primary=q(primarySelector,live);if(primary)return;const stale=q('[data-rail-safe-fallback]',live);if(stale&&window.__RONA_RAIL_CURRENT_V81__&&typeof window.__RONA_RAIL_CURRENT_REPAIR__==='function'){stale.remove();try{window.__RONA_RAIL_CURRENT_REPAIR__()}catch(_e){}}},350)}\n";

const PRICES_SHELL="function isolatePricesCurrentShell(p){if(!p)return null;const host=q(':scope > #rona-prices-current',p);for(const child of Array.from(p.children)){if(child===host){child.classList.remove('rona-owner-original-hidden','rona-prices-legacy-hidden');child.removeAttribute('aria-hidden');child.style.removeProperty('display')}else{child.classList.add('rona-owner-original-hidden','rona-prices-legacy-hidden');child.setAttribute('aria-hidden','true');child.style.setProperty('display','none','important')}}return host}function ensurePricesCurrentRuntime(){const p=page('prices');if(!p)return null;let host=isolatePricesCurrentShell(p);if(host)return host;const existing=q('script[data-rona-prices-current-loader]');if(existing&&existing.dataset.ronaPricesSingleOwner==='1')return null;if(existing)existing.remove();window.__RONA_PRICES_CURRENT_UI__=null;window.__RONA_PRICES_STRUCTURE__=null;q('#ronaPricesCurrentStyle')?.remove();const s=document.createElement('script');s.src='/portal/prices-current-ui?v=20260914-single-owner-v1';s.defer=true;s.dataset.ronaPricesCurrentLoader='single-owner-v1';s.dataset.ronaPricesSingleOwner='1';s.onload=()=>{const live=page('prices');if(live)isolatePricesCurrentShell(live)};s.onerror=()=>{window.__RONA_PRICES_CURRENT_LOADER_ERROR__='SINGLE_OWNER_LOAD_FAILED'};document.body.appendChild(s);return null}function renderPricesCurrentShell(){const p=page('prices');if(!p)return;const host=ensurePricesCurrentRuntime();if(host){isolatePricesCurrentShell(p);return}for(const child of Array.from(p.children)){child.classList.add('rona-owner-original-hidden','rona-prices-legacy-hidden');child.setAttribute('aria-hidden','true');child.style.setProperty('display','none','important')}}\n";

function patchPayments(script){
  const replacements=[
    [
      ".rona-fin-kpi-grid{grid-template-columns:repeat(3,minmax(0,1fr))}",
      ".rona-fin-kpi-grid{grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:18px;position:relative;isolation:isolate;padding:22px;margin:20px 0 26px;border:1px solid rgba(111,198,235,.18);border-radius:26px;background:linear-gradient(145deg,rgba(5,15,27,.92),rgba(7,22,37,.88)),url('/assets/portal-canonical/background.png') center/cover no-repeat;box-shadow:0 26px 70px rgba(0,0,0,.30),inset 0 1px 0 rgba(255,255,255,.035);overflow:hidden}#page-payments .rona-fin-kpi-grid:before{content:'';position:absolute;inset:-35% -12% auto;height:220px;z-index:-1;pointer-events:none;background:radial-gradient(circle at 24% 50%,rgba(226,83,3,.22),transparent 34%),radial-gradient(circle at 70% 35%,rgba(61,216,255,.18),transparent 38%);filter:blur(18px)}#page-payments .rona-fin-kpi-grid>.rona-owner-card{position:relative;min-height:142px;border:1px solid rgba(124,193,225,.16);border-radius:20px;background:linear-gradient(165deg,rgba(12,28,43,.95),rgba(7,18,31,.90));box-shadow:0 16px 36px rgba(0,0,0,.24),inset 0 1px 0 rgba(255,255,255,.035);overflow:hidden;transition:transform .16s ease,border-color .16s ease,box-shadow .16s ease}#page-payments .rona-fin-kpi-grid>.rona-owner-card:before{content:'';position:absolute;left:0;top:0;bottom:0;width:3px;background:linear-gradient(180deg,#e25303,#61d8ff);opacity:.92}#page-payments .rona-fin-kpi-grid>.rona-owner-card:hover{transform:translateY(-2px);border-color:rgba(97,216,255,.28);box-shadow:0 20px 42px rgba(0,0,0,.3),0 0 0 1px rgba(97,216,255,.035)}#page-payments .rona-owner-card{box-sizing:border-box}#page-payments .rona-owner-card:has(.rona-owner-table){border:1px solid rgba(112,183,216,.14);border-radius:22px;background:linear-gradient(180deg,rgba(7,19,32,.92),rgba(6,16,28,.88));box-shadow:0 18px 48px rgba(0,0,0,.22),inset 0 1px 0 rgba(255,255,255,.025);overflow:hidden}#page-payments .rona-owner-table{min-width:1180px;border-collapse:separate;border-spacing:0 8px}#page-payments .rona-owner-table th{padding:11px 14px;color:#8fb0c4;font-size:11px;letter-spacing:.055em;text-transform:uppercase;border-bottom:0}#page-payments .rona-owner-table td{padding:14px;background:rgba(9,23,38,.70);border-top:1px solid rgba(111,184,218,.10);border-bottom:1px solid rgba(111,184,218,.10)}#page-payments .rona-owner-table tbody tr td:first-child{border-left:1px solid rgba(111,184,218,.10);border-radius:13px 0 0 13px}#page-payments .rona-owner-table tbody tr td:last-child{border-right:1px solid rgba(111,184,218,.10);border-radius:0 13px 13px 0}#page-payments .rona-owner-table tbody tr:hover td{background:rgba(14,35,55,.86);border-color:rgba(97,216,255,.18)}#page-payments .rona-owner-table th,#page-payments .rona-owner-table td{padding-left:14px;padding-right:14px}@media(max-width:900px){#page-payments .rona-fin-kpi-grid{padding:16px;gap:14px;border-radius:20px}#page-payments .rona-fin-kpi-grid>.rona-owner-card{min-height:126px}#page-payments .rona-owner-table{min-width:1040px}}@media(prefers-reduced-motion:reduce){#page-payments .rona-fin-kpi-grid>.rona-owner-card{transition:none}#page-payments .rona-fin-kpi-grid>.rona-owner-card:hover{transform:none}}"
    ],
    [
      "function allocationStatusRu(v){const m={CONFIRMED:'Привязка подтверждена',TO_VERIFY:'Распределение между сделками требует подтверждения',NOT_DEAL:'Не относится к сделке'};return m[String(v||'').toUpperCase()]||String(v||'—')}",
      "function allocationStatusRu(v){const m={CONFIRMED:'Привязка подтверждена',TO_VERIFY:'Учтено без распределения по сделкам',NOT_DEAL:'Не относится к сделке'};return m[String(v||'').toUpperCase()]||String(v||'—')}"
    ],
    [
      "function financeStatusCell(v){const k=String(v||'').toUpperCase(),tone=k==='PAID'?'success':(k==='PARTIALLY_PAID'||k==='PARTIAL'||k==='DUE'||k==='NOT_DUE')?'warn':(k==='OVERDUE'||k==='DISPUTED')?'danger':'neutral';return financePill(financeStatusRu(v),tone)}",
      "function financeStatusCell(v){const k=String(v||'').toUpperCase(),tone=k==='PAID'?'success':(k==='PARTIALLY_PAID'||k==='PARTIAL'||k==='NOT_DUE')?'info':k==='DUE'?'warn':(k==='OVERDUE'||k==='DISPUTED')?'danger':'neutral';return financePill(financeStatusRu(v),tone)}"
    ],
    [
      "function allocationStatusCell(v){const k=String(v||'').toUpperCase(),tone=k==='CONFIRMED'?'success':k==='TO_VERIFY'?'warn':k==='NOT_DEAL'?'neutral':'neutral';return financePill(allocationStatusRu(v),tone)}",
      "function allocationStatusCell(v){const k=String(v||'').toUpperCase(),tone=k==='CONFIRMED'?'success':'neutral';return financePill(allocationStatusRu(v),tone)}"
    ],
    [
      "if(rel.some(x=>String(x.deal_allocation_status||'').toUpperCase()==='TO_VERIFY'))parts.push('Есть платеж без подтверждённого распределения')",
      "if(rel.some(x=>String(x.deal_allocation_status||'').toUpperCase()==='TO_VERIFY'))parts.push('Платёж учтён агрегированно, без распределения по сделкам')"
    ],
    [
      "function cashResidualCell(s){if(s&&String(s.cash_residual_status||'').toUpperCase()==='CONFIRMED'&&s.cash_residual_amount!==null&&s.cash_residual_amount!==undefined)return financePill(money(s.cash_residual_amount,s.cash_residual_currency||s.currency),'success');return e('div',{},financePill('Требует подтверждения','warn'),s?.cash_residual_note?e('div',{class:'rona-owner-muted',text:s.cash_residual_note}):null)}",
      "function cashResidualCell(s){const frag=financeFragment(),xs=Array.isArray(frag?.payments)?frag.payments:[],dealId=String(s?.deal_id||''),rel=xs.filter(x=>String(x.deal_id||'')===dealId&&String(x.bank_fact_status||'').toUpperCase()==='BANK_CONFIRMED'&&['ALLOCATED','VERIFIED'].includes(String(x.allocation_status||'').toUpperCase())),valid=rel.filter(x=>x.allocated_amount!==null&&x.allocated_amount!==undefined&&Number.isFinite(Number(x.allocated_amount))),total=valid.reduce((n,x)=>n+Number(x.allocated_amount),0),currency=String(valid[0]?.currency||s?.currency||'');if(valid.length)return e('div',{},financePill('Распределено по сделке','success'),e('div',{class:'rona-owner-muted',text:money(total,currency)}));if(s?.received_amount===null||s?.received_amount===undefined||s?.received_amount==='')return financePill('Нет подтверждённых данных','neutral');const received=Number(s.received_amount);if(!Number.isFinite(received))return financePill('Нет подтверждённых данных','neutral');if(received>0)return financePill('Поступление подтверждено','success');if(received===0)return financePill('Поступлений нет','neutral');return financePill('Нет подтверждённых данных','neutral')}"
    ],
    [
      "'Остаток денежных средств внутри сделки'",
      "'Распределение поступлений'"
    ],
    [
      "let financeFlowFilter='RECEIVED';\nfunction renderPayments(){const f=financeFragment();",
      "function isolatePaymentsPage(){const p=page('payments');if(!p)return;let host=q(':scope > .rona-owner-page-content[data-owner-page=\\\"payments\\\"]',p)||q(':scope > .rona-owner-page-content',p);for(const child of Array.from(p.children)){if(child===host)continue;child.classList.add('rona-owner-original-hidden');child.setAttribute('aria-hidden','true');child.style.setProperty('display','none','important')}if(host){host.classList.remove('rona-owner-original-hidden');host.removeAttribute('aria-hidden');host.style.removeProperty('display');host.dataset.ownerPage='payments';host.dataset.ronaPaymentsOwner='finance-current-v2'}}\nlet financeFlowFilter='RECEIVED';\nfunction renderPayments(){isolatePaymentsPage();const f=financeFragment();"
    ],
    [
      "const totals=Array.isArray(f.paymentTotalsByCurrency)?f.paymentTotalsByCurrency:[],outs=Array.isArray(f.outgoingPayments)?f.outgoingPayments:[],sums=Array.isArray(f.dealFinanceSummaries)?f.dealFinanceSummaries:[],sumByDeal=new Map(sums.map(x=>[String(x.deal_id),x])),expectedTotals=totalsByCurrency(sums,'client_remaining_amount',x=>Number(x.client_remaining_amount)>0),outgoingTotals=totalsByCurrency(outs,'amount',x=>String(x.deal_allocation_status||'').toUpperCase()!=='NOT_DEAL'),grid=e('div',{class:'rona-owner-grid rona-fin-kpi-grid'});",
      "const totals=Array.isArray(f.paymentTotalsByCurrency)?f.paymentTotalsByCurrency:[],outs=Array.isArray(f.outgoingPayments)?f.outgoingPayments:[],sums=Array.isArray(f.dealFinanceSummaries)?f.dealFinanceSummaries:[],sumByDeal=new Map(sums.map(x=>[String(x.deal_id),x])),dealStateById=new Map((Array.isArray(adminData?.deals)?adminData.deals:[]).map(x=>[String(x.deal_id),x])),dueStatus=s=>String(dealStateById.get(String(s?.deal_id||''))?.finance_status||'').toUpperCase(),isLive=s=>{const d=dealStateById.get(String(s?.deal_id||''));if(!d)return true;const b=String(d.business_status||'').toUpperCase(),l=String(d.lifecycle_state||'').toUpperCase();return !['CANCELLED','CANCELED','ARCHIVED','CLOSED','VOID','TERMINATED'].includes(b)&&!['ARCHIVED','CLOSED','SUPERSEDED'].includes(l)},currentExpected=s=>isLive(s)&&Number(s?.client_remaining_amount)>0&&['DUE','OVERDUE','PAYMENT_DUE','AWAITING_PAYMENT'].includes(dueStatus(s)),deferredExpected=s=>isLive(s)&&Number(s?.client_remaining_amount)>0&&dueStatus(s)==='NOT_DUE',currentExpectedTotals=totalsByCurrency(sums,'client_remaining_amount',currentExpected),deferredExpectedTotals=totalsByCurrency(sums,'client_remaining_amount',deferredExpected),outgoingTotals=totalsByCurrency(outs,'amount',x=>String(x.deal_allocation_status||'').toUpperCase()!=='NOT_DEAL'),grid=e('div',{class:'rona-owner-grid rona-fin-kpi-grid'});"
    ],
    [
      "grid.append(financeKpiCard('Подтверждено поступлений','received',totals),financeKpiCard('Ожидается поступлений','expected',expectedTotals),financeKpiCard('Оплачено в рамках сделок','paid',outgoingTotals));",
      "grid.append(financeKpiCard('Подтверждено поступлений','received',totals),financeKpiCard('Ожидается поступлений — текущий период','expected',currentExpectedTotals),financeKpiCard('Ожидается поступлений — отложенный период','expected',deferredExpectedTotals),financeKpiCard('Оплачено в рамках сделок','paid',outgoingTotals));"
    ],
    [
      "const exp=sums.filter(s=>Number(s.client_remaining_amount)>0);const expected=exp.length?card('Ожидается поступлений',tbl(['Deal ID','Клиент','Обязательство','Поступило','Ожидается','Finance','Accounting'],exp.map(s=>[s.deal_id||'—',s.client_name||s.client_id||'—',s.obligation_amount===null||s.obligation_amount===undefined?'__OLD_NULL__':money(s.obligation_amount,s.currency),money(s.received_amount,s.currency),money(s.client_remaining_amount,s.currency),financeStatusCell(s.finance_status),accountingStatusCell(s.accounting_status)]))):card('Ожидается поступлений',e('div',{class:'rona-owner-muted',text:'Подтверждённых ожидаемых поступлений по действующим сделкам нет.'}));".replace('__OLD_NULL__',['Не','сформировано'].join(' ')),
      "const currentExp=sums.filter(currentExpected),deferredExp=sums.filter(deferredExpected),expectedCurrent=currentExp.length?card('Ожидается поступлений — текущий период',tbl(['Deal ID','Клиент','Обязательство','Поступило','Ожидается сейчас','Состояние оплаты','Accounting'],currentExp.map(s=>[s.deal_id||'—',s.client_name||s.client_id||'—',s.obligation_amount===null||s.obligation_amount===undefined?'—':money(s.obligation_amount,s.currency),money(s.received_amount,s.currency),money(s.client_remaining_amount,s.currency),financeStatusCell(s.finance_status),accountingStatusCell(s.accounting_status)]))):card('Ожидается поступлений — текущий период',e('div',{class:'rona-owner-muted',text:'Платежей, срок которых наступил в текущем периоде, нет.'})),expectedDeferred=deferredExp.length?card('Ожидается поступлений — отложенный период',tbl(['Deal ID','Клиент','Обязательство','Поступило','К оплате позднее','Состояние оплаты','Период'],deferredExp.map(s=>[s.deal_id||'—',s.client_name||s.client_id||'—',s.obligation_amount===null||s.obligation_amount===undefined?'—':money(s.obligation_amount,s.currency),money(s.received_amount,s.currency),money(s.client_remaining_amount,s.currency),financeStatusCell(s.finance_status),financePill('Срок не наступил','info')]))):card('Ожидается поступлений — отложенный период',e('div',{class:'rona-owner-muted',text:'Отложенных платежей по условиям действующих сделок нет.'})),expected=e('div',{},expectedCurrent,expectedDeferred);"
    ],
    [
      "replacePage('payments',e('div',{},head,filter,summary,detail))}",
      "replacePage('payments',e('div',{},head,filter,summary,detail));isolatePaymentsPage();window.__RONA_PAYMENTS_CURRENT_STATE__={generatedAt:window.__RONA_OWNER_AI_SYNC_SNAPSHOT__?.generatedAt||null,current:currentExpectedTotals,deferred:deferredExpectedTotals}}"
    ],
    [
      "dealStateById=new Map((Array.isArray(adminData?.deals)?adminData.deals:[]).map(x=>[String(x.deal_id),x])),",
      "dealStateRows=Array.isArray(window.__RONA_DEALS_CURRENT_STATE_SNAPSHOT__?.deals)?window.__RONA_DEALS_CURRENT_STATE_SNAPSHOT__.deals:(Array.isArray(adminData?.deals)?adminData.deals:[]),dealStateById=new Map(dealStateRows.map(x=>[String(x.deal_id),x])),"
    ]
  ];
  for(const [from,to] of replacements){if(!script.includes(from))throw new Error('PAYMENTS_PATCH_SOURCE_MISMATCH');script=script.replace(from,to)}
  return script;
}

function patchOperationsFunctionalRuntime(script){
  const replacements=[
    [
      "function renderDocuments(){const rows=(adminData?.dealDocuments||[]).map(x=>[x.deal_id,x.document_kind,x.authoritative_filename,x.checked_by_admin?'Проверено':'В работе',docButton(x,'Скачать')]);replacePage('documents',card('Документы сделок',tbl(['Сделка','Документ','Файл','Статус','Действие'],rows)))}",
      "function renderDocuments(){const rows=(adminData?.dealDocuments||[]).map(x=>{const actions=e('div',{class:'rona-owner-actions'}),review=e('button',{text:x.checked_by_admin?'Снять отметку':'Отметить проверенным',onclick:async()=>{review.disabled=true;try{await post('/admin/documents/'+encodeURIComponent(x.document_id)+'/review',{checked:!x.checked_by_admin});await refreshAdmin()}catch(err){review.disabled=false;await notify(err.code||err.message,'Ошибка')}}});actions.append(docButton(x,'Скачать'),review);return[x.deal_id,x.document_kind,x.authoritative_filename,x.checked_by_admin?('Проверено'+(x.checked_at?' · '+date(x.checked_at):'')):'Требует проверки',actions]});replacePage('documents',card('Документы сделок',rows.length?tbl(['Сделка','Документ','Файл','Статус','Действия'],rows):e('div',{class:'rona-owner-muted',text:'Документы сделок отсутствуют.'})))}"
    ],
    [
      "function ensureAdminHomeAutoRefresh(){if(window.__RONA_ADMIN_HOME_AUTOREFRESH__)return;window.__RONA_ADMIN_HOME_AUTOREFRESH__=setInterval(async()=>{if(document.visibilityState!=='visible')return;const p=page('home');if(!p||getComputedStyle(p).display==='none')return;try{await refreshAdmin()}catch(_){}},60000)}",
      "function ensureAdminHomeAutoRefresh(){window.__RONA_ADMIN_HOME_AUTOREFRESH__='authority-v1-30s-safe'}"
    ],
    [
      "async function ownerAdminRefreshTick(force=false){if(ownerAdminRefreshBusy||(!force&&!ownerAdminRefreshSafe()))return;if(force&&location.pathname!=='/portal/admin')return;ownerAdminRefreshBusy=true;try{const next=await call('/admin/bootstrap');adminData=next;window.__RONA_OWNER_ADMIN_SNAPSHOT__=next;if(ownerAdminRefreshSafe())ownerAdminRenderCurrent();window.dispatchEvent(new CustomEvent('rona:admin-authority-refresh',{detail:{generatedAt:next?.generatedAt||next?.generated_at||null}}));window.__RONA_OWNER_ADMIN_LAST_REFRESH__=Date.now()}catch(err){window.__RONA_OWNER_ADMIN_REFRESH_ERROR__=String(err.code||err.message||err)}finally{ownerAdminRefreshBusy=false}}",
      "function ownerAdminStableValue(v){if(Array.isArray(v))return v.map(ownerAdminStableValue);if(v&&typeof v==='object'){const out={};for(const k of Object.keys(v).sort()){if(k==='generatedAt'||k==='generated_at')continue;out[k]=ownerAdminStableValue(v[k])}return out}return v}function ownerAdminSnapshotSignature(v){try{return JSON.stringify(ownerAdminStableValue(v))}catch(_e){return''}}async function ownerAdminRefreshTick(force=false){if(ownerAdminRefreshBusy||(!force&&!ownerAdminRefreshSafe()))return;if(force&&location.pathname!=='/portal/admin')return;ownerAdminRefreshBusy=true;try{const next=await call('/admin/bootstrap'),nextSignature=ownerAdminSnapshotSignature(next),previousSignature=window.__RONA_OWNER_ADMIN_SOURCE_SIGNATURE__||ownerAdminSnapshotSignature(adminData),changed=!!force||!previousSignature||nextSignature!==previousSignature;adminData=next;window.__RONA_OWNER_ADMIN_SNAPSHOT__=next;window.__RONA_OWNER_ADMIN_SOURCE_SIGNATURE__=nextSignature;window.__RONA_OWNER_ADMIN_REFRESH_ERROR__=null;window.__RONA_OWNER_ADMIN_REFRESH_STATE__={mode:'CHANGE_ONLY',changed,checkedAt:Date.now(),signature:nextSignature};if(changed&&ownerAdminRefreshSafe())ownerAdminRenderCurrent();if(changed)window.dispatchEvent(new CustomEvent('rona:admin-authority-refresh',{detail:{generatedAt:next?.generatedAt||next?.generated_at||null,sourceAsOf:next?.operations?.freshness?.source_as_of||null,sourceSignature:nextSignature,changed:true}}));window.__RONA_OWNER_ADMIN_LAST_REFRESH__=Date.now();return next}catch(err){window.__RONA_OWNER_ADMIN_REFRESH_ERROR__=String(err.code||err.message||err);window.dispatchEvent(new CustomEvent('rona:admin-refresh-error',{detail:{code:window.__RONA_OWNER_ADMIN_REFRESH_ERROR__}}));if(force)throw err;return null}finally{ownerAdminRefreshBusy=false}}"
    ],
    [
      "async function refreshAdmin(){adminData=await call('/admin/bootstrap');window.__RONA_OWNER_ADMIN_SNAPSHOT__=adminData;renderAdmin();return adminData}",
      "async function refreshAdmin(){adminData=await call('/admin/bootstrap');window.__RONA_OWNER_ADMIN_SNAPSHOT__=adminData;window.__RONA_OWNER_ADMIN_SOURCE_SIGNATURE__=ownerAdminSnapshotSignature(adminData);renderAdmin();return adminData}"
    ],
    [
      "function bindOwnerAdminAutoRefresh(){if(window.__RONA_OWNER_ADMIN_AUTO_REFRESH__)return;window.__RONA_OWNER_ADMIN_AUTO_REFRESH__='authority-v1-30s-safe';setInterval(()=>ownerAdminRefreshTick(false),30000);window.addEventListener('pageshow',()=>ownerAdminRefreshTick(false));document.addEventListener('visibilitychange',()=>{if(!document.hidden)ownerAdminRefreshTick(false)},{passive:true})}",
      "function bindOwnerAdminAutoRefresh(){if(window.__RONA_OWNER_ADMIN_AUTO_REFRESH__)return;window.__RONA_OWNER_ADMIN_AUTO_REFRESH__='authority-change-only-v2';window.addEventListener('pageshow',()=>ownerAdminRefreshTick(false));document.addEventListener('visibilitychange',()=>{if(!document.hidden)ownerAdminRefreshTick(false)},{passive:true})}"
    ],
    [
      "async function refreshAdmin(){try{adminSync=await load('/admin/ai-sync');window.__RONA_OWNER_AI_SYNC_ERROR__=null;window.__RONA_OWNER_AI_SYNC_SNAPSHOT__=adminSync;renderAdmin();window.dispatchEvent(new CustomEvent('rona:finance-sync',{detail:{generatedAt:adminSync?.generatedAt||null,sourceAsOf:adminSync?.financeFragment?.sourceAsOf||null}}))}catch(e){window.__RONA_OWNER_AI_SYNC_ERROR__=String(e&&e.message?e.message:e)}}",
      "function ownerAiStableValue(v){if(Array.isArray(v))return v.map(ownerAiStableValue);if(v&&typeof v==='object'){const out={};for(const k of Object.keys(v).sort()){if(k==='generatedAt'||k==='generated_at')continue;out[k]=ownerAiStableValue(v[k])}return out}return v}function ownerAiStableSignature(v){try{return JSON.stringify(ownerAiStableValue(v))}catch(_e){return''}}function ownerFinanceSignature(v){return ownerAiStableSignature(v&&v.financeFragment||null)}let ownerAiSyncBusy=false;async function refreshAdmin(initial=false){if(ownerAiSyncBusy)return;ownerAiSyncBusy=true;try{const next=await load('/admin/ai-sync'),nextSignature=ownerAiStableSignature(next),nextFinanceSignature=ownerFinanceSignature(next),previousSignature=window.__RONA_OWNER_AI_SYNC_SIGNATURE__||ownerAiStableSignature(adminSync),previousFinanceSignature=window.__RONA_OWNER_FINANCE_SIGNATURE__||ownerFinanceSignature(adminSync),adminChanged=!!initial||!previousSignature||nextSignature!==previousSignature,financeChanged=!!initial||!previousFinanceSignature||nextFinanceSignature!==previousFinanceSignature;adminSync=next;window.__RONA_OWNER_AI_SYNC_ERROR__=null;window.__RONA_OWNER_AI_SYNC_SNAPSHOT__=next;window.__RONA_OWNER_AI_SYNC_SIGNATURE__=nextSignature;window.__RONA_OWNER_FINANCE_SIGNATURE__=nextFinanceSignature;window.__RONA_OWNER_AI_SYNC_REFRESH_STATE__={mode:'CHANGE_ONLY_5M_VISIBLE',adminChanged,financeChanged,checkedAt:Date.now(),signature:nextSignature,financeSignature:nextFinanceSignature};if(adminChanged)renderAdmin();if(financeChanged)window.dispatchEvent(new CustomEvent('rona:finance-sync',{detail:{generatedAt:next?.generatedAt||null,sourceAsOf:next?.financeFragment?.sourceAsOf||null,sourceSignature:nextFinanceSignature,changed:true}}))}catch(e){window.__RONA_OWNER_AI_SYNC_ERROR__=String(e&&e.message?e.message:e)}finally{ownerAiSyncBusy=false}}"
    ],
    [
      "function startAdmin(){renderAdmin();refreshAdmin();setInterval(refreshAdmin,60000);new MutationObserver(renderAdmin).observe(document.body,{childList:true,subtree:true})}",
      "function startAdmin(){window.__RONA_OWNER_AI_SYNC_POLL_MS__=300000;window.__RONA_OWNER_AI_REFRESH__=refreshAdmin;window.__RONA_OWNER_AI_LAST_REFRESH__=Date.now();refreshAdmin(true);setInterval(()=>{if(document.visibilityState==='visible'){window.__RONA_OWNER_AI_LAST_REFRESH__=Date.now();refreshAdmin(false)}},300000);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&Date.now()-Number(window.__RONA_OWNER_AI_LAST_REFRESH__||0)>=300000){window.__RONA_OWNER_AI_LAST_REFRESH__=Date.now();refreshAdmin(false)}},{passive:true})}"
    ]
  ];
  for(const [from,to] of replacements){if(!script.includes(from))throw new Error('OPERATIONS_FUNCTIONAL_PATCH_SOURCE_MISMATCH');script=script.replace(from,to)}
  return script;
}


// Analytics V6. Permanently retire the old Admin table renderer. This writer
// lived in owner-ui chunks and replaced canonical Analytics on refresh/nav.
function patchRetiredAnalyticsOwner(source){
  let patched=String(source||'');
  const begin=patched.indexOf('function renderAnalytics(){');
  const end=begin<0?-1:patched.indexOf('function appendAgentAssignment(){',begin);
  if(begin<0||end<=begin||patched.indexOf('function renderAnalytics(){',begin+1)>=0)
    throw new Error('ANALYTICS_V6_LEGACY_RENDERER_SOURCE_LOCK_MISMATCH');
  if(!patched.slice(begin,end).includes("replacePage('analytics',c)"))
    throw new Error('ANALYTICS_V6_LEGACY_CHART_OWNER_MISMATCH');
  patched=patched.slice(0,begin)+patched.slice(end);
  const route=',analytics:renderAnalytics';
  const startup='renderRadio();renderAnalytics();appendAgentAssignment();';
  if(patched.split(route).length!==2||patched.split(startup).length!==2)
    throw new Error('ANALYTICS_V6_LEGACY_ROUTE_SOURCE_LOCK_MISMATCH');
  patched=patched.replace(route,'').replace(startup,'renderRadio();appendAgentAssignment();');
  // Retain analytics in OWNER_ADMIN_PAGES: the current shell's lazy loader
  // must still receive navigation and refresh. No second writer is allowed.
  if(!patched.includes("OWNER_ADMIN_PAGES=new Set(['home'")||
     !patched.includes("'analytics','access'])")||
     patched.includes('renderAnalytics()')||
     patched.includes("replacePage('analytics'")||
     patched.includes('analytics:renderAnalytics'))
    throw new Error('ANALYTICS_V6_MULTIPLE_WRITERS_STILL_PRESENT');
  return "window.__RONA_ADMIN_ANALYTICS_LEGACY_OWNER_RETIRED__='20261011-v6-single-canonical-owner';\n"+patched;
}

function patchAdminBootstrapTelemetry(script){
  let patched=String(script||'');
  const refreshOld="async function refreshAdmin(){adminData=await call('/admin/bootstrap');window.__RONA_OWNER_ADMIN_SNAPSHOT__=adminData;window.__RONA_OWNER_ADMIN_SOURCE_SIGNATURE__=ownerAdminSnapshotSignature(adminData);renderAdmin();return adminData}";
  const refreshNew="async function refreshAdmin(reason='ADMIN_MAIN_REFRESH'){adminData=await call('/admin/bootstrap',{headers:{accept:'application/json','x-rona-client-source':'ADMIN_MAIN_REFRESH','x-rona-client-refresh-reason':String(reason||'ADMIN_MAIN_REFRESH')}});window.__RONA_OWNER_ADMIN_SNAPSHOT__=adminData;window.__RONA_OWNER_ADMIN_SOURCE_SIGNATURE__=ownerAdminSnapshotSignature(adminData);renderAdmin();return adminData}";
  if(!patched.includes(refreshOld))throw new Error('ADMIN_MAIN_BOOTSTRAP_TELEMETRY_REFRESH_SOURCE_MISMATCH');
  patched=patched.replace(refreshOld,refreshNew);

  const tickOld="const next=await call('/admin/bootstrap'),nextSignature=ownerAdminSnapshotSignature(next)";
  const tickNew="const next=await call('/admin/bootstrap',{headers:{accept:'application/json','x-rona-client-source':'ADMIN_MAIN_REFRESH_TICK','x-rona-client-refresh-reason':force?'ADMIN_MAIN_FORCE':'ADMIN_MAIN_EVENT'}}),nextSignature=ownerAdminSnapshotSignature(next)";
  if(!patched.includes(tickOld))throw new Error('ADMIN_MAIN_BOOTSTRAP_TELEMETRY_TICK_SOURCE_MISMATCH');
  patched=patched.replace(tickOld,tickNew);

  const bootOld="try{await refreshAdmin();bindOwnerAdminAutoRefresh()}catch(err){window.__RONA_OWNER_ADMIN_ERROR__=String(err.code||err.message||err)}";
  const bootNew="try{await refreshAdmin('ADMIN_MAIN_BOOT');bindOwnerAdminAutoRefresh()}catch(err){window.__RONA_OWNER_ADMIN_ERROR__=String(err.code||err.message||err)}";
  if(!patched.includes(bootOld))throw new Error('ADMIN_MAIN_BOOTSTRAP_TELEMETRY_BOOT_SOURCE_MISMATCH');
  patched=patched.replace(bootOld,bootNew);

  return "window.__RONA_ADMIN_BOOTSTRAP_TELEMETRY__='ADMIN_BOOTSTRAP_RESIDUAL_V1';\n"+patchRetiredAnalyticsOwner(patched);
}

function patchDealsCurrentOnlyNoFlash(script){
  let patched=String(script||'');
  const legacy="if(!window.__RONA_DEALS_2V_FINANCE_LISTENER__){window.__RONA_DEALS_2V_FINANCE_LISTENER__=true;window.addEventListener('rona:finance-sync',()=>{try{renderDeals()}catch(_e){}})}";
  const current="if(!window.__RONA_DEALS_2V_FINANCE_LISTENER__){window.__RONA_DEALS_2V_FINANCE_LISTENER__=true;window.addEventListener('rona:finance-sync',()=>{try{renderDealsCurrentShell()}catch(_e){}})}";
  if(!patched.includes(legacy))throw new Error('DEALS_CURRENT_ONLY_FINANCE_LISTENER_SOURCE_MISMATCH');
  patched=patched.replace(legacy,current);
  if(patched.includes("rona:finance-sync',()=>{try{renderDeals()}"))throw new Error('DEALS_LEGACY_FINANCE_RENDERER_STILL_WIRED');
  return "window.__RONA_DEALS_SINGLE_OWNER_NOFLASH__='current-state-v1';\n"+patched;
}


function patchRailSingleOwner(script){
  let patched=String(script||'');
  const legacyStart='function renderRail(){';
  const legacyEnd='\nfunction renderRadio(){';
  const start=patched.indexOf(legacyStart);
  const end=start<0?-1:patched.indexOf(legacyEnd,start);
  if(start<0||end<=start)throw new Error('RAIL_STAGE_A1_LEGACY_RENDERER_SOURCE_MISMATCH');
  const legacy=patched.slice(start,end);
  if(!legacy.includes("replacePage('monitoring',"))throw new Error('RAIL_STAGE_A1_LEGACY_OWNER_CONTRACT_MISMATCH');
  patched=patched.slice(0,start)+patched.slice(end+1);

  const directLegacy='renderPayments();renderCash();renderRail();renderRadio();renderAnalytics();';
  const directCurrent='renderPayments();renderCash();renderRailCurrentShell();renderRadio();renderAnalytics();';
  if(!patched.includes(directLegacy))throw new Error('RAIL_STAGE_A1_RENDER_ADMIN_SOURCE_MISMATCH');
  patched=patched.replace(directLegacy,directCurrent);

  if(patched.includes('monitoring:renderRail,'))throw new Error('RAIL_STAGE_A1_LEGACY_ROUTE_REMAINS');
  if(patched.includes('function renderRail(){'))throw new Error('RAIL_STAGE_A1_LEGACY_FUNCTION_REMAINS');
  if(patched.includes('renderRail();'))throw new Error('RAIL_STAGE_A1_LEGACY_CALL_REMAINS');
  if(patched.includes("replacePage('monitoring',"))throw new Error('RAIL_STAGE_A1_LEGACY_REPLACE_REMAINS');
  const hookAnchor='function bindOwnerAdminAutoRefresh(){';
  if(!patched.includes(hookAnchor))throw new Error('RAIL_STAGE_A1_ADMIN_HOOK_SOURCE_MISMATCH');
  patched=patched.replace(hookAnchor,"window.__RONA_OWNER_ADMIN_RENDER__=renderAdmin;window.__RONA_OWNER_ADMIN_REFRESH_TICK__=ownerAdminRefreshTick;\n"+hookAnchor);

  return "window.__RONA_RAIL_SINGLE_OWNER__='stage-a1-current-only-v1';\n"+patched;
}


const SCRIPT=(patchAdminBootstrapTelemetry(patchDealsCurrentOnlyNoFlash(patchRailSingleOwner(patchAdminOwnerTaskCockpit(patchAdminOperationsCommandCenterV10Clean(patchOperationsFunctionalRuntime(patchPayments(RAW
  .replace('function renderOwnedAdminPage(id){',DEALS_SHELL+PRICES_SHELL+RAIL_SHELL+'function renderOwnedAdminPage(id){')
  .replace('prices:renderPrices,','prices:renderPricesCurrentShell,')
  .replace('deals:renderDeals,','deals:renderDealsCurrentShell,')
  .replace('monitoring:renderRail,','monitoring:renderRailCurrentShell,')
  .replace('renderAdminHome();renderPrices();renderApplications();renderDeals();renderDocuments();','renderAdminHome();renderPricesCurrentShell();renderApplications();renderDealsCurrentShell();renderDocuments();')))))))))+"\n(()=>{\n  const contract='PAYMENTS_FINANCE_RECONCILIATION_DIFFERENCE_UI_V7';\n  const sourceContract='FINANCE_RECONCILIATION_DIFFERENCE_PUBLICATION_V1';\n    const pageSelector='#page-payments';\n  const tickerId='rona-payments-reconciliation-title-ticker';\n  const tickerClass='rona-payments-reconciliation-title-ticker';\n  const hostClass='rona-has-reconciliation-ticker';\n  const styleId='rona-payments-reconciliation-title-ticker-style';\n\n  function normalize(metric){\n    const status=String(metric?.status||'').trim().toUpperCase();\n    const amount=metric?.amount;\n    const currency=String(metric?.currency||'').trim().toUpperCase();\n    const publisher=String(metric?.publisher_identity||'').trim().toUpperCase();\n    const role=String(metric?.functional_role||'').trim().toUpperCase();\n    const source=String(metric?.source_contract||'').trim();\n    const n=amount===null||amount===undefined?NaN:Number(amount);\n    const authoritative=status==='AUTHORITATIVE'\n      &&Number.isFinite(n)\n      &&/^[A-Z]{3}$/.test(currency)\n      &&publisher==='AI-FINANCE'\n      &&role==='FINANCE'\n      &&source===sourceContract\n      &&metric?.source_locked===true;\n    if(!authoritative)return{status:'TO_VERIFY',text:'Сверочная разница —',tone:'neutral',sourceId:String(metric?.source_id||''),sourceVersion:String(metric?.source_version||'')};\n    const formatted=new Intl.NumberFormat('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2}).format(Math.abs(n));\n    const sign=n>0?'+':n<0?'−':'';\n    return{\n      status:'AUTHORITATIVE',\n      text:'Сверочная разница '+sign+formatted+' '+currency,\n      tone:n<0?'negative':'positive',\n      sourceId:String(metric?.source_id||''),\n      sourceVersion:String(metric?.source_version||''),\n    };\n  }\n\n  function currentMetric(){\n    return window.__RONA_PAYMENTS_RECONCILIATION_DIFFERENCE__\n      || window.__RONA_PAYMENTS_V8_PROJECTION__?.finance_reconciliation_difference\n      || window.__RONA_OWNER_AI_SYNC_SNAPSHOT__?.paymentsV7Projection?.finance_reconciliation_difference\n      || null;\n  }\n\n  function exactPaymentsTitle(node){\n    return String(node?.textContent||'').trim()==='Платежи';\n  }\n\n  function findTitleFrame(){\n    const page=document.querySelector(pageSelector);\n    if(!page)return null;\n    const directHeroes=Array.from(page.querySelectorAll(':scope > .rona-visual-hero'));\n    const nestedHeroes=Array.from(page.querySelectorAll('.rona-visual-hero'));\n    const heroes=[...directHeroes,...nestedHeroes.filter(x=>!directHeroes.includes(x))];\n    const hero=heroes.find(candidate=>Array.from(candidate.querySelectorAll('h1,h2')).some(exactPaymentsTitle));\n    if(hero)return hero;\n    const titles=Array.from(page.querySelectorAll('h1,h2')).filter(exactPaymentsTitle);\n    const title=titles.find(el=>el.offsetParent!==null)||titles[0]||null;\n    if(!title)return null;\n    return title.closest('.page-header,.page-head,.rona-owner-card,header,section')||title.parentElement;\n  }\n\n  function installStyle(){\n    if(document.getElementById(styleId))return;\n    const style=document.createElement('style');\n    style.id=styleId;\n    style.textContent='@keyframes ronaReconTickerV7{0%{transform:translateX(100%)}14%,72%{transform:translateX(0)}100%{transform:translateX(-100%)}}.rona-visual-hero.'+hostClass+'{position:relative}.rona-visual-hero.'+hostClass+'>div:first-child{max-width:calc(100% - 400px)}#'+tickerId+'{position:absolute;right:22px;top:50%;transform:translateY(-50%);width:min(360px,40%);height:30px;overflow:hidden;display:flex;align-items:center;justify-content:flex-start;pointer-events:none;z-index:3}#'+tickerId+' .rona-recon-ticker-track{display:inline-block;min-width:max-content;padding-left:8px;font-size:13px;font-weight:900;letter-spacing:.01em;font-variant-numeric:tabular-nums;white-space:nowrap;animation:ronaReconTickerV7 8s linear infinite}#'+tickerId+'[data-tone=\"positive\"] .rona-recon-ticker-track{color:#4ade80;text-shadow:0 0 12px rgba(74,222,128,.20)}#'+tickerId+'[data-tone=\"negative\"] .rona-recon-ticker-track{color:#fb7185;text-shadow:0 0 12px rgba(251,113,133,.20)}#'+tickerId+'[data-tone=\"neutral\"] .rona-recon-ticker-track{color:#8fa8ba}@media(max-width:900px){.rona-visual-hero.'+hostClass+'>div:first-child{max-width:calc(100% - 330px)}#'+tickerId+'{width:min(300px,42%);right:16px}#'+tickerId+' .rona-recon-ticker-track{font-size:12px}}@media(max-width:640px){.rona-visual-hero.'+hostClass+'>div:first-child{max-width:none}#'+tickerId+'{position:static;transform:none;width:100%;height:24px;margin-top:8px}#'+tickerId+' .rona-recon-ticker-track{animation:none}}@media(prefers-reduced-motion:reduce){#'+tickerId+' .rona-recon-ticker-track{animation:none}}';\n    document.head.appendChild(style);\n  }\n\n  function removeLegacyNodes(){\n    for(const node of document.querySelectorAll('#rona-payments-reconciliation-heading,#rona-payments-reconciliation-difference,[data-rona-payments-reconciliation-difference]')){\n      node.remove();\n    }\n  }\n\n  function cleanupSingleton(frame){\n    removeLegacyNodes();\n    for(const host of document.querySelectorAll('.'+hostClass)){\n      if(host!==frame)host.classList.remove(hostClass);\n    }\n    const all=Array.from(document.querySelectorAll('[id=\"'+tickerId+'\"],.'+tickerClass));\n    let keeper=null;\n    for(const node of all){\n      const valid=!keeper&&node.id===tickerId&&node.parentElement===frame;\n      if(valid){keeper=node;continue}\n      node.remove();\n    }\n    return keeper;\n  }\n\n  function ensureTicker(){\n    const frame=findTitleFrame();\n    if(!frame){removeLegacyNodes();return null}\n    installStyle();\n    const computed=getComputedStyle(frame);\n    if(computed.position==='static')frame.style.position='relative';\n    if(frame.classList.contains('rona-visual-hero'))frame.classList.add(hostClass);\n    let ticker=cleanupSingleton(frame);\n    if(!ticker){\n      ticker=document.createElement('div');\n      ticker.id=tickerId;\n      ticker.className=tickerClass;\n      ticker.setAttribute('aria-label','Сверочная разница');\n      const track=document.createElement('span');\n      track.className='rona-recon-ticker-track';\n      ticker.appendChild(track);\n      frame.appendChild(ticker);\n    }\n    return ticker;\n  }\n\n  function renderMetric(metric){\n    const ticker=ensureTicker();\n    if(!ticker)return;\n    const normalized=normalize(metric);\n    const track=ticker.querySelector('.rona-recon-ticker-track');\n    if(track&&track.textContent!==normalized.text)track.textContent=normalized.text;\n    ticker.dataset.tone=normalized.tone;\n    ticker.dataset.status=normalized.status;\n    ticker.dataset.sourceId=normalized.sourceId;\n    ticker.dataset.sourceVersion=normalized.sourceVersion;\n  }\n\n  function refresh(){\n    renderMetric(currentMetric());\n  }\n\n  function bindSingletonRuntime(){\n    const oldObserver=window.__RONA_PAYMENTS_RECONCILIATION_PAGE_OBSERVER__;\n    if(oldObserver&&typeof oldObserver.disconnect==='function')oldObserver.disconnect();\n    window.__RONA_PAYMENTS_RECONCILIATION_PAGE_OBSERVER__=null;\n\n    const oldFocus=window.__RONA_PAYMENTS_RECONCILIATION_FOCUS_HANDLER__;\n    if(oldFocus)window.removeEventListener('focus',oldFocus);\n    const oldVisibility=window.__RONA_PAYMENTS_RECONCILIATION_VISIBILITY_HANDLER__;\n    if(oldVisibility)document.removeEventListener('visibilitychange',oldVisibility);\n    const oldFinanceSync=window.__RONA_PAYMENTS_RECONCILIATION_FINANCE_SYNC_HANDLER__;\n    if(oldFinanceSync)window.removeEventListener('rona:finance-sync',oldFinanceSync);\n\n    const focusHandler=()=>refresh();\n    const visibilityHandler=()=>{if(document.visibilityState==='visible')refresh()};\n    const financeSyncHandler=()=>refresh();\n    window.__RONA_PAYMENTS_RECONCILIATION_FOCUS_HANDLER__=focusHandler;\n    window.__RONA_PAYMENTS_RECONCILIATION_VISIBILITY_HANDLER__=visibilityHandler;\n    window.__RONA_PAYMENTS_RECONCILIATION_FINANCE_SYNC_HANDLER__=financeSyncHandler;\n    window.addEventListener('focus',focusHandler);\n    document.addEventListener('visibilitychange',visibilityHandler);\n    window.addEventListener('rona:finance-sync',financeSyncHandler);\n\n    const page=document.querySelector(pageSelector);\n    if(page){\n      let cleanupQueued=false;\n      const observer=new MutationObserver(records=>{\n        const duplicateAdded=records.some(record=>Array.from(record.addedNodes||[]).some(node=>{\n          if(!(node instanceof Element))return false;\n          if(node.id===tickerId||node.classList?.contains(tickerClass))return true;\n          return Boolean(node.querySelector?.('[id=\"'+tickerId+'\"],.'+tickerClass));\n        }));\n        const frameReplaced=records.some(record=>record.target===page);\n        if(!duplicateAdded&&!frameReplaced)return;\n        if(cleanupQueued)return;\n        cleanupQueued=true;\n        queueMicrotask(()=>{\n          cleanupQueued=false;\n          renderMetric(currentMetric());\n        });\n      });\n      observer.observe(page,{childList:true,subtree:true});\n      window.__RONA_PAYMENTS_RECONCILIATION_PAGE_OBSERVER__=observer;\n    }\n  }\n\n  function start(){\n    window.__RONA_PAYMENTS_RECONCILIATION_DIFFERENCE_RUNTIME__=contract;\n    cleanupSingleton(findTitleFrame());\n    bindSingletonRuntime();\n    renderMetric(currentMetric());\n    if(window.__RONA_PAYMENTS_RECONCILIATION_DIFFERENCE_TIMER__)clearInterval(window.__RONA_PAYMENTS_RECONCILIATION_DIFFERENCE_TIMER__);\n    window.__RONA_PAYMENTS_RECONCILIATION_DIFFERENCE_TIMER__=null;\n    window.__RONA_PAYMENTS_RECONCILIATION_REFRESH_MODE__='OWNER_FINANCE_SYNC_EVENT_V1';\n    setTimeout(refresh,0);\n  }\n\n  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();\n})();";

export async function onRequest(){
  return new Response(SCRIPT,{status:200,headers:{
    'content-type':'application/javascript; charset=utf-8',
    'cache-control':'no-store, no-cache, must-revalidate',
    'pragma':'no-cache',
    'expires':'0',
    'x-content-type-options':'nosniff',
    'x-rona-ui':'main-v2',
    'x-rona-ui-build':BUILD,
    'x-rona-operations-center':OPERATIONS_COMMAND_CENTER_VERSION,
    'x-rona-owner-task-cockpit':'v1',
    'x-rona-deals-owner':'current-only-v1.5',
    'x-rona-prices-owner':'current-only-single-owner-v1',
    'x-rona-payments-ui':'finance-current-v2',
    'x-rona-payments-handoff':'canonical-finance-v3'
  }});
}