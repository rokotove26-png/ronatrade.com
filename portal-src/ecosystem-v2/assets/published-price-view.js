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
/* Match independent sales and monitor reads by exact canonical sale DTO and
   publication timestamp/date. Monitor mismatch never grants an old PDF or graph. */
const canonical=v=>v&&typeof v==='object'?Array.isArray(v)?v.map(canonical):Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
function parseJoined(raw){
 const sales=parse(raw.sales),fallback=()=>Object.freeze({...sales,monitors:null,versions:null});
 try{
  const g=raw.monitor;if(!exact(g,['source','publishedAt','asOf','items','versions'])||!versionShape(g.versions)||g.source!=='FORMULA_PRICE_PUBLISHED_MONITOR_V1'||g.publishedAt!==sales.publishedAt||g.asOf!==sales.asOf||!Array.isArray(g.items)||g.items.length!==sales.items.length)return fallback();
  const monitors=[];for(let i=0;i<g.items.length;i++){
   const x=g.items[i],r=sales.items[i];if(!exact(x,['offer','monitor','passportKey'])||!same(x.offer,r)||!(x.passportKey===null||typeof x.passportKey==='string'&&/^[a-f0-9]{64}$/.test(x.passportKey)))return fallback();
   const m=x.monitor;if(!exact(m,['kind','points','currentValue'])||!Array.isArray(m.points)||m.points.length>185||!m.points.every((p,j)=>exact(p,['date','value'])&&date(p.date)&&p.date<=sales.asOf&&decimal(p.value)&&(!j||m.points[j-1].date<p.date)))return fallback();
   if(r.formula===null){if(m.kind!=='FIXED_LEVEL'||m.points.length||m.currentValue!==r.fixedPrice)return fallback();}
   else if(m.kind==='NO_INDEX'){if(m.points.length||m.currentValue!==null)return fallback();}
   else if(m.kind!=='FORMULA_HISTORY'||!(m.currentValue===null||m.points.length&&m.currentValue===m.points.at(-1).value))return fallback();
   monitors.push(Object.freeze({monitor:Object.freeze({kind:m.kind,currentValue:m.currentValue,points:Object.freeze(m.points.map(p=>Object.freeze({date:p.date,value:p.value})))}),passportKey:x.passportKey}));
  }
  return Object.freeze({...sales,monitors:Object.freeze(monitors),versions:Object.freeze({...g.versions})});
 }catch{return fallback();}
}
/* One authorized monitor GET contains exact selling offers and both version
 * counters in the same SQL snapshot. Validate the embedded sale projection. */
function parseMonitor(raw){
 if(!exact(raw,['source','publishedAt','asOf','items','versions'])||raw.source!=='FORMULA_PRICE_PUBLISHED_MONITOR_V1'||!versionShape(raw.versions)||!Array.isArray(raw.items))throw Error('PUBLISHED_MONITOR_INVALID');
 const sales={source:'FORMULA_PRICE_PUBLICATION_V1',publishedAt:raw.publishedAt,asOf:raw.asOf,items:raw.items.map(x=>x?.offer)};
 return parseJoined({sales,monitor:raw});
}
const spanStart=(asOf,months)=>new Date(Date.parse(asOf+'T00:00:00Z')-(({1:31,3:92,6:183}[months]||183)-1)*86400000).toISOString().slice(0,10);
const versionShape=v=>exact(v,['publications','assets'])&&Number.isSafeInteger(v.publications)&&v.publications>0&&Number.isSafeInteger(v.assets)&&v.assets>0;
const versionEqual=(a,b)=>versionShape(a)&&versionShape(b)&&a.publications===b.publications&&a.assets===b.assets;
// The SQL sales projection evaluates validity in Asia/Bishkek, not UTC.
const businessFormatter=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bishkek',year:'numeric',month:'2-digit',day:'2-digit'});
const businessDay=ms=>{const parts=Object.fromEntries(businessFormatter.formatToParts(new Date(ms)).map(p=>[p.type,p.value]));return parts.year+'-'+parts.month+'-'+parts.day;};
// Kyrgyzstan uses UTC+06 year-round; this is a calendar boundary, not a polling interval.
const untilBusinessMidnight=ms=>Date.parse(businessDay(ms)+'T00:00:00+06:00')+86400000-ms;
const versionField=d=>d==='PRICE_PUBLICATIONS'?'publications':d==='PRICE_PUBLICATION_ASSETS'?'assets':null;
/* Only the technical generic marker is read on initial/reconnect catch-up.
 * No price/business GET on a same-version, same-business-day entry, focus or rejoin. */
