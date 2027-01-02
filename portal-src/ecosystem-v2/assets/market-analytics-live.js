/* Approved ecosystem-v2 analytics: four animated glass quotation walls, selected
 * series and a separately identified source-authorized forecast. Read-only.
 * No demo observations, price model, source substitution or cross-role requests. */
(()=>{
'use strict';
const D=document,role=D.body.dataset.role;
if(!['admin','client','agent'].includes(role))return;
const $=s=>D.querySelector(s),active=()=>D.body.dataset.lens==='stats';
const L=$('#L'),C=$('#C')||$('#V'),R=$('#R'),tr=(ru,en,zh)=>({en,zh}[window.RONA_LANG?.lang]||ru);
const keys=['AI92','AI95','DT','LPG'];
const names={AI92:'АИ-92',AI95:'АИ-95',DT:tr('ДТ','Diesel','柴油'),LPG:tr('СУГ','LPG','液化石油气')};
const txt=v=>String(v??'').trim();
const esc=v=>txt(v).replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
const number=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v));
const fmt=v=>number(v)?Number(v).toLocaleString(window.RONA_LANG?.lang==='en'?'en-US':window.RONA_LANG?.lang==='zh'?'zh-CN':'ru-RU',{maximumFractionDigits:2}):'—';
const day=v=>{const s=txt(v);return /^\d{2}\.\d{2}\.\d{4}$/.test(s)?s.slice(6)+'-'+s.slice(3,5)+'-'+s.slice(0,2):/^\d{4}-\d{2}-\d{2}$/.test(s)?s:''};
const empty=()=>({dates:[],values:[],basis:'',forecast:null,forward:null,rona:[],historyOnly:false,latest:'',segments:[]});
let model=null,selected=keys[0],source='Platts',flight=null,seq=0,wasActive=false;
function normalize(base){
 if(!base?.products)return null;
 if(role==='agent'?(base.version!=='RONA_AGENT_ANALYTICS_CANONICAL_DAILY_V1'||base.projection!=='AGENT_PUBLISHED_MARKET_ONLY_V2'):(base.version!=='RONA_ADMIN_ANALYTICS_CANONICAL_DAILY_V1'))return null;
 if(role==='client'&&base.projection!=='CLIENT_LPG_HISTORICAL_SEGMENTS_V13')return null;
 const latest=day(base.latestTradeDate||base.cutoff),anchor=Date.parse(latest+'T00:00:00Z');
 const out={latest,products:{}};
 for(const k of keys){
  const p=base.products[k],o=out.products[k]=empty();
  if(!p||typeof p!=='object')continue;
  const dates=Array.isArray(p.dates)?p.dates:[],vals=Array.isArray(p.values)?p.values:[];
  let realDates=dates.map(s=>{
   if(!/^\d{2}\.\d{2}$/.test(txt(s))||!Number.isFinite(anchor))return '';
   const md=s.slice(3,5)+'-'+s.slice(0,2),yr=Number(latest.slice(0,4));let d=yr+'-'+md;
   if(Date.parse(d+'T00:00:00Z')>anchor)d=(yr-1)+'-'+md;
   return d;
  });
  const historical=Boolean(p.historyOnly)||(role==='client'&&p.spotFreshness!=='CURRENT');
  let okay=dates.length>0&&dates.length===vals.length&&vals.every(number)&&realDates.every((d,i)=>d&&Number.isFinite(Date.parse(d))&&(i===0||d>realDates[i-1]));
  if(k==='DT'||k==='LPG'||role==='agent'){
   const m=p.dailyMonitor;
   okay=okay&&m?.version==='RONA_MARKET_OBSERVED_DAILY_V1'&&m.granularity==='OBSERVATION_DATE'&&m.sourceFamily==='PLATTS'&&m.sourceStatus==='CONFIRMED'&&m.noInterpolation===true&&(role==='client'||m.notMonthlyMaturityCurve===true)&&Number(m.observationCount)===dates.length&&Array.isArray(m.observedDates)&&m.observedDates.length===dates.length&&m.observedDates.every((d,i)=>d===realDates[i]);
  }
  if(okay){o.dates=realDates;o.values=vals.map(Number);o.latest=realDates.at(-1);o.segments=Array.isArray(p.dailyMonitor?.segmentIds)&&p.dailyMonitor.segmentIds.length===vals.length?p.dailyMonitor.segmentIds:vals.map(()=>0);}
  const agentBasis={AI92:['PLATTS_GASOLINE_FOB_MED','Platts FOB Med'],AI95:['AI92_PLUS_40_PLANNING_LAYER',tr('АИ-92 + 40 (расчётный ориентир)','AI92 + 40 (derived reference)','AI92 + 40（计算参考）')],DT:['PLATTS_ULSD_PHYSICAL_COMPOSITE',tr('Platts ULSD — композит двух физических оценок','Platts ULSD — two physical assessments','Platts ULSD — 两项现货评估')],LPG:['PLATTS_PROPANE_CIF_NWE_FINANCIAL_FIXED_DELIVERY',tr('Platts пропан CIF NWE — фиксированный месяц поставки','Platts propane CIF NWE — fixed delivery month','Platts 丙烷 CIF NWE — 固定交付月')]};
  o.basis=role==='agent'?(okay&&p.basis===agentBasis[k][0]?agentBasis[k][1]:''):txt(p.basis);o.historyOnly=historical;
  const df=p.datedForward;
  if(role==='agent'&&okay&&k!=='LPG'&&df?.kind==='DATED_PUBLISHED_FORWARD'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(txt(df.month))&&number(df.forward)&&Number(df.forward)>0&&day(df.asOf)&&day(df.asOf)<=latest&&typeof df.historical==='boolean')o.forward={month:txt(df.month),value:Number(df.forward),asOf:day(df.asOf),historical:df.historical};
  const f=p.forecast,m=txt(f?.month);
  if((role!=='agent'||(f?.kind==='INDICATIVE_SCENARIO_RANGE'&&f.sourceRef==='PLATTS_CONFIRMED_PUBLISHED_MODEL'&&day(f.sourceAsOf)&&day(f.sourceAsOf)<=latest))&&latest&&/^\d{4}-\d{2}$/.test(m)&&m>=latest.slice(0,7)&&txt(f.sourceRef)&&['low','base','high','forward'].every(k=>number(f[k]))&&Number(f.low)<=Number(f.base)&&Number(f.base)<=Number(f.high)){
   o.forecast={month:m,low:Number(f.low),base:Number(f.base),high:Number(f.high),direction:txt(f.direction),confidence:txt(f.confidence),comment:role==='client'?txt(f.comment):''};
  }
  // Internal Admin RONA reference/bases are never accepted in the client projection.
  if(role==='admin'&&number(p.rona?.reference)&&Array.isArray(p.rona.bases)&&p.rona.bases.every(b=>Array.isArray(b)&&b.length===2&&txt(b[0])&&number(b[1])))o.rona=p.rona.bases.map(b=>[txt(b[0]),Number(b[1])]);
 }
 return out;
}
const context=()=>{const c=window.RONA_CLIENT_CONTEXT?.getCurrentContext?.();return c?String(c.client_id||'')+'|'+String(c.contract_id||''):''};
function scopedClientPrices(){
 if(role!=='client')return [];
 const s=window.__RONA_CLIENT_PRICE_SYNC_STATE__,c=window.RONA_CLIENT_CONTEXT?.getCurrentContext?.(),ts=Date.parse(s?.loadedAt);
 if(!c?.client_id||!c?.contract_id||s?.authority!=='SERVER_AUTHORITATIVE_PRICE_PROJECTION'||String(c.client_id)!==String(s.context?.client_id)||String(c.contract_id)!==String(s.context?.contract_id)||!Number.isFinite(ts)||ts>Date.now()+60000||Date.now()-ts>300000||!Array.isArray(s.prices))return [];
 const productKey=v=>{const n=txt(v).toLowerCase();return /^(аи[- ]?92|ai[- ]?92)(?:[- /]|$)/u.test(n)?'AI92':/^(аи[- ]?95|ai[- ]?95)(?:[- /]|$)/u.test(n)?'AI95':/^(дт|дизель|diesel)(?:[- /]|$)/u.test(n)?'DT':/^(суг|спбт|lpg)(?:[- /]|$)/u.test(n)?'LPG':''};
 const groups=new Map();
 for(const p of s.prices)if(productKey(p.product)===selected&&txt(p.basis)&&number(p.price)&&Number(p.price)>0&&txt(p.currency)){
  const basis=txt(p.basis).toLowerCase();if(!groups.has(basis))groups.set(basis,[]);groups.get(basis).push(p);
 }
 return [...groups.values()].filter(g=>g.length===1).map(([p])=>[txt(p.basis),fmt(p.price)+' '+txt(p.currency)+'/т']);
}
const product=()=>model?.products[selected]||empty(),no=()=>tr('Нет данных','No data','无数据');
const amount=tr('USD за 1 тонну','USD per tonne','美元/吨');
const dateLabel=d=>d?d.slice(8,10)+'.'+d.slice(5,7)+'.'+d.slice(0,4):'—';
const facts=rows=>'<dl class="facts">'+rows.map(([a,b])=>'<dt>'+esc(a)+'</dt><dd>'+esc(b||'—')+'</dd>').join('')+'</dl>';
function renderStatus(status){
 if(!active())return;stopScene();D.body.classList.add('held');D.body.dataset.state=status==='loading'?'load':'error';
 const msg=status==='loading'?tr('Загрузка котировок','Loading quotations','正在加载市场报价'):status==='denied'?tr('Доступ к аналитике недоступен','Analytics access unavailable','无法访问分析'):tr('Не удалось получить подтверждённые котировки','Could not load verified quotations','无法加载已确认的报价');
 C.innerHTML='<div class="hold" role="status"><canvas class="glyph" aria-hidden="true"></canvas><h2>'+esc(msg)+'</h2><p>'+esc(tr('Старые и неподтверждённые значения не показываются.','Stale and unverified values are not substituted.','不使用过期或未确认的报价。'))+'</p>'+(status==='loading'?'':'<button type="button" class="key r" data-market-retry>'+esc(tr('Повторить','Retry','重试'))+'</button>')+'</div>';R.replaceChildren();
}
function render(){
 if(!active()||!model)return;
 D.body.classList.remove('held');D.body.dataset.state='ready';
 const p=product(),avail=source==='Platts';
 const row=k=>{const q=model.products[k],v=q.values,pct=v.length>1&&v[0]!==0?(v.at(-1)/v[0]-1)*100:null,ok=avail&&v.length;
 return '<li><button class="deal" type="button" data-market-product="'+k+'" aria-current="'+(selected===k)+'"><i class="lamp '+(ok?(pct!==null&&pct<0?'er':'ok'):'gr')+'"></i><span>'+esc(names[k])+'<small>'+esc(ok?(dateLabel(q.latest)+(q.historyOnly?' · '+tr('История','Historical','历史'):'')+(pct!==null?' · '+(pct>0?'+':'')+fmt(pct)+'%':'')):no())+'</small></span><b>'+esc(ok?fmt(v.at(-1)):no())+'</b></button></li>'};
 let title=L.querySelector('.head')?.outerHTML||'<h1>'+esc(tr('Аналитика','Analytics','市场分析'))+'</h1>';
 L.innerHTML=title+(L.querySelector('.head .sub')?.textContent?.trim()?'':'<p class="sub">'+esc(amount)+'</p>')+'<ul class="deals">'+keys.map(row).join('')+'</ul><h2 class="cap">'+esc(tr('Источник','Source','来源'))+'</h2><div class="seg">'+['Platts','Argus'].map(s=>'<button type="button" class="key" data-market-source="'+s+'" aria-pressed="'+(source===s)+'">'+s+'</button>').join('')+'</div><p class="sub">'+esc(tr('Дата данных','Data as of','数据日期')+': '+dateLabel(model.latest))+'</p>';
 stopScene(); C.innerHTML=avail?makeGraph():'<div class="hold"><h2>'+esc(no())+'</h2><p>'+esc(tr('Подтверждённые котировки Argus отсутствуют.','No verified Argus quotations are available.','没有已确认的 Argus 报价。'))+'</p><button class="key r" type="button" data-market-source="Platts">Platts</button></div>';
 if(avail&&C.querySelector('.market-3d-scene'))startScene();
 if(!avail){R.innerHTML='<h1>'+esc(no())+'</h1><p class="sub">'+esc(tr('Другой источник не подставляется.','No substitute source is used.','不使用替代来源。'))+'</p>';return;}
 const f=p.forecast,forward=p.forward,v=p.values,clientPrices=scopedClientPrices();
 R.innerHTML='<h1>'+esc(f?f.month:forward?forward.month:tr('Прогноза нет','No forecast','无预测'))+'</h1><p class="sub">'+esc((f?tr('Прогноз рынка','Market outlook','市场预测'):forward?tr('Датированная рыночная котировка','Dated market quotation','有日期的市场报价'):tr('Прогноз рынка','Market outlook','市场预测')))+'</p>'+(f?facts([[tr('Нижняя','Low','低'),fmt(f.low)],[tr('Ожидаем','Base','中'),fmt(f.base)],[tr('Верхняя','High','高'),fmt(f.high)],[tr('Направление','Direction','方向'),f.direction],[tr('Уверенность','Confidence','置信度'),f.confidence]]):forward?facts([[tr('Срочная котировка (forward)','Forward quotation','远期报价'),fmt(forward.value)],[tr('Дата публикации','As of','截至'),dateLabel(forward.asOf)+(forward.historical?' · '+tr('История','Historical','历史'):'')]]):'<p class="sub">'+esc(tr('Нет подтверждённого прогноза по этому продукту.','No verified forecast for this product.','没有该产品的已确认预测。'))+'</p>')+
 '<h2>'+esc(tr('Рыночный индикатор','Market index','市场指标'))+'</h2><p class="sub">'+esc(p.basis||no())+'</p>'+(v.length?facts([[tr('Последнее наблюдение','Last observation','最近观察'),dateLabel(p.latest)],[amount,fmt(v.at(-1))],[tr('Наблюдений','Observations','观察次数'),String(v.length)]]):'')+
 (role==='admin'&&p.rona.length?'<h2>'+esc(tr('Ценовые ориентиры RONA','RONA price references','RONA参考价格'))+'</h2><ul class="rows">'+p.rona.map(([b,n])=>'<li class="ice"><i class="lamp"></i><span>'+esc(b)+'</span><b>'+esc(fmt(n))+'</b></li>').join('')+'</ul>':'')+
 (role==='client'?'<h2>'+esc(tr('Опубликованные цены RONA','Published RONA prices','已发布的 RONA 价格'))+'</h2>'+(clientPrices.length?'<ul class="rows">'+clientPrices.map(([b,n])=>'<li class="ice"><i class="lamp"></i><span>'+esc(b)+'</span><b>'+esc(n)+'</b></li>').join('')+'</ul>':'<p class="sub">'+esc(tr('Нет подтверждённых цен выбранного договора. Рыночный прогноз не заменяет цену.','No verified contract-scoped prices are available. Market outlook is not a contract price.','没有已确认的合同价格。市场预测不能替代合同价格。'))+'</p>'):'')+
 (f?.comment?'<p>'+esc(f.comment)+'</p>':'')+'<p class="sub">'+esc(tr('Рыночный ориентир, не договорная цена и не оферта.','Market reference, not a contract price or offer.','市场参考，不是合同价格或报价。'))+'</p>';
}
/* Source: owner-approved RONA_Ecosystem_design_v2.zip, assets/app.js lines 70–74,
 * 95–96, 107, 329–339, 526–546. Original perspective constants, layer order,
 * easing, glass gradient, glow, forecast fan and mouse yaw retained.
 * Only real observation/forecast inputs and lifecycle adapter replace mock data. */
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
const {sin,cos,PI,min,max,round}=Math,TAU=PI*2,clamp=(v,a=0,b=1)=>min(b,max(a,v)),mix=(a,b,t)=>a+(b-a)*t;
const phone=()=>innerWidth<=900,ease=t=>1-Math.pow(1-clamp(t),3);
let canvas=null,f=null,raf=0,W=0,H=0,zone=null,mouse=null,tip=null,pins=[],pos=[0,1,2,3],tilt=[0,0],born=0,last=0,sceneReady=false;
function bulb(x, y, c, t, r) { const p = calm ? .3 : (t * .55 + r * .1) % 1; f.strokeStyle = `rgba(${c},${(1 - p) * .7})`; f.lineWidth = 1.5; f.beginPath(); f.arc(x, y, r + p * 22, 0, TAU); f.stroke(); const q = f.createRadialGradient(x, y, 0, x, y, r * 4); q.addColorStop(0, `rgba(${c},.55)`); q.addColorStop(1, `rgba(${c},0)`); f.fillStyle = q; f.beginPath(); f.arc(x, y, r * 4, 0, TAU); f.fill(); f.fillStyle = `rgb(${c})`; f.beginPath(); f.arc(x, y, r, 0, TAU); f.fill(); f.fillStyle = 'rgba(255,255,255,.85)'; f.beginPath(); f.arc(x - r * .25, y - r * .3, r * .35, 0, TAU); f.fill(); }
const ICE = '160,208,255', FT = '"Golos Text",Arial,sans-serif', FD = 'Geologica,Arial,sans-serif';
const text = (s, x, y, o = {}) => { f.font = `${window.RONA_WEIGHT ? RONA_WEIGHT(o.w || 500, o.s || 13) : o.w || 500} ${o.s || 13}px ${o.d ? FD : FT}`; f.textAlign = o.a || 'left'; f.textBaseline = o.b || 'middle'; f.fillStyle = o.c || 'rgba(190,208,232,.9)'; f.fillText(s, x, y); f.textAlign = 'left'; };
const poly = (p, fill, line, w = 1) => { f.beginPath(); p.forEach((q, i) => f[i ? 'lineTo' : 'moveTo'](q[0], q[1])); f.closePath(); if (fill) { f.fillStyle = fill; f.fill(); } if (line) { f.strokeStyle = line; f.lineWidth = w; f.stroke(); } };
const trace = (p, col, w) => { f.beginPath(); p.forEach((q, i) => f[i ? 'lineTo' : 'moveTo'](q[0], q[1])); f.strokeStyle = col; f.lineWidth = w; f.stroke(); };
const glow = (p, c, w, a = 1) => { trace(p, `rgba(${c},${.13 * a})`, w * 5); trace(p, `rgba(${c},${.28 * a})`, w * 2.3); trace(p, `rgba(${c},${a})`, w); };
const lens3 = (cx, cy, s, yaw, pit, dist) => (x, y, z) => { const a = x * cos(yaw) + z * sin(yaw), b = z * cos(yaw) - x * sin(yaw), u = y * cos(pit) + b * sin(pit), v = b * cos(pit) - y * sin(pit), k = dist / (dist + v); return [cx + a * s * k, cy - u * s * k, k]; };
const pinAt = (p, x, y) => { const w = p.n.offsetWidth, h = p.n.offsetHeight; p.n.style.transform = `translate(${round(clamp(x, phone() ? 4 : zone.x - 20, (phone() ? W - 4 : zone.x + zone.w + 20) - w))}px,${round(clamp(y, 6, H - h - 6))}px)`; };
const ease2 = dt => calm ? 1 : 1 - Math.exp(-dt * 5);
function makeGraph(){
 if(!keys.some(k=>model.products[k].values.length))return '<div class="hold"><h2>'+esc(no())+'</h2><p>'+esc(tr('Подтверждённых наблюдений нет.','No verified observations.','无已确认观察。'))+'</p></div>';
 return '<div class="market-3d-scene" role="img" aria-label="'+esc(tr('Интерактивный график котировок и прогноза','Interactive quotations and outlook','交互式市场报价与预测'))+'"></div>';
}
function stopScene(){
 sceneReady=false;cancelAnimationFrame(raf);raf=0;canvas?.remove();canvas=null;f=null;
 for(const p of pins)p.n.remove();pins=[];tip?.remove();tip=null;mouse=null;
}
function startScene(){
 const prior=D.getElementById('fx'),holder=D.getElementById('pins');if(!prior||!holder)return;
 canvas=D.createElement('canvas');canvas.id='market-canonical-fx';canvas.setAttribute('aria-hidden','true');prior.after(canvas);f=canvas.getContext('2d');if(!f){stopScene();return;}
 const p=product();if(p.forecast&&p.values.length){const labels=[tr('Нижняя','Low','低'),tr('Ожидаем','Base','中'),tr('Верхняя','High','高')];[p.forecast.low,p.forecast.base,p.forecast.high].forEach((value,i)=>{const n=D.createElement('div');n.className='pin price '+['gr','er','gr'][i]+(i===1?'':' small');n.innerHTML='<b>'+esc(fmt(value))+'</b><span>'+esc(labels[i])+'</span>';holder.append(n);pins.push({n});});}
 tip=D.createElement('div');tip.className='tipc';holder.append(tip);sceneReady=true;born=last=performance.now();raf=requestAnimationFrame(frame);
}
// Global pointer follows the original demo. Pointer events never obstruct native controls.
D.addEventListener('pointermove',ev=>{if(sceneReady&&!phone())mouse=[ev.clientX,ev.clientY];},{passive:true});
D.addEventListener('pointerleave',()=>{mouse=null;tip?.classList.remove('on');},{passive:true});
addEventListener('resize',()=>{if(sceneReady&&calm){cancelAnimationFrame(raf);raf=requestAnimationFrame(frame);}});
function frame(now){
 if(!sceneReady||!active()||!canvas?.isConnected){stopScene();return;}
 if(!calm)raf=requestAnimationFrame(frame);
 if(D.hidden)return;
 const r=canvas.getBoundingClientRect(),m=C.getBoundingClientRect(),dp=min(devicePixelRatio||1,1.5);
 W=round(r.width);H=round(r.height);if(!W||!H)return;
 if(canvas.width!==round(W*dp)||canvas.height!==round(H*dp)){canvas.width=round(W*dp);canvas.height=round(H*dp);}
 zone=phone()?{x:14,y:84,w:W-28,h:H-120}:{x:m.left,y:96,w:m.width,h:m.bottom-96};
 if(zone.w<=0||zone.h<=0)return;
 const dt=clamp((now-last)/1000,0,.1);last=now;const t=calm?0:now/1000,age=calm?9:max(0,now-born)/1000;
 f.setTransform(dp,0,0,dp,0,0);f.clearRect(0,0,W,H);f.lineCap=f.lineJoin='round';draw(t,age,dt);
}
function draw(t,age,dt){
 const k=keys.indexOf(selected), ph=phone(),e=ease2(dt),up=ease(age/1.5),ord=[k,...[0,1,2,3].filter(i=>i!==k)];
 ord.forEach((q,i)=>pos[q]+=(i-pos[q])*e);const tx=mouse&&!ph&&!calm?(mouse[0]/W-.5)*.16:0;tilt[0]+=(tx-tilt[0])*e*.4;
 // Exact owner-approved projection (no CSS rotation or static SVG).
 const s=zone.w*(ph?.42:.455),P3=lens3(zone.x+zone.w*(ph?.46:.49),zone.y+zone.h*(ph?.88:.86),s,-.30+tilt[0],.24,6),hY=ph?.95:1.42,XE=1.06,Z=p=>p*.46;
 const Q4=keys.map(key=>model.products[key]),SER=Q4.map(q=>q.values),F4=Q4.map(q=>q.values.length?q.forecast:null);
 const dates=Q4.flatMap(q=>q.dates.map(d=>Date.parse(d))),first=min(...dates),end=max(...dates),duration=max(86400000,end-first);
 const XT=(i,j)=>first===end?.62:mix(-1.05,.62,(Date.parse(Q4[i].dates[j])-first)/duration);
 const span=i=>{let a=min(...SER[i]),b=max(...SER[i]);if(F4[i]){a=min(a,F4[i].low);b=max(b,F4[i].high);}const m=max(1,(b-a)*.14);return [a-m,b+m];};
 const YV=(i,v)=>{const [a,b]=span(i);return (v-a)/(b-a)*hY*up;};
 for(let i=0;i<=12;i++)trace([P3(mix(-1.6,1.5,i/12),0,-.1),P3(mix(-1.6,1.5,i/12),0,2.4)],'rgba(140,176,226,.12)',1);
 for(let i=0;i<=5;i++)trace([P3(-1.8,0,i*.46),P3(1.7,0,i*.46)],'rgba(140,176,226,.12)',1);
 const day0=[P3(.62,0,-.05),P3(.62,hY*1.06,-.05),P3(.62,hY*1.06,1.5),P3(.62,0,1.5)];poly(day0,'rgba(160,208,255,.055)');
 ord.slice().sort((a,b)=>pos[b]-pos[a]).forEach(i=>{
  const q=Q4[i],len=SER[i].length;if(!len)return;
  const z=Z(pos[i]),o=clamp(1.08-pos[i]*.22,.3,1),sel=i===k,c=sel?'255,82,62':ICE,n=min(len,max(1,round(len*up))),groups=[];let ln=[],start=0;
  const paintGroup=(line,j0,j1)=>{
   if(!line.length)return;
   const a=P3(XT(i,j0),0,z),b=P3(XT(i,j1),0,z),tp=min(...line.map(p=>p[1])),g0=f.createLinearGradient(0,tp,0,max(a[1],b[1]));
   g0.addColorStop(0,`rgba(${c},${sel?.46:.22*o})`);g0.addColorStop(1,`rgba(${c},${sel?.03:.015})`);
   if(sel)poly([a,...line,b],'rgba(7,11,19,.62)');poly([a,...line,b],g0);
   if(sel)glow(line,c,2.8);else trace(line,`rgba(${c},${.75*o})`,1.5);
  };
  for(let j=0;j<n;j++){if(j&&q.segments[j]!==q.segments[j-1]){paintGroup(ln,start,j-1);ln=[];start=j;}ln.push(P3(XT(i,j),YV(i,SER[i][j]),z));}
  paintGroup(ln,start,n-1);
  if(!sel&&!ph&&up>.97){const q=P3(XT(i,len-1),YV(i,SER[i][len-1]),z);text(names[keys[i]],q[0]+9,q[1]-2,{c:`rgba(200,220,246,${.95*o})`});}
  if(sel&&F4[i]&&up>.5){const u=ease((age-.9)/1.1),l=[XT(i,len-1),YV(i,SER[i][len-1])],end=v=>[mix(l[0],XE,u),mix(l[1],YV(i,v),u)],lo=end(F4[i].low),ba=end(F4[i].base),hi=end(F4[i].high),L3=P3(...l,z),g1=f.createLinearGradient(L3[0],0,P3(XE,0,z)[0],0);
   g1.addColorStop(0,'rgba(255,130,96,.62)');g1.addColorStop(1,'rgba(255,130,96,.10)');poly([L3,P3(...hi,z),P3(...lo,z)],g1);for(const v of [lo,hi])trace([L3,P3(...v,z)],'rgba(255,170,146,.75)',1.2);
   f.setLineDash([7,6]);f.lineDashOffset=calm?0:-t*14;trace([L3,P3(...ba,z)],'#fff',2.2);f.setLineDash([]);bulb(L3[0],L3[1],c,t,5);
   if(pins.length>2){const P5=[lo,ba,hi].map(v=>P3(...v,z)),ys=P5.map(p=>p[1]-24),hgt=ph?48:60;ys[0]=max(ys[0],ys[1]+hgt+(ph?0:8));ys[2]=min(ys[2],ys[1]-hgt);pins.forEach((p,j)=>{pinAt(p,P5[j][0]+8,ys[j]);p.n.style.opacity=clamp((age-1.7)/.4);});}
  }else if(sel&&ln.length)bulb(ln.at(-1)[0],ln.at(-1)[1],c,t,5);
 });
 if(SER[k].length){const [lo,hi]=span(k),st=[10,20,25,50,100,200,500,1000].find(v=>(hi-lo)/v<6)||max(1000,round((hi-lo)/5));for(let v=Math.ceil(lo/st)*st;v<hi;v+=st){const p=P3(-1.05,YV(k,v),0),q=P3(.62,YV(k,v),0);trace([p,q],'rgba(200,220,246,.10)',1);if(!ph)text(fmt(v),p[0]-10,p[1],{a:'right'});}}
 // Date labels are actual observed date-domain labels, not the sample dates in the demo.
 const labelDate=d=>new Date(d).toLocaleDateString(window.RONA_LANG?.lang==='en'?'en-US':window.RONA_LANG?.lang==='zh'?'zh-CN':'ru-RU',{day:'numeric',month:'short',timeZone:'UTC'});
 if(first===end){const p=P3(.62,0,0);text(labelDate(first),p[0],p[1]+20,{a:'center'});}else for(let i=0;i<6;i++){const u=(i+.5)/6,p=P3(mix(-1.05,.62,u),0,0);text(labelDate(first+duration*u),p[0],p[1]+20,{a:'center'});}
 const p=P3((.62+XE)/2,0,0);if(F4[k])text(F4[k].month,p[0],p[1]+20,{a:'center',c:'#fff'});
 if(tip&&mouse&&!ph&&SER[k].length){let b=1e9,j=0;for(let i=0;i<SER[k].length;i++){const q=P3(XT(k,i),0,0),r=Math.abs(q[0]-mouse[0]);if(r<b){b=r;j=i;}}
  const z=Z(pos[k]),q=P3(XT(k,j),YV(k,SER[k][j]),z),g0=P3(XT(k,j),0,z),on=b<12&&mouse[1]>zone.y&&mouse[1]<g0[1]+20&&age>1.6&&mouse[0]>zone.x-10;tip.classList.toggle('on',on);
  if(on){trace([q,g0],'rgba(255,255,255,.7)',1.2);f.fillStyle='#fff';f.beginPath();f.arc(q[0],q[1],4.5,0,TAU);f.fill();const h='<b>'+esc(dateLabel(Q4[k].dates[j]))+'</b><p class="p0"><span>'+esc(names[selected])+'</span><b>'+esc(fmt(SER[k][j]))+'</b></p>';if(tip.h!==h)tip.innerHTML=tip.h=h;tip.style.transform=`translate(${round(q[0]-tip.offsetWidth/2)}px,${round(q[1]-84)}px)`;}
 }else tip?.classList.remove('on');
}
async function load(){
 if(!active())return;
 const id=++seq,scope=context();flight?.abort();flight=new AbortController();model=null;renderStatus('loading');
 const headers={accept:'application/json'};
 if(role==='client'){const tab=new URLSearchParams(location.search).get('impSession');if(tab)headers['x-rona-impersonation-tab']=tab;}
 try{
  const path=role==='agent'?'/portal/api/v1/agent/analytics':role==='admin'?'/portal/api/v1/admin/analytics':'/portal/api/v1/client/market-intelligence';
  const r=await fetch(path,{credentials:'same-origin',cache:'no-store',headers,signal:flight.signal});
  if(id!==seq||!active())return;
  if(r.status===401||r.status===403||r.status===409){renderStatus('denied');return;}
  const j=await r.json();if(!r.ok||!j?.ok)throw Error('load');
  const data=j.data;
  if(role==='client'&&(data?.version!=='RONA_CLIENT_MARKET_INTELLIGENCE_V1'||!Array.isArray(data.analytics)||!Array.isArray(data.news)))throw Error('feed');
  if(role==='admin'&&(data?.currentAnalytics?.status!=='PUBLISHED'||data.currentAnalytics.authority_state!=='VERIFIED'||data.currentAnalytics.audience!=='ALL_CLIENTS'))throw Error('feed');
  const next=normalize(role==='client'?data.clientCanonicalAnalytics:data?.canonicalAnalytics);
  if(id!==seq||!active())return;
  if(role==='client'&&context()!==scope){load();return;}
  if(!next)throw Error('projection');
  model=next;render();
 }catch(e){if(id===seq&&active()&&e?.name!=='AbortError')renderStatus('error');}
}
function check(){if(active()&&!wasActive){wasActive=true;load();}else if(!active()&&wasActive){wasActive=false;++seq;flight?.abort();stopScene();model=null;}}
new MutationObserver(check).observe(D.body,{attributes:true,attributeFilter:['data-lens']});
D.addEventListener('click',e=>{if(!active())return;const b=e.target.closest('[data-market-product],[data-market-source],[data-market-retry]');if(!b)return;if(b.hasAttribute('data-market-retry'))load();else if(b.dataset.marketProduct&&keys.includes(b.dataset.marketProduct)){selected=b.dataset.marketProduct;render()}else if(['Platts','Argus'].includes(b.dataset.marketSource)){source=b.dataset.marketSource;render()}});
addEventListener('online',()=>{if(active())load()});
addEventListener('rona:client-context-changed',()=>{if(role==='client'&&active())load()});
addEventListener('rona:client-prices-updated',()=>{if(role==='client'&&active()&&model)render()});
setInterval(()=>{if(active())load()},3600000);
check();
})();
