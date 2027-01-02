/* RONA ecosystem v2. Admin-only unpublished formula draft read; other visual modules remain unchanged. */
(()=>{
'use strict';
const D=document, $=s=>D.querySelector(s), calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
const {sin,cos,PI,min,max,sqrt,hypot,round,log,exp}=Math, TAU=PI*2, clamp=(v,a=0,b=1)=>min(b,max(a,v)),mix=(a,b,t)=>a+(b-a)*t;
const {I,NAV,SEC}=window.RONA_ECOSYSTEM_SECTIONS;
const role=D.body.dataset.role, isHeld=()=> 'setup', rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)).join();
const L=$('#L'),C=$('#C'),R=$('#R'),fx=$('#fx'),f=fx.getContext('2d'),phone=()=>innerWidth<=900;
let W=0,H=0,dp=1,lens='home',trail=[],sectionMounted=false;
const routes=role==='admin'?{home:'home',prices:'prices',apps:'applications',deals:'deals',payments:'payments',rail:'monitoring',cash:'accounting',people:'access',bonus:'agent-settlements',radio:'messages',stats:'analytics',news:'market-news'}:role==='client'?{home:'home',prices:'prices',apps:'applications',deals:'deals',payments:'payments',rail:'monitoring',msgs:'messages',stats:'analytics',news:'market-news',firms:'companies'}:{home:'home',people:'clients',prices:'prices',deals:'deals',rail:'monitoring',econ:'economics',reward:'settlements',stats:'analytics',news:'market-news',msgs:'messages',me:'profile'};
const titles=Object.fromEntries(NAV.map(([k,t])=>[k,t]));
if(role==='admin'||role==='agent')titles.home=_t('Операционный центр');
if(role==='agent'){titles.people=_t('Мои клиенты');titles.deals=_t('Заявки и сделки');titles.me=_t('Профиль')}
if(role==='client')titles.firms=_t('Мои компании');
const locale=RONA_LANG.lang;
const words={ru:{ready:'Раздел подготовлен',next:'Подключение данных и операций — следующий этап.',ann:'Объявления: подключение',agent:'Профиль',client:'Компании',event:'События',eventPending:'Подключение событий — следующий этап.'},en:{ready:'Section ready',next:'Data and operations will be connected in the next stage.',ann:'Announcements: setup',agent:'Profile',client:'Companies',event:'Events',eventPending:'Event integration is the next stage.'},zh:{ready:'页面已就绪',next:'下一阶段将接入真实数据和业务操作。',ann:'公告：待接入',agent:'个人资料',client:'公司',event:'动态',eventPending:'下一阶段将接入动态。'}}[locale]||{};
function put(n,h){n.classList.remove('in');n.innerHTML=h;n.scrollTop=0;}
function size(){if(lens==='prices')window.RONA_PRICES_DESIGN_V1?.layout(innerWidth,innerHeight);else ground();const r=fx.getBoundingClientRect();W=round(r.width);H=round(r.height);dp=min(devicePixelRatio||1,1.5);if(fx.width!==round(W*dp)||fx.height!==round(H*dp)){fx.width=round(W*dp);fx.height=round(H*dp);}}
/* Native visual functions from owner-approved archive. */
const bgc = $('#bg'); let cells = [], nets = [], groundKey = '';
function ground() { const w = innerWidth, h = innerHeight, Q = window.RONA_WORLD_DATA, key = w + 'x' + h; if (!Q || key === groundKey) return; groundKey = key; const q = min(devicePixelRatio || 1, 1.5), c = bgc.getContext('2d', { willReadFrequently: true }), st = 9, sx = max(w / 150, h / 88), mer = la => -log(Math.tan(PI / 4 + clamp(la, -78, 82) * PI / 360)) * 180 / PI, y0 = mer(47), at = (lo, la) => [w / 2 + (lo - 62) * sx, h * .47 + (mer(la) - y0) * sx]; bgc.width = round(w * q); bgc.height = round(h * q); c.setTransform(q, 0, 0, q, 0, 0); c.clearRect(0, 0, w, h);
  const nx = Math.ceil(w / st), ny = Math.ceil(h / st), m = D.createElement('canvas'); m.width = nx; m.height = ny; const mc = m.getContext('2d', { willReadFrequently: true }), path = l => { let x = 0, y = 0; for (let i = 0; i < l.length; i += 2) { x += l[i]; y += l[i + 1]; const p = at(x / Q.K, y / Q.K); mc[i ? 'lineTo' : 'moveTo'](p[0] / st, p[1] / st); } mc.closePath(); }; mc.beginPath(); Q.land.forEach(path); mc.fill('evenodd'); const px = mc.getImageData(0, 0, nx, ny).data; cells = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = (i + .5) * st, y = (j + .5) * st; if (px[(j * nx + i) * 4 + 3] > 120) { const v = clamp(.5 + .32 * sin(i * .21 + j * .13) + .28 * sin(i * .07 - j * .19 + 2) + .22 * sin(i * 12.9 + j * 78.2)), s = 1.3 + 1.5 * v; c.fillStyle = `rgba(156,192,240,${.10 + .30 * v})`; c.fillRect(x - s / 2, y - s / 2, s, s); cells.push([x, y, v]); } else if (i % 3 === 0 && j % 3 === 0) { c.fillStyle = 'rgba(150,184,230,.09)'; c.fillRect(x - .5, y - .5, 1, 1); } }
  nets = Q.rails.map(l => l.map(p => at(p[0], p[1]))).map(l => { const d = [0]; for (let i = 1; i < l.length; i++) d.push(d[i - 1] + hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1])); return { l, d, n: d[d.length - 1] }; }).filter(o => o.n > 60); c.lineWidth = 1; c.strokeStyle = 'rgba(170,206,250,.13)'; for (const o of nets) { c.beginPath(); o.l.forEach(p => c.lineTo(p[0], p[1])); c.stroke(); } }