function store({scope,visible,read,notify,parser=parseMonitor,readVersions,onPublication=()=>{},onScopeDenied=()=>{},now=()=>Date.now(),later=setTimeout,cancelLater=clearTimeout}){
 let generation=0,flight=null,flightDay=null,probe=null,value=null,key=null,status='load',known=null,dataVersion=null,synced=false,started=false,cacheable=false,boundary=null,boundaryDay=null,seen={publications:0,assets:0},confirmedPublication=0,publicationVerifyPending=false;
 function confirmPublication(version){if(Number.isSafeInteger(version)&&version>confirmedPublication){confirmedPublication=version;onPublication(key,version);}}
 const cancelBoundary=()=>{if(boundary!==null)cancelLater(boundary);boundary=boundaryDay=null;};
 const cancel=()=>{generation++;flight?.abort();probe?.abort();flight=flightDay=probe=null;cancelBoundary();};
 const fresh=data=>!!data&&data.asOf>=businessDay(now());
 function armBoundary(){if(!visible()){cancelBoundary();return;}const ms=now(),day=businessDay(ms);if(boundary!==null&&boundaryDay===day)return;cancelBoundary();boundaryDay=day;
  boundary=later(()=>{boundary=boundaryDay=null;if(!started||scope()!==key||!visible())return;if(!fresh(value))notify('load');if(synced)void refresh();else void verify();},Math.max(1,untilBusinessMidnight(ms)+1));boundary?.unref?.();
 }
 const reset=()=>{cancel();value=null;key=null;status='load';known=dataVersion=null;synced=started=cacheable=false;seen={publications:0,assets:0};confirmedPublication=0;publicationVerifyPending=false;};
 function start(){const k=scope();if(!k)return false;if(key!==k){reset();key=k;}started=true;armBoundary();return true;}
 const current=()=>started&&scope()===key&&visible()&&synced&&versionEqual(dataVersion,known)&&fresh(value)?value:null;
 function leave(){cancelBoundary();if(!cacheable&&!flight){value=null;dataVersion=null;}return !!(cacheable||flight);}
 function unsync(){if(!started)return;cancel();synced=false;if(visible())notify('load');}
 function mergeVersions(v){const next={publications:Math.max(known?.publications||0,v.publications||0,seen.publications),assets:Math.max(known?.assets||0,v.assets||0,seen.assets)};if(versionShape(next))known=next;}
 async function refresh(){if(!start()||!visible()||!synced||!versionShape(known))return;
  if(fresh(value)&&versionEqual(dataVersion,known)){notify(status);return;}
  if(value&&!fresh(value)){value=null;dataVersion=null;cacheable=false;}
  const day=businessDay(now());if(flight&&flightDay===day)return;if(flight){flight.abort();flight=null;flightDay=null;generation++;probe?.abort();probe=null;}
  const target={...known},id=generation,controller=new AbortController();flight=controller;flightDay=day;notify('load');
  try{const data=parser(await read(controller.signal));if(id!==generation||scope()!==key)return;if(!fresh(data))throw Error('PUBLICATION_DAY_STALE');
   if(data.versions){if(data.versions.publications<target.publications||data.versions.assets<target.assets||data.versions.publications<known.publications||data.versions.assets<known.assets)throw Error('PUBLICATION_VERSION_STALE');mergeVersions(data.versions);dataVersion={...data.versions};cacheable=true;confirmPublication(data.versions.publications);}
   else{if(!versionEqual(target,known))return;dataVersion=target;cacheable=false;}
   value=data;status=data.items.length?'published':'empty';if(visible())notify(status);
  }catch(e){if(id!==generation||scope()!==key||e?.name==='AbortError')return;value=null;dataVersion=null;cacheable=false;status=e?.denied?'denied':'error';if(e?.denied)onScopeDenied(key);if(visible())notify(status);}
  finally{if(id===generation)flight=flightDay=null;}
 }
 async function verify(){if(!start()||probe)return;const id=generation,c=new AbortController();probe=c;
  try{const versions=await readVersions(c.signal);if(id!==generation||scope()!==key)return;if(!versionShape(versions))throw Error('PUBLICATION_MARKER_INVALID');const old=known;mergeVersions(versions);synced=true;confirmPublication(versions.publications);
   if(old&& !versionEqual(known,old)&&flight){flight.abort();flight=flightDay=null;generation++;} // an actual version advance, not a tab refresh
   if(visible())void refresh();
  }catch(e){if(id!==generation||scope()!==key||e?.name==='AbortError')return;synced=false;if(e?.denied){value=null;dataVersion=null;cacheable=false;onScopeDenied(key);}if(visible())notify(e?.denied?'denied':'error');}
  finally{if(probe===c){probe=null;if(publicationVerifyPending&&started&&scope()===key){publicationVerifyPending=false;void verify();}}}
 }
 function changed(domain,version){if(!start())return;const field=versionField(domain);if(!field||!Number.isSafeInteger(version)||version<1||version<=Math.max(known?.[field]||0,seen[field]))return;seen[field]=version;
  if(known){known={...known,[field]:version};value=null;dataVersion=null;cacheable=false;}
  // Cancel an obsolete monitor and its probe BEFORE starting the offscreen
  // authoritative verification; otherwise the new probe aborts itself.
  if(flight){flight.abort();flight=flightDay=null;generation++;probe?.abort();probe=null;}
  if(!visible()){if(field==='publications'||seen.publications>confirmedPublication){if(probe)publicationVerifyPending=true;else void verify();}return;}
  if(known){notify('load');if(synced)void refresh();else void verify();}}

 return Object.freeze({reset,start,leave,unsync,verify,refresh,changed,current,started:()=>started&&scope()===key,synced:()=>synced});
}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const words={offerLevel:['Уровень','Offer level','报价水平'],passport:['Скачать паспорт качества','Download quality passport','下载质量证书'],computed:['Расчёт цены продажи · не история продаж','Calculated selling price · not past sales','销售价格计算（非历史成交）'],calc:['Расчёт','Calculated','计算值'],noOHLC:['Нет подтверждённых наблюдений','No confirmed observations','无已确认观测'],barHint:['Свечи по наблюдениям расчётной цены, не биржевые OHLC','Candles from calculated price observations, not exchange OHLC','按计算价格观测绘制，非交易所OHLC'],average:['Среднее за 20 дней','20-day average','20日均值'],averageHint:['За последние 20 календарных дней, не менее 7 наблюдений','Trailing 20 calendar days, at least 7 observations','最近20个自然日，至少7个观测'],noPeers:['Нет сопоставимых подтверждённых наблюдений','No comparable confirmed observations','无可比较的已确认观测'],countriesAt:['Страны на','Countries at','各国：'],monitorUnavailable:['Не удалось получить подтверждённый график','Confirmed chart unavailable','已确认图表暂不可用'],delivery:['Поставка','Delivery','交货'],
 origin:['Откуда','Origin','产地'],basis:['Базис','Delivery basis','交货条件'],price:['Цена','Price','价格'],all:['Все страны','All countries','所有国家'],rail:['ЖД','Rail','铁路'],road:['Авто','Road','公路'],transport:['Как везём','Transport','运输方式'],published:['Опубликовано','Published','发布时间'],valid:['Действует','Valid','有效期'],pay:['Оплата','Payment','付款'],paymentOption:['Опция','Option','可选'],fixedType:['Фиксированная','Fixed','固定价'],formulaType:['Формула','Formula','公式'],until:['До','Until','截至'],minimum:['Минимум вагонов','Minimum wagons','最少车皮'],deadline:['Срок оплаты, банковских дней','Payment deadline, banking days','付款期限（银行工作日）'],destination:['Пункт назначения','Destination','目的地'],border:['Переход','Border crossing','边境口岸'],future:['Будет действовать','Upcoming','即将生效'],current:['Действует','Current','有效'],terms:['Уровень предложения — не история','Offer level — not history','报价水平（非历史行情）'],formula:['Формула цены','Price formula','价格公式'],ship:['На дату отгрузки','Shipment date','发运日期'],nohistory:['История котировок не опубликована','Quote history is not published','行情历史尚未发布'],nooffer:['Нет предложений по выбранным условиям','No offers for these filters','当前筛选暂无报价'],empty:['Нет действующих или будущих предложений','No current or upcoming offers','暂无有效或即将生效的报价'],unpublished:['Прайс ещё не опубликован','The price list is not published yet','价格表尚未发布'],prepare:['Подготовить КП','Prepare an offer','编制报价'],offers:['Мои КП','My offers','我的报价'],request:['Заявка','Request','申请'],submit:['Подать заявку','Submit a request','提交申请'],low:['Ниже всего','Lowest','最低'],minimumPrice:['минимум','lowest','最低'],high:['Выше всего','Highest','最高'],month1:['1 мес','1 mo','1个月'],month3:['3 мес','3 mo','3个月'],month6:['6 мес','6 mo','6个月'],countries:['Страны на CPT','Countries at CPT','各国 CPT'],bases:['Все базисы:','All bases:','所有条件：'],candles:['Свечи','Candles','K线'],line:['Линия','Line','折线'],SHIPMENT_DATE:['на дату отгрузки','shipment date','发运日期'],BORDER_CROSSING:['при пересечении границы','border crossing','过境时'],DAP_DELIVERY:['при поставке DAP','DAP delivery','DAP交货'],DELIVERY:['при поставке','delivery','交货'],DOCUMENTS_RECEIVED:['по получении документов','receipt of documents','收单'],PREPAYMENT:['предоплата','prepayment','预付款']};
