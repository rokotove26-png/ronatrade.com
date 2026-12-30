/* Sales-only read model. No draft/private fields, storage, network, or mutations. */
(function(root){'use strict';
const exact=(o,keys)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join('|')===[...keys].sort().join('|');
const text=(v,max=320)=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=max&&!/[\u0000-\u001f\u007f]/.test(v);
const decimal=v=>typeof v==='string'&&/^-?(?:0|[1-9][0-9]{0,8})(?:\.[0-9]{1,6})?$/.test(v);
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const timestamp=v=>typeof v==='string'&&v.length<=40&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(v)&&date(v.slice(0,10))&&Number.isFinite(Date.parse(v));
const fields=['product','producer','originCountryCode','destinationCountryCode','destination','border','basis','currency','unit','transport','minimumWagons','formula','fixedPrice','validFrom','validTo','buyerPayments','paymentDeadlineBankingDays','availability'];
const triggers=['SHIPMENT_DATE','BORDER_CROSSING','DAP_DELIVERY','DELIVERY','DOCUMENTS_RECEIVED','PREPAYMENT'];
const payment=p=>exact(p,['advancePercent','balancePercent','balanceTrigger'])&&Number.isInteger(p.advancePercent)&&p.advancePercent>=0&&p.advancePercent<=100&&Number.isInteger(p.balancePercent)&&p.balancePercent>=0&&p.advancePercent+p.balancePercent===100&&triggers.includes(p.balanceTrigger);
function parse(data){
 if(!exact(data,['source','publishedAt','asOf','items'])||data.source!=='FORMULA_PRICE_PUBLICATION_V1'||!date(data.asOf)||!(data.publishedAt===null||timestamp(data.publishedAt))||!Array.isArray(data.items)||data.items.length>2000||(!data.publishedAt&&data.items.length))throw Error('PUBLISHED_PRICE_PROJECTION_INVALID');
 const items=[];for(const r of data.items){
  if(!exact(r,fields)||!['product','producer','destination'].every(k=>text(r[k]))||!['originCountryCode','destinationCountryCode'].every(k=>typeof r[k]==='string'&&/^[A-Z]{2}$/.test(r[k]))||!(r.border===null||text(r.border))||!['EXW','FCA','CPT','CIP','DAP','DPU','DDP'].includes(r.basis)||r.currency!=='USD'||r.unit!=='TONNE'||!['RAIL','ROAD'].includes(r.transport)||!(r.transport==='RAIL'?Number.isSafeInteger(r.minimumWagons)&&r.minimumWagons>0:r.minimumWagons===null)||!date(r.validFrom)||!date(r.validTo)||r.validFrom>r.validTo||!(r.availability==='CURRENT'?r.validFrom<=data.asOf&&data.asOf<=r.validTo:r.availability==='UPCOMING'&&data.asOf<r.validFrom)||!Array.isArray(r.buyerPayments)||!r.buyerPayments.length||r.buyerPayments.length>5||!r.buyerPayments.every(payment)||!(r.paymentDeadlineBankingDays===null||Number.isSafeInteger(r.paymentDeadlineBankingDays)&&r.paymentDeadlineBankingDays>0))throw Error('PUBLISHED_PRICE_ROW_INVALID');
  if(r.formula===null){if(!decimal(r.fixedPrice)||Number(r.fixedPrice)<=0)throw Error('PUBLISHED_PRICE_AMOUNT_INVALID');}
  else if(!exact(r.formula,['indexCode','salePremium','pricingDateBasis'])||!text(r.formula.indexCode,80)||!decimal(r.formula.salePremium)||r.formula.pricingDateBasis!=='SHIPMENT_DATE'||r.fixedPrice!==null)throw Error('PUBLISHED_PRICE_FORMULA_INVALID');
  items.push(Object.freeze({...r,formula:r.formula?Object.freeze({...r.formula}):null,buyerPayments:Object.freeze(r.buyerPayments.map(p=>Object.freeze({...p})))}));
 }
 return Object.freeze({source:data.source,publishedAt:data.publishedAt,asOf:data.asOf,items:Object.freeze(items)});
}
function store({scope,visible,read,notify}){let generation=0,flight=null,value=null,key=null,status='load';
 const reset=()=>{generation++;flight?.abort();flight=null;value=null;key=null;status='load';};
 const current=()=>scope()===key&&visible()?value:null;
 async function refresh(invalidate=false){const k=scope();if(!k||!visible())return;if(flight&&key===k&&!invalidate)return;reset();key=k;const id=generation,controller=new AbortController();flight=controller;notify('load');
  try{const data=parse(await read(controller.signal));if(id!==generation||scope()!==k||!visible())return;value=data;status=data.items.length?'published':'empty';notify(status);}
  catch(e){if(id!==generation||scope()!==k||!visible()||e?.name==='AbortError')return;value=null;status=e?.denied?'denied':'error';notify(status);}
  finally{if(id===generation)flight=null;}
 }
 return Object.freeze({reset,refresh,current});
}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const words={
 origin:['Откуда','Origin','产地'],basis:['Базис','Delivery basis','交货条件'],price:['Цена','Price','价格'],all:['Все страны','All countries','所有国家'],rail:['ЖД','Rail','铁路'],road:['Авто','Road','公路'],transport:['Как везём','Transport','运输方式'],published:['Опубликовано','Published','发布时间'],valid:['Действует','Valid','有效期'],pay:['Оплата','Payment','付款'],minimum:['Минимум вагонов','Minimum wagons','最少车皮'],deadline:['Срок оплаты, банковских дней','Payment deadline, banking days','付款期限（银行工作日）'],destination:['Пункт назначения','Destination','目的地'],border:['Переход','Border crossing','边境口岸'],future:['Будет действовать','Upcoming','即将生效'],current:['Действует','Current','有效'],terms:['Уровень предложения — не история','Offer level — not history','报价水平（非历史行情）'],formula:['Формула цены','Price formula','价格公式'],ship:['На дату отгрузки','Shipment date','发运日期'],nohistory:['История котировок не опубликована','Quote history is not published','行情历史尚未发布'],nooffer:['Нет предложений по выбранным условиям','No offers for these filters','当前筛选暂无报价'],empty:['Нет действующих или будущих предложений','No current or upcoming offers','暂无有效或即将生效的报价'],unpublished:['Прайс ещё не опубликован','The price list is not published yet','价格表尚未发布'],prepare:['Подготовить КП','Prepare an offer','编制报价'],offers:['Мои КП','My offers','我的报价'],request:['Заявка','Request','申请'],submit:['Подать заявку','Submit a request','提交申请'],low:['Ниже всего','Lowest','最低'],high:['Выше всего','Highest','最高'],month1:['1 мес','1 mo','1个月'],month3:['3 мес','3 mo','3个月'],month6:['6 мес','6 mo','6个月'],countries:['Страны на CPT','Countries at CPT','各国 CPT'],bases:['Все базисы:','All bases:','所有条件：'],average:['Среднее за 20 дней','20-day average','20日均线'],candles:['Свечи','Candles','K线'],line:['Линия','Line','折线'],SHIPMENT_DATE:['на дату отгрузки','shipment date','发运日期'],BORDER_CROSSING:['при пересечении границы','border crossing','过境时'],DAP_DELIVERY:['при поставке DAP','DAP delivery','DAP交货'],DELIVERY:['при поставке','delivery','交货'],DOCUMENTS_RECEIVED:['по получении документов','receipt of documents','收单'],PREPAYMENT:['предоплата','prepayment','预付款']};
const tr=(lang,k)=>words[k][lang==='en'?1:lang==='zh'?2:0];
const sale=r=>r.formula?r.formula.indexCode+(r.formula.salePremium[0]==='-'?' − '+r.formula.salePremium.slice(1):' + '+r.formula.salePremium):r.fixedPrice;
const country=(lang,c)=>{try{return new Intl.DisplayNames([lang],{type:'region'}).of(c)||c;}catch{return c;}};
const label=(lang,r)=>country(lang,r.originCountryCode)+' · '+r.producer;
const plainDate=t=>t.slice(0,10);
const unit=lang=>lang==='ru'?'USD/т':lang==='zh'?'USD/吨':'USD/t';
const amount=(lang,r)=>sale(r)+(r.formula?'':' '+unit(lang));
const deliveryPoint=r=>r.destination.replace(new RegExp('^'+r.basis+'\\s+','i'),'');
const deliveryText=r=>r.basis+' '+deliveryPoint(r);
const buyerText=(lang,r,p)=>`${p.advancePercent}/${p.balancePercent} · ${tr(lang,p.balanceTrigger)}`+(p.balanceTrigger==='DAP_DELIVERY'?' '+deliveryPoint(r).replace(/^DAP\s+/i,''):'');
function view({lang,role,headline,transportIcon}){
 let data=null,transport='RAIL',product='',origin='',selected=null;
 const t=k=>esc(tr(lang,k)),selectedButton=(kind,i,label,on,disabled=false)=>`<button class="key" type="button" data-published-price="${kind}:${i}" aria-pressed="${on}"${disabled?' disabled':''}>${esc(label)}</button>`,inactive=label=>`<button class="key" type="button" disabled>${label}</button>`,group=(html,cls='')=>`<div class="seg ${cls}">${html}</div>`,uniq=a=>[...new Set(a)],available=()=>data?.items.filter(r=>r.transport===transport)||[],products=()=>uniq(available().map(r=>r.product)),origins=()=>uniq(available().filter(r=>r.product===product).map(r=>r.originCountryCode)),rows=()=>available().filter(r=>r.product===product&&(!origin||r.originCountryCode===origin));
 function settle(){if(!products().includes(product))product=products()[0]||'';if(origin&&!origins().includes(origin))origin='';const candidates=rows();if(!candidates.includes(selected))selected=candidates.find(r=>r.availability==='CURRENT')||candidates[0]||null;}
 function set(next){if(data!==next){const previous=selected?JSON.stringify(selected):null;data=next;selected=next.items.find(r=>JSON.stringify(r)===previous)||null;if(!available().length)transport=next.items[0]?.transport||'RAIL';settle();}}
 function reset(){data=null;transport='RAIL';product='';origin='';selected=null;}
 function click(key){if(!data)return false;const m=/^(transport|product|origin|row):(\d+)$/.exec(key);if(!m)return false;const n=Number(m[2]);if(!Number.isSafeInteger(n))return false;
  if(m[1]==='transport'){if(n>1)return false;transport=['RAIL','ROAD'][n];origin='';selected=null;}
  if(m[1]==='product'){if(n>=products().length)return false;product=products()[n];origin='';selected=null;}
  if(m[1]==='origin'){if(n>origins().length)return false;origin=n===0?'':origins()[n-1];selected=null;}
  if(m[1]==='row'){if(n>=rows().length)return false;selected=rows()[n];}
  settle();return true;
 }
 function render(){if(!data)throw Error('PUBLISHED_PRICE_VIEW_INVALID');settle();const r=selected,entries=rows(),msg=t(data.publishedAt?(data.items.length?'nooffer':'empty'):'unpublished'),status=r?t(r.availability==='CURRENT'?'current':'future'):msg;
  const via=`<div class="via" role="group" aria-label="${t('transport')}">${['RAIL','ROAD'].map((v,i)=>`<button class="key" type="button" data-published-price="transport:${i}" aria-pressed="${transport===v}"${data.items.some(x=>x.transport===v)?'':' disabled'}>${transportIcon(v)}<span>${t(i?'road':'rail')}</span></button>`).join('')}</div>`;
  const goods=group(products().map((p,i)=>selectedButton('product',i,p,p===product)).join(''),'goods');const lands=group([selectedButton('origin',0,tr(lang,'all'),!origin),...origins().map((c,i)=>selectedButton('origin',i+1,country(lang,c),c===origin))].join(''),'lands');
  const table=`<table class="offers published-offers"><thead><tr><th>${t('origin')}</th><th>${t('basis')}</th><th>${t('price')}</th></tr></thead><tbody>${entries.length?entries.map((x,i)=>`<tr class="${x===r?'on p0':''}"><th><b>${esc(country(lang,x.originCountryCode))}</b><small>${esc(x.producer)}</small></th><td><span>${esc(deliveryText(x))}</span>${x.border?`<small>${esc(x.border)}</small>`:''}</td><td><button type="button" data-published-price="row:${i}" aria-pressed="${x===r}">${esc(amount(lang,x))}<small>${t(x.availability==='CURRENT'?'current':'future')}${x.availability==='UPCOMING'?' '+esc(x.validFrom):''}</small></button></td></tr>`).join(''):`<tr><td colspan="3"><p class="sub price-unbound" role="status">${msg}</p></td></tr>`}</tbody></table>`;
  const facts=r?[[t('price'),esc(r.formula?sale(r)+' '+unit(lang):amount(lang,r))],[t('pay'),r.buyerPayments.map(p=>esc(buyerText(lang,r,p))).join(' / ')],[t('valid'),esc(r.validFrom+' — '+r.validTo)],[t('published'),esc(plainDate(data.publishedAt))],[t('destination'),esc(country(lang,r.destinationCountryCode)+' · '+r.destination)],...(r.border?[[t('border'),esc(r.border)]]:[]),...(r.transport==='RAIL'?[[t('minimum'),esc(r.minimumWagons)]]:[]),...(r.paymentDeadlineBankingDays!==null?[[t('deadline'),esc(r.paymentDeadlineBankingDays)]]:[])]:[[t('price'),'—'],[t('pay'),'—'],[t('valid'),'—'],[t('published'),data.publishedAt?esc(plainDate(data.publishedAt)):'—']];
  const actions=role==='agent'?`<div class="keys two"><button class="key r" type="button" disabled>${t('prepare')}</button>${inactive(t('offers'))}${inactive(t('request'))}</div>`:`<button class="key r act" type="button" disabled>${t('submit')}</button>`;
  const left=headline(via)+`<div class="market">${goods}${lands}${table}</div><dl class="facts terms">${facts.map(([k,v])=>`<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>${actions}`;
  const head=`<div class="thead"><div class="tick"><h2>${r?esc(r.product):t('price')}</h2><span>${r?esc(label(lang,r))+' · '+status:msg}</span></div><div class="last"><b>${r?esc(amount(lang,r)):'—'}</b></div><dl><dt>${t('low')}</dt><dd>—</dd><dt>${t('high')}</dt><dd>—</dd></dl>${group([t('month1'),t('month3'),t('month6')].map(inactive).join(''))}</div>`;
  const cmp=`<div class="cmp">${group(inactive(t('countries'))+inactive(t('bases')))}<span class="avg">${t('average')}</span>${group(inactive(t('candles'))+inactive(t('line')))}</div>`;
  const plot=r&&!r.formula?`<div class="published-fixed-chart" role="img" aria-label="${t('terms')} ${esc(r.fixedPrice)} ${esc(unit(lang))}, ${esc(r.validFrom)} — ${esc(r.validTo)}"><p class="sub">${t('terms')} · ${status}</p><div class="published-fixed-line"><span class="published-fixed-pin"><b>${esc(r.fixedPrice)}</b><small>${esc(unit(lang))}</small></span></div><div class="published-fixed-dates"><span>${esc(r.validFrom)}</span><span>${esc(r.validTo)}</span></div></div>`:`<div class="published-price-note" role="status"><h2>${r?t('formula'):msg}</h2><p>${r?t('ship')+' · '+t('nohistory'):t('nohistory')}</p></div>`;
  return {left,mid:`<div class="term published-terminal">${head}${cmp}<div class="plot">${plot}</div></div>`};
 }
 return Object.freeze({set,reset,click,render});
}
function publicationEvents({socketFactory,isVisible,joined,changed,later=setTimeout,cancel=clearTimeout,interval=setInterval,clearEvery=clearInterval}){
 const topic='realtime:rona-price-publication-updates',path='wss://sxawrwzeobaqwwmlkzws.supabase.co/realtime/v1/websocket?apikey=sb_publishable_W2MxTx00ILiugSyZKp8uyQ_zBzcyorL&vsn=1.0.0';
 let socket=null,joinRef='',seq=0,active=false,version=0,heartbeat=0,reconnect=0,joinTimeout=0,failures=0;
 function stop(){cancel(reconnect);reconnect=0;cancel(joinTimeout);joinTimeout=0;clearEvery(heartbeat);heartbeat=0;active=false;const old=socket;socket=null;if(old)try{old.close();}catch{};}
 function retry(){if(!isVisible()||reconnect)return;const delays=[5000,15000,60000,300000];reconnect=later(()=>{reconnect=0;connect();},delays[Math.min(failures++,delays.length-1)]);}
 function connect(){
  if(!isVisible()||socket||reconnect)return;
  let ws;try{ws=socketFactory(path);}catch{retry();return;}
  socket=ws;active=false;joinRef=String(++seq);
  joinTimeout=later(()=>{if(socket===ws){try{ws.close();}catch{};if(socket===ws){stop();retry();}}},15000);
  ws.onopen=()=>{if(socket!==ws)return;try{ws.send(JSON.stringify({topic,event:'phx_join',payload:{config:{broadcast:{ack:false,self:false},presence:{enabled:false},postgres_changes:[{event:'UPDATE',schema:'public',table:'rona_admin_operations_invalidation_v1',filter:'domain=eq.PRICE_PUBLICATIONS'}],private:false}},ref:joinRef,join_ref:joinRef}));}catch{try{ws.close();}catch{};return;}
   heartbeat=interval(()=>{if(socket===ws&&ws.readyState===1)try{ws.send(JSON.stringify({topic:'phoenix',event:'heartbeat',payload:{},ref:String(++seq),join_ref:null}));}catch{try{ws.close();}catch{}}},25000);
  };
  ws.onmessage=e=>{if(socket!==ws||!isVisible())return;let m;try{m=JSON.parse(String(e.data||''));}catch{return;}
   if(m.topic===topic&&m.event==='phx_reply'&&String(m.ref||'')===joinRef){if(m.payload?.status!=='ok'){try{ws.close();}catch{};return;}if(active)return;active=true;failures=0;cancel(joinTimeout);joinTimeout=0;joined();return;}
   if(m.topic!==topic)return;
   if(m.event==='phx_error'||m.event==='phx_close'){try{ws.close();}catch{};return;}
   if(!active||m.event!=='postgres_changes')return;const r=m.payload?.data?.record||m.payload?.record||{},v=Number(r.version);
   if(r.domain!=='PRICE_PUBLICATIONS'||!Number.isSafeInteger(v)||v<=version)return;version=v;changed();
  };
  ws.onerror=()=>{if(socket===ws)try{ws.close();}catch{};};
  ws.onclose=()=>{if(socket!==ws)return;socket=null;active=false;cancel(joinTimeout);joinTimeout=0;clearEvery(heartbeat);heartbeat=0;retry();};
 }
 return {connect,stop};
}

root.RONA_PUBLISHED_PRICES=Object.freeze({parse,store,view,publicationEvents});
})(typeof window==='undefined'?globalThis:window);
