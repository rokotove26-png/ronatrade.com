(() => {
 'use strict';
 const admin=location.pathname==='/portal/admin'||location.pathname==='/portal/admin.html',client=location.pathname==='/portal/client'||location.pathname==='/portal/client.html';
 if(!admin&&!client)return;
 const number=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;
 const ccy=v=>/^[A-Z]{3}$/.test(String(v||'').toUpperCase())?String(v).toUpperCase():null;
 const money=m=>m&&String(m.status).toUpperCase()==='AUTHORITATIVE'&&number(m.amount)!==null&&ccy(m.currency)?{amount:number(m.amount),currency:ccy(m.currency)}:null;
 const fmtAmount=v=>admin?(window.__RONA_PAYMENTS_MONEY_DISPLAY__?.formatAmount(v)??'—'):v.toLocaleString('ru-RU',{minimumFractionDigits:Number.isInteger(v)?0:2,maximumFractionDigits:2});
 const states=[['Получено','received'],['Ожидается сейчас','now'],['Позднее','later'],['Условно','conditional']];
 const node=(t,cls,v)=>{const a=document.createElement(t);if(cls)a.className=cls;if(v!==undefined)a.textContent=String(v);return a};
 function rows(){
  if(admin){
   const p=window.__RONA_PAYMENTS_V8_PROJECTION__;
   if(!p||!Array.isArray(p.deals))return null;
   return p.deals.map(d=>({id:String(d.deal_id||''),items:[money(d.verified_received),money(d.due_now),money(d.expected_not_due),money(d.future_conditional)]}));
  }
  const p=window.__RONA_CLIENT_PAYMENTS_STATE__,ctx=window.RONA_CLIENT_CONTEXT?.getCurrentContext?.();
  if(!p||!ctx||p.source!=='CURRENT_CONTEXT_FINANCE_PROJECTION'||String(p.client_id)!==String(ctx.client_id)||String(p.contract_id)!==String(ctx.contract_id))return null;
  return (Array.isArray(p.deals)?p.deals:[]).filter(d=>d.client_payments_monitoring_active!==false).map(d=>{
   const cur=ccy(d.payment_currency),ok=d.payment_source==='FINANCE_V7_AUTHORITATIVE'&&d.payment_authority_state==='AUTHORITATIVE'&&!!cur;
   const cell=v=>ok&&number(v)!==null?{amount:number(v),currency:cur}:null;
   return{id:String(d.deal_id||''),items:[cell(d.payment_received_amount),cell(d.payment_due_now),cell(d.payment_expected_not_due),cell(d.payment_future_conditional)]}
  });
 }
 let signature='',host=null;
 function render(){
  const page=document.getElementById('page-payments');
  if(!page?.classList.contains('active'))return;
  const parent=client?page.querySelector('[data-rona-client-payments-owner="finance-authoritative-v1"]'):page.querySelector(':scope > .rona-owner-page-content');
  if(!parent)return;
  const raw=rows(),items=raw?.filter(x=>x.id)||null;
  if(!items){host?.remove();signature='';return}
  const key=JSON.stringify(items);
  if(host?.isConnected&&host.parentElement===parent&&key===signature)return;
  host?.remove();host=node('section','rona-rd-finance-lanes');host.setAttribute('aria-label','Платёжные потоки');signature=key;
  host.append(node('h2','rona-rd-flow-heading','Платёжные потоки'));
  if(!items.length){host.append(node('p','rona-rd-flow-empty','Нет сделок в текущем контуре.'));parent.prepend(host);return}
  const board=node('div','rona-rd-flow-board'),header=node('div','rona-rd-flow-row rona-rd-flow-header');header.append(node('div','','Сделка'));for(const [title] of states)header.append(node('div','',title));board.append(header);
  for(const d of items){
   const row=node('div','rona-rd-flow-row');row.append(node('div','rona-rd-flow-id',d.id));
   // Ratios are visual only and grouped by native currency within this deal.
   const currencyMax=new Map();for(const m of d.items)if(m)currencyMax.set(m.currency,Math.max(currencyMax.get(m.currency)||0,m.amount));
   d.items.forEach((v,i)=>{const cell=node('div','rona-rd-flow-cell');cell.dataset.tone=states[i][1];if(v){const line=node('span','rona-rd-flow-line'),fill=node('i','');fill.style.width=(currencyMax.get(v.currency)>0?100*v.amount/currencyMax.get(v.currency):0)+'%';line.append(fill);cell.append(node('b','',fmtAmount(v.amount)+' '+v.currency),line)}else cell.append(node('b','rona-rd-flow-unknown','—'));row.append(cell)});
   board.append(row);
  }
  host.append(board);parent.prepend(host)
 }
 const timer=setInterval(()=>{if(!document.hidden)render()},900);addEventListener('pagehide',()=>clearInterval(timer),{once:true});
})();