const tr=(lang,k)=>words[k][lang==='en'?1:lang==='zh'?2:0];
const indexDisplay=code=>code==='AAWZA00'?'Platts':code;
const indexDetail=code=>code==='AAWZA00'?'Platts FOB Med (Italy) · Prem Unl 10 ppm':code;
const sale=r=>r.formula?indexDisplay(r.formula.indexCode)+(r.formula.salePremium[0]==='-'?' − '+r.formula.salePremium.slice(1):' + '+r.formula.salePremium):r.fixedPrice;
const formulaCell=r=>r.formula?.indexCode==='AAWZA00'?indexDetail(r.formula.indexCode)+sale(r).slice('Platts'.length)+' USD/t':null;
const country=(lang,c)=>{try{return new Intl.DisplayNames([lang],{type:'region'}).of(c)||c;}catch{return c;}};
const label=(lang,r)=>country(lang,r.originCountryCode)+' · '+r.producer;
const calendarStamp=d=>d.slice(8,10)+'.'+d.slice(5,7)+'.'+d.slice(0,4);
// The monthly display is presentation only; exact validity dates remain authoritative.
const validityMonth=(lang,from,to)=>{
 if(root.RONA_PRICES_DESIGN_V1?.validityMonth)return root.RONA_PRICES_DESIGN_V1.validityMonth(lang,from,to);
 if(!date(from)||!date(to)||from>=to||from.slice(0,7)!==to.slice(0,7))return null;
 const value=new Intl.DateTimeFormat(({ru:'ru-RU',en:'en-GB',zh:'zh-CN'})[lang]||'ru-RU',{year:'numeric',month:'long',timeZone:'UTC'}).format(new Date(from+'T00:00:00Z')).replace(/\u00a0/g,' ');
 return value.charAt(0).toUpperCase()+value.slice(1);
};

