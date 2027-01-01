/* One premium reference monitor for admin/client/agent Prices. Independent of
 * RONA commercial offers; no external browser scripts, mutations or tenant data. */
(()=>{
'use strict';
const D=document,B=D.body,role=B.dataset.role,L=D.getElementById('L'),R=D.getElementById('R');
if(!L||!R||!['admin','client','agent'].includes(role))return;
const schema='RONA_MARKET_TERMINAL_V4',FX=['USD','RUB','EUR','KZT','KGS','UZS','TJS','TMT','BYN','AED','CNY'],MARKETS=['GOLD'];
const text={
 ru:{head:'Биржевой монитор',tag:'МИРОВЫЕ РЫНКИ',check:'Проверено',loading:'Получаем котировки…',missing:'Нет данных',stale:'Устарело',ref:'Официальные курсы',close:'Дневные цены',spot:'Индикативный spot',gold:'Золото',gas:'Природный газ',fx:'ВАЛЮТЫ',energy:'СЫРЬЁ',unit:'1 ед.',usd:'USD',rub:'RUB',delta:'Изм. к предыдущей сопоставимой котировке',source:'Источники',notice:'Справочно · не цены и не условия RONA',marketUnknown:'Статус торгов не предоставлен',previous:'пред.',seconds:'с',min:'мин',day:'д',dayQuote:'Дата наблюдения',published:'Публикация',fresh:'СВЕЖИЙ SPOT',staleSpot:'ПОСЛЕДНИЙ SPOT',daily:'ДНЕВНЫЕ',actual:'Дата',basis:'База ЦБ Узбекистана (UZS)'},
 en:{head:'Market terminal',tag:'GLOBAL MARKETS',check:'Checked',loading:'Loading quotes…',missing:'Unavailable',stale:'Stale',ref:'Official rates',close:'Daily prices',spot:'Indicative spot',gold:'Gold',gas:'Natural gas',fx:'CURRENCIES',energy:'COMMODITIES',unit:'1 unit',usd:'USD',rub:'RUB',delta:'Change vs previous comparable quote',source:'Sources',notice:'Reference only · not RONA offer prices or terms',marketUnknown:'Trading status not provided',previous:'prev.',seconds:'s',min:'min',day:'d',dayQuote:'Observation date',published:'Published',fresh:'FRESH SPOT',staleSpot:'LAST SPOT',daily:'DAILY',actual:'Date',basis:'CBU source base (UZS)'},
 zh:{head:'市场终端',tag:'全球市场',check:'检查于',loading:'获取报价中…',missing:'无数据',stale:'过期',ref:'官方汇率',close:'每日价格',spot:'指示性现货',gold:'黄金',gas:'天然气',fx:'货币',energy:'商品',unit:'1 单位',usd:'USD',rub:'RUB',delta:'较前次可比报价变化',source:'来源',notice:'仅供参考 · 非 RONA 报价或条件',marketUnknown:'未提供交易状态',previous:'前次',seconds:'秒',min:'分',day:'天',dayQuote:'观测日期',published:'发布日期',fresh:'最新现货',staleSpot:'最后现货',daily:'每日',actual:'日期',basis:'乌兹别克央行基准 (UZS)'}
};
const lang=()=>['en','zh'].includes(window.RONA_LANG?.lang)?window.RONA_LANG.lang:'ru',tr=k=>text[lang()][k],locale=()=>lang()==='ru'?'ru-RU':lang()==='zh'?'zh-CN':'en-US';
const num=v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<1e9;
const val=(v,places)=>num(v)?v.toLocaleString(locale(),{maximumFractionDigits:places??(Math.abs(v)>=100?2:Math.abs(v)>=1?4:Math.abs(v)>=.01?5:Math.abs(v)>=.001?6:8)}):'—';
const pct=v=>num(v)?(v>0?'+':'')+v.toLocaleString(locale(),{minimumFractionDigits:2,maximumFractionDigits:2})+'%':'—';
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))?v:null;
const stamp=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(v)&&Number.isFinite(Date.parse(v))?v:null;
const clock=s=>stamp(s)?new Date(s).toLocaleTimeString(locale(),{timeZone:'UTC',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false})+' UTC':'—';
const shortDate=s=>date(s)?s.slice(8,10)+'.'+s.slice(5,7)+'.'+s.slice(2,4):'—';
const noDate=()=>({ru:'дата не указана',en:'date not provided',zh:'日期未提供'})[lang()];
const quoteDate=s=>date(s)?s.slice(8,10)+'.'+s.slice(5,7)+'.'+s.slice(0,4):noDate();
const shortClock=s=>stamp(s)?s.slice(11,16)+' UTC':'—';
const updateShort=()=>({ru:'FRED обн.',en:'FRED upd.',zh:'FRED 更新'})[lang()];
const el=(tag,cls,s)=>{const e=D.createElement(tag);if(cls)e.className=cls;if(s!==undefined)e.textContent=s;return e;};
const link=(s,url)=>{const a=el('a','rm-source-link',s);a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';return a;};
const energySeries={BRENT:'DCOILBRENTEU',WTI:'DCOILWTICO',GAS:'DHHNGSP'},energyApiSeries={BRENT:'RBRTE',WTI:'RWTC',GAS:'RNGWHHD'};
const energySource=q=>q?.source==='EIA_API'?'EIA':'EIA via FRED';
const energyURL=(s,q)=>q?.source==='EIA_API'?({BRENT:'https://www.eia.gov/dnav/pet/hist/RBRTED.htm',WTI:'https://www.eia.gov/dnav/pet/hist/RWTCD.htm',GAS:'https://www.eia.gov/dnav/ng/hist/RNGWHHDD.htm'})[s]:'https://fred.stlouisfed.org/series/'+energySeries[s];
const srcs={CBU:'https://cbu.uz/en/arkhiv-kursov-valyut/',XAUS:'https://xaus.com/api/'};
const priceUnit={GOLD:'USD/oz',BRENT:'USD/bbl',WTI:'USD/bbl',GAS:'USD/MMBtu'};
let host=null,content=null,tapeFrame=null,layout=null,data=null,flight=null,timer=null,queued=false,wasActive=false,lastRead=0,failed=false,errReason='',slide=0,slideTimer=null,hovered=false,focused=false;
const reduce=window.matchMedia('(prefers-reduced-motion: reduce)'),slideNames={ru:['Сырьё','Валюты 1/2','Валюты 2/2'],en:['Commodities','Currencies 1/2','Currencies 2/2'],zh:['商品','货币 1/2','货币 2/2']};
const reasons={ru:{auth:'Сессия истекла · обновите кабинет',authAuthority:'Сервис авторизации недоступен',timeout:'Связь с источником: тайм-аут',network:'Связь с источником недоступна',partial:'Источник не ответил',UPSTREAM_TIMEOUT:'Тайм-аут источника',UPSTREAM_HTTP:'Источник не ответил',UPSTREAM_UNAVAILABLE:'Источник недоступен'},en:{auth:'Session expired · refresh cabinet',authAuthority:'Session authority unavailable',timeout:'Source connection timed out',network:'Source connection unavailable',partial:'Source unavailable',UPSTREAM_TIMEOUT:'Source timed out',UPSTREAM_HTTP:'Source HTTP unavailable',UPSTREAM_UNAVAILABLE:'Source unavailable'},zh:{auth:'会话已过期 · 刷新页面',authAuthority:'会话验证服务不可用',timeout:'来源连接超时',network:'来源连接不可用',partial:'来源不可用',UPSTREAM_TIMEOUT:'来源超时',UPSTREAM_HTTP:'来源不可用',UPSTREAM_UNAVAILABLE:'来源不可用'}};
const reason=k=>reasons[lang()][k]||reasons[lang()].partial;
const active=()=>B.dataset.lens==='prices'&&!B.classList.contains('held')&&(role==='admin'||B.dataset.cooperation==='active')&&!!L.querySelector('.market');
const visible=()=>active()&&D.visibilityState==='visible';
let goldSignal='';function signalGold(){const next=JSON.stringify(window.RONA_MARKET_GOLD_REFERENCE?.()||null);if(next!==goldSignal){goldSignal=next;window.dispatchEvent(new CustomEvent('rona:market-gold-changed'));}}
// Existing parsed gold observation, no additional request or provider feed.
// Ring may reference it only while current; FX and stale/failed observations
// do not create an apparently live market price.
window.RONA_MARKET_GOLD_REFERENCE=()=>{const q=data?.commodities.find(v=>v.symbol==='GOLD'),age=q?.asOf?Date.now()-Date.parse(q.asOf):Infinity;return visible()&&!failed&&q?.state==='FRESH_SPOT'&&num(q.value)&&q.value>0&&age>=0&&age<=120000?Object.freeze({value:q.value,asOf:q.asOf,state:q.state}):null;};
function parse(x){
  if(x?.ok!==true||x.schema!==schema||!stamp(x.checkedAt)||x.fx?.source!=='CBU'||!['DAILY_REFERENCE','STALE','UNAVAILABLE'].includes(x.fx.state)||!Array.isArray(x.fx.rows)||!Array.isArray(x.commodities))throw Error('MARKET_TERMINAL_SHAPE');
  if(x.fx.rows.length!==FX.length||x.commodities.length!==MARKETS.length)throw Error('MARKET_TERMINAL_KEYS');
  const fx=x.fx.rows.map((r,i)=>{
    if(r?.code!==FX[i])throw Error('MARKET_TERMINAL_CURRENCY');
    const valid=v=>v===null||num(v)&&v>0,change=v=>v===null||num(v);
    if(!valid(r.usd)||!valid(r.rub)||!change(r.usdChange)||!change(r.rubChange))throw Error('MARKET_TERMINAL_FX');
    return {code:r.code,usd:r.usd,rub:r.rub,usdChange:r.usdChange,rubChange:r.rubChange};
  });
  const commodities=x.commodities.map((r,i)=>{
    const symbol=MARKETS[i],gold=symbol==='GOLD',statuses=gold?['FRESH_SPOT','STALE','UNAVAILABLE']:['DAILY_CLOSE','STALE','UNAVAILABLE'];
    if(r?.symbol!==symbol||(gold?r.source!=='XAUS':!['FRED_EIA','EIA_API'].includes(r.source)||r.seriesId!==(r.source==='EIA_API'?energyApiSeries[symbol]:energySeries[symbol]))||r.unit!==priceUnit[symbol]||!statuses.includes(r.state))throw Error('MARKET_TERMINAL_COMMODITY');
    if(r.state==='UNAVAILABLE')return {symbol,unit:r.unit,source:r.source,state:r.state,value:null,asOf:null,publishedOn:null,change:null,ageSeconds:null,reason:typeof r.reason==='string'?r.reason:'UPSTREAM_UNAVAILABLE'};
    if(!num(r.value)||!(gold?stamp(r.asOf)&&num(r.ageSeconds):date(r.asOf)&&r.publishedOn===null&&(r.source==='EIA_API'?r.sourceUpdatedOn===null:date(r.sourceUpdatedOn))&&(date(r.previousAsOf)||(r.previousAsOf===null&&r.change===null)))||!(r.change===null||num(r.change)))throw Error('MARKET_TERMINAL_VALUE');
    return {symbol,unit:r.unit,source:r.source,state:r.state,value:r.value,asOf:r.asOf,publishedOn:r.publishedOn,sourceUpdatedOn:gold?null:date(r.sourceUpdatedOn),previousAsOf:gold?null:date(r.previousAsOf),change:r.change,ageSeconds:r.ageSeconds};
  });
  if(x.fx.state!=='UNAVAILABLE'&&!date(x.fx.asOf))throw Error('MARKET_TERMINAL_DATE');
  return {checkedAt:x.checkedAt,fx:{state:x.fx.state,asOf:date(x.fx.asOf),previousAsOf:date(x.fx.previousAsOf),reason:typeof x.fx.reason==='string'?x.fx.reason:'',rows:fx},commodities};
}
const change=v=>el('span','rm-delta '+(num(v)?v>0?'up':v<0?'down':'flat':'flat'),pct(v));
const ageLabel=n=>num(n)?n<60?Math.round(n)+tr('seconds'):n<3600?Math.floor(n/60)+tr('min'):Math.floor(n/3600)+'h':'';
function sourceBar(h,name,state){
  const bar=el('div','rm-subhead');bar.append(el('span','rm-subtitle',name),el('span','rm-substate',state));h.append(bar);
}
const fxChangeTitle=fx=>tr('delta')+(fx?.previousAsOf?' · '+quoteDate(fx.previousAsOf)+' → '+quoteDate(fx.asOf):'');
function fxNode(i,side){
  const box=el('div','rm-hero'),r=data?.fx.rows[i],pair=i===0?'USD/RUB':'RUB/USD',value=side==='rub'?r?.rub:r?.usd,p=side==='rub'?r?.rubChange:r?.usdChange;
  const delta=change(p);delta.title=fxChangeTitle(data?.fx);box.append(el('span','rm-pair',pair),el('b','rm-hero-value',val(value,i===0?4:6)),delta);return box;
}
function toggleSlide(n,manual=false){slide=(n+3)%3;if(manual)resetSlides();render();}
function resetSlides(){if(slideTimer!==null)clearTimeout(slideTimer);slideTimer=null;if(!visible())return;slideTimer=setTimeout(()=>{slideTimer=null;if(!visible())return;const paused=reduce.matches||host?.matches(':hover')||host?.contains(D.activeElement);if(!paused)toggleSlide(slide+1);resetSlides();},15000);}
function render(){
 if(!host?.isConnected)return;
 signalGold();
 const ownFocus=host.contains(D.activeElement)?D.activeElement?.dataset?.marketSlide:null;
 const d=data,fx=d?.fx,spot=d?.commodities[0],fresh=spot?.state==='FRESH_SPOT'&&!failed&&Date.now()-Date.parse(spot.asOf)<=120000,head=el('header','rm-head'),title=el('div','rm-title');
 title.append(el('span','rm-kicker','RONA · '+tr('tag')),el('h2','rm-name',tr('head')));
 const missing=!!d&&(slide===0?spot?.state==='UNAVAILABLE':fx?.state==='UNAVAILABLE');
 const state=el('span','rm-light '+(fresh&&slide===0?'fresh':failed||missing?'offline':'daily'),failed||missing?tr('missing'):!d?tr('loading'):slide===0?(fresh?'XAU · '+tr('fresh'):spot?.value!=null?'XAU · '+tr('staleSpot'):tr('daily')):fx?.state==='UNAVAILABLE'?tr('missing'):'CBU · '+quoteDate(fx?.asOf));
 if(slide!==0){if(date(fx?.asOf))state.classList.add('rm-quote-date');state.title=tr('ref')+' · '+tr('dayQuote')+': '+quoteDate(fx?.asOf)+' · '+({ru:'Время публикации курса не предоставлено',en:'Rate publication time not provided',zh:'汇率发布时间未提供'})[lang()];}
 head.append(title,state);const wrap=D.createDocumentFragment();wrap.append(head);
 const view=el('div','rm-view');view.dataset.slide=String(slide);view.setAttribute('aria-label',slideNames[lang()][slide]);
 if(slide===0){
  const markets=el('div','rm-commodity-grid');
  for(const symbol of ['GOLD']){
   const q=d?.commodities.find(v=>v.symbol===symbol),gold=symbol==='GOLD',card=el('div','rm-market-row'),name=el('div','rm-market-name'),label=gold?'XAU · '+tr('gold'):symbol==='GAS'?'HENRY HUB':symbol,value=el('div','rm-market-price'),meta=el('div','rm-market-meta');
   name.append(el('b','',label),el('small','',gold?'XAUS · '+tr('spot'):energySource(q)+' · '+(symbol==='GAS'?tr('gas'):tr('close'))));
   value.append(el('b','',val(q?.value,2)),el('small','',priceUnit[symbol]));
   meta.append(change(q?.change));
   if(q?.asOf){const dateText=shortDate(q.asOf.slice(0,10));const time=el('small',q?.state==='STALE'?'rm-held':'',dateText);time.title=q.asOf;meta.append(time);if(gold){const age=Math.max(q.ageSeconds||0,Math.floor((Date.now()-Date.parse(q.asOf))/1000));const t=el('small',!fresh?'rm-held':'',shortClock(q.asOf));t.title=q.asOf+' · '+ageLabel(age)+(fresh?'':' · '+tr('stale'));meta.append(t);if(!fresh)meta.append(el('small','rm-held',tr('stale')));}else if(q.sourceUpdatedOn){const p=el('small','',updateShort()+' '+shortDate(q.sourceUpdatedOn));p.title='FRED · '+q.sourceUpdatedOn;meta.append(p);}if(q.state==='STALE'&&!gold)meta.append(el('small','rm-held',tr('stale')));}
   else meta.append(el('small','rm-held',failed?reason(errReason):!d?tr('loading'):reason(q?.reason)));
   card.append(name,value,meta);markets.append(card);
  }
  view.append(markets,el('div','rm-cfd-slot'));
 }else{
  const hero=el('div','rm-heroes');hero.append(fxNode(0,'rub'),fxNode(1,'usd'));view.append(hero);
  const grid=el('table','rm-fx-table');grid.setAttribute('aria-label',tr('ref')+' · '+tr('basis'));const thead=el('thead'),hr=el('tr');for(const label of [tr('unit'),'USD','RUB'])hr.append(el('th','',label));thead.append(hr);grid.append(thead);const body=el('tbody');
  for(const code of (slide===1?FX.slice(2,7):FX.slice(7))){const row=fx?.rows.find(r=>r.code===code),r=el('tr');r.append(el('th','',code));for(const axis of ['usd','rub']){const c=el('td'),v=el('span','rm-rate',val(row?.[axis])),cv=change(row?.[axis+'Change']);c.append(v,cv);c.title=fxChangeTitle(fx);r.append(c);}body.append(r);}grid.append(body);view.append(grid);
  if(!fx||fx.state==='UNAVAILABLE')view.append(el('div','rm-error',failed?reason(errReason):!d?tr('loading'):reason(fx.reason)));
 }
 wrap.append(view);
 const sources=el('footer','rm-foot');const meta=el('div','rm-foot-meta'),sourceLine=el('div','rm-source-line');
 if(slide===0){sourceLine.append(link('XAUS',srcs.XAUS),el('span','',' · '),link('TradingView','https://www.tradingview.com/markets/'));meta.append(el('span','',({ru:'CFD · справочно, не цена RONA',en:'CFDs · reference, not RONA prices',zh:'CFD · 仅供参考，非 RONA 报价'})[lang()]));}
 else{sourceLine.append(link('CBU',srcs.CBU),el('span','',' · '+tr('ref')+(fx?.state==='STALE'?' · '+tr('stale'):'')));if(fx?.previousAsOf)meta.append(el('span','',tr('previous')+' '+quoteDate(fx.previousAsOf)));}
 sourceLine.title=tr('notice');meta.title=(slide===0?tr('delta'):fxChangeTitle(fx))+' · '+tr('check')+': '+clock(d?.checkedAt);sources.append(sourceLine,meta);
 const nav=el('nav','rm-pager');nav.setAttribute('aria-label',tr('head'));for(let i=0;i<3;i++){const btn=el('button','rm-page',slideNames[lang()][i]);btn.type='button';btn.dataset.marketSlide=String(i);btn.setAttribute('aria-pressed',String(i===slide));btn.addEventListener('click',()=>toggleSlide(i,true));nav.append(btn);}
 sources.append(nav);wrap.append(sources);
 if(!d&&failed)host.dataset.status='unavailable';else host.dataset.status=d?'ready':'loading';content.replaceChildren(wrap);tapeFrame.hidden=slide!==0;
 if(ownFocus!=null)host.querySelector('[data-market-slide="'+ownFocus+'"]')?.focus({preventScroll:true});
}
function removeStack(){
  if(host?.isConnected)host.remove();
  if(layout?.parentNode===L){while(layout.firstChild)L.insertBefore(layout.firstChild,layout);layout.remove();}
  L.removeAttribute('data-market-terminal-stack');R.removeAttribute('data-prices-market-host');host=content=tapeFrame=layout=null;hovered=focused=false;slide=0;if(slideTimer!==null)clearTimeout(slideTimer);slideTimer=null;
}
function captureTile(){
  if(!layout)return;
  L.removeAttribute('data-market-terminal-stack');
  const s=getComputedStyle(L);
  for(const p of ['padding','background','borderRadius','boxShadow','backdropFilter','gap','alignItems','justifyContent','border'])layout.style[p]=s[p];
  L.dataset.marketTerminalStack='true';
}
function mount(){
 if(!active()){if(host||L.hasAttribute('data-market-terminal-stack'))removeStack();return;}
 // The genuine provider iframe is persistent across selection / price reflow.
 // Rewrap the new price card DOM only; mount one independently scoped bottom
 // host in the existing R section, without cloning or resetting market data.
 if(!layout?.isConnected){
  L.removeAttribute('data-market-terminal-stack');
  layout=el('div','rm-price-tile');layout.append(...L.childNodes);L.append(layout);captureTile();
 }
 if(host?.isConnected&&host.parentElement===R){R.dataset.pricesMarketHost='true';return;}
 host?.remove();
 host=el('section','rm-shell');host.setAttribute('aria-label',tr('head'));host.addEventListener('pointerenter',()=>{hovered=true;resetSlides();});host.addEventListener('pointerleave',()=>{hovered=false;resetSlides();});host.addEventListener('focusin',()=>{focused=true;resetSlides();});host.addEventListener('focusout',()=>{queueMicrotask(()=>{focused=!!host?.contains(D.activeElement);resetSlides();});});
 content=el('div','rm-render');tapeFrame=el('iframe','rm-cfd-frame');tapeFrame.title='Brent, WTI, natural gas · CFD OANDA — TradingView';tapeFrame.referrerPolicy='no-referrer';tapeFrame.src='/market-cfd-reference/tape';host.append(content,tapeFrame);
 R.dataset.pricesMarketHost='true';R.append(host);render();resetSlides();
}
function cancel(){if(timer!==null)clearTimeout(timer);timer=null;if(flight){flight.abort();flight=null;}if(slideTimer!==null)clearTimeout(slideTimer);slideTimer=null;}
function schedule(wait=60000){if(timer!==null)clearTimeout(timer);timer=null;if(!visible())return;timer=setTimeout(()=>{timer=null;void refresh();},wait);}
async function refresh(){
  if(!visible()||flight)return;const ac=new AbortController();flight=ac;
  const timeout=setTimeout(()=>ac.abort(),15000);
  try{
    const r=await fetch('/portal/market-terminal-v4',{method:'GET',credentials:'same-origin',cache:'no-store',signal:ac.signal,headers:{accept:'application/json'}});
    if(!r.ok){let code=null;try{code=(await r.json())?.code;}catch{}throw Error(r.status===401||r.status===403?'auth':code==='SESSION_UNAVAILABLE'?'authAuthority':'network');}
    const v=parse(await r.json());if(flight!==ac||!visible())return;data=v;lastRead=Date.now();failed=false;errReason='';render();
  }catch(e){if(flight!==ac||!visible())return;data=null;failed=true;errReason=ac.signal.aborted?'timeout':['auth','authAuthority'].includes(e?.message)?e.message:'network';lastRead=Date.now();render();}
  finally{clearTimeout(timeout);if(flight===ac){flight=null;schedule(failed?120000:60000);}}
}
function sync(){
  queued=false;const is=active();mount();
  if(!is||!visible()){cancel();wasActive=false;if(!is){data=null;failed=false;lastRead=0;}signalGold();return;}
  if(!wasActive){wasActive=true;resetSlides();if(!data||Date.now()-lastRead>60000)void refresh();else schedule(Math.max(1000,60000-(Date.now()-lastRead)));}else if(!flight&&timer===null)schedule();
}
function queue(){if(!queued){queued=true;queueMicrotask(sync);}}
const observer=new MutationObserver(queue);observer.observe(L,{childList:true});
const bodyObserver=new MutationObserver(queue);bodyObserver.observe(B,{attributes:true,attributeFilter:['data-lens','data-state','data-cooperation','class']});
reduce.addEventListener?.('change',resetSlides);D.addEventListener('visibilitychange',queue);window.addEventListener('pageshow',queue);window.addEventListener('resize',()=>{if(layout?.isConnected&&active()){captureTile();}},{passive:true});
queue();
})();
