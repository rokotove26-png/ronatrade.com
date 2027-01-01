/* Independent Polish monthly VAT LPG reference, not a RONA sale or a
 * procurement/transport model. No data fixture in this source module. */
(function(root){'use strict';
 const SOURCE='RONA_LPG_MARKET_REFERENCE_V1',STATUS='PUBLISHED_EXTERNAL_REFERENCE',METHOD='PL_KAS_VAT_MONTHLY_USD_T_V1',FORECAST='LAST_PLN_M3_CARRY_FORWARD_REVALUE_NBP',INTERVAL='SCENARIO_SENSITIVITY_NOT_CONFIDENCE_INTERVAL';
 const ATTRIBUTION=Object.freeze({kas:'https://www.gov.pl/web/kas/ceny-paliw-dla-potrzeb-vat',nbp:'https://nbp.pl/statystyka-i-sprawozdawczosc/kursy/tabela-a/',density:'https://eli.gov.pl/api/acts/MP/2026/242/text.pdf',license:'https://creativecommons.org/licenses/by-sa/4.0/'});
 const exact=(v,k)=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join('|')===[...k].sort().join('|');
 const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
 const month=v=>date(v)&&v.endsWith('-01');const nextMonth=v=>{const d=new Date(v+'T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+1);return d.toISOString().slice(0,10);};
 const int=(v,max)=>Number.isSafeInteger(v)&&v>0&&v<max;
 const fxDate=(v,m)=>date(v)&&v<m&&Date.parse(m)-Date.parse(v)<=7*86400000&&![0,6].includes(new Date(v+'T00:00:00Z').getUTCDay());
 // Exact arithmetic mirrors PostgreSQL numeric round/ceil. No float tie ambiguity.
 const calc=(c,x,ceiling=false)=>{const n=BigInt(c)*100000n,d=BigInt(x)*541n;return Number(ceiling?(n+d-1n)/d:(2n*n+d)/(2n*d));};
 const source=(o,d)=>d>='2026-01-01'&&d<='2027-06-29'&&int(o.plnCentsPerM3,100000000)&&int(o.fxPlnPerUsdX10000,1000000)&&fxDate(o.fxDate,d)&&int(o.valueUsdT,100000)&&o.valueUsdT===calc(o.plnCentsPerM3,o.fxPlnPerUsdX10000);
 function parse(p){
  if(!exact(p,['source','status','method','unit','retrievedOn','densityKgM3','observations','forecast'])||p.source!==SOURCE||p.status!==STATUS||p.method!==METHOD||p.unit!=='USD/t'||p.densityKgM3!==541||!date(p.retrievedOn)||!Array.isArray(p.observations)||p.observations.length!==12)return null;
  if(!p.observations.every((x,i)=>exact(x,['date','period','valueUsdT','type','plnCentsPerM3','fxPlnPerUsdX10000','fxDate'])&&month(x.date)&&x.period===x.date.slice(0,7)&&x.type==='HISTORICAL_CONVERTED_PUBLIC_REFERENCE'&&source(x,x.date)&&(!i||x.date===nextMonth(p.observations[i-1].date))))return null;
  const f=p.forecast,l=p.observations.at(-1),margin=Math.max(...p.observations.slice(3).map((x,i)=>calc(Math.abs(x.plnCentsPerM3-p.observations[i+2].plnCentsPerM3),x.fxPlnPerUsdX10000,true)));
  if(!exact(f,['date','asOf','valueUsdT','lowUsdT','highUsdT','type','method','intervalKind','plnCentsPerM3','fxPlnPerUsdX10000','fxDate'])||f.date!==nextMonth(l.date)||!date(f.asOf)||p.retrievedOn<f.asOf||f.asOf!==f.fxDate||f.plnCentsPerM3!==l.plnCentsPerM3||!source(f,f.date)||f.type!=='FORECAST_SCENARIO'||f.method!==FORECAST||f.intervalKind!==INTERVAL||!int(f.lowUsdT,100000)||!int(f.highUsdT,100000)||margin<=0||f.lowUsdT!==f.valueUsdT-margin||f.highUsdT!==f.valueUsdT+margin)return null;
  return Object.freeze({...p,observations:Object.freeze(p.observations.map(x=>Object.freeze({...x}))),forecast:Object.freeze({...f})});
 }
 const product=v=>typeof v==='string'&&['СУГ (СПБТ)','СУГ','СПБТ','LPG','LPG (PROPANE/BUTANE)'].includes(v.trim().toUpperCase());
 const labels={ru:{toggle:'Ориентир СУГ',full:'Расчётный рыночный ориентир / прогноз СУГ',title:'СУГ (СПБТ)',subtitle:'Польша · ориентир KAS',notSale:'не цена RONA',unit:'USD/т',forecast:'Прогноз',observed:'Месячный ориентир',interval:'Диапазон чувствительности (не вероятность)',low:'Сценарий от',high:'Сценарий до',asOf:'Расчёт на',source:'KAS Польша · NBP',note:'Польский справочный оптовый ориентир VAT, пересчёт RONA: M.P. 2026 №242 §2(a), курс NBP. Прогноз: последнее PLN/м³ по курсу NBP на дату расчёта. Не котировка базиса или сделка RONA. Интервал чувствительности, не вероятность.',retrieved:'Получено',license:'Данные Gov.pl CC BY-SA 4.0, где применимо; пересчёт RONA.',months:'12 месяцев + прогноз',monthChange:'К пред. месяцу',noCandles:'Нет подтверждённых наблюдений внутри месяца',back:'Действующая цена RONA'},en:{toggle:'LPG reference',full:'Calculated LPG market reference / forecast',title:'LPG (propane/butane)',subtitle:'Poland · KAS reference',notSale:'not a RONA price',unit:'USD/t',forecast:'Scenario forecast',observed:'Monthly reference',interval:'Sensitivity (not probability)',low:'Scenario low',high:'Scenario high',asOf:'As of',source:'Poland KAS · NBP',note:'Polish wholesale-related VAT reference converted by RONA using M.P. 2026 item 242 §2(a) and NBP FX. Forecast carries the last PLN/m³ forward and revalues at as-of NBP FX. Not a delivery-basis quote or RONA transaction. Sensitivity, not probability.',retrieved:'Retrieved',license:'Gov.pl data CC BY-SA 4.0 where applicable; conversion by RONA.',months:'12 months + forecast',monthChange:'Vs previous month',noCandles:'No confirmed within-month observations',back:'Current RONA price'},zh:{toggle:'液化气参考',full:'液化气市场参考及情景预测',title:'液化气（丙烷/丁烷）',subtitle:'波兰 · KAS 参考',notSale:'非 RONA 报价',unit:'美元/吨',forecast:'情景预测',observed:'月度参考',interval:'敏感区间（非概率）',low:'情景下限',high:'情景上限',asOf:'计算日期',source:'波兰 KAS · NBP',note:'根据 M.P. 2026 第242项 §2(a)及 NBP 汇率折算波兰增值税市场参考。预测沿用最近的兹罗提/立方米值并按计算日 NBP 汇率折算。并非具体交付基准报价或 RONA 成交。区间为敏感性而非概率。',retrieved:'获取日期',license:'Gov.pl 数据适用时采用 CC BY-SA 4.0；RONA 折算。',months:'12个月 + 预测',monthChange:'较上月',noCandles:'无月内确认观测',back:'RONA 当前价格'}};
 // Strict source/version controller. Rendering uses the already mounted
 // native price canvas; no second SVG, chart frame or data pipeline.
 function create({D,C,locale,scope,read,restore,clearNative,selectReference,clearReference=()=>{},roll=last=>root?.RONA_PRICES_DESIGN_V1?.roll(last),onChange=()=>{},getToggle=()=>null,onReference=()=>{},onUnavailable=()=>{},autoReference=false}){
  const t=labels[locale]||labels.ru;let key=null,payload=null,flight=null,generation=0,selected=null,selection='',mode=false,attempted=false,plot=null,span=6,desiredMode=false,lastFingerprint=null,pending=false,modeChoice=null,acceptedVersion=0,pendingVersion=0,subscriptionReady=false,gapScope=null;
  const node=(tag,text,cls)=>{const n=D.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
  const fmt=v=>String(v),shortMonth=date=>new Intl.DateTimeFormat(locale==='zh'?'zh-CN':locale==='en'?'en-US':'ru-RU',{month:'short',timeZone:'UTC'}).format(new Date(date+'T00:00:00Z'));
  const stamp=date=>locale==='ru'?date.slice(8,10)+'.'+date.slice(5,7)+'.'+date.slice(0,4):date;
  const rowKey=row=>row?JSON.stringify([row.product,row.producer,row.basis,row.destination,row.validFrom,row.validTo,row.fixedPrice,row.id]):'';
  function detach(){if(plot){delete plot.dataset.lpgReference;delete plot.dataset.lpgPeriod;delete plot.dataset.lpgObserved;delete plot.dataset.lpgForecast;}plot=null;clearReference();}
  function fingerprint(p){return JSON.stringify([p.source,p.method,p.densityKgM3,p.retrievedOn,p.observations.map(o=>[o.period,o.valueUsdT,o.plnCentsPerM3,o.fxPlnPerUsdX10000,o.fxDate]),[p.forecast.date,p.forecast.asOf,p.forecast.valueUsdT,p.forecast.lowUsdT,p.forecast.highUsdT,p.forecast.plnCentsPerM3,p.forecast.fxPlnPerUsdX10000]]);}
  function toggle(){const b=getToggle();return b?.getAttribute('data-lpg-reference-toggle')==='true'?b:null;}
  function hideToggle(){const b=toggle();if(b){b.disabled=true;b.hidden=true;b.onclick=null;b.setAttribute('aria-pressed','false');}}
  function reset(){generation++;flight?.abort();flight=null;key=payload=selected=null;selection='';span=6;mode=attempted=desiredMode=pending=false;lastFingerprint=modeChoice=null;acceptedVersion=pendingVersion=0;gapScope=null;detach();hideToggle();}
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
  function leave(){generation++;flight?.abort();flight=null;attempted=!!payload;mode=desiredMode=false;modeChoice=null;selected=null;selection='';span=6;detach();hideToggle();}
  function active(){return mode&&!!payload&&!!key&&scope()===key&&product(selected?.product)&&!!plot?.isConnected;}
  const eligible=()=>scope()===key&&product(selected?.product)&&!!C.querySelector('.plot');
  // Caller must supply a dedicated, explicitly marked toggle. Never reuse or
  // overwrite a native graph/ring/payment action from a generic selector.
  function setupButtons(){const b=toggle();if(!b||!payload||!eligible()){hideToggle();return;}b.hidden=false;b.disabled=false;b.textContent=mode?t.back:t.toggle;b.title=mode?t.back:t.full;b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String(mode));b.onclick=()=>{if(!eligible()||!payload)return;if(mode){modeChoice='sale';mode=desiredMode=false;detach();restore();setupButtons();onChange();}else{modeChoice='reference';mode=desiredMode=true;render();onChange();}};}
  function sourceNote(avg){
   const link=(text,href,full=text)=>{const a=node('a',text);a.href=href;a.target='_blank';a.rel='noopener noreferrer';a.title=full;a.setAttribute('aria-label',full);return a;};
   const line=node('span');line.append(D.createTextNode(t.forecast+' · '),link('KAS',ATTRIBUTION.kas,t.source),D.createTextNode(' · '),link('NBP',ATTRIBUTION.nbp),D.createTextNode(' · '),link('M.P.',ATTRIBUTION.density,'M.P. 2026 242 §2(a)'),D.createTextNode(' · '),link('CC',ATTRIBUTION.license,'CC BY-SA 4.0'));avg.replaceChildren(line);
   avg.title=t.note+' '+t.asOf+' '+stamp(payload.forecast.asOf)+' · '+t.retrieved+' '+stamp(payload.retrievedOn)+' · '+t.license;
  }
  function render(){
   if(!mode||!eligible())return;const h=C.querySelector('.thead'),tick=h?.querySelector('.tick'),last=h?.querySelector('.last'),dl=h?.querySelector('dl'),cmp=C.querySelector('.cmp'),nextPlot=C.querySelector('.plot');if(!h||!tick||!last||!nextPlot)return;
   if(plot&&plot!==nextPlot)detach();plot=nextPlot;
   const heading=tick.querySelector('h2'),sub=tick.querySelector('span');if(!heading||!sub||typeof selectReference!=='function'){mode=desiredMode=false;modeChoice='sale';detach();restore();hideToggle();return;}
   clearNative();heading.textContent=t.title;sub.textContent=t.subtitle;sub.title=t.notSale+' · '+t.note;const n=node('b',fmt(payload.forecast.valueUsdT),'prices-hero-number'),u=node('small',t.forecast,'prices-hero-unit');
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
  function attach(row){const s=scope();if(!s||!product(row?.product)){if(!s)reset();else{mode=desiredMode=false;modeChoice=null;selected=null;selection='';span=6;detach();hideToggle();}return;}
   if(key!==s){reset();key=s;}const r=rowKey(row);if(selection!==r){mode=false;modeChoice=null;span=6;desiredMode=!!autoReference;detach();selection=r;}selected=row;
   if(!toggle()){hideToggle();return;}
   if(recheckGap())return;
   if(payload){mode=desiredMode;if(mode){render();onChange();}else setupButtons();return;}requestRead();
  }
  function unavailable(){payload=null;desiredMode=false;lastFingerprint=null;acceptedVersion=pendingVersion=0;pending=false;hideToggle();onUnavailable();}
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
    acceptedVersion=v;pendingVersion=0;payload=next;
    const changed=lastFingerprint!==null&&lastFingerprint!==fp;lastFingerprint=fp;
    onReference(Object.freeze({fingerprint:fp,changed,version:v,forecastPeriod:next.forecast.date,asOf:next.forecast.asOf}));
    if(eligible()){mode=desiredMode;if(mode){render();onChange();}else setupButtons();}
   }catch(e){if(id===generation&&scope()===key&&!c.signal.aborted){if(e?.denied)unavailable();else{desiredMode=false;pending=true;attempted=false;hideToggle();}}}
   finally{if(flight===c){flight=null;if(followup&&id===generation&&scope()===key)readCurrent(true);}}})();
  }
  function hasBaseline(){return key!==null&&scope()===key&&lastFingerprint!==null;}
  return Object.freeze({attach,active,leave,reset,invalidate,hint,resume,disconnected,joined,hasBaseline});
 }
 const api={parse,product,create,labels,ATTRIBUTION,SOURCE,STATUS,METHOD,FORECAST,INTERVAL};if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.RONA_LPG_REFERENCE=Object.freeze(api);
})(typeof window==='object'?window:null);