const publicationClock=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Bishkek',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const publishedStamp=t=>calendarStamp(businessDay(Date.parse(t)))+', '+publicationClock.format(new Date(t));
const unit=lang=>lang==='ru'?'USD/т':lang==='zh'?'USD/吨':'USD/t';
const amount=(lang,r)=>sale(r)+(r.formula?'':' '+unit(lang));
const deliveryPoint=r=>r.destination.replace(new RegExp('^'+r.basis+'\\s+','i'),'');
const farapDisplay=r=>r.basis==='DAP'&&deliveryPoint(r)==='Фарап — Ходжа-Давлет';
const deliveryText=r=>farapDisplay(r)?'DAP Фарап':r.basis+' '+deliveryPoint(r);
const buyerPaymentType=(lang,r)=>r.buyerPayments.every(p=>p.advancePercent===100&&p.balancePercent===0&&p.balanceTrigger==='PREPAYMENT')?'100% '+tr(lang,'PREPAYMENT'):tr(lang,'paymentOption');
function view({lang,role,headline,transportIcon}){
 let data=null,transport='RAIL',product='',origin='',selected=null,span=6,kind='line',compare='land';
 const day=()=>[data?.asOf||'',businessDay(Date.now())].sort().at(-1),availableNow=r=>r.validTo>=day(),statusFor=r=>r.validFrom<=day()?'CURRENT':'UPCOMING';
 const t=k=>esc(tr(lang,k)),selectedButton=(kind,i,label,on,disabled=false)=>`<button class="key" type="button" data-published-price="${kind}:${i}" aria-pressed="${on}"${disabled?' disabled':''}>${esc(label)}</button>`,inactive=label=>`<button class="key" type="button" disabled>${label}</button>`,group=(html,cls='')=>`<div class="seg ${cls}">${html}</div>`,uniq=a=>[...new Set(a)],available=()=>data?.items.filter(r=>r.transport===transport&&availableNow(r))||[],products=()=>uniq(available().map(r=>r.product)),origins=()=>uniq(available().filter(r=>r.product===product).map(r=>r.originCountryCode)),rows=()=>available().filter(r=>r.product===product&&(!origin||r.originCountryCode===origin));
 function settle(){if(!products().includes(product))product=products()[0]||'';if(origin&&!origins().includes(origin))origin='';const candidates=rows();if(!candidates.includes(selected))selected=candidates.find(r=>statusFor(r)==='CURRENT')||candidates[0]||null;}
 function set(next){if(data!==next){const previous=selected?JSON.stringify(selected):null;data=next;selected=next.items.find(r=>JSON.stringify(r)===previous)||null;if(!available().length)transport=next.items.find(availableNow)?.transport||'RAIL';settle();}}
 function reset(){data=null;transport='RAIL';product='';origin='';selected=null;span=6;kind='line';compare='land';}
 const baseKey=x=>JSON.stringify([x.basis,x.destination,x.border]),originKey=x=>JSON.stringify([x.originCountryCode,x.producer]);
 const toneFor=(r,by)=>Math.max(0,uniq(rows().map(by==='base'?baseKey:originKey)).indexOf((by==='base'?baseKey:originKey)(r)))%4;
 const pinName=(r,by)=>by==='base'?deliveryText(r):country(lang,r.originCountryCode)+(uniq(rows().filter(x=>x.originCountryCode===r.originCountryCode).map(x=>x.producer)).length>1?', '+r.producer.toLocaleLowerCase(lang):'');
 function peers(by=compare){const model=selectedModel()?.monitor;if(!selected||model?.kind!=='FORMULA_HISTORY'||!model.points.length)return [];return rows().filter(r=>r!==selected&&(by==='land'?baseKey(r)===baseKey(selected):r.originCountryCode===selected.originCountryCode&&r.producer===selected.producer)&&r.currency===selected.currency&&r.unit===selected.unit&&r.availability===selected.availability).map(r=>({row:r,entryIndex:rows().indexOf(r),colorIndex:toneFor(r,by),name:pinName(r,by),model:data.monitors?.[data.items.indexOf(r)]?.monitor})).filter(x=>x.model?.kind==='FORMULA_HISTORY'&&x.model.points.some(p=>p.date>=spanStart(data.asOf,span)));}
 function selectedModel(){return selected?data?.monitors?.[data.items.indexOf(selected)]||null:null;}
 function passport(){if(!selected||!availableNow(selected))return null;const x=selectedModel();return x?.passportKey?{row:selected,key:x.passportKey}:null;}
 function click(key){if(!data)return false;const m=/^(transport|product|origin|row|span|kind|compare):(\d+)$/.exec(key);if(!m)return false;const n=Number(m[2]);if(!Number.isSafeInteger(n))return false;
  if(m[1]==='transport'){if(n>1)return false;transport=['RAIL','ROAD'][n];origin='';selected=null;}
  if(m[1]==='product'){if(n>=products().length)return false;product=products()[n];origin='';selected=null;}
  if(m[1]==='origin'){if(n>origins().length)return false;origin=n===0?'':origins()[n-1];selected=null;}
  if(m[1]==='row'){if(n>=rows().length)return false;selected=rows()[n];}
  if(m[1]==='span'){if(![1,3,6].includes(n)||selectedModel()?.monitor.kind!=='FORMULA_HISTORY'||!selectedModel().monitor.points.length)return false;span=n;}
  if(m[1]==='kind'){const m=selectedModel()?.monitor;if(n>1||!(m?.kind==='FORMULA_HISTORY'&&m.points.length||n===1&&(m?.kind==='FIXED_LEVEL'||selected&&!selected.formula)))return false;kind=n?'line':'bars';}
  if(m[1]==='compare'){if(n>1||!peers(n?'base':'land').length)return false;compare=n?'base':'land';}
  settle();return true;
 }
 function render(){if(!data)throw Error('PUBLISHED_PRICE_VIEW_INVALID');settle();const r=selected,entry=selectedModel(),model=entry?.monitor||(r&&!r.formula?{kind:'FIXED_LEVEL',currentValue:r.fixedPrice,points:[]}:null),history=model?.kind==='FORMULA_HISTORY',fixed=model?.kind==='FIXED_LEVEL',points=history?model.points.filter(p=>p.date>=spanStart(data.asOf,span)):[],last=points.at(-1),entries=rows(),msg=t(data.publishedAt?(data.items.some(availableNow)?'nooffer':'empty'):'unpublished'),status=r?t(statusFor(r)==='CURRENT'?'current':'future'):msg;
  const actualHistory=history&&model.points.length>0,chartKind=actualHistory?kind:'line',activeCompare=peers(compare).length?compare:peers(compare==='land'?'base':'land').length?(compare==='land'?'base':'land'):compare,series=actualHistory?peers(activeCompare):[],avg=actualHistory&&root.RONA_PRICE_OBSERVATION_SERIES_V1?.movingAverage20(model.points).some(p=>p.date>=spanStart(data.asOf,span));
  const headValue=fixed?amount(lang,r):last?last.value+' '+unit(lang):r?amount(lang,r):'—',sorted=points.slice().sort((a,b)=>Number(a.value)-Number(b.value)),low=sorted[0]?.value||'—',high=sorted.at(-1)?.value||'—',pct=points.length>1&&Number(points[0].value)!==0?(Number(last.value)/Number(points[0].value)-1)*100:null,historyLabel=t(data.monitors===null?'monitorUnavailable':'nohistory');
  const via=`<div class="via" role="group" aria-label="${t('transport')}">${['RAIL','ROAD'].map((v,i)=>`<button class="key" type="button" data-published-price="transport:${i}" aria-pressed="${transport===v}"${data.items.some(x=>x.transport===v&&availableNow(x))?'':' disabled'}>${transportIcon(v)}<span>${t(i?'road':'rail')}</span></button>`).join('')}</div>`;
  const goods=group(products().map((p,i)=>selectedButton('product',i,p,p===product)).join(''),'goods');const lands=group([selectedButton('origin',0,tr(lang,'all'),!origin,!available().length),...origins().map((c,i)=>selectedButton('origin',i+1,country(lang,c),c===origin))].join(''),'lands');
  // The approved matrix uses one actual selling destination as each column
  // and a country/producer as each row. Duplicate variants remain separate,
  // never collapsing an offer or changing its exact existing row selector.
  const bases=[...new Map(entries.map(x=>[baseKey(x),x])).entries()],groups=[];
  entries.forEach((offer,i)=>{const key=JSON.stringify([offer.originCountryCode,offer.producer]),base=baseKey(offer);let g=groups.find(g=>g.key===key&&!g.cells.has(base));if(!g){g={key,offer,cells:new Map()};groups.push(g);}g.cells.set(base,{offer,i});});
  const micros=v=>Math.round(Number(v)*1e6),comparisonKey=x=>JSON.stringify([baseKey(x),x.destinationCountryCode,x.currency,x.unit]);const minFixed=new Map();for(const x of entries){if(x.formula!==null||statusFor(x)!=='CURRENT')continue;const key=comparisonKey(x),v=micros(x.fixedPrice),prev=minFixed.get(key);minFixed.set(key,{value:Math.min(v,prev?.value??v),count:(prev?.count??0)+1});}
  const matrixHeader=bases.map(([key,x])=>`<th class="${r&&baseKey(r)===key?'on':''}" scope="col" aria-label="${t('price')} · ${esc(deliveryText(x))}">${esc(deliveryText(x))}${!farapDisplay(x)&&x.border&&x.border!==deliveryPoint(x)?`<small>${esc(x.border)}</small>`:''}</th>`).join('');
  const table=`<div class="published-offers-matrix" data-bases="${bases.length}"><table class="offers published-offers"><thead><tr><th scope="col">${t('origin')}</th>${matrixHeader||`<th scope="col">${t('price')}</th>`}</tr></thead><tbody>${groups.length?groups.map(g=>`<tr class="${[...g.cells.values()].some(c=>c.offer===r)?'on ':''}${activeCompare==='land'?'p'+toneFor(g.offer,'land'):''}"><th scope="row"><b>${esc(country(lang,g.offer.originCountryCode))}</b><small>${esc(g.offer.producer)}</small></th>${bases.map(([key])=>{const cell=g.cells.get(key);if(!cell)return '<td class="price-matrix-missing">—</td>';const x=cell.offer,on=x===r,comparison=x.formula===null&&statusFor(x)==='CURRENT'?minFixed.get(comparisonKey(x)):null,delta=comparison?.count>1?micros(x.fixedPrice)-comparison.value:null,best=delta===0,comparisonLabel=bases.length>1&&delta!==null?(best?t('minimumPrice'):'+'+String(delta/1e6)):null,label=formulaCell(x)??(bases.length>1&&x.formula===null?x.fixedPrice:amount(lang,x));return `<td class="${on?'price-matrix-selected':''} ${best?'price-matrix-min':''}"><button type="button" data-published-price="row:${cell.i}" aria-pressed="${on}" aria-label="${esc((formulaCell(x)??amount(lang,x))+' · '+deliveryText(x))}"${x.formula&&x.formula.indexCode==='AAWZA00'?` title="${esc(formulaCell(x))}"`: ''}>${esc(label)}<small>${comparisonLabel??t(statusFor(x)==='CURRENT'?'current':'future')}${statusFor(x)==='UPCOMING'?' '+esc(x.validFrom):''}</small></button></td>`;}).join('')}</tr>`).join(''):`<tr><td colspan="${Math.max(2,bases.length+1)}"><p class="sub price-unbound" role="status">${msg}</p></td></tr>`}</tbody></table></div>`;

  const facts=r?[[t('price'),t(r.formula?'formulaType':'fixedType')],[t('pay'),esc(buyerPaymentType(lang,r))],[t('valid'),esc(validityMonth(lang,r.validFrom,r.validTo)??(t('until')+' '+calendarStamp(r.validTo)))],[t('published'),esc(publishedStamp(data.publishedAt))]]:[[t('price'),'—'],[t('pay'),'—'],[t('valid'),'—'],[t('published'),data.publishedAt?esc(publishedStamp(data.publishedAt)):'—']];
  const passportAction=`<button class="key published-passport-action" type="button" data-published-passport${entry?.passportKey?'':' disabled'}>${t('passport')}</button>`;
  const actions=role==='agent'?`<div class="keys two"><button class="key r" type="button" data-agent-cp-prepare disabled>${t('prepare')}</button><button class="key" type="button" data-agent-cp disabled>${t('offers')}</button></div><div class="acts price-passport-actions">${passportAction}</div>`:`<div class="keys published-role-actions"><button class="key r act published-request-action" type="button" data-go="apps"${r?'':' disabled'}>${t('submit')}</button>${passportAction}</div>`;
  const left=headline(via)+`<div class="market">${goods}${lands}${table}</div><dl class="facts terms">${facts.map(([k,v])=>`<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>${actions}`;
  const detail=pct!==null?`<em class="${pct>=0?'ok':'er'}">${pct>=0?'▲':'▼'} ${esc(Math.abs(pct).toLocaleString(lang,{minimumFractionDigits:1,maximumFractionDigits:1}))}%</em>`:'';
  const period=group([1,3,6].map(n=>selectedButton('span',n,tr(lang,'month'+n),history&&span===n,!history||!model.points.length)).join(''));
  const heroNumber=fixed?r.fixedPrice:last?last.value:null;
  const hero=heroNumber!==null?`<b class="prices-hero-number">${esc(heroNumber)}</b><small class="prices-hero-unit"> ${esc(unit(lang))}</small>`:`<b class="prices-hero-formula">${esc(headValue)}</b>`;
  const compact=!!r&&root.RONA_PRICES_DESIGN_V1?.compactProducerProduct(r.product),headingStatus=compact?'':status,heading=r?(root.RONA_PRICES_DESIGN_V1?.producerHeadingParts(country(lang,r.originCountryCode),r.producer,compact?', ':' · ',headingStatus)||{head:label(lang,r)+(headingStatus?' · '+headingStatus:''),tail:'',full:label(lang,r)+(headingStatus?' · '+headingStatus:'')}):{head:msg,tail:'',full:msg};
  const head=`<div class="thead"><div class="tick"><h2>${r?esc(r.product):t('price')}</h2><span${r?' data-price-availability="'+statusFor(r)+'"':''}${heading.tail||compact?' title="'+esc(heading.full+(compact?' · '+status:''))+'"':''}>${esc(heading.head)}</span>${compact&&heading.tail?'<span class="price-producer-continuation compact">'+esc(heading.tail)+'</span>':''}</div><div class="last" title="${last?t('computed'):fixed?t('terms'):historyLabel}">${hero}${detail}</div><dl><dt>${t('low')}</dt><dd>${esc(low)}</dd><dt>${t('high')}</dt><dd>${esc(high)}</dd></dl>${period}${!compact&&heading.tail?'<span class="price-producer-continuation">'+esc(heading.tail)+'</span>':''}</div>`;
  const cmp=`<div class="cmp">${actualHistory?group([selectedButton('compare',0,tr(lang,'countriesAt')+' '+deliveryText(r),activeCompare==='land',!peers('land').length),selectedButton('compare',1,tr(lang,'bases')+' '+country(lang,r.originCountryCode),activeCompare==='base',!peers('base').length)].map(v=>v.includes(' disabled')?v.replace('<button ',`<button title="${t('noPeers')}" `):v).join('')):group(inactive(r?esc(deliveryText(r)):t('countries'))+inactive(fixed?t('offerLevel'):historyLabel))}${actualHistory?`<span class="avg" title="${t('averageHint')}"${avg?'':' hidden'}>${t('average')}</span>`:`<span class="avg"${fixed?' data-price-fixed="true"':''}>${fixed?t('terms'):historyLabel}</span>`}<div class="seg lpg-reference-control"><button class="key lpg-reference-toggle" type="button" data-lpg-reference-toggle="true" hidden disabled aria-pressed="false"></button></div>${group(selectedButton('kind',0,tr(lang,'candles'),chartKind==='bars',!actualHistory).replace('<button ',`<button title="${t(actualHistory?'barHint':'noOHLC')}" `)+selectedButton('kind',1,tr(lang,'line'),chartKind==='line',!(actualHistory||fixed)))}</div>`;
  const aria=fixed?t('terms')+' '+esc(r.fixedPrice)+' '+esc(unit(lang))+' · '+esc(r.validFrom+' — '+r.validTo):history?t('computed')+(last?' · '+esc(last.date)+' · '+esc(last.value):' · '+historyLabel):historyLabel;
  return {left,mid:`<div class="term published-terminal">${head}${cmp}<div class="plot" role="img" aria-label="${aria}"></div></div>`,row:r,model,asOf:data.asOf,span,kind:chartKind,series,compare:activeCompare,selectedTone:r?toneFor(r,activeCompare):0,pinName:r?pinName(r,activeCompare):''};
 }
 return Object.freeze({set,reset,defaultChart:()=>{kind='line';},click,render,passport,selectedOffer:()=>selected&&statusFor(selected)==='CURRENT'&&availableNow(selected)?selected:null,currentOffers:()=>data?.items.filter(r=>statusFor(r)==='CURRENT'&&availableNow(r))||[]});
}
function publicationEvents({socketFactory,isVisible,joined,changed,disconnected=()=>{},agentCp=false,lpgReference=false,later=setTimeout,cancel=clearTimeout,interval=setInterval,clearEvery=clearInterval}){
 const topic='realtime:rona-price-publication-updates',path='wss://sxawrwzeobaqwwmlkzws.supabase.co/realtime/v1/websocket?apikey=sb_publishable_W2MxTx00ILiugSyZKp8uyQ_zBzcyorL&vsn=1.0.0';
 let socket=null,joinRef='',seq=0,active=false,versions={},heartbeat=0,reconnect=0,joinTimeout=0,failures=0;
 function stop(){cancel(reconnect);reconnect=0;cancel(joinTimeout);joinTimeout=0;clearEvery(heartbeat);heartbeat=0;active=false;const old=socket;socket=null;if(old)try{old.close();}catch{};}
 function retry(){if(!isVisible()||reconnect)return;const delays=[5000,15000,60000,300000];reconnect=later(()=>{reconnect=0;connect();},delays[Math.min(failures++,delays.length-1)]);}
 function connect(){
  if(!isVisible()||socket||reconnect)return;
  let ws;try{ws=socketFactory(path);}catch{retry();return;}
  socket=ws;active=false;joinRef=String(++seq);
  joinTimeout=later(()=>{if(socket===ws){try{ws.close();}catch{};if(socket===ws){stop();retry();}}},15000);
  ws.onopen=()=>{if(socket!==ws)return;try{ws.send(JSON.stringify({topic,event:'phx_join',payload:{config:{broadcast:{ack:false,self:false},presence:{enabled:false},postgres_changes:[{event:'UPDATE',schema:'public',table:'rona_admin_operations_invalidation_v1',filter:'domain=eq.PRICE_PUBLICATIONS'},{event:'UPDATE',schema:'public',table:'rona_admin_operations_invalidation_v1',filter:'domain=eq.PRICE_PUBLICATION_ASSETS'},...(agentCp?[{event:'UPDATE',schema:'public',table:'rona_admin_operations_invalidation_v1',filter:'domain=eq.AGENT_CP'}]:[]),...(lpgReference?[{event:'UPDATE',schema:'public',table:'rona_admin_operations_invalidation_v1',filter:'domain=eq.LPG_REFERENCE_PUBLICATIONS'}]:[])],private:false}},ref:joinRef,join_ref:joinRef}));}catch{try{ws.close();}catch{};return;}
   heartbeat=interval(()=>{if(socket===ws&&ws.readyState===1)try{ws.send(JSON.stringify({topic:'phoenix',event:'heartbeat',payload:{},ref:String(++seq),join_ref:null}));}catch{try{ws.close();}catch{}}},25000);
  };
  ws.onmessage=e=>{if(socket!==ws||!isVisible())return;let m;try{m=JSON.parse(String(e.data||''));}catch{return;}
   if(m.topic===topic&&m.event==='phx_reply'&&String(m.ref||'')===joinRef){if(m.payload?.status!=='ok'){try{ws.close();}catch{};return;}if(active)return;active=true;failures=0;cancel(joinTimeout);joinTimeout=0;joined();return;}
   if(m.topic!==topic)return;
   if(m.event==='phx_error'||m.event==='phx_close'){try{ws.close();}catch{};return;}
   if(!active||m.event!=='postgres_changes')return;const r=m.payload?.data?.record||m.payload?.record||{},v=Number(r.version);
   if(!(versionField(r.domain)||agentCp&&r.domain==='AGENT_CP'||lpgReference&&r.domain==='LPG_REFERENCE_PUBLICATIONS')||!Number.isSafeInteger(v)||v<1||v<=(versions[r.domain]||0))return;versions[r.domain]=v;changed(r.domain,v);
  };
  ws.onerror=()=>{if(socket===ws)try{ws.close();}catch{};};
  ws.onclose=()=>{if(socket!==ws)return;socket=null;active=false;cancel(joinTimeout);joinTimeout=0;clearEvery(heartbeat);heartbeat=0;disconnected();retry();};
 }
 return {connect,stop};
}

root.RONA_PUBLISHED_PRICES=Object.freeze({parse,parseJoined,parseMonitor,store,view,publicationEvents,versionShape});
})(typeof window==='undefined'?globalThis:window);
