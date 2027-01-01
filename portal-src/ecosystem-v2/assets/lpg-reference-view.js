/* Independent LPG references: V1 monthly external scenario, V2 daily
 * calculated DAP reference. Neither is a RONA sale. No data fixtures here. */
(function(root){'use strict';
 const SOURCE='RONA_LPG_MARKET_REFERENCE_V1',STATUS='PUBLISHED_EXTERNAL_REFERENCE',METHOD='PL_KAS_VAT_MONTHLY_USD_T_V1',FORECAST='LAST_PLN_M3_CARRY_FORWARD_REVALUE_NBP',INTERVAL='SCENARIO_SENSITIVITY_NOT_CONFIDENCE_INTERVAL';
 const SOURCE_V2='RONA_LPG_MARKET_REFERENCE_V2',STATUS_V2='PUBLISHED_DERIVED_REFERENCE',METHOD_V2='PL_ORLEN_MIX_PLOCK_EXPERT_NETBACK_MOZYR_DAP_KIRGILI_V1',BASIS_V2='DAP ст. Киргили',TYPE_V2='DAILY_CALCULATED_REFERENCE';
 const ATTRIBUTION=Object.freeze({orlen:'https://paliwa.orlen.pl/pl/notowania/loco-terminal',kas:'https://www.gov.pl/web/kas/ceny-paliw-dla-potrzeb-vat',nbp:'https://nbp.pl/statystyka-i-sprawozdawczosc/kursy/tabela-a/',density:'https://eli.gov.pl/api/acts/MP/2026/242/text.pdf',license:'https://creativecommons.org/licenses/by-sa/4.0/'});
 const exact=(v,k)=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join('|')===[...k].sort().join('|');
 const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
 const month=v=>date(v)&&v.endsWith('-01');const nextMonth=v=>{const d=new Date(v+'T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+1);return d.toISOString().slice(0,10);};
 const int=(v,max)=>Number.isSafeInteger(v)&&v>0&&v<max;
 const fxDate=(v,m)=>date(v)&&v<m&&Date.parse(m)-Date.parse(v)<=7*86400000&&![0,6].includes(new Date(v+'T00:00:00Z').getUTCDay());
 // Exact arithmetic mirrors PostgreSQL numeric round/ceil. No float tie ambiguity.
 const calc=(c,x,ceiling=false)=>{const n=BigInt(c)*100000n,d=BigInt(x)*541n;return Number(ceiling?(n+d-1n)/d:(2n*n+d)/(2n*d));};
 const source=(o,d)=>d>='2026-01-01'&&d<='2027-06-29'&&int(o.plnCentsPerM3,100000000)&&int(o.fxPlnPerUsdX10000,1000000)&&fxDate(o.fxDate,d)&&int(o.valueUsdT,100000)&&o.valueUsdT===calc(o.plnCentsPerM3,o.fxPlnPerUsdX10000);
const V3='RONA_LPG_MARKET_REFERENCE_V3',METHOD_V3='PLATTS_PROPANE_CIF_NWE_M1_EXPERT_NETBACK_MOZYR_DAP_KIRGILI_V1',ACTUAL='DAILY_CALCULATED_REFERENCE',CARRY='LAST_CONFIRMED_REFERENCE_CARRY';
function validV3(p){
 if(!exact(p,['source','status','method','unit','basis','retrievedOn','asOf','observations'])||p.source!==V3||p.status!=='PUBLISHED_DERIVED_REFERENCE'||p.method!==METHOD_V3||p.unit!=='USD/t'||p.basis!=='DAP ст. Киргили'||p.retrievedOn!=='2027-01-01'||p.asOf!=='2026-12-30'||!Array.isArray(p.observations))return false;
 const start=Date.UTC(2026,0,28),count=(Date.UTC(2027,0,1)-start)/86400000+1;
 if(p.observations.length!==count)return false;
 let prior=null,n=0;
 for(const [i,x] of p.observations.entries()){
  if(!exact(x,['date','sourceDate','valueUsdTCents','type'])||x.date!==new Date(start+i*86400000).toISOString().slice(0,10)||!Number.isSafeInteger(x.valueUsdTCents)||x.valueUsdTCents<=0||x.valueUsdTCents>=10000000)return false;
  if(x.type===ACTUAL){if(x.sourceDate!==x.date||x.date>p.asOf)return false;prior=x;n++;}
  else if(x.type!==CARRY||!prior||x.sourceDate!==prior.sourceDate||x.sourceDate>=x.date||x.valueUsdTCents!==prior.valueUsdTCents)return false;
 }
 return n===168&&prior?.sourceDate===p.asOf;
}
 const isV2=p=>p?.source===SOURCE_V2;
 const isDaily=p=>isV2(p)||p?.source===V3;
 const centsText=v=>String(Math.floor(v/100))+'.'+String(v%100).padStart(2,'0');
 const dailyWindow=(p,span)=>p.observations.slice(-({1:31,3:92,6:183}[span]||183));
 function parseV2(p){
  if(!exact(p,['source','status','method','unit','basis','retrievedOn','asOf','observations'])||p.source!==SOURCE_V2||p.status!==STATUS_V2||p.method!==METHOD_V2||p.unit!=='USD/t'||p.basis!==BASIS_V2||p.retrievedOn!=='2027-01-01'||p.asOf!=='2027-01-01'||!Array.isArray(p.observations)||p.observations.length!==366)return null;
  const start=Date.parse('2026-01-01T00:00:00Z');if(!p.observations.every((x,i)=>exact(x,['date','valueUsdTCents','type'])&&x.date===new Date(start+i*86400000).toISOString().slice(0,10)&&int(x.valueUsdTCents,10000000)&&x.type===TYPE_V2)||p.observations.at(-1).date!==p.asOf)return null;
  return Object.freeze({...p,observations:Object.freeze(p.observations.map(x=>Object.freeze({...x})))});
 }
 function parse(p){
  if(isV2(p))return parseV2(p);
  if(p?.source===V3)return validV3(p)?Object.freeze({...p,observations:Object.freeze(p.observations.map(x=>Object.freeze({...x})))}):null;
  if(!exact(p,['source','status','method','unit','retrievedOn','densityKgM3','observations','forecast'])||p.source!==SOURCE||p.status!==STATUS||p.method!==METHOD||p.unit!=='USD/t'||p.densityKgM3!==541||!date(p.retrievedOn)||!Array.isArray(p.observations)||p.observations.length!==12)return null;
  if(!p.observations.every((x,i)=>exact(x,['date','period','valueUsdT','type','plnCentsPerM3','fxPlnPerUsdX10000','fxDate'])&&month(x.date)&&x.period===x.date.slice(0,7)&&x.type==='HISTORICAL_CONVERTED_PUBLIC_REFERENCE'&&source(x,x.date)&&(!i||x.date===nextMonth(p.observations[i-1].date))))return null;
  const f=p.forecast,l=p.observations.at(-1),margin=Math.max(...p.observations.slice(3).map((x,i)=>calc(Math.abs(x.plnCentsPerM3-p.observations[i+2].plnCentsPerM3),x.fxPlnPerUsdX10000,true)));
  if(!exact(f,['date','asOf','valueUsdT','lowUsdT','highUsdT','type','method','intervalKind','plnCentsPerM3','fxPlnPerUsdX10000','fxDate'])||f.date!==nextMonth(l.date)||!date(f.asOf)||p.retrievedOn<f.asOf||f.asOf!==f.fxDate||f.plnCentsPerM3!==l.plnCentsPerM3||!source(f,f.date)||f.type!=='FORECAST_SCENARIO'||f.method!==FORECAST||f.intervalKind!==INTERVAL||!int(f.lowUsdT,100000)||!int(f.highUsdT,100000)||margin<=0||f.lowUsdT!==f.valueUsdT-margin||f.highUsdT!==f.valueUsdT+margin)return null;
  return Object.freeze({...p,observations:Object.freeze(p.observations.map(x=>Object.freeze({...x}))),forecast:Object.freeze({...f})});
 }
 const product=v=>typeof v==='string'&&['СУГ (СПБТ)','СУГ','СПБТ','LPG','LPG (PROPANE/BUTANE)'].includes(v.trim().toUpperCase());
 const routeV2=row=>row?.product==='СУГ'&&row.basis==='DAP'&&(row.destination==='ст. Киргили'||row.destination===BASIS_V2)&&row.border===null;
 const dailyLabels={ru:{toggle:'Ориентир СУГ',full:'Расчётный рыночный ориентир СУГ',title:'СУГ (СПБТ)',subtitle:'Расчёт · DAP Киргили',notSale:'не цена RONA',unit:'USD/т',observed:'Расчёт · ORLEN/NBP',pin:'Расчёт',low:'Ниже всего',high:'Выше всего',asOf:'Расчёт на',source:'ORLEN · NBP',note:'Ежедневный расчётный ориентир DAP ст. Киргили по ORLEN и NBP с экспертной оценкой нетбэка и доставки. Не биржевая котировка или сделка RONA.',average:'Среднее за 20 дней',months:'Подтверждённые ежедневные расчёты',dayChange:'К пред. дню',noCandles:'Свечи по ежедневным расчётам, не биржевые OHLC',back:'Действующая цена RONA'},en:{toggle:'LPG reference',full:'Calculated LPG market reference',title:'LPG (propane/butane)',subtitle:'Calculation · DAP Kirgili',notSale:'not a RONA price',unit:'USD/t',observed:'Calculation · ORLEN/NBP',pin:'Calculation',low:'Lowest',high:'Highest',asOf:'As of',source:'ORLEN · NBP',note:'Daily calculated DAP Kirgili reference based on ORLEN and NBP with expert estimates of netback and delivery. Not an exchange quote or a RONA transaction.',average:'20-day average',months:'Confirmed daily calculations',dayChange:'Vs previous day',noCandles:'Candles from daily calculations, not exchange OHLC',back:'Current RONA price'},zh:{toggle:'液化气参考',full:'液化气市场计算参考',title:'液化气（丙烷/丁烷）',subtitle:'计算 · DAP 基尔吉利',notSale:'非 RONA 报价',unit:'美元/吨',observed:'计算 · ORLEN/NBP',pin:'计算',low:'最低',high:'最高',asOf:'计算日期',source:'ORLEN · NBP',note:'基于 ORLEN 和 NBP 的 DAP 基尔吉利每日计算参考，包含净回值及运输的专家估算，非交易所报价或 RONA 成交。',average:'20日均线',months:'已确认每日计算',dayChange:'较前日',noCandles:'每日计算K线，非交易所OHLC',back:'RONA 当前价格'}};
 const plattsLabels={
 ru:{...dailyLabels.ru,observed:'Расчёт · Platts',source:'Platts · Propane CIF NWE M1',confirmed:'Котировка от',months:'Ежедневные расчётные значения',note:'Расчётный ориентир DAP ст. Киргили по Platts Propane CIF NWE Financial M1 с экспертной оценкой нетбэка и доставки. При отсутствии новой котировки используется последняя подтверждённая. Не сделка RONA.'},
 en:{...dailyLabels.en,observed:'Calculation · Platts',source:'Platts · Propane CIF NWE M1',confirmed:'Quote dated',months:'Daily calculated values',note:'Calculated DAP Kirgili reference from Platts Propane CIF NWE Financial M1 with expert netback and delivery estimates. When no new assessment is available, the last confirmed assessment is carried forward. Not a RONA transaction.'},
 zh:{...dailyLabels.zh,observed:'计算 · Platts',source:'Platts · Propane CIF NWE M1',confirmed:'报价日期',months:'每日计算值',note:'基于 Platts Propane CIF NWE Financial M1 的 DAP 基尔吉利计算参考，包含净回值及运输专家估算。无新报价时沿用最近确认报价，非 RONA 成交。'}
 };
 const labels={ru:{toggle:'Ориентир СУГ',full:'Расчётный рыночный ориентир / прогноз СУГ',title:'СУГ (СПБТ)',subtitle:'Польша · ориентир KAS',notSale:'не цена RONA',unit:'USD/т',forecast:'Прогноз',observed:'Месячный ориентир',interval:'Диапазон чувствительности (не вероятность)',low:'Сценарий от',high:'Сценарий до',asOf:'Расчёт на',source:'KAS Польша · NBP',note:'Польский справочный оптовый ориентир VAT, пересчёт RONA: M.P. 2026 №242 §2(a), курс NBP. Прогноз: последнее PLN/м³ по курсу NBP на дату расчёта. Не котировка базиса или сделка RONA. Интервал чувствительности, не вероятность.',retrieved:'Получено',license:'Данные Gov.pl CC BY-SA 4.0, где применимо; пересчёт RONA.',months:'12 месяцев + прогноз',monthChange:'К пред. месяцу',noCandles:'Нет подтверждённых наблюдений внутри месяца',back:'Действующая цена RONA'},en:{toggle:'LPG reference',full:'Calculated LPG market reference / forecast',title:'LPG (propane/butane)',subtitle:'Poland · KAS reference',notSale:'not a RONA price',unit:'USD/t',forecast:'Scenario forecast',observed:'Monthly reference',interval:'Sensitivity (not probability)',low:'Scenario low',high:'Scenario high',asOf:'As of',source:'Poland KAS · NBP',note:'Polish wholesale-related VAT reference converted by RONA using M.P. 2026 item 242 §2(a) and NBP FX. Forecast carries the last PLN/m³ forward and revalues at as-of NBP FX. Not a delivery-basis quote or RONA transaction. Sensitivity, not probability.',retrieved:'Retrieved',license:'Gov.pl data CC BY-SA 4.0 where applicable; conversion by RONA.',months:'12 months + forecast',monthChange:'Vs previous month',noCandles:'No confirmed within-month observations',back:'Current RONA price'},zh:{toggle:'液化气参考',full:'液化气市场参考及情景预测',title:'液化气（丙烷/丁烷）',subtitle:'波兰 · KAS 参考',notSale:'非 RONA 报价',unit:'美元/吨',forecast:'情景预测',observed:'月度参考',interval:'敏感区间（非概率）',low:'情景下限',high:'情景上限',asOf:'计算日期',source:'波兰 KAS · NBP',note:'根据 M.P. 2026 第242项 §2(a)及 NBP 汇率折算波兰增值税市场参考。预测沿用最近的兹罗提/立方米值并按计算日 NBP 汇率折算。并非具体交付基准报价或 RONA 成交。区间为敏感性而非概率。',retrieved:'获取日期',license:'Gov.pl 数据适用时采用 CC BY-SA 4.0；RONA 折算。',months:'12个月 + 预测',monthChange:'较上月',noCandles:'无月内确认观测',back:'RONA 当前价格'}};
 // Strict source/version controller. Rendering uses the already mounted
 // native price canvas; no second SVG, chart frame or data pipeline.
 function create({D,C,locale,scope,read,restore,clearNative,selectReference,clearReference=()=>{},roll=last=>root?.RONA_PRICES_DESIGN_V1?.roll(last),onChange=()=>{},getToggle=()=>null,onReference=()=>{},onUnavailable=()=>{},autoReference=false}){
  const t=labels[locale]||labels.ru;let daily=dailyLabels[locale]||dailyLabels.ru;let key=null,payload=null,flight=null,generation=0,selected=null,selection='',mode=false,attempted=false,plot=null,span=6,chartKind='line',desiredMode=false,lastFingerprint=null,lastObservedFingerprint=null,pending=false,modeChoice=null,acceptedVersion=0,pendingVersion=0,subscriptionReady=false,gapScope=null,routeEstablished=false;
  const node=(tag,text,cls)=>{const n=D.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
  const fmt=v=>String(v),shortMonth=date=>new Intl.DateTimeFormat(locale==='zh'?'zh-CN':locale==='en'?'en-US':'ru-RU',{month:'short',timeZone:'UTC'}).format(new Date(date+'T00:00:00Z'));
  const stamp=date=>locale==='ru'?date.slice(8,10)+'.'+date.slice(5,7)+'.'+date.slice(0,4):date;
  const rowKey=row=>row?JSON.stringify([row.product,row.producer,row.basis,row.destination,row.border,row.validFrom,row.validTo,row.fixedPrice,row.id]):'';
  function detach(){if(plot){delete plot.dataset.lpgReference;delete plot.dataset.lpgPeriod;delete plot.dataset.lpgObserved;delete plot.dataset.lpgForecast;delete plot.dataset.lpgAsOf;delete plot.dataset.lpgKind;}plot=null;clearReference();}
  function fingerprint(p){if(isDaily(p))return JSON.stringify([p.source,p.method,p.basis,p.retrievedOn,p.asOf,p.observations.map(x=>p.source===V3?[x.date,x.sourceDate,x.type,x.valueUsdTCents]:[x.date,x.valueUsdTCents])]);return JSON.stringify([p.source,p.method,p.densityKgM3,p.retrievedOn,p.observations.map(o=>[o.period,o.valueUsdT,o.plnCentsPerM3,o.fxPlnPerUsdX10000,o.fxDate]),[p.forecast.date,p.forecast.asOf,p.forecast.valueUsdT,p.forecast.lowUsdT,p.forecast.highUsdT,p.forecast.plnCentsPerM3,p.forecast.fxPlnPerUsdX10000]]);}
  function toggle(){const b=getToggle();return b?.getAttribute('data-lpg-reference-toggle')==='true'?b:null;}
  function hideToggle(){const b=toggle();if(b){b.disabled=true;b.hidden=true;b.onclick=null;b.setAttribute('aria-pressed','false');}}
  function reset(){generation++;flight?.abort();flight=null;key=payload=selected=null;selection='';span=6;chartKind='line';mode=attempted=desiredMode=pending=false;lastFingerprint=lastObservedFingerprint=modeChoice=null;acceptedVersion=pendingVersion=0;gapScope=null;routeEstablished=false;detach();hideToggle();}
  function invalidate({preserveMode=false,refresh=false}={}){const was=mode||desiredMode,row=selected,oldKey=key;generation++;flight?.abort();flight=null;payload=null;attempted=false;pending=!!oldKey;mode=false;desiredMode=!!(preserveMode&&row&&scope()===oldKey&&modeChoice!=='sale'&&(was||(autoReference&&modeChoice===null)));detach();hideToggle();if(was)restore();if(refresh&&scope()===oldKey){if(row)attach(row);else if(lastFingerprint!==null)requestRead();}}
  // Atomically returned referenceVersion is the scoped authority watermark.
  // Never abort/restart a current light probe merely for an announced marker;
  // its result may already include that version. A greater target is retained.
  function hint(version,{refresh=true}={}){
   if(!Number.isSafeInteger(version)||version<1||!key||scope()!==key||version<=Math.max(acceptedVersion,pendingVersion))return;
   pendingVersion=version;
   if(flight)return;
   invalidate({preserveMode:true,refresh});
  }
  // Subscription readiness is independent of selection/scope and starts
  // unacknowledged, even before the first exact role/contract is attached.
  // A pre-ACK read or retained baseline across a gap cannot prove that no
  // publication was missed. Clear that obligation only on a current ACK;
  // scope reset clears just the old scope's obligation, not live transport.
  function disconnected(){subscriptionReady=false;if(key)gapScope=key;}
  // Authority may temporarily be unavailable during ACK (e.g. owner marker
  // revalidation). Keep the exact key's obligation until it becomes valid;
  // never clear it merely because the scope resolver currently returns null.
  function recheckGap(){if(!subscriptionReady||!key||gapScope!==key||scope()!==key)return false;gapScope=null;invalidate({preserveMode:true,refresh:true});return true;}
  function joined(){if(subscriptionReady)return;subscriptionReady=true;resume();}
  function resume(){if(recheckGap())return;if(!pending||!key||scope()!==key)return;if(selected)attach(selected);else if(lastFingerprint!==null)requestRead();}
  function leave(){generation++;flight?.abort();flight=null;attempted=!!payload;mode=desiredMode=false;modeChoice=null;selected=null;selection='';span=6;chartKind='line';detach();hideToggle();}
  const allowed=()=>product(selected?.product)&&(!isDaily(payload)||routeV2(selected));
  function active(){return mode&&!!payload&&!!key&&scope()===key&&allowed()&&!!plot?.isConnected;}
  const eligible=()=>scope()===key&&allowed()&&!!C.querySelector('.plot');
  // Caller must supply a dedicated, explicitly marked toggle. Never reuse or
  // overwrite a native graph/ring/payment action from a generic selector.
  function setupButtons(){const b=toggle(),words=isDaily(payload)?daily:t;if(!b||!payload||!eligible()){hideToggle();return;}b.hidden=false;b.disabled=false;b.textContent=mode?words.back:words.toggle;b.title=mode?words.back:words.full;b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String(mode));b.onclick=()=>{if(!eligible()||!payload)return;if(mode){modeChoice='sale';mode=desiredMode=false;detach();restore();setupButtons();onChange();}else{modeChoice='reference';mode=desiredMode=true;render();onChange();}};}
  function sourceNote(avg){
   const link=(text,href,full=text)=>{const a=node('a',text);a.href=href;a.target='_blank';a.rel='noopener noreferrer';a.title=full;a.setAttribute('aria-label',full);return a;};
   const line=node('span');line.append(D.createTextNode(t.forecast+' · '),link('KAS',ATTRIBUTION.kas,t.source),D.createTextNode(' · '),link('NBP',ATTRIBUTION.nbp),D.createTextNode(' · '),link('M.P.',ATTRIBUTION.density,'M.P. 2026 242 §2(a)'),D.createTextNode(' · '),link('CC',ATTRIBUTION.license,'CC BY-SA 4.0'));avg.replaceChildren(line);
   avg.title=t.note+' '+t.asOf+' '+stamp(payload.forecast.asOf)+' · '+t.retrieved+' '+stamp(payload.retrievedOn)+' · '+t.license;
  }
  function sourceDaily(avg){const link=(text,href)=>{const a=node('a',text);a.href=href;a.target='_blank';a.rel='noopener noreferrer';a.title=text;a.setAttribute('aria-label',text);return a;};const line=node('span');if(payload.source===V3)line.textContent=daily.average+' · '+daily.source;else line.append(D.createTextNode(daily.average+' · '),link('ORLEN',ATTRIBUTION.orlen),D.createTextNode(' · '),link('NBP',ATTRIBUTION.nbp));avg.replaceChildren(line);avg.title=daily.note+' '+daily.asOf+' '+stamp(payload.asOf);}
  function renderDaily(){
   if(!mode||!eligible()||!isDaily(payload)||!routeV2(selected))return;const h=C.querySelector('.thead'),tick=h?.querySelector('.tick'),last=h?.querySelector('.last'),dl=h?.querySelector('dl'),cmp=C.querySelector('.cmp'),nextPlot=C.querySelector('.plot');if(!h||!tick||!last||!nextPlot)return;if(plot&&plot!==nextPlot)detach();plot=nextPlot;
   const heading=tick.querySelector('h2'),sub=tick.querySelector('span');if(!heading||!sub||typeof selectReference!=='function'){mode=desiredMode=false;modeChoice='sale';detach();restore();hideToggle();return;}
   clearNative();heading.textContent=daily.title;let producerHeading=null,producerStatus='';if(payload.source===V3&&selected?.producer&&selected?.originCountryCode){const admin=D.body?.dataset.role==='admin',availability=sub.dataset.priceAvailability,words=availability==='CURRENT'?{ru:'Действует',en:'Current',zh:'有效'}:availability==='UPCOMING'?{ru:'Будет действовать',en:'Upcoming',zh:'即将生效'}:null,status=admin||!words?'':(words[locale]||words.ru);producerStatus=status;let country=selected.originCountryCode;try{country=new Intl.DisplayNames([locale],{type:'region'}).of(country)||country;}catch{}producerHeading=root?.RONA_PRICES_DESIGN_V1?.setProducerHeading(h,country,selected.producer,', ','')||null;}if(!producerHeading){delete sub.dataset.lpgProducerHeading;h.querySelector('.price-producer-continuation')?.remove();sub.textContent=daily.subtitle;}else sub.dataset.lpgProducerHeading='true';sub.title=(producerHeading?producerHeading.full+(producerStatus?' · '+producerStatus:'')+' · '+daily.subtitle+' · ':'')+daily.notSale+' · '+daily.note;const value=centsText(payload.observations.at(-1).valueUsdTCents),n=node('b',value,'prices-hero-number'),u=node('small',daily.unit,'prices-hero-unit');
   if(last.querySelector('.prices-native-num')?.dataset?.priceValue!==value){last.replaceChildren(n,u);roll(last);}else{const unit=last.querySelector('.prices-hero-unit');if(unit)unit.textContent=u.textContent;else last.append(u);}
   last.title=daily.asOf+' '+stamp(payload.asOf)+' · '+daily.source+' · '+daily.note;const window=dailyWindow(payload,span).map(o=>o.valueUsdTCents);
   if(dl){const dt=dl.querySelectorAll('dt'),dd=dl.querySelectorAll('dd');if(dt.length>=2&&dd.length>=2){dt[0].textContent=daily.low;dt[1].textContent=daily.high;dd[0].textContent=centsText(Math.min(...window));dd[1].textContent=centsText(Math.max(...window));}}
   h.querySelectorAll('.seg button').forEach((b,i)=>{const months=[1,3,6][i];if(!months)return;b.disabled=false;b.title=daily.months;b.setAttribute('aria-pressed',String(months===span));b.onclick=e=>{e?.stopPropagation();if(!eligible()||!mode||months===span)return;span=months;render();onChange();};});
   cmp?.querySelectorAll('.seg:first-child button').forEach(b=>{b.disabled=true;b.setAttribute('aria-pressed','false');b.title=daily.subtitle+' · '+daily.notSale;b.onclick=null;});
   const avg=cmp?.querySelector('.avg');if(avg){avg.hidden=false;avg.style.display='';delete avg.dataset.priceFixed;sourceDaily(avg);}
   cmp?.querySelectorAll('.seg:last-child button').forEach((b,i)=>{const kind=i===0?'bars':'line';b.disabled=false;b.setAttribute('aria-pressed',String(kind===chartKind));b.title=i===0?daily.noCandles:daily.months;b.onclick=e=>{e?.stopPropagation();if(!eligible()||!mode||kind===chartKind)return;chartKind=kind;render();onChange();};});setupButtons();
   plot.setAttribute('aria-label',daily.title+' · '+daily.subtitle+' · '+daily.notSale+' · '+daily.asOf+' '+stamp(payload.asOf)+' '+value+' '+daily.unit+' · '+daily.source+': '+payload.observations.map(o=>o.date+' '+centsText(o.valueUsdTCents)+' '+daily.unit+(o.sourceDate&&o.sourceDate!==o.date?' · '+daily.confirmed+' '+o.sourceDate:'')).join('; '));
   plot.dataset.lpgReference='true';plot.dataset.lpgPeriod=String(span);plot.dataset.lpgObserved=String(payload.observations.length);plot.dataset.lpgAsOf=payload.asOf;plot.dataset.lpgKind=chartKind;delete plot.dataset.lpgForecast;
   if(selectReference(payload,span,daily,chartKind)!==true){mode=desiredMode=false;modeChoice='sale';detach();restore();hideToggle();}
  }
  function render(){
   if(isDaily(payload))return renderDaily();
   if(!mode||!eligible())return;const h=C.querySelector('.thead'),tick=h?.querySelector('.tick'),last=h?.querySelector('.last'),dl=h?.querySelector('dl'),cmp=C.querySelector('.cmp'),nextPlot=C.querySelector('.plot');if(!h||!tick||!last||!nextPlot)return;
   if(plot&&plot!==nextPlot)detach();plot=nextPlot;
   const heading=tick.querySelector('h2'),sub=tick.querySelector('span');if(!heading||!sub||typeof selectReference!=='function'){mode=desiredMode=false;modeChoice='sale';detach();restore();hideToggle();return;}
   clearNative();heading.textContent=t.title;delete sub.dataset.lpgProducerHeading;h.querySelector('.price-producer-continuation')?.remove();sub.textContent=t.subtitle;sub.title=t.notSale+' · '+t.note;const n=node('b',fmt(payload.forecast.valueUsdT),'prices-hero-number'),u=node('small',t.forecast,'prices-hero-unit');
   if(last.querySelector('.prices-native-num')?.dataset?.priceValue!==fmt(payload.forecast.valueUsdT)){last.replaceChildren(n,u);roll(last);}else{const unit=last.querySelector('.prices-hero-unit');if(unit)unit.textContent=u.textContent;else last.append(u);}
   last.title=t.forecast+' '+shortMonth(payload.forecast.date)+' · '+t.unit+' · '+t.asOf+' '+stamp(payload.forecast.asOf)+' · '+t.interval;
   if(dl){const dt=dl.querySelectorAll('dt'),dd=dl.querySelectorAll('dd');if(dt.length>=2&&dd.length>=2){dt[0].textContent=t.low;dt[1].textContent=t.high;dd[0].textContent=fmt(payload.forecast.lowUsdT);dd[1].textContent=fmt(payload.forecast.highUsdT);}}
   h.querySelectorAll('.seg button').forEach((b,i)=>{const months=[1,3,6][i];if(!months)return;b.disabled=false;b.title=t.months;b.setAttribute('aria-pressed',String(months===span));b.onclick=e=>{e?.stopPropagation();if(!eligible()||!mode||months===span)return;span=months;render();onChange();};});
   cmp?.querySelectorAll('.seg:first-child button').forEach(b=>{b.disabled=true;b.setAttribute('aria-pressed','false');b.title=t.subtitle+' · '+t.notSale;b.onclick=null;});
   const avg=cmp?.querySelector('.avg');if(avg){avg.hidden=false;avg.style.display='';delete avg.dataset.priceFixed;sourceNote(avg);}
   cmp?.querySelectorAll('.seg:last-child button').forEach((b,i)=>{b.disabled=i===0;b.setAttribute('aria-pressed',String(i===1));b.title=i===0?t.noCandles:t.months;b.onclick=e=>{e?.stopPropagation();};});setupButtons();
   plot.setAttribute('aria-label',t.title+' · '+t.subtitle+' · '+t.notSale+' · '+t.forecast+' '+shortMonth(payload.forecast.date)+' '+fmt(payload.forecast.valueUsdT)+' '+t.unit+' · '+t.interval+' '+fmt(payload.forecast.lowUsdT)+'–'+fmt(payload.forecast.highUsdT)+' · '+t.observed+': '+payload.observations.map(o=>o.period+' '+fmt(o.valueUsdT)+' '+t.unit).join('; '));
   plot.dataset.lpgReference='true';plot.dataset.lpgPeriod=String(span);plot.dataset.lpgObserved=String(payload.observations.length);plot.dataset.lpgForecast=payload.forecast.date;
   if(selectReference(payload,span,t)!==true){mode=desiredMode=false;modeChoice='sale';detach();restore();hideToggle();}
  }
  function attach(row){const s=scope();if(!s||!product(row?.product)){if(!s)reset();else{mode=desiredMode=false;modeChoice=null;selected=null;selection='';span=6;chartKind='line';routeEstablished=false;detach();hideToggle();}return;}
   if(key!==s){reset();key=s;}const r=rowKey(row);if(selection!==r){mode=false;modeChoice=null;span=6;chartKind='line';desiredMode=!!autoReference;detach();selection=r;}selected=row;routeEstablished=routeV2(row);
   if(!toggle()){hideToggle();return;}
   if(recheckGap())return;
   if(payload){if(!eligible()){mode=desiredMode=false;detach();hideToggle();return;}if(isDaily(payload))observeDaily(payload,lastFingerprint,acceptedVersion);mode=desiredMode;if(mode){render();onChange();}else setupButtons();return;}requestRead();
  }
  function unavailable(){payload=null;desiredMode=false;lastFingerprint=lastObservedFingerprint=null;acceptedVersion=pendingVersion=0;pending=false;hideToggle();onUnavailable();}
  function observeDaily(p,fp,v){if(!isDaily(p)||!fp||!(routeV2(selected)||selected===null&&routeEstablished&&lastObservedFingerprint!==null))return;if(lastObservedFingerprint===fp)return;const changed=lastObservedFingerprint!==null;lastObservedFingerprint=fp;onReference(Object.freeze({fingerprint:fp,changed,version:v,asOf:p.asOf}));}
  function requestRead(){
   if(!key||scope()!==key||attempted||flight||D.visibilityState==='hidden')return;
   readCurrent();
  }
  function readCurrent(retried=false){
   if(!key||scope()!==key||attempted||flight||D.visibilityState==='hidden')return;
   if(!subscriptionReady)gapScope=key;else if(gapScope===key)gapScope=null;attempted=true;pending=false;const id=generation,c=new AbortController();flight=c;
   let followup=false;
   void (async()=>{try{
    const reply=await read(c.signal);if(id!==generation||scope()!==key)return;
    const next=exact(reply,['payload','version'])&&Number.isSafeInteger(reply.version)&&reply.version>0?parse(reply.payload):null;
    if(!next){unavailable();return;}
    const v=reply.version,fp=fingerprint(next);
    if(v<Math.max(acceptedVersion,pendingVersion)){
     // The authority snapshot was older than a known marker. Do not mount
     // stale content. One bounded re-probe; later explicit resume can retry.
     pending=true;attempted=false;followup=!retried&&D.visibilityState!=='hidden';return;
    }
    if(v===acceptedVersion&&lastFingerprint!==null&&fp!==lastFingerprint){unavailable();return;}
    acceptedVersion=v;pendingVersion=0;payload=next;daily=next.source===V3?(plattsLabels[locale]||plattsLabels.ru):(dailyLabels[locale]||dailyLabels.ru);
    const changed=lastFingerprint!==null&&lastFingerprint!==fp;lastFingerprint=fp;
    if(isDaily(next)){observeDaily(next,fp,v);}else{lastObservedFingerprint=fp;onReference(Object.freeze({fingerprint:fp,changed,version:v,forecastPeriod:next.forecast.date,asOf:next.forecast.asOf}));}
    if(eligible()){mode=desiredMode;if(mode){render();onChange();}else setupButtons();}else if(isDaily(next)){mode=desiredMode=false;hideToggle();}
   }catch(e){if(id===generation&&scope()===key&&!c.signal.aborted){if(e?.denied)unavailable();else{desiredMode=false;pending=true;attempted=false;hideToggle();}}}
   finally{if(flight===c){flight=null;if(followup&&id===generation&&scope()===key)readCurrent(true);}}})();
  }
  function hasBaseline(){return key!==null&&scope()===key&&lastObservedFingerprint!==null;}
  return Object.freeze({attach,active,leave,reset,invalidate,hint,resume,disconnected,joined,hasBaseline});
 }
 const api={parse,product,routeV2,isV2,isDaily,centsText,dailyWindow,create,labels,dailyLabels,ATTRIBUTION,SOURCE,STATUS,METHOD,FORECAST,INTERVAL,SOURCE_V2,STATUS_V2,METHOD_V2,BASIS_V2,TYPE_V2};if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.RONA_LPG_REFERENCE=Object.freeze(api);
})(typeof window==='object'?window:null);
