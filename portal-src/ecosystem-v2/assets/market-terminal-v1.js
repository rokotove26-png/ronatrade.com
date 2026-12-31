/* One premium reference monitor for admin/client/agent Prices. Independent of
 * RONA commercial offers; no external browser scripts, mutations or tenant data. */
(()=>{
'use strict';
const D=document,B=D.body,role=B.dataset.role,L=D.getElementById('L');
if(!L||!['admin','client','agent'].includes(role))return;
const schema='RONA_MARKET_TERMINAL_V1',FX=['USD','RUB','EUR','KZT','KGS','UZS','TJS','TMT','BYN','AED','CNY'],MARKETS=['GOLD','BRENT','WTI','GAS'];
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
const el=(tag,cls,s)=>{const e=D.createElement(tag);if(cls)e.className=cls;if(s!==undefined)e.textContent=s;return e;};
const link=(s,url)=>{const a=el('a','rm-source-link',s);a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';return a;};
const srcs={CBU:'https://cbu.uz/en/arkhiv-kursov-valyut/',XAUS:'https://xaus.com/api/',EIA:'https://www.eia.gov/petroleum/prices/'};
const priceUnit={GOLD:'USD/oz',BRENT:'USD/bbl',WTI:'USD/bbl',GAS:'USD/MMBtu'};
let host=null,layout=null,data=null,flight=null,timer=null,queued=false,wasActive=false,lastRead=0,failed=false;
const active=()=>B.dataset.lens==='prices'&&!B.classList.contains('held')&&(role==='admin'||B.dataset.cooperation==='active')&&!!L.querySelector('.market');
const visible=()=>active()&&D.visibilityState==='visible';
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
    if(r?.symbol!==symbol||r.source!==(gold?'XAUS':'EIA')||r.unit!==priceUnit[symbol]||!statuses.includes(r.state))throw Error('MARKET_TERMINAL_COMMODITY');
    if(r.state==='UNAVAILABLE')return {symbol,unit:r.unit,source:r.source,state:r.state,value:null,asOf:null,publishedOn:null,change:null,ageSeconds:null};
    if(!num(r.value)||!(gold?stamp(r.asOf)&&num(r.ageSeconds):date(r.asOf)&&date(r.publishedOn))||!(r.change===null||num(r.change)))throw Error('MARKET_TERMINAL_VALUE');
    return {symbol,unit:r.unit,source:r.source,state:r.state,value:r.value,asOf:r.asOf,publishedOn:r.publishedOn,change:r.change,ageSeconds:r.ageSeconds};
  });
  if(x.fx.state!=='UNAVAILABLE'&&!date(x.fx.asOf))throw Error('MARKET_TERMINAL_DATE');
  return {checkedAt:x.checkedAt,fx:{state:x.fx.state,asOf:date(x.fx.asOf),previousAsOf:date(x.fx.previousAsOf),rows:fx},commodities};
}
const change=v=>el('span','rm-delta '+(num(v)?v>0?'up':v<0?'down':'flat':'flat'),pct(v));
const ageLabel=n=>num(n)?n<60?Math.round(n)+tr('seconds'):n<3600?Math.floor(n/60)+tr('min'):Math.floor(n/3600)+'h':'';
function sourceBar(h,name,state){
  const bar=el('div','rm-subhead');bar.append(el('span','rm-subtitle',name),el('span','rm-substate',state));h.append(bar);
}
function fxNode(i,side){
  const box=el('div','rm-hero'),r=data?.fx.rows[i],pair=i===0?'USD/RUB':'RUB/USD',value=side==='rub'?r?.rub:r?.usd,p=side==='rub'?r?.rubChange:r?.usdChange;
  box.append(el('span','rm-pair',pair),el('b','rm-hero-value',val(value,i===0?4:6)),change(p));return box;
}
function render(){
  if(!host?.isConnected)return;const d=data,fx=d?.fx,spot=d?.commodities[0],fresh=spot?.state==='FRESH_SPOT'&&!failed&&Date.now()-Date.parse(spot.asOf)<=120000,head=el('header','rm-head'),title=el('div','rm-title');
  title.append(el('span','rm-kicker',tr('tag')),el('h2','rm-name',tr('head')));
  const state=el('span','rm-light '+(fresh?'fresh':failed?'offline':'daily'),fresh?'XAU · '+tr('fresh'):spot?.value!=null?'XAU · '+tr('staleSpot'):tr('daily'));
  if(!d)state.textContent=failed?tr('missing'):tr('loading');head.append(title,state);
  const wrap=D.createDocumentFragment();wrap.append(head);
  const hero=el('div','rm-heroes');hero.append(fxNode(0,'rub'),fxNode(1,'usd'));wrap.append(hero,el('div','rm-hero-caption',tr('ref')+' · CBU · '+(fx?.asOf||'—')+(fx?.state==='STALE'?' · '+tr('stale'):'')));
  sourceBar(wrap,tr('energy'),tr('close')+' · '+tr('spot'));
  const markets=el('div','rm-markets');
  for(const symbol of MARKETS){
    const q=d?.commodities.find(v=>v.symbol===symbol),gold=symbol==='GOLD',name=symbol==='GOLD'?tr('gold')+' · XAU':symbol==='GAS'?tr('gas')+' · HH':symbol,card=el('div','rm-market-row'),names=el('div','rm-market-name'),price=el('div','rm-market-price'),meta=el('div','rm-market-meta');
    names.append(el('b','',name),el('small','',gold?'XAUS · '+tr('spot'):'EIA · '+tr('close')));
    price.append(el('b','',val(q?.value,2)),el('small','',priceUnit[symbol]));
    const dateText=q?.asOf?(gold?q.asOf.slice(0,10)+' '+clock(q.asOf):q.asOf):tr('missing');
    meta.append(change(q?.change),el('small',q?.state==='STALE'||failed?'rm-held':'',dateText));
    if(gold&&q?.asOf){const age=Math.max(q.ageSeconds||0,Math.floor((Date.now()-Date.parse(q.asOf))/1000));meta.title=tr('marketUnknown')+' · '+ageLabel(age);meta.append(el('small',!fresh?'rm-held':'',ageLabel(age)+(fresh?'':' · '+tr('stale'))));}
    if(!gold&&q?.publishedOn){meta.title=tr('published')+': '+q.publishedOn+' · '+tr('marketUnknown');meta.append(el('small','',tr('published')+' '+q.publishedOn));}
    if(q?.state==='STALE'&&!gold)meta.append(el('small','rm-held',tr('stale')));
    if(q?.state==='UNAVAILABLE')meta.title=tr('missing');
    card.append(names,price,meta);markets.append(card);
  }
  wrap.append(markets);
  sourceBar(wrap,tr('fx'),tr('ref')+' · CBU');
  const grid=el('table','rm-fx-table');grid.setAttribute('aria-label',tr('ref')+' · '+tr('basis'));const thead=el('thead'),hr=el('tr');
  for(const s of [tr('unit'),'USD','RUB'])hr.append(el('th','',s));thead.append(hr);grid.append(thead);const body=el('tbody');
  for(const code of FX.slice(2)){const row=fx?.rows.find(r=>r.code===code),r=el('tr');r.append(el('th','',code));for(const axis of ['usd','rub']){const c=el('td'),v=el('span','rm-rate',val(row?.[axis])),cv=change(row?.[axis+'Change']);c.append(v,cv);c.title=tr('delta');r.append(c);}body.append(r);}
  grid.append(body);wrap.append(grid);
  const sources=el('footer','rm-foot'),dates=el('div','rm-foot-line',tr('actual')+': '+(fx?.asOf||'—')+(fx?.previousAsOf?' · '+tr('previous')+' '+fx.previousAsOf:'')+(fx?.state==='STALE'?' · '+tr('stale'):''));sources.append(dates);
  const sourceLine=el('div','rm-source-line');sourceLine.append(el('span','',tr('source')+': '),link('CBU',srcs.CBU),el('span','',' · '),link('U.S. EIA',srcs.EIA),el('span','',' · '),link('XAUS',srcs.XAUS));
  sources.append(sourceLine,el('div','rm-disclaimer',tr('marketUnknown')),el('div','rm-disclaimer',tr('notice')),el('div','rm-foot-line',(failed?tr('missing')+' · ':'')+tr('check')+': '+clock(d?.checkedAt)));
  wrap.append(sources);
  if(!d&&failed)host.dataset.status='unavailable';else host.dataset.status=d?'ready':'loading';host.replaceChildren(wrap);
}
function removeStack(){
  if(host?.isConnected)host.remove();
  if(layout?.parentNode===L){while(layout.firstChild)L.insertBefore(layout.firstChild,layout);layout.remove();}
  L.removeAttribute('data-market-terminal-stack');host=layout=null;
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
  if(host?.isConnected&&layout?.isConnected)return;
  // Canonical Prices renderer owns its markup. Relocate existing DOM nodes
  // intact to a glass tile, preserving text and event handlers.
  L.removeAttribute('data-market-terminal-stack');
  layout=el('div','rm-price-tile');const nodes=[...L.childNodes];layout.append(...nodes);
  host=el('section','rm-shell');host.setAttribute('aria-label',tr('head'));
  L.append(layout,host);captureTile();render();
}
function cancel(){if(timer!==null)clearTimeout(timer);timer=null;if(flight){flight.abort();flight=null;}}
function schedule(wait=60000){if(timer!==null)clearTimeout(timer);timer=null;if(!visible())return;timer=setTimeout(()=>{timer=null;void refresh();},wait);}
async function refresh(){
  if(!visible()||flight)return;const ac=new AbortController();flight=ac;
  const timeout=setTimeout(()=>ac.abort(),16000);
  try{
    const r=await fetch('/portal/market-terminal-v1',{method:'GET',credentials:'same-origin',cache:'no-store',signal:ac.signal,headers:{accept:'application/json'}});
    if(!r.ok)throw Error('MARKET_TERMINAL_UNAVAILABLE');
    const v=parse(await r.json());if(flight!==ac||!visible())return;data=v;lastRead=Date.now();failed=false;render();
  }catch{if(flight!==ac||!visible())return;data=null;failed=true;lastRead=Date.now();render();}
  finally{clearTimeout(timeout);if(flight===ac){flight=null;schedule(failed?120000:60000);}}
}
function sync(){
  queued=false;const is=active();mount();
  if(!is||!visible()){cancel();wasActive=false;if(!is){data=null;failed=false;lastRead=0;}return;}
  if(!wasActive){wasActive=true;if(!data||Date.now()-lastRead>60000)void refresh();else schedule(Math.max(1000,60000-(Date.now()-lastRead)));}else if(!flight&&timer===null)schedule();
}
function queue(){if(!queued){queued=true;queueMicrotask(sync);}}
const observer=new MutationObserver(queue);observer.observe(L,{childList:true});
const bodyObserver=new MutationObserver(queue);bodyObserver.observe(B,{attributes:true,attributeFilter:['data-lens','data-state','data-cooperation','class']});
D.addEventListener('visibilitychange',queue);window.addEventListener('pageshow',queue);window.addEventListener('resize',()=>{if(layout?.isConnected&&active())captureTile();},{passive:true});
queue();
})();
