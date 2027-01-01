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
 const tickStep=(min,max)=>{const target=(max-min)/4;const scale=Math.pow(10,Math.floor(Math.log10(Math.max(1,target))));return [1,2,2.5,5,10].find(v=>v*scale>=target)*scale;};
 function geometry(data,width,height){const w=Math.max(160,width),h=Math.max(110,height),left=w<410?40:48,right=w<410?14:38,top=12,bottom=w<410?30:37;const x=i=>left+(w-left-right)*i/12;const all=[...data.observations.map(p=>p.valueUsdT),data.forecast.lowUsdT,data.forecast.highUsdT];let lo=Math.min(...all),hi=Math.max(...all);const pad=Math.max(5,(hi-lo)*.12);lo=Math.max(0,lo-pad);hi+=pad;const step=tickStep(lo,hi);lo=Math.floor(lo/step)*step;hi=Math.ceil(hi/step)*step;const y=v=>top+(h-top-bottom)*(hi-v)/(hi-lo);
  const points=data.observations.map((p,i)=>({...p,x:x(i),y:y(p.valueUsdT)})),f={...data.forecast,x:x(12),y:y(data.forecast.valueUsdT),lowY:y(data.forecast.lowUsdT),highY:y(data.forecast.highUsdT)};
  const labels=[];for(let v=lo;v<=hi+step/10;v+=step)labels.push({v,y:y(v)});return {w,h,left,right,top,bottom,points,forecast:f,labels};
 }
 const labels={ru:{toggle:'Ориентир СУГ',full:'Расчётный рыночный ориентир / прогноз СУГ',title:'Ориентир СУГ · Польша',subtitle:'VAT-справочник · не цена RONA',unit:'USD/т',forecast:'Прогноз',observed:'Месячный ориентир',interval:'Диапазон чувствительности (не вероятность)',low:'Сценарий от',high:'Сценарий до',asOf:'Расчёт на',source:'KAS Польша · NBP',note:'Польский справочный оптовый ориентир VAT, пересчёт RONA: M.P. 2026 №242 §2(a), курс NBP. Прогноз: последнее PLN/м³ по курсу NBP на дату расчёта. Не котировка базиса или сделка RONA. Интервал чувствительности, не вероятность.',retrieved:'Получено',license:'Данные Gov.pl CC BY-SA 4.0, где применимо; пересчёт RONA.',months:'12 месяцев + прогноз',back:'Действующая цена RONA'},en:{toggle:'LPG reference',full:'Calculated LPG market reference / forecast',title:'LPG reference · Poland',subtitle:'VAT reference · not a RONA price',unit:'USD/t',forecast:'Scenario forecast',observed:'Monthly reference',interval:'Sensitivity (not probability)',low:'Scenario low',high:'Scenario high',asOf:'As of',source:'Poland KAS · NBP',note:'Polish wholesale-related VAT reference converted by RONA using M.P. 2026 item 242 §2(a) and NBP FX. Forecast carries the last PLN/m³ forward and revalues at as-of NBP FX. Not a delivery-basis quote or RONA transaction. Sensitivity, not probability.',retrieved:'Retrieved',license:'Gov.pl data CC BY-SA 4.0 where applicable; conversion by RONA.',months:'12 months + forecast',back:'Current RONA price'},zh:{toggle:'液化气参考',full:'液化气市场参考及情景预测',title:'液化气参考 · 波兰',subtitle:'增值税参考 · 非 RONA 报价',unit:'美元/吨',forecast:'情景预测',observed:'月度参考',interval:'敏感区间（非概率）',low:'情景下限',high:'情景上限',asOf:'计算日期',source:'波兰 KAS · NBP',note:'根据 M.P. 2026 第242项 §2(a)及 NBP 汇率折算波兰增值税市场参考。预测沿用最近的兹罗提/立方米值并按计算日 NBP 汇率折算。并非具体交付基准报价或 RONA 成交。区间为敏感性而非概率。',retrieved:'获取日期',license:'Gov.pl 数据适用时采用 CC BY-SA 4.0；RONA 折算。',months:'12个月 + 预测',back:'RONA 当前价格'}};
 const NS='http://www.w3.org/2000/svg';
 // Native graph adapter intentionally not mounted by this source-only release.
 // It shares the existing graph plot and toggles only when a strict current
 // role-scoped reference exists; the caller handles authoritative event/cache
 // integration and restores the original price view on exit.
 function create({D,C,locale,scope,read,restore,clearNative,onChange=()=>{},getToggle=()=>null,onReference=()=>{},onUnavailable=()=>{},autoReference=false}){
  const t=labels[locale]||labels.ru;let key=null,payload=null,flight=null,generation=0,selected=null,selection='',mode=false,attempted=false,observer=null,plot=null,chart=null,desiredMode=false,lastFingerprint=null,pending=false,modeChoice=null,acceptedVersion=0,pendingVersion=0,subscriptionReady=false,gapScope=null;
  const node=(tag,text,cls)=>{const n=D.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
  const fmt=v=>String(v),shortMonth=date=>new Intl.DateTimeFormat(locale==='zh'?'zh-CN':locale==='en'?'en-US':'ru-RU',{month:'short',timeZone:'UTC'}).format(new Date(date+'T00:00:00Z'));
  const stamp=date=>locale==='ru'?date.slice(8,10)+'.'+date.slice(5,7)+'.'+date.slice(0,4):date;
  const rowKey=row=>row?JSON.stringify([row.product,row.producer,row.basis,row.destination,row.validFrom,row.validTo,row.fixedPrice,row.id]):'';
  function detach(){observer?.disconnect();observer=null;chart?.remove();chart=null;plot=null;}
  function fingerprint(p){return JSON.stringify([p.source,p.method,p.densityKgM3,p.retrievedOn,p.observations.map(o=>[o.period,o.valueUsdT,o.plnCentsPerM3,o.fxPlnPerUsdX10000,o.fxDate]),[p.forecast.date,p.forecast.asOf,p.forecast.valueUsdT,p.forecast.lowUsdT,p.forecast.highUsdT,p.forecast.plnCentsPerM3,p.forecast.fxPlnPerUsdX10000]]);}
  function toggle(){const b=getToggle();return b?.getAttribute('data-lpg-reference-toggle')==='true'?b:null;}
  function hideToggle(){const b=toggle();if(b){b.disabled=true;b.hidden=true;b.onclick=null;b.setAttribute('aria-pressed','false');}}
  function reset(){generation++;flight?.abort();flight=null;key=payload=selected=null;selection='';mode=attempted=desiredMode=pending=false;lastFingerprint=modeChoice=null;acceptedVersion=pendingVersion=0;gapScope=null;detach();hideToggle();}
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
  function leave(){generation++;flight?.abort();flight=null;attempted=!!payload;mode=desiredMode=false;modeChoice=null;selected=null;selection='';detach();hideToggle();}
  function active(){return mode&&!!payload&&!!key&&scope()===key&&product(selected?.product)&&!!plot?.isConnected;}
  const eligible=()=>scope()===key&&product(selected?.product)&&!!C.querySelector('.plot');
  // Caller must supply a dedicated, explicitly marked toggle. Never reuse or
  // overwrite a native graph/ring/payment action from a generic selector.
  function setupButtons(){const b=toggle();if(!b||!payload||!eligible()){hideToggle();return;}b.hidden=false;b.disabled=false;b.textContent=mode?t.back:t.toggle;b.title=mode?t.back:t.full;b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String(mode));b.onclick=()=>{if(!eligible()||!payload)return;if(mode){modeChoice='sale';mode=desiredMode=false;detach();restore();setupButtons();onChange();}else{modeChoice='reference';mode=desiredMode=true;render();onChange();}};}
  function sourceNote(){const line=node('p',null,'lpg-reference-source'),link=(text,href)=>{const a=node('a',text);a.href=href;a.target='_blank';a.rel='noopener noreferrer';return a;};line.append(link(locale==='ru'?'KAS Польша':'Poland KAS',ATTRIBUTION.kas),D.createTextNode(' · '),link('NBP',ATTRIBUTION.nbp),D.createTextNode(' · '),link('M.P. 2026 242',ATTRIBUTION.density),D.createTextNode(' · '+t.asOf+' '+stamp(payload.forecast.asOf)+' · '+t.interval+' · '),link('CC BY-SA 4.0',ATTRIBUTION.license));line.title=t.note+' '+t.retrieved+' '+stamp(payload.retrievedOn)+' · '+t.license;return line;}
  function renderGraph(){if(!active()||!chart)return;const svg=chart.querySelector('svg'),area=svg.getBoundingClientRect();const g=geometry(payload,Math.round(area.width)||300,Math.round(area.height)||180),p=g.points,f=g.forecast;
   const el=(tag,attrs,text)=>{const n=D.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(text!=null)n.textContent=text;return n;};const line=(x1,y1,x2,y2,attrs={})=>el('line',{x1,y1,x2,y2,...attrs});const text=(x,y,s,attrs={})=>el('text',{x,y,fill:'#b7c8e0','font-size':g.w<410?10:12,'font-family':'Golos Text,Arial,sans-serif',...attrs},s);
   svg.setAttribute('viewBox','0 0 '+g.w+' '+g.h);svg.replaceChildren();svg.append(el('title',{},t.title+' · '+t.months+' · '+t.forecast+' '+shortMonth(f.date)+' '+fmt(f.valueUsdT)+' '+t.unit));
   for(const q of g.labels){svg.append(line(g.left,q.y,g.w-g.right,q.y,{stroke:'#b0c9ed50','stroke-dasharray':'1 5'}),text(g.left-5,q.y+4,fmt(q.v),{'text-anchor':'end'}));}
   for(const [i,q] of p.entries())if(g.w>=660||i%3===0||(g.w>=410&&i===11))svg.append(text(q.x,g.h-8,shortMonth(q.date),{'text-anchor':'middle'}));svg.append(text(f.x,g.h-8,shortMonth(f.date),{'text-anchor':'middle',fill:'#f3d9a4','font-weight':600}));
   const last=p.at(-1);svg.append(el('path',{d:'M'+last.x+','+last.y+' L'+f.x+','+f.highY+' L'+f.x+','+f.lowY+' Z',fill:'#f3d9a4','fill-opacity':'.19',stroke:'none'}));
   svg.append(el('polyline',{points:p.map(q=>q.x+','+q.y).join(' '),fill:'none',stroke:'#9bd8f3','stroke-width':2.4,'stroke-linejoin':'round','data-reference-segment':'observed'}));
   svg.append(line(last.x,last.y,f.x,f.y,{stroke:'#f3d9a4','stroke-width':2.8,'stroke-dasharray':'6 5','data-reference-segment':'forecast'}),line(f.x,f.highY,f.x,f.lowY,{stroke:'#f3d9a4','stroke-opacity':'.82','stroke-width':1.4}));
   for(const q of p){const dot=el('circle',{cx:q.x,cy:q.y,r:4,fill:'#9bd8f3',tabindex:0,'aria-label':q.period+' · '+t.observed+' '+fmt(q.valueUsdT)+' '+t.unit,'data-reference-point':'observed'});dot.append(el('title',{},q.period+' · '+t.observed+' '+fmt(q.valueUsdT)+' '+t.unit));svg.append(dot);}
   const diamond=el('path',{d:'M'+f.x+','+(f.y-6)+' L'+(f.x+6)+','+f.y+' L'+f.x+','+(f.y+6)+' L'+(f.x-6)+','+f.y+' Z',fill:'#0e1828',stroke:'#f3d9a4','stroke-width':2.4,tabindex:0,'aria-label':f.date.slice(0,7)+' · '+t.forecast+' '+fmt(f.valueUsdT)+' '+t.unit+' · '+t.interval+' '+fmt(f.lowUsdT)+'–'+fmt(f.highUsdT),'data-reference-point':'forecast'});diamond.append(el('title',{},diamond.getAttribute('aria-label')));svg.append(diamond);
  }
  function render(){if(!mode||!eligible())return;detach();const h=C.querySelector('.thead'),tick=h?.querySelector('.tick'),last=h?.querySelector('.last'),dl=h?.querySelector('dl'),cmp=C.querySelector('.cmp');plot=C.querySelector('.plot');if(!h||!tick||!last||!plot)return;
   clearNative();const heading=tick.querySelector('h2'),sub=tick.querySelector('span');if(!heading||!sub){mode=false;restore();return;}heading.textContent=t.title;sub.textContent=t.subtitle;const n=node('b',fmt(payload.forecast.valueUsdT),'prices-hero-number'),u=node('small',t.unit+' · '+t.forecast+' '+shortMonth(payload.forecast.date),'prices-hero-unit');last.replaceChildren(n,u);last.title=t.forecast+' · '+t.asOf+' '+stamp(payload.forecast.asOf)+' · '+t.interval;
   if(dl){const dt=dl.querySelectorAll('dt'),dd=dl.querySelectorAll('dd');if(dt.length>=2&&dd.length>=2){dt[0].textContent=t.low;dt[1].textContent=t.high;dd[0].textContent=fmt(payload.forecast.lowUsdT);dd[1].textContent=fmt(payload.forecast.highUsdT);}}
   h.querySelectorAll('.seg button').forEach(b=>{if(b!==toggle()){b.disabled=true;b.setAttribute('aria-pressed','false');b.title=t.months;}});const avg=cmp?.querySelector('.avg');if(avg){avg.hidden=false;avg.style.display='';avg.textContent=t.subtitle;avg.title=t.note;}
   cmp?.querySelectorAll('.seg:last-child button').forEach((b,i)=>{if(b!==toggle()){b.disabled=true;b.setAttribute('aria-pressed',String(i===1));b.title=t.months;}});setupButtons();
   plot.setAttribute('aria-label',t.title+' · '+t.subtitle+' · '+t.forecast+' '+shortMonth(payload.forecast.date)+' '+fmt(payload.forecast.valueUsdT)+' '+t.unit+' · '+t.interval+' '+fmt(payload.forecast.lowUsdT)+'–'+fmt(payload.forecast.highUsdT));chart=node('div',null,'lpg-reference-chart');chart.dataset.lpgReference='true';const legend=node('p',null,'lpg-reference-legend');legend.append(node('span',t.observed,'lpg-observed'),node('span',t.forecast,'lpg-forecast'));const svg=D.createElementNS(NS,'svg');svg.setAttribute('role','img');chart.append(legend,svg,sourceNote());plot.append(chart);if(typeof ResizeObserver==='function'){observer=new ResizeObserver(renderGraph);observer.observe(svg);}renderGraph();
  }
  function attach(row){const s=scope();if(!s||!product(row?.product)){if(!s)reset();else{mode=desiredMode=false;modeChoice=null;selected=null;selection='';detach();hideToggle();}return;}
   if(key!==s){reset();key=s;}const r=rowKey(row);if(selection!==r){mode=false;modeChoice=null;desiredMode=!!autoReference;detach();selection=r;}selected=row;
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
 const api={parse,product,geometry,create,labels,ATTRIBUTION,SOURCE,STATUS,METHOD,FORECAST,INTERVAL};if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.RONA_LPG_REFERENCE=Object.freeze(api);
})(typeof window==='object'?window:null);