/* quiet life: single points light up, squares of data go along the net at an even pace */
function live(t) { if (phone() || !cells.length) return; const c = rgb(SEC[lens] || '#7fb2ee'); for (let i = 0; i < 54; i++) { const u = calm ? .5 : (t * .11 + i * .618) % 1, q = cells[((i + (calm ? 0 : Math.floor(t * .11 + i * .618) * 13)) * 7919) % cells.length]; f.fillStyle = `rgba(${c},${.75 * sin(u * PI)})`; f.fillRect(q[0] - 2, q[1] - 2, 4, 4); } if (calm || !nets.length) return; for (let i = 0; i < 16; i++) { const o = nets[(i * 5) % nets.length], s = (t * 15 + i * 137) % o.n; let k = 1; while (k < o.d.length - 1 && o.d[k] < s) k++; const u = (s - o.d[k - 1]) / (o.d[k] - o.d[k - 1] || 1), x = mix(o.l[k - 1][0], o.l[k][0], u), y = mix(o.l[k - 1][1], o.l[k][1], u); f.fillStyle = `rgba(${c},.18)`; f.fillRect(x - 5, y - 5, 10, 10); f.fillStyle = 'rgba(255,255,255,.7)'; f.fillRect(x - 1.5, y - 1.5, 3, 3); } }
const SIGN = {}, GN = 60, LOCK = '<rect x="5.500" y="11" width="13" height="9.500" rx="2"/><path d="M8.500 11V8a3.500 3.500 0 0 1 7 0v3"/>';
function signOf(name, body) { if (SIGN[name]) return SIGN[name]; SIGN[name] = []; const im = new Image(); im.onload = () => { const c = D.createElement('canvas'); c.width = c.height = GN; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, GN, GN); const p = x.getImageData(0, 0, GN, GN).data, o = SIGN[name]; for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) { const a = p[(j * GN + i) * 4 + 3]; if (a > 70) o.push([i, j, a / 255, abs9(sin(i * 12.9 + j * 78.2) * 437.5) % 1]); } glyph(calm ? 0 : performance.now() / 1000); }; im.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${GN}" height="${GN}" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.150" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`); return SIGN[name]; }
const abs9 = Math.abs;
function glyph(t) { const c = C.querySelector('.glyph'); if (!c) return; const z = isHeld(), S = c.clientWidth, q = min(devicePixelRatio || 1, 2), px = round(S * q); if (!S) return; if (c.width !== px || c.height !== px) c.width = c.height = px; const x = c.getContext('2d'), u = S / (GN + 12), o = 6 * u, col = rgb(z === 'error' ? '#ffbe54' : z === 'denied' ? '#8fa3c0' : SEC[lens]); x.setTransform(q, 0, 0, q, 0, 0); x.clearRect(0, 0, S, S); const time = calm ? 1.2 : t, scan = (time * .42 % 1) * 1.5 - .25;
  /* the quiet field around */
  for (let j = 0; j < 24; j++) for (let i = 0; i < 24; i++) { const X0 = (i + .5) * S / 24, Y0 = (j + .5) * S / 24, r = hypot(X0 / S - .5, Y0 / S - .5) * 2, a = clamp(1 - r) * .30 * (z === 'load' ? .5 + 1.8 * exp(-(((Y0 / S) - scan) ** 2) * 60) : 1); if (a > .01) { x.fillStyle = `rgba(${col},${a})`; x.fillRect(X0 - .8, Y0 - .8, 1.6, 1.6); } }
  const list = signOf(lens, I[lens]), k = time % 3.4, jolt = z === 'error' && k < .42 ? 1 : 0; for (const [i, j, a, r] of list) { let X0 = o + (i + .5) * u, Y0 = o + (j + .5) * u, v, s = u * .74; const d = hypot(i / GN - .5, j / GN - .5);
    if (z === 'load') { const g = Y0 / S - scan; v = .30 + .80 * exp(-g * g * (g < 0 ? 26 : 190)); } else if (z === 'error') { const cut = i + j * .55 - GN * .80, side = cut > 0 ? 1 : -1; if (abs9(cut) < 2.2) continue; X0 += side * u * 1.1; Y0 += side * u * .9; if (jolt) X0 += sin(Math.floor(j / 5) * 7.7 + Math.floor(time * 14) * 3.1) * u * 2.6; v = .62 + .30 * r - (jolt ? .15 : 0); } else if (z === 'denied') v = .30 + .16 * r; else v = .50 + .22 * r + .55 * exp(-((d - (time * .16 % 1.1)) ** 2) * 90);
    x.fillStyle = `rgba(${col},${clamp(v) * a})`; x.fillRect(X0 - s / 2, Y0 - s / 2, s, s); if (v > .85) { x.fillStyle = `rgba(255,255,255,${(v - .85) * 1.4 * a})`; x.fillRect(X0 - s / 2, Y0 - s / 2, s, s); } }
  if (z === 'denied') { const w = S * .40, X1 = S * .56, Y1 = S * .53, m = w / GN, g = x.createRadialGradient(X1 + w / 2, Y1 + w / 2, 0, X1 + w / 2, Y1 + w / 2, w * .72); g.addColorStop(0, 'rgba(9,15,27,.96)'); g.addColorStop(.72, 'rgba(9,15,27,.90)'); g.addColorStop(1, 'rgba(9,15,27,0)'); x.fillStyle = g; x.fillRect(X1 - w * .25, Y1 - w * .25, w * 1.5, w * 1.5); for (const [i, j, a, r] of signOf('lock', LOCK)) if ((i + j) % 2 === 0) { const v = .74 + .26 * sin(time * 1.6 + r * 5); x.fillStyle = `rgba(255,112,94,${v * a})`; x.fillRect(X1 + i * m - 1.3, Y1 + j * m - 1.3, 2.7, 2.7); } } }
const headline = (t, s, more = '') => `<div class="head"><span class="badge"><svg viewBox="0 0 24 24" aria-hidden="true">${I[lens]}</svg></span><div><h1>${t}</h1><p class="sub">${s}</p></div>${more}</div>`;
/* Owner-approved Demo Prices terminal: exact component classes and transport icon paths.
   Owner-only private drafts and exact owner-confirmed publication; no legacy binding.
   Never import demo offers, prices or generated history. */
const priceIcons={rail:'<rect x="3" y="4" width="40" height="9" rx="4.500"/><path d="M19 4V2h8v2M1 14.500h44"/><circle cx="10" cy="17" r="1.700"/><circle cx="15.500" cy="17" r="1.700"/><circle cx="30.500" cy="17" r="1.700"/><circle cx="36" cy="17" r="1.700"/>',oil:'<rect x="1" y="4" width="30" height="9" rx="1.500"/><path d="M8.500 4v9M16 4v9M23.500 4v9M3 2h26M4 14.500h41M34 14V5h5.500l4 5v4.500"/><circle cx="7" cy="17" r="1.700"/><circle cx="12.500" cy="17" r="1.700"/><circle cx="38.500" cy="17" r="1.700"/>'};
const priceSetup=({ru:'Данные пока не подключены',en:'Data not connected yet',zh:'数据尚未接入'})[locale]||'Данные пока не подключены';
const priceDisabled=label=>'<button class="key" type="button" disabled aria-pressed="false">'+label+'</button>';
const priceKeys=(labels,cls='')=>'<div class="seg '+cls+'">'+labels.map(priceDisabled).join('')+'</div>';
/* ADMIN PRIVATE pricing and explicit owner publication. */
let priceDraftAbort=null,priceDraftGeneration=0;
const priceText=({ru:{loading:'Загрузка черновиков…',empty:'Черновиков пока нет',error:'Не удалось получить черновики',status:'Черновик · не опубликовано',history:'История котировок не подключена',allProducts:'Все продукты',allCountries:'Все страны',route:'Базис / доставка',formula:'Цена USD/т',deadline:'Срок оплаты',bankingDays:'банк. дн.',fixed:'фиксированная цена',payment:'Оплата',period:'Действует',published:'Опубликовано',transport:'Вид отгрузки',rail:'ЖД',road:'Авто',audience:'Видят',owner:'Только владелец',no:'Нет',supplier:'Поставщик',purchase:'Формула закупки',buyer:'Условия оплаты',supplierPay:'Оплата поставщика',unknown:'Условие остатка не указано',shipment:'на дату отгрузки',minimum:'Мин. вагонов',sale:'Формула продажи'},
en:{loading:'Loading drafts…',empty:'No drafts yet',error:'Unable to load drafts',status:'Draft · unpublished',history:'No quotation history connected',allProducts:'All products',allCountries:'All countries',route:'Basis / delivery',formula:'Price USD/t',deadline:'Payment deadline',bankingDays:'banking days',fixed:'fixed price',payment:'Payment',period:'Valid',published:'Published',transport:'Shipment mode',rail:'Rail',road:'Road',audience:'Visible to',owner:'Owner only',no:'No',supplier:'Supplier',purchase:'Purchase formula',buyer:'Payment terms',supplierPay:'Supplier payment',unknown:'Balance trigger not specified',shipment:'on shipment date',minimum:'Min. wagons',sale:'Sale formula'},
zh:{loading:'正在加载草稿…',empty:'暂无草稿',error:'无法加载草稿',status:'草稿 · 未发布',history:'未连接历史报价',allProducts:'所有产品',allCountries:'所有国家',route:'交货条款 / 目的地',formula:'价格 USD/吨',deadline:'付款期限',bankingDays:'银行工作日',fixed:'固定价格',payment:'付款',period:'有效期',published:'已发布',transport:'运输方式',rail:'铁路',road:'公路',audience:'可见范围',owner:'仅所有者',no:'否',supplier:'供应商',purchase:'采购公式',buyer:'付款条件',supplierPay:'供应商付款',unknown:'尾款条件未指定',shipment:'装运日期',minimum:'最少车厢',sale:'销售公式'}})[locale]||{};
let passportModule=null,passportLoad=null,passportSelection=null;
const passportButtonText=({ru:'Скачать паспорт',en:'Download passport',zh:'下载质量证书'})[locale]||'Скачать паспорт';
const passportIdentity=row=>row?JSON.stringify([row.id,row.revision,row.product,row.producer,row.originCountryCode]):null;
function closePricePassport(){passportModule?.closeQualityPassport();passportSelection=null;}
function selectPricePassport(row){
 const identity=passportIdentity(row);if(passportSelection&&passportSelection!==identity)closePricePassport();
 const button=L.querySelector('[data-price-passport]');if(!button)return;button.disabled=!row;
 button.onclick=async()=>{if(role!=='admin'||lens!=='prices'||!row||passportIdentity(priceSelectedRow)!==identity)return;
  passportSelection=identity;
  try{
   passportLoad??=import(new URL('./price-quality-passport.js?v=3655282589bab6f8',location.origin+'/assets/portal-ecosystem-v2/ecosystem-stage.js').href);
   passportModule=await passportLoad;
   if(role!=='admin'||lens!=='prices'||passportSelection!==identity||passportIdentity(priceSelectedRow)!==identity)return;
   passportModule.openQualityPassport({row,locale,isCurrent:()=>role==='admin'&&lens==='prices'&&passportSelection===identity&&passportIdentity(priceSelectedRow)===identity});
  }catch{passportLoad=null;passportSelection=null;button.title=priceText.error;}
 };
}
let publicationModule=null,publicationModuleLoad=null,publicationState=null;
let priceStarted=false,priceStopped=false,priceMarkerReady=false,priceMarkerFlight=null,priceMarkerPending=false,pricePubPending=false,pricePubFlight=null,priceReadError=false,priceVersions={PRICES:0,PRICE_PUBLICATIONS:0};const priceSessionLive=()=>role==='admin'&&priceStarted&&!priceStopped;
function applyPublicationState(state){
 publicationState=state;if(!monitorVisible())return;
 const button=L.querySelector('[data-price-publish]'),status=L.querySelector('[data-price-publication-status]');
 if(button){const settled=priceMarkerReady&&!priceMarkerFlight&&!priceEventPending&&!priceDraftAbort&&!pricePubPending&&!pricePubFlight;button.disabled=!state?.enabled||!settled;const published=settled&&state?.alreadyPublished===true;button.toggleAttribute('data-price-already-published',published);if(published)button.title=state.message;else button.removeAttribute('title');button.onclick=e=>publicationModule?.openPricePublication(e);}
 if(status){status.textContent=state?.alreadyPublished?'':state?.message||'';status.hidden=!!state?.alreadyPublished;}
 const terms=L.querySelector('.terms'),row=priceSelectedRow,selectedPublished=publicationModule?.isPublishedPriceRow(row,state?.publishedRows);
 if(terms&&row){const dd=terms.querySelector('.price-value-publication'),shipment=terms.querySelector('.price-value-shipment'),settled=priceMarkerReady&&!priceMarkerFlight&&!priceEventPending&&!priceDraftAbort&&!pricePubPending&&!pricePubFlight&&!priceReadError;if(dd){dd.textContent=selectedPublished?adminPriceDay(publicationModule.businessDate(state.publishedAt)):priceText.no;dd.classList.toggle('is-published',!!selectedPublished);}if(shipment){const modes=settled&&selectedPublished?publicationModule.publishedShipmentModes(row,state.publishedRows,publicationModule.businessDate(new Date().toISOString())):[];shipment.textContent=modes.map(t=>t==='RAIL'?priceText.rail:priceText.road).join('/')||'—';}}
 const tick=C.querySelector('.tick span');if(tick&&row&&tick.dataset.lpgProducerHeading!=='true')tick.title=priceCountryName(row.originCountryCode)+' · '+row.producer+' · '+(selectedPublished?priceText.published:priceText.status);
 if(calm)frame(performance.now());
}
function invalidatePublication(){publicationModule?.invalidatePricePublication();publicationState=null;applyPublicationState(null);}
async function refreshPublication(items){
 const g=priceDraftGeneration;
 try{
  publicationModuleLoad??=import(new URL('./price-publication.js?v=9e1eb10eca6b36a3',location.origin+'/assets/portal-ecosystem-v2/ecosystem-stage.js').href);
  publicationModule=await publicationModuleLoad;
  if(g!==priceDraftGeneration||!priceSessionLive()||priceEventPending)return;
  await publicationModule.refreshPricePublication(items,{locale,isCurrent:()=>g===priceDraftGeneration&&priceSessionLive()&&!priceEventPending,canOpen:monitorVisible,onState:applyPublicationState,onDenied:()=>stopPriceEvents(true),onPublished:()=>{if(g===priceDraftGeneration&&priceSessionLive())void readPriceVersions();}});
 }catch{publicationModuleLoad=null;if(g===priceDraftGeneration&&priceSessionLive())invalidatePublication();}
}
function cancelPriceDrafts(){closePricePassport();publicationModule?.closePricePublicationDialog();priceMouse=null;}
function priceIndexDisplay(code){return code==='AAWZA00'?'Platts':code;}
function priceIndexDetail(code){return code==='AAWZA00'?'Platts FOB Med (Italy) · Prem Unl 10 ppm':code;}
function pricePremiumText(code,premium){return priceIndexDisplay(code)+(premium.startsWith('-')?' − '+premium.slice(1):' + '+premium);}
function priceSaleText(row){return row.formula?pricePremiumText(row.formula.indexCode,row.formula.salePremium):row.fixedPrice;}
function priceFormulaCell(row){return row.formula?.indexCode==='AAWZA00'?priceIndexDetail(row.formula.indexCode)+priceSaleText(row).slice('Platts'.length)+' USD/t':null;}
// Presentation alias only: exact delivery destination and border stay in the offer.
const priceRouteLabel=(basis,destination)=>basis==='DAP'&&destination==='Фарап — Ходжа-Давлет'?'DAP Фарап':basis+' '+destination;
const buyerPriceSummary=row=>row.buyerPayments.every(p=>p.advancePercent===100&&p.balancePercent===0&&p.balanceTrigger==='PREPAYMENT')?pricePaymentText(row.buyerPayments[0],true,row):({ru:'Опция',en:'Option',zh:'可选'}[locale]||'Опция');
function priceCountryName(code){try{return new Intl.DisplayNames([locale],{type:'region'}).of(code)||code;}catch{return code;}}
function priceNode(tag,text,cls){const node=D.createElement(tag);if(text!=null)node.textContent=text;if(cls)node.className=cls;if(text!=null){node.style.overflowWrap='anywhere';node.style.whiteSpace='normal';}return node;}
const priceDecimal=/^-?(?:0|[1-9][0-9]{0,8})(?:\.[0-9]{1,6})?$/;
function priceDraftShape(row){
 const string=v=>typeof v==='string'&&v.trim().length>0;
 const payment=v=>v&&Number.isInteger(v.advancePercent)&&v.advancePercent>=0&&v.advancePercent<=100&&Number.isInteger(v.balancePercent)&&v.balancePercent>=0&&v.advancePercent+v.balancePercent===100&&(v.balanceTrigger===null||string(v.balanceTrigger));
 if(!row)return false;const p=row.procurement;
 if(p!==undefined&&(!p||Object.keys(p).sort().join('|')!==['basis','deadlineBankingDays','destination','payment','priceUsd','settledPriceRub','settlementDate','sourceReference','supplier'].sort().join('|')||!['supplier','destination','sourceReference'].every(k=>string(p[k]))||!['EXW','FCA','CPT','CIP','DAP','DPU','DDP'].includes(p.basis)||!priceDecimal.test(p.priceUsd)||Number(p.priceUsd)<=0||!(p.settledPriceRub===null&&p.settlementDate===null||typeof p.settledPriceRub==='string'&&priceDecimal.test(p.settledPriceRub)&&Number(p.settledPriceRub)>0&&/^\d{4}-\d{2}-\d{2}$/.test(p.settlementDate))||!payment(p.payment)||p.payment.balanceTrigger===null||!(p.deadlineBankingDays===null||Number.isInteger(p.deadlineBankingDays)&&p.deadlineBankingDays>0)))return false;
 const formula=row.formula;const validPrice=(formula===null?typeof row.fixedPrice==='string'&&priceDecimal.test(row.fixedPrice)&&Number(row.fixedPrice)>0:formula&&row.fixedPrice===null&&string(formula.indexCode)&&typeof formula.purchasePremium==='string'&&priceDecimal.test(formula.purchasePremium)&&typeof formula.salePremium==='string'&&priceDecimal.test(formula.salePremium)&&formula.pricingDateBasis==='SHIPMENT_DATE');
 return row&&row.status==='DRAFT'&&row.revision===1&&string(row.id)&&['product','producer','originCountryCode','destinationCountryCode','destination','basis','validFrom','validTo'].every(k=>string(row[k]))&&['supplier','border'].every(k=>row[k]===null||string(row[k]))&&row.currency==='USD'&&row.unit==='TONNE'&&['RAIL','ROAD'].includes(row.transport)&&(row.transport==='RAIL'?Number.isInteger(row.minimumWagons)&&row.minimumWagons>=1:row.minimumWagons===null)&&validPrice&&Array.isArray(row.buyerPayments)&&row.buyerPayments.length>0&&row.buyerPayments.every(p=>payment(p)&&p.balanceTrigger!==null)&&(row.supplierPayment===null||payment(row.supplierPayment))&&(row.paymentDeadlineBankingDays===null||Number.isInteger(row.paymentDeadlineBankingDays)&&row.paymentDeadlineBankingDays>0);
}
function pricePaymentText(p,detailed=false,row=null){const pct=p.advancePercent+'/'+p.balancePercent; if(!detailed)return pct;if(p.advancePercent===100&&p.balancePercent===0&&p.balanceTrigger==='PREPAYMENT')return locale==='ru'?'100% предоплата':locale==='zh'?'100% 预付款':'100% prepayment';if(p.balanceTrigger==='DAP_DELIVERY'&&row?.basis==='DAP')return pct;const tr=({DAP_DELIVERY:(locale==='ru'?'при поставке ':locale==='zh'?'交付时 ':'on delivery ')+(row?.destination?(/^DAP(?:\s|$)/i.test(row.destination)?row.destination:'DAP '+row.destination):'DAP'),BORDER_CROSSING:locale==='ru'?'при пересечении границы':'border crossing',SHIPMENT_DATE:priceText.shipment,DELIVERY:locale==='ru'?'при поставке':'delivery',DOCUMENTS_RECEIVED:locale==='ru'?'по получении документов':'receipt of documents',PREPAYMENT:locale==='ru'?'предоплата':'prepayment'})[p.balanceTrigger];return pct+' · '+(tr||priceText.unknown);}
function priceDraftStatus(text){const body=L.querySelector('.offers tbody');if(!body)return;const tr=priceNode('tr'),td=priceNode('td'),p=priceNode('p',text,'sub price-unbound');td.colSpan=Math.max(2,L.querySelector('.offers thead tr')?.children.length||2);p.setAttribute('role','status');td.append(p);tr.append(td);body.replaceChildren(tr);const tick=C.querySelector('.tick span');if(tick)tick.textContent=text;}
/* Private admin monitor: real daily assessments only; no generated price history. */
const monitorText=({ru:{formula:'Иллюстративная формула по историческим котировкам · не цены продаж RONA',fixed:'Уровень предложения — не история',missing:'Нет подтверждённых котировок для этого индекса / базиса',empty:'Нет наблюдений в выбранном периоде',change:'К пред. наблюдению',last:'Расчёт на',refresh:'Обновление по событию',unavailable:'Не удалось обновить монитор',noOHLC:'OHLC отсутствует: доступны дневные оценки',level:'Фиксированный уровень',benchmark:'Platts'},
en:{formula:'Illustrative formula on historical quotes · not RONA sales prices',fixed:'Offer level — not history',missing:'No confirmed quotes for this benchmark / basis',empty:'No observations in this period',change:'Change vs previous quote',last:'Calculated on',refresh:'Event-driven refresh',unavailable:'Unable to refresh monitor',noOHLC:'No OHLC: daily assessments only',level:'Fixed level',benchmark:'Platts'},
zh:{formula:'历史报价公式示意 · 非 RONA 历史销售价格',fixed:'当前报价水平 · 非历史价格',missing:'该指数 / 基准无已确认报价',empty:'所选期间无观测',change:'较前次报价变动',last:'计算日期',refresh:'事件驱动更新',unavailable:'无法刷新监测',noOHLC:'无 OHLC：仅日度评估',level:'固定价格',benchmark:'Platts'}})[locale];
let priceMonitorData=null,priceSelectedMonitor=null,priceSelectedRow=null,priceSpan=6,priceChartKind="line",priceCompareMode="land",priceMonitorBorn=0,priceMouse=null,priceEventDebounce=null,priceEventPending=false,priceConnection=null,priceConnectionLoad=null,priceFirstReadTimer=null,priceLastPayload='',priceLastRead=-Infinity,priceSelection={};
const monitorDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'));
const monitorAmount=v=>typeof v==='string'&&/^-?\d+(?:\.\d+)?$/.test(v)&&Number.isFinite(Number(v));
function monitorShape(data){
 if(!data||data.source!=='FORMULA_DRAFT_MONITOR_V1'||!monitorDate(data.asOf)||!Array.isArray(data.items)||!data.items.every(priceDraftShape)||new Set(data.items.map(x=>x.id)).size!==data.items.length||!data.monitors||typeof data.monitors!=='object'||Object.keys(data.monitors).length!==data.items.length)return false;
 return data.items.every(row=>{const m=data.monitors[row.id];if(!m||!Array.isArray(m.points))return false;
  if(row.formula===null)return m.kind==='FIXED_LEVEL'&&m.currentValue===row.fixedPrice&&m.points.length===0;
  if(m.kind==='NO_INDEX')return m.points.length===0;
  return m.kind==='FORMULA_HISTORY'&&m.indexCode===row.formula.indexCode&&m.pricingDateBasis==='SHIPMENT_DATE'&&m.premium===row.formula.salePremium&&m.historicalSales===false&&m.ohlc===false&&m.points.length<=185&&m.points.every((p,i)=>monitorDate(p.date)&&p.date<=data.asOf&&monitorAmount(p.value)&&monitorAmount(p.indexValue)&&(!i||m.points[i-1].date<p.date));
 });
}
function monitorStart(asOf,months){
 const d=new Date(asOf+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-(({1:31,3:92,6:183})[months]-1));return d.toISOString().slice(0,10);
}
function monitorVisible(){return role==='admin'&&lens==='prices'&&!D.hidden;}
// Independent public reference. Existing owner authority read must succeed;
// scope is local generation of that exact authority, never a guessed identity.
const adminLpgScope=()=>priceSessionLive()&&priceMarkerReady?'admin-owner|'+priceDraftGeneration:null;
const adminLpgChart=window.RONA_PUBLISHED_CHART?.create({D,C,fx,f,phone,calm,locale,getWidth:()=>W,getMouse:()=>priceMouse});
const adminLpgReference=window.RONA_LPG_REFERENCE?.create({D,C,autoReference:true,locale,scope:adminLpgScope,getToggle:()=>C.querySelector('[data-lpg-reference-toggle="true"]'),read:async signal=>{const r=await fetch('/portal/admin-authority/prices/lpg-market-reference',{method:'GET',credentials:'same-origin',cache:'no-store',signal,headers:{accept:'application/json'}});if(!r.ok){const e=Error('LPG_REFERENCE_UNAVAILABLE');e.denied=[401,403,404,409].includes(r.status);throw e;}const j=await r.json();if(j?.ok!==true)throw Error('LPG_REFERENCE_INVALID');return {payload:j.data,version:j.referenceVersion};},restore:()=>{if(monitorVisible()&&priceMonitorData)renderPriceDrafts(priceMonitorData.items);},clearNative:()=>nativePriceDecorations(null,null),selectReference:(payload,span,words,kind)=>adminLpgChart?.selectReference(payload,span,words,kind)===true,clearReference:()=>adminLpgChart?.clearReference(),onChange:()=>{if(calm&&monitorVisible())frame(performance.now());},onReference:({fingerprint})=>{const scope=adminLpgScope();if(!scope)return;window.RONA_SECTION_EVENTS?.observe('LPG_REFERENCE_PUBLICATIONS',scope,fingerprint);if(lens==='prices')window.RONA_SECTION_EVENTS?.viewed('prices');},onUnavailable:()=>window.RONA_SECTION_EVENTS?.clear('LPG_REFERENCE_PUBLICATIONS')});
function adminLpgReset(){adminLpgReference?.reset();window.RONA_SECTION_EVENTS?.clear('LPG_REFERENCE_PUBLICATIONS');}
function adminLpgEvent(version){adminLpgReference?.hint(version,{refresh:!D.hidden});}

function paintPriceUnavailable(){if(!monitorVisible())return;renderPriceDrafts([]);priceDraftStatus(monitorText.unavailable);showPriceMonitor(null);}
function stopPriceEvents(denied=false){window.RONA_PRICES_DESIGN_V1?.resetPublication();adminLpgReference?.disconnected();adminLpgReset();window.RONA_SECTION_EVENTS?.clear('ADMIN_PRICE_DRAFTS');window.RONA_SECTION_EVENTS?.clear('ADMIN_PRICE_PUBLICATIONS');priceMarkerPending=false;priceStopped=denied;priceStarted=false;priceMarkerReady=false;priceReadError=false;priceVersions={PRICES:0,PRICE_PUBLICATIONS:0};priceMarkerFlight?.abort();priceMarkerFlight=null;closePricePassport();invalidatePublication();if(priceEventDebounce!==null)clearTimeout(priceEventDebounce);if(priceFirstReadTimer!==null)clearTimeout(priceFirstReadTimer);priceEventDebounce=priceFirstReadTimer=null;priceEventPending=pricePubPending=false;pricePubFlight=null;priceConnection?.stop();priceDraftAbort?.abort();priceDraftAbort=null;priceDraftGeneration++;priceMonitorData=priceSelectedRow=priceSelectedMonitor=null;priceLastPayload='';priceLastRead=-Infinity;priceMouse=null;priceSelection={};if(denied)paintPriceUnavailable();}
function pumpPriceChanges(){if(!monitorVisible()||!priceSessionLive()||!priceMarkerReady||priceMarkerFlight||priceDraftAbort||pricePubFlight||priceEventDebounce!==null)return;if(priceEventPending){priceEventPending=false;void loadPriceDrafts();return;}if(pricePubPending&&priceMonitorData){pricePubPending=false;if(!priceMonitorData.items.length){invalidatePublication();return;}const g=priceDraftGeneration,p=refreshPublication(priceMonitorData.items);pricePubFlight=p;applyPublicationState(publicationState);void p.finally(()=>{if(pricePubFlight===p){pricePubFlight=null;if(g===priceDraftGeneration){applyPublicationState(publicationState);pumpPriceChanges();}}});}}
function schedulePriceChanges(){if(!priceSessionLive()||priceEventDebounce!==null)return;priceEventDebounce=setTimeout(()=>{priceEventDebounce=null;pumpPriceChanges();},150);}
function queuePriceEvent(domain,version){if(!priceSessionLive()||!Object.hasOwn(priceVersions,domain)||!Number.isSafeInteger(version)||version<=priceVersions[domain])return;priceVersions[domain]=version;publicationModule?.closePricePublicationDialog();if(domain==='PRICES'){if(pricePubFlight){pricePubPending=true;invalidatePublication();}priceEventPending=true;}else{pricePubPending=true;invalidatePublication();}applyPublicationState(publicationState);schedulePriceChanges();}
function priceMarkerHint(domain,version){if(domain==='LPG_REFERENCE_PUBLICATIONS'){adminLpgEvent(version);return;}if(!priceSessionLive()||!Object.hasOwn(priceVersions,domain)||!Number.isSafeInteger(version)||version<=priceVersions[domain])return;if(priceMarkerFlight){priceMarkerPending=true;return;}void readPriceVersions();}
function validVersionMarker(d){const row=x=>x&&Object.keys(x).sort().join(',')==='updatedAt,version'&&Number.isSafeInteger(x.version)&&x.version>0&&typeof x.updatedAt==='string'&&Number.isFinite(Date.parse(x.updatedAt));return d&&Object.keys(d).sort().join(',')==='prices,publications,source'&&d.source==='FORMULA_PRICE_VERSIONS_V1'&&row(d.prices)&&row(d.publications);}
async function readPriceVersions(){if(!priceSessionLive()||priceMarkerFlight)return;const g=priceDraftGeneration,ac=new AbortController();priceMarkerFlight=ac;applyPublicationState(publicationState);const wasReady=priceMarkerReady;try{const r=await fetch('/portal/admin-authority/prices/versions',{method:'GET',credentials:'same-origin',cache:'no-store',signal:ac.signal,headers:{accept:'application/json'}});const j=await r.json().catch(()=>null);if(g!==priceDraftGeneration||!priceSessionLive())return;if(r.status===401||r.status===403){stopPriceEvents(true);return;}if(!r.ok||j?.ok!==true||!validVersionMarker(j.data))throw Error('PRICE_VERSIONS_UNAVAILABLE');priceMarkerReady=true;priceReadError=false;if(j.data.prices.version>=priceVersions.PRICES)window.RONA_SECTION_EVENTS?.observe('ADMIN_PRICE_DRAFTS','admin',String(j.data.prices.version));if(j.data.publications.version>=priceVersions.PRICE_PUBLICATIONS)window.RONA_SECTION_EVENTS?.observe('ADMIN_PRICE_PUBLICATIONS','admin',String(j.data.publications.version));queuePriceEvent('PRICES',j.data.prices.version);queuePriceEvent('PRICE_PUBLICATIONS',j.data.publications.version);if(!priceMonitorData)priceEventPending=true;else if(!wasReady&&monitorVisible()&&!priceEventPending)renderPriceDrafts(priceMonitorData.items);applyPublicationState(publicationState);}catch{if(g===priceDraftGeneration&&!ac.signal.aborted&&priceSessionLive()){priceMarkerReady=false;priceReadError=true;publicationModule?.closePricePublicationDialog();applyPublicationState(publicationState);paintPriceUnavailable();}}finally{if(priceMarkerFlight===ac){priceMarkerFlight=null;applyPublicationState(publicationState);pumpPriceChanges();if(priceMarkerPending){priceMarkerPending=false;void readPriceVersions();}}}}
function openPriceMonitor(){if(role!=='admin'||priceStopped)return;const first=!priceStarted;priceStarted=true;if(!first){if(priceReadError){if(!priceMarkerReady)void readPriceVersions();else if(!priceMonitorData&&!priceDraftAbort){priceEventPending=true;pumpPriceChanges();}}pumpPriceChanges();return;}
 if(priceConnection){priceConnection.connect();}else if(!priceConnectionLoad){priceConnectionLoad=import(new URL('./price-monitor-events.js?v=5d091aff3a344787',location.origin+'/assets/portal-ecosystem-v2/ecosystem-stage.js').href).then(({makePriceMonitorEvents})=>{priceConnection=makePriceMonitorEvents({socketFactory:url=>new WebSocket(url),isVisible:priceSessionLive,lpgReference:true,joined:()=>{adminLpgReference?.joined();if(priceFirstReadTimer!==null){clearTimeout(priceFirstReadTimer);priceFirstReadTimer=null;}void readPriceVersions();},changed:priceMarkerHint,disconnected:()=>adminLpgReference?.disconnected()});if(priceSessionLive())priceConnection.connect();}).catch(()=>{if(priceSessionLive())void readPriceVersions();}).finally(()=>{priceConnectionLoad=null;});}
 if(priceFirstReadTimer===null)priceFirstReadTimer=setTimeout(()=>{priceFirstReadTimer=null;if(priceSessionLive()&&!priceMarkerReady)void readPriceVersions();},1200);
}
function pricePoints(){const m=priceSelectedMonitor;return m?.kind==='FORMULA_HISTORY'&&priceMonitorData?m.points.filter(p=>p.date>=monitorStart(priceMonitorData.asOf,priceSpan)):[];}
/* Canonical Demo quoteHead/pins9 structure, fed by the existing private monitor.
 * No generated series, invented comparison peer, historical sale or OHLC. */
const nativeQuoteWords=({ru:{calculated:'Расчёт',fixed:'Фикс.',notSales:'Расчёт, не история продаж RONA',shortNotSales:'Расчёт, не продажи',level:'Фиксированный уровень · не история',shortLevel:'Фикс. уровень',validity:'Период действия',prev:'К пред. котировке',missing:'Нет подтверждённой истории',onDate:'На дату',formula:'Формула',observation:'Расчёт RONA'},
en:{calculated:'Calculated',fixed:'Fixed',notSales:'Illustrative, not RONA sales history',shortNotSales:'Formula, not sales',level:'Fixed offer level · no history',shortLevel:'Fixed level',validity:'Validity period',prev:'Vs previous quote',missing:'No confirmed history',onDate:'As of',formula:'Formula',observation:'RONA calculation'},
zh:{calculated:'计算值',fixed:'固定',notSales:'公式示意 · 非 RONA 历史销售',shortNotSales:'公式 · 非销售',level:'固定报价 · 无历史',shortLevel:'固定价格',validity:'有效期',prev:'较前次报价',missing:'无已确认历史',onDate:'报价日期',formula:'公式',observation:'RONA 计算'}})[locale];
let nativeQuoteWin=0,nativeQuoteLo=0,nativeQuoteHi=0,nativeQuoteLast=0,nativePricePin=null,nativePriceTip=null;
const nativePriceSourceWords=({ru:{countries:'Страны на',bases:'Все базисы:',average:'Среднее за 20 дней'},en:{countries:'Countries at',bases:'All bases:',average:'20-day average'},zh:{countries:'各国，',bases:'所有条件：',average:'20日均线'}}[locale]);
const PRICE_SERIES_COLORS=['255,90,72','160,208,255','223,232,244','190,150,255'];
function adminComparePeers(row,kind){
 if(!row||!priceMonitorData||!['land','base'].includes(kind))return [];
 const selected=priceMonitorData.monitors[row.id];if(!selected||!['FORMULA_HISTORY','FIXED_LEVEL'].includes(selected.kind))return [];
 return priceMonitorData.items.filter(x=>x.id!==row.id&&x.product===row.product&&x.transport===row.transport&&(kind==='land'?x.basis===row.basis&&x.destination===row.destination&&(!priceSelection.country||x.originCountryCode===priceSelection.country):x.originCountryCode===row.originCountryCode&&x.producer===row.producer)).map(x=>({row:x,model:priceMonitorData.monitors[x.id]})).filter(x=>x.model?.kind===selected.kind&&(selected.kind==='FIXED_LEVEL'?x.row.validFrom===row.validFrom&&x.row.validTo===row.validTo:x.model.points.length&&x.model.points.some(p=>p.date>=monitorStart(priceMonitorData.asOf,priceSpan)))).map((x,i)=>({...x,color:PRICE_SERIES_COLORS[(i+1)%PRICE_SERIES_COLORS.length],name:kind==='base'?priceRouteLabel(x.row.basis,x.row.destination):priceCountryName(x.row.originCountryCode)+', '+x.row.producer}));
}
let nativeComparePins=[];
function clearComparePins(){for(const p of nativeComparePins)p.remove();nativeComparePins=[];}
function nativePriceDecorations(row,value){
 const box=$('#pins');if(!box)return;
 if(!row||!value){clearComparePins();nativePricePin?.remove();nativePriceTip?.remove();nativePricePin=nativePriceTip=null;return;}
 if(!nativePricePin?.isConnected){nativePricePin=D.createElement('div');nativePricePin.className='pin price p0 sel';nativePricePin.dataset.pricePin='true';box.append(nativePricePin);}
 const b=D.createElement('b'),span=D.createElement('span');b.textContent=value;span.textContent=priceCountryName(row.originCountryCode);nativePricePin.replaceChildren(b,span);nativePricePin.title=row.producer;
 if(!nativePriceTip?.isConnected){nativePriceTip=D.createElement('div');nativePriceTip.className='tipc';nativePriceTip.dataset.priceTip='true';box.append(nativePriceTip);}
 nativePriceTip.classList.remove('on');
}
function adminPriceDay(value){return locale==='ru'&&monitorDate(value)?value.slice(8,10)+'.'+value.slice(5,7)+'.'+value.slice(0,4):value;}
function adminPricePeriod(from,to){
 if(window.RONA_PRICES_DESIGN_V1?.validityMonth)return window.RONA_PRICES_DESIGN_V1.validityMonth(locale,from,to)??(adminPriceDay(from)+' — '+adminPriceDay(to));
 if(!monitorDate(from)||!monitorDate(to)||from>=to||from.slice(0,7)!==to.slice(0,7))return adminPriceDay(from)+' — '+adminPriceDay(to);
 const value=new Intl.DateTimeFormat(({ru:'ru-RU',en:'en-GB',zh:'zh-CN'})[locale]||'ru-RU',{year:'numeric',month:'long',timeZone:'UTC'}).format(new Date(from+'T00:00:00Z')).replace(/\u00a0/g,' ');
 return value.charAt(0).toUpperCase()+value.slice(1);
}

function nativeDateLabel(date){const d=new Date(date+'T00:00:00Z');return String(d.getUTCDate()).padStart(2,'0')+'.'+String(d.getUTCMonth()+1).padStart(2,'0');}
function showPriceMonitor(row){
 const next=row&&priceMonitorData?.monitors[row.id],changed=priceSelectedRow?.id!==row?.id||JSON.stringify(priceSelectedMonitor)!==JSON.stringify(next||null);
 if(changed){clearComparePins();priceMonitorBorn=performance.now();nativeQuoteWin=nativeQuoteLo=nativeQuoteHi=0;}
 priceSelectedRow=row;priceSelectedMonitor=next||null;selectPricePassport(row);
 const m=priceSelectedMonitor,points=pricePoints(),quote=points.at(-1),history=m?.kind==='FORMULA_HISTORY',fixed=m?.kind==='FIXED_LEVEL';if(fixed)priceChartKind='line';if(!adminComparePeers(row,priceCompareMode).length&&priceCompareMode==='base')priceCompareMode='land';
 const h=C.querySelector('.thead'),tick=h?.querySelector('.tick span'),last=h?.querySelector('.last'),dds=h?.querySelectorAll('dl dd'),spanButtons=h?.querySelectorAll('.seg button'),cmp=C.querySelector('.cmp'),plot=C.querySelector('.plot');
 if(!h||!last||!plot)return;
 const name=h.querySelector('.tick h2');if(name)name.textContent=row?.product||titles.prices;const labels=h.querySelectorAll('dl dt');if(labels.length>=2){labels[0].textContent=_t('Ниже всего');labels[1].textContent=_t('Выше всего');}
 h.querySelector('.price-producer-continuation')?.remove();if(tick&&row){const company=priceCountryName(row.originCountryCode)+', '+row.producer;if(!window.RONA_PRICES_DESIGN_V1?.setProducerHeading(h,priceCountryName(row.originCountryCode),row.producer))tick.textContent=company;tick.title=company+' · '+priceText.status;}
 const value=history?quote?.value:fixed?m.currentValue:null,b=D.createElement('b');b.textContent=value||'—';
 let detail='';
 const em=D.createElement(fixed?'u':'em');if(history&&quote&&points.length>=2&&Number(points[0].value)!==0){const p=(Number(quote.value)/Number(points[0].value)-1)*100;em.className=p>=0?'ok':'er';detail=(p>=0?'▲ ':'▼ ')+Math.abs(p).toLocaleString(locale,{minimumFractionDigits:1,maximumFractionDigits:1})+'%';}
 else if(fixed)detail=nativeQuoteWords.fixed;
 else if(history&&quote)detail=nativeQuoteWords.calculated;
 em.textContent=detail;
 last.title=history&&quote?monitorText.formula+' · '+quote.date+' · '+pricePremiumText(m.indexCode,m.premium):fixed?monitorText.fixed+' · '+row.validFrom+' — '+row.validTo:monitorText.missing;
 last.replaceChildren(b,...(detail?[em]:[]));
 if(dds?.length>=2){const sorted=points.slice().sort((a,b)=>Number(a.value)-Number(b.value));dds[0].textContent=sorted[0]?.value||'—';dds[1].textContent=sorted.at(-1)?.value||'—';}
 spanButtons?.forEach((button,i)=>{const span=[1,3,6][i];button.removeAttribute('title');button.disabled=!history||!m.points.length;button.setAttribute('aria-pressed',String(history&&span===priceSpan));button.onclick=()=>{priceSpan=span;priceMonitorBorn=performance.now()-400;showPriceMonitor(priceSelectedRow);};});
 if(cmp){const comparison=cmp.querySelectorAll('.seg:first-child button'),canLand=adminComparePeers(row,'land').length>0,canBase=adminComparePeers(row,'base').length>0;
  if(row&&comparison[0]){const v=comparison[0];v.textContent=(history?nativePriceSourceWords.countries+' ':'')+priceRouteLabel(row.basis,row.destination);v.title=row.basis+' '+row.destination;v.disabled=!(history&&m.points.length||fixed);v.setAttribute('aria-pressed',String(priceCompareMode==='land'));v.onclick=()=>{priceCompareMode='land';priceMonitorBorn=performance.now();nativeQuoteLo=nativeQuoteHi=0;showPriceMonitor(priceSelectedRow);};}
  if(row&&comparison[1]){const v=comparison[1];v.textContent=history?nativePriceSourceWords.bases+' '+priceCountryName(row.originCountryCode):fixed?nativeQuoteWords.shortLevel:nativeQuoteWords.missing;v.title=history?monitorText.formula:fixed?monitorText.fixed:monitorText.missing;v.disabled=!history||!canBase;v.setAttribute('aria-pressed',String(history&&priceCompareMode==='base'));v.onclick=()=>{if(canBase){priceCompareMode='base';priceMonitorBorn=performance.now();nativeQuoteLo=nativeQuoteHi=0;showPriceMonitor(priceSelectedRow);}};}
  const avg=cmp.querySelector('.avg'),ma=history&&window.RONA_PRICE_OBSERVATION_SERIES_V1?.movingAverage20(m.points).some(p=>p.date>=monitorStart(priceMonitorData.asOf,priceSpan));if(avg){avg.textContent=history?nativePriceSourceWords.average:fixed?nativeQuoteWords.level:nativeQuoteWords.missing;avg.hidden=!row||history&&!ma;avg.style.display=avg.hidden?'none':'';avg.dataset.priceFixed=String(!!fixed);avg.title=history?monitorText.formula:'';}
  const modes=cmp.querySelectorAll('.seg:last-child button');modes.forEach((v,i)=>{const kind=i===0?'bars':'line';v.disabled=i===0?!history||!m.points.length:!(fixed||(history&&m.points.length));v.setAttribute('aria-pressed',String(kind===priceChartKind&&(fixed||history)));v.title=i===0?(locale==='ru'?'Свечи из датированных расчётных значений, не биржевые сделки':locale==='zh'?'基于日期计算值的蜡烛图，非交易所成交':'Candles from dated calculated values, not exchange trades'):'';v.onclick=()=>{if(!v.disabled){priceChartKind=kind;priceMonitorBorn=performance.now()-400;showPriceMonitor(priceSelectedRow);}};});
 }
 plot.setAttribute('aria-label',history?monitorText.formula+(quote?' · '+quote.date+' · '+quote.value:' · '+monitorText.empty):fixed?monitorText.fixed+' · '+m.currentValue+' · '+row.validFrom+' — '+row.validTo:monitorText.missing);
 nativePriceDecorations(row,value);adminLpgReference?.attach(row);window.RONA_PRICES_DESIGN_V1?.roll(C.querySelector(".last"));
 if(calm)frame(performance.now());
}

// The session subscription stays active while the document is hidden. A
// verified pending revision must be consumed when this same section resumes.
// Both visibility and focus can fire, but the pump owns single-flight reads.
function resumePriceChanges(){if(!monitorVisible()||!priceSessionLive())return;if(priceReadError){paintPriceUnavailable();openPriceMonitor();return;}pumpPriceChanges();}
D.addEventListener('visibilitychange',()=>{if(role!=='admin')return;if(D.hidden){adminLpgReference?.leave();adminLpgReference?.invalidate({refresh:false});if(lens==='prices'){closePricePassport();publicationModule?.closePricePublicationDialog();}return;}adminLpgReference?.resume();if(lens!=='prices')return;if(priceMarkerReady&&priceMonitorData&&!priceEventPending&&!priceDraftAbort&&!priceReadError){renderPriceDrafts(priceMonitorData.items);applyPublicationState(publicationState);}resumePriceChanges();});
window.addEventListener('focus',resumePriceChanges);
window.addEventListener('pagehide',()=>{if(role==='admin')stopPriceEvents();});
window.addEventListener('pageshow',e=>{if(role!=='admin'||!e.persisted)return;if(lens==='prices')adminPricesVisual();
 // Cash deliberately disposes the financial snapshot at pagehide. A BFCache restore of
 // this same live Admin route must make a fresh guarded read, not redraw stale values.
 else if(lens==='cash'&&!gone&&D.body.dataset.role==='admin'&&!window.RONA_CASH_PORTAL_V1?.active)mountCashSection();});
window.addEventListener('rona:formula-price-changed',()=>{if(priceSessionLive())void readPriceVersions();});
window.addEventListener('pointermove',e=>{if(!monitorVisible())return;const r=fx.getBoundingClientRect();priceMouse=[e.clientX-r.left,e.clientY-r.top];if(calm)frame(performance.now());},{passive:true});
window.addEventListener('pointerleave',()=>{priceMouse=null;if(calm&&monitorVisible())frame(performance.now());},{passive:true});

function renderPriceDrafts(items){
 const goods=L.querySelector('.goods'),lands=L.querySelector('.lands'),through=L.querySelector('.via'),body=L.querySelector('.offers tbody'),terms=L.querySelector('.terms');
 if(!goods||!lands||!through||!body||!terms)return;
 const header=L.querySelector('.offers thead tr');
 const transportButtons=Array.from(through.querySelectorAll('button')),available=['RAIL','ROAD'].filter(mode=>items.some(row=>row.transport===mode));
 let mode=available.includes(priceSelection.mode)?priceSelection.mode:available[0]||null,product=priceSelection.product||null,country=priceSelection.country||null,selected=priceSelection.selected||null;
 const tick=C.querySelector('.tick span'),tickName=C.querySelector('.tick h2'),last=C.querySelector('.last b');
 const details=row=>{
  const data=row?[[priceText.period,adminPricePeriod(row.validFrom,row.validTo)],[priceText.published,priceText.no],[priceText.transport,'—'],[priceText.buyer,buyerPriceSummary(row)]]:[[priceText.period,'—'],[priceText.published,priceText.no],[priceText.transport,'—']];
  const tone=k=>k===priceText.period?'period':k===priceText.published?'publication':k===priceText.transport?'shipment':k===priceText.audience?'audience':k===priceText.buyer?'payment':k===priceText.deadline?'deadline':'quantity';
  terms.replaceChildren(...data.flatMap(([k,v])=>[priceNode('dt',k),priceNode('dd',v,'price-value price-value-'+tone(k))]));
  if(row){const payment=terms.querySelector('.price-value-payment');if(payment)payment.title=row.buyerPayments.map(p=>pricePaymentText(p,true,row)).join(locale==='ru'?' и ':locale==='zh'?'、':' and ');}
  const privateDetails=L.querySelector('[data-price-internal]'),privateTerms=privateDetails?.querySelector('dl');
  if(privateDetails&&privateTerms){
   const label={ru:{cost:'Цена закупки',basis:'Базис закупки',deadline:'Срок оплаты',reference:'Источник'},en:{cost:'Purchase price',basis:'Purchase basis',deadline:'Payment deadline',reference:'Source'},zh:{cost:'采购价格',basis:'采购交货条件',deadline:'付款期限',reference:'来源'}}[locale];
   const p=row?.procurement;
   const source=p?{supplier:p.supplier,basis:p.basis,destination:p.destination,price:p.priceUsd+' USD/t'+(p.settledPriceRub?' · '+p.settledPriceRub+' RUB/t ('+p.settlementDate+')':''),payment:p.payment,deadline:p.deadlineBankingDays,reference:p.sourceReference}:row?{supplier:row.supplier,basis:row.basis,destination:row.destination,price:row.formula?pricePremiumText(row.formula.indexCode,row.formula.purchasePremium)+' USD/t · '+priceText.shipment:null,payment:row.supplierPayment,deadline:null,reference:row.sourceReference}:null;
   const privateData=source?[...(source.supplier?[[priceText.supplier,source.supplier]]:[]),...(source.price?[[label.cost,source.price]]:[]),...(source.basis&&source.destination&&(source.supplier||source.price||source.payment)?[[label.basis,source.basis+' '+source.destination.replace(new RegExp('^'+source.basis+'\\s+','i'),'')]]:[]),...(source.payment?[[priceText.supplierPay,pricePaymentText(source.payment,true,source)]]:[]),...(source.deadline?[[label.deadline,String(source.deadline)+' '+priceText.bankingDays]]:[])]:[];
   privateDetails.title=source?.reference||'';privateDetails.open=false;privateDetails.hidden=!privateData.length;privateTerms.replaceChildren(...privateData.flatMap(([k,v])=>[priceNode('dt',k),priceNode('dd',v)]));}


  if(tickName)tickName.textContent=row?.product||titles.prices;
  if(tick)tick.textContent=row?priceCountryName(row.originCountryCode)+' · '+row.producer+' · '+priceText.status:priceText.empty;
  showPriceMonitor(row);applyPublicationState(publicationState);
 };
 const filters=(node,list,active,all,choose,label)=>{node.replaceChildren(...(all===null?list:[null,...list]).map(v=>{const b=priceNode('button',v===null?all:label(v),'key');b.type='button';b.disabled=!list.length;b.setAttribute('aria-pressed',String(v===active));b.onclick=()=>choose(v);return b;}));};
 const routeKey=r=>r.basis+' '+r.destination;
 const display=()=>{
  const modeRows=items.filter(x=>x.transport===mode);
  const products=[...new Set(modeRows.map(x=>x.product))];
  if(!products.includes(product))product=products[0]||null;
  const byProduct=modeRows.filter(x=>x.product===product),countries=[...new Set(byProduct.map(x=>x.originCountryCode))];
  if(country!==null&&!countries.includes(country))country=null;
  filters(goods,products,product,null,v=>{product=v;country=null;display()},v=>v);
  filters(lands,countries,country,priceText.allCountries,v=>{country=v;display()},priceCountryName);
  const rows=byProduct.filter(x=>country===null||x.originCountryCode===country);
  if(!rows.some(x=>x.id===selected))selected=rows[0]?.id||null;
  const routes=[...new Set(rows.map(routeKey))];L.querySelector('.offers')?.setAttribute('data-bases',String(routes.length));
  const selectedOffer=rows.find(x=>x.id===selected);
  header.replaceChildren(priceNode('th',_t("Откуда")),...routes.map(route=>{const routeRow=rows.find(x=>routeKey(x)===route);const th=priceNode('th',routeRow?priceRouteLabel(routeRow.basis,routeRow.destination):'—');th.classList.toggle('on',!!selectedOffer&&route===routeKey(selectedOffer));return th;}));
  // Original matrix groups country/manufacturer into a row. Distinct offers at
  // an identical basis remain separate rows; values and identities are unchanged.
  const groups=[];for(const row of rows){const key=JSON.stringify([row.originCountryCode,row.producer]),route=routeKey(row);let g=groups.find(q=>q.key===key&&!q.cells.has(route));if(!g){g={key,row,cells:new Map()};groups.push(g);}g.cells.set(route,row);}
  const micros=v=>Math.round(Number(v)*1e6),comparisonKey=x=>JSON.stringify([routeKey(x),x.destinationCountryCode,x.border,x.currency,x.unit,x.validFrom,x.validTo]);const minima=new Map();for(const x of rows){if(x.formula!==null)continue;const key=comparisonKey(x),v=micros(x.fixedPrice),prev=minima.get(key);minima.set(key,{value:Math.min(v,prev?.value??v),count:(prev?.count??0)+1});}
  body.replaceChildren(...groups.map((g,i)=>{
   const tr=priceNode('tr'),th=priceNode('th'),active=[...g.cells.values()].some(x=>x.id===selected);
   tr.classList.toggle('on',active);tr.style.setProperty('--l',active?(selectedOffer?.formula?'#ff5a48':'#ffce82'):'rgb('+PRICE_SERIES_COLORS[(i+1)%PRICE_SERIES_COLORS.length]+')');th.scope='row';th.append(priceNode('b',priceCountryName(g.row.originCountryCode)),priceNode('small',g.row.producer));
   tr.append(th,...routes.map(route=>{const td=priceNode('td'),row=g.cells.get(route);if(row){const b=priceNode('button');b.type='button';b.dataset.priceOfferId=row.id;b.setAttribute('aria-pressed',String(row.id===selected));if(row.formula?.indexCode==='AAWZA00'){b.title=priceFormulaCell(row);b.setAttribute('aria-label',b.title);}const comparable=row.formula===null?minima.get(comparisonKey(row)):null,delta=comparable?.count>1?micros(row.fixedPrice)-comparable.value:null;const note=routes.length>1&&delta!==null?(delta===0?_t('минимум'):'+'+String(delta/1e6)):'USD/t'+(row.formula?' · '+priceText.shipment:'');b.classList.toggle('low',delta===0);b.append(priceNode('span',priceFormulaCell(row)??priceSaleText(row)),priceNode('small',note));b.style.whiteSpace='normal';b.style.overflowWrap='anywhere';b.onclick=()=>{selected=row.id;display();};td.append(b);}else td.append(priceNode('span','—','no'));return td;}));return tr;
  }));
  priceSelection={mode,product,country,selected};details(rows.find(x=>x.id===selected)||null);
  if(!rows.length)priceDraftStatus(priceText.empty);
 };
 transportButtons.forEach((b,i)=>{const v=['RAIL','ROAD'][i];b.disabled=!available.includes(v);b.setAttribute('aria-pressed',String(v===mode));b.onclick=()=>{mode=v;product=null;country=null;transportButtons.forEach((x,j)=>x.setAttribute('aria-pressed',String(['RAIL','ROAD'][j]===mode)));display();};});
 display();
}
async function loadPriceDrafts(){if(!priceSessionLive()||!priceMarkerReady||priceDraftAbort)return;const generation=priceDraftGeneration,controller=new AbortController();priceDraftAbort=controller;applyPublicationState(publicationState);if(!priceLastPayload&&monitorVisible())priceDraftStatus(priceText.loading);
 try{const response=await fetch('/portal/admin-authority/prices/formula-monitor',{method:'GET',credentials:'same-origin',cache:'no-store',signal:controller.signal,headers:{accept:'application/json'}});const result=await response.json().catch(()=>null);if(generation!==priceDraftGeneration||!priceSessionLive())return;if(response.status===401||response.status===403){stopPriceEvents(true);return;}if(!response.ok||result?.ok!==true||!monitorShape(result.data))throw Error('FORMULA_PRICE_MONITOR_UNAVAILABLE');if(priceEventPending||!priceMarkerReady)return;priceReadError=false;const fingerprint=JSON.stringify(result.data),itemsChanged=!priceMonitorData||JSON.stringify(priceMonitorData.items)!==JSON.stringify(result.data.items);if(fingerprint!==priceLastPayload){priceLastPayload=fingerprint;priceMonitorData=result.data;if(monitorVisible())renderPriceDrafts(result.data.items);}if(itemsChanged){pricePubPending=true;invalidatePublication();}}
 catch{if(!controller.signal.aborted&&generation===priceDraftGeneration&&priceSessionLive()){priceReadError=true;priceLastPayload='';priceMonitorData=priceSelectedMonitor=priceSelectedRow=null;invalidatePublication();paintPriceUnavailable();}}finally{if(priceDraftAbort===controller){priceDraftAbort=null;applyPublicationState(publicationState);pumpPriceChanges();}}
}

function adminPricesVisual(){
 D.body.classList.remove('held');
 // A native section may have hidden the shared canvas and made its backing dimensions zero.
 // Restore the actual visible size before a cached monitor can synchronously render its first frame.
 if(fx.width===0||fx.height===0)size();
 const transport='<div class="via" role="group" aria-label="'+_t("Как везём")+'">'+[['rail','ЖД'],['oil','Авто']].map(([key,label])=>'<button class="key" type="button" disabled aria-pressed="false"><svg class="haul" viewBox="0 0 46 20" aria-hidden="true">'+priceIcons[key]+'</svg><span>'+_t(label)+'</span></button>').join('')+'</div>';
 const products=priceKeys([priceText.allProducts],'goods');
 const countries=priceKeys([_t("Все страны")],'lands');
 const offers='<table class="offers"><thead><tr><th>'+_t("Откуда")+'</th><th>—</th></tr></thead><tbody><tr><td colspan="2"><p class="sub price-unbound" role="status">'+priceSetup+'</p></td></tr></tbody></table>';
 const terms='<dl class="facts terms">'+['Действует','Опубликовано'].map(x=>'<dt>'+_t(x)+'</dt><dd>—</dd>').join('')+'</dl><details data-price-internal hidden><summary>'+({ru:'Закупка',en:'Procurement',zh:'采购'}[locale]||'Закупка')+'</summary><dl class="facts price-internal-terms"></dl></details><div class="keys price-passport-actions" style="margin-top:4px;padding:0;gap:8px;align-items:center"><button class="key r act" type="button" data-price-publish disabled>'+_t("Опубликовать новые")+'</button><button class="key act" type="button" data-price-passport disabled>'+passportButtonText+'</button></div><p class="sub" role="status" data-price-publication-status style="margin:4px 0 0;overflow-wrap:anywhere"></p>';
 put(L,headline(titles.prices,adminSub.prices,transport)+'<div class="market">'+products+countries+offers+'</div>'+terms);
 const thead='<div class="thead"><div class="tick"><h2>'+titles.prices+'</h2><span>'+priceSetup+'</span></div><div class="last"><b>—</b></div><dl><dt>'+_t("Ниже всего")+'</dt><dd>—</dd><dt>'+_t("Выше всего")+'</dt><dd>—</dd></dl>'+priceKeys(['1 мес','3 мес','6 мес'].map(x=>_t(x)))+'</div>';
 const cmp='<div class="cmp">'+priceKeys([_t("Страны на CPT"),_t("Все базисы:")])+'<span class="avg" hidden style="display:none"></span><div class="seg lpg-reference-control"><button class="key lpg-reference-toggle" type="button" data-lpg-reference-toggle="true" hidden disabled aria-pressed="false"></button></div>'+priceKeys(['Свечи','Линия'].map(x=>_t(x)))+'</div>';
 put(C,'<div class="term">'+thead+cmp+'<div class="plot" role="img" aria-label="'+priceText.history+'"></div></div>');
 if(!R.hasAttribute('data-prices-market-host'))R.replaceChildren();R.dataset.pricesMarketHost='true';if(priceStopped)paintPriceUnavailable();else if(priceMarkerReady&&priceMonitorData)renderPriceDrafts(priceMonitorData.items);else if(priceReadError)priceDraftStatus(monitorText.unavailable);openPriceMonitor();applyPublicationState(publicationState);
}
/* Original Admin Demo quotes(t,age,dt), geometry and graphical primitives
 * from the authorized canonical archive assets/app.js (987c9b1d360373e3…).
 * Data adaptation is limited to sparse confirmed observation dates, one
 * selected real series, line mode, and a fixed offer validity-level overlay.
 * Native grid/step, area fill, line glow, average, change strip, navigator,
 * price pin, reveal scan and crosshair/tooltip are retained. */
const nativePriceLiveContext=f;
const nativeQuoteEase=t=>1-Math.pow(1-clamp(t),3);
function nativeQuoteBulb(x, y, c, t, r) { const p = calm ? .3 : (t * .55 + r * .1) % 1; f.strokeStyle = `rgba(${c},${(1 - p) * .7})`; f.lineWidth = 1.5; f.beginPath(); f.arc(x, y, r + p * 22, 0, TAU); f.stroke(); const q = f.createRadialGradient(x, y, 0, x, y, r * 4); q.addColorStop(0, `rgba(${c},.55)`); q.addColorStop(1, `rgba(${c},0)`); f.fillStyle = q; f.beginPath(); f.arc(x, y, r * 4, 0, TAU); f.fill(); f.fillStyle = `rgb(${c})`; f.beginPath(); f.arc(x, y, r, 0, TAU); f.fill(); f.fillStyle = 'rgba(255,255,255,.85)'; f.beginPath(); f.arc(x - r * .25, y - r * .3, r * .35, 0, TAU); f.fill(); }
function drawPricesBackdrop() {
 if(adminLpgReference?.active()&&adminLpgChart){adminLpgChart.draw();return;}
 let f=nativePriceLiveContext;
 const pl=C.querySelector('.plot');if(!pl)return;
 const model=priceSelectedMonitor,row=priceSelectedRow,isFixed=model?.kind==='FIXED_LEVEL',asOf=priceMonitorData?.asOf;
 const full=model?.points||[],pts=pricePoints(),now=performance.now(),t=calm?0:now/1000,age=calm?2:(now-priceMonitorBorn)/1000,dt=max(0,min(.1,(now-(nativeQuoteLast||now))/1000));nativeQuoteLast=now;
 const ph=phone(),k=calm?1:1-Math.exp(-dt*7),bx=pl.getBoundingClientRect(),fr=fx.getBoundingClientRect(),top=parseFloat(getComputedStyle(D.querySelector('main')).paddingTop);
 // The real DOM plot controls its coordinates on desktop and while scrolling
 // on mobile. Canvas is shared with the decorative hall, not a second chart.
 const box9={x:bx.left-fr.left,y:bx.top-fr.top,w:bx.width,h:bx.height};
 const rem=parseFloat(getComputedStyle(D.body).getPropertyValue('--prices-rem'))||14.2,navH=ph?0:40,chH=ph||isFixed||box9.h<330?0:46;
 const x0=box9.x+(ph?34:46),x1=box9.x+box9.w-(ph?112:9.3*rem),yB=box9.y+box9.h-(navH?navH+32:26),y1=yB-(chH?chH+14:0),y0=box9.y+16;
 if(x1<=x0||y1<=y0)return;
 const visual=window.RONA_PRICES_DESIGN_V1;
 const lab = (s, x, y, al, c = 'rgba(180,197,222,.92)', w = 400) => { f.font = `${w} ${innerWidth>2100?14:12.5}px "Golos Text",Arial,sans-serif`; f.textAlign = al; f.textBaseline = 'middle'; f.fillStyle = c; f.fillText(String(s), x, y); }, ln = (p, c, w) => { f.beginPath(); p.forEach(q => f.lineTo(q[0], q[1])); f.strokeStyle = c; f.lineWidth = w; f.stroke(); };
 /* Open financial-room stage; chart draws only real observations over the hall. */
 if(!isFixed&&!pts.length){clearComparePins();visual?.wallArcs(f,{x0,x1,y0,y1,fixed:false,frame:fr,phone:ph});f.setLineDash([1,6]);for(let i=0;i<8;i++){const y=round(y0+(y1-y0)*i/7)+.5;ln([[x0,y],[x1,y]],'rgba(176,204,244,.34)',1);}f.setLineDash([]);lab(model?.kind==='FORMULA_HISTORY'?monitorText.empty:monitorText.missing,(x0+x1)/2,(y0+y1)/2,'center');return;}
 const DAY=86400000,asTime=d=>Date.parse(d+'T00:00:00Z'),start=isFixed?asTime(row.validFrom):asTime(monitorStart(asOf,6)),finish=isFixed?asTime(row.validTo):asTime(asOf);
 const DAYS=max(1,Math.round((finish-start)/DAY)+1),span9=isFixed?DAYS:max(1,Math.round((finish-asTime(monitorStart(asOf,priceSpan)))/DAY)+1);
 if(!nativeQuoteWin)nativeQuoteWin=span9;nativeQuoteWin+=(span9-nativeQuoteWin)*k;if(abs9(nativeQuoteWin-span9)<.05)nativeQuoteWin=span9;const win=max(1,nativeQuoteWin),first=DAYS-win;
 const X=i=>x0+(x1-x0)*(i-first+.5)/win,i0=max(0,Math.floor(first)),date9=i=>{const d=new Date(start+i*DAY),code=d.toISOString().slice(0,10);return [nativeDateLabel(code),d.getUTCMonth(),d.getUTCDate(),code];};
 // Sparse data is explicit: missing dates do not receive a price.
 const M=Array(DAYS).fill(null),byDay=new Map();if(!isFixed)for(const p of full){const i=Math.round((asTime(p.date)-start)/DAY);if(i>=0&&i<DAYS){M[i]=Number(p.value);byDay.set(i,p);}}
 // Scale the actual plotted series together: a boundary candle may open
 // before the selected period, and its visible MA can use earlier observations.
 const series=window.RONA_PRICE_OBSERVATION_SERIES_V1,visibleStart=max(0,DAYS-span9),
  bars=!isFixed&&priceChartKind==='bars'?(series?.observationBars(full,{asOf,spanMonths:priceSpan})||[]):[],
  av=Array(DAYS).fill(null);
 if(!isFixed&&series)for(const q of series.movingAverage20(full)){const i=Math.round((asTime(q.date)-start)/DAY);if(i>=0&&i<DAYS)av[i]=q.value;}
 const fixedValue=isFixed?Number(model.currentValue):null,peers=adminComparePeers(row,priceCompareMode).map(p=>{const values=Array(DAYS).fill(null);if(!isFixed)for(const d of p.model.points){const i=Math.round((asTime(d.date)-start)/DAY);if(i>=0&&i<DAYS)values[i]=Number(d.value);}return {...p,values,value:isFixed?Number(p.model.currentValue):null};}),visible=isFixed?[fixedValue,...peers.map(p=>p.value)]:[...M.slice(visibleStart),...peers.flatMap(p=>p.values.slice(visibleStart)),...av.slice(visibleStart),...bars.filter(bar=>{const e=Math.round((asTime(bar.end)-start)/DAY),j=Math.round((asTime(bar.first)-start)/DAY);return e>=visibleStart&&j<DAYS;}).flatMap(bar=>[bar.open,bar.high,bar.low,bar.close])].filter(Number.isFinite);
 if(!visible.length)return;let a=min(...visible),b=max(...visible);
 {const m=isFixed?max(8,b*.017):max((b-a)*.09,.1);a-=m;b+=m*(isFixed?.85:1);}
 if(!nativeQuoteHi){nativeQuoteLo=a;nativeQuoteHi=b;}nativeQuoteLo+=(a-nativeQuoteLo)*k;nativeQuoteHi+=(b-nativeQuoteHi)*k;if(abs9(nativeQuoteLo-a)+abs9(nativeQuoteHi-b)<.05){nativeQuoteLo=a;nativeQuoteHi=b;}
 const lo=nativeQuoteLo,hi=nativeQuoteHi,Y=v=>y1-(v-lo)/(hi-lo)*(y1-y0),show=nativeQuoteEase(age/1.5),xs=mix(x0,x1+4,show),col=isFixed?'255,206,130':'255,90,72',UP='72,214,150',DN='255,100,84';
 const segments=(v,from=i0)=>{const result=[];let current=[],previous=-99;for(let i=max(0,from);i<DAYS;i++)if(Number.isFinite(v[i])){if(i-previous>7&&current.length){result.push(current);current=[];}current.push(i);previous=i;}if(current.length)result.push(current);return result;};
 const sharp=(v,rows=segments(v))=>{f.beginPath();for(const rr of rows){f.moveTo(X(rr[0]),Y(v[rr[0]]));for(const i of rr.slice(1))f.lineTo(X(i),Y(v[i]));}};
 const line=()=>{if(isFixed){f.beginPath();f.moveTo(x0,Y(fixedValue));f.lineTo(x1,Y(fixedValue));}else sharp(M);};
 const realRuns=isFixed?[[[x0,Y(fixedValue)],[x1,Y(fixedValue)]]]:segments(M).map(rr=>rr.map(i=>[X(i),Y(M[i])]));
 let wall=[],goldThread=null,peerThreads=[];const peerElements=new Map([...D.querySelectorAll('#L .offers tbody [data-price-offer-id]')].map(e=>[e.dataset.priceOfferId,e]));
 const cellRect=D.querySelector('#L .offers tbody button[aria-pressed=true]')?.getBoundingClientRect(),cardRect=D.querySelector('#L .rm-price-tile')?.getBoundingClientRect();
 const layer=visual?.beginLayer(nativePriceLiveContext,{key:JSON.stringify([priceMonitorBorn,priceSpan,priceChartKind,priceCompareMode,peers.map(p=>[p.row.id,p.values,p.value,peerElements.get(p.row.id)?.getBoundingClientRect().top]),isFixed,start,finish,x0,x1,y0,y1,yB,lo,hi,win,fr.width,fr.height,nativePriceLiveContext.canvas.width,nativePriceLiveContext.canvas.height,cellRect?.top,cellRect?.left,cardRect?.right,locale]),stable:calm||(age>1.7&&nativeQuoteWin===span9&&nativeQuoteLo===a&&nativeQuoteHi===b)});
 if(layer?.hit){wall=layer.meta.wall;goldThread=layer.meta.thread;peerThreads=layer.meta.peerThreads||[];layer.blit();}
 else{
 if(layer)f=layer.context;
 wall=visual?.wallArcs(f,{x0,x1,y0,y1,fixed:isFixed,frame:fr,phone:ph})||[];
 /* Original native grid, labels, and scale steps */
 const st = [1,2,5,10,20,25,50,100].find(s=>(hi-lo)/s<(ph?6:8))||Math.max(200,Math.pow(10,Math.ceil(Math.log10(Math.max(100,(hi-lo)/8))))); f.setLineDash([1, 6]);
 for(let v=Math.ceil(lo/st)*st;v<hi;v+=st){const y=round(Y(v))+.5;ln([[x0,y],[x1,y]],'rgba(176,204,244,.34)',1);}
 for(let i=i0;i<DAYS;i++){const d=date9(i),w=isFixed||span9<60?d[2]%7===1:d[2]===1;if(w&&X(i)>x0+4)ln([[round(X(i))+.5,y0-10],[round(X(i))+.5,yB]],'rgba(176,204,244,.22)',1);}f.setLineDash([]);
 for(let v=Math.ceil(lo/st)*st;v<hi;v+=st)if(Y(v)>y0-4&&Y(v)<y1-4)lab(v,x0-(ph?6:10),Y(v),'right','rgba(176,194,220,.85)');
 if(isFixed||span9<60){for(let i=i0;i<DAYS;i++){const d=date9(i);if(d[2]%7===1&&X(i)>x0+14&&X(i)<x1-14)lab(d[0],X(i),yB+15,'center');}}
 else{const months=new Map();for(let i=i0;i<DAYS;i++){const d=date9(i),p=months.get(d[1])||{sum:0,n:0,code:d[3]};p.sum+=X(i);p.n++;months.set(d[1],p);}for(const p of months.values())if(p.n>9&&p.n*(x1-x0)/win>44)lab(new Intl.DateTimeFormat(locale,{month:ph?'short':'long',timeZone:'UTC'}).format(new Date(p.code+'T00:00:00Z')),p.sum/p.n,yB+15,'center');}

 f.save();f.beginPath();f.rect(x0-2,y0-16,xs-x0+2,yB-y0+20);f.clip();
 visual?.heat(f,{x0,x1,y1,runs:realRuns,col,phone:ph});
 /* Original light under selected series; only real connected observations
    form a historical area. Fixed is a labeled offer level, not dated facts. */
 const fill=()=>{const q=f.createLinearGradient(0,y0,0,y1);q.addColorStop(0,'rgba('+col+',.20)');q.addColorStop(.7,'rgba('+col+',.03)');q.addColorStop(1,'rgba('+col+',0)');f.fillStyle=q;f.fill();};
 if(isFixed){line();f.lineTo(x1,y1);f.lineTo(x0,y1);f.closePath();fill();}
 else for(const rr of segments(M))if(rr.length>1){sharp(M,[rr]);f.lineTo(X(rr.at(-1)),y1);f.lineTo(X(rr[0]),y1);f.closePath();fill();}
 /* Original Demo line mode, never synthesize OHLC from previous close. */
 for(const peer of peers){const path=()=>{if(isFixed){f.beginPath();f.moveTo(x0,Y(peer.value));f.lineTo(x1,Y(peer.value));}else sharp(peer.values);};path();f.strokeStyle='rgba('+peer.color+',.12)';f.lineWidth=6;f.stroke();path();f.strokeStyle='rgba('+peer.color+',.74)';f.lineWidth=1.4;f.stroke();}
 if(bars.length){const g=priceSpan===6?3:priceSpan===3?2:1,bw=(x1-x0)/win*g;for(const bar of bars){const e=Math.round((asTime(bar.end)-start)/DAY),j=Math.round((asTime(bar.first)-start)/DAY);if(e<i0||e<0||j>=DAYS)continue;const up=bar.close>=bar.open,c=up?UP:DN,x=(X(Math.min(DAYS-1,e))+X(Math.max(i0,0,e-g+1)))/2,w=max(2.4,min(bw*.62,17)),top=min(Y(bar.open),Y(bar.close)),hh=max(1.6,abs9(Y(bar.open)-Y(bar.close)));f.fillStyle='rgba('+c+',.95)';f.fillRect(round(x)-.5,Y(bar.high),1.2,max(1.2,Y(bar.low)-Y(bar.high)));f.fillStyle='rgba('+c+',.16)';f.beginPath();f.roundRect(x-w/2-3,top-3,w+6,hh+6,5);f.fill();const q=f.createLinearGradient(x-w/2,0,x+w/2,0);q.addColorStop(0,'rgba('+c+',1)');q.addColorStop(.42,'rgba('+c+',.86)');q.addColorStop(1,'rgba('+c+',.5)');f.fillStyle=q;f.beginPath();f.roundRect(x-w/2,top,w,hh,min(2,hh/2));f.fill();}}
 else{for(const [w,al] of [[16,.09],[8,.20],[3.2,.9]]){line();f.strokeStyle='rgba('+col+','+al+')';f.lineWidth=w;f.stroke();}line();f.strokeStyle='rgba(255,250,238,.95)';f.lineWidth=1.1;f.stroke();}
 if(!isFixed&&series){const rr=segments(av);if(rr.length){f.setLineDash([6,5]);sharp(av,rr);f.strokeStyle='rgba(255,206,120,.92)';f.lineWidth=1.4;f.stroke();f.setLineDash([]);f.fillStyle='rgba(255,206,120,.92)';for(const r of rr)if(r.length===1){f.beginPath();f.arc(X(r[0]),Y(av[r[0]]),1.4,0,TAU);f.fill();}}}
 // Isolated real days remain visible even if a gap prevented a line.
 if(!isFixed){f.fillStyle=`rgb(${col})`;for(const ii of segments(M).filter(rr=>rr.length===1).flat()){f.beginPath();f.arc(X(ii),Y(M[ii]),3,0,TAU);f.fill();}}

 if(!isFixed){const obs=[...byDay.keys()].sort((a,b)=>a-b);
  if(chH){const mid=yB-chH/2,w=max(1.4,(x1-x0)/win*.58),changes=[];for(let n=1;n<obs.length;n++)if(obs[n]>=i0)changes.push({i:obs[n],d:M[obs[n]]-M[obs[n-1]]});const mx=max(.1,...changes.map(q=>abs9(q.d)));for(const q of changes){const d=q.d/mx*chH/2,x=X(q.i);f.fillStyle=`rgba(${d>=0?UP:DN},.66)`;f.fillRect(x-w/2,d>=0?mid-d:mid,w,max(1,abs9(d)));}ln([[x0,mid],[x1,mid]],'rgba(190,214,246,.26)',1);}
 }
 f.restore();

 goldThread=visual?.thread(f,{frame:fr,runs:realRuns,age,reducedMotion:calm,phone:ph})||null;
 for(const [i,p] of peers.entries()){const element=peerElements.get(p.row.id);if(!element)continue;const runs=isFixed?[[[x0,Y(p.value)],[x1,Y(p.value)]]]:segments(p.values).map(rr=>rr.map(q=>[X(q),Y(p.values[q])]));const curve=visual?.thread(f,{frame:fr,runs,age,reducedMotion:calm,phone:ph,rowElement:element,main:false});if(curve)peerThreads.push({curve,phase:(i+1)*.31});}
 if(chH&&!isFixed){lab(_t("Изменение"),x1+12,yB-chH/2-9,'left','rgba(176,194,220,.85)');lab(nativeQuoteWords.prev,x1+12,yB-chH/2+9,'left','rgba(176,194,220,.85)');}
 /* Original scan reveal */
 if(show<1){const q=f.createLinearGradient(xs-70,0,xs,0);q.addColorStop(0,'rgba(190,220,255,0)');q.addColorStop(1,'rgba(190,220,255,.20)');f.fillStyle=q;f.fillRect(max(x0,xs-70),y0-10,min(70,xs-x0),yB-y0+10);}
 /* Original half-year navigator, sparse actual points or one validity level. */
 if(navH){
  // Exact source navigator; no extra handle or invented observations.
  const n0=box9.y+box9.h-navH-2,box=(x,w,c,stroke)=>{f.beginPath();f.roundRect(x,n0,w,navH,8);if(c){f.fillStyle=c;f.fill();}if(stroke){f.strokeStyle=stroke;f.lineWidth=1;f.stroke();}};
  box(x0,x1-x0,'rgba(6,11,21,.62)','rgba(176,206,248,.18)');
  if(isFixed){
   const periodToday=asTime(asOf),dayIndex=Math.floor((periodToday-start)/DAY),count=Math.min(DAYS,Math.max(1,Math.floor((x1-x0)/7))),w=(x1-x0)/count;
   for(let i=0;i<count;i++){const through=Math.ceil((i+1)*DAYS/count)-1,begin=Math.floor(i*DAYS/count),elapsed=dayIndex>through,current=dayIndex>=begin&&dayIndex<=through;f.fillStyle=current?'#ffe9c6':elapsed?'rgba('+col+',.34)':'rgba(150,182,228,.20)';f.beginPath();f.roundRect(x0+i*w+3,n0+7,max(.5,w-6),navH-14,4);f.fill();}
   const remain=Math.max(0,Math.floor((finish-periodToday)/DAY)),daysTo=Math.max(0,Math.floor((start-periodToday)/DAY)),words=locale==='ru'?{term:'Срок',left:'осталось '+remain+' дн.',future:'До начала '+daysTo+' дн.',expired:'Истёк'}:locale==='zh'?{term:'期限',left:'剩余 '+remain+' 日',future:'距开始 '+daysTo+' 日',expired:'已过期'}:{term:'Term',left:remain+' days left',future:'Starts in '+daysTo+' d.',expired:'Expired'};
   lab(words.term,x1+12,n0+navH/2-8,'left');lab(dayIndex<0?words.future:dayIndex>=DAYS?words.expired:words.left,x1+12,n0+navH/2+9,'left','#ffe0ac');
  }else{
   const XX=i=>x0+(x1-x0)*i/max(1,DAYS-1),all=M.filter(Number.isFinite),mn=min(...all),mx=max(...all),YY=v=>n0+navH-6-(v-mn)/max(.001,mx-mn)*(navH-13);
   const way=rr=>{f.beginPath();f.moveTo(XX(rr[0]),YY(M[rr[0]]));for(const i of rr.slice(1))f.lineTo(XX(i),YY(M[i]));};
   for(const rr of segments(M,0)){if(rr.length>1){way(rr);f.lineTo(XX(rr.at(-1)),n0+navH);f.lineTo(XX(rr[0]),n0+navH);f.closePath();f.fillStyle='rgba(150,186,236,.14)';f.fill();way(rr);f.strokeStyle='rgba(176,206,248,.6)';f.lineWidth=1.1;f.stroke();}else{f.fillStyle='rgba(176,206,248,.6)';f.fillRect(XX(rr[0])-.5,YY(M[rr[0]])-.5,1.1,1.1);}}
   const xa=XX(max(0,first));box(xa,x1-xa,'rgba(255,206,130,.10)','rgba(255,206,130,.55)');
  }
 }
 if(layer){layer.finish({wall,thread:goldThread,peerThreads});f=nativePriceLiveContext;}
 }
 /* Original price-now pulse and filled DOM price pin. */
 const validIndices=segments(M).flat();if(!isFixed&&!validIndices.length){if(nativePricePin?.isConnected)nativePricePin.style.opacity='0';return;}
 const lastIndex=isFixed?DAYS-1:validIndices.at(-1),lastValue=isFixed?fixedValue:M[lastIndex],yN=Y(lastValue);
 if(show>.98&&Number.isFinite(lastValue))visual?.liveMotion(f,{x0,x1,y0,y1,runs:realRuns,col,fixed:isFixed,lineBall:isFixed||priceChartKind==='line',phone:ph,time:t,age,reducedMotion:calm,arcs:wall,thread:goldThread,peerThreads,end:[isFixed?x1:X(lastIndex),yN]});
 // Native pin ordering uses the measured source plate height and 4px gap.
 const box=nativePricePin?.parentElement,positions=[];
 if(nativePricePin?.isConnected){nativePricePin.style.setProperty('--prices-pin-tone',isFixed?'#ffce82':'#ff5a48');positions.push({pin:nativePricePin,end:yN});}
 if(peers.length&&box){while(nativeComparePins.length>peers.length)nativeComparePins.pop().remove();peers.forEach((p,i)=>{const ids=isFixed?[]:segments(p.values).flat(),last=isFixed?p.value:p.values[ids.at(-1)];let pin=nativeComparePins[i];if(!Number.isFinite(last)){if(pin)pin.hidden=true;return;}if(!pin?.isConnected){pin=D.createElement('div');pin.className='pin price';pin.dataset.priceComparePin='true';box.append(pin);nativeComparePins[i]=pin;}pin.hidden=false;pin.style.setProperty('--prices-pin-tone','rgb('+p.color+')');const pb=pin.querySelector('b')||D.createElement('b'),ps=pin.querySelector('span')||D.createElement('span');pb.textContent=String(last);ps.textContent=p.name;if(!pb.isConnected)pin.append(pb,ps);positions.push({pin,end:Y(last)});});}else clearComparePins();
 const hp=positions[0]?.pin.offsetHeight||46;let prev=-1e9;for(const p of positions.sort((a,b)=>a.end-b.end)){p.y=max(p.end-hp/2,prev+hp+4,y0);prev=p.y;}const over=max(0,prev+hp-(y1+4));for(const p of positions){const frame=p.pin.parentElement.getBoundingClientRect();p.pin.style.transform='translate('+round(x1+10+fr.left-frame.left)+'px,'+round(p.y-over+fr.top-frame.top)+'px)';p.pin.style.opacity=String(clamp((age-1)/.4));}
 /* Original crosshair tags and native .tipc card, rebuilt with textContent.
    The closest real observation is shown, never a synthetic missing day. */
 const mouse=priceMouse,tip=nativePriceTip,hover=!!(mouse&&tip&&!ph&&mouse[0]>x0&&mouse[0]<x1&&mouse[1]>y0-12&&mouse[1]<yB&&age>1.1);if(tip)tip.classList.toggle('on',hover);
 if(hover){
  const i=isFixed?DAYS-1:validIndices.reduce((a,b)=>abs9(X(a)-mouse[0])<abs9(X(b)-mouse[0])?a:b),v=isFixed?fixedValue:M[i],xx=isFixed?round(clamp(mouse[0],x0,x1))+.5:round(X(i))+.5;
  f.setLineDash([3,4]);ln([[xx,y0-10],[xx,yB]],'rgba(235,244,255,.65)',1);if(isFixed)ln([[x0,Y(v)],[x1,Y(v)]],'rgba(235,244,255,.40)',1);else if(mouse[1]<y1)ln([[x0,mouse[1]],[x1,mouse[1]]],'rgba(235,244,255,.40)',1);f.setLineDash([]);
  const tag=(s,cx,cy,c)=>{f.font='500 13px "Golos Text",Arial,sans-serif';const w=f.measureText(s).width+16;f.fillStyle=c;f.beginPath();f.roundRect(cx-w/2,cy-11,w,22,6);f.fill();lab(s,cx,cy+1,'center','#0b1220',600);};
  if(!isFixed)tag(date9(i)[0],clamp(xx,x0+26,x1-26),yB+15,'#e9f0f9');if(!isFixed&&mouse[1]<y1)tag(round(lo+(y1-mouse[1])/(y1-y0)*(hi-lo)),x0+24,mouse[1],'#e9f0f9');f.fillStyle=`rgb(${col})`;f.beginPath();f.arc(xx,Y(v),5,0,TAU);f.fill();
  const head=D.createElement('b');head.textContent=isFixed?row.validFrom+' — '+row.validTo:date9(i)[0]+'.'+date9(i)[3].slice(0,4);
  const tipRow=(label,value,cls)=>{const p=D.createElement('p'),s=D.createElement('span'),b=D.createElement('b');if(cls)p.className=cls;s.textContent=label;b.textContent=value;p.append(s,b);return p;};
  const data=isFixed?[tipRow(nativeQuoteWords.level,model.currentValue,'p0')]:[tipRow(nativeQuoteWords.observation,byDay.get(i).value,'p0'),tipRow(monitorText.benchmark+' '+priceIndexDisplay(model.indexCode),byDay.get(i).indexValue,'p1')];if(!isFixed&&model.indexCode==='AAWZA00')data[1].title=priceIndexDetail(model.indexCode);for(const [j,p] of peers.entries()){const pv=isFixed?p.value:p.values[i];if(Number.isFinite(pv))data.push(tipRow(p.name,String(pv),'p'+((j+1)%PRICE_SERIES_COLORS.length)));}
  if(!isFixed){const prev=[...byDay.keys()].filter(q=>q<i).at(-1);if(prev!==undefined){const d=round((v-M[prev])*10)/10;data.push(tipRow(nativeQuoteWords.prev,(d>0?'+':d<0?'−':'')+String(abs9(d)),d>=0?'ok':'er'));}}
  const signature=head.textContent+'|'+data.map(n=>n.textContent).join('|');if(tip.dataset.signature!==signature){tip.dataset.signature=signature;tip.replaceChildren(head,...data);}
  tip.style.transform=`translate(${round(xx+(xx>(x0+x1)/2?-tip.offsetWidth-18:18)+fr.left)}px,${round(clamp(mouse[1]-70,y0,y1-120)+fr.top)}px)`;
 }
}

/** Read-only projection of an exact already-published sales snapshot.
 * Formula text is the approved sales formula, not a quotation or purchase.
 * Unsettled/new drafts and unavailable state do not enter the public ring. */
function adminPriceRingRows(){
 const state=publicationState;
 if(!priceMarkerReady||priceMarkerFlight||priceEventPending||priceDraftAbort||pricePubPending||pricePubFlight||priceReadError||!state?.alreadyPublished||!Array.isArray(state.publishedRows))return [];
 const today=publicationModule.businessDate(new Date().toISOString());
 const asOf=priceMonitorData?.asOf,effective=asOf&&asOf>today?asOf:today;
 return state.publishedRows.filter(row=>row.validFrom<=effective&&row.validTo>=effective).map(row=>({product:row.product,value:row.formula?(({ru:'Формула ',en:'Formula ',zh:'公式 '}[locale]||'Формула ')+pricePremiumText(row.formula.indexCode,row.formula.salePremium)+' USD/t'):row.fixedPrice+' USD/t',detail:priceCountryName(row.originCountryCode)+' · '+priceRouteLabel(row.basis,row.destination),validity:adminPricePeriod(row.validFrom,row.validTo)}));
}
function drawAdminPriceHall(now){
 const design=window.RONA_PRICES_DESIGN_V1;if(!design)return;
 const bodyStyle=getComputedStyle(D.body);
 const offsetTop=phone()?Math.max(0,parseFloat(bodyStyle.getPropertyValue('--portal-nav-top'))+parseFloat(bodyStyle.getPropertyValue('--portal-nav-height'))+10):0;
 const rows=adminPriceRingRows(),state=publicationState;
 if(priceSessionLive()&&priceMarkerReady&&!priceMarkerFlight&&!priceEventPending&&!priceDraftAbort&&!pricePubPending&&!pricePubFlight&&!priceReadError&&(state?.alreadyPublished||state?.enabled))design.observePublication({scope:'admin',version:priceVersions.PRICE_PUBLICATIONS,publishedAt:state.alreadyPublished?state.publishedAt:null,hasRows:rows.length>0,time:now/1000});
 f.save();if(phone())f.translate(0,-scrollY);design.draw(f,{width:W,height:H,rows,time:now/1000,reducedMotion:calm,offsetTop,role:'admin'});f.restore();
}

let pricesLastFrame=0;
function frame(now){if(!calm)requestAnimationFrame(frame);if(D.hidden||lens==='news'&&D.body.dataset.newsNative==='true')return;if(lens==='mon'||role==='admin'&&(lens==='people'||lens==='apps'||lens==='cash'))return;if(!calm&&role==='admin'&&lens==='prices'&&!D.body.classList.contains('held')){if(now-pricesLastFrame<=30)return;pricesLastFrame=now;}f.setTransform(dp,0,0,dp,0,0);f.clearRect(0,0,W,H);if(role==='admin'&&lens==='prices'&&!D.body.classList.contains('held'))drawAdminPriceHall(now);else live(calm?0:now/1000);if(role==='admin'&&lens==='prices'&&!D.body.classList.contains('held'))drawPricesBackdrop();else glyph(calm?0:now/1000);}
const ADMIN_HOLD = { empty: {
  home: [_t("Активных сделок нет"), _t("Здесь будет всё, что требует решения."), 'apps', _t("Открыть заявки")], prices: [_t("Прайс не опубликован"), _t("После публикации здесь появятся цены по странам, заводам и базисам.")], apps: [_t("Заявок нет"), _t("Здесь появится первая же заявка клиента.")], deals: [_t("Сделок нет"), _t("Сделка появится, когда вы примете заявку клиента."), 'apps', _t("Открыть заявки")], payments: [_t("Платежей нет"), _t("Здесь будут поступления и ожидаемые оплаты по сделкам."), 'deals', _t("Открыть сделки")], rail: [_t("Груза в пути нет"), _t("Путь появится на карте после погрузки."), 'deals', _t("Открыть сделки")], cash: [_t("Операций нет"), _t("За этот период деньги не приходили и не уходили.")], people: [_t("Клиентов нет"), _t("Здесь будут компании, их договоры и доступы."), 'people:new', _t("Новая компания")], bonus: [_t("Расчётов с агентами нет"), _t("Вознаграждение появится со сделкой, у которой есть агент.")], radio: [_t("Сообщений нет"), _t("Напишите первое: форма рядом.")], stats: [_t("Котировок нет"), _t("График построится, как только придут данные источника.")], news: [_t("Свежих новостей нет"), _t("Выпуск соберётся, когда источник пришлёт первые статьи.")] },
  what: { home: _t("главную"), prices: _t("цены"), apps: _t("заявки"), deals: _t("сделки"), payments: _t("платежи"), rail: _t("движение груза"), cash: _t("операции по счетам"), people: _t("клиентов"), bonus: _t("расчёты с агентами"), radio: _t("сообщения"), stats: _t("котировки"), news: _t("новости"), msgs: _t("сообщения"), firms: _t("компании") } };

// Canonical empty screen views from the approved Admin mockup. No demo records or numerical series are imported.
const adminSub={home:'',prices:_t("USD за 1 тонну"),apps:_t("От запроса клиента до сделки"),deals:_t("Каждая сделка от договора до закрытия"),payments:_t("Сколько пришло и сколько ещё ждём"),rail:_t("Где сейчас каждый вагон и каждая машина"),cash:_t("Деньги на счетах по дням"),people:_t("Компании, договоры и доступы"),bonus:_t("Сколько положено агенту с каждой сделки"),radio:_t("Сообщения клиентам и агентам"),stats:_t("Рыночные котировки и прогноз, USD за 1 тонну"),news:'RONA Post'};
function adminEmptyView(){
 const [h,p,k,label]=ADMIN_HOLD.empty[lens]||[words.ready,words.next];let b='';
 if(label&&routes[k])b=`<button class="key r" data-go="${k}">${label}</button>`;
 put(L,headline(titles[lens],adminSub[lens]||''));
 put(C,`<div class="hold" role="status"><canvas class="glyph" aria-hidden="true"></canvas><h2>${h}</h2><p>${p}</p>${b}</div>`);
 if(lens==='radio'){
  put(R,`<h1>${_t("Новое сообщение")}</h1><div class="seg" role="group" aria-label="${_t("Вид")}">${['Сообщение','Уведомление','Объявление'].map((t,i)=>`<button class="key" type="button" data-visual-radio-mode aria-pressed="${i===0}">${_t(t)}</button>`).join('')}</div><div class="form"><label><span>${_t("Кому")}</span><select><option>${_t("Все клиенты")}</option><option>${_t("Все агенты")}</option></select></label><label><span>${_t("Текст")}</span><textarea rows="6" maxlength="1000" placeholder="${_t("Напиши, и волна оживёт")}" data-visual-radio-text></textarea></label></div><p class="sub count">0 ${_t("из 1000")}</p><div class="keys"><button type="button" class="key r" disabled title="${_t("Подключение в следующем этапе")}">${_t("Отправить")}</button></div>`);
 }else R.replaceChildren();
}
D.addEventListener('click',e=>{const b=e.target.closest('[data-visual-radio-mode]');if(!b)return;D.querySelectorAll('[data-visual-radio-mode]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));});
D.addEventListener('input',e=>{if(e.target.matches('[data-visual-radio-text]')){const n=R.querySelector('.count');if(n)n.textContent=e.target.value.length+' '+_t("из 1000");}});
function mountCashSection(){if(!window.RONA_CASH_PORTAL_V1?.show({role,current:()=>lens==='cash'&&!gone})){put(L,headline(titles[lens],adminSub[lens]||''));put(C,'<div class="hold" role="status"><p>'+_t("Данные не получены")+'</p></div>');}}
function go(k,back=false){if(['home','deals','payments','rail'].includes(k))k='mon';if(k!=='mon')window.RONA_MONITORING_PORTAL_V1?.leave();if(k!=='mon'&&(!Object.hasOwn(routes,k)||!I[k])||(sectionMounted&&k===lens))return;if(k!==lens&&!back)trail.push(lens);sectionMounted=true;if(role==='admin'&&k!=='cash')window.RONA_CASH_PORTAL_V1?.leave();
 // A section change must never retain the previous drawer's screenshot or
 // layout classes. Card-to-card animation remains available within its section.
 if(role==='admin'&&lens==='people')window.RONA_CLIENT_REGISTER?.leave?.();
 if(role==='admin'&&lens==='apps')window.RONA_ADMIN_REQUESTS_PORTAL_V2?.leave?.();
 if(role==='admin'&&lens==='prices'){priceChartKind='line';window.RONA_PRICES_DESIGN_V1?.resetPublication();adminLpgReference?.leave();cancelPriceDrafts();delete R.dataset.pricesMarketHost;D.body.removeAttribute('data-admin-prices-scrolled');}
 D.body.removeAttribute('data-sub');D.body.removeAttribute('data-filing-multi');
 L.className='left';C.className='mid';R.className='right';delete L.dataset.w;delete R.dataset.w;window.RONA_KARTOTEKA_MOTION?.clear();
 D.body.classList.remove('news-live');
 D.querySelector('main')?.style.removeProperty('--registry-rail-height');
 f.setTransform(dp,0,0,dp,0,0);f.clearRect(0,0,W,H);
 lens=k;D.body.dataset.lens=lens;window.RONA_MONITOR_NAV_V1?.sync(lens);window.RONA_KARTOTEKA_SHELL?.sync();window.RONA_PRICES_DESIGN_V1?.syncHeader();D.body.dataset.state='setup';D.body.id='page-'+(lens==='mon'?'monitoring':routes[lens]);D.body.classList.add('held');if(lens==='mon')D.body.style.removeProperty('--sec');else D.body.style.setProperty('--sec',SEC[lens]);D.body.classList.remove('inside');
 if(!window.RONA_MONITOR_NAV_V1?.active)for(const b of D.querySelectorAll('#N [data-go]'))b.setAttribute('aria-current',b.dataset.go===lens?'page':'false');
 const nav=D.querySelector('#N'),current=nav?.querySelector('[aria-current=page]');if(current&&nav.scrollWidth>nav.clientWidth){const nr=nav.getBoundingClientRect(),ar=current.getBoundingClientRect();if(ar.left<nr.left||ar.right>nr.right)nav.scrollLeft+=ar.left-nr.left-(nav.clientWidth-ar.width)/2;}
 $('#back').hidden=!trail.length;
 const liveSection=lens==='stats'||lens==='news'||(role==='admin'&&lens==='people');
 R.replaceChildren();$('#pins').replaceChildren();
 if(lens==='mon'){window.RONA_MONITORING_PORTAL_V1?.show({role,scope:null,current:()=>lens==='mon'&&!gone,headers:()=>({accept:'application/json'})});return;}
 if(role==='admin'&&lens==='cash'){mountCashSection();return;}
 if(role==='admin'&&lens==='apps')window.RONA_ADMIN_REQUESTS_PORTAL_V2?.enter?.();
 else if(role==='admin'&&lens==='prices')adminPricesVisual();
 else{
  put(L,headline(titles[lens],role==='admin'?(adminSub[lens]||''):''));
  // Keep the real section's loading state, never mount the old Prices glyph.
  if(liveSection)put(C,'<div class="hold" role="status"><p>'+_t("Загрузка…")+'</p></div>');
  else put(C,`<div class="hold" role="status"><canvas class="glyph" aria-hidden="true"></canvas><h2>${words.ready}</h2><p>${words.next}</p></div>`);
  if(role==='admin'&&!liveSection)adminEmptyView();
 }window.RONA_PRICES_DESIGN_V1?.syncHeader();/* The Back button can wrap the mobile header immediately; commit measured navigation before the next first paint. */syncPortalHeader();size();if(role==='admin'&&lens==='prices'){if(calm)frame(performance.now());}else if(!(role==='admin'&&lens==='apps'))glyph(calm?0:performance.now()/1000);if(role==='admin'&&lens==='people')window.RONA_CLIENT_REGISTER?.enter();
}
$('#N').innerHTML=NAV.map(([k,t])=>`<button type="button" data-go="${k}" data-page="${routes[k]}" title="${t}" style="--s:${SEC[k]}"><svg viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg><span>${t}</span></button>`).join('');
window.RONA_MONITOR_NAV_V1?.mount({role,activeRoute:'mon',go:k=>go(k)});
const firm=$('#firm');if(firm)firm.textContent=role==='agent'?words.agent:words.client;
if(role==='admin'){
 const tape=D.createElement('section');tape.className='tape';tape.setAttribute('aria-label',_t('Объявления RONA'));
 tape.innerHTML=`<svg class="reel" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="6.200"/><circle cx="12" cy="12" r="2"/><path d="M12 10V5.800M13.700 13l3.700 2.100M10.300 13l-3.700 2.100"/></svg><div class="twin"><span class="an none">${words.ann}</span></div><button type="button" class="tb add" disabled aria-label="${words.ann}" title="${words.ann}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>`;
 D.body.insertBefore(tape,$('#T'));
}
D.addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(b){e.preventDefault();go(b.dataset.go);}});
window.RONA_OPEN_MONITOR_DRAFT=id=>{if(role!=='admin'||lens!=='apps')return;go('mon');window.RONA_MONITORING_PORTAL_V1?.openDraft(id);};
$('#back').onclick=()=>{if(window.RONA_MONITORING_PORTAL_V1?.back())return;if(window.RONA_CLIENT_REGISTER?.back())return;if(trail.length)go(trail.pop(),true)};
D.addEventListener('keydown',e=>{if(role==='admin'&&lens==='people'&&e.target.closest?.('.tongue'))return;if(e.key==='Escape'&&trail.length&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))go(trail.pop(),true)});
let gone=false;
window.RONA_LOGOUT=async()=>{if(role==='admin'){stopPriceEvents(true);window.RONA_CLIENT_REGISTER?.stopEvents?.();}const imp=role!=='admin'&&new URLSearchParams(location.search).get('impSession')&&$('#ronaReturnAdmin');if(imp){let tab=new URLSearchParams(location.search).get('impSession');const r=await fetch('/portal/admin-authority/impersonation/end',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{accept:'application/json','x-rona-impersonation-tab':tab}});if(!r.ok)throw Error('IMPERSONATION_END_FAILED');$('#exit').dataset.to='/portal/admin?accessView='+(role==='agent'?'agents':'companies');}else{const r=await fetch('/portal/auth/logout',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{accept:'application/json'}});if(!r.ok)throw Error('LOGOUT_FAILED');}};
$('#exit').addEventListener('click',async()=>{if(gone)return;gone=true;D.activeElement?.blur?.();D.body.classList.add('off');try{await Promise.all([new Promise(r=>setTimeout(r,calm?500:3600)),window.RONA_LOGOUT()]);location.assign($('#exit').dataset.to);}catch(_){gone=false;D.body.classList.remove('off');const n=$('#T');n.textContent=_t('Выйти не получилось, попробуйте ещё раз');n.classList.add('on');setTimeout(()=>n.classList.remove('on'),2600);}});
window.RONA_RENDER_BACKDROP=()=>{if(calm)requestAnimationFrame(frame)};
window.RONA_ROUTE=()=>false; // No fabricated movement; mapping is not connected.
window.RONA_STATE=()=>false; // Stage gate: actual states wired only when section approved.
/* Visual-only header measurement: the original logo and controls determine its size. */
const portalHeader=$('.top'),portalNav=$('#N'),portalLogo=portalHeader?.querySelector('.logo'),portalWho=portalHeader?.querySelector('.who');let portalLayoutKey='';
function syncPortalHeader(){if(window.RONA_MONITOR_NAV_V1?.active){window.RONA_MONITOR_NAV_V1.measure();return;}
 if(!portalHeader||!portalNav||!portalLogo||!portalWho)return;
 if(role==='admin'&&lens==='apps'&&window.RONA_ADMIN_REQUESTS_PORTAL_V2?.active){D.body.dataset.topNavLayout=innerWidth<=900?'stacked':'inline';return;}
 if(role==='admin'&&lens==='people'){
  // Keep the source inline composition whenever it fits. Only stack when real localized controls would clip.
  delete D.body.dataset.kartotekaHeaderStack;
  let stacked=innerWidth<=900;
  if(!stacked){
   D.body.dataset.topNavLayout='inline';
   const l=portalLogo.getBoundingClientRect(),n=portalNav.getBoundingClientRect(),w=portalWho.getBoundingClientRect(),h=portalHeader.getBoundingClientRect(),padding=parseFloat(getComputedStyle(portalHeader).paddingRight)||0;
   stacked=l.left<h.left-1||l.right>n.left+1||n.right>w.left+1||w.right>h.right-padding+1||portalNav.scrollWidth>portalNav.clientWidth+1;
   if(stacked)D.body.dataset.kartotekaHeaderStack='true';
  }
  D.body.dataset.topNavLayout=stacked?'stacked':'inline';
  const h=portalHeader.getBoundingClientRect(),n=portalNav.getBoundingClientRect();D.body.style.setProperty('--kartoteka-header-height',h.height+'px');portalLayoutKey='kartoteka:'+h.height+'/'+n.height;return;
 }
 delete D.body.dataset.kartotekaHeaderStack;
 D.body.style.removeProperty('--kartoteka-header-height');
 const h=portalHeader.getBoundingClientRect(),n=portalNav.getBoundingClientRect(),l=portalLogo.getBoundingClientRect(),w=portalWho.getBoundingClientRect();
 const headerBottom=Math.ceil(h.bottom),navHeight=Math.ceil(n.height),centeredLeft=(D.documentElement.clientWidth-n.width)/2,centeredRight=centeredLeft+n.width;
 const leftEdge=l.right+10,rightEdge=w.left-10;
 // Admin has a generous centered dock on wide screens. On a laptop the dock
 // may move horizontally within the measured safe gap, never over a control.
 // Use the dock's real scroll extent: a clipped nav cannot count as fitting.
 const adminInline=rightEdge-leftEdge>=n.width&&portalNav.scrollWidth<=portalNav.clientWidth+1;
 const navLeft=Math.max(leftEdge,Math.min(centeredLeft,rightEdge-n.width));
 const inline=innerWidth>900&&l.width>0&&w.width>0&&(role==='admin'?adminInline:centeredLeft>=l.right+12&&centeredRight<=w.left-12);
 const next=inline?Math.max(0,Math.round((l.top+l.bottom-n.height)*50)/100):headerBottom+6;
 const key=[next,headerBottom,navHeight,inline,role==='admin'&&inline?navLeft:0].join('/');if(key===portalLayoutKey)return;portalLayoutKey=key;
 D.body.dataset.topNavLayout=inline?'inline':'stacked';D.body.style.setProperty('--portal-nav-top',next+'px');D.body.style.setProperty('--portal-header-bottom',headerBottom+'px');D.body.style.setProperty('--portal-nav-height',navHeight+'px');if(role==='admin')D.body.style.setProperty('--admin-nav-left',navLeft+'px');window.dispatchEvent(new Event('resize'));
}
syncPortalHeader();if(typeof ResizeObserver==='function'&&portalHeader&&portalNav){const observer=new ResizeObserver(syncPortalHeader);for(const element of [portalHeader,portalNav,portalLogo,portalWho])if(element)observer.observe(element);}D.fonts.ready.then(syncPortalHeader);window.addEventListener('resize',syncPortalHeader);
// Prices now scroll with the document. Reduced-motion mode has no continuous
// animation frame, so refresh its existing canvas/pins once per scroll frame.
let priceScrollFrame=0;
function schedulePriceGeometryFrame(){if(!calm||D.body.dataset.lens!=='prices'||priceScrollFrame)return;priceScrollFrame=requestAnimationFrame(now=>{priceScrollFrame=0;if(D.body.dataset.lens==='prices')frame(now);});}
addEventListener('scroll',()=>{if(D.body.dataset.lens!=='prices')return;if(role==='admin')D.body.toggleAttribute('data-admin-prices-scrolled',scrollY>4);schedulePriceGeometryFrame();},{passive:true});
if(calm&&role==='admin')window.RONA_PRICES_DESIGN_V1?.watchReducedPriceGeometry({D,active:()=>D.body.dataset.lens==='prices'&&!D.body.classList.contains('held'),schedule:schedulePriceGeometryFrame});
const q=new URLSearchParams(location.search),requested=q.get('page')||RONA_LANG.back()||'home';
const first=Object.hasOwn(routes,requested)?requested:Object.keys(routes).find(k=>routes[k]===requested)||'home';
go(first);
if(role==='admin')openPriceMonitor();
if(role==='admin'&&q.get('impersonationEnded')==='1'){
 const url=new URL(location.href);url.searchParams.delete('impersonationEnded');history.replaceState(history.state,'',url);
 const n=$('#T');if(n){n.textContent=({ru:'Сеанс просмотра завершён. Откройте кабинет заново из картотеки.',en:'Preview session ended. Reopen the cabinet from the directory.',zh:'预览会话已结束。请从目录重新打开。'}[locale]||'Сеанс просмотра завершён. Откройте кабинет заново из картотеки.');n.classList.add('on');setTimeout(()=>n.classList.remove('on'),7000);}
}
D.fonts.ready.then(()=>{size();glyph(calm?0:performance.now()/1000)});
addEventListener('resize',()=>{size();if(calm)frame(performance.now());});
requestAnimationFrame(frame);
})();
