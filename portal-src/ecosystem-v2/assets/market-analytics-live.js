/* Approved ecosystem-v2 analytics: four animated glass quotation walls, selected
 * series and a separately identified source-authorized forecast. Read-only.
 * No demo observations, price model, source substitution or cross-role requests. */
(()=>{
'use strict';
const D=document,role=D.body.dataset.role;
if(!['admin','client'].includes(role))return;
const $=s=>D.querySelector(s),active=()=>D.body.dataset.lens==='stats';
const L=$('#L'),C=$('#C'),R=$('#R'),tr=(ru,en,zh)=>({en,zh}[window.RONA_LANG?.lang]||ru);
const keys=['AI92','AI95','DT','LPG'];
const names={AI92:'АИ-92',AI95:'АИ-95',DT:tr('ДТ','Diesel','柴油'),LPG:tr('СУГ','LPG','液化石油气')};
const txt=v=>String(v??'').trim();
const esc=v=>txt(v).replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
const number=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v));
const fmt=v=>number(v)?Number(v).toLocaleString(window.RONA_LANG?.lang==='en'?'en-US':window.RONA_LANG?.lang==='zh'?'zh-CN':'ru-RU',{maximumFractionDigits:2}):'—';
const day=v=>{const s=txt(v);return /^\d{2}\.\d{2}\.\d{4}$/.test(s)?s.slice(6)+'-'+s.slice(3,5)+'-'+s.slice(0,2):/^\d{4}-\d{2}-\d{2}$/.test(s)?s:''};
const empty=()=>({dates:[],values:[],basis:'',forecast:null,rona:[],historyOnly:false,latest:'',segments:[]});
let model=null,selected=keys[0],source='Platts',flight=null,seq=0,wasActive=false;
function normalize(base){
 if(base?.version!=='RONA_ADMIN_ANALYTICS_CANONICAL_DAILY_V1'||!base.products)return null;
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
  if(k==='DT'||k==='LPG'){
   const m=p.dailyMonitor;
   okay=okay&&m?.version==='RONA_MARKET_OBSERVED_DAILY_V1'&&m.granularity==='OBSERVATION_DATE'&&m.sourceFamily==='PLATTS'&&m.sourceStatus==='CONFIRMED'&&m.noInterpolation===true&&(role==='client'||m.notMonthlyMaturityCurve===true)&&Number(m.observationCount)===dates.length&&Array.isArray(m.observedDates)&&m.observedDates.length===dates.length&&m.observedDates.every((d,i)=>d===realDates[i]);
  }
  if(okay){o.dates=realDates;o.values=vals.map(Number);o.latest=realDates.at(-1);o.segments=Array.isArray(p.dailyMonitor?.segmentIds)&&p.dailyMonitor.segmentIds.length===vals.length?p.dailyMonitor.segmentIds:vals.map(()=>0);}
  o.basis=txt(p.basis);o.historyOnly=historical;
  const f=p.forecast,m=txt(f?.month);
  if(latest&&/^\d{4}-\d{2}$/.test(m)&&m>=latest.slice(0,7)&&txt(f.sourceRef)&&['low','base','high','forward'].every(k=>number(f[k]))&&Number(f.low)<=Number(f.base)&&Number(f.base)<=Number(f.high)){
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
 if(!active())return;D.body.classList.add('held');D.body.dataset.state=status==='loading'?'load':'error';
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
 C.innerHTML=avail?makeGraph():'<div class="hold"><h2>'+esc(no())+'</h2><p>'+esc(tr('Подтверждённые котировки Argus отсутствуют.','No verified Argus quotations are available.','没有已确认的 Argus 报价。'))+'</p><button class="key r" type="button" data-market-source="Platts">Platts</button></div>';
 if(!avail){R.innerHTML='<h1>'+esc(no())+'</h1><p class="sub">'+esc(tr('Другой источник не подставляется.','No substitute source is used.','不使用替代来源。'))+'</p>';return;}
 const f=p.forecast,v=p.values,clientPrices=scopedClientPrices();
 R.innerHTML='<h1>'+esc(f?f.month:tr('Прогноза нет','No forecast','无预测'))+'</h1><p class="sub">'+esc(tr('Прогноз рынка','Market outlook','市场预测'))+'</p>'+(f?facts([[tr('Нижняя','Low','低'),fmt(f.low)],[tr('Ожидаем','Base','中'),fmt(f.base)],[tr('Верхняя','High','高'),fmt(f.high)],[tr('Направление','Direction','方向'),f.direction],[tr('Уверенность','Confidence','置信度'),f.confidence]]):'<p class="sub">'+esc(tr('Нет подтверждённого прогноза по этому продукту.','No verified forecast for this product.','没有该产品的已确认预测。'))+'</p>')+
 '<h2>'+esc(tr('Рыночный индикатор','Market index','市场指标'))+'</h2><p class="sub">'+esc(p.basis||no())+'</p>'+(v.length?facts([[tr('Последнее наблюдение','Last observation','最近观察'),dateLabel(p.latest)],[amount,fmt(v.at(-1))],[tr('Наблюдений','Observations','观察次数'),String(v.length)]]):'')+
 (role==='admin'&&p.rona.length?'<h2>'+esc(tr('Ценовые ориентиры RONA','RONA price references','RONA参考价格'))+'</h2><ul class="rows">'+p.rona.map(([b,n])=>'<li class="ice"><i class="lamp"></i><span>'+esc(b)+'</span><b>'+esc(fmt(n))+'</b></li>').join('')+'</ul>':'')+
 (role==='client'?'<h2>'+esc(tr('Опубликованные цены RONA','Published RONA prices','已发布的 RONA 价格'))+'</h2>'+(clientPrices.length?'<ul class="rows">'+clientPrices.map(([b,n])=>'<li class="ice"><i class="lamp"></i><span>'+esc(b)+'</span><b>'+esc(n)+'</b></li>').join('')+'</ul>':'<p class="sub">'+esc(tr('Нет подтверждённых цен выбранного договора. Рыночный прогноз не заменяет цену.','No verified contract-scoped prices are available. Market outlook is not a contract price.','没有已确认的合同价格。市场预测不能替代合同价格。'))+'</p>'):'')+
 (f?.comment?'<p>'+esc(f.comment)+'</p>':'')+'<p class="sub">'+esc(tr('Рыночный ориентир, не договорная цена и не оферта.','Market reference, not a contract price or offer.','市场参考，不是合同价格或报价。'))+'</p>';
}
function makeGraph(){
 const values=keys.flatMap(k=>model.products[k].values),p=product(),f=p.forecast;
 if(!values.length)return '<div class="hold"><h2>'+esc(no())+'</h2><p>'+esc(tr('Подтверждённых наблюдений нет.','No verified observations.','无已确认观察。'))+'</p></div>';
 // Shared linear price scale; dates positioned on their actual observation dates.
 if(f&&p.values.length)values.push(f.low,f.base,f.high);
 const dates=keys.flatMap(k=>model.products[k].dates).map(d=>Date.parse(d)),a=Math.min(...dates),b=Math.max(...dates),span=Math.max(86400000,b-a);
 let lo=Math.min(...values),hi=Math.max(...values);const pad=Math.max(1,(hi-lo)*.12);lo-=pad;hi+=pad;
 const X=d=>Number.isFinite(a)?82+(Date.parse(d)-a)/span*375:82,Y=v=>435-(v-lo)/(hi-lo)*340;
 const order=[selected,...keys.filter(k=>k!==selected)];
 const off=z=>[z*34,-z*27],coords=(x,y,z)=>{const [dx,dy]=off(z);return [x+dx,y+dy]};
 const points=arr=>arr.map(([x,y])=>x.toFixed(2)+','+y.toFixed(2)).join(' ');
 const grid=Array.from({length:5},(_,i)=>{const y=435-i*85,num=lo+(hi-lo)*i/4;return '<path d="M75 '+y+' H500 l102 -81" stroke="#9bb9e6" stroke-opacity=".15" fill="none"/><text x="66" y="'+(y+4)+'" text-anchor="end">'+esc(fmt(num))+'</text>'}).join('');
 const walls=order.slice().reverse().map(k=>{const q=model.products[k],z=order.indexOf(k),line=q.dates.map((d,i)=>coords(X(d),Y(q.values[i]),z));if(!line.length)return '';
 const fill=k===selected?'sel':'other',color=k===selected?'#ff6657':'#9ed0ff';
 const groups=[];let group=[];
 line.forEach((point,i)=>{if(i&&q.segments[i]!==q.segments[i-1]){groups.push(group);group=[];}group.push(point);});if(group.length)groups.push(group);
 const [lx,ly]=line.at(-1);
 const surfaces=groups.map(g=>{const base=coords(0,435,z)[1],poly=[[g[0][0],base],...g,[g.at(-1)[0],base]];return '<polygon points="'+points(poly)+'" fill="url(#market-'+fill+')" stroke="'+color+'" stroke-opacity=".2"/><polyline points="'+points(g)+'" stroke="'+color+'" stroke-width="'+(k===selected?3:1.6)+'" fill="none"/>'}).join('');
 return '<g class="market-glass-wall" style="--market-depth:'+z+'">'+surfaces+line.map(([x,y],i)=>'<circle cx="'+x+'" cy="'+y+'" r="'+(k===selected?3.5:2)+'" fill="'+color+'"><title>'+esc(names[k]+' · '+dateLabel(q.dates[i])+' · '+fmt(q.values[i])+' USD/t')+'</title></circle>').join('')+'<text x="'+(lx+9)+'" y="'+(ly-7)+'" fill="'+color+'">'+esc(names[k])+'</text></g>'}).join('');
 const fan=f&&p.values.length?(()=>{
 const sx=X(p.dates.at(-1)),sy=Y(p.values.at(-1)),end=580,ly=Y(f.low),by=Y(f.base),hy=Y(f.high);
 return '<g class="market-glass-wall market-forecast"><polygon points="'+points([[sx,sy],[end,ly],[end,hy]])+'" fill="url(#market-fan)" stroke="#ff9a86" stroke-opacity=".7"/><path d="M'+sx+' '+sy+' L'+end+' '+by+'" stroke="#fff" stroke-dasharray="7 6" stroke-width="2" fill="none"/>'+[[ly,f.low],[by,f.base],[hy,f.high]].map(([y,v],i)=>'<circle cx="'+end+'" cy="'+y+'" r="4" fill="#ffb5a5"><title>'+esc([tr('Нижняя','Low','低'),tr('Ожидаем','Base','中'),tr('Верхняя','High','高')][i]+' '+fmt(v))+'</title></circle>').join('')+'<text x="'+end+'" y="465" text-anchor="middle">'+esc(f.month)+'</text></g>'})():'';
 const dateAxis=Number.isFinite(a)?[a,a+span/2,b].filter((v,i,arr)=>i===0||v>arr[i-1]).map(d=>{const iso=new Date(d).toISOString().slice(0,10);return '<text x="'+X(iso)+'" y="465" text-anchor="middle">'+esc(iso.slice(8)+'.'+iso.slice(5,7))+'</text>'}).join(''):'';
 return '<div class="market-live-plot"><svg viewBox="0 0 690 492" role="img" aria-label="'+esc(tr('Исторические котировки и прогноз','Observed quotations and forecast','历史报价与预测'))+'"><defs><linearGradient id="market-sel" x1="0" y1="0" x2="0" y2="100%"><stop stop-color="#ff6657" stop-opacity=".48"/><stop offset="1" stop-color="#ff6657" stop-opacity=".03"/></linearGradient><linearGradient id="market-other" x1="0" y1="0" x2="0" y2="100%"><stop stop-color="#86c7ff" stop-opacity=".26"/><stop offset="1" stop-color="#86c7ff" stop-opacity=".02"/></linearGradient><linearGradient id="market-fan"><stop stop-color="#ff8566" stop-opacity=".6"/><stop offset="1" stop-color="#ff8566" stop-opacity=".1"/></linearGradient></defs>'+grid+walls+fan+dateAxis+'</svg><p class="sub">'+esc(tr('Линии соединяют только наблюдения; прогнозный диапазон выделен отдельно.','Lines join observations only; forecast range is separate.','曲线仅连接实际观察，预测区间单独标记。'))+'</p></div>';
}
async function load(){
 if(!active())return;
 const id=++seq,scope=context();flight?.abort();flight=new AbortController();model=null;renderStatus('loading');
 const headers={accept:'application/json'};
 if(role==='client'){const tab=new URLSearchParams(location.search).get('impSession');if(tab)headers['x-rona-impersonation-tab']=tab;}
 try{
  const path=role==='admin'?'/portal/api/v1/admin/analytics':'/portal/api/v1/client/market-intelligence';
  const r=await fetch(path,{credentials:'same-origin',cache:'no-store',headers,signal:flight.signal});
  if(id!==seq||!active())return;
  if(r.status===401||r.status===403||r.status===409){renderStatus('denied');return;}
  const j=await r.json();if(!r.ok||!j?.ok)throw Error('load');
  const data=j.data;
  if(role==='client'&&(data?.version!=='RONA_CLIENT_MARKET_INTELLIGENCE_V1'||!Array.isArray(data.analytics)||!Array.isArray(data.news)))throw Error('feed');
  if(role==='admin'&&(data?.currentAnalytics?.status!=='PUBLISHED'||data.currentAnalytics.authority_state!=='VERIFIED'||data.currentAnalytics.audience!=='ALL_CLIENTS'))throw Error('feed');
  const next=normalize(role==='admin'?data.canonicalAnalytics:data.clientCanonicalAnalytics);
  if(id!==seq||!active())return;
  if(role==='client'&&context()!==scope){load();return;}
  if(!next)throw Error('projection');
  model=next;render();
 }catch(e){if(id===seq&&active()&&e?.name!=='AbortError')renderStatus('error');}
}
function check(){if(active()&&!wasActive){wasActive=true;load();}else if(!active()&&wasActive){wasActive=false;++seq;flight?.abort();model=null;}}
new MutationObserver(check).observe(D.body,{attributes:true,attributeFilter:['data-lens']});
D.addEventListener('click',e=>{if(!active())return;const b=e.target.closest('[data-market-product],[data-market-source],[data-market-retry]');if(!b)return;if(b.hasAttribute('data-market-retry'))load();else if(b.dataset.marketProduct&&keys.includes(b.dataset.marketProduct)){selected=b.dataset.marketProduct;render()}else if(['Platts','Argus'].includes(b.dataset.marketSource)){source=b.dataset.marketSource;render()}});
addEventListener('online',()=>{if(active())load()});
addEventListener('rona:client-context-changed',()=>{if(role==='client'&&active())load()});
addEventListener('rona:client-prices-updated',()=>{if(role==='client'&&active()&&model)render()});
setInterval(()=>{if(active())load()},3600000);
check();
})();
