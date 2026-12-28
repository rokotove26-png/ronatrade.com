/* RONA cabinet, own version. One live map under everything: a section is a camera move plus three light zones. No libraries, no network. All data are invented. */
(() => {
'use strict';
const D = document, $ = s => D.querySelector(s), M = window.RONA_MAP, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, { sin, cos, PI, min, max, sqrt, hypot, round, log, exp } = Math, TAU = PI * 2, clamp = (v, a = 0, b = 1) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const N = v => String(v).replace(/\B(?=(\d{3})+$)/g, RONA_LANG.th);
/* a file field with its own words: the browser would show them in its own language */
const FILE = (a = '') => `<span class="pick"><input type="file" ${a}><b>${_t("Выбрать файл")}</b><i>${_t("Файл не выбран")}</i></span>`; document.addEventListener('change', e => { if (e.target.type === 'file') e.target.parentNode.querySelector('i').textContent = e.target.files[0]?.name || _t("Файл не выбран"); });
/* ── data ── */
const DEALS=[], TASKS=[], LOG=[], BASES=[], PRICES=[];
const STEPS = [_t("Договор"), _t("Ресурс"), _t("Оплата"), _t("Погрузка"), _t("В пути"), _t("Доставка"), _t("Закрытие")], WORD = { d: _t("Готово"), c: _t("Сейчас"), w: _t("Ждёт"), x: _t("Просрочено"), n: _t("Впереди") };
const I = { home: '<path d="M3 11.5 12 4l9 7.5M5.5 10v10h13V10"/>', prices: '<path d="M20 13.5 13.5 20a2 2 0 0 1-2.8 0L4 13.2V4h9.2l6.8 6.7a2 2 0 0 1 0 2.8Z"/><circle cx="8.5" cy="8.5" r="1.2"/>', apps: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 9h6M9 13h6M9 17h3"/>', deals: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V4h8v3M3 13h18"/>', payments: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>', rail: '<rect x="3" y="8" width="18" height="8" rx="4"/><circle cx="7.5" cy="18.5" r="1.5"/><circle cx="16.5" cy="18.5" r="1.5"/><path d="M10 8V5h4v3"/>', cash: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3"/>', people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.500 20c.5-4 3-6 6.500-6s6 2 6.500 6M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500c2 .8 3.200 2.600 3.500 5.500"/>', bonus: '<circle cx="12" cy="12" r="9"/><path d="m8.500 15.500 7-7"/><circle cx="9" cy="9" r="1.200"/><circle cx="15" cy="15" r="1.200"/>', radio: '<path d="M12 12v9M8.500 15.500a5 5 0 1 1 7 0M5.600 18.400a9 9 0 1 1 12.800 0"/>', stats: '<path d="M4 20V11M10 20V4M16 20v-7M21 20H3"/>', news: '<path d="M4 5h13v15H6a2 2 0 0 1-2-2ZM17 9h3v9a2 2 0 0 1-3 0M8 9h5M8 13h5M8 17h3"/>' };
const ICO = { rail: '<rect x="3" y="4" width="40" height="9" rx="4.500"/><path d="M19 4V2h8v2M1 14.500h44"/><circle cx="10" cy="17" r="1.700"/><circle cx="15.500" cy="17" r="1.700"/><circle cx="30.500" cy="17" r="1.700"/><circle cx="36" cy="17" r="1.700"/>', gas: '<rect x="1" y="4" width="30" height="9" rx="4.500"/><path d="M13 4V2.500h6V4M4 14.500h41M34 14V5h5.500l4 5v4.500"/><circle cx="7" cy="17" r="1.700"/><circle cx="12.500" cy="17" r="1.700"/><circle cx="38.500" cy="17" r="1.700"/>', oil: '<rect x="1" y="4" width="30" height="9" rx="1.500"/><path d="M8.500 4v9M16 4v9M23.500 4v9M3 2h26M4 14.500h41M34 14V5h5.500l4 5v4.500"/><circle cx="7" cy="17" r="1.700"/><circle cx="12.500" cy="17" r="1.700"/><circle cx="38.500" cy="17" r="1.700"/>' };
const ico = h => `<svg class="haul" viewBox="0 0 46 20" aria-hidden="true">${ICO[h]}</svg>`;

const transportOf=x=>x?.v===undefined?'rail':x.v==='rail'||x.v==='road'?x.v:null;
const roadOf=x=>transportOf(x)==='road';
const rawProduct=x=>x?.product_value||x?.source_product||x?.product||x?.product_name||x?.prod||'';
const fuelKind=x=>{const p=String(rawProduct(x)).toUpperCase().trim();return /^(СУГ|LPG|SPBT|СПБТ)(\b|$)/u.test(p)||p.includes('液化石油气')?'gas':/^(АИ|AI|ECO|ЭКО|ДТ|DT|DIESEL|GASOLINE|PETROL)/u.test(p)||p.includes('汽油')||p.includes('柴油')?'oil':null;};
const kindOf=x=>transportOf(x)==='rail'?'rail':roadOf(x)?fuelKind(x):null;
const transportIcon=x=>kindOf(x)?ico(kindOf(x)):'';
const transportLabel=x=>transportOf(x)==='rail'?_t('ЖД'):roadOf(x)?_t('Авто'):_t('Требует проверки');
const transportCountLabel=x=>roadOf(x)?'Машин':'Вагонов';
const transportDocLabel=x=>roadOf(x)?'Накладная CMR':'ГУ-12';
const transportAddressLabel=x=>roadOf(x)?'Адрес выгрузки':'Станция назначения';
const transportAddress=x=>roadOf(x)?x?.destination_address||x?.unloading_address:null;
const transportDoc=x=>roadOf(x)?x?.gu||x?.cmr_number:x?.gu||x?.gu12_number||x?.document_number||x?.rail_document_id;
const knownCount=x=>Number.isSafeInteger(x?.wag)&&x.wag>=0?x.wag:null;
const actualUnits=x=>roadOf(x)?(Array.isArray(x?.vehicles)?x.vehicles:null):transportOf(x)==='rail'?(Array.isArray(x?.wagons)?x.wagons:null):null;
const unitNumber=(x,u)=>roadOf(x)?u?.vehicle_number||u?.vehicleNumber||u?.registration_number||u?.number:u?.wagon_number||u?.wagonNumber;
const knownVolume=x=>knownCount(x)??(actualUnits(x)?.length?actualUnits(x).length:null);
const planningCapacity=x=>roadOf(x)?(fuelKind(x)==='gas'?20:fuelKind(x)==='oil'?25:null):null;
const planningCount=x=>{const c=planningCapacity(x),n=x?.quantity_tonnes_value??x?.source_quantity_tonnes??x?.quantity_tonnes;return c&&validNum(n)&&Number(n)>0?Math.ceil(Number(n)/c):null;};
const planningFields=x=>planningCapacity(x)?[['Плановая норма, т/машину',planningCapacity(x)],['Расчётное число машин (план)',planningCount(x)]]:[];
const roadTimestamp=u=>u?.operationAt||u?.lastPositionAt||u?.event_at||u?.updated_at;
const roadPositionOf=u=>{if(!u||u.projection_stale||!unitNumber({v:'road'},u)||!Number.isFinite(Date.parse(roadTimestamp(u)||''))||UPCASE(u.position_status)!=='CONFIRMED'||!['TRACCAR','CARRIER_CONFIRMED'].includes(UPCASE(u.position_source)))return null;return coords([u.coordinates??[u.longitude,u.latitude]])[0]||null;};
const roadRoutePoints=value=>Array.isArray(value)?(value.every(p=>Array.isArray(p)&&p.length===2&&coords([p]).length===1)?coords(value):[]):[];
const roadMarkerScreen=u=>{const pos=roadPositionOf(u);if(!pos||!G3?.geo)return null;const p=G3.geo(pos),q=G3.city(p[0],p[1],.012);return q&&q[2]>0?q:null;};
const VIA_ROAD_BLOCK='Авто: серверный контракт записи ещё не подтверждён';
let roadAdminCapabilities=null;
const roadPriceReady=()=>roadAdminCapabilities?.road_admin_write_supported===true;
const proposalHasRoad=q=>arr(q?.changes).some(x=>x?.v==='road');
const proposalModeKnown=q=>arr(q?.changes).every(x=>x?.v===undefined||x?.v==='rail'||x?.v==='road');
const priceProposalPermit=q=>proposalModeKnown(q)&&(!proposalHasRoad(q)||roadPriceReady());
const transportWriteSupported=x=>transportOf(x)==='rail'||roadOf(x)&&roadAdminCapabilities?.road_admin_write_supported===true;
const requireTransportWrite=x=>required(transportWriteSupported(x),'TRANSPORT_WRITE_CONTRACT_NOT_CONFIRMED');
const transportIconGroup=(on,gas=false)=>`<div class="via" role="group" aria-label="${T('Как везём')}">${['rail','road'].map(v=>`<button class="key" type="button" data-select-filter="priceVia:${v}" aria-pressed="${on===v}">${ico(v==='rail'?'rail':gas?'gas':'oil')}<span>${T(v==='rail'?'ЖД':'Авто')}</span></button>`).join('')}</div>`;
// Owner-directed staged visual restoration: keep the original visual canon.
// Only explicitly accepted sections may run their existing data bindings.
// Later section-by-section work changes this list, not the public entry or backend.
const CONNECTED_SECTIONS = new Set([]);
const sectionConnected = k => CONNECTED_SECTIONS.has(k);
const stageText = Object.freeze({ru:['Раздел подготовлен','Подключение данных и операций — следующий этап.'],en:['Section ready','Data and operations will be connected in the next stage.'],zh:['页面已就绪','下一阶段将接入数据与操作。']});
const NAV = [['home', _t("Главная")], ['prices', _t("Цены")], ['apps', _t("Заявки"), 1], ['deals', _t("Сделки")], ['payments', _t("Платежи")], ['rail', _t("Онлайн")], ['cash', _t("Касса"), 1], ['people', _t("Клиенты"), 1], ['bonus', _t("Агенты"), 1], ['radio', _t("Радиорубка"), 1], ['stats', _t("Аналитика"), 1], ['news', _t("Новости"), 1]];
/* ── geometry, the same projection as the map file ── */
const rad = PI / 180, proj = ([lo, la]) => { const l = (lo - M.L0) * rad, b = la * rad, b0 = M.B0 * rad, k = sqrt(2 / max(1e-3, 1 + sin(b0) * sin(b) + cos(b0) * cos(b) * cos(l))), R = 3185.5; return [R * k * cos(b) * sin(l), -R * k * (cos(b0) * sin(b) - sin(b0) * cos(b) * cos(l))]; };
const curve = p => { const o = []; for (let i = 0; i < p.length - 1; i++) { const a = p[max(0, i - 1)], b = p[i], c = p[i + 1], d = p[min(p.length - 1, i + 2)]; for (let j = 0; j < 12; j++) { const t = j / 12, f = k => .5 * (2 * b[k] + (c[k] - a[k]) * t * .8 + (6 * (c[k] - b[k]) - (c[k] - a[k]) * 1.6 - (d[k] - b[k]) * .8) * t * t + (-4 * (c[k] - b[k]) + (c[k] - a[k]) * .8 + (d[k] - b[k]) * .8) * t * t * t); o.push([f(0), f(1)]); } } o.push(p[p.length - 1]); return o; };
const P = { shore: new Path2D(), edge: new Path2D(), main: new Path2D(), side: new Path2D(), node: [] };
const delta = (path, a, close) => { let x = a[0], y = a[1]; path.moveTo(x, y); for (let i = 2; i < a.length; i += 2) path.lineTo(x += a[i], y += a[i + 1]); if (close) path.closePath(); };
M.land.forEach(a => delta(P.shore, a, 1)); M.border.forEach(a => delta(P.edge, a)); for (const k of [1, 2]) for (const a of M.rails[k]) { const p = []; for (let i = 0; i < a.length; i += 2) p.push([a[i], a[i + 1]]); curve(p).forEach((q, i) => P[k === 2 ? 'main' : 'side'][i ? 'lineTo' : 'moveTo'](q[0], q[1])); }
const RGB = { ok: '92,226,160', am: '255,190,84', er: '255,98,84', ice: '160,208,255', gr: '131,151,178' };
const measure = d => { const all = d.done.concat(d.left).map(proj), at = proj(d.done[d.done.length - 1]); d.line = curve(all); d.len = [0]; let best = 1e9; d.line.forEach((p, i) => { if (i) d.len.push(d.len[i - 1] + hypot(p[0] - d.line[i - 1][0], p[1] - d.line[i - 1][1])); const q = hypot(p[0] - at[0], p[1] - at[1]); if (q < best) { best = q; d.pos = d.len[i]; } }); d.end = d.len[d.len.length - 1]; d.at2 = at; d.km = round((d.end - d.pos) * 2 / 10) * 10; };
for (const d of DEALS) if (d.done) measure(d);
const point = (d, s) => { let i = 1; while (i < d.len.length - 1 && d.len[i] < s) i++; const t = clamp((s - d.len[i - 1]) / (d.len[i] - d.len[i - 1] || 1)), a = d.line[i - 1], b = d.line[i]; return [mix(a[0], b[0], t), mix(a[1], b[1], t)]; };
/* ── state and the three zones ── */ const UI = {}; /* what a role changes in the common engine */
let lens = 'home', sel = 0, hover = -1, wag = 0, prod = 0, step = 4, pins = [];
const L = $('#L'), C = $('#C'), R = $('#R'), put = (n, h) => { n.innerHTML = h; n.classList.remove('in'); void n.offsetWidth; n.classList.add('in'); n.scrollTop = 0; };
const TITLE={};
const share = d => lens === 'payments' ? (d.pay?.[0]?.[2] === 'ok' && d.sum>0 ? d.pay[0][1] / d.sum : 0) : d.line ? (d.left.length ? d.pos / d.end : 1) : 0;
let list = () => `<ul class="deals">${DEALS.map((d, i) => `<li><button class="deal ${d.c}" data-deal="${i}" aria-current="${lens !== 'home' && i === sel}"><i class="lamp"></i><b>${d.id}</b><em>${d.st}</em><small>${d.client}${_t(", {0}, {1} т", d.prod, N(d.t))}</small><span class="way"><i style="width:${round(share(d) * 100)}%"></i></span></button></li>`).join('')}</ul>`;
const wnum=i=>unitNumber(DEALS[sel],DEALS[sel]?.wagons?.[i])||'—', here=d=>Math.max(0,[...'xcw'].map(q=>String(d.step||'').indexOf(q)).find(i=>i>=0)??0);
const place = () => { C.querySelectorAll('.sheet').forEach((n, i) => { const o = i - step; n.style.setProperty('--o', o); n.style.setProperty('--a', Math.abs(o)); n.style.setProperty('--s', Math.sign(o)); n.style.zIndex = 20 - Math.abs(o); n.classList.toggle('on', !o); n.classList.toggle('r', o > 0); }); C.querySelectorAll('.track li').forEach((n, i) => n.classList.toggle('on', i === step)); };
function pinup() { const box = $('#pins'); box.replaceChildren(); pins = []; const add = (cls, html, o) => { const n = D.createElement('div'); n.className = cls; n.innerHTML = html; box.append(n); pins.push({ n, ...o }); };
  if (X[lens] && !['home','rail','deals','payments'].includes(lens)) { X[lens].pins?.(add); return; }

  if (lens === 'home') DEALS.forEach((d, i) => { if (d.line) add('pin ' + d.c, `<b>${d.id}</b><span>${d.wag} ${_t("ваг.,")} ${d.spot || d.st.toLowerCase()}</span>`, { w: d.at2, off: d.tag || [16, -58], i }); });
  if (lens === 'rail' && DEALS[sel]?.wag && DEALS[sel]?.at2) add('pin wn', `<b>${wnum(wag)}</b><span>${DEALS[sel].at[0]}</span>`, { w: DEALS[sel].at2, off: [18, -64] }); }
function render(all=true,still){ const x=X[lens]; if(!x)return;const [t,s]=TITLE[lens]; D.body.dataset.lens=lens;D.body.style.setProperty('--sec',SEC[lens]);D.body.classList.toggle('inside',inside);backKey();const held=isHeld();D.body.dataset.state=held||STATE[lens]||'';D.body.classList.toggle('held',!!held);D.body.id='page-'+canonical(lens);D.body.classList.add('admin-auth-server-verified');stale();if(held)return hold(held);put(L,headline(t,s)+x.left());put(C,x.mid());put(R,x.right());if(lens==='deals'){place();shuffle()}pinup();lanes();aim();if(lens==='rail')world();}
function lanes() { if (isHeld()) return; const b = C.getBoundingClientRect(); C.querySelectorAll('.lane').forEach((n, i) => { n.style.top = L.querySelectorAll('.deal')[i].getBoundingClientRect().top - b.top + 'px'; }); }
function go(l,d,open,back){l=fromCanonical(l);if(!TITLE[l])return;const was={lens,sel,inside},changed=l!==lens;if(!back&&changed&&L.firstElementChild){trail.push(was);if(trail.length>30)trail.shift()}lens=l;if(changed){sel=0;inside=false;wag=0;hover=-1;born=performance.now();ride=1}if(d!==undefined&&Number.isInteger(d)){sel=d;wag=0;step=DEALS[sel]?here(DEALS[sel]):0}if(open!==undefined&&l==='deals')inside=!!open;D.documentElement.dataset.ronaAdminPage=canonical(l);for(const n of D.querySelectorAll('#N button')){const on=n.dataset.go===l;n.classList.toggle('active',on);on?n.setAttribute('aria-current','page'):n.removeAttribute('aria-current')}try{sessionStorage.setItem('rona.admin.currentPage',canonical(l))}catch{}if(!sectionConnected(l)){DEALS.splice(0);STATE[l]='setup';render();}else {if(changed)refreshDealArray(l);if(changed||!loaded[l]){if(!loaded[l]){STATE[l]='load';render();load(l)}else{refreshDealArray(l);render()}}else render();}if(changed){scrollTo(0,0);const n=$('#N [aria-current]');if(n&&innerWidth<=900)$('#N').scrollTo({left:n.offsetLeft-innerWidth/2+50,behavior:'smooth'})}window.dispatchEvent(new CustomEvent('rona:admin-pagechange',{detail:{page:canonical(l),source:'canonical-design'}}));}
let nt; const say = t => { const n = $('#T'); n.textContent = t; n.classList.add('on'); clearTimeout(nt); nt = setTimeout(() => n.classList.remove('on'), 2600); };
const pick=i=>{const n=DEALS[sel]?.wagons?.length;if(!n)return;wag=clamp(i,0,n-1);render(false)};
window.RONA_ROUTE=(id,r)=>{if(!sectionConnected(lens))return false;const d=DEALS.find(x=>txt(x.raw?.deal_id)===txt(id)||txt(x.raw?.deal_key)===txt(id));if(!d||!transportOf(d)||roadOf(d)||r?.v!==undefined&&r.v!==d.v)return false;const plan=coords(r?.plan),fact=coords(r?.fact);if(plan.length<2&&fact.length<2)return false;delete d.line;d.plan=plan;d.fact=fact;d.done=fact;d.left=coords(r?.remaining);if(Number.isSafeInteger(r?.wag)&&r.wag>=0)d.wag=r.wag;if(typeof r?.gu==='string'&&r.gu.trim())d.gu=E(r.gu);if(Array.isArray(r?.at)&&r.at.every(x=>typeof x==='string'))d.at=r.at.map(E);render(false);return true};
/* ── backgrounds ── */
const map = $('#map'), glc = $('#gl'), fx = $('#fx'), g = map.getContext('2d'), f = fx.getContext('2d'), hot = D.createElement('canvas'), lit = D.createElement('canvas'), sheet = D.createElement('canvas'), hg = hot.getContext('2d'), lg = lit.getContext('2d'); sheet.width = 2048; sheet.height = 1280;
let W = 0, H = 0, dp = 1, cam = null, homeKey = '', hotKey = '', zone = null, born = 0, ride = 1, tip = null, mouse = null, G3 = null, tried = false;
const phone = () => innerWidth <= 900;
function size() { ground(); const r = fx.getBoundingClientRect(); if (W === round(r.width) && H === round(r.height)) return; W = round(r.width); H = round(r.height); dp = min(devicePixelRatio || 1, 1.5); for (const c of [map, fx, hot, lit]) { c.width = round(W * dp); c.height = round(H * dp); } homeKey = hotKey = ''; if (G3) G3.size(W, H, dp); }
function aim() { size(); const m = C.getBoundingClientRect(); zone = phone() ? { x: 14, y: 84, w: W - 28, h: H - 120 } : { x: m.left, y: 96, w: m.width, h: m.bottom - 96 }; if (lens !== 'home' && !(lens === 'rail' && none)) return; const low = phone() ? 0 : 120, h = zone.h - low, k = min(zone.w / 1900, h / 1200); cam = { x: -50, y: -40, k, ox: zone.x + zone.w / 2, oy: zone.y + h / 2, r: min(zone.w, h) / 2 - 4 }; const key = [W, H, k].join(); if (key !== homeKey) { homeKey = key; hotKey = ''; paint(g, cam, dp); } }
const dots = (() => { const t = D.createElement('canvas'); t.width = 9; t.height = 9; const q = t.getContext('2d'); q.fillStyle = 'rgba(158,186,224,.20)'; q.fillRect(0, 0, 1.3, 1.3); return t; })();
function paint(c, a, z0, red, bold = 1) { const k = a.k, z = z0 * k, w = c.canvas.width, h = c.canvas.height; c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, w, h); c.setTransform(z, 0, 0, z, z0 * (a.ox - a.x * k), z0 * (a.oy - a.y * k)); c.lineJoin = c.lineCap = 'round'; const s = (p, col, t) => { c.strokeStyle = col; c.lineWidth = t * bold / k; c.stroke(p); };
  c.fillStyle = red ? 'rgba(190,30,16,.16)' : bold > 1 ? '#15233b' : '#111b2c'; c.fill(P.shore, 'evenodd'); if (!red) { c.save(); c.clip(P.shore, 'evenodd'); c.setTransform(z0 * bold, 0, 0, z0 * bold, 0, 0); c.fillStyle = c.createPattern(dots, 'repeat'); c.fillRect(0, 0, w, h); c.restore(); }
  s(P.edge, red ? 'rgba(255,120,96,.35)' : 'rgba(150,178,216,.22)', .8); s(P.shore, red ? 'rgba(255,150,128,.8)' : 'rgba(168,196,232,.46)', 1); s(P.side, red ? 'rgba(255,170,142,.6)' : 'rgba(172,196,230,.26)', .9); s(P.main, red ? 'rgba(255,214,196,1)' : 'rgba(196,216,242,.46)', 1.3);
  if (!red) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'destination-in'; for (const [x, y, m] of [[w, 0, .14], [0, h, .10]]) { const q = c.createLinearGradient(0, 0, x, y); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(m, '#000'); q.addColorStop(1 - m, '#000'); q.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = q; c.fillRect(0, 0, w, h); } c.globalCompositeOperation = 'source-over'; } }
/* ── rail: the world in 3D; views, flight, mouse ── */
let fly = null, head = 0, seen = 0, view = 'route';
function prepare() { if (tried) return; tried = true; const no = e => { if (e) console.warn(e); none = true; D.body.classList.add('flat'); aim(); }; if (!window.RONA_WORLD) return no(); window.RONA_WORLD(glc).then(g => { if (!g) return no(); G3 = g; G3.size(W, H, dp); D.body.classList.add('world'); if (calm) for (const ms of [30, 500]) setTimeout(() => frame(performance.now()), ms); if (lens === 'rail') { const v = view; world(); if (v !== view) look(v); } }, no); }
let none = false; function world() { prepare(); if (!G3 || !DEALS[sel]) return; const d = DEALS[sel]; if(roadOf(d))d.fact=roadFactFor(d,wag); G3.route(d.plan, d.fact, kindOf(d)||'rail'); seen = performance.now(); look(d.fact?.length||d.plan?.length?'route':roadOf(d)&&d.positionKnown?'train':'world',true); }
const goal = v => { const w = zone.w, h = zone.h - (phone() ? 30 : 110), q = G3.track();const d=DEALS[sel];if(roadOf(d)&&v==='train'){const points=arr(d.wagons).map(roadPositionOf).filter(Boolean).map(G3.geo);if(points.length){const xx=points.map(p=>p[0]),zz=points.map(p=>p[1]),a=min(...xx),b=max(...xx),c=min(...zz),e=max(...zz);return {x:(a+b)/2,z:(c+e)/2,d:clamp(1.28*max((b-a)*G3.focal()/max(w*.86,1),(e-c)*G3.focal()/max(h*.74,1))+3,9,330),y:-.20,p:.86}}} if (v === 'world' || !q) return { x: 40, z: -34, d: phone() ? 330 : clamp(300 * G3.focal() / max(w * 1.45, 700), 150, 330), y: 0, p: 1.02 }; if (v === 'route') return { y: -.20, ...G3.fit(w * .86, h * .74, .86) }; const s = q.end - (G3.fact && G3.fact.length > 1 ? 0 : q.end), a = G3.place(s - .86), t = Math.atan2(a[2], a[3]); let y = t + .86; y = Math.atan2(sin(y), cos(y)); if (Math.abs(y) > PI / 2) y = Math.atan2(sin(t - .86), cos(t - .86)); return { x: a[0], z: a[1], d: phone() ? 7 : 4.1 * clamp(H / 900 * 650 / zone.w, .66, 1.2), y, p: .40, o: .07 }; };
function look(v, start) { view = v; C.querySelectorAll('[data-view]').forEach(n => n.setAttribute('aria-pressed', n.dataset.view === v)); if (!G3) return; const to = goal(v); if (start && ride) Object.assign(G3.cam, goal('world'), { p: 1.02 }); ride = 0; if (calm) { Object.assign(G3.cam, { o: 0 }, to); fly = null; return; } fly = { a: { ...G3.cam }, b: to, t: performance.now(), n: 2300 }; }
{ let grab = null; glc.addEventListener('pointerdown', e => { if (lens !== 'rail' || !G3 || phone()) return; grab = [e.clientX, e.clientY, e.button || e.shiftKey, 0]; glc.setPointerCapture(e.pointerId); }); glc.addEventListener('contextmenu', e => e.preventDefault());
  glc.addEventListener('pointermove', e => { if (!grab) return; const dx = e.clientX - grab[0], dy = e.clientY - grab[1], c = G3.cam; grab[3] += Math.abs(dx) + Math.abs(dy); grab[0] = e.clientX; grab[1] = e.clientY; if (grab[3] < 4) return; if (fly) fly = null; look0(); if (grab[2]) { c.y = clamp(c.y - dx * .005, -1.5, 1.5); c.p = clamp(c.p + dy * .004, .28, 1.35); } else { const k = c.d / G3.focal(), u = -dx * k, v = -dy * k / sin(c.p); c.x = clamp(c.x + u * cos(c.y) + v * sin(c.y), -165, 188); c.z = clamp(c.z - u * sin(c.y) + v * cos(c.y), -112, 64); } });
  const look0 = () => { view = ''; C.querySelectorAll('[data-view]').forEach(n => n.setAttribute('aria-pressed', false)); };
  glc.addEventListener('pointerup', e => { const was = grab; grab = null; if (!was || was[3] > 5) return; const d=DEALS[sel],n = d?.wagons?.length || 0; let best = 34, k = -1; for (let i = 0; i < n; i++) { const p = roadOf(d)?roadMarkerScreen(d.wagons[i]):d.fact?.length>1?G3.wagon(i,head):null; if (!p) continue; const q = roadOf(d)?p:G3.at(...p), r = hypot(q[0] - e.clientX, q[1] - e.clientY); if (r < best) { best = r; k = i; } } if (k >= 0) pick(k); });
  glc.addEventListener('wheel', e => { if (lens !== 'rail' || !G3 || phone()) return; e.preventDefault(); fly = null; look0(); G3.cam.d = clamp(G3.cam.d * exp(clamp(e.deltaY, -120, 120) * .0016), 4.5, 330); }, { passive: false }); }
const flat = p => [cam.ox + (p[0] - cam.x) * cam.k, cam.oy + (p[1] - cam.y) * cam.k];
/* ── the living layer ── */
let last = 0; const ease = t => 1 - Math.pow(1 - clamp(t), 3);
function frame(now) { if (!calm) requestAnimationFrame(frame); if (D.hidden || !zone) return; const dt = clamp((now - last) / 1000, 0, .1); last = now; const t = calm ? 0 : now / 1000, age = calm ? 9 : max(0, now - born) / 1000; f.setTransform(dp, 0, 0, dp, 0, 0); f.clearRect(0, 0, W, H); f.lineCap = f.lineJoin = 'round'; if (lens !== 'rail' && lens !== 'news' && lens !== 'prices' && !(lens === 'home' && !D.body.classList.contains('ways'))) live(t);
  if (isHeld()) { if (lens === 'rail' || lens === 'news' || lens === 'prices' || lens === 'home') live(t); glyph(t); return; }
  if (X[lens] && !['home','rail','payments','deals'].includes(lens)) { X[lens].draw?.(t, age, dt); return; }
  if (lens === 'home' && cam) { towns(flat, cam.k); radar(t); DEALS.forEach((d,i)=>{if(d.line){route(d,i,t,flat);return;}for(const [path,col] of [[d.plan,'rgba(166,197,236,.45)'],[d.fact,'rgba(92,226,160,.8)']])if(path?.length>1)trace(path.map(p=>flat(proj(p))),col,1.8);if(roadOf(d)&&kindOf(d))for(const u of d.wagons){const p=roadPositionOf(u);if(p){const q=flat(proj(p));mini9(f,kindOf(d),q[0]-15,q[1],30,RGB.ice,0)}}}); }
  if (lens === 'rail') rail(t, dt, age); if (lens === 'payments') { streams(t); } if (lens === 'deals' && inside) guilloche(t, age);
  if (lens === 'home' || lens === 'rail' && none) for (const p of pins) { const q = cam && flat(p.w); if (!q) continue; const w = p.n.offsetWidth; p.n.style.transform = `translate(${round(phone() ? clamp(q[0] + p.off[0], 6, W - w - 6) : clamp(q[0] + p.off[0], zone.x - 8, zone.x + zone.w - w + 8))}px,${round(max(6, q[1] + p.off[1]))}px)`; p.n.style.opacity = hover >= 0 && hover !== p.i ? .25 : 1; } }
function towns(at, k) { f.font = '500 13px "Golos Text",Arial,sans-serif'; f.textBaseline = 'middle'; for (const q of M.cities) { if (!q[3] && k < .5) continue; const [x, y] = at([q[1], q[2]]); if (x < zone.x - 14 || x > zone.x + zone.w - 40 || y < 84 || y > zone.y + zone.h - 90) continue; f.fillStyle = 'rgba(214,228,246,.85)'; f.beginPath(); f.arc(x, y, 2, 0, TAU); f.fill(); f.fillStyle = 'rgba(190,208,232,.78)'; f.fillText(q[0], x + 8, y); } }
function radar(t) { const { ox, oy, r } = cam; f.strokeStyle = 'rgba(176,202,238,.15)'; f.lineWidth = 1; for (let i = 1; i < 4; i++) { f.beginPath(); f.arc(ox, oy, r * i / 3, 0, TAU); f.stroke(); } f.strokeStyle = 'rgba(190,212,242,.42)'; f.beginPath(); for (let i = 0; i < 120; i++) { const a = i * TAU / 120, l = i % 10 ? 4 : 9; f.moveTo(ox + cos(a) * r, oy + sin(a) * r); f.lineTo(ox + cos(a) * (r - l), oy + sin(a) * (r - l)); } f.stroke();
  if (!f.createConicGradient) return; if (!hotKey) { paint(hg, cam, dp, true); hotKey = '1'; } const A = calm ? -.9 : (t * TAU / 8) % TAU, cone = (c, a) => { const q = c.createConicGradient(A, ox, oy); for (const [p, v] of a) q.addColorStop(p, v); return q; };
  lg.setTransform(1, 0, 0, 1, 0, 0); lg.globalCompositeOperation = 'copy'; lg.drawImage(hot, 0, 0); lg.globalCompositeOperation = 'destination-in'; lg.setTransform(dp, 0, 0, dp, 0, 0); lg.fillStyle = cone(lg, [[0, 'rgba(0,0,0,0)'], [.6, 'rgba(0,0,0,0)'], [.88, 'rgba(0,0,0,.35)'], [1, '#000']]); lg.fillRect(0, 0, W, H);
  f.save(); f.beginPath(); f.arc(ox, oy, r, 0, TAU); f.clip(); f.drawImage(lit, 0, 0, W, H); f.fillStyle = cone(f, [[0, 'rgba(225,20,8,0)'], [.7, 'rgba(225,20,8,0)'], [1, 'rgba(240,34,18,.30)']]); f.fillRect(ox - r, oy - r, r * 2, r * 2); const g2 = f.createLinearGradient(ox, oy, ox + cos(A) * r, oy + sin(A) * r); g2.addColorStop(0, 'rgba(255,90,66,.1)'); g2.addColorStop(1, 'rgba(255,150,128,.95)'); f.strokeStyle = g2; f.lineWidth = 1.6; f.beginPath(); f.moveTo(ox, oy); f.lineTo(ox + cos(A) * r, oy + sin(A) * r); f.stroke(); f.restore(); }
function bulb(x, y, c, t, r) { const p = calm ? .3 : (t * .55 + r * .1) % 1; f.strokeStyle = `rgba(${c},${(1 - p) * .7})`; f.lineWidth = 1.5; f.beginPath(); f.arc(x, y, r + p * 22, 0, TAU); f.stroke(); const q = f.createRadialGradient(x, y, 0, x, y, r * 4); q.addColorStop(0, `rgba(${c},.55)`); q.addColorStop(1, `rgba(${c},0)`); f.fillStyle = q; f.beginPath(); f.arc(x, y, r * 4, 0, TAU); f.fill(); f.fillStyle = `rgb(${c})`; f.beginPath(); f.arc(x, y, r, 0, TAU); f.fill(); f.fillStyle = 'rgba(255,255,255,.85)'; f.beginPath(); f.arc(x - r * .25, y - r * .3, r * .35, 0, TAU); f.fill(); }
function route(d, i, t, at) { const main = lens === 'home' ? (hover < 0 ? .8 : hover === i ? 1 : .18) : 1, c = RGB[d.c], w = lens === 'home' ? 2.4 : 3.6; const part = (a, b) => { f.beginPath(); d.line.forEach((p, j) => { const s = d.len[j]; if (s < a - .01 || s > b + .01) return; f.lineTo(...at(p)); }); };
  f.globalAlpha = main; if (d.left.length) { part(d.pos, d.end); f.setLineDash([2, 7]); f.strokeStyle = 'rgba(214,228,246,.8)'; f.lineWidth = w * .8; f.stroke(); f.setLineDash([]); const e = at(d.line[d.line.length - 1]); f.strokeStyle = 'rgba(230,240,252,.9)'; f.lineWidth = 1.6; f.beginPath(); f.arc(e[0], e[1], 5, 0, TAU); f.stroke(); }
  if (d.pos > 1) { part(0, d.pos); f.strokeStyle = `rgba(${c},.22)`; f.lineWidth = w * 3; f.stroke(); f.strokeStyle = `rgba(${c},.95)`; f.lineWidth = w; f.stroke(); if (!calm && main > .5) for (let j = 0; j < 3; j++) { const p = at(point(d, ((t * .07 + j / 3) % 1) * d.pos)); f.fillStyle = 'rgba(255,255,255,.9)'; f.beginPath(); f.arc(p[0], p[1], w * .62, 0, TAU); f.fill(); } }
  if (lens === 'home') bulb(...at(d.at2), c, t, 5); f.globalAlpha = 1; }
function rail(t, dt, age) { const d = DEALS[sel]; if(!d)return; if (!G3) { if (none && cam) { towns(flat, cam.k); if (d.line) route(d, sel, t, flat); } else if (!none) { f.font = '500 16px "Golos Text",Arial,sans-serif'; f.textAlign = 'center'; f.textBaseline = 'middle'; f.fillStyle = 'rgba(198,216,240,.9)'; f.fillText(_t("Загружаю карту мира"), zone.x + zone.w / 2, H * .45); f.textAlign = 'left'; } return; }
  const c = G3.cam, now = performance.now(); if (fly) { const u = clamp((now - fly.t) / fly.n), k = u * u * u * (u * (u * 6 - 15) + 10), { a, b } = fly; c.x = mix(a.x, b.x, k); c.z = mix(a.z, b.z, k); c.y = mix(a.y, b.y, k); c.p = mix(a.p, b.p, k); c.o = mix(a.o || 0, b.o || 0, k); c.d = exp(mix(log(a.d), log(b.d), k)); if (u >= 1) fly = null; }
  const q = G3.track(), end = G3.fact ? G3.fact.end : 0, go = calm ? 1 : clamp((now - seen - 900) / 3400), e2 = go < .5 ? 2 * go * go : 1 - Math.pow(-2 * go + 2, 2) / 2; head = end * e2; const p = q && G3.place(head), ph = phone(), ox = (zone.x + zone.w / 2) / W * 2 - 1, oy = 1 - (ph ? .56 : (96 + (H - 96 - 130) * (.53 + (c.o || 0))) / H) * 2;
  G3.draw({ t, sway: calm || fly ? 0 : sin(t * .16) * .045, ox, oy, at: p, wave: calm ? .3 : (t / 6) % 1, head, n: d.fact?.length>1&&transportOf(d)==='rail'?(d.wag||0):0, sel: wag });
  if(roadOf(d)&&kindOf(d)){for(let i=0;i<d.wagons.length;i++){const q=roadMarkerScreen(d.wagons[i]);if(!q||!Number.isFinite(q[0])||!Number.isFinite(q[1]))continue;const width=i===wag?45:33;mini9(f,kindOf(d),q[0]-width/2,q[1],width,RGB.ice,0);if(i===wag){f.save();f.font='600 12px Arial,sans-serif';f.textAlign='center';f.fillStyle='#fff';f.fillText(unitNumber(d,d.wagons[i]),q[0],q[1]-22);f.restore();}}}
  /* names of towns, without overlaps */
  const used = [], put = (x, y, w) => { const b = [x, y - 11, x + w, y + 11]; if (used.some(u => b[0] < u[2] && b[2] > u[0] && b[1] < u[3] && b[3] > u[1])) return false; used.push(b); return true; }, tag = pins[0]; let tp = null; if (tag && d.wagons?.length && d.fact?.length>1 && !roadOf(d)) { const w = G3.wagon(wag, head), s = G3.at(w[0], w[1] + G3.step() * .36, w[2]), tw = tag.n.offsetWidth, th = tag.n.offsetHeight, x = clamp(s[0] - tw * .5, zone.x, zone.x + zone.w - tw), y = clamp(s[1] - th - 74, 78, H - 220); tp = [s, x, y, tw, th]; used.push([x - 6, y - 4, x + tw + 6, s[1]]); tag.n.style.transform = `translate(${round(x)}px,${round(y)}px)`; tag.n.style.opacity = 1; f.strokeStyle = 'rgba(255,255,255,.75)'; f.lineWidth = 1.2; f.beginPath(); f.moveTo(clamp(s[0], x + 10, x + tw - 10), y + th); f.lineTo(s[0], s[1]); f.stroke(); }
  f.font = '500 13px "Golos Text",Arial,sans-serif'; f.textBaseline = 'middle'; const last = d.plan && d.plan[d.plan.length - 1]; if (last) { const g0 = G3.geo(last), s = G3.at(g0[0], G3.ground(...g0) + G3.lift(), g0[1]), r = calm ? .5 : (t * .6) % 1; f.strokeStyle = `rgba(190,222,255,${.9 * (1 - r)})`; f.lineWidth = 1.6; f.beginPath(); f.ellipse(s[0], s[1], 6 + r * 22, (6 + r * 22) * sin(c.p), 0, 0, TAU); f.stroke(); f.fillStyle = '#eaf4ff'; f.beginPath(); f.arc(s[0], s[1], 4.5, 0, TAU); f.fill(); const n = d.base.replace(/^\S+ /, ''); f.font = '600 16px Geologica,Arial,sans-serif'; const w = f.measureText(n).width, lx = s[0] + 13 + w > zone.x + zone.w ? s[0] - 13 - w : s[0] + 13; if ((d.left.length || !d.wag) && put(lx - 1, s[1], w + 6)) { f.shadowColor = '#050a14'; f.shadowBlur = 8; f.fillStyle = '#fff'; f.fillText(n, lx, s[1]); f.shadowBlur = 0; } f.font = '500 13px "Golos Text",Arial,sans-serif'; }
  const lg = C.querySelector('.legend'), low = lg ? lg.getBoundingClientRect().top - 12 : H - 190, names = window.RONA_WORLD_DATA.cities, skip = d.base.replace(/^\S+ /, ''); f.shadowColor = '#050a14'; f.shadowBlur = 6; for (const r of [1, 2, 3]) { if (r === 2 && c.d > 190 || r === 3 && c.d > 34) break; for (const n of names) { if (n[3] !== r || n[0] === skip || d.at && n[0] === d.at?.[0]||'—') continue; const g0 = G3.geo([n[1], n[2]]), s = G3.city(g0[0], g0[1]); if (s[2] < 0 || s[2] > c.d * 2.6 || s[0] < zone.x - 30 || s[0] > zone.x + zone.w - 30 || s[1] < 84 || s[1] > (ph ? H - 20 : low)) continue; const w = f.measureText(n[0]).width; if (s[0] + w + 8 > zone.x + zone.w + 14 || !put(s[0] + 6, s[1], w + 8)) continue; const o = clamp(2.4 - s[2] / c.d, .3, 1); f.fillStyle = `rgba(226,238,252,${.95 * o})`; f.beginPath(); f.arc(s[0], s[1], 2.2, 0, TAU); f.fill(); f.fillStyle = `rgba(198,216,240,${.9 * o})`; f.fillText(n[0], s[0] + 8, s[1]); } } f.shadowBlur = 0; }
/* deals: the protective pattern of a contract, it slowly breathes */
function guilloche(t, age) { const x0 = -40, x1 = W + 40, y = zone.y + zone.h * (phone() ? .42 : .40), u = ease(age / 1.6), n = 54, cx = zone.x + zone.w / 2, wd = phone() ? W * .62 : zone.w * .66; const q = f.createLinearGradient(0, 0, W, 0); q.addColorStop(0, 'rgba(96,130,180,.05)'); q.addColorStop(.32, 'rgba(130,168,222,.34)'); q.addColorStop(.52, 'rgba(159,176,255,.40)'); q.addColorStop(.70, 'rgba(130,168,222,.34)'); q.addColorStop(1, 'rgba(96,130,180,.05)'); f.strokeStyle = q; f.lineWidth = .7; const T = t * .12;
  for (let i = 0; i < n; i++) { const a = i / n * TAU; f.beginPath(); for (let x = x0; x <= x1; x += 12) { const s = (x - cx) / wd * .5, e = (.05 + .95 * Math.pow(cos(clamp(Math.abs(s) * 2) * PI / 2), 1.6)) * u, v = sin(s * 9 + a + T) * .62 + sin(s * 17 - a * 2 + T * 1.6) * .27 + sin(s * 5 + a * 3 - T) * .20; f.lineTo(x, y + v * e * min(H * .36, 330)); } f.stroke(); } }
/* money of every deal: one ribbon splits into what has come, what is awaited and what comes later; its width is the share of the sum */
function flow(t) { if (phone()) return; const rows = L.querySelectorAll('.deal'); C.querySelectorAll('.lane').forEach((n, i) => { const a = rows[i].getBoundingClientRect(), x0 = a.right + 8, y0 = a.top + 41, d = DEALS[i], full = 34, on = i === sel ? 1 : .62; let y = y0 - full / 2; const ps = [...n.children]; if(!Number.isFinite(d?.sum)||d.sum<=0)return; d.pay.forEach((p, j) => { if(p[1]<=0||!ps[p[3]])return; const h = max(3, full * p[1] / d.sum), b = ps[p[3]].getBoundingClientRect(), x1 = b.left - 14, y1 = b.top + b.height / 2, ya = y + h / 2, m = (x0 + x1) / 2, c = RGB[p[2]], h2 = min(h, 20); y += h; const q = f.createLinearGradient(x0, 0, x1, 0); q.addColorStop(0, `rgba(${c},${.10 * on})`); q.addColorStop(1, `rgba(${c},${.62 * on})`); f.fillStyle = q; f.beginPath(); f.moveTo(x0, ya - h / 2); f.bezierCurveTo(m, ya - h / 2, m, y1 - h2 / 2, x1, y1 - h2 / 2); f.lineTo(x1, y1 + h2 / 2); f.bezierCurveTo(m, y1 + h2 / 2, m, ya + h / 2, x0, ya + h / 2); f.fill(); f.fillStyle = `rgb(${c})`; f.fillRect(x1, y1 - h2 / 2, 3, h2);
  const nz = Math.floor((x1 - x0) / 44); if (!calm && p[2] === 'ok') for (let z = 0; z < min(7, nz); z++) { const s = (t * .11 + z / min(7, nz)) % 1, w = 1 - s, bx = w * w * w * x0 + 3 * w * w * s * m + 3 * w * s * s * m + s * s * s * x1, by = w * w * w * ya + 3 * w * w * s * ya + 3 * w * s * s * y1 + s * s * s * y1; f.globalAlpha = sin(s * PI); f.font = `600 ${clamp(h * .72, 11, 17)}px "Segoe UI",Arial,sans-serif`; f.textAlign = 'center'; f.textBaseline = 'middle'; f.fillStyle = 'rgba(240,255,248,.95)'; f.fillText(COIN[d.cur]?.[0]||d.cur, bx, by + 1); f.textAlign = 'left'; f.globalAlpha = 1; } }); }); }
/* ══ the look shared by both cabinets: the digital world under everything, a colour for every section, money flows, the exchange chart ══ */
const SEC = { home: '#7fb2ee', prices: '#ff7a66', apps: '#ffbe54', deals: '#9fb0ff', payments: '#5ce2a0', rail: '#6fc3ff', cash: '#58d6c8', people: '#c9a2ff', bonus: '#ffa25e', radio: '#ff86a2', stats: '#7fd0ff', news: '#d8c9a0', msgs: '#f0d9a8', firms: '#c9a2ff' }, rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join();
/* the digital world: land made of light points, railways as a thin net. Drawn once for a window size */
const bgc = $('#bg'); let cells = [], nets = [], groundKey = '';
function ground() { const w = innerWidth, h = innerHeight, Q = window.RONA_WORLD_DATA, key = w + 'x' + h; if (!Q || key === groundKey) return; groundKey = key; const q = min(devicePixelRatio || 1, 1.5), c = bgc.getContext('2d'), st = 9, sx = max(w / 150, h / 88), mer = la => -log(Math.tan(PI / 4 + clamp(la, -78, 82) * PI / 360)) * 180 / PI, y0 = mer(47), at = (lo, la) => [w / 2 + (lo - 62) * sx, h * .47 + (mer(la) - y0) * sx]; bgc.width = round(w * q); bgc.height = round(h * q); c.setTransform(q, 0, 0, q, 0, 0); c.clearRect(0, 0, w, h);
  const nx = Math.ceil(w / st), ny = Math.ceil(h / st), m = D.createElement('canvas'); m.width = nx; m.height = ny; const mc = m.getContext('2d', { willReadFrequently: true }), path = l => { let x = 0, y = 0; for (let i = 0; i < l.length; i += 2) { x += l[i]; y += l[i + 1]; const p = at(x / Q.K, y / Q.K); mc[i ? 'lineTo' : 'moveTo'](p[0] / st, p[1] / st); } mc.closePath(); }; mc.beginPath(); Q.land.forEach(path); mc.fill('evenodd'); const px = mc.getImageData(0, 0, nx, ny).data; cells = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = (i + .5) * st, y = (j + .5) * st; if (px[(j * nx + i) * 4 + 3] > 120) { const v = clamp(.5 + .32 * sin(i * .21 + j * .13) + .28 * sin(i * .07 - j * .19 + 2) + .22 * sin(i * 12.9 + j * 78.2)), s = 1.3 + 1.5 * v; c.fillStyle = `rgba(156,192,240,${.10 + .30 * v})`; c.fillRect(x - s / 2, y - s / 2, s, s); cells.push([x, y, v]); } else if (i % 3 === 0 && j % 3 === 0) { c.fillStyle = 'rgba(150,184,230,.09)'; c.fillRect(x - .5, y - .5, 1, 1); } }
  nets = Q.rails.map(l => l.map(p => at(p[0], p[1]))).map(l => { const d = [0]; for (let i = 1; i < l.length; i++) d.push(d[i - 1] + hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1])); return { l, d, n: d[d.length - 1] }; }).filter(o => o.n > 60); c.lineWidth = 1; c.strokeStyle = 'rgba(170,206,250,.13)'; for (const o of nets) { c.beginPath(); o.l.forEach(p => c.lineTo(p[0], p[1])); c.stroke(); } }
/* quiet life: single points light up, squares of data go along the net at an even pace */
function live(t) { if (phone() || !cells.length) return; const c = rgb(SEC[lens] || '#7fb2ee'); for (let i = 0; i < 54; i++) { const u = calm ? .5 : (t * .11 + i * .618) % 1, q = cells[((i + (calm ? 0 : Math.floor(t * .11 + i * .618) * 13)) * 7919) % cells.length]; f.fillStyle = `rgba(${c},${.75 * sin(u * PI)})`; f.fillRect(q[0] - 2, q[1] - 2, 4, 4); } if (calm || !nets.length) return; for (let i = 0; i < 16; i++) { const o = nets[(i * 5) % nets.length], s = (t * 15 + i * 137) % o.n; let k = 1; while (k < o.d.length - 1 && o.d[k] < s) k++; const u = (s - o.d[k - 1]) / (o.d[k] - o.d[k - 1] || 1), x = mix(o.l[k - 1][0], o.l[k][0], u), y = mix(o.l[k - 1][1], o.l[k][1], u); f.fillStyle = `rgba(${c},.18)`; f.fillRect(x - 5, y - 5, 10, 10); f.fillStyle = 'rgba(255,255,255,.7)'; f.fillRect(x - 1.5, y - 1.5, 3, 3); } }
/* the title of a section with its own colour and sign */
const headline = (t, s) => `<div class="head"><span class="badge"><svg viewBox="0 0 24 24" aria-hidden="true">${I[lens]}</svg></span><div><h1>${t}</h1><p class="sub">${s}</p></div></div>`;

/* money: five flows, every one in its own currency; coins and sums go along them at an even pace, as on the tape of an exchange */
const COIN = { USD: ['$', '92,226,160'], RUB: ['₽', '140,196,255'], EUR: ['€', '255,200,104'], CNY: ['¥', '255,128,110'], KZT: ['₸', '110,220,214'] };
function streams(t) { const ph = phone(), n = ph ? 2 : 5, sums = { USD: [], RUB: [] }; for (const d of rows('payments')) for (const k of ['verified_received','due_now','future_conditional']) {const m=d[k];if(UPCASE(m?.status)==='AUTHORITATIVE'&&validNum(m.amount)&&m.currency)(sums[m.currency]||=[]).push(`${N(m.amount)} ${m.currency}`);}
  f.lineWidth = 1; f.strokeStyle = 'rgba(150,184,230,.07)'; f.beginPath(); for (let x = W / 2 % 64; x < W; x += 64) { f.moveTo(x, 80); f.lineTo(x, H); } f.stroke();
  Object.entries(COIN).slice(0, n).forEach(([cur, [sign, c]], r) => { const y0 = ph ? H * (.35 + r * .4) : H * [.142, .665, .213, .735, .845][r], Y = x => y0 + sin(x * .0030 + r * 1.9 + t * .05) * 9 + sin(x * .0071 - r) * 4, half = ph ? 10 : 17;
    /* a ribbon of light lines that slowly turns */
    const g0 = f.createLinearGradient(0, 0, W, 0); for (const [p, a] of [[0, .30], [.5, .16], [1, .34]]) g0.addColorStop(p, `rgba(${c},${a})`); f.strokeStyle = g0; f.lineWidth = 1; for (let j = -4; j <= 4; j++) { f.beginPath(); for (let x = -20; x <= W + 20; x += 20) f.lineTo(x, Y(x) + j / 4 * half * (.62 + .38 * cos(x * .0044 + r * 1.3 + t * .16))); f.stroke(); }
    const list = sums[cur] && sums[cur].length ? sums[cur].length > 1 ? sums[cur] : [sums[cur][0], cur] : [cur], gap = ph ? 150 : 226, run = calm ? 0 : t * (17 + r * 3), k0 = Math.floor(run / gap); f.textBaseline = 'middle';
    for (let k = -2; k * gap < W + gap; k++) { const x = k * gap + run % gap, y = Y(x), id = ((k - k0) % list.length + list.length) % list.length, a = clamp((x + 60) / 160) * clamp((W + 60 - x) / 160), R0 = ph ? 9 : 13, g1 = f.createRadialGradient(x - R0 * .3, y - R0 * .4, 0, x, y, R0); g1.addColorStop(0, `rgba(${c},.62)`); g1.addColorStop(1, `rgba(${c},.14)`); f.globalAlpha = a; f.fillStyle = 'rgba(9,14,24,.88)'; f.beginPath(); f.arc(x, y, R0, 0, TAU); f.fill(); f.fillStyle = g1; f.fill(); f.strokeStyle = `rgba(${c},.85)`; f.lineWidth = 1.2; f.stroke(); f.textAlign = 'center'; f.fillStyle = '#fff'; f.font = `600 ${ph ? 11 : 16}px "Segoe UI",Arial,sans-serif`; f.fillText(sign, x, y + 1); if (!ph) { f.textAlign = 'left'; f.font = '500 14px Geologica,Arial,sans-serif'; f.fillStyle = `rgba(${c},.72)`; f.fillText(list[id], x + R0 + 9, y + 1); } f.globalAlpha = 1; } f.textAlign = 'left'; }); }

let inside = false; const trail = [];
UI.who ||= d => d.client; UI.load ||= d => [_t("Груз"), `${d.prod}${_t(", {0} т", N(d.t))}`];
const shuffle = () => { const all = [...C.querySelectorAll('.card')], a = all.filter((n, i) => { const v = !UI.show || UI.show(i); n.hidden = !v; return v; }), s = max(0, a.findIndex(n => +n.dataset.open === sel)); C.querySelector('.file')?.style.setProperty('--n', a.length); a.forEach((n, i) => { const o = (i - s + a.length) % a.length; n.style.setProperty('--o', o); n.style.zIndex = 30 - o; n.classList.toggle('on', !o); n.classList.toggle('far', o > 4); }); };
const crumb = d => `<div class="crumb"><button class="key" data-all>${_t("‹ Все сделки")}</button></div>`;
const goBack = () => { const p = trail.pop(); if (p) go(p.lens, p.sel, p.inside, true); }, backKey = () => { const n = $('#back'); if (n) n.hidden = !trail.length; };
D.addEventListener('click', e => { const n = e.target.closest('[data-open],[data-all],#back'); if (!n) return; if (n.id === 'back') goBack(); else if ('all' in n.dataset) go('deals', undefined, false); else go('deals', +n.dataset.open, true); });

/* the logo lives: a soft red light behind it, a gleam that runs along the letters, small glints */
{ const n = $('.lv i'); if (n && window.RONA_LOGO) { n.style.webkitMaskImage = n.style.maskImage = `url(${window.RONA_LOGO})`; n.parentNode.classList.add('on'); } }

/* leaving: the cabinet goes dark like a switched-off monitor, the logo goes out last, only then the site opens. The portal may set window.RONA_LOGOUT = async () => {...}: it is called at once, and the site opens after it has finished */
{ const b = $('#exit'); let gone = false; const back = () => { gone = false; D.body.classList.remove('off'); };
  b?.addEventListener('click', async () => { if (gone) return; gone = true; $('#box')?.close?.(); D.activeElement?.blur?.(); D.body.classList.add('off'); const dark = new Promise(r => setTimeout(r, calm ? 500 : 3600)); try { await Promise.all([dark, window.RONA_LOGOUT?.()]); } catch (e) { back(); say(_t("Выйти не получилось, попробуйте ещё раз")); return; } location.assign(b.dataset.to); });
  addEventListener('pageshow', e => { if (e.persisted) back(); }); }

/* coming in from the login window: the cabinet lights up piece by piece (the class is set in the head of the page) */
{ const h = D.documentElement; if (h.classList.contains('in')) { try { history.replaceState(null, '', location.href.split('#')[0]); } catch {} setTimeout(() => h.classList.remove('in'), 2600); } }


/* ══ a section without data. Five different things that must never look alike: nothing yet (empty), on its way (load), failed (error), not allowed (denied), old figures (stale).
   The portal says what it knows: RONA_STATE('deals', 'load'), RONA_STATE('deals', 'stale', { at: '28.12.2026, 10:15' }), RONA_STATE('deals', null) when the data are there; '*' means every section.
   «Повторить» calls window.RONA_RETRY(section) ══ */
const STATE = {}, HOLD = { empty: {
  home: [_t("Активных сделок нет"), _t("Здесь будет всё, что требует решения."), 'apps', _t("Открыть заявки")], prices: [_t("Прайс не опубликован"), _t("После публикации здесь появятся цены по странам, заводам и базисам.")], apps: [_t("Заявок нет"), _t("Здесь появится первая же заявка клиента.")], deals: [_t("Сделок нет"), _t("Сделка появится, когда вы примете заявку клиента."), 'apps', _t("Открыть заявки")], payments: [_t("Платежей нет"), _t("Здесь будут поступления и ожидаемые оплаты по сделкам."), 'deals', _t("Открыть сделки")], rail: [_t("Вагонов в пути нет"), _t("Поезд появится на карте после погрузки."), 'deals', _t("Открыть сделки")], cash: [_t("Операций нет"), _t("За этот период деньги не приходили и не уходили.")], people: [_t("Клиентов нет"), _t("Здесь будут компании, их договоры и доступы.")], bonus: [_t("Расчётов с агентами нет"), _t("Вознаграждение появится со сделкой, у которой есть агент.")], radio: [_t("Сообщений нет"), _t("Напишите первое: форма рядом.")], stats: [_t("Котировок нет"), _t("График построится, как только придут данные источника.")], news: [_t("Свежих новостей нет"), _t("Выпуск соберётся, когда источник пришлёт первые статьи.")] },
  what: { home: _t("главную"), prices: _t("цены"), apps: _t("заявки"), deals: _t("сделки"), payments: _t("платежи"), rail: _t("движение вагонов"), cash: _t("операции по счетам"), people: _t("клиентов"), bonus: _t("расчёты с агентами"), radio: _t("сообщения"), stats: _t("котировки"), news: _t("новости"), msgs: _t("сообщения"), firms: _t("компании") } };
const isHeld = () => { const s = STATE[lens]; return s && s !== 'stale' ? s : UI.bare?.(lens) ? 'empty' : ''; };
const NOSUB = { home: '', prices: _t("USD за 1 тонну") };
/* the sign of the section made of light points; the same points as in the world under the cabinet */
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
function hold(z) { const [t, s] = TITLE[lens], w = HOLD.what[lens], e = HOLD.empty[lens] || []; let h, p, b = '';
  if (z === 'setup') { [h,p]=stageText[RONA_LANG?.lang]||stageText.ru; } else if (z === 'empty') { h = e[0]; p = e[1]; if (e[3]) b = `<button class="key r" ${/^[a-z]+$/.test(e[2]) && TITLE[e[2]] ? 'data-go' : 'data-c'}="${e[2]}">${e[3]}</button>`; } else if (z === 'load') { h = `${_t("Загружаем")} ` + w; p = _t("Обычно это занимает несколько секунд."); } else if (z === 'error') { h = `${_t("Не удалось загрузить")} ` + w; p = _t("Данные не пришли из-за сбоя связи. Попробуйте ещё раз."); b = `<button class="key r" data-retry>${_t("Повторить")}</button>`; } else { h = _t("Раздел закрыт для вашей учётной записи"); p = UI.bare ? _t("Права на просмотр не выданы. Обратитесь в RONA Trade.") : _t("Права на просмотр не выданы. Обратитесь к главному администратору."); if (lens !== 'home') b = `<button class="key" data-go="home">${_t("На главную")}</button>`; }
  const write = z === 'empty' && (lens === 'msgs' || lens === 'radio'); L.classList.remove('quiet'); C.classList.remove('quiet'); put(L, headline(t, lens in NOSUB ? NOSUB[lens] : s) + (z === 'load' ? '<ul class="bones" aria-hidden="true"><li></li><li></li><li></li><li></li></ul>' : '')); put(C, `<div class="hold" role="${z === 'error' ? 'alert' : 'status'}"${z === 'load' ? ' aria-busy="true"' : ''}><canvas class="glyph" aria-hidden="true"></canvas><h2>${h}</h2><p>${p}</p>${b}</div>`); if(write)put(R,X[lens].right());else if(z==='empty'&&lens==='people')put(R,accessActions());else R.innerHTML=''; $('#pins').replaceChildren(); pins = []; aim(); glyph(calm ? 0 : performance.now() / 1000); }
/* the figures are old: they stay on the screen, with the time and a way to ask again */
let oldAt = ''; function stale() { let n = $('#stale'); const on = STATE[lens] === 'stale'; if (!n) { if (!on) return; n = D.createElement('div'); n.id = 'stale'; n.setAttribute('role', 'status'); D.body.append(n); } n.hidden = !on; if (on) n.innerHTML = `<i class="lamp am"></i><span>${_t("Данные на {0}. Новые ещё не пришли", oldAt)}</span><button class="key" data-retry>${_t("Повторить")}</button>`; }
window.RONA_STATE = (k, s, q = {}) => { k=fromCanonical(k);for (const n of k === '*' ? NAV.map(x => x[0]) : [k]) if (!sectionConnected(n)) STATE[n]='setup'; else if (s && s !== 'ready') STATE[n] = s; else delete STATE[n]; if (q.at) oldAt = q.at; if (L.firstElementChild && (k === '*' || k === lens)) { born = performance.now(); render(true); } };
D.addEventListener('click', e => { if (!e.target.closest('[data-retry]')) return; const k = lens; if (window.RONA_RETRY) return window.RONA_RETRY(k);  });
/* the signs are prepared beforehand, so that a section without data opens with its picture at once */
setTimeout(() => { for (const [k] of NAV) signOf(k, I[k]); signOf('lock', LOCK); }, 700);

/* ══ seven more sections. X[name] = { left, mid, right, pins, draw, act, hit, ch }. Left: what to choose. Centre: the picture. Right: the chosen thing and its actions ══ */
const item = (c, a, b, st, sm, on, pct) => `<li><button class="deal ${c}" data-x="${a}" aria-current="${!!on}"><i class="lamp"></i><b>${b}</b><em>${st}</em><small>${sm}</small>${pct == null ? '' : `<span class="way"><i style="width:${round(clamp(pct) * 100)}%"></i></span>`}</button></li>`;
const facts = a => `<dl class="facts">${a.filter(Boolean).map(([k, v, big]) => `<dt>${k}</dt><dd${big ? ' class="big"' : ''}>${v}</dd>`).join('')}</dl>`;
const key = (a, t, red) => `<button class="key${red ? ' r' : ''}" data-x="${a}">${t}</button>`, keys = (...a) => `<div class="keys">${a.filter(Boolean).join('')}</div>`;
const money = (v, c) => (v < 0 ? '−' : '') + N(Math.abs(round(v))) + (c ? '\u00a0' + c : ''), brief = v => Math.abs(v) >= 1e7 ? _f((v / 1e6).toFixed(2)) + `\u00a0${_t("млн")}` : money(v);
const ICE = '160,208,255', FT = '"Golos Text",Arial,sans-serif', FD = 'Geologica,Arial,sans-serif';
const text = (s, x, y, o = {}) => { f.font = `${o.w || 500} ${o.s || 13}px ${o.d ? FD : FT}`; f.textAlign = o.a || 'left'; f.textBaseline = o.b || 'middle'; f.fillStyle = o.c || 'rgba(190,208,232,.9)'; f.fillText(s, x, y); f.textAlign = 'left'; };
const poly = (p, fill, line, w = 1) => { f.beginPath(); p.forEach((q, i) => f[i ? 'lineTo' : 'moveTo'](q[0], q[1])); f.closePath(); if (fill) { f.fillStyle = fill; f.fill(); } if (line) { f.strokeStyle = line; f.lineWidth = w; f.stroke(); } };
const trace = (p, col, w) => { f.beginPath(); p.forEach((q, i) => f[i ? 'lineTo' : 'moveTo'](q[0], q[1])); f.strokeStyle = col; f.lineWidth = w; f.stroke(); };
const glow = (p, c, w, a = 1) => { trace(p, `rgba(${c},${.13 * a})`, w * 5); trace(p, `rgba(${c},${.28 * a})`, w * 2.3); trace(p, `rgba(${c},${a})`, w); };
/* a small camera: x to the right, y up, z away */
const lens3 = (cx, cy, s, yaw, pit, dist) => (x, y, z) => { const a = x * cos(yaw) + z * sin(yaw), b = z * cos(yaw) - x * sin(yaw), u = y * cos(pit) + b * sin(pit), v = b * cos(pit) - y * sin(pit), k = dist / (dist + v); return [cx + a * s * k, cy - u * s * k, k]; };
/* a glass bar with a side and a top */
const bar = (x, y, w, h, c, a = 1) => { if (h < 0) { y += h; h = -h; } const d = min(w * .30, 14), e = d * .62, q = f.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, `rgba(${c},${.92 * a})`); q.addColorStop(1, `rgba(${c},${.34 * a})`); f.fillStyle = q; f.fillRect(x, y, w, h); poly([[x + w, y], [x + w + d, y - e], [x + w + d, y + h - e], [x + w, y + h]], `rgba(${c},${.30 * a})`); poly([[x, y], [x + d, y - e], [x + w + d, y - e], [x + w, y]], `rgba(${c},${.62 * a})`); f.fillStyle = `rgba(255,255,255,${.34 * a})`; f.fillRect(x, y, w, 1.2); };
const pinAt = (p, x, y) => { const w = p.n.offsetWidth, h = p.n.offsetHeight; p.n.style.transform = `translate(${round(clamp(x, phone() ? 4 : zone.x - 20, (phone() ? W - 4 : zone.x + zone.w + 20) - w))}px,${round(clamp(y, 6, H - h - 6))}px)`; };
const ease2 = dt => calm ? 1 : 1 - Math.exp(-dt * 5);
/* the window for long forms and lists */
const box = (t, h) => { let n = $('#box'); if (!n) { n = D.createElement('dialog'); n.id = 'box'; D.body.append(n); n.addEventListener('click', e => { if (e.target === n) n.close(); }); } n.innerHTML = `<h1>${t}</h1>${h}<button class="key shut" data-shut>${_t("Закрыть")}</button>`; n.showModal(); n.scrollTop = 0; };
const field = (t, v = '', o = '') => `<label><span>${t}</span><input value="${v}" ${o}></label>`, pickOne = (t, a, v, ch = '') => `<label><span>${t}</span><select ${ch ? `data-ch="${ch}"` : ''}>${a.map(x => `<option${x === v ? ' selected' : ''}>${x}</option>`).join('')}</select></label>`;
const X = {};

I.documents=I.apps; SEC.documents=SEC.deals; if(sectionConnected('documents'))NAV.splice(4,0,['documents',_t('Документы')]); HOLD.empty.documents=[_t('Документов нет'),_t('Здесь будут документы сделок')]; HOLD.what.documents=_t('документы');
/* Real authenticated data and operations. No original UI / sample business data. */
  const ANALYTIC_KEYS=['AI92','AI95','DT','LPG'];
  function referenceMonth(payload){
    const date=String(payload?.latestTradeDate||payload?.cutoff||'');
    if(/^\d{2}\.\d{2}\.\d{4}$/.test(date))return date.slice(6)+'-'+date.slice(3,5);
    if(/^\d{4}-\d{2}/.test(date))return date.slice(0,7);
    return '';
  }
  // Admin chart coordinates have one exclusive owner: adminCompactChart().
  // The historical LPG painter is disabled for /portal/admin only.
  function hasSeries(p,key){
    const base=Array.isArray(p?.dates)&&Array.isArray(p?.values)&&
      p.dates.length>0&&p.dates.length===p.values.length&&
      p.values.every(v=>v!==null&&v!==''&&Number.isFinite(Number(v)))&&
      p.dates.every(d=>/^\d{2}\.\d{2}$/.test(String(d)));
    if(!base)return false;
    if(key!=='DT'&&key!=='LPG')return true;
    const d=p.dailyMonitor;
    return d?.version==='RONA_MARKET_OBSERVED_DAILY_V1'&&
      d?.granularity==='OBSERVATION_DATE'&&
      d?.sourceFamily==='PLATTS'&&d?.sourceStatus==='CONFIRMED'&&
      d?.noInterpolation===true&&d?.notMonthlyMaturityCurve===true&&
      Number(d.observationCount)===p.dates.length&&
      Array.isArray(d.observedDates)&&d.observedDates.length===p.dates.length&&
      d.observedDates.every((day,i)=>
        /^\d{4}-\d{2}-\d{2}$/.test(day)&&
        day.slice(8,10)+'.'+day.slice(5,7)===p.dates[i]&&
        (i===0||day>d.observedDates[i-1]));
  }
  function backedForecast(product,payload,key){
    const f=product?.forecast;
    if(!f||typeof f!=='object')return null;
    const date=String(f.month||'');
    const month=/^\d{4}-\d{2}$/.test(date)?date:/^\d{2}\.\d{4}$/.test(date)?date.slice(3)+'-'+date.slice(0,2):'';
    const current=referenceMonth(payload);
    if(!month||!current||month<current||!String(f.sourceRef||'').trim())return null;
    if(!['low','base','high','forward'].every(k=>f[k]!==null&&f[k]!==undefined&&f[k]!==''&&Number.isFinite(Number(f[k]))))return null;
    return {...f,month,low:Number(f.low),base:Number(f.base),high:Number(f.high),forward:Number(f.forward),
      forwardLabel:(key==='LPG'?'Platts propane ':'Forward ')+month,
      curve:String(f.curveType||f.curve||'—'),direction:String(f.direction||'—'),confidence:String(f.confidence||'—'),
      comment:'Прогноз на '+month+' по источнику '+String(f.sourceRef).slice(0,250)+'. Индикативно; не оферта.'};
  }
  function backedTermCurve(product,payload,key,forecast){
    if(key!=='DT'&&key!=='LPG')return null;
    const term=product?.termCurve;
    if(!term||term.kind!=='FORWARD_TERM_STRUCTURE'||term.sourceFamily!=='PLATTS'||term.sourceStatus!=='CONFIRMED')return null;
    if(String(term.asOfDate||'')!==String(payload.latestTradeDate||payload.cutoff||''))return null;
    if(!String(term.sourceRef||'').trim()||!String(term.sourceDocId||'').trim()||!String(term.indexName||'').trim()||!String(term.basis||'').trim())return null;
    if(!forecast||String(forecast.sourceRef||'')!==String(term.sourceRef||''))return null;
    if(!Number.isFinite(Number(forecast.base))||Math.abs(Number(forecast.base)-Number(term.values?.[1]))>0.001)return null;
    if(!Array.isArray(term.dates)||!Array.isArray(term.values)||!Array.isArray(term.deliveryMonths))return null;
    if(term.dates.length!==3||term.values.length!==3||term.deliveryMonths.length!==3||Number(term.observationCount)!==3)return null;
    if(!term.values.every(v=>v!==null&&v!==''&&Number.isFinite(Number(v))))return null;
    if(!term.deliveryMonths.every((v,i)=>typeof v==='string'&&/^\d{4}-\d{2}$/.test(v)&&term.dates[i]===v.slice(5)+'.'+v.slice(0,4)))return null;
    const pivot=referenceMonth(payload);
    if(!pivot||term.deliveryMonths[0]!==pivot||term.deliveryMonths[1]!==forecast?.month)return null;
    const nextMonth=month=>{const [y,m]=month.split('-').map(Number);const d=new Date(Date.UTC(y,m,1));return d.toISOString().slice(0,7)};
    if(term.deliveryMonths[1]!==nextMonth(pivot)||term.deliveryMonths[2]!==nextMonth(term.deliveryMonths[1]))return null;
    if(key==='DT'&&term.indexName!=='Composite ULSD 10 ppmS FOB ARA + CIF NWE Cargo Financial')return null;
    if(key==='LPG'&&term.indexName!=='Propane CIF NWE Large Cargo Financial')return null;
    return term;
  }
  function hasPriceBase(product){
    const m=product?.rona;
    return Boolean(m&&m.reference!==null&&m.reference!==undefined&&Number.isFinite(Number(m.reference))
      &&Array.isArray(m.bases)&&m.bases.length>0
      &&m.bases.every(b=>Array.isArray(b)&&b.length===2&&b[1]!==null&&Number.isFinite(Number(b[1]))));
  }
  function availablePayload(payload){
    const products={};
    for(const key of ANALYTIC_KEYS){
      const product=payload.products?.[key];
      if(!product||typeof product!=='object')continue;
      const dates=Array.isArray(product.dates)?product.dates:[];
      const values=Array.isArray(product.values)?product.values:[];
      if(dates.length!==values.length)continue;
      const series=hasSeries(product,key),forecast=backedForecast(product,payload,key);
      const term=null; // Maturity months cannot be charted as daily observations.
      if(!series&&!forecast&&!term)continue;
      const safe=series?{...product}:{};
      if(!series&&hasPriceBase(product))safe.rona=product.rona;
      // Never replace observation dates with month-of-delivery labels.
      if(forecast)safe.forecast=forecast;else delete safe.forecast;
      if(!hasPriceBase(product))delete safe.rona;
      if(!series&&product.regionalBenchmark)safe.regionalBenchmark=product.regionalBenchmark;
      products[key]=safe;
    }
    if(!Object.keys(products).length)return null;
    return {...payload,products};
  }


/* Original agent reward business logic copied exactly from current server runtime; no legacy DOM renderer. */
const AR=(()=>{
const API='/portal/owner-api'; const state={docCache:new Map(),docError:new Map(),docLoading:new Set(),saving:false};
const el=(t,c,x)=>{const n=document.createElement(t);if(c)n.className=c;if(x!==undefined&&x!==null)n.textContent=String(x);return n};
const num=v=>{if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null};
const round1=v=>{const n=num(v);if(n===null)return null;const sign=n<0?-1:1;return sign*Math.round((Math.abs(n)+Number.EPSILON)*10)/10};
const fmt=(v,_d=1)=>{const n=num(v);return n===null?'—':new Intl.NumberFormat('ru-RU',{minimumFractionDigits:1,maximumFractionDigits:1}).format(n)};
const money=(v,c)=>{const n=num(v);return n===null?'TO_VERIFY':fmt(n)+(c?' '+c:'')};
const signedMoney=(v,c)=>{const n=num(v);if(n===null)return'TO_VERIFY';return(n>0?'+':'')+fmt(n)+(c?' '+c:'')};
const upper=v=>String(v??'').trim().toUpperCase();
const requestId=()=>globalThis.crypto?.randomUUID?crypto.randomUUID():'owner-'+Date.now()+'-'+Math.random().toString(16).slice(2);
const rowKey=d=>String(d?.assignmentId||'')+'::'+String(d?.dealId||'');
const add=(a,b)=>{const x=num(a),y=num(b);return x===null||y===null?null:x+y};
const sub=(a,b)=>{const x=num(a),y=num(b);return x===null||y===null?null:x-y};

async function call(path,init){
  const opt=Object.assign({credentials:'same-origin',cache:'no-store',headers:{accept:'application/json'}},init||{});
  const r=await fetch(API+'?path='+encodeURIComponent(path),opt);
  let j={};try{j=await r.json()}catch{}
  if(!r.ok||j.ok===false)throw Object.assign(new Error(j.code||j.message||('HTTP_'+r.status)),{status:r.status,payload:j});
  return j.data||{};
}
async function getWorkspace({force=false}={}){
  if(!force&&state.data&&Date.now()-state.loadedAt<15000)return state.data;
  if(state.workspacePromise)return state.workspacePromise;
  state.workspacePromise=call('/admin/agent-rewards-v1').then(data=>{state.data=data;state.loadedAt=Date.now();state.lastError=null;return data}).catch(e=>{state.lastError=e;throw e}).finally(()=>{state.workspacePromise=null});
  return state.workspacePromise
}
async function saveCorrection(dealId,assignmentId,payload,note){
  return call('/admin/agent-rewards-v1/'+encodeURIComponent(dealId)+'/correction',{
    method:'POST',
    headers:{accept:'application/json','content-type':'application/json'},
    body:JSON.stringify({assignmentId,correctedPayload:payload,note,idempotencyKey:'agent-reward-pnl:'+assignmentId+':'+dealId+':'+requestId()})
  })
}
function correctionValue(deal,newKey,legacyKey,fallback){
  const p=deal?.ownerCorrection?.payload||{};
  if(Object.prototype.hasOwnProperty.call(p,newKey))return num(p[newKey]);
  if(legacyKey&&Object.prototype.hasOwnProperty.call(p,legacyKey))return num(p[legacyKey]);
  return num(fallback)
}
function currencyOf(deal){return String(deal?.financialCurrency||deal?.receiptCurrency||'').trim()}
// Technical projection of the Owner instruction. No external payment authority.
const OWNER_INKOM_MANAGEMENT_POLICY=Object.freeze({
  source:'OWNER_DIRECTIVE_2026-10-17',
  agentLegalEntityId:'S-005',rate:0.5,
  basis:'POSITIVE_AFTER_TAX_MANAGEMENT_NET_PROFIT',createsPayable:false
});
function ownerApprovedManagementPolicy(deal){
  const ids=[deal?.agentLegalEntityId,deal?.agentCompanyId]
    .filter(Boolean).map(v=>String(v).trim().toUpperCase());
  const docs=state.docCache.get(rowKey(deal));
  if(String(docs?.dealId||'')===String(deal?.dealId||'') &&
    String(docs?.assignmentId||'')===String(deal?.assignmentId||'') && docs?.agentCompanyId)
    ids.push(String(docs.agentCompanyId).trim().toUpperCase());
  return ids.length>0&&ids.every(id=>id===OWNER_INKOM_MANAGEMENT_POLICY.agentLegalEntityId)
    ?OWNER_INKOM_MANAGEMENT_POLICY:null
}
function managementAgentBasis(deal,pnl){
  return ownerApprovedManagementPolicy(deal)?pnl.netProfit
    :ownerSignedDs1ForManagement(deal)?pnl.preTaxProfit:pnl.netProfit
}
function validTerm(deal){
  const t=deal?.agentTerm||{};
  return upper(t.status)==='ACTIVE'&&upper(t.lifecycleState)==='ACTIVE'&&['CONFIRMED','VERIFIED','AUTHORITATIVE'].includes(upper(t.authorityState))
}
function ownerSignedDs1ForManagement(deal){
  // Source status only, NEVER an automatically calculated amount.
  // Exact signed PDF DS1 clause 3: 50% of shipment margin (not after-tax profit).
  // Clause 4: payment in RUB at CBR rate on actual payment date.
  const docs=state.docCache.get(rowKey(deal)),addendum=docs?.currentAddendum,term=docs?.ownerConfirmedTerm;
  if(String(deal?.dealId)!=='__RONA_AUTH_DSID__'
    ||String(docs?.dealId)!==String(deal?.dealId)
    ||String(docs?.assignmentId)!==String(deal?.assignmentId)
    ||addendum?.ownerApprovedByUpload!==true
    ||!/^ДС\s*№\s*1\b/i.test(String(addendum.reference||''))
    ||String(addendum.sha256||'').toLowerCase()!=='__RONA_AUTH_DSSHA__'
    ||docs?.sourceReadiness?.rule!=='DS1_50_PERCENT_SHIPMENT_MARGIN_RUB'
    ||term?.basis!=='SHIPMENT_MARGIN'||term?.paymentCurrency!=='RUB'
    ||upper(term?.mode)!=='PERCENT'
    ||num(term?.rate)!==0.5)return false;
  return true
}
function documentTermMismatch(deal){
  const docs=state.docCache.get(rowKey(deal));
  return !!docs?.currentAddendum&&docs.sourceReadiness?.termAligned!==true
}

function agencyDsTermDiagnostic(deal,docs){
  // For InKom, Owner's management instruction is already the rule of record.
  // A legacy addendum/term identifier mismatch cannot block the management
  // projection. The signed Act and external payment keep their own guards.
  const management=ownerApprovedManagementPolicy(deal);
  if(management){
    const uploaded=docs?.currentAddendum?.ownerApprovedByUpload===true;
    return 'Управленческий расчёт утверждён собственником: 50% положительной чистой прибыли.'+
      (uploaded?' Загруженное ДС учтено; повторного подтверждения собственника не требуется.'
        :' Для внешнего акта подписанное ДС регистрируется отдельно.')+
      ' Формирование юридического акта и оплата остаются отдельными действиями.'
  }
  const addendum=docs?.currentAddendum,term=docs?.term;
  if(!addendum)return deal?.agentTerm?.mode
    ?'Есть расчётное условие, но связанный подписанный агентский документ отсутствует у этой сделки и назначения агента. Договорное вознаграждение не подтверждено.'
    :'Для этой сделки и назначения агента подписанное агентское ДС не найдено.';
  if(addendum.ownerApprovedByUpload!==true)
    return 'ДС загружено, но происхождение документа от собственника не подтверждено. Расчёт по нему заблокирован.';
  if(ownerSignedDs1ForManagement(deal))
    return 'Источник подтверждён: '+String(addendum.reference||'ДС')+
      '. Для внешнего акта сохраняется договорная формула ДС; управленческий расчёт ИнКом отдельно следует утверждённому правилу 50% чистой прибыли.';
  if(!term)return 'ДС загружено: '+String(addendum.reference||'ДС')+
    '. Для текущего назначения агента действующее связанное условие вознаграждения отсутствует. Не переносим условие со старого назначения автоматически.';
  if(docs.sourceReadiness?.termAligned!==true){
    const text=String(term.reference||'').slice(0,150);
    const number=text.match(/(?:ДС\s*№\s*|Addendum\s*)(\d+)\b/i);
    return 'ДС загружено: '+String(addendum.reference||'ДС')+
      '. Ссылка на расчётное условие'+(number?' указывает Addendum/ДС №'+number[1]:' не совпадает с подписанным ДС')+
      '. Сумма по противоречивому основанию не начисляется; источник требует корректной технической привязки.';
  }
  return 'ДС и расчётное условие сопоставлены для этой сделки и назначения агента. Автоматическая выплата не создаётся.'
}

function termReward(deal,{preferSettlement=false,basisValue=null,managementPreview=false}={}){
  const cur=currencyOf(deal),st=deal?.settlement||{},t=deal?.agentTerm||{},ref=upper(t.reference);
  const agencyDocs=state.docCache.get(rowKey(deal));
  // A valid historical term is never sufficient when the scoped signed agency DS
  // is explicitly absent, failed to load, or is not Owner-sourced.
  if(state.docError.has(rowKey(deal)))return{value:null,status:'SIGNED_AGENCY_DS_SOURCE_UNAVAILABLE'};
  if(agencyDocs&&!agencyDocs.currentAddendum)return{value:null,status:'SIGNED_AGENCY_DS_NOT_BOUND'};
  if(agencyDocs?.currentAddendum?.ownerApprovedByUpload!==true&&agencyDocs?.currentAddendum)
    return{value:null,status:'SIGNED_AGENCY_DS_OWNER_SOURCE_UNCONFIRMED'};
  // Exact-deal guard comes BEFORE any settlement or legacy finance term.
  // A shipment-margin contract cannot be calculated from netProfit (including a
  // managerial 10% tax estimate). Not even as a numeric preview.
  if(String(deal?.dealId)==='__RONA_AUTH_DSID__'&&!state.docCache.get(rowKey(deal))?.currentAddendum)
    return{value:null,status:'SIGNED_DS_SOURCE_LOADING'};
  if(documentTermMismatch(deal)){
    // Owner-approved pre-tax deal result is the displayed shipment-margin
    // management basis only for the exact SHA-matched signed DS1.
    if(managementPreview&&ownerSignedDs1ForManagement(deal)){
      const margin=num(basisValue);
      return margin===null?{value:null,status:'SHIPMENT_MARGIN_SOURCE_REQUIRED'}:
        {value:round1(Math.max(0,margin)*0.5),
          status:'OWNER_DS1_SHIPMENT_MARGIN_SAVED_SECTION'};
    }
    return{value:null,status:'UPLOADED_DS_TERM_REVIEW_REQUIRED'}
  }
  if(preferSettlement&&num(st.amount)!==null&&String(st.currency||'').trim()===cur&&['APPROVED','PAYABLE_CONFIRMED','PAID'].includes(upper(st.state))&&['CONFIRMED','VERIFIED','AUTHORITATIVE'].includes(upper(st.authorityState)))return{value:num(st.amount),status:'SETTLEMENT_AUTHORITY'};
  if(!validTerm(deal))return{value:null,status:t.mode?'TERM_NOT_ACTIVE':'TERM_MISSING'};
  if(upper(t.mode)==='FIXED'&&num(t.fixedAmount)!==null&&String(t.currency||'').trim()===cur)return{value:num(t.fixedAmount),status:'FIXED_TERM'};
  if(upper(t.mode)==='PER_TONNE'&&num(t.rate)!==null&&num(deal.quantityTonnes)!==null&&String(t.currency||'').trim()===cur)return{value:num(t.rate)*num(deal.quantityTonnes),status:'PER_TONNE_TERM'};
  if(upper(t.mode)==='PERCENT'&&num(t.rate)!==null){
    const pendingClosing=ref.includes('FINAL LOADING AND CLOSING DOCUMENTS')
      &&!['COMPLETED','CLOSED'].includes(upper(deal.businessStatus));
    // Contractual payout gate remains strict. This option is a non-payable management preview.
    if(pendingClosing&&!managementPreview)return{value:null,status:'CLOSING_CONDITIONS_REQUIRED'};
    const basis=num(basisValue);
    if(basis===null)return{value:null,status:'CALCULATION_BASIS_REQUIRED'};
    return{value:Math.max(0,basis)*num(t.rate),status:pendingClosing
      ?'MANAGEMENT_FORECAST_PENDING_CONTRACTUAL_CLOSING'
      :ref.includes('EXCLUDING FX')?'PERCENT_TERM_BASE_EXCLUDING_FX':'PERCENT_TERM'};
  }
  return{value:null,status:'TO_VERIFY'}
}
// Legacy accrual helper had a second incompatible profit/tax formula. Removed;
// authoritative operational accrual facts remain untouched in Finance source data.
function cashPaymentLinesModel(deal,cur){
  // Functional contract: one row per source-verified canonical counterparty,
  // NOT one row per paymentId. Unresolved identities remain isolated and flagged.
  const rows=Array.isArray(deal?.cashPaymentLines)?deal.cashPaymentLines:[],map=new Map(),seen=new Set();
  let complete=true,total=0;
  for(const x of rows){
    const amount=num(x.amount),currency=String(x.currency||'').trim();
    const paymentId=String(x.paymentId||'').trim();
    if(!paymentId||amount===null||currency!==cur||seen.has(paymentId)){
      complete=false;continue
    }
    seen.add(paymentId);
    const canonicalId=String(x.canonicalCounterpartyId||'').trim();
    const resolved=canonicalId&&String(x.counterpartyResolutionStatus||'')==='RESOLVED';
    const key=resolved?'ENTITY:'+canonicalId:'PAYMENT:'+paymentId;
    const counterparty=String(x.counterparty||'Контрагент').trim();
    const prior=map.get(key);
    const group=prior||{
      key,canonicalCounterpartyId:resolved?canonicalId:null,
      counterparty,currency,amount:0,parts:[],paymentIds:[],native:[],source:[],
      resolved:!!resolved
    };
    if(prior&&group.currency!==currency){complete=false;continue}
    group.amount+=amount;
    group.paymentIds.push(paymentId);
    group.parts.push({paymentId,amount,currency,source:String(x.source||'')});
    if(num(x.nativeAmount)!==null&&x.nativeCurrency)group.native.push(money(x.nativeAmount,String(x.nativeCurrency)));
    if(x.authorityStatus)group.source.push(String(x.authorityStatus));
    map.set(key,group);total+=amount
  }
  const approvedTotal=num(deal?.cashFlow?.counterpartyCashOut);
  return{
    groups:Array.from(map.values()),
    complete:complete&&approvedTotal!==null&&Math.abs(total-approvedTotal)<=0.005,
    amountTotal:total,approvedTotal,uniquePaymentCount:seen.size
  }
}

function cashFactModel(deal){
  const f=deal?.cashFlow||{},cur=String(f.currency||currencyOf(deal)||'').trim();
  const sourceStatus=String(deal?.financeSourceReconciliation?.status||'');
  const contractStatus=String(f.status||'TO_VERIFY_PRESENTATION_AUTHORITY');
  const sourceApproved=['RECONCILED_CURRENT_FINANCE_V8','LEGACY_APPROVED_PAYMENT_SCOPE_RECONCILED'].includes(sourceStatus);
  const scoped=contractStatus==='APPROVED_CASH_FLOW_DDS'&&sourceApproved;
  const projection=scoped?cashPaymentLinesModel(deal,cur):{groups:[],complete:false,amountTotal:null};
  const cashReceived=num(f.cashReceived),counterpartyCashOut=num(f.counterpartyCashOut),
        bankFees=num(f.bankFees),dds=num(f.netCashFlow);
  const arithmeticValid=cashReceived!==null&&counterpartyCashOut!==null
    &&bankFees!==null&&dds!==null&&Math.abs(cashReceived-counterpartyCashOut-bankFees-dds)<=0.005;
  const approved=scoped&&projection.complete&&arithmeticValid;
  const settlementPositions=Array.isArray(deal?.settlementPositions)?deal.settlementPositions:[];
  const conditionalPositions=Array.isArray(deal?.conditionalPositions)?deal.conditionalPositions:[];
  return{
    cur,status:approved?contractStatus:'TO_VERIFY_PAYMENT_TOTAL_RECONCILIATION',
    sourceStatus,approved,sourceReconciled:approved,
    cashReceived:approved?cashReceived:null,
    counterpartyCashOut:approved?counterpartyCashOut:null,
    bankFees:approved?bankFees:null,
    totalCashOut:approved?num(f.totalCashOut):null,
    netCashFlow:approved?dds:null,
    realizedFxReference:approved?num(f.realizedFxReference):null,
    paymentLines:approved?projection.groups:[],
    paymentTotal:projection.amountTotal,settlementPositions,conditionalPositions
  }
}

// One management P&L formula shared by PLAN, FACT and OWNER. Finance sources
// remain immutable: this 10% is a managerial provision, not a statutory tax fact.
const MANAGEMENT_TAX_RATE=0.10;
function managementProfitModel(income,expenses){
  const earned=num(income),spent=num(expenses);
  if(earned===null||spent===null)return{
    income:earned,expenses:spent,preTaxProfit:null,taxes:null,netProfit:null,
    status:'TO_VERIFY_MANAGEMENT_PROFIT_BASE'
  };
  const preTaxProfit=earned-spent;
  const taxes=Math.max(0,preTaxProfit)*MANAGEMENT_TAX_RATE;
  return{
    income:earned,expenses:spent,preTaxProfit,taxes,
    netProfit:preTaxProfit-taxes,status:'MANAGEMENT_TAX_10_PERCENT'
  }
}
function managementAgentReward(deal,netProfit){
  const basis=num(netProfit);
  if(basis===null)return{value:null,status:'NET_PROFIT_REQUIRED'};
  const policy=ownerApprovedManagementPolicy(deal);
  if(policy)return{
    value:Math.max(0,basis)*policy.rate,
    status:'OWNER_APPROVED_INKOM_50_PERCENT_NET_PROFIT_MANAGEMENT',
    source:policy.source,createsPayable:false
  };
  return termReward(deal,{preferSettlement:false,basisValue:basis,managementPreview:true})
}
function factManagementModel(deal,fact){
  const expenses=fact.approved&&fact.counterpartyCashOut!==null&&fact.bankFees!==null
    ?fact.counterpartyCashOut+fact.bankFees:null;
  const pnl=managementProfitModel(fact.cashReceived,expenses);
  const reward=managementAgentReward(deal,managementAgentBasis(deal,pnl));
  return{...pnl,reward,ronaProfit:pnl.netProfit===null||reward.value===null
    ?null:pnl.netProfit-reward.value}
}
function planModel(deal){
  const cur=currencyOf(deal),p=deal?.planInputs||{},
    lines=Array.isArray(p.expenseLines)?p.expenseLines.filter(x=>String(x.currency||'').trim()===cur&&num(x.amount)!==null):[];
  const expTotal=num(p.expenseKnownTotal),revenue=num(p.revenue);
  const pnl=managementProfitModel(revenue,expTotal);
  let reward=managementAgentReward(deal,managementAgentBasis(deal,pnl));
  // Read-only PLAN fallback: Finance + Operations approved this projection, but
  // it does not create an effective agent deal term or an external payable.
  const planTerm=p.agentPlan||{},planMode=upper(planTerm.mode),planAuthority=upper(planTerm.authority);
  const planAuthorized=p.revenueStatus==='APPROVED_FINANCE_MANAGEMENT_PLAN'
    &&upper(p.expenseStatus).startsWith('APPROVED_FINANCE_MANAGEMENT_PLAN')
    &&Boolean(deal?.planAuthority?.financeProposalRecordId)
    &&Boolean(deal?.planAuthority?.operationsApprovalRecordId);
  // A historically approved plan must not supersede a newer uploaded DS with conflicting terms.
  if(reward.value===null&&pnl.netProfit!==null&&planAuthorized&&!documentTermMismatch(deal)){
    if(planMode==='PERCENT'&&num(planTerm.rate)!==null
      &&num(planTerm.rate)>=0&&num(planTerm.rate)<=1
      &&['MANAGEMENT_PLAN_MODEL_ONLY_NOT_EXTERNAL_PAYABLE_AUTHORITY','SIGNED_CURRENT_DS5_PLAN_PROJECTION_NOT_PAYABLE_STATE'].includes(planAuthority)){
      reward={value:Math.max(0,pnl.netProfit)*num(planTerm.rate),status:'FINANCE_APPROVED_MANAGEMENT_PLAN_FORECAST_ONLY'};
    }else if(planMode==='NONE'&&planAuthority==='DS4_INVALIDATED_BY_CURRENT_DS5'
      &&p.agentRewardStatus==='APPROVED_PLAN_NO_CURRENT_EFFECTIVE_TERM'){
      reward={value:0,status:'FINANCE_APPROVED_PLAN_NO_CURRENT_TERM'};
    }
  }
  const ronaProfit=pnl.netProfit===null||reward.value===null?null:pnl.netProfit-reward.value;
  // Preserve historical Finance-approved plan inputs only as source evidence.
  // Tax and FX source fields are not silently re-applied to this user-defined 10% model.
  return{
    cur,revenue,lines,expTotal,financialResult:pnl.preTaxProfit,taxes:pnl.taxes,
    netProfit:pnl.netProfit,reward,ronaProfit,
    sourceTaxes:num(p.taxesAndPayments),sourceFx:num(p.fxDifference),
    sourceAgentReward:num(p.agentReward),
    expenseStatus:p.expenseStatus||'TO_VERIFY',
    revenueStatus:p.revenueStatus||'TO_VERIFY',
    taxStatus:pnl.status,
    transportBreakdown:p.transportBreakdown||null,
    transportBreakdownStatus:p.transportBreakdownStatus||'NOT_MATERIALIZED'
  }
}
function correctionPaymentValue(deal,paymentId,fallback){
  const p=deal?.ownerCorrection?.payload||{},lines=p?.paymentLineAmounts;
  if(lines&&typeof lines==='object'&&Object.prototype.hasOwnProperty.call(lines,paymentId))return num(lines[paymentId]);
  return num(fallback)
}
function ownerBridgeApproved(deal){
  return String(deal?.ownerResultBridge?.recognition_status||'')==='APPROVED_MANAGEMENT_ACTUAL_RESULT_BRIDGE'
}
function ownerCorrectionApproved(deal){
  return String(deal?.ownerCorrectionAuthority?.status||'')==='APPROVED_FOR_OWNER_CORRECTION'
    && String(deal?.ownerCorrectionAuthority?.contract||'')==='PAYMENT_LINE_AMOUNTS_PLUS_OPEN_SETTLEMENT_ADJUSTMENT'
}
function ownerAgentReward(deal,netProfit){
  // The internal basis is always after-tax management profit; an external
  // signed EXCLUDING FX clause still requires separate contractual review.
  const basis=num(netProfit);
  if(basis===null)return{value:null,basis:null,status:'NET_PROFIT_REQUIRED',externalFxTermConflict:false};
  const reward=managementAgentReward(deal,basis);
  const t=deal?.agentTerm||{};
  const externalFxTermConflict=!ownerApprovedManagementPolicy(deal)
    &&!ownerSignedDs1ForManagement(deal)&&upper(t.mode)==='PERCENT'&&upper(t.reference).includes('EXCLUDING FX');
  return{
    value:reward.value,basis,externalFxTermConflict,
    status:externalFxTermConflict&&reward.value!==null
      ?'INTERNAL_NET_PROFIT_BASIS_EXTERNAL_FX_TERM_REVIEW_REQUIRED'
      :reward.status
  }
}
function ownerModel(deal,fact){
  const bridge=deal?.ownerResultBridge||{},bridgeApproved=ownerBridgeApproved(deal);
  const defaultOpen=bridgeApproved?num(bridge?.open_settlement_adjustment?.amount):null;
  const openSettlementAdjustment=bridgeApproved?correctionValue(deal,'openSettlementAdjustment',null,defaultOpen):null;
  const rawSaved=deal?.ownerCorrection?.payload?.paymentLineAmounts||{};
  const savedKeys=Object.keys(rawSaved);
  const allowed=new Set((fact.paymentLines||[]).flatMap(g=>g.parts.map(p=>p.paymentId)));
  const correctionScopeValid=savedKeys.every(key=>allowed.has(key));
  let paymentDelta=0,paymentComplete=fact.approved&&correctionScopeValid;
  const paymentLines=(fact.paymentLines||[]).map(g=>{
    let correctedAmount=0;
    for(const part of g.parts){
      const original=num(part.amount);
      const corrected=correctionPaymentValue(deal,part.paymentId,original);
      if(original===null||corrected===null){paymentComplete=false;continue}
      correctedAmount+=corrected;paymentDelta+=corrected-original
    }
    return{...g,factAmount:g.amount,correctedAmount}
  });
  const counterpartyCashOut=fact.counterpartyCashOut===null||!paymentComplete?null:fact.counterpartyCashOut+paymentDelta;
  const netCashFlow=fact.cashReceived===null||counterpartyCashOut===null||fact.bankFees===null
    ?null:fact.cashReceived-counterpartyCashOut-fact.bankFees;
  // Owner open-settlement (+/-) is represented explicitly on the income/expense
  // side of the same formula; its signed source input and audit trail are unchanged.
  const income=netCashFlow===null||openSettlementAdjustment===null
    ?null:fact.cashReceived+Math.max(0,openSettlementAdjustment);
  const expenses=netCashFlow===null||openSettlementAdjustment===null
    ?null:counterpartyCashOut+fact.bankFees+Math.max(0,-openSettlementAdjustment);
  const pnl=managementProfitModel(income,expenses);
  const actualFinancialResult=pnl.preTaxProfit;
  const reward=bridgeApproved?ownerAgentReward(deal,managementAgentBasis(deal,pnl))
    :{value:null,basis:null,status:'OPEN_SETTLEMENT_BRIDGE_REQUIRED'};
  const ronaProfit=pnl.netProfit===null||reward.value===null?null:pnl.netProfit-reward.value;
  return{
    bridge,bridgeApproved,correctionScopeValid,
    cashReceived:fact.cashReceived,counterpartyCashOut,
    factCounterpartyCashOut:fact.counterpartyCashOut,
    bankFees:fact.bankFees,netCashFlow,factNetCashFlow:fact.netCashFlow,
    income:pnl.income,expenses:pnl.expenses,taxes:pnl.taxes,netProfit:pnl.netProfit,
    paymentLines,fxReference:fact.realizedFxReference,openSettlementAdjustment,
    actualFinancialResult,reward,ronaProfit
  }
}
function expenseDeltaFromSource(value){
  const v=num(value);return v===null?null:round1(-v)
}
function sourceDeltaFromExpenseInput(value){
  const v=round1(value);return v===null?null:-v
}
function distributeCounterpartyTotal(parts,amount){
  const total=round1(amount);
  if(total===null||total<0||!parts.length)return null;
  const originals=parts.map(p=>num(p.amount));
  if(originals.some(x=>x===null||x<0))return null;
  const whole=originals.reduce((a,b)=>a+b,0),targetUnits=Math.round(total*10);
  const values={},last=parts.length-1;let allocated=0;
  for(let i=0;i<parts.length;i++){
    const remaining=targetUnits-allocated;
    const unit=i===last?remaining:Math.min(remaining,Math.max(0,
      Math.round(whole>0?targetUnits*originals[i]/whole:0)));
    values[parts[i].paymentId]=unit/10;allocated+=unit
  }
  return values
}
const AGREEMENT_API='/portal/agency-contracts',DEAL_DOCUMENT_API='/portal/agent-reward-workflow';
function docKey(deal){return rowKey(deal)}
function docUrl(deal,action){
  return DEAL_DOCUMENT_API+'?dealId='+encodeURIComponent(String(deal.dealId||''))+
    '&assignmentId='+encodeURIComponent(String(deal.assignmentId||''))+
    '&action='+encodeURIComponent(action||'state')
}
async function docCall(deal,action='state',init){
  const r=await fetch(docUrl(deal,action),Object.assign({credentials:'same-origin',
    cache:'no-store',headers:{accept:'application/json'}},init||{}));
  const j=await r.json().catch(()=>({}));
  if(!r.ok||j.ok===false)throw new Error(String(j.code||('HTTP_'+r.status)));
  return j.data||{}
}
function agentActHumanBlockers(missing){
  const codes=new Set(Array.isArray(missing)?missing:[]),items=[];
  if(codes.has('SIGNED_DS_MISSING'))items.push('не найдено подписанное ДС этой сделки');
  if(codes.has('CURRENT_OWNER_CORRECTION_REQUIRED'))items.push('требуется актуальная корректировка');
  if(codes.has('FINANCE_TERM_NOT_ALIGNED_WITH_SIGNED_DS'))items.push('условия вознаграждения ещё не подтверждены по этому ДС');
  if(codes.has('ACCOUNTING_CLOSURE_REQUIRED'))items.push('не завершено закрытие расчётов');
  if(codes.has('SIGNED_SHIPMENT_MARGIN_AND_CLOSING_DOCUMENTS_REQUIRED'))
    items.push('нет подтверждённой маржи по поставке и документов завода/ГУ');
  if(codes.has('DS1_AGENCY_CONTRACT_REFERENCE_DISCREPANCY'))
    items.push('требуется сверка номера агентского договора в ДС №1');
  if(codes.has('DS1_RUB_PAYMENT_CONDITION_REQUIRED'))
    items.push('не подтверждена сумма в рублях по условиям ДС');
  if(codes.has('FINANCE_CONCLUSION_REQUIRED'))items.push('нет финансового подтверждения');
  if(codes.has('LEGAL_CONCLUSION_REQUIRED'))items.push('не утверждены юридические реквизиты');
  if(codes.has('ACT_NUMBER_NOT_ASSIGNED'))items.push('не присвоен номер акта');
  if(codes.has('OWNER_UPLOAD_AUTHORITY_NOT_VERIFIED'))items.push('не подтверждена загрузка ДС владельцем');
  return items.length?items.join('; '):'не завершена проверка исходных данных'
}
function agentActIssueMessage(error){
  const code=String(error?.message||error||''),map={
    ACT_FINANCE_APPROVED_AMOUNT_MISSING:'не подтверждена сумма вознаграждения',
    ACT_FINANCE_SOURCE_SNAPSHOT_MISMATCH:'финансовые данные расходятся с корректировкой',
    ACT_VERIFIED_SHIPMENT_MARGIN_REQUIRED:'не подтверждена маржа по поставке',
    ACT_SHIPMENT_CLOSING_DOCUMENTS_REQUIRED:'не подтверждены документы завода и ГУ',
    ACT_DS1_BASE_CONTRACT_REFERENCE_UNRESOLVED:'в ДС №1 расходятся номера агентского договора',
    ACT_DS1_RUB_CURRENCY_REQUIRED:'вознаграждение должно быть согласовано в рублях',
    ACT_MARGIN_CONVERSION_SOURCE_REQUIRED:'не подтверждён курс ЦБ РФ для суммы акта',
    ACT_AGENT_AMOUNT_NOT_50_PERCENT_OF_NET_PROFIT:'сумма не соответствует доле агента по ДС',
    ACT_LEGAL_APPROVED_DOCUMENT_FIELDS_MISSING:'не утверждены номер, дата или реквизиты акта',
    ACT_LEGAL_SOURCE_SNAPSHOT_MISMATCH:'не подтверждено юридическое основание по ДС',
    ACT_SIGNED_ADDENDUM_TERM_NOT_CURRENT:'не привязано подтверждённое условие по этому ДС',
    ACT_SIGNED_ADDENDUM_TERM_CONFLICT:'договорное условие не соответствует выбранному ДС',
    FINANCE_LEGAL_ACT_REVIEW_REQUIRED:'отсутствуют подтверждения Finance и Legal',
    ACT_FUNCTIONAL_CONCLUSIONS_UNCONFIRMED:'заключения по акту ещё не утверждены',
    ACT_CANONICAL_OWNER_ONLY:'подписание разрешено только владельцу',
    OWNER_CORRECTION_SUPERSEDED:'сохранена более новая корректировка',
    ACT_PDF_ARCHIVE_FAILED:'PDF сформирован, но архивирование не подтверждено',
    CANONICAL_SIGNING_ASSET_UNAVAILABLE:'утверждённые подпись и печать недоступны'
  };
  for(const [key,message] of Object.entries(map))if(code.includes(key))return message;
  return code
}
async function agentActScopedCall(deal,action,params,init){
  const suffix=Object.entries(params||{}).map(([key,value])=>'&'+encodeURIComponent(key)+'='+encodeURIComponent(String(value))).join('');
  const r=await fetch(docUrl(deal,action)+suffix,Object.assign({
    credentials:'same-origin',cache:'no-store',headers:{accept:'application/json'}
  },init||{}));
  const j=await r.json().catch(()=>({}));
  if(!r.ok||j.ok===false)throw new Error(String(j.code||('HTTP_'+r.status)));
  return j.data||{}
}
function agentActDownloadBlob(blob,filename){
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=filename;a.style.display='none';
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
function ownerActDeclaration(deal,model,currency){
  const d=state.docCache.get(rowKey(deal))?.currentAddendum;
  const amount=round1(model.reward);
  if(!d||d.ownerApprovedByUpload!==true||amount===null||amount<0
    ||!/^[0-9a-f]{64}$/i.test(String(d.sha256||''))
    ||!/^[0-9a-f-]{36}$/i.test(String(d.bindingId||'')))return null;
  return{
    contract:'RONA_OWNER_AGENCY_ACT_DECLARATION_V1',
    authority:'OWNER_ACT_BUTTON_APPROVAL',dealId:String(deal.dealId),
    assignmentId:String(deal.assignmentId),
    addendumDocumentId:String(d.documentId),
    addendumBindingId:String(d.bindingId),
    addendumSha256:String(d.sha256),addendumReference:String(d.reference),
    amount,currency:String(currency||'').trim(),createsPayable:false
  }
}
function ownerActSavedCalculation(deal,model,currency,saved){
  const version=Number(saved?.version);
  if(!Number.isInteger(version)||version<1)
    throw new Error('OWNER_SAVED_CORRECTION_VERSION_MISSING');
  if(String(saved?.dealId||'')!==String(deal.dealId)
    ||String(saved?.assignmentId||'')!==String(deal.assignmentId))
    throw new Error('OWNER_SAVED_CORRECTION_SCOPE_MISMATCH');
  const corrected=saved.correctedPayload||{};
  if(!corrected.paymentLineAmounts||!Object.hasOwn(corrected,'openSettlementAdjustment'))
    throw new Error('OWNER_SAVED_CORRECTION_PAYLOAD_MISSING');
  // Preserve signed DS1 external Act semantics independently of the global
  // Owner 50%-of-net-profit management projection. Do not silently alter an
  // existing signed PDF or imply its clauses have changed.
  const signedDs1=ownerSignedDs1ForManagement(deal);
  const signedMargin=num(model.actualFinancialResult);
  if(signedDs1&&signedMargin===null)throw new Error('ACT_VERIFIED_SHIPMENT_MARGIN_REQUIRED');
  const actReward=signedDs1?round1(Math.max(0,signedMargin)*0.5):round1(model.reward);
  const actRonaProfit=signedDs1&&actReward!==null&&num(model.netProfit)!==null
    ?num(model.netProfit)-actReward:model.ronaProfit;
  const fields=['income','expenses','counterpartyCashOut','netCashFlow',
    'actualFinancialResult','taxes','netProfit','reward','ronaProfit'];
  const numbers=Object.fromEntries(fields.map(k=>[k,round1(
    k==='reward'?actReward:k==='ronaProfit'?actRonaProfit:model[k])]));
  return Object.freeze({
    contract:'OWNER_SECTION_SAVED_CALCULATION_V1',
    dealId:String(deal.dealId),assignmentId:String(deal.assignmentId),
    correctionVersion:version,currency:String(currency||'').trim(),
    correctedPayload:{
      paymentLineAmounts:corrected.paymentLineAmounts,
      openSettlementAdjustment:corrected.openSettlementAdjustment
    },
    ...numbers,
    agentRewardStatus:signedDs1?'OWNER_DS1_SHIPMENT_MARGIN_SAVED_SECTION':String(model.rewardStatus||''),
    agentBasisStatus:String(model.agentBasis||''),
    sourceKind:'OWNER_APPROVED_SECTION_AT_SAVE_NOT_FINANCE_PAYABLE',
    ownerActDeclaration:ownerSignedDs1ForManagement(deal)?null:
      ownerActDeclaration(deal,model,currency),
  })
}
let agentActPdfEngineLoading=null;
function loadAgentActPdfEngine(){
  if(window.RONA_AGENT_ACT_PDF_ENGINE?.render)
    return Promise.resolve(window.RONA_AGENT_ACT_PDF_ENGINE);
  if(!agentActPdfEngineLoading){
    agentActPdfEngineLoading=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='/portal/agent-reward-act-pdf-engine';
      script.async=true;
      script.onload=()=>{
        const ready=window.RONA_AGENT_ACT_PDF_ENGINE;
        if(ready?.render)resolve(ready);
        else reject(new Error('ACT_PDF_ENGINE_UNAVAILABLE'));
      };
      script.onerror=()=>reject(new Error('ACT_PDF_ENGINE_LOAD_FAILED'));
      document.head.appendChild(script);
    }).finally(()=>{agentActPdfEngineLoading=null});
  }
  return agentActPdfEngineLoading;
}

async function saveCorrectionAndDownloadSignedAct(deal,ownerApprovedCalculation){
  const docs=await docCall(deal,'state');
  if(!docs.currentAddendum)
    return{downloaded:false,reason:'не найдено подписанное ДС выбранной сделки'};
  const requested=await docCall(deal,'request-act',{
    method:'POST',
    headers:{accept:'application/json','content-type':'application/json'},
    body:JSON.stringify({ownerApprovedCalculation})
  });
  const id=String(requested.requestId||'');
  if(!/^[0-9a-f-]{36}$/i.test(id))throw new Error('ACT_REQUEST_NOT_CREATED');
  if(requested.ownerCalculationStored!==true)
    throw new Error('ACT_OWNER_SAVED_CALCULATION_NOT_STORED');
  const fresh=await docCall(deal,'state');
  const act=(Array.isArray(fresh.acts)?fresh.acts:[]).find(a=>String(a.id)===id);
  if(!act)throw new Error('ACT_SOURCE_RELOAD_REQUIRED');
  if(act.ownerCalculationStored!==true||
     Number(act.ownerCalculationVersion)!==Number(ownerApprovedCalculation.correctionVersion))
    throw new Error('ACT_OWNER_CALCULATION_VERSION_NOT_LOCKED');
  const existing=(Array.isArray(act.documents)?act.documents:[]).find(f=>f.stage==='OWNER_SIGNED');
  if(existing){
    const saved=await agentActScopedCall(deal,'download-act',{requestId:id,documentId:existing.documentId});
    if(!/^https:\/\//.test(String(saved.url||'')))throw new Error('ACT_SIGNED_DOWNLOAD_URL_MISSING');
    const link=document.createElement('a');link.href=saved.url;link.target='_blank';
    link.rel='noopener noreferrer';document.body.appendChild(link);link.click();link.remove();
    return{downloaded:true,existing:true}
  }
  if(act.ownerSignReady!==true&&Array.isArray(act.readiness?.missing)&&act.readiness.missing.length)
    return{downloaded:false,reason:agentActHumanBlockers(act.readiness.missing)};
  // Save correction is the Owner-designated signature/facsimile authorization step.
  // The server independently verifies role, authoritative facts and approvals.
  const issued=await agentActScopedCall(deal,'final-act',{requestId:id},{
    method:'POST',headers:{accept:'application/json','content-type':'application/json'},
    body:JSON.stringify({ownerConfirmsSigning:true,ownerConfirmsFacsimile:true})
  });
  // Standard same-origin script tag: Pages Functions are bundled with esbuild.
  // A static-looking import('/portal/...') fails Pages deploy at build time.
  const engine=await loadAgentActPdfEngine();
  const pdf=await engine.render(issued,id);
  if(pdf.blob?.type!=='application/pdf'||pdf.blob.size<5000)
    throw new Error('ACT_PDF_RENDER_FAILED');
  if(pdf.pageCount!==2)
    throw new Error('ACT_PDF_TWO_PAGES_REQUIRED');
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',
    await pdf.blob.arrayBuffer()))).map(b=>b.toString(16).padStart(2,'0')).join('');
  const form=new FormData();
  form.append('file',new File([pdf.blob],pdf.filename,{type:'application/pdf'}));
  form.append('attestedSigned','true');form.append('canonicalAutomaticIssue','true');
  form.append('ownerConfirmsSigning','true');form.append('ownerConfirmsFacsimile','true');
  const uploaded=await fetch(docUrl(deal,'upload-act')+'&requestId='+encodeURIComponent(id)
    +'&stage=OWNER_SIGNED',{method:'POST',credentials:'same-origin',cache:'no-store',body:form});
  const registration=await uploaded.json().catch(()=>({}));
  if(!uploaded.ok||registration.ok===false)
    throw new Error('ACT_PDF_ARCHIVE_FAILED: '+String(registration.code||uploaded.status));
  const archived=registration.data||{};
  if(!/^[0-9a-f-]{36}$/i.test(String(archived.documentId||''))
      ||String(archived.sha256||'')!==digest)
    throw new Error('ACT_PDF_ARCHIVE_VERIFICATION_FAILED');
  const link=await agentActScopedCall(deal,'download-act',{requestId:id,documentId:archived.documentId});
  if(!/^https:\/\//.test(String(link.url||'')))
    throw new Error('ACT_PDF_ARCHIVED_BUT_DOWNLOAD_UNAVAILABLE');
  // Download exactly the verified bytes from the generated Blob (no cross-origin CORS fetch).
  agentActDownloadBlob(pdf.blob,pdf.filename);
  return{downloaded:true,documentId:archived.documentId}
}
async function hydrate(d){const k=rowKey(d);try{const doc=await docCall(d);if(String(doc.dealId)!==String(d.dealId)||String(doc.assignmentId)!==String(d.assignmentId))throw new Error('DEAL_DOCUMENT_SCOPE_MISMATCH');state.docCache.set(k,doc);state.docError.delete(k);return doc}catch(e){state.docError.set(k,e.message);throw e}}
const docs=d=>state.docCache.get(rowKey(d));
const editable=(d,f,o)=>o.bridgeApproved&&f.approved&&ownerCorrectionApproved(d)&&o.correctionScopeValid;
function draft(d,groups,adjustment){const f=cashFactModel(d),o=ownerModel(d,f);if(!editable(d,f,o))throw new Error('OWNER_CORRECTION_NOT_APPROVED');const values={},original=d?.ownerCorrection?.payload?.paymentLineAmounts||{};for(const group of o.paymentLines){const entry=groups[group.key];let allocated={};if(entry?.dirty){if(!group.resolved)throw new Error('FINANCE_PAYMENT_GROUP_UNRESOLVED');allocated=distributeCounterpartyTotal(group.parts,entry.value);if(allocated===null)throw new Error('PAYMENT_TOTAL_INVALID')}else for(const part of group.parts)allocated[part.paymentId]=correctionPaymentValue(d,part.paymentId,part.amount);for(const part of group.parts){if(num(allocated[part.paymentId])===null||num(part.amount)===null)throw new Error('PAYMENT_AMOUNT_INVALID');values[part.paymentId]=allocated[part.paymentId]}}
const openSettlementAdjustment=sourceDeltaFromExpenseInput(adjustment);if(openSettlementAdjustment===null)throw new Error('ADJUSTMENT_REQUIRED');
const copy={...d,ownerCorrection:{...d.ownerCorrection,payload:{paymentLineAmounts:values,openSettlementAdjustment}}},m=ownerModel(copy,f);
if(m.netProfit===null)throw new Error('FINANCE_FACT_NOT_APPROVED');
return {...m,reward:m.reward.value,rewardStatus:m.reward.status,agentBasis:m.reward.basis,paymentLineAmounts:values,openSettlementAdjustment};
}
async function saveDraft(d,m){const saved=await saveCorrection(d.dealId,d.assignmentId,{paymentLineAmounts:m.paymentLineAmounts,openSettlementAdjustment:m.openSettlementAdjustment},'');let result={downloaded:false,reason:'Требуется подтверждённое ДС'};if(d.dealId==='__RONA_AUTH_DSID__'||m.reward!==null&&ownerActDeclaration(d,m,currencyOf(d))){try{result=await saveCorrectionAndDownloadSignedAct(d,ownerActSavedCalculation(d,m,currencyOf(d),saved))}catch(e){result={downloaded:false,reason:agentActIssueMessage(e)}}}return{saved,result}}
async function savedIssue(d,entered){const saved=d?.ownerCorrection;if(!saved||!Number.isInteger(Number(saved.version))||!saved.payload)throw new Error('Сохранённая корректировка сделки не найдена.');const fact=cashFactModel(d),expected=(fact.paymentLines||[]).flatMap(g=>g.parts.map(p=>p.paymentId)),recorded=saved.payload.paymentLineAmounts||{};if(!fact.approved||!expected.length||expected.some(id=>!Object.hasOwn(recorded,id)))throw new Error('Сохранённая корректировка не содержит всех подтверждённых платежей.');const model=ownerModel(d,fact);if(model.netProfit===null||(ownerSignedDs1ForManagement(d)&&model.reward?.value===null))throw new Error('Расчёт агентского вознаграждения по ДС не завершён');let reward=model.reward?.value;if(reward===null&&!ownerSignedDs1ForManagement(d)){reward=num(String(entered??'').trim().replace(',','.'));if(reward===null||reward<0||reward>1e13)throw new Error('Введите корректную сумму по подписанному ДС');reward=round1(reward)}if(!ownerSignedDs1ForManagement(d)&&!ownerActDeclaration(d,{reward},currencyOf(d)))throw new Error('Не загружено подтверждённое владельцем подписанное ДС.');return saveCorrectionAndDownloadSignedAct(d,ownerActSavedCalculation(d,{...model,reward,ronaProfit:model.netProfit-reward,rewardStatus:model.reward?.value===null?'OWNER_APPROVED_SIGNED_DS_AMOUNT':model.reward.status,agentBasis:model.reward?.basis},currencyOf(d),{version:saved.version,dealId:d.dealId,assignmentId:d.assignmentId,correctedPayload:saved.payload}));}
return {hydrate,docs,rowKey,currencyOf,cashFactModel,ownerModel,planModel,factManagementModel,editable,draft,saveDraft,savedIssue,expenseDeltaFromSource,num,round1,ownerSignedDs1ForManagement,agencyDsTermDiagnostic,docCall,agentActScopedCall,agentActIssueMessage,agentActHumanBlockers};
})();

const LG = new Image(); LG.src = window.RONA_LOGO || '/assets/portal-canon-v4/logo-w.webp';
const HLN = 'rgba(206,226,252,.92)', HTH = 'rgba(180,206,242,.55)';
const pen = f => ({ trace: (p, c, w) => { f.beginPath(); p.forEach((q, i) => f[i ? 'lineTo' : 'moveTo'](q[0], q[1])); f.strokeStyle = c; f.lineWidth = w; f.stroke(); }, disc: (x, y, r, fill, line, w) => { f.beginPath(); f.arc(x, y, r, 0, TAU); if (fill) { f.fillStyle = fill; f.fill(); } if (line) { f.strokeStyle = line; f.lineWidth = w; f.stroke(); } } });
/* glass of a tank and the fuel in it; rooms = [[from, to, level], ...] */
function inside9(f, body, x0, x1, top, bot, rooms, col, u, t, tilt) { body(); { const g = f.createLinearGradient(0, top, 0, bot); g.addColorStop(0, '#1f2d47'); g.addColorStop(.35, '#141f34'); g.addColorStop(1, '#0a111e'); f.fillStyle = g; f.fill(); } f.save(); body(); f.clip();
  rooms.forEach(([a, b, lv], n) => { if (lv < .004) return; f.save(); f.beginPath(); f.rect(a, top - 2, b - a, bot - top + 4); f.clip(); const sy = bot - (bot - top) * lv, mid = (a + b) / 2, wave = (xx, j) => sy + (xx - mid) * (tilt || 0) + (calm ? 0 : sin(xx * .021 + t * 1.5 + j + n * 1.7) * .60 * u + sin(xx * .047 - t * 2.1 + j * 2 + n) * .27 * u);
    for (const j of [1, 0]) { f.beginPath(); f.moveTo(a, bot); for (let xx = a; xx <= b + 6; xx += 6) f.lineTo(xx, wave(xx, j) - j * 1.1 * u); f.lineTo(b + 6, bot); f.closePath(); const g = f.createLinearGradient(0, sy, 0, bot); g.addColorStop(0, `rgba(${col},${j ? .30 : .88})`); g.addColorStop(1, `rgba(${col},${j ? .1 : .34})`); f.fillStyle = g; f.fill(); } f.beginPath(); for (let xx = a; xx <= b + 6; xx += 6) f.lineTo(xx, wave(xx, 0)); f.strokeStyle = 'rgba(255,255,255,.85)'; f.lineWidth = 1.4; f.stroke();
    if (!calm) { const m = max(3, round(16 * (b - a) / (x1 - x0))); for (let i = 0; i < m; i++) { const v = (t * (.10 + i % 5 * .02) + i * .37 + n * .21) % 1, xx = a + (b - a) * (.06 + (i * 37 % 84) / 95) + sin(t + i) * 4, yy = bot - v * (bot - sy); f.fillStyle = `rgba(255,255,255,${.35 * sin(v * PI)})`; f.beginPath(); f.arc(xx, yy, 1 + i % 3 * .7, 0, TAU); f.fill(); } } f.restore(); });
  { const g = f.createLinearGradient(0, top, 0, bot); g.addColorStop(0, 'rgba(255,255,255,.05)'); g.addColorStop(.13, 'rgba(255,255,255,.30)'); g.addColorStop(.24, 'rgba(255,255,255,.04)'); g.addColorStop(1, 'rgba(0,0,0,.28)'); f.fillStyle = g; f.fillRect(x0, top - 2, x1 - x0, bot - top + 4); } f.restore(); }
/* the dark band with the logo */
function plate9(f, a, b, top, bot, lw) { if (!LG.complete || !LG.naturalWidth) return; const lh = lw * LG.naturalHeight / LG.naturalWidth, g = f.createLinearGradient(0, top, 0, bot), { trace } = pen(f); g.addColorStop(0, '#1a263d'); g.addColorStop(.16, '#46597a'); g.addColorStop(.30, '#18233a'); g.addColorStop(1, '#0a111e'); f.fillStyle = g; f.fillRect(a, top + .8, b - a, bot - top - 1.6); for (const v of [a, b]) trace([[v, top], [v, bot]], HLN, 1.2); f.drawImage(LG, (a + b) / 2 - lw / 2, (top + bot) / 2 - lh / 2, lw, lh); }
/* a tank wagon, 100 u long, stands on the line y */
function wagon9(f, x, y, u, o) { const { trace, disc } = pen(f), w = 100 * u, top = y - 31 * u, bot = y - 8.6 * u, R1 = (bot - top) / 2, body = () => { f.beginPath(); f.roundRect(x + 5 * u, top, 90 * u, bot - top, [R1 * .92]); };
  inside9(f, body, x, x + w, top, bot, [[x, x + w, o.lv * .9]], o.col, u, o.t, o.tilt);
  for (const v of [14, 22, 80, 86]) trace([[x + v * u, top + (v === 14 || v === 86 ? .6 * u : 0)], [x + v * u, bot - (v === 14 || v === 86 ? .6 * u : 0)]], 'rgba(206,226,252,.20)', 1); body(); f.strokeStyle = HLN; f.lineWidth = 1.7; f.stroke(); plate9(f, x + 30 * u, x + 70 * u, top, bot, 31 * u);
  const box5 = (a, b, ww, hh, r = 2) => { f.beginPath(); f.roundRect(x + a * u, y + b * u, ww * u, hh * u, r); f.fillStyle = '#141f34'; f.fill(); f.strokeStyle = HLN; f.lineWidth = 1.3; f.stroke(); }; box5(46, -34.2, 8, 3.4); box5(45, -35, 10, 1); for (const [a, b] of [[34, 45], [55, 75.6]]) { trace([[x + a * u, y - 33.4 * u], [x + b * u, y - 33.4 * u]], HTH, 1.2); for (let i = a; i <= b; i += 3.6) trace([[x + i * u, y - 33.4 * u], [x + i * u, top + .1 * u]], HTH, 1); } for (const a of [73, 75.6]) trace([[x + a * u, y - 33.4 * u], [x + a * u, y - 6 * u]], HTH, 1.1); for (let b = -31; b < -7; b += 2.4) trace([[x + 73 * u, y + b * u], [x + 75.6 * u, y + b * u]], HTH, 1);
  box5(3, -8.4, 94, 2.2, 1); for (const a of [0, 97]) box5(a, -8, 3, 1.4, 1); for (const a of [16, 80]) box5(a, -10.4, 4, 2.2, 1); for (const m of [18, 82]) { box5(m - 9, -6.2, 18, 1.8, 2); for (const d of [-5.4, 5.4]) { const wx = x + (m + d) * u, wy = y - 3.6 * u; disc(wx, wy, 3.6 * u, '#101a2c', HLN, 1.6); disc(wx, wy, 2.7 * u, 0, HTH, 1); disc(wx, wy, .9 * u, 0, HTH, 1); if (o.roll) for (let i = 0; i < 3; i++) { const a = o.roll / 3.6 + i * PI / 3; trace([[wx - cos(a) * 2.6 * u, wy - sin(a) * 2.6 * u], [wx + cos(a) * 2.6 * u, wy + sin(a) * 2.6 * u]], 'rgba(180,206,242,.35)', 1); } } } }
/* a road tanker, 100 u long, goes to the right. gas: one smooth vessel with round ends; oil: five compartments, each with its own lid. The orange plates are the real ones: 23/1965 gas, 33/1203 petrol, 30/1202 diesel */
function truck9(f, x, y0, u, o) { const { trace, disc } = pen(f), gas = o.kind === 'gas', y = y0 - (calm || !o.roll ? 0 : abs9r(o.t) * .10 * u), X9 = a => x + a * u, Y9 = b => y + b * u, top = Y9(gas ? -27 : -26.6), bot = Y9(gas ? -10.6 : -9.6), mid = (top + bot) / 2, R1 = (bot - top) / 2;
  const round5 = (p, r) => { f.beginPath(); const n = p.length, q = p.map(a => [X9(a[0]), Y9(a[1])]); f.moveTo((q[n - 1][0] + q[0][0]) / 2, (q[n - 1][1] + q[0][1]) / 2); q.forEach((a, i) => { const b = q[(i + 1) % n]; f.arcTo(a[0], a[1], b[0], b[1], (p[i][2] ?? r) * u); }); f.closePath(); };
  const body = gas ? () => { f.beginPath(); f.moveTo(X9(8.5), top); f.lineTo(X9(75), top); f.ellipse(X9(75), mid, 6 * u, R1, 0, -PI / 2, PI / 2); f.lineTo(X9(8.5), bot); f.ellipse(X9(8.5), mid, 6 * u, R1, 0, PI / 2, PI * 1.5); f.closePath(); } : () => round5([[2.6, -25.9, 2.4], [81, -26.6, 3.2], [81, -12.8, 2.6], [70, -9.6, 5], [2.6, -9.6, 2]], 2);
  const box5 = (a, b, ww, hh, r = 2, fill = '#141f34') => { f.beginPath(); f.roundRect(X9(a), Y9(b), ww * u, hh * u, r); f.fillStyle = fill; f.fill(); f.strokeStyle = HLN; f.lineWidth = 1.3; f.stroke(); };
  /* the shadow and the light of the head lamps on the road */
  { const g = f.createRadialGradient(0, 0, 0, 0, 0, 54 * u); g.addColorStop(0, 'rgba(0,0,0,.62)'); g.addColorStop(1, 'rgba(0,0,0,0)'); f.save(); f.translate(X9(50), y0 + .4 * u); f.scale(1, .045); f.fillStyle = g; f.fillRect(-56 * u, -56 * u, 112 * u, 112 * u); f.restore(); const h = f.createLinearGradient(X9(99), 0, X9(106), 0); h.addColorStop(0, 'rgba(255,240,205,.42)'); h.addColorStop(1, 'rgba(255,240,205,0)'); f.fillStyle = h; f.beginPath(); f.moveTo(X9(99), Y9(-8.2)); f.lineTo(X9(106), Y9(-9.6)); f.lineTo(X9(106), y0 - 1.6 * u); f.lineTo(X9(99), Y9(-6)); f.closePath(); f.fill(); }
  /* the frame and what hangs under it */
  box5(5, -9.4, 76, 1.8, 1); box5(70, -6.4, 29, 1.7, 1); for (const a of [66, 68]) trace([[X9(a), Y9(-7.6)], [X9(a), Y9(-2.6)]], HLN, 1.4); trace([[X9(65), Y9(-2.6)], [X9(69), Y9(-2.6)]], HLN, 1.6); box5(83, -5.6, 5.6, 3.8, 1.2 * u, '#33425e');
  for (const b of [-6.6, -4.4]) trace([[X9(33), Y9(b)], [X9(64), Y9(b)]], HTH, 1.2); for (const a of [33, 64]) trace([[X9(a), Y9(-7.6)], [X9(a), Y9(-4)]], HTH, 1.2);
  /* valves: a gas tanker has a closed cabinet with a pressure gauge, a fuel tanker has one valve for every compartment */
  if (gas) { box5(35, -7.8, 10, 5, 3); disc(X9(38), Y9(-5.3), 1.5 * u, '#0c1424', HLN, 1.2); const a = -2.2 + .9 * o.lv + (calm ? 0 : sin(o.t * 2) * .05); trace([[X9(38), Y9(-5.3)], [X9(38) + cos(a) * 1.1 * u, Y9(-5.3) + sin(a) * 1.1 * u]], '#ff5a48', 1.4); for (const i of [41, 43]) disc(X9(i), Y9(-5.3), .8 * u, '#22324f', HTH, 1); }
  else { box5(34, -7.8, 13, 4, 3); for (let i = 0; i < 5; i++) { const on = o.lv * 5 > i + .02; disc(X9(35.7 + i * 2.4), Y9(-5.8), .85 * u, on ? `rgb(${o.col})` : '#22324f', HLN, 1); } }
  { const q = gas ? ['23', '1965'] : o.diesel ? ['30', '1202'] : ['33', '1203'], a = X9(50.5), b = Y9(-8), ww = 9.4 * u, hh = 6.4 * u; f.beginPath(); f.roundRect(a, b, ww, hh, 2); f.fillStyle = '#ff8a1e'; f.fill(); f.strokeStyle = '#140c04'; f.lineWidth = 1.4; f.stroke(); trace([[a, b + hh / 2], [a + ww, b + hh / 2]], '#140c04', 1.2); f.fillStyle = '#140c04'; f.font = `700 ${max(6, hh * .43)}px Arial,sans-serif`; f.textAlign = 'center'; f.textBaseline = 'middle'; f.fillText(q[0], a + ww / 2, b + hh * .27); f.fillText(q[1], a + ww / 2, b + hh * .78); f.textAlign = 'left'; }
  /* the tank */
  const rooms = gas ? [[X9(2), X9(82), o.lv * .85]] : [[2, 15], [15, 28.5], [28.5, 57.5], [57.5, 69.5], [69.5, 82]].map((q, i) => [X9(q[0]), X9(q[1]), clamp(o.lv * 5 - i) * .92]); inside9(f, body, X9(2), X9(82), top, bot, rooms, o.col, u, o.t, o.tilt);
  f.save(); body(); f.clip(); if (gas) { for (const a of [8.5, 75]) { f.beginPath(); f.ellipse(X9(a), mid, 1.6 * u, R1, 0, 0, TAU); f.strokeStyle = 'rgba(206,226,252,.22)'; f.lineWidth = 1; f.stroke(); } for (const a of [17, 67]) { f.fillStyle = 'rgba(206,226,252,.10)'; f.fillRect(X9(a), top, 1.7 * u, bot - top); for (const b of [0, 1.7]) trace([[X9(a + b), top], [X9(a + b), bot]], 'rgba(206,226,252,.45)', 1); } } else for (const a of [15, 28.5, 57.5, 69.5]) trace([[X9(a), top - 4], [X9(a), bot + 4]], 'rgba(220,234,252,.75)', 1.8); plate9(f, X9(28.5), X9(57.5), top, bot, 26.5 * u); f.restore(); body(); f.strokeStyle = HLN; f.lineWidth = 1.7; f.stroke();
  if (gas) { /* the sun shield over the vessel, one man-hole, two safety valves */ trace([[X9(9), Y9(-28.5)], [X9(74.5), Y9(-28.5)]], HLN, 1.6); for (let a = 9; a <= 75; a += 8.18) trace([[X9(a), Y9(-28.5)], [X9(a), top]], HTH, 1); box5(39.5, -30.4, 7, 1.9); for (const a of [24, 61]) { box5(a, -30.2, 1.5, 1.7, 1, '#8f1a10'); } }
  else { /* the walkway with a rail and five lids */ trace([[X9(5), Y9(-29.4)], [X9(78.5), Y9(-29.4)]], HTH, 1.3); for (let a = 5; a <= 79; a += 8.16) trace([[X9(a), Y9(-29.4)], [X9(a), Y9(-26.2)]], HTH, 1); for (const a of [8.5, 21.7, 43, 63.5, 75.2]) { box5(a - 2.6, -27.9, 5.2, 1.5); box5(a - 1, -28.6, 2, .8, 1); } for (const a of [3.6, 5.6]) trace([[X9(a), Y9(-29.4)], [X9(a), Y9(-9)]], HTH, 1); for (let b = -27; b < -9; b += 2.2) trace([[X9(3.6), Y9(b)], [X9(5.6), Y9(b)]], HTH, 1); }
  /* the rear lamp */
  { const g = f.createRadialGradient(X9(3.2), Y9(-8), 0, X9(3.2), Y9(-8), 5 * u); g.addColorStop(0, 'rgba(255,60,40,.75)'); g.addColorStop(1, 'rgba(255,60,40,0)'); f.fillStyle = g; f.fillRect(X9(-2), Y9(-13), 10 * u, 10 * u); box5(2.2, -9.2, 2.6, 2.2, 1, '#ff3a2b'); }
  /* the cab */
  const cab = () => round5([[84.6, -25.6, 2.2], [88, -29, 2.4], [95.2, -28.6, 2.6], [98.4, -17, 2], [99.6, -11, 1], [99.6, -4.4, 1], [84.6, -4.4, .6]], 1.4); cab(); { const g = f.createLinearGradient(0, Y9(-29), 0, Y9(-4)); g.addColorStop(0, '#ff5442'); g.addColorStop(.18, '#ff2a1a'); g.addColorStop(.62, '#d40c02'); g.addColorStop(1, '#7c0500'); f.fillStyle = g; f.fill(); } f.save(); cab(); f.clip(); { const g = f.createLinearGradient(X9(84.6), 0, X9(99.6), 0); g.addColorStop(0, 'rgba(0,0,0,.38)'); g.addColorStop(.35, 'rgba(0,0,0,0)'); g.addColorStop(.8, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(255,255,255,0)'); f.fillStyle = g; f.fillRect(X9(84), Y9(-30), 17 * u, 27 * u); f.fillStyle = 'rgba(10,14,24,.85)'; f.fillRect(X9(84), Y9(-6.6), 17 * u, 3 * u); } f.restore(); cab(); f.strokeStyle = 'rgba(255,226,220,.9)'; f.lineWidth = 1.5; f.stroke();
  round5([[90, -23.6, .8], [95.2, -23.6, .8], [97.3, -15.4, .6], [90, -15.4, .8]], .8); { const g = f.createLinearGradient(X9(90), Y9(-24), X9(97), Y9(-15)); g.addColorStop(0, '#cfe4ff'); g.addColorStop(.4, '#5e82b4'); g.addColorStop(1, '#16233b'); f.fillStyle = g; f.fill(); } f.strokeStyle = 'rgba(20,28,44,.9)'; f.lineWidth = 1.4; f.stroke(); trace([[X9(89.3), Y9(-24.6)], [X9(89.3), Y9(-9)]], 'rgba(60,0,0,.65)', 1.2); trace([[X9(97.6), Y9(-14)], [X9(97.6), Y9(-9)]], 'rgba(60,0,0,.45)', 1.2); trace([[X9(90.3), Y9(-13.4)], [X9(92.4), Y9(-13.4)]], 'rgba(255,220,214,.9)', 1.6); box5(97.8, -22, 1.4, 5.6, 1.5); trace([[X9(86.4), Y9(-22)], [X9(86.4), Y9(-12)]], 'rgba(60,0,0,.4)', 2.4);
  { const g = f.createRadialGradient(X9(98.8), Y9(-8.2), 0, X9(98.8), Y9(-8.2), 7 * u); g.addColorStop(0, 'rgba(255,246,222,.95)'); g.addColorStop(.18, 'rgba(255,238,200,.5)'); g.addColorStop(1, 'rgba(255,238,200,0)'); f.fillStyle = g; f.fillRect(X9(91), Y9(-16), 16 * u, 15 * u); f.beginPath(); f.roundRect(X9(97.4), Y9(-9.2), 2 * u, 1.8 * u, 1.5); f.fillStyle = '#fffaf0'; f.fill(); }
  for (const b of [-18, -14]) trace([[X9(81.4), Y9(b)], [X9(83), Y9(b + 2.4)], [X9(84.6), Y9(b)]], 'rgba(255,120,100,.8)', 1.3);
  /* wheels */
  for (const a of [13, 20.4, 27.8, 77.4, 93]) { const wx = X9(a), wy = y0 - 3.4 * u, r = 3.4 * u; if (a !== 20.4) { f.beginPath(); f.arc(wx, wy, r * 1.22, PI * 1.05, PI * 1.95); f.strokeStyle = HTH; f.lineWidth = 1.5; f.stroke(); } if (a === 93) disc(wx, wy, r * 1.18, '#0a0f1a'); disc(wx, wy, r, '#0d1422', HLN, 1.5); disc(wx, wy, r * .60, '#2a3a57', HTH, 1); for (let i = 0; i < 6; i++) { const q = (o.roll || 0) / 3.4 + i * PI / 3; disc(wx + cos(q) * r * .40, wy + sin(q) * r * .40, r * .085, '#d6e4f8'); } disc(wx, wy, r * .17, '#d6e4f8'); const q = (o.roll || 0) / 3.4; trace([[wx + cos(q) * r * .72, wy + sin(q) * r * .72], [wx + cos(q) * r * .92, wy + sin(q) * r * .92]], 'rgba(214,230,250,.7)', 1.3); } }
const abs9r = t => Math.abs(sin(t * 5.3) * .6 + sin(t * 8.1) * .4);
const haul9 = (f, x, y, u, o) => o.kind === 'rail' ? wagon9(f, x, y, u, o) : truck9(f, x, y, u, o);
/* one small vehicle of the row; fl: how full it is */
function mini9(f, h, x, y, wd, col, fl) { const { disc } = pen(f), hh = wd * (h === 'rail' ? .34 : .27), tw = h === 'rail' ? wd : wd * .78, lift = h === 'rail' ? 0 : -1, shape = () => { f.beginPath(); f.roundRect(x, y - hh + lift, tw, hh, h === 'oil' ? 2.5 : hh / 2); }; shape(); f.fillStyle = '#131d31'; f.fill(); f.save(); f.clip(); f.fillStyle = `rgba(${col},.85)`; f.fillRect(x, y + lift - hh * fl, tw, hh); f.restore(); shape(); f.strokeStyle = 'rgba(206,226,252,.8)'; f.lineWidth = 1.1; f.stroke(); if (h === 'oil') for (const a of [.25, .5, .75]) { f.beginPath(); f.moveTo(x + tw * a, y - hh + lift); f.lineTo(x + tw * a, y + lift); f.stroke(); }
  if (h !== 'rail') { const a = x + wd * .82, b = x + wd; f.beginPath(); f.moveTo(a, y); f.lineTo(a, y - hh * 1.12); f.lineTo(b - wd * .06, y - hh * 1.12); f.lineTo(b, y - hh * .5); f.lineTo(b, y); f.closePath(); f.fillStyle = '#e31b0d'; f.fill(); f.strokeStyle = 'rgba(255,214,206,.85)'; f.stroke(); }
  for (const d of h === 'rail' ? [.2, .32, .68, .8] : [.10, .19, .28, .76, .92]) disc(x + wd * d, y + 3.2, 2, 'rgba(206,226,252,.9)'); }
/* a still picture for a window */
function still9(n, o) { const q = min(devicePixelRatio || 1, 2), w = n.clientWidth, h = n.clientHeight; if (!w) return; n.width = w * q; n.height = h * q; const g = n.getContext('2d'); g.setTransform(q, 0, 0, q, 0, 0); const u = min(w * .92 / 100, h / (o.kind === 'rail' ? 40 : 36)), x = (w - 100 * u) / 2, y = h - 3.4 * u; pen(g).trace([[0, y], [w, y]], 'rgba(255,74,52,.8)', 1.6); haul9(g, x, y, u, { t: .6, ...o }); }


const IDS=Object.freeze({home:'home',prices:'prices',apps:'applications',deals:'deals',documents:'documents',payments:'payments',rail:'monitoring',cash:'accounting',people:'access',bonus:'agent-settlements',radio:'messages',stats:'analytics',news:'market-news'});
const canonical=k=>IDS[k]||k,fromCanonical=k=>Object.keys(IDS).find(x=>IDS[x]===k)||k;
const loaded=Object.create(null), data=Object.create(null), pending=Object.create(null), lastOk=Object.create(null), filters={apps:'NEW',deals:'ACTIVE',people:'companies'}, selections=Object.create(null), dateRange={from:'',to:''};
const arr=v=>Array.isArray(v)?v:[], txt=v=>v==null?'':String(v), UPCASE=v=>txt(v).toUpperCase(), E=v=>txt(v).replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[s]), T=v=>E(_t(txt(v)||'—'));
const validNum=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v));
const FMT=v=>validNum(v)?new Intl.NumberFormat(RONA_LANG?.lang==='zh'?'zh-CN':RONA_LANG?.lang==='en'?'en-GB':'ru-RU',{maximumFractionDigits:3}).format(Number(v)):'—';
const MONEY=(v,c)=>validNum(v)&&txt(c)?`${FMT(v)} ${E(c)}`:'—';
const AUTHM=m=>UPCASE(m?.status)==='AUTHORITATIVE'?MONEY(m.amount,m.currency):T('Требует проверки');
const LABELS={NEW:'Новые',WORK:'В работе',DECISION:'Требуют решения',COMPLETED:'Завершённые',ACTIVE:'Активна',PAID:'Оплачено',PARTIALLY_PAID:'Частично оплачено',PARTIAL:'Частично оплачено',NOT_DUE:'Срок не наступил',DUE:'К оплате',OVERDUE:'Просрочено',CONDITIONAL:'Условное обязательство',REJECTED:'Отклонена',CANCELLED:'Аннулирована',CANCELED:'Аннулирована',FINANCIAL_HOLD:'Требует финансового урегулирования',SUPPLIER_PENDING:'Ждём ресурс',SUPPLIER_APPROVED:'Ресурс одобрен',DEAL:'В сделке',PUBLISHED:'Опубликовано',SUPERSEDED:'Заменено',UPDATE_AVAILABLE:'Предложено изменение',BLOCKED:'Требует проверки',TO_VERIFY:'Требует проверки',VERIFIED:'Проверено',AUTHORITATIVE:'Подтверждено',SIGNED:'Подписано',EFFECTIVE:'Действует',DRAFT:'Черновик',PENDING:'Ожидает решения',ARCHIVED:'В архиве',CLOSED:'Закрыта',SETTLED:'Расчёты завершены',DENIED:'Нет доступа',FAILED:'Ошибка',SENT:'Отправлено',NOT_SENT:'Не отправлено',REVOKED:'Отозвано',SUSPENDED:'Приостановлено',EXPIRED:'Истёк срок',DISPUTED:'Оспаривается',VOID:'Аннулирована',TERMINATED:'Прекращена',ANNULLED:'Аннулирована',DEAD_LETTER:'Ошибка обработки',MESSAGE:'Сообщение',NOTIFICATION:'Уведомление',ANNOUNCEMENT:'Объявление',ADDENDUM:'Дополнительное соглашение',SIGNED_ADDENDUM:'Подписанное дополнительное соглашение',INVOICE:'Инвойс',CONTRACT:'Договор',SIGNED_CONTRACT:'Подписанный договор',CMR:'Накладная CMR',SIGNED_CMR:'Подписанная накладная CMR',GU12:'ГУ-12',AGENCY_CONTRACT:'Агентский договор',AGENCY_ADDENDUM:'Агентское дополнительное соглашение',OWNER_SIGNED:'Подписано RONA',BOTH_SIGNED:'Подписано обеими сторонами',FINANCE_LEGAL_DRAFT:'Проект Finance / Legal',EXTERNAL_INFLOW:'Внешнее поступление',EXTERNAL_PAYMENT:'Внешняя оплата',REVERSAL:'Сторно / возврат',FX_CONVERSION:'Конвертация',OWN_ACCOUNT_TRANSFER:'Перевод между своими счетами',UNCLASSIFIED:'Требует проверки',INCOMING:'Зачисление',OUTGOING:'Списание',TRUSTED:'Подтверждено',CONFIRMED:'Подтверждено',STALE:'Данные устарели',UNAVAILABLE:'Нет данных',TO_VERIFY_PAYMENT_TOTAL_RECONCILIATION:'Требует сверки платежей',APPROVED_CASH_FLOW_DDS:'Подтверждённое движение денежных средств',OPEN_SETTLEMENT_BRIDGE_REQUIRED:'Требуется расчётный мост',TERM_MISSING:'Требуется проверка условия',NET_PROFIT_REQUIRED:'Требуется чистая прибыль',SIGNED_AGENCY_DS_NOT_BOUND:'Нет агентского ДС по сделке',SIGNED_DS_SOURCE_LOADING:'Загружаю подписанное ДС',SIGNED_AGENCY_DS_SOURCE_UNAVAILABLE:'Не удалось проверить агентское ДС',SIGNED_AGENCY_DS_OWNER_SOURCE_UNCONFIRMED:'Источник ДС не подтверждён'};
const localLabel=v=>_t(LABELS[UPCASE(v)]||txt(v)||'—'); const status=v=>E(localLabel(v));
const tone=v=>['PAID','ACTIVE','COMPLETED','PUBLISHED','SUPPLIER_APPROVED','DEAL','SIGNED','EFFECTIVE','VERIFIED'].includes(UPCASE(v))?'ok':['REJECTED','CANCELLED','CANCELED','OVERDUE','DENIED','BLOCKED'].includes(UPCASE(v))?'er':['WORK','DECISION','SUPPLIER_PENDING','DUE','PARTIALLY_PAID','FINANCIAL_HOLD','TO_VERIFY'].includes(UPCASE(v))?'am':'ice';
const KV=(pairs)=>facts(pairs.map(([k,v,b])=>[T(k),v===null||v===undefined||v===''?'—':E(v),b]));
const KVH=pairs=>facts(pairs.map(([k,v,b])=>[T(k),v===null||v===undefined||v===''?'—':v,b]));
const BTN=(label,action,red=false,disabled=false,extra='')=>`<button class="key${red?' r':''}" type="button" data-real="${E(action)}"${disabled?' disabled':''}${extra}>${T(label)}</button>`;
const SEG=(name,values,selected)=>`<div class="seg">${values.map(([id,label])=>`<button class="key" type="button" data-select-filter="${E(name)}:${E(id)}" aria-pressed="${selected===id}">${T(label)}</button>`).join('')}</div>`;
const ROW=(label,desc='',button='')=>`<li><i class="lamp ice"></i><span>${E(label)}</span>${desc?`<small>${E(desc)}</small>`:''}${button}</li>`;
const LIST=items=>`<ul class="rows">${items.join('')}</ul>`;
const SUMMARY=items=>`<div class="sum">${items.map(([v,label])=>`<div><b>${v}</b>${T(label)}</div>`).join('')}</div>`;
const LISTITEM=(id,title,st,sub,selected)=>item(tone(st),'',E(title),status(st),E(sub),selected).replace('data-x=""',`data-select-id="${E(id)}"`);
const idOf=(k,x)=>k==='bonus'?AR.rowKey(x):txt(x?.[({apps:'application_id',deals:'deal_id',documents:'document_id',payments:'deal_id',prices:'id',people:'client_id',bonus:'deal_id',radio:'item_id',stats:'series_id',news:'news_id',rail:'deal_id',cash:'operation_id'})[k]]||x?.id||x?.deal_id||x?.client_id||x?.agent_person_id||x?.agentCompanyId||x?.news_id||x?.event_id||x?.key);
const chosen=(k,rows)=>rows.find(x=>idOf(k,x)===selections[k])||rows[0];
const errCode=e=>txt(e?.code||e?.message||'REQUEST_FAILED').slice(0,200);
class HttpError extends Error{constructor(status,code){super(code||`HTTP_${status}`);this.status=status;this.code=code;}}
async function request(url,method='GET',body){const opt={method,credentials:'same-origin',cache:'no-store',headers:{accept:'application/json'}};if(body instanceof FormData)opt.body=body;else if(body!==undefined){opt.headers['content-type']='application/json';opt.body=JSON.stringify(body)}const r=await fetch(url,opt),j=await r.json().catch(()=>null);if(!r.ok||!j||j.ok===false)throw new HttpError(r.status,j?.code);return j;}
const payload=j=>j?.data??j;
const owner=(path,body)=>request('/portal/owner-api?path='+encodeURIComponent(path),body===undefined?'GET':'POST',body).then(payload);
const auth=(path,body)=>request('/portal/admin-authority'+path,body===undefined?'GET':'POST',body).then(payload);
const bootstrap=()=>request('/portal/admin-completed-bootstrap').then(payload);
const priceApi=(op,id='',body)=>request('/portal/price-updates-api?op='+encodeURIComponent(op)+(id?'&id='+encodeURIComponent(id):''),body===undefined?'GET':'POST',body).then(payload);
const required=(ok,code)=>{if(!ok)throw new Error(code);};
async function roadCanonical(base){const known=arr(base?.deals).filter(x=>x.v==='road'&&txt(x.deal_id));if(!known.length)return {state:'not-applicable',rows:[]};try{const raw=await request('/portal/api/v1/admin/road-canonical'),p=payload(raw);required(p?.roadAuthority?.scope==='AUTHENTICATED_ADMIN'&&Array.isArray(p.deals),'ROAD_AUTHORITY_SCOPE_REQUIRED');const ids=new Set(known.map(x=>txt(x.deal_id))),out=[];for(const x of p.deals){if(x?.v!=='road'||!ids.has(txt(x.deal_id))||p.deals.filter(z=>txt(z.deal_id)===txt(x.deal_id)).length!==1)continue;const id=txt(x.deal_id),vehicleRows=arr(x.vehicles).filter(u=>txt(u?.vehicleNumber||u?.vehicle_number)&&x.vehicles.filter(v=>txt(v?.vehicleNumber||v?.vehicle_number)===txt(u.vehicleNumber||u.vehicle_number)).length===1).map(u=>({...u,projection_stale:UPCASE(x.monitoring_state)==='STALE'})),plans=roadRoutePoints(p.plannedRouteByDeal?.[id]),single=vehicleRows.length===1&&x.wag===1,pointTracks=Object.create(null);for(const u of vehicleRows){const key=txt(u.vehicleNumber||u.vehicle_number);if(roadPositionOf(u))pointTracks[key]=roadRoutePoints(p.actualRouteByVehicle?.[id]?.[key]);}const fact=single&&roadPositionOf(vehicleRows[0])?roadRoutePoints(p.actualRouteByDeal?.[id]):[];out.push({...x,vehicleRows,vehicles:vehicleRows,plan:plans,fact,pointTracks,roadSourceConfirmed:true});}return{state:'ready',rows:out};}catch{return{state:'unavailable',rows:[]}}}
function roadRows(base,projection){return arr(base?.deals).filter(d=>d.v==='road'&&d.deal_id).map(d=>{const x=arr(projection?.rows).find(r=>r.deal_id===d.deal_id);return x?{...d,...x,product:rawProduct(d),v:'road'}:{...d,v:'road',gu:null,wag:null,vehicles:[],plan:[],fact:[],pointTracks:{},monitoring_state:'UNAVAILABLE',roadSourceConfirmed:false};});}
function railOnlyRows(base){return arr(base?.rail).filter(x=>{const linked=arr(base?.deals).find(z=>x.deal_key&&txt(z.deal_key)===txt(x.deal_key)||txt(z.deal_id)===txt(x.deal_id));return transportOf(x)==='rail'&&linked?.v!=='road';});}
function roadFactFor(d,i){if(!roadOf(d)||!d?.raw?.roadSourceConfirmed)return [];const u=d.wagons?.[i],key=txt(u?.vehicle_number||u?.vehicleNumber);if(!u||!roadPositionOf(u))return [];const actual=roadRoutePoints(d.raw.pointTracks?.[key]);if(actual.length)return actual;return d.wagons.length===1&&d.wag===1?roadRoutePoints(d.raw.fact):[]}
function rows(k){const d=data[k];if(!d)return[];switch(k){case'home':return arr(d.deals);case'apps':return arr(d.applications);case'deals':return arr(d.deals);case'documents':return arr(d.dealDocuments);case'payments':return arr(d.deals);case'prices':return arr(d.base?.prices).filter(p=>UPCASE(p.business_status)!=='SUPERSEDED');case'rail':return [...railOnlyRows(d.base),...roadRows(d.base,d.road)];case'people':return arr(d.base?.clients);case'bonus':return arr(d.deals);case'radio':return arr(d.radio);case'news':return arr(d.news);case'stats':return Object.entries(d.products||{}).map(([k,p])=>({...p,series_id:k,product:k}));case'cash':return arr(d.operations);default:return[]}}
function cashReady(p){const num=v=>validNum(v)?Number(v):null,c=p?.controls||{},period=arr(p?.periodSummary);return p?.modelVersion==='FINANCE_CASH_SOURCE_PROJECTION_V2_CUMULATIVE'&&p?.effectivePaymentVersion==='FINANCE_EFFECTIVE_PAYMENT_V1'&&p?.authoritativeSource==='AI-FINANCE/BANK_STATEMENT'&&p?.period&&Array.isArray(p?.operations)&&Array.isArray(p?.periodSummary)&&c.source_lock==='PASS'&&num(c.max_daily_balance_difference)!==null&&Math.abs(num(c.max_daily_balance_difference))<=.01&&num(c.max_statement_checkpoint_difference)!==null&&Math.abs(num(c.max_statement_checkpoint_difference))<=.01&&num(c.unresolved_reversal_count)===0&&period.every(x=>num(x.balance_check)!==null&&Math.abs(num(x.balance_check))<=.01&&(num(x.max_daily_balance_difference)===null||Math.abs(num(x.max_daily_balance_difference))<=.01)&&num(x.reversal_pair_unresolved_count)===0&&num(x.effective_payment_unresolved_count)===0&&num(x.effective_external_payment)!==null);}
async function get(k){if(['apps','deals','prices'].includes(k)){roadAdminCapabilities=null;try{const p=payload(await request('/portal/api/v1/admin/road-capabilities'));if(p?.contract==='RONA_ADMIN_ROAD_CAPABILITIES_V1')roadAdminCapabilities=p;}catch{} }switch(k){case'home':case'apps':case'documents':case'radio':{const d=await bootstrap();const prop={home:'deals',apps:'applications',documents:'dealDocuments',radio:'radio'}[k];required(Array.isArray(d?.[prop]),'CANONICAL_'+prop.toUpperCase()+'_MISSING');if(k==='home'){const [r,s]=await Promise.all([roadCanonical(d),owner('/admin/ai-sync').catch(()=>null)]);d.road=r;d.sync=s;}if(k==='documents'){try{const q=payload(await request('/portal/api/v1/admin/road-documents'));required(q?.contract==='RONA_ADMIN_ROAD_DOCUMENTS_V1'&&Array.isArray(q.documents),'ROAD_AUTHORITY_SCOPE_REQUIRED');const ids=new Set(d.dealDocuments.map(x=>txt(x.document_id)));for(const x of q.documents)if(x.document_kind==='CMR'&&txt(x.document_id)&&!ids.has(txt(x.document_id))){d.dealDocuments.push(x);ids.add(txt(x.document_id));}}catch(err){if(arr(d.deals).some(roadOf))throw err;}}if(k==='apps')required(d.application_business_contract==='RONA_APPLICATION_BUSINESS_V2'&&d.application_kpi?.source==='RONA_APPLICATION_BUSINESS_V2'&&d.applications.every(a=>a.business_contract==='RONA_APPLICATION_BUSINESS_V2'),'APPLICATION_CANONICAL_PROJECTION_REQUIRED');return d;}case'deals':{const d=await owner('/admin/workflow-bootstrap');required(Array.isArray(d?.deals),'CURRENT_DEALS_PROJECTION_INVALID');d.roadCloseout={};if(roadAdminCapabilities?.road_admin_write_supported===true)await Promise.all(d.deals.filter(x=>roadOf(x)&&isActive(x)).map(async x=>{try{const q=await owner('/admin/road/'+encodeURIComponent(x.deal_id)+'/closeout-state');if(q?.dealId===x.deal_id)d.roadCloseout[x.deal_id]=q;}catch{}}));return d;}case'payments':{const a=await owner('/admin/ai-sync'),p=a?.paymentsV7Projection;required(p?.contract==='ADMIN_PAYMENTS_V7'&&Array.isArray(p.deals),'PAYMENTS_V8_PROJECTION_MISSING');return p;}case'prices':{const[base,updates]=await Promise.all([owner('/admin/bootstrap'),priceApi('bootstrap')]);required(Array.isArray(base?.prices),'PRICE_PROJECTION_UNAVAILABLE');return{base,updates};}case'rail':{const[base,lifecycle]=await Promise.all([owner('/admin/bootstrap'),owner('/admin/rail-monitoring-lifecycle')]);required(Array.isArray(base?.rail),'RAIL_PROJECTION_UNAVAILABLE');const road=await roadCanonical(base);return{base,lifecycle,road};}case'cash':{const p=await owner('/admin/cash-source',{from:dateRange.from||null,to:dateRange.to||null});required(cashReady(p),'FINANCE_SOURCE_PROJECTION_UNVERIFIED');return p;}case'people':{const[base,authority,workspace,agency]=await Promise.all([owner('/admin/bootstrap'),auth('/bootstrap'),owner('/admin/access-workspace'),request('/portal/agency-contracts').then(payload)]);required(Array.isArray(base?.clients)||Array.isArray(workspace?.users),'ACCESS_PROJECTION_UNAVAILABLE');return{base,authority,workspace,agency};}case'bonus':{const p=await owner('/admin/agent-rewards-v1');required(Array.isArray(p?.deals),'AGENT_REWARDS_PROJECTION_UNAVAILABLE');await Promise.allSettled(p.deals.filter(d=>/^DEAL-20[0-9]{2}-[0-9]{3,}$/.test(txt(d.dealId))&&/^[0-9a-f-]{36}$/i.test(txt(d.assignmentId))).map(d=>AR.hydrate(d)));return p;}case'stats':{const p=(await request('/portal/api/v1/admin/analytics'))?.data?.canonicalAnalytics;required(p?.version==='RONA_ADMIN_ANALYTICS_CANONICAL_DAILY_V1'&&p.products&&ANALYTIC_KEYS.every(k=>p.products[k]&&typeof p.products[k]==='object'),'ANALYTICS_PROJECTION_UNAVAILABLE');return availablePayload(p)||{products:{}};}case'news':{const p=await request('/portal/news-feed');required(Array.isArray(p.news),'NEWS_FEED_UNAVAILABLE');return p;}default:throw new Error('UNKNOWN_SECTION');}}
async function load(k,force=false){if(!sectionConnected(k)){STATE[k]='setup';return false;}if(pending[k])return pending[k];if(force&&!data[k])window.RONA_STATE(k,'load');else if(!loaded[k])STATE[k]='load';const p=(async()=>{try{data[k]=await get(k);loaded[k]=true;lastOk[k]=new Date().toLocaleString();if(lens===k){refreshDealArray(k);sel=Math.max(0,rows(k).findIndex(x=>idOf(k,x)===selections[k]));}const present=rows(k).length>0||k==='home'&&(arr(data.home?.applications).length||arr(data.home?.dealDocuments).length||arr(data.home?.sync?.homeCoordination?.recent).length)||k==='payments'&&arr(data[k]?.owner_exception_queue).length||k==='prices'&&arr(data[k]?.updates?.proposals).length||k==='people'&&arr(data[k]?.workspace?.users).length||k==='radio'||k==='cash'&&arr(data[k]?.periodSummary).length;window.RONA_STATE(k,present?null:'empty');return true}catch(e){loaded[k]=false;if(e.status===401){window.RONA_STATE(k,'denied');location.replace('/portal/login?next=%2Fportal%2Fadmin');return false}if(e.status===403){delete data[k];window.RONA_STATE(k,'denied');return false}console.warn('RONA admin data',canonical(k),errCode(e));window.RONA_STATE(k,data[k]?'stale':'error',{at:lastOk[k]||''});return false}finally{delete pending[k]}})();pending[k]=p;return p;}
window.RONA_RETRY=k=>load(fromCanonical(k),true);
window.RONA_LOGOUT=async()=>{const r=await fetch('/portal/auth/logout',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{accept:'application/json'}});if(!r.ok)throw new Error('LOGOUT_FAILED');};
window.__RONA_ADMIN_NAVIGATE__=k=>{go(k);return true};window.__RONA_ADMIN_SELECTED_PAGE__=()=>canonical(lens);
function dealModel(x,rail=[]){const rs=rail.filter(r=>txt(r.deal_id)===txt(x.deal_id)&&transportOf(r)===transportOf(x)),wagons=(actualUnits(x)||rs.flatMap(r=>actualUnits(r)||[])),st=txt(x.business_status||x.cancellation_state||x.status),cur=txt(x.finance_currency||x.currency),sum=x.obligation_amount??x.total_amount??null;return {raw:x,v:transportOf(x),id:E(x.deal_id),client:E(x.legal_name||x.client_name||'—'),prod:E(x.product_value||x.source_product||x.product||x.product_name||'—'),t:validNum((x.quantity_tonnes_value??x.source_quantity_tonnes??x.quantity_tonnes))?Number(x.quantity_tonnes_value??x.source_quantity_tonnes??x.quantity_tonnes):null,wag:knownVolume(x)??(wagons.length||null),wagons,gu:E(transportDoc(x)||'—'),base:E(x.delivery_basis||x.final_station||x.basis||'—'),price:MONEY(x.sale_price??x.agreed_price,cur),cur:E(cur),sum:validNum(sum)?Number(sum):null,pay:[],st:status(st),c:tone(st),step: [x.contract_id?'d':'n',x.product_confirmed_at?'d':'n',UPCASE(x.finance_status)==='PAID'?'d':UPCASE(x.finance_status)==='PARTIALLY_PAID'?'w':'n',wagons.length?'d':'n','n','n',UPCASE(st)==='COMPLETED'?'d':'n'].join(''),docs:[],plan:[],fact:[]};}
function coords(rows){return arr(rows).map(p=>Array.isArray(p)?p:[p?.longitude??p?.lon??p?.lng,p?.latitude??p?.lat]).filter(p=>p.length>=2&&p.every(validNum)&&Math.abs(Number(p[0]))<=180&&Math.abs(Number(p[1]))<=90).map(p=>[Number(p[0]),Number(p[1])]);}
function railModel(x){const base=data.rail?.base||{},linked=arr(base.deals).find(d=>x.deal_key&&txt(d.deal_key)===txt(x.deal_key)||txt(d.deal_id)===txt(x.deal_id)),v=x.v===undefined&&linked?.v!==undefined?linked.v:x.v,sourceRow={...x,...(v!==undefined?{v}:{}),product:x.product||x.product_name||rawProduct(linked)},w=actualUnits(sourceRow)||[],m=dealModel(sourceRow,[sourceRow]);m.wagons=w;m.wag=knownVolume(sourceRow);m.gu=E(transportDoc(sourceRow)||'—');m.at=[E(roadOf(sourceRow)?w[0]?.location||w[0]?.current_location:w[0]?.station||w[0]?.station_name||x.current_station||'—'),E(w[0]?.operation||w[0]?.operation_name||'—'),E(w[0]?.lastPositionAt||w[0]?.event_at||x.updated_at||'—')];
if(roadOf(sourceRow)){m.plan=x.roadSourceConfirmed?coords(x.plan):[];m.fact=roadFactFor(m,0);m.done=m.fact;m.left=[];m.positionKnown=w.some(y=>!!roadPositionOf(y));return m;}
if(transportOf(sourceRow)!=='rail')return m;const key=txt(linked?.deal_key||x.deal_key),id=txt(x.deal_id),source=name=>base[name]?.[key]||base[name]?.[id]||null,cohorts=source('routeCohortsByDeal');if(arr(cohorts).length>1)return m;const plan=coords((source('plannedRouteByDeal')||source('plannedRoutesByDeal')||linked?.plannedRoute)?.points),fact=coords(source('actualRouteByDeal')?.points);m.plan=plan;m.fact=fact;m.done=fact;m.left=coords(source('remainingRouteByDeal')?.points);return m;}


function refreshDealArray(k){DEALS.splice(0);if(k==='home'||k==='deals')DEALS.push(...(k==='deals'?visibleDeals():rows(k)).map(x=>{const related=arr(data[k]?.rail).filter(r=>r.deal_id===x.deal_id&&transportOf(r)===transportOf(x)),m=dealModel(x,related);if(roadOf(x)&&k==='home'){const rr=roadRows(data.home,data.home?.road).find(r=>r.deal_id===x.deal_id);if(rr?.roadSourceConfirmed){m.raw=rr;m.plan=coords(rr.plan);m.wagons=actualUnits(rr)||[];m.wag=knownVolume(rr);m.fact=m.wagons.length===1?roadFactFor(m,0):[];}else{m.plan=[];m.fact=[];m.wagons=[];m.wag=null;}}return m}));if(k==='rail')DEALS.push(...rows(k).map(railModel));if(k==='payments')DEALS.push(...rows(k).map(x=>{const m=dealModel(x);m.client=E(x.client_display||x.client_name||x.legal_name||'—');m.pay=[['Получено','verified_received','ok'],['Ожидается сейчас','due_now','am'],['Позднее','expected_not_due','gr'],['Условно','future_conditional','ice']].map(([label,key,c],slot)=>[T(label),x[key],c,slot]).filter(([,b])=>UPCASE(b?.status)==='AUTHORITATIVE'&&validNum(b?.amount)&&b?.currency).map(([label,b,c,slot])=>[label,Number(b.amount),c,slot,b.currency]);const total=x.total_to_receive;m.cur=E(total?.currency||'');m.sum=UPCASE(total?.status)==='AUTHORITATIVE'&&validNum(total.amount)&&Number(total.amount)>0&&m.pay.every(p=>p[4]===total.currency)?Number(total.amount):null;return m}));}
const detail=(title,pairs,actions='',more='')=>`<h1>${E(title)}</h1>${KV(pairs)}${actions}${more}`;
const safeList=(k,rs,title,statusKey,sub)=>`<ul class="deals">${rs.map(x=>(['home','apps','deals','rail','documents'].includes(k)?LISTITEM(idOf(k,x),title(x),statusKey(x),sub(x),x===chosen(k,rs)).replace('<small>','<small>'+transportIcon(k==='documents'?(arr(data.documents?.deals).find(d=>d.deal_id===x.deal_id)||x):x)):LISTITEM(idOf(k,x),title(x),statusKey(x),sub(x),x===chosen(k,rs)))).join('')}</ul>`;
const docsOf=(k,id)=>arr(data[k]?.dealDocuments||data[k]?.documents).filter(x=>txt(x.deal_id)===txt(id));
const selectedDeal=()=>DEALS[sel]?.raw||null;
const realKey=(title,value)=>`<div><small>${T(title)}</small><b>${E(value)}</b></div>`;
function makeSection(id,name,sub,left,mid,right,draw){X[id]={name:T(name),sub:T(sub),left,mid,right,draw:draw||(()=>{}),pins:()=>{}};TITLE[id]=[X[id].name,X[id].sub]}
function homeTasks(){const d=data.home||{},apps=arr(d.applications).filter(a=>a.business_contract==='RONA_APPLICATION_BUSINESS_V2'&&['NEW','DECISION'].includes(a.business_bucket)),docs=arr(d.dealDocuments).filter(x=>x.checked_by_admin===false),pay=arr(d.sync?.paymentsV7Projection?.owner_exception_queue),conflicts=arr(d.operationalConflicts),recent=arr(d.sync?.homeCoordination?.recent),exceptions=recent.filter(x=>x.sla_breached_at||x.last_error_code||['BLOCKED','DEAD_LETTER'].includes(x.state));return [...apps.map(x=>ROW(x.application_id,x.client_name+' · '+txt(x.product),BTN('Открыть','nav-item:apps:'+x.application_id))),...docs.map(x=>ROW(localLabel(x.document_kind),x.authoritative_filename,BTN('Открыть','nav-item:documents:'+x.document_id))),...pay.map(x=>ROW(arr(x.payment_ids).join(', ')||x.exception_id,x.counterparty_name,BTN('Открыть','nav:payments'))),...conflicts.map(x=>ROW(x.code||x.conflict_type,x.deal_id||x.contract_id)),...exceptions.map(x=>ROW(x.subject||x.source_id,x.target_role+' · '+localLabel(x.last_error_code||x.state)))];}
makeSection('home','Операционный центр','Текущие дела и решения',()=>safeList('home',rows('home'),x=>x.deal_id,x=>x.business_status,x=>x.legal_name||x.client_name),()=>{const d=data.home||{},rail=railOnlyRows(d),road=roadRows(d,d.road).filter(x=>x.roadSourceConfirmed),count=rs=>rs.length&&rs.every(x=>knownVolume(x)!==null)&&new Set(rs.map(x=>x.deal_id)).size===rs.length?FMT(rs.reduce((n,x)=>n+knownVolume(x),0)):'—',docs=arr(d.dealDocuments);return SUMMARY([[rows('home').length?FMT(rows('home').length):'—','сделки'],[count(rail),'вагонов'],[count(road),'машин'],[docs.length?FMT(docs.filter(x=>x.checked_by_admin===false).length):'—','документов требуют проверки']])},()=>{const tasks=homeTasks(),dash=data.home?.sync?.homeCoordination,recent=arr(dash?.recent),totals=dash?.totals?.ALL;return `<h2>${T('Требует решения')}</h2>${tasks.length?LIST(tasks):'<p class="sub">'+T('Нет данных')+'</p>'}<h2>${T('Последнее')}</h2>${recent.length?LIST(recent.slice(0,8).map(x=>ROW(x.subject||x.source_id,txt(x.target_role)+' · '+localLabel(x.state)+' · '+txt(x.created_at)))):'<p class="sub">'+T('Нет данных')+'</p>'}${totals?KVH([['Запросы сотрудникам',validNum(totals.sent)?FMT(totals.sent):'—'],['Ответы',validNum(totals.responses)?FMT(totals.responses):'—'],['Ожидается ответ',validNum(totals.awaiting)?FMT(totals.awaiting):'—'],['SLA нарушен',validNum(totals.slaBreached)?FMT(totals.slaBreached):'—'],['Ошибки',validNum(totals.errors)?FMT(totals.errors):'—']]):''}`;});

function appRows(){return rows('apps').filter(x=>x.business_bucket===filters.apps&&(!filters.appVia||filters.appVia==='all'||transportOf(x)===filters.appVia))}
function appActions(a){const s=UPCASE(a.owner_status),d=UPCASE(a.deal_status);let out=[BTN('Паспорт','app-passport')];if(!transportWriteSupported(a))return keys(...out)+'<p class="sub">'+T(VIA_ROAD_BLOCK)+'</p>';if(a.business_bucket==='DECISION'&&(s==='SUPPLIER_PENDING'||d==='SUPPLIER_PENDING'))out.push(BTN('Ресурс одобрен','app:supplier-approved',true),BTN('В ресурсе отказано','app:cancel'));else if(a.business_bucket!=='COMPLETED'&&!['SUPPLIER_APPROVED','REJECTED','DEAL'].includes(s))out.push(BTN('Принять','app:accept',true),BTN('Отклонить','app:reject'),BTN('Предложить другую цену','app-price'));return keys(...out);}
makeSection('apps','Заявки','От запроса клиента до сделки',()=>SEG('appVia',[['all','Все'],['rail','ЖД'],['road','Авто']],filters.appVia||'all')+SEG('apps',[['NEW','Новые'],['WORK','В работе'],['DECISION','Требуют решения'],['COMPLETED','Завершённые']],filters.apps)+safeList('apps',appRows(),x=>x.application_id,x=>x.owner_status,x=>x.client_name+' · '+x.product),()=>{const k=data.apps.application_kpi;return SUMMARY([[FMT(k.new),'новых'],[FMT(k.in_work),'в работе'],[FMT(k.decision),'требуют решения'],[FMT(k.deal_registered),'дошли до сделки']])},()=>{const a=chosen('apps',appRows());if(!a)return`<p class="sub">${T('По выбранному фильтру заявок нет.')}</p>`;return detail(a.application_id,[['Клиент',a.client_name],['Продукт',a.product],['Как везём',transportLabel(a)],[transportAddressLabel(a),roadOf(a)?transportAddress(a):a.final_station],[transportCountLabel(a),knownVolume(a)],...planningFields(a),['Объём',FMT(a.quantity_tonnes)+(validNum(a.quantity_tonnes)?' т':'')],['Цена',validNum(a.application_price)?FMT(a.application_price)+' '+txt(a.application_currency):null],['Статус',LABELS[UPCASE(a.owner_status)]||a.owner_status],['Номер сделки',a.deal_id]],appActions(a));});
const isCancelled=d=>UPCASE(d?.cancellation_state||'ACTIVE')==='CANCELLED'||['CANCELLED','CANCELED','ANNULLED','VOID','TERMINATED'].includes(UPCASE(d?.business_status));
const isArchived=d=>['ARCHIVED','SUPERSEDED'].includes(UPCASE(d?.lifecycle_state))||UPCASE(d?.business_status)==='ARCHIVED';
const isCompleted=d=>!isCancelled(d)&&!isArchived(d)&&(['CLOSED','COMPLETED','SETTLED'].includes(UPCASE(d?.business_status))||UPCASE(d?.lifecycle_state)==='CLOSED');
const isActive=d=>!isCancelled(d)&&!isArchived(d)&&!isCompleted(d);
const docKind=(d,k)=>docsOf('deals',d.deal_id).find(x=>UPCASE(x.document_kind)===k);
const contractConflict=d=>!!d?.contract_client_conflict||arr(data.deals?.dataConflicts).some(c=>c.code==='CONTRACT_COMPANY_CONFLICT'&&txt(c.contract_id)===txt(d?.contract_id))||!txt(d?.contract_id).trim()||!txt(d?.client_id).trim();
const needsAttention=d=>isActive(d)&&(contractConflict(d)||(!!UPCASE(d.contract_status)&&!['ACTIVE','SIGNED','EFFECTIVE'].includes(UPCASE(d.contract_status)))||UPCASE(d.cancellation_state)==='FINANCIAL_HOLD'||['OVERDUE','DISPUTED'].includes(UPCASE(d.finance_status))||UPCASE(d.payment_handoff_state)==='FAILED'||!d.product_confirmed_at||!d.quantity_confirmed_at||!txt(d.delivery_basis).trim()||!docKind(d,'ADDENDUM')||!docKind(d,'INVOICE')||(d.client_addendum_downloaded_at&&!docKind(d,'SIGNED_ADDENDUM')));
const visibleDeals=()=>rows('deals').filter(({...d})=>(filters.deals==='ATTENTION'?needsAttention:filters.deals==='COMPLETED'?isCompleted:filters.deals==='ANNULLED'?isCancelled:isActive)(d));
function dealButtons(x){if(!x)return'';if(!transportWriteSupported(x))return '<p class="sub">'+T(VIA_ROAD_BLOCK)+'</p>';const kind=k=>docKind(x,k),ready=x.product_confirmed_at&&x.quantity_confirmed_at&&kind('ADDENDUM')&&kind('INVOICE')&&kind('SIGNED_ADDENDUM')&&x.obligation_amount!==null&&x.obligation_amount!==undefined&&txt(x.finance_currency).trim()&&!contractConflict(x);return keys(x.product_confirmed_at?'':BTN('Подтвердить продукт','deal:confirm-product'),x.quantity_confirmed_at?'':BTN('Подтвердить объём','deal:confirm-volume'),BTN(kind('ADDENDUM')||kind('SIGNED_ADDENDUM')?'Заменить доп. соглашение':'Прикрепить доп. соглашение','deal-upload:addendum'),BTN(kind('INVOICE')?'Заменить инвойс':'Прикрепить инвойс','deal-upload:invoice'),roadOf(x)&&roadAdminCapabilities?.road_document_upload_supported===true?BTN('Прикрепить CMR','deal-upload:cmr'):'',roadOf(x)&&isActive(x)?BTN('Управление автоперевозкой','road-management'):'',BTN(x.payment_handoff_state==='SENT'?'Передано в оплату':'Отправить в оплату','deal:send-to-payments',true,!ready||x.payment_handoff_state==='SENT'),roadOf(x)?BTN('Завершить сделку','road-complete',true,data.deals?.roadCloseout?.[x.deal_id]?.completionReady!==true):'',BTN(UPCASE(x.cancellation_state)==='FINANCIAL_HOLD'?'HOLD — финансовое урегулирование':isCancelled(x)?'Удалена':'Удалить сделку','deal-cancel',false,!isActive(x)||UPCASE(x.cancellation_state||'ACTIVE')!=='ACTIVE'));}

makeSection('deals','Сделки','Каждая сделка от договора до закрытия',()=>SEG('deals',[['ACTIVE','В работе'],['ATTENTION','Требуют решения'],['COMPLETED','Завершённые'],['ANNULLED','Аннулированные']],filters.deals)+safeList('deals',visibleDeals(),x=>x.deal_id,x=>x.business_status,x=>x.legal_name||x.client_name),()=>{const x=selectedDeal(),d=DEALS[sel];if(!inside)return `<div class="fan file" style="--n:${DEALS.length}">${DEALS.map((m,i)=>`<button class="card ${m.c}" data-open="${i}"><span class="ch"><i>${m.id}</i><b>${m.client}</b><em><span class="lamp"></span>${m.st}</em></span><span class="cb">${transportIcon(m)}${realKey('Как везём',transportLabel(m))}${realKey('Груз',m.raw.product||'—')}${realKey('Поставка',roadOf(m)?m.raw.basis||transportAddress(m.raw)||'—':m.raw.final_station||m.raw.basis||'—')}${realKey('Цена',validNum(m.raw.sale_price)?FMT(m.raw.sale_price)+' '+txt(m.raw.finance_currency||m.raw.currency):'—')}${realKey('Сумма',validNum(m.sum)?FMT(m.sum)+' '+txt(m.raw.finance_currency):'—')}</span><span class="steps">${STEPS.map((_,j)=>`<u class="${m.step[j]}"></u>`).join('')}</span><span class="cf"><strong>${T('Открыть сделку')}</strong></span></button>`).join('')}</div>`;if(!d||!x)return'';return crumb(d)+`<div class="fan">${STEPS.map((s,i)=>`<button class="sheet ${d.step[i]}" data-stage="${i}" tabindex="-1"><i>${i+1}</i><small>${d.id}, ${d.client}</small><b>${s}</b><em><span class="lamp"></span>${d.step[i]==='d'?T('Готово'):T('Требует проверки')}</em></button>`).join('')}</div><ol class="track">${STEPS.map((s,i)=>`<li class="${d.step[i]}"><button data-stage="${i}">${s}</button></li>`).join('')}</ol>`},()=>{const x=selectedDeal();if(!x)return'';return detail(x.deal_id,[['Клиент',x.legal_name||x.client_name],['Продукт',x.product],['Как везём',transportLabel(x)],[transportAddressLabel(x),roadOf(x)?transportAddress(x):x.final_station],[transportCountLabel(x),knownVolume(x)],...planningFields(x), [transportDocLabel(x),transportDoc(x)],['Объём',validNum(x.quantity_tonnes)?FMT(x.quantity_tonnes)+' т':null],['Базис поставки',x.basis||x.final_station],['Контракт',x.contract_id],['Обязательство',validNum(x.obligation_amount)?FMT(x.obligation_amount)+' '+txt(x.finance_currency):null],['Получено',validNum(x.received_amount)?FMT(x.received_amount)+' '+txt(x.finance_currency):null],['Ожидается',validNum(x.client_remaining_amount)?FMT(x.client_remaining_amount)+' '+txt(x.finance_currency):null]],dealButtons(x),`<h2>${T('Документы')}</h2>${LIST(docsOf('deals',x.deal_id).map(d=>ROW(localLabel(d.document_kind),d.authoritative_filename,BTN('Скачать','download:'+d.document_id))))}`);});
makeSection('documents','Документы','Документы сделок',()=>safeList('documents',rows('documents'),x=>x.document_id,x=>x.checked_by_admin?'VERIFIED':'TO_VERIFY',x=>x.deal_id+' · '+localLabel(x.document_kind)),()=>SUMMARY([[FMT(rows('documents').length),'документов'],[FMT(rows('documents').filter(x=>x.checked_by_admin===true).length),'проверено']]),()=>{const x=chosen('documents',rows('documents'));const d=arr(data.documents?.deals).find(d=>d.deal_id===x?.deal_id)||x;return x?detail(localLabel(x.document_kind),[['Как везём',transportLabel(d)],['Сделка',x.deal_id],['Документ',x.document_id],['Файл',x.authoritative_filename],['Статус',localLabel(x.checked_by_admin?'VERIFIED':'TO_VERIFY')]],keys(BTN('Скачать','download:'+x.document_id,true),BTN(x.checked_by_admin?'Снять отметку':'Отметить проверенным','doc-review'))):'';});
const paymentBucket=x=>x==null?'—':AUTHM(x);
function moneyAgg(k){const a=arr(data.payments?.currency_aggregates?.[k]?.groups).filter(x=>UPCASE(x.status)==='AUTHORITATIVE'&&validNum(x.amount)&&x.currency);return a.length?a.map(x=>MONEY(x.amount,x.currency)).join('<br>'):'—'}
makeSection('payments','Платежи','Сколько пришло и сколько ещё ждём',()=>safeList('payments',rows('payments'),x=>x.deal_id,x=>x.financial_status,x=>x.client_display||x.client_name||x.legal_name),()=>SUMMARY([[moneyAgg('verified_received'),'получено'],[moneyAgg('due_now'),'ожидается сейчас'],[moneyAgg('expected_not_due'),'позднее'],[moneyAgg('future_conditional'),'условно']]),()=>{const x=chosen('payments',rows('payments'));return x?`<h1>${E(x.deal_id)}</h1>${KVH([['Клиент',E(x.client_display||x.client_name||x.legal_name)],['Получено',paymentBucket(x.verified_received)],['Ожидается сейчас',paymentBucket(x.due_now)],['Позднее',paymentBucket(x.expected_not_due)],['Условно',paymentBucket(x.future_conditional)],['Потрачено',AUTHM(x.actual_spend)],['Остаток финансирования',AUTHM(x.remaining_execution)],['Finance',status(x.financial_status)],['Документарный статус',status(x.documentary_status)]])}${keys(BTN('Паспорт','payment-passport',true))}`:'';});
const railLife=x=>arr(data.rail?.lifecycle?.deals).find(d=>txt(d.dealId)===txt(x?.deal_id)||txt(d.dealKey)===txt(x?.deal_key));
makeSection('rail','Онлайн','Где сейчас каждый вагон и машина',()=>safeList('rail',rows('rail'),x=>x.deal_id,x=>x.status,x=>x.route_text||transportDoc(x)),()=>{const d=DEALS[sel];return `<span class="legend"><i class="lp"></i>${T('План')}<i class="lf"></i>${T('Пройдено')}</span><div class="views">${d?.plan?.length>1||d?.fact?.length>1?`<button class="key" data-view="route">${T('Маршрут')}</button><button class="key" data-view="world">${T('Весь мир')}</button><button class="key" data-again>${T('Повторить путь')}</button>`:''}${d&&(roadOf(d)?d.positionKnown:d.fact?.length>1&&d.wagons?.length)?`<button class="key" data-view="train">${T(roadOf(d)?'Колонна':'Состав')}</button>`:''}</div>${d&&roadOf(d)&&!d.positionKnown?`<p class="sub">${T(d.raw?.roadSourceConfirmed?'Подтверждённое местоположение машин недоступно':'Данные автомониторинга временно недоступны')}</p>`:''}`},()=>{const x=selectedDeal(),d=DEALS[sel],w=d?.wagons?.[wag];if(!x||!d)return'';const road=roadOf(d);return detail(unitNumber(d,w)||x.deal_id,[['Сделка',x.deal_id],['Как везём',transportLabel(d)],[transportDocLabel(d),transportDoc(x)||d.gu],['Маршрут',x.route_text],[road?'Место':'Станция',road?w?.location||w?.current_location:w?.station||w?.station_name||w?.current_station],['Операция',w?.operation||w?.operation_name],['Обновлено',w?.operationAt||w?.lastPositionAt||w?.event_at||w?.updated_at],[transportCountLabel(d),d.wag],...(road?[[transportAddressLabel(d),transportAddress(x)],['Машина',unitNumber(d,w)],['Координаты',roadPositionOf(w)?.join(', ')],['Источник местоположения',['CONFIRMED','STALE'].includes(UPCASE(w?.position_status))&&['TRACCAR','CARRIER_CONFIRMED'].includes(UPCASE(w?.position_source))?w.position_source:null],['Статус местоположения',w?.position_status?localLabel(w.position_status):null],['Фактическая загрузка, т',validNum(w?.actual_load_tonnes)?w.actual_load_tonnes:null],['Накладная CMR',w?.cmr_number]]:[])],keys(d.wagons.length>1?`<button class="key" data-step="-1">‹</button>`:'',d.wagons.length>1?`<button class="key" data-step="1">›</button>`:'',transportOf(d)==='rail'&&railLife(x)?.completionReady===true?BTN('Завершить мониторинг','rail-complete',true):''));});

makeSection('cash','Касса','Деньги на счетах',()=>`<label><span>${T('Период с')}</span><input type="date" id="cashFrom" value="${E(dateRange.from||data.cash?.period?.from||'')}"></label><label><span>${T('по')}</span><input type="date" id="cashTo" value="${E(dateRange.to||data.cash?.period?.to||'')}"></label>${BTN('Применить','cash-period',true)}${safeList('cash',rows('cash'),x=>x.operation_id||x.bank_document||x.date,x=>x.status,x=>x.counterparty||x.purpose)}`,()=>SUMMARY([['opening_balance','Остаток на начало'],['external_inflow','Поступило'],['effective_external_payment','Оплачено'],['closing_balance','Остаток на конец']].map(([key,title])=>[arr(data.cash.periodSummary).map(x=>MONEY(x[key],x.currency)).join('<br>')||'—',title])),()=>{const x=chosen('cash',rows('cash'));return x?detail(x.operation_id||x.bank_document||'Операция',[['Дата',x.operation_date||x.date],['Контрагент',x.counterparty_name||x.counterparty],['Сумма',validNum(x.amount)?FMT(x.amount)+' '+txt(x.currency):null],['Назначение',x.purpose||x.description],['Документ',x.bank_document||x.document_number]]):'';});
makeSection('prices','Цены','Действующие цены и публикация',()=>safeList('prices',rows('prices'),x=>x.product,x=>x.business_status,x=>[x.producer,x.final_station||x.basis].filter(Boolean).join(' · ')),()=>{const rs=rows('prices');return `<div class="term"><div class="thead"><div>${T('Действующий прайс')}</div><b>${E(data.prices.updates?.currentPublicationId||'—')}</b></div><div class="cmp">${rs.map(x=>`<div><span>${E(x.product)} · ${E(x.final_station||x.basis)}</span><b>${MONEY(x.sale_price,x.currency)}</b></div>`).join('')}</div></div>`},()=>{const x=chosen('prices',priceGroup()),u=data.prices.updates||{};return (x?`<h1>${E(x.product)}</h1>${KVH([['Производитель',E(x.producer)],['Поставщик',E(x.supplier)],['Как везём',E(transportLabel(x))],['Базис',E(roadOf(x)?x.basis||transportAddress(x):x.final_station||x.basis)],['Покупная цена',MONEY(x.purchase_price,x.currency)],[roadOf(x)?'Авто тариф':'ЖД тариф',MONEY(roadOf(x)?x.road_tariff:x.rail_tariff,x.currency)],['Себестоимость',MONEY(x.landed_cost,x.currency)],['Маржа',MONEY(x.rona_margin,x.currency)],['Цена реализации',MONEY(x.sale_price,x.currency)],['Условия оплаты',E(x.payment_terms)]])}`:'')+ (priceVia==='road'&&!roadPriceReady()?'<p class="sub">'+T(VIA_ROAD_BLOCK)+'</p>':`<h2>${T('Публикация прайса')}</h2>${roadPriceReady()?'<p class="sub">'+T('Единый прайс ЖД и Авто. Автоцены агентам не передаются.')+'</p>':''}<label><input id="audClient" type="checkbox" ${u.clientEnabled?'checked':''}> ${T('Клиенты')}</label><label><input id="audAgent" type="checkbox" ${u.agentEnabled?'checked':''}> ${T('Агенты')}</label>${BTN('Применить','price-audience',true)}<h2>${T('Предложено изменение')}</h2>${LIST(arr(u.proposals).map(p=>ROW(p.proposalId||p.status,p.status,p.status==='UPDATE_AVAILABLE'?keys(BTN('Обновить','price-apply:'+p.proposalId,false,!priceProposalPermit(p)),BTN('Отклонить','price-reject:'+p.proposalId,false,!priceProposalPermit(p))):'')+LIST(arr(p.changes).map(c=>ROW(E(c.product||c.field_label),[c.v==='road'?T('Авто'):T('ЖД'),E(c.delivery_basis||c.final_station||'—'),validNum(c.new_value)&&c.currency?MONEY(c.new_value,c.currency):E(c.new_value??'—')].join(' · '),'')))))}`);});
function peopleRows(){const p=data.people||{};if(filters.people==='agents')return arr(p.agency?.agents||p.base?.agents);if(filters.people==='users')return arr(p.workspace?.users||p.authority?.accessUsers);if(filters.people==='history')return arr(p.workspace?.events);return arr(p.base?.clients)}
makeSection('people','Клиенты и агенты','Компании, пользователи и доступы',()=>SEG('people',[['companies','Компании'],['agents','Агенты'],['users','Пользователи'],['history','История']],filters.people)+safeList('people',peopleRows(),x=>x.legal_name||x.legalName||x.agent_name||x.login||x.email||x.event_type||x.id,x=>x.status||x.contract_status,x=>x.client_id||x.agentCompanyId||x.id),()=>SUMMARY([[FMT(arr(data.people.base?.clients).length),'компаний'],[FMT(arr(data.people.agency?.agents).length),'агентов'],[FMT(arr(data.people.workspace?.users).length),'пользователей']]),()=>{const x=chosen('people',peopleRows());if(!x)return'';return detail(x.legal_name||x.legalName||x.agent_name||x.email||x.login||x.id,[['ID',x.client_id||x.agent_person_id||x.agentCompanyId||x.id],['Статус',x.status||x.contract_status],['Контракт',x.contract_id||x.current_external_contract_number],['Агент',x.agent_person_id],['Дата',x.created_at]],filters.people==='companies'&&x.client_id?keys(BTN('Закрепленный агент','client-agent')):'');});
let rewardMode='plan',now6=null;
function rewardActs(docs){return arr(docs?.acts).filter(a=>docs?.ownerCorrection&&docs?.currentAddendum&&txt(a.owner_correction_key)===txt(docs.ownerCorrection.sourceId)&&txt(a.addendum_key)===txt(docs.currentAddendum.bindingId));}
function rewardFinalAct(docs){for(const a of rewardActs(docs)){const x=arr(a.documents).find(f=>f.stage==='BOTH_SIGNED')||arr(a.documents).find(f=>f.stage==='OWNER_SIGNED');if(x)return{act:a,doc:x}}return null}
function rewardDeal(){return chosen('bonus',rows('bonus'))}
function rewardAmount(x,c){return AR.num(x)===null?T('Требует проверки'):MONEY(x,c)}
function rewardSummary(d){const f=AR.cashFactModel(d),p=AR.planModel(d),m=AR.factManagementModel(d,f),o=AR.ownerModel(d,f),cur=AR.currencyOf(d);return {p,f,m,o,cur}}
function rewardPanel(title,x,c){return `<div class="term"><h2>${T(title)}</h2>${KVH([['Доходы',rewardAmount(x.income??x.revenue,c)],['Расходы',rewardAmount(x.expenses??x.expTotal,c)],['Прибыль до налогообложения',rewardAmount(x.actualFinancialResult??x.financialResult??x.preTaxProfit,c)],['Налоги и платежи (10%)',rewardAmount(x.taxes,c)],['Чистая прибыль',rewardAmount(x.netProfit,c)],['Агентское вознаграждение',rewardAmount(x.reward?.value,c)],['Прибыль RONA',rewardAmount(x.ronaProfit,c)]])}</div>`}
makeSection('bonus','Вознаграждения агентов','Агентская компания — клиент — сделка',()=>safeList('bonus',rows('bonus'),x=>x.dealId,x=>x.status||x.rewardStatus,x=>x.agentCompanyName||x.agentName||x.clientName),()=>{const d=rewardDeal();if(!d)return'';const {p,f,m,o,cur}=rewardSummary(d);return `<div class="views">${SEG('rewardMode',[['plan','План'],['fact','Факт'],['owner','Фактический результат']],rewardMode)}</div>`;},()=>{const d=rewardDeal();if(!d)return'';const {p,f,m,o,cur}=rewardSummary(d),docs=AR.docs(d);return `<h1>${E(d.dealId)}</h1>${rewardPanel(rewardMode==='plan'?'План':rewardMode==='fact'?'Факт':'Фактический результат',rewardMode==='plan'?p:rewardMode==='fact'?m:o,cur)}${KVH([['Агент',E(d.agentCompanyName||d.agentName)],['Валюта',E(cur)],['ФАКТ',status(f.status)],['Корректировка',E(d.ownerCorrection?.version)],['Расчётное условие',status(o.reward.status)]])}${keys(BTN('Сохранить корректировку','reward-correction',true,!docs||!AR.editable(d,f,o)),BTN('Детали','reward-details'))}<h2>${T('Подписанное дополнительное соглашение')}</h2>${docs?.currentAddendum?KVH([['ДС',E(docs.currentAddendum.reference)],['Документ',E(docs.currentAddendum.filename)]])+keys(BTN('Скачать','reward-ds-download')):keys(BTN('Выбрать ранее загруженное ДС','reward-ds-bind'),BTN('Прикрепить подписанный PDF','reward-ds-upload'))}<h2>${T('Вознаграждение и акт')}</h2>${rewardFinalAct(docs)?keys(BTN('Скачать акт (PDF)','reward-act-download:'+rewardFinalAct(docs).act.id+':'+rewardFinalAct(docs).doc.documentId,true)):keys(BTN('Сформировать и скачать акт','reward-issue',true,!d.ownerCorrection?.version||!docs?.ownerCorrection||!docs?.currentAddendum))}<p class="sub">${E(AR.agencyDsTermDiagnostic(d,docs))}</p>`;});

const paymentOwnerAllowed=item=>new Set(arr(item?.allowed_owner_actions).map(UPCASE).filter(x=>['BIND_TO_DEAL','ASSIGN_ADVANCE_PAYMENT'].includes(x)));
const paymentOwnerQueue=()=>{const queue=arr(data.payments?.owner_exception_queue);return queue.length?`<h2>${T('Требуется решение собственника')}</h2>${LIST(queue.map(x=>ROW(arr(x.payment_ids).join(', ')||x.exception_id,MONEY(x.payment_amount,x.payment_currency)+' · '+E(x.counterparty_name||x.reconciliation_class),BTN('Открыть','payment-owner:'+x.payment_key))))}`:''};
const paymentRight=X.payments.right;X.payments.right=()=>paymentRight()+paymentOwnerQueue();
X.payments.mid=()=>rows('payments').map((x,i)=>`<div class="lane" data-id="${E(x.deal_id)}" data-lane="${i}"><p class="ok">${T('Получено')}<b>${paymentBucket(x.verified_received)}</b></p><p class="am">${T('Ожидается сейчас')}<b>${paymentBucket(x.due_now)}</b></p><p class="gr">${T('Позднее')}<b>${paymentBucket(x.expected_not_due)}</b></p><p class="ice">${T('Условно')}<b>${paymentBucket(x.future_conditional)}</b></p></div>`).join('')+SUMMARY([[moneyAgg('verified_received'),'получено'],[moneyAgg('due_now'),'ожидается сейчас'],[moneyAgg('expected_not_due'),'позднее'],[moneyAgg('future_conditional'),'условно']]);
const radioDraft={kind:'MESSAGE',scope:'ALL_CLIENTS',target:'',body:''};
function radioForm(){const d=data.radio||{},o=(v,l,on)=>`<option value="${E(v)}"${on?' selected':''}>${T(l)}</option>`,ap=radioDraft.scope==='CLIENT'?arr(d.clients).map(x=>[x.client_id,x.legal_name]):radioDraft.scope==='AGENT'?arr(d.agents).map(x=>[x.agent_person_id,x.agent_name]):[];return `<h2>${T('Новое сообщение')}</h2><label><span>${T('Вид')}</span><select id="radioKind">${[['MESSAGE','Сообщение'],['NOTIFICATION','Уведомление'],['ANNOUNCEMENT','Объявление']].map(([v,l])=>o(v,l,radioDraft.kind===v)).join('')}</select></label><label><span>${T('Получатель')}</span><select id="radioScope">${[['ALL_CLIENTS','Все клиенты'],['CLIENT','Клиент'],['ALL_AGENTS','Все агенты'],['AGENT','Агент']].map(([v,l])=>o(v,l,radioDraft.scope===v)).join('')}</select></label>${ap.length?`<label><select id="radioTarget">${ap.map(([v,l])=>o(v,l,radioDraft.target===v)).join('')}</select></label>`:''}<textarea id="radioBody" maxlength="1000">${E(radioDraft.body)}</textarea>${BTN('Отправить','radio-send',true)}`}
X.bonus.draw=function(t, age, dt) { const d=rewardDeal();if(!d)return;const {p,m,o,cur}=rewardSummary(d),model=rewardMode==='plan'?p:rewardMode==='fact'?m:o,q={inn:model.income??model.revenue,out:model.expenses??model.expTotal,gross:model.actualFinancialResult??model.financialResult??model.preTaxProfit,tax:model.taxes,net:model.netProfit,ag:model.reward?.value,rona:model.ronaProfit};const ph=phone(), x0 = zone.x, w = zone.w, y0 = zone.y + (ph ? 34 : 66), y1 = ph ? H - 92 : H - 262, hh = y1 - y0;
      /* quiet steps in the background */
      for (let i = 0; i < 26; i++) { const x = (i / 25) * W, u = calm ? .5 : (t * .06 + (i * .618) % 1) % 1, g0 = f.createLinearGradient(0, u * H * 1.3 - 190, 0, u * H * 1.3); g0.addColorStop(0, 'rgba(255,190,84,0)'); g0.addColorStop(1, 'rgba(255,200,120,.22)'); trace([[x, 0], [x, H]], 'rgba(140,172,220,.055)', 1); f.strokeStyle = g0; f.lineWidth = 1.4; f.beginPath(); f.moveTo(x, u * H * 1.3 - 190); f.lineTo(x, u * H * 1.3); f.stroke(); }
      if (!Object.values(q).every(validNum)||q.gross<=0||q.inn<=0) { text(_t("Требует проверки"), x0 + w / 2, y0 + hh * .4, { a: 'center', s: 16, c: 'rgba(226,236,250,.95)' }); return; }
      const col = w / 6, bw = col * (ph ? .56 : .54), part = q.gross / q.inn, v = [q.gross, q.tax, q.net, q.ag, q.rona].map(z => z / q.gross); v.push(part); if (!now6) now6 = v.slice(); const e = ease2(dt); v.forEach((z, i) => now6[i] += (z - now6[i]) * e); const [g1, tx, nt, ag, ro, pt] = now6, u = i => ease((age - i * .16) / .9), H1 = hh * .94, H2 = hh * .80, yb = y1;
      /* the whole income; its glowing top is the profit */
      const X0 = x0 + col * .12, hp = max(5, H1 * pt); bar(X0, yb - H1 * u(0) + hp, bw, (H1 * u(0)) - hp, '110,138,178', .72); bar(X0, yb - H1 * u(0), bw, hp, RGB.am, 1);
      const Xi = i => x0 + col * (i + .12) + (ph ? 0 : 6), top = yb - H2; /* a lens: the thin part is shown bigger */
      { const a = [X0 + bw + 4, yb - H1], a2 = [a[0], yb - H1 + hp], b1 = [Xi(1) - 2, top], b2 = [Xi(1) - 2, yb], g0 = f.createLinearGradient(a[0], 0, b1[0], 0); g0.addColorStop(0, 'rgba(255,190,84,.42)'); g0.addColorStop(1, 'rgba(255,190,84,.06)'); f.globalAlpha = u(1); poly([a, b1, b2, a2], g0); trace([a, b1], 'rgba(255,205,130,.6)', 1); trace([a2, b2], 'rgba(255,205,130,.35)', 1); f.globalAlpha = 1; }
      const S = [[1, 0, g1, RGB.am, _t("Прибыль"), _t("до налога"), q.gross], [2, 0, tx, RGB.er, _t("Налоги"), _n("10 %"), -q.tax], [3, tx, nt, '232,240,250', _t("Чистая"), _t("прибыль"), q.net], [4, tx, ag, RGB.ok, _t("Агенту"), q.ag ? cur : "", q.ag], [5, tx + ag, ro, '255,74,52', _t("Прибыль"), 'RONA', q.rona]];
      S.forEach(([i, from, h, c, a1, a2, val], j) => { const x = Xi(i), y = top + from * H2, hb = max(3, h * H2) * u(i), al = u(i); bar(x, y, bw, hb, c, al); const next = S[j + 1]; if (next) { const y2 = i === 1 || i === 3 ? y : y + h * H2; f.setLineDash([3, 5]); trace([[x + bw, y2], [Xi(i + 1), y2]], `rgba(220,232,250,${.45 * al})`, 1); f.setLineDash([]); } if (i === 4 && q.ag) { const g0 = f.createRadialGradient(x + bw / 2, y + hb / 2, 0, x + bw / 2, y + hb / 2, bw * 1.5); g0.addColorStop(0, `rgba(${c},.45)`); g0.addColorStop(1, `rgba(${c},0)`); f.fillStyle = g0; f.fillRect(x - bw, y - bw * 1.2, bw * 3, bw * 2.4 + hb); }
        text(brief(val), x + bw / 2 + 4, y - (ph ? 16 : 22), { a: 'center', s: ph || col < 74 ? 13 : i === 4 ? 21 : 16, w: 600, d: 1, c: `rgba(255,255,255,${al})` }); text(a1, x + bw / 2, yb + 20, { a: 'center', s: ph || col < 74 ? 13 : 14, c: 'rgba(226,236,250,.95)' }); text(a2, x + bw / 2, yb + 38, { a: 'center', s: 13 });
        if (!calm && al > .98 && next) { const z = (t * .5 + i * .2) % 1, xx = mix(x + bw * .5, Xi(i + 1) + bw * .5, z), y2 = i === 1 || i === 3 ? y : y + h * H2; f.fillStyle = `rgba(255,236,200,${sin(z * PI)})`; f.beginPath(); f.arc(xx, y2 - sin(z * PI) * 10, 2.4, 0, TAU); f.fill(); } });
      text(brief(q.inn), X0 + bw / 2 + 4, yb - H1 - (ph ? 16 : 22), { a: 'center', s: ph || col < 74 ? 13 : 16, w: 600, d: 1, c: '#fff' }); text(rewardMode === 'plan' ? _t("Доходы") : _t("Пришло"), X0 + bw / 2, yb + 20, { a: 'center', s: ph || col < 74 ? 13 : 14, c: 'rgba(226,236,250,.95)' }); text(cur, X0 + bw / 2, yb + 38, { a: 'center', s: 13 }); if (!ph) { f.save(); f.translate(X0 + bw / 2, yb - H1 * .40); f.rotate(-PI / 2); text(`${_t("Расходы")} ${brief(q.out)}`, 0, 0, { a: 'center', s: 14, c: '#fff' }); f.restore(); } trace([[ph ? 0 : x0 - 20, yb], [ph ? W : x0 + w + 20, yb]], 'rgba(200,218,244,.4)', 1); };
makeSection('radio','Радиорубка','Сообщения, уведомления и объявления',()=>safeList('radio',rows('radio'),x=>localLabel(x.item_kind),x=>x.status,x=>txt(x.body_text).slice(0,100)),()=>`<div class="air">${chosen('radio',rows('radio'))?E(chosen('radio',rows('radio')).body_text):''}</div>`,()=>radioForm());
let marketSource='Platts';
makeSection('stats','Аналитика','Рыночные котировки и прогноз, USD за 1 тонну',()=>safeList('stats',rows('stats'),x=>x.product, x=>marketSource==='Platts'&&hasSeries(x,x.product)?FMT(x.values.at(-1)):'—',x=>marketSource==='Platts'?(x.forecast?.sourceRef||data.stats?.latestTradeDate):T('Нет данных'))+`<h2 class="cap">${T('Источник')}</h2>${SEG('marketSource',[['Platts','Platts'],['Argus','Argus']],marketSource)}`,()=>'',()=>{const x=chosen('stats',rows('stats'));if(marketSource!=='Platts')return `<h1>${T('Нет данных')}</h1><p class="sub">${T('Нет подтверждённых котировок Argus')}</p>`;if(!x)return'';const f=x.forecast;return `<h1>${f?E(f.month):T('Прогноза нет')}</h1><p class="sub">${T('Прогноз рынка')}</p>${f?KVH([['Направление',E(f.direction)],['Уверенность',E(f.confidence)],['Нижняя',FMT(f.low)],['Ожидаем',FMT(f.base)],['Верхняя',FMT(f.high)],['Forward',FMT(f.forward)],['Источник',E(f.sourceRef)],['Комментарий',E(f.comment)]]):''}${x.rona?'<h2>'+T('Цена RONA')+'</h2>'+LIST(arr(x.rona.bases).map(b=>`<li class="ice"><i class="lamp"></i><span>${E(b[0])}</span><b>${FMT(b[1])}</b></li>`)):''}`;});
X.stats.draw=function(t,age,dt){const ph=phone(),up=ease(age/1.5),all=rows('stats').filter(x=>hasSeries(x,x.product)),active=chosen('stats',rows('stats'));if(marketSource!=='Platts'||!all.length||!active)return;const s=zone.w*(ph?.42:.455),P3=lens3(zone.x+zone.w*(ph?.46:.49),zone.y+zone.h*(ph?.88:.86),s,-.30,.24,6),hY=ph?.95:1.42,XE=1.06,ordered=[active,...all.filter(x=>x.series_id!==active.series_id)].filter(x=>hasSeries(x,x.product));for(let i=0;i<=12;i++)trace([P3(mix(-1.6,1.5,i/12),0,-.1),P3(mix(-1.6,1.5,i/12),0,2.4)],'rgba(140,176,226,.12)',1);for(let i=0;i<=5;i++)trace([P3(-1.8,0,i*.46),P3(1.7,0,i*.46)],'rgba(140,176,226,.12)',1);
ordered.slice().reverse().forEach(x=>{const i=ordered.indexOf(x),z=i*.46,sel=x.series_id===active.series_id,values=x.values.map(Number),forecast=x.forecast,lo=min(...values,...(forecast?[forecast.low]:[])),hi=max(...values,...(forecast?[forecast.high]:[])),margin=max((hi-lo)*.14,.001),Y=v=>(v-(lo-margin))/(hi-lo+2*margin)*hY*up,X=j=>mix(-1.05,.62,j/max(1,values.length-1)),n=max(1,Math.min(values.length,round(values.length*up))),ln=values.slice(0,n).map((v,j)=>P3(X(j),Y(v),z)),a=P3(X(0),0,z),b=P3(X(n-1),0,z),c=sel?'255,82,62':ICE,gradient=f.createLinearGradient(0,min(...ln.map(p=>p[1])),0,max(a[1],b[1])+1);gradient.addColorStop(0,`rgba(${c},${sel?.46:.17})`);gradient.addColorStop(1,`rgba(${c},.03)`);poly([a,...ln,b],gradient);if(sel)glow(ln,c,2.8);else trace(ln,`rgba(${c},.65)`,1.5);if(n===values.length){const q=ln.at(-1);if(!sel&&!ph)text(x.product,q[0]+9,q[1]-2,{c:'rgba(200,220,246,.85)'});if(sel){bulb(q[0],q[1],c,t,5);if(forecast){const u=ease((age-.9)/1.1),end=v=>P3(mix(X(n-1),XE,u),mix(Y(values.at(-1)),Y(v),u),z),low=end(forecast.low),base=end(forecast.base),high=end(forecast.high);poly([q,high,low],'rgba(255,130,96,.25)');for(const v of [low,high])trace([q,v],'rgba(255,170,146,.75)',1.2);f.setLineDash([7,6]);trace([q,base],'#fff',2.2);f.setLineDash([]);text(forecast.month,base[0],base[1]-20,{a:'center'});}}}
if(sel){const step=[0,Math.floor((values.length-1)/2),values.length-1];[...new Set(step)].forEach(j=>{const p=P3(X(j),0,z);text(x.dates[j],p[0],p[1]+20,{a:'center'})});}});};


makeSection('news','Новости','RONA Post',()=>'',()=>{const x=chosen('news',rows('news'));return `<div class="press"><div class="paper${x?' in-page':''}"><header class="mast"><p>${T('Топливный рынок')}</p><h1>RONA Post</h1><p>${T('Новостной выпуск')}</p></header><div class="front">${rows('news').map(n=>`<article><em>${E(n.category||n.product)}</em><h3><button data-select-id="${E(idOf('news',n))}">${E(n.headline)}</button></h3><p class="by">${E(n.source_name)} · ${E(n.source_published_at||n.created_at)}</p><p>${E(n.summary||txt(n.content_text).slice(0,260))}</p></article>`).join('')}</div>${x?`<div class="full"><h2>${E(x.headline)}</h2><p class="by">${E(x.source_name)}</p><div class="txt">${E(x.content_text||x.summary)}</div></div>`:''}</div></div>`},()=>'',()=>{});
/* The approved glass dialog is the only modal. API action capabilities mirror current backend contracts. */
let actionBusy=false;
function dialog(title,content,onSubmit=null,submit='Подтвердить'){let n=$('#box');if(!n){n=D.createElement('dialog');n.id='box';D.body.append(n);n.addEventListener('close',()=>n.querySelectorAll('input[type=password]').forEach(x=>x.value=''));n.addEventListener('click',e=>{if(e.target===n)n.close()});}n.innerHTML=`<h1>${T(title)}</h1><form method="dialog">${content}<div class="keys"><button class="key" type="button" data-dismiss>${T(onSubmit?'Отмена':'Закрыть')}</button>${onSubmit?`<button class="key r" type="submit">${T(submit)}</button>`:''}</div></form>`;n.querySelector('[data-dismiss]').onclick=()=>n.close();const form=n.querySelector('form');form.onsubmit=async e=>{e.preventDefault();if(!onSubmit||actionBusy)return;const b=form.querySelector('[type=submit]');b.disabled=true;try{await onSubmit(new FormData(form));n.close()}catch(err){say(errCode(err));b.disabled=false}};n.showModal();return n;}
const confirmAction=(title,desc,submit,fn)=>dialog(title,`<p class="sub">${T(desc)}</p>`,fn,submit);
const fieldInput=(label,name,type='text',attrs='')=>`<label><span>${T(label)}</span><input name="${E(name)}" type="${E(type)}" required ${attrs}></label>`;
const selectInput=(label,name,opts,value='')=>`<label><span>${T(label)}</span><select name="${E(name)}" required>${opts.map(([id,text])=>`<option value="${E(id)}"${id===value?' selected':''}>${E(text)}</option>`).join('')}</select></label>`;
async function mutate(fn,k=lens){required(sectionConnected(k),'SECTION_NOT_CONNECTED');if(actionBusy)throw new Error('OPERATION_IN_PROGRESS');actionBusy=true;try{const result=await fn();await load(k,true);say(T('Данные обновлены'));return result;}finally{actionBusy=false;}}
function downloadDoc(id){return owner('/admin/documents/'+encodeURIComponent(id)+'/download').then(d=>{const url=new URL(d?.url||'',location.origin);if(!d?.url||url.protocol!=='https:')throw new Error('DOWNLOAD_URL_MISSING');location.assign(url.href)});}
function safeFields(obj,max=45){return Object.entries(obj||{}).filter(([k,v])=>v!==null&&v!==undefined&&v!==''&&typeof v!=='object'&&!/(password|token|secret|hash|authorization|cookie)/i.test(k)).slice(0,max).map(([k,v])=>[k,v]);}
async function appPassport(a){const id=txt(a.application_id);required(/^.+-IN-[0-9]{4}-[0-9]{3,}$/.test(id),'CANONICAL_APPLICATION_ID_REQUIRED');const p=await request('/portal/api/v1/admin/applications/'+encodeURIComponent(id)+'/passport').then(payload);required(p.business_contract==='RONA_APPLICATION_BUSINESS_V2'&&p.application?.application_id===id&&p.application?.business_contract==='RONA_APPLICATION_BUSINESS_V2','APPLICATION_PASSPORT_IDENTITY_MISMATCH');const q=p.application;required(transportOf(q)===transportOf(a),'APPLICATION_TRANSPORT_MISMATCH');const kind=kindOf(q);const n=dialog('Паспорт заявки',(kind?`<canvas class="still" role="img" aria-label="${E(transportLabel(q))}"></canvas>`:'')+KV([['Как везём',transportLabel(q)],[transportAddressLabel(q),roadOf(q)?transportAddress(q):q.final_station],[transportCountLabel(q),knownVolume(q)],...planningFields(q),['Автоцистерна',roadOf(q)&&kind?(kind==='gas'?_t('Газовая, под давлением'):_t('Топливная, с отсеками')):null],['Номер заявки',q.application_id],['Клиент',q.client_name],['Продукт',q.product],['Объём',q.quantity_tonnes],['Цена',validNum(q.application_price)?FMT(q.application_price)+' '+txt(q.application_currency):null],['Договор',q.contract_id],['Статус',q.owner_status],['Сделка',q.deal_id],...safeFields(q.source_form_payload)]));if(kind){const canvas=n.querySelector('canvas.still');if(canvas)still9(canvas,{kind,col:RGB.ice,lv:0,roll:false});}}
function paymentPassport(a){const p=a.payment_passport;if(!p){dialog('Паспорт платежа','<p class="sub">'+T('Паспорт недоступен')+'</p>');return;}const items=[];arr(p.funding_events).forEach(f=>{items.push({kind:'funding',...f});arr(f.settlement_lines).forEach(x=>items.push({kind:'settlement',...x,funding_event_id:f.funding_event_id||x.funding_event_id||null}))});arr(p.unlinked_settlement_lines).forEach(x=>items.push({kind:'unlinked',...x}));const sums=new Map();for(const x of items){if(!['settlement','unlinked'].includes(txt(x.kind))||!validNum(x.amount)||!txt(x.currency))continue;const c=UPCASE(x.currency);sums.set(c,(sums.get(c)||0)+Number(x.amount))}const total=[...sums.entries()].map(([c,n])=>MONEY(n,c)).join('<br>')||T('Требует проверки');dialog('Паспорт платежа',`<h2>${E(a.deal_id)}</h2>${KVH([['Получено',AUTHM(p.funding_received)],['Потрачено',AUTHM(p.funding_spent)],['Списано в валюте платежа',total],['Остаток',AUTHM(p.funding_remaining)]])}<h2>${T('Платежи и банковский маршрут')}</h2>${items.map(x=>{const kind=txt(x.kind),native=UPCASE(x.currency),accounting=UPCASE(x.funding_currency||p.funding_currency),settlement=['settlement','unlinked'].includes(kind),entries=[['Получатель',E(x.recipient)],['Банковский получатель',E(x.bank_beneficiary_name||x.beneficiary_name)],['Банковский маршрут',E(x.bank_route_reference||x.bank_document)],['Платёж',E(x.payment_id||x.funding_event_id)],['Назначение',E(x.purpose||x.original_payment_purpose)]];if(settlement){entries.push(['Фактическое списание',MONEY(x.amount,native)],['В валюте сделки',MONEY(x.allocated_funding_amount??(native&&native===accounting?x.amount:null),accounting)])}else{entries.push(['Сумма финансирования',MONEY(x.funding_amount??x.allocated_funding_amount??x.amount,x.funding_currency||x.currency||p.funding_currency)]);if(validNum(x.acquired_amount)&&x.acquired_currency)entries.push(['Получено после конвертации',MONEY(x.acquired_amount,x.acquired_currency)])}return '<h2>'+T(settlement?'Расчётный платёж':'Финансирование')+'</h2>'+KVH(entries)}).join('')||'<p class="sub">'+T('Нет данных')+'</p>'}`);}

function readRadioDraft(){radioDraft.kind=$('#radioKind')?.value||radioDraft.kind;radioDraft.scope=$('#radioScope')?.value||radioDraft.scope;radioDraft.target=$('#radioTarget')?.value||'';radioDraft.body=$('#radioBody')?.value||'';}
const roadKinds={assignment:'ROAD_VEHICLE_ASSIGNMENT_SOURCE',route:'ROAD_ROUTE_SOURCE',position:'ROAD_CARRIER_POSITION_REPORT',consent:'ROAD_TRACKING_CONSENT',manifest:'ROAD_DELIVERY_MANIFEST'};
const roadLabels={assignment:'Документ назначения машины',route:'Подтверждённый маршрут',position:'Отчёт перевозчика',consent:'Согласие на GPS',manifest:'Итоговый реестр машин'};
async function roadManagement(d){requireTransportWrite(d);required(roadOf(d)&&isActive(d),'ROAD_DEAL_REQUIRED');const p=payload(await request('/portal/api/v1/admin/road-management?dealId='+encodeURIComponent(d.deal_id)));required(p?.contract==='RONA_ADMIN_ROAD_MANAGEMENT_V1'&&p.dealId===d.deal_id&&Array.isArray(p.documents)&&Array.isArray(p.assignments),'ROAD_AUTHORITY_SCOPE_REQUIRED');return p;}
const roadDocs=(p,k)=>p.documents.filter(x=>x.document_kind===k&&x.document_id&&x.document_key);
const roadVehicles=p=>p.assignments.filter(x=>x.assignment_id&&x.vehicle_number);
const roadDocSelect=(p,k,n='doc')=>selectInput('Документ',n,roadDocs(p,k).map(x=>[txt(x.document_id),txt(x.authoritative_filename||x.document_id)]));
const roadVehicleSelect=p=>selectInput('Машина','vehicle',roadVehicles(p).map(x=>[txt(x.assignment_id),txt(x.vehicle_number)]));
const roadTime=(f,k)=>{const a=new Date(txt(f.get(k)));required(Number.isFinite(a.getTime()),'ROAD_TIME_INVALID');return a.toISOString();};
const roadField=(l,n,t='text',a='')=>fieldInput(l,n,t,a);
const roadPost=(action,body)=>mutate(()=>owner('/admin/road/'+action,body),'deals');
async function roadManagementDialog(d){const p=await roadManagement(d);const n=()=>roadVehicles(p).length,cmr=roadDocs(p,'CMR'),st=data.deals?.roadCloseout?.[d.deal_id]||{};const upload=Object.entries(roadKinds).map(([k,kind])=>ROW(T(roadLabels[k]),String(roadDocs(p,kind).length),BTN('Прикрепить документ','road-upload:'+k))).join('');const review=cmr.map(x=>ROW(E(x.authoritative_filename||x.document_id),x.checked_by_admin?T('Проверено'):T('Требует проверки'),BTN(x.checked_by_admin?'Снять отметку':'Отметить проверенным','road-review:'+x.document_id))).join('');dialog('Управление автоперевозкой',KVH([['Машины',n()],['Подтверждено CMR',st.confirmedCMR??'—'],['Полная оплата',st.paymentConfirmed===true?T('Готово'):T('Требует проверки')]])+`<h2>${T('Документы')}</h2>${upload}${review}${keys(BTN('Прикрепить CMR','deal-upload:cmr'),BTN('Назначить машину','road-manage:assign',true,!roadDocs(p,roadKinds.assignment).length&&!cmr.length),BTN('Плановый маршрут','road-manage:plan',false,!roadDocs(p,roadKinds.route).length),BTN('Координаты перевозчика','road-manage:carrier-position',false,!n()||!roadDocs(p,roadKinds.position).length),BTN('Подключить GPS','road-manage:device-enroll',false,!n()||!roadDocs(p,roadKinds.consent).length),BTN('Прекратить отслеживание','road-manage:revoke',false,!n()),BTN('Подтвердить реестр машин','road-manage:manifest',false,!roadDocs(p,roadKinds.manifest).length),BTN('Подтвердить доставку по CMR','road-manage:delivery-proof',false,!n()||!cmr.some(x=>x.checked_by_admin)))}`);}
async function roadManagementAction(d,op,v){requireTransportWrite(d);required(roadOf(d)&&isActive(d),'ROAD_DEAL_REQUIRED');const p=await roadManagement(d),dealId=d.deal_id;const selectDoc=(f,k,n='doc')=>{const x=roadDocs(p,k).find(x=>x.document_id===f.get(n));required(x,'ROAD_DOCUMENT_SOURCE_SCOPE_REQUIRED');return x};const selectVehicle=f=>{const x=roadVehicles(p).find(x=>x.assignment_id===f.get('vehicle'));required(x,'ROAD_ASSIGNMENT_NOT_FOUND');return x};const act=(t,form,fn)=>dialog(t,form,fn,'Подтвердить');
 if(op==='road-upload'){required(Object.hasOwn(roadKinds,v),'ROAD_DOCUMENT_SOURCE_SCOPE_REQUIRED');dialog(roadLabels[v],`<label><span>${T('PDF')}</span>${FILE('name="file" accept="application/pdf,.pdf" required')}</label>`,f=>{const file=f.get('file');required(file instanceof File&&file.size>0&&file.name.toLowerCase().endsWith('.pdf'),'PDF_REQUIRED');const fd=new FormData();fd.append('file',file,file.name);return mutate(()=>owner('/admin/deals/'+encodeURIComponent(dealId)+'/road-source/'+v,fd),'deals');},'Прикрепить');return;}
 if(op==='road-review'){const x=roadDocs(p,'CMR').find(x=>x.document_id===v);required(x,'ROAD_DOCUMENT_SOURCE_SCOPE_REQUIRED');confirmAction('Подтверждение','Подтвердить выбранное действие?',x.checked_by_admin?'Снять отметку':'Отметить проверенным',()=>mutate(()=>owner('/admin/documents/'+encodeURIComponent(v)+'/review',{checked:!x.checked_by_admin}),'deals'));return;}
 if(v==='assign'){const docs=[...roadDocs(p,roadKinds.assignment),...roadDocs(p,'CMR')];required(docs.length,'ROAD_DOCUMENT_SOURCE_SCOPE_REQUIRED');act('Назначить машину',selectInput('Документ','doc',docs.map(x=>[x.document_id,x.authoritative_filename||x.document_id]))+roadField('Строка источника','row')+roadField('Номер машины','number')+`<label><span>${T('Фактическая загрузка, т')}</span><input name="load" type="number" min="0.001" step="0.001"></label>`+roadField('Начало рейса','from','datetime-local')+roadField('Окончание рейса','until','datetime-local'),f=>{const x=docs.find(x=>x.document_id===f.get('doc'));required(x,'ROAD_DOCUMENT_SOURCE_SCOPE_REQUIRED');return roadPost('assign',{dealId,vehicleNumber:txt(f.get('number')).trim(),sourceDocumentId:x.document_id,sourceRow:txt(f.get('row')).trim(),actualLoadTonnes:f.get('load')===''?null:Number(f.get('load')),activeFrom:roadTime(f,'from'),activeUntil:roadTime(f,'until')})});return;}
 if(v==='plan'){act('Плановый маршрут',roadDocSelect(p,roadKinds.route)+roadField('Строка источника','row')+`<label><span>${T('Координаты маршрута [долгота, широта]')}</span><textarea name="points" required></textarea></label>`,f=>{const x=selectDoc(f,roadKinds.route);let coordinates;try{coordinates=JSON.parse(txt(f.get('points')))}catch{throw new Error('ROAD_ROUTE_INVALID')}required(Array.isArray(coordinates)&&coordinates.length>=2&&coordinates.every(q=>Array.isArray(q)&&q.length===2&&Number.isFinite(q[0])&&Number.isFinite(q[1])&&Math.abs(q[0])<=180&&Math.abs(q[1])<=90),'ROAD_ROUTE_INVALID');return roadPost('plan',{dealId,sourceDocumentId:x.document_id,sourceRow:txt(f.get('row')).trim(),plan:{type:'LineString',coordinates}})});return;}
 if(v==='carrier-position'){act('Координаты перевозчика',roadVehicleSelect(p)+roadDocSelect(p,roadKinds.position)+roadField('Строка источника','row')+roadField('Долгота','lon','number','min="-180" max="180" step="any"')+roadField('Широта','lat','number','min="-90" max="90" step="any"')+roadField('Время наблюдения','at','datetime-local'),f=>roadPost(v,{assignmentId:selectVehicle(f).assignment_id,documentKey:selectDoc(f,roadKinds.position).document_key,sourceRow:txt(f.get('row')).trim(),longitude:Number(f.get('lon')),latitude:Number(f.get('lat')),observedAt:roadTime(f,'at')}));return;}
 if(v==='device-enroll'){act('Подключить GPS',roadVehicleSelect(p)+roadDocSelect(p,roadKinds.consent)+roadField('Время согласия','at','datetime-local'),async f=>{const a=selectVehicle(f);required(!a.revoked_at&&!a.device_enrolled,'ROAD_DEVICE_ENROLLMENT_DENIED');const x=await roadPost(v,{assignmentId:a.assignment_id,consentDocumentId:selectDoc(f,roadKinds.consent).document_id,consentAt:roadTime(f,'at')});required(x?.deviceId,'ROAD_DEVICE_ENROLLMENT_DENIED');setTimeout(()=>dialog('Одноразовый идентификатор GPS',`<p class="sub">${T('Сохраните идентификатор для подключения согласованного устройства. Повторно он не отображается.')}</p><p><code>${E(x.deviceId)}</code></p>`),0)});return;}
 if(v==='revoke'){act('Прекратить отслеживание',roadVehicleSelect(p),f=>roadPost(v,{assignmentId:selectVehicle(f).assignment_id}));return;}
 if(v==='manifest'){act('Подтвердить реестр машин',roadDocSelect(p,roadKinds.manifest)+roadField('Количество машин','count','number','min="1" max="100000" step="1"'),f=>roadPost(v,{dealId,documentId:selectDoc(f,roadKinds.manifest).document_id,vehicleCount:Number(f.get('count'))}));return;}
 if(v==='delivery-proof'){act('Подтвердить доставку по CMR',roadVehicleSelect(p)+selectInput('Документ','doc',roadDocs(p,'CMR').filter(x=>x.checked_by_admin).map(x=>[x.document_id,x.authoritative_filename||x.document_id]))+roadField('Время доставки','at','datetime-local')+`<label><input name="mark" type="checkbox" required> ${T('Отметка получателя на CMR подтверждена')}</label>`,f=>{const x=selectDoc(f,'CMR');required(x.checked_by_admin&&f.get('mark'),'CMR_ADMIN_REVIEW_REQUIRED');return roadPost(v,{assignmentId:selectVehicle(f).assignment_id,documentId:x.document_id,recipientMarkConfirmed:true,deliveredAt:roadTime(f,'at')})});return;}
 throw new Error('ROAD_ACTION_NOT_ALLOWED');}

async function act(s){const [op,...rest]=s.split(':'),v=rest.join(':');const a=chosen('apps',appRows()),d=selectedDeal(),doc=chosen('documents',rows('documents')),price=chosen('prices',rows('prices')),p=chosen('payments',rows('payments'));
if(op==='road-management'&&d){await roadManagementDialog(d);return;}if(['road-upload','road-review','road-manage'].includes(op)&&d){await roadManagementAction(d,op,v);return;}
if(op==='nav'){go(v);return;}
if(op==='app-passport'){if(a)await appPassport(a);return;}
if(op==='app'&&a){requireTransportWrite(a);const allowed={accept:{},reject:{reason:'ADMIN_REJECTED'},'supplier-approved':{},cancel:{reason:'SUPPLIER_RESOURCE_DENIED'}};if(!Object.hasOwn(allowed,v))return;confirmAction('Подтверждение','Подтвердить выбранное действие?','Подтвердить',()=>mutate(()=>owner('/admin/applications/'+encodeURIComponent(a.application_id)+'/'+v,allowed[v]),'apps'));return;}
if(op==='app-price'&&a){requireTransportWrite(a);dialog('Предложить другую цену',fieldInput('Цена','price','number','min="0.01" step="0.001"')+selectInput('Валюта','currency',[['USD','USD'],['RUB','RUB'],['KGS','KGS']],a.application_currency),f=>mutate(()=>owner('/admin/applications/'+encodeURIComponent(a.application_id)+'/counter-offer',{price:Number(f.get('price')),currency:f.get('currency')}),'apps'),'Предложить');return;}
if(op==='deal'&&d&&['confirm-product','confirm-volume','send-to-payments'].includes(v)){requireTransportWrite(d);confirmAction('Подтверждение','Подтвердить выбранное действие?','Подтвердить',()=>mutate(()=>owner('/admin/deals/'+encodeURIComponent(d.deal_id)+'/'+v,{}),'deals'));return;}
if(op==='deal-upload'&&d&&['addendum','invoice','cmr'].includes(v)){requireTransportWrite(d);required(v!=='cmr'||roadOf(d)&&roadAdminCapabilities?.road_document_upload_supported===true,'ROAD_DOCUMENT_UPLOAD_NOT_AVAILABLE');dialog('Прикрепить документ',`<label><span>${T('PDF')}</span>${FILE('name="file" accept="application/pdf,.pdf" required')}</label>`,f=>{const file=f.get('file');required(file instanceof File&&file.size>0&&file.name.toLowerCase().endsWith('.pdf'),'PDF_REQUIRED');const fd=new FormData();fd.append('file',file,file.name);return mutate(()=>owner('/admin/deals/'+encodeURIComponent(d.deal_id)+'/'+v,fd),'deals');},'Прикрепить');return;}
if(op==='road-complete'&&d&&roadOf(d)){required(transportWriteSupported(d)&&data.deals?.roadCloseout?.[d.deal_id]?.completionReady===true,'ROAD_CLOSEOUT_CMR_OR_CONFIRMED_PAYMENT_MISSING');confirmAction('Подтверждение','Закрыть автосделку после подтверждения всех CMR и полной оплаты?','Завершить сделку',()=>mutate(()=>owner('/admin/road/complete',{dealId:d.deal_id}),'deals'));return;}if(op==='deal-cancel'&&d){requireTransportWrite(d);dialog('Удалить сделку?',`<p class="sub">${T('Сделка будет аннулирована и исключена из активных показателей. История операции сохраняется.')}</p>`+fieldInput('Причина удаления','reason'),f=>mutate(()=>owner('/admin/deals/'+encodeURIComponent(d.deal_id)+'/cancel',{reason:txt(f.get('reason')).trim()}),'deals'),'Удалить сделку');return;}
if(op==='download'&&v){await downloadDoc(v);return;}
if(op==='doc-review'&&doc){confirmAction('Подтверждение',doc.checked_by_admin?'Снять отметку':'Отметить проверенным','Подтвердить',()=>mutate(()=>owner('/admin/documents/'+encodeURIComponent(doc.document_id)+'/review',{checked:!doc.checked_by_admin}),'documents'));return;}
if(op==='nav-item'){const [section,...parts]=rest,id=parts.join(':');required(['apps','documents'].includes(section)&&id,'HOME_TASK_TARGET_INVALID');if(section==='apps'){const app=arr(data.home?.applications).find(x=>txt(x.application_id)===id);if(app)filters.apps=app.business_bucket;}selections[section]=id;go(section);return;}
if(op.startsWith('reward-')){const d=rewardDeal();required(d?.dealId&&d.assignmentId,'AGENT_DEAL_SCOPE_REQUIRED');const {f,o,cur}=rewardSummary(d),docs=AR.docs(d);
if(op==='reward-details'){dialog('Детали',KVH([['Поступления',rewardAmount(f.cashReceived,cur)],['Оплачено контрагентам',rewardAmount(f.counterpartyCashOut,cur)],['Банковские комиссии',rewardAmount(f.bankFees,cur)],['ДДС',rewardAmount(f.netCashFlow,cur)],['Курсовая разница',rewardAmount(f.realizedFxReference,cur)]])+LIST(arr(f.paymentLines).flatMap(g=>arr(g.parts).map(p=>ROW(p.paymentId,rewardAmount(p.amount,cur))))));return;}
if(op==='reward-correction'){required(docs&&AR.editable(d,f,o),'OWNER_CORRECTION_NOT_APPROVED');const groups=o.paymentLines;dialog('Сохранить корректировку',`<div class="form">${groups.map((g,i)=>`<label><span>${E(g.label||g.name||g.counterpartyName||g.key)}</span><input type="number" step=".1" min="0" name="p${i}" value="${E(AR.round1(g.correctedAmount))}" ${g.resolved?'':'disabled'}></label>`).join('')}<label><span>${T('Корректировка расходов (доходов)')}</span><input type="number" step=".1" name="adjustment" required value="${E(AR.expenseDeltaFromSource(o.openSettlementAdjustment))}"></label></div>`,async values=>{const entries=Object.fromEntries(groups.map((g,i)=>[g.key,{value:values.get('p'+i),dirty:values.has('p'+i)&&AR.round1(values.get('p'+i))!==AR.round1(g.correctedAmount)}]));const m=AR.draft(d,entries,values.get('adjustment'));const result=await mutate(()=>AR.saveDraft(d,m),'bonus');say(result.result.downloaded?T('Корректировка сохранена. Подписанный акт PDF скачан.'):T('Корректировка сохранена')+' · '+txt(result.result.reason))},'Сохранить корректировку');return;}
if(op==='reward-issue'){required(d.ownerCorrection?.version&&docs?.currentAddendum,'OWNER_CORRECTION_OR_DS_MISSING');const needs=o.reward.value===null&&!AR.ownerSignedDs1ForManagement(d);dialog('Сформировать и скачать акт',`<p class="sub">${T('Подтвердите выпуск акта по сохранённой корректировке и применение подписи и печати')}</p>${needs?fieldInput('Сумма по подписанному ДС','amount','number','min="0" step=".1"'):''}<label><input type="checkbox" name="confirm" required> ${T('Подтверждаю подписание')}</label>`,async values=>{required(values.get('confirm'),'OWNER_SIGNING_CONFIRMATION_REQUIRED');const result=await mutate(()=>AR.savedIssue(d,values.get('amount')),'bonus');required(result?.downloaded,txt(result?.reason||'ACT_ISSUE_FAILED'));},'Сформировать и скачать акт');return;}
if(op==='reward-ds-bind'||op==='reward-ds-upload'){required(docs&&!docs.currentAddendum,'SIGNED_DS_ALREADY_BOUND_OR_UNAVAILABLE');const companyId=txt(docs.agentCompanyId||d.agentLegalEntityId);required(/^S-[0-9]{3,}$/.test(companyId),'AGENCY_ARCHIVE_COMPANY_NOT_FOUND');const bind=async documentId=>{await AR.docCall(d,'bind',{method:'POST',headers:{accept:'application/json','content-type':'application/json'},body:JSON.stringify({documentId})});const fresh=await AR.hydrate(d);required(txt(fresh.dealId)===txt(d.dealId)&&txt(fresh.assignmentId)===txt(d.assignmentId)&&txt(fresh.currentAddendum?.documentId)===documentId,'SIGNED_DS_BIND_READBACK_MISMATCH');return fresh};if(op==='reward-ds-bind'){const a=await request('/portal/agency-contracts?action=list').then(payload),company=arr(a.agents).find(x=>txt(x.agentCompanyId)===companyId);required(company,'AGENCY_ARCHIVE_COMPANY_NOT_FOUND');const ds=arr(company.documents).filter(x=>x.kind==='AGENCY_ADDENDUM'&&/^AGENCY-S-[0-9]{3,}-[A-Z0-9]{8}$/.test(txt(x.documentId)));dialog('Выбрать ранее загруженное ДС',selectInput('Дополнительное соглашение','document',ds.map(x=>[x.documentId,txt(x.reference)+' · '+txt(x.filename)]),''),ds.length?async form=>{const id=txt(form.get('document'));required(ds.some(x=>x.documentId===id),'SIGNED_DS_NOT_FOUND');await mutate(()=>bind(id),'bonus');}:null,'Закрепить ДС');return;}dialog('Прикрепить подписанный PDF',fieldInput('Номер и дата ДС','reference','text','minlength="3" maxlength="180"')+`<label><span>${T('Подписанный PDF до 20 МБ')}</span><input type="file" name="file" accept="application/pdf,.pdf" required></label><label><input type="checkbox" name="attest" required> ${T('Подтверждаю подписи на ДС')}</label>`,async values=>{const file=values.get('file'),ref=txt(values.get('reference')).trim();required(file&&/\.pdf$/i.test(file.name)&&file.size>0&&file.size<=20*1024*1024&&ref.length>=3&&values.get('attest'),'SIGNED_PDF_REQUIRED');const fd=new FormData();fd.append('file',file);fd.append('kind','AGENCY_ADDENDUM');fd.append('reference',ref);fd.append('attestedSigned','true');await mutate(async()=>{const r=await request('/portal/agency-contracts?action=upload&companyId='+encodeURIComponent(companyId),'POST',fd).then(payload);required(r.documentId,'DOCUMENT_ID_NOT_RETURNED');return bind(r.documentId)},'bonus');},'Загрузить ДС');return;}
if(op==='reward-ds-download'){const a=docs?.currentAddendum;required(a?.documentId&&docs.agentCompanyId,'SIGNED_DS_MISSING');const res=await request('/portal/agency-contracts?action=download&companyId='+encodeURIComponent(docs.agentCompanyId)+'&documentId='+encodeURIComponent(a.documentId)).then(payload);required(/^https:\/\//.test(txt(res.url)),'SIGNED_URL_INVALID');window.open(res.url,'_blank','noopener,noreferrer');return;}
if(op==='reward-act-download'){const [requestId,documentId]=v.split(':');required(rewardActs(docs).some(a=>txt(a.id)===requestId&&arr(a.documents).some(x=>txt(x.documentId)===documentId&&['BOTH_SIGNED','OWNER_SIGNED'].includes(x.stage))),'ACT_DOCUMENT_SCOPE_INVALID');const r=await AR.agentActScopedCall(d,'download-act',{requestId,documentId});required(/^https:\/\//.test(txt(r.url)),'ACT_SIGNED_URL_INVALID');window.open(r.url,'_blank','noopener,noreferrer');return;}
}
if(op==='payment-owner'){const item=arr(data.payments?.owner_exception_queue).find(q=>txt(q.payment_key)===v);if(!item)return;const allowed=paymentOwnerAllowed(item);const candidates=new Set(arr(item.candidate_deal_ids).map(String));const options=rows('payments').filter(x=>x.deal_key).map(x=>`<option value="${E(x.deal_key)}">${E(x.deal_id)} · ${E(x.client_display||'—')}${candidates.has(txt(x.deal_key))||candidates.has(txt(x.deal_id))?' · '+T('подсказка'):''}</option>`).join('');dialog('Требуется решение собственника',KVH([['Платёж',E(arr(item.payment_ids).join(', ')||item.exception_id)],['Сумма',MONEY(item.payment_amount,item.payment_currency)],['Контрагент',E(item.counterparty_name||item.reconciliation_class)]])+`<label>${T('Действие')}<select name="action" required>${allowed.has('BIND_TO_DEAL')?`<option value="BIND_TO_DEAL">${T('Привязать к сделке')}</option>`:''}${allowed.has('ASSIGN_ADVANCE_PAYMENT')?`<option value="ASSIGN_ADVANCE_PAYMENT">${T('Авансовый платёж')}</option>`:''}</select></label>${allowed.has('BIND_TO_DEAL')?`<label>${T('Сделка')}<select name="deal"><option value="">${T('Выберите сделку')}</option>${options}</select></label>`:''}`,allowed.size?async f=>{const action=txt(f.get('action')),deal_key=txt(f.get('deal'));required(allowed.has(action),'OWNER_ACTION_NOT_ALLOWED');const body={payment_key:txt(item.payment_key),action,expected_current_authority_id:item.current_authority_id??null,idempotency_key:globalThis.crypto?.randomUUID?crypto.randomUUID():'owner-'+Date.now()+'-'+Math.random().toString(16).slice(2)};if(action==='BIND_TO_DEAL'){required(rows('payments').some(d=>txt(d.deal_key)===deal_key),'DEAL_REQUIRED');body.deal_key=deal_key;}await mutate(()=>owner('/admin/payments-v7/owner-decision',body),'payments');required(loaded.payments,'ADMIN_PAYMENTS_V7_REFRESH_REQUIRED')}:null,'Подтвердить');return;}
if(op==='payment-passport'&&p){paymentPassport(p);return;}
if(op==='rail-complete'&&d&&!roadOf(DEALS[sel])&&railLife(d)?.completionReady===true){requireTransportWrite(DEALS[sel]);confirmAction('Завершить мониторинг','Сделка будет убрана из раздела Онлайн.','Завершить мониторинг',()=>mutate(()=>owner('/admin/rail-monitoring/'+encodeURIComponent(d.deal_id)+'/complete',{}),'rail'));return;}
if(op==='cash-last'||op==='cash-all'){const from=data.cash?.controls?.ledger_start,to=data.cash?.controls?.ledger_end;if(!from||!to){say(T('Доступный диапазон не получен'));return;}dateRange.from=op==='cash-last'?to:from;dateRange.to=to;await load('cash',true);return;}
if(op==='cash-period'){const from=$('#cashFrom')?.value||'',to=$('#cashTo')?.value||'';if(from&&to&&from>to){say(T('Проверьте период'));return}dateRange.from=from;dateRange.to=to;await load('cash',true);return;}
if(op==='price-details'){dialog('Публикация прайса',priceDetails());return;}if(op==='price-audience'){required(priceVia==='rail'||roadPriceReady(),'TRANSPORT_WRITE_CONTRACT_NOT_CONFIRMED');const client=$('#audClient')?.checked===true,agent=$('#audAgent')?.checked===true;confirmAction('Публикация прайса','Изменить доступ к текущему прайс-листу?','Применить',()=>mutate(()=>priceApi('audience','',{client,agent}),'prices'));return;}
if(op==='price-apply'||op==='price-reject'){required(priceVia==='rail'||roadPriceReady(),'TRANSPORT_WRITE_CONTRACT_NOT_CONFIRMED');const q=arr(data.prices?.updates?.proposals).find(x=>txt(x.proposalId)===v&&x.status==='UPDATE_AVAILABLE');if(!q)return;required(priceProposalPermit(q),'TRANSPORT_WRITE_CONTRACT_NOT_CONFIRMED');const fn=f=>mutate(()=>priceApi(op==='price-apply'?'apply':'reject',v,op==='price-reject'?{reason:txt(f.get('reason'))}:{}),'prices');dialog(op==='price-apply'?'Подтвердить обновление':'Подтвердить отклонение',op==='price-reject'?`<label><span>${T('Причина')}</span><input name="reason"></label>`:`<p class="sub">${T('Будет создана новая версия прайс-листа.')}</p>`,fn,op==='price-apply'?'Обновить':'Отклонить');return;}
if(op==='client-agent'){const x=chosen('people',peopleRows());if(!x?.client_id)return;const reps=arr(data.people?.agency?.agents).flatMap(a=>arr(a.representatives).length===1?[[txt(a.representatives[0].agent_person_id),a.legalName||a.agentCompanyId]]:[]);dialog('Закрепленный агент',selectInput('Агент','agentPersonId',[['','Без агента'],...reps],x.agent_person_id||''),f=>mutate(()=>owner('/admin/clients/'+encodeURIComponent(x.client_id)+'/agent',{agentPersonId:f.get('agentPersonId')||null}),'people'),'Сохранить');return;}
if(op==='radio-send'){readRadioDraft();const {kind,scope,target,body}=radioDraft;if(!body.trim()||(['CLIENT','AGENT'].includes(scope)&&!target)){say(T('Проверьте заполнение полей'));return;}confirmAction('Отправить сообщение?','Подтвердить отправку выбранному получателю','Отправить',async()=>{await mutate(()=>owner('/admin/radio',{kind,scope,targetId:target||null,body}),'radio');radioDraft.body='';render();});return;}
}
D.addEventListener('click',e=>{const n=e.target.closest('[data-real],[data-select-id],[data-select-filter],[data-go],[data-stage],[data-step],[data-view],[data-again]');if(!n)return;const ds=n.dataset;if(ds.real){e.preventDefault();act(ds.real).catch(err=>say(errCode(err)));return;}if(ds.selectFilter){const [k,v]=ds.selectFilter.split(':');filters[k]=v;if(k==='marketSource')marketSource=v;if(k==='priceVia'){priceVia=v;priceProduct='';priceLand='';delete selections.prices;}if(k==='rewardMode'){rewardMode=v;now6=null;}if(k==='deals'){sel=0;inside=false;refreshDealArray(k)};delete selections[k];render();return;}if(ds.selectId!==undefined){const id=ds.selectId;selections[lens]=id;if(['home','deals','rail','payments'].includes(lens)){const i=rows(lens).findIndex(x=>idOf(lens,x)===id);if(i>=0){sel=i;step=here(DEALS[sel]);wag=0}}render();return;}if(ds.go){go(ds.go);return;}if(ds.stage!==undefined){step=Number(ds.stage);place();return;}if(ds.step!==undefined){const n=DEALS[sel]?.wagons?.length||0;if(n){wag=clamp(wag+Number(ds.step),0,n-1);render(false);}return;}if(ds.view){look(ds.view);return;}if(ds.again!==undefined){world();return;}});
D.addEventListener('change',e=>{if(e.target.id==='radioScope'){readRadioDraft();render(false);}});
/* Exact approved graphics, now fed only by source-locked records. */
let appSpots=[];
const gateNames=[T('Заявка'),T('Цена'),T('Ресурс'),T('Сделка')];
function appVisualRows(){return appRows().map(a=>{const s=({NEW:0,WORK:1,DECISION:2,COMPLETED:3})[a.business_bucket],off=['REJECTED','CANCELLED','CANCELED'].includes(UPCASE(a.owner_status));return {id:a.application_id,s:off?Math.min(s,2):s,u:off?Math.min(s,2):s,c:off?'gr':tone(a.owner_status),off,st:status(a.owner_status)}})}
X.apps.pins=add=>{const a=chosen('apps',appRows());if(a)add('pin sel '+tone(a.owner_status),`<b>${E(a.application_id)}</b><span>${status(a.owner_status)}</span>`,{})};
// appDraw is the unmodified approved roadway/gate painting, with canonical queue as its input.
X.apps.draw=function(t,age,dt){ const A=appVisualRows(), k=appRows().indexOf(chosen('apps',appRows())), G=gateNames; if(k<0)return; let spots=appSpots; const ph = phone(), s = min(zone.w / (ph ? 3.7 : 3.4), zone.h / 2.9), P3 = lens3(zone.x + zone.w * (ph ? .485 : .46), zone.y + zone.h * (ph ? .66 : .64), s, .60, .22, 7), step3 = 1.02, gx = i => (i - 1.5) * step3, sw = calm ? .5 : (t * .34) % 1, q = A[k], e = ease2(dt), up = ease(age / 1.3); spots.length=0;
      /* the road */
      for (let j = -9; j <= 9; j++) { const z = j * .5, a = P3(-9, 0, z), b = P3(5, 0, z), g0 = f.createLinearGradient(a[0], a[1], b[0], b[1]); g0.addColorStop(0, 'rgba(140,176,226,0)'); g0.addColorStop(.6, `rgba(150,186,236,${.30 - Math.abs(j) * .025})`); g0.addColorStop(1, 'rgba(140,176,226,.02)'); trace([a, b], g0, 1); }
      for (let i = -14; i <= 8; i++) trace([P3(i * .5, 0, -4.5), P3(i * .5, 0, 4.5)], `rgba(150,186,236,${.17 * clamp(1 - Math.abs(i + 1) / 11)})`, 1);
      for (const z of [-.20, .20]) { const a = P3(-8, .005, z), b = P3(2.3, .005, z), g0 = f.createLinearGradient(a[0], a[1], b[0], b[1]); g0.addColorStop(0, 'rgba(255,74,52,0)'); g0.addColorStop(.75, 'rgba(255,74,52,.85)'); g0.addColorStop(1, 'rgba(255,74,52,0)'); trace([a, b], g0, 1.6); }
      if (!calm) for (let i = 0; i < 16; i++) { const u = (t * .045 + i / 16) % 1, z = i % 2 ? .20 : -.20, x = -7 + u * 9.2; trace([P3(x, .01, z), P3(x + .28, .01, z)], `rgba(255,190,170,${sin(u * PI) * .95})`, 2.4); }
      A.forEach(a => a.u += (a.s - a.u) * e * .55);
      const sheet3 = (a, i) => { const on = a === q, same = A.filter((b, j) => b.s === a.s && j < i).length, x = gx(a.u) - .26 - same * .20, y = .16 + (on ? .05 + (calm ? 0 : sin(t * 1.3) * .012) : 0), w = .36, h = .92, c = RGB[a.c], al = on ? 1 : .66, at = (yy, zz) => P3(x, y + yy * up, zz), c0 = at(h / 2, 0); if (on) { const g0 = f.createRadialGradient(c0[0], c0[1], 0, c0[0], c0[1], s * .75); g0.addColorStop(0, `rgba(${c},.34)`); g0.addColorStop(1, `rgba(${c},0)`); f.fillStyle = g0; f.fillRect(c0[0] - s, c0[1] - s, s * 2, s * 2); }
        const g1 = f.createLinearGradient(0, at(h, 0)[1], 0, at(0, 0)[1]); g1.addColorStop(0, on ? 'rgba(74,98,142,.98)' : 'rgba(44,60,90,.94)'); g1.addColorStop(1, on ? 'rgba(26,38,62,.98)' : 'rgba(18,27,44,.94)'); poly([at(0, -w), at(0, w), at(h, w), at(h, -w)], g1, `rgba(${c},${al})`, on ? 2 : 1.2); poly([at(h, -w), at(h, w), at(h - .055, w), at(h - .055, -w)], `rgba(${c},${al})`); for (let r = 0; r < 7; r++) trace([at(h - .17 - r * .095, -w + .07), at(h - .17 - r * .095, w - (r % 3 === 1 ? .30 : .09))], `rgba(214,230,250,${.55 * al})`, 1.6); spots.push([c0[0], c0[1], i]); if (on && pins[0]) pinAt(pins[0], at(h, 0)[0] - pins[0].n.offsetWidth / 2, at(h, 0)[1] - (ph ? 66 : 96)); if (on) { const p = at(h, 0); trace([[p[0], p[1] - (ph ? 14 : 44)], [p[0], p[1] - 3]], 'rgba(255,255,255,.7)', 1.2); } };
      for (let i = 0; i < 4; i++) { A.map((a, j) => [a, j]).filter(([a]) => round(a.u) === i).reverse().forEach(([a, j]) => sheet3(a, j));
        const st = q.off ? 'gr' : i < q.s ? 'ice' : i === q.s ? q.c : '', c = st ? RGB[st] : '122,150,192', a = st ? 1 : .7, x = gx(i), w = .60, h = 1.62 * up, d = .06, r = [P3(x, 0, -w), P3(x, h, -w), P3(x, h, w), P3(x, 0, w)], r2 = [P3(x + d, 0, -w), P3(x + d, h, -w), P3(x + d, h, w), P3(x + d, 0, w)]; { const g0 = f.createLinearGradient(0, r[1][1], 0, r[0][1]); g0.addColorStop(0, `rgba(${c},.02)`); g0.addColorStop(1, `rgba(${c},${i === q.s ? .30 : .13})`); poly(r, g0); const g1 = f.createLinearGradient(0, r[0][1], 0, P3(x, -h * .4, -w)[1]); g1.addColorStop(0, `rgba(${c},${i === q.s ? .24 : .10})`); g1.addColorStop(1, `rgba(${c},0)`); poly([r[0], P3(x, -h * .4, -w), P3(x, -h * .4, w), r[3]], g1); } trace(r2, `rgba(${c},${.35 * a})`, 1.5); r.forEach((p, j) => trace([p, r2[j]], `rgba(${c},${.35 * a})`, 1)); glow(r, c, i === q.s ? 3 : 2, a); if (i === q.s && !q.off) { const yy = h * (1 - sw); trace([P3(x, yy, -w), P3(x, yy, w)], `rgba(${c},${.8 * sin(sw * PI)})`, 2); } const p = P3(x, 0, ph ? -w : -w - .1); text(G[i], p[0] + (ph ? 6 : 10), p[1] + (ph ? 20 : 24), { s: ph ? 14 : 16, w: 600, d: 1, a: 'center', c: i === q.s ? '#fff' : 'rgba(190,208,232,.85)' }); } };
let cashCur='',cashBars=[],cashKind='';
const cashTypes={EXTERNAL_INFLOW:['Поступления','ok'],EXTERNAL_PAYMENT:['Оплаты','er'],REVERSAL:['Возвраты','ice'],FX_CONVERSION:['Обмен валюты','am'],OWN_ACCOUNT_TRANSFER:['Между своими счетами','gr']};
const cashCurrencies=()=>arr(data.cash?.periodSummary).filter(x=>x.currency);
function cashCurrency(){const xs=cashCurrencies();if(!xs.some(x=>x.currency===cashCur))cashCur=xs[0]?.currency||'';return cashCur;}
const cashDayRows=()=>arr(data.cash?.dailySummary).filter(x=>x.currency===cashCurrency()&&validNum(x.external_inflow)&&validNum(x.effective_external_payment)&&validNum(x.closing_balance)).sort((a,b)=>txt(a.operation_date).localeCompare(txt(b.operation_date)));
X.cash.left=()=>{const cur=cashCurrency(),rs=cashCurrencies();return `<ul class="deals">${rs.map(x=>item('ice','',E(x.currency),E(x.currency),`${T('Сейчас')} ${MONEY(x.closing_balance,x.currency)}`,x.currency===cur).replace('data-x=""',`data-cash-cur="${E(x.currency)}"`)).join('')}</ul><h2 class="cap">${T('Операции')}</h2><ul class="mini">${Object.entries(cashTypes).map(([k,[label,c]])=>`<li><button class="key" data-cash-kind="${k}" aria-pressed="${cashKind===k}"><i class="lamp ${c}"></i>${T(label)}</button></li>`).join('')}</ul><label><span>${T('Период с')}</span><input type="date" id="cashFrom" value="${E(dateRange.from||data.cash.period?.from||'')}"></label><label><span>${T('по')}</span><input type="date" id="cashTo" value="${E(dateRange.to||data.cash.period?.to||'')}"></label>${keys(BTN('Применить','cash-period',true),BTN('Последний день','cash-last'),BTN('Весь период','cash-all'))}`};
X.cash.mid=()=>{const cur=cashCurrencies().find(x=>x.currency===cashCurrency());return cur?`<div class="sum s">${[['opening_balance','На начало'],['external_inflow','Поступило'],['effective_external_payment','Оплачено'],['closing_balance','Остаток']].map(([key,title])=>`<div><b>${MONEY(cur[key],cur.currency)}</b>${T(title)}</div>`).join('')}</div>`:''};
function cashParty(x){const id=txt(x.canonical_counterparty_id),status=txt(x.counterparty_resolution_status),name=txt(x.canonical_counterparty_name)||txt(x.counterparty)||txt(x.source_counterparty)||'—';return{id,name,resolved:!!id&&status!=='TO_VERIFY'}}
function cashSourceKey(x){return [x.source_ref,x.bank_document_number,x.operation_date,x.executed_at_local,x.currency,x.amount,x.raw_counterparty_name||x.source_counterparty].map(txt).join('|')}
function cashGroup(rows,amountField){const groups=new Map();for(const x of rows){const party=cashParty(x),key=party.resolved?'ENTITY:'+party.id:'SOURCE:'+cashSourceKey(x);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(x)}return [...groups.values()].sort((a,b)=>cashParty(a[0]).name.localeCompare(cashParty(b[0]).name)).map(xs=>{const amount=xs.every(x=>validNum(x[amountField]))?xs.reduce((sum,x)=>sum+Number(x[amountField]),0):null;return `<li><span><b>${E(cashParty(xs[0]).name)}</b><small>${FMT(xs.length)} ${T('операций')}</small></span><b>${MONEY(amount,xs[0].currency)}</b><details><summary>${T('Детали')}</summary>${xs.map(x=>cashRaw(x,amountField)).join('')}</details></li>`;}).join('')}
function cashRaw(o,amountField='amount'){const fields=[o.operation_date,o.executed_at_local,o.raw_operation_type,o.direction,o.bank_document_number||o.finance_payment_id||o.source_ref,o.source_counterparty,o.bank_name,o.effective_payment_status].filter(Boolean).map(E).join(' · ');return `<div class="facts"><span>${E(cashParty(o).name)}</span><b>${MONEY(o[amountField],o.currency)}</b><small>${fields}${amountField==='effective_external_payment_amount'&&validNum(o.gross_amount)?' · gross: '+MONEY(o.gross_amount,o.currency):''}${validNum(o.reversed_amount)&&Number(o.reversed_amount)>0?' · reversed: '+MONEY(o.reversed_amount,o.currency):''}</small></div>`}
X.cash.right=()=>{const cur=cashCurrency(),p=data.cash,ops=arr(p.operations).filter(x=>x.currency===cur&&(!cashKind||x.raw_operation_type===cashKind)),day=p.period.from===p.period.to;let content='';if(day)content=ops.map(o=>cashRaw(o)).join('');else for(const [kind,label] of [['EXTERNAL_PAYMENT','Оплаты контрагентам'],['EXTERNAL_INFLOW','Внешние поступления'],['REVERSAL','Сторно / возвраты'],['FX_CONVERSION','Конвертации'],['OWN_ACCOUNT_TRANSFER','Переводы между собственными счетами'],['UNCLASSIFIED','Требуют проверки Finance']]){if(cashKind&&kind!==cashKind)continue;const rr=ops.filter(o=>o.raw_operation_type===kind&&(kind!=='EXTERNAL_PAYMENT'||validNum(o.effective_external_payment_amount)&&Number(o.effective_external_payment_amount)>0));if(!rr.length)continue;content+='<h2>'+T(label)+'</h2>'+(kind==='EXTERNAL_PAYMENT'||kind==='EXTERNAL_INFLOW'?'<ul class="rows tight">'+cashGroup(rr,kind==='EXTERNAL_PAYMENT'?'effective_external_payment_amount':'amount')+'</ul>':rr.map(x=>cashRaw(x)).join(''));}return `<h1>${E(p.period.from)} — ${E(p.period.to)}</h1><p class="sub">${T(cashTypes[cashKind]?.[0]||'Все операции')}, ${E(cur)}${cashKind?' · '+`<button class="lnk" data-cash-kind="">${T('Показать все')}</button>`:''}</p>${content||'<p class="sub">'+T('Подтверждённых операций нет')+'</p>'}`;};

X.cash.draw=function(t,age,dt){const rows=cashDayRows(),ph=phone(),n=rows.length;if(!n)return;const x0=zone.x+(ph?0:4),w=(zone.w-(ph?0:20))/n,top=zone.y+(ph?26:56),bot=ph?H-40:H-330;if(bot<=top)return;const points=rows.map(x=>[Number(x.external_inflow),-Math.abs(Number(x.effective_external_payment)),Number(x.closing_balance)]),opening=validNum(rows[0].opening_balance)?Number(rows[0].opening_balance):null,hi=Math.max(0,...points.flatMap(d=>[d[0],d[2]]),opening??0)*1.06,lo=Math.min(0,...points.map(d=>d[1]),...points.map(d=>d[2]),opening??0)*1.06,range=hi-lo;if(!(range>0))return;const sc=(bot-top)/range,y0=top+hi*sc,up=i=>ease((age-.15-i*.022)/.8);cashBars=[];
 const g0=f.createLinearGradient(0,y0,0,y0+(H-y0)*.9);g0.addColorStop(0,'rgba(70,112,176,.20)');g0.addColorStop(1,'rgba(70,112,176,0)');f.fillStyle=g0;f.fillRect(0,y0,W,H-y0);for(let j=0;j<13;j++){const y=y0+j*j*1.9;f.strokeStyle=`rgba(150,190,240,${.20*(1-j/13)})`;f.lineWidth=1;f.beginPath();for(let x=0;x<=W;x+=16)f.lineTo(x,y+sin(x*.012+j*1.7+t*.7)*(1+j*.34));f.stroke()}
 const bl=[];for(let i=0;i<n;i++){const x=x0+i*w,d=points[i],bw=Math.max(1,w*.56),u=up(i);if(d[1]<0)bar(x+w*.16,y0,bw,-d[1]*sc,RGB.er,.85*u);if(d[0]>0)bar(x+w*.16,y0,bw,d[0]*sc,RGB.ok,.85*u);bl.push([x+w*.45,y0-d[2]*sc]);cashBars.push([x,x+w,bot+20,rows[i].operation_date]);if(i===0||i===n-1||i%Math.max(1,Math.ceil(n/8))===0)text(txt(rows[i].operation_date).slice(5),x+w*.45,bot+20,{a:'center',s:ph?10:12});}
 const st=opening===null?[]:[[x0,y0-opening*sc]];bl.forEach(p=>{if(st.length)st.push([p[0],st.at(-1)[1]]);st.push(p)});if(st.length){const g2=f.createLinearGradient(0,top,0,y0);g2.addColorStop(0,'rgba(160,208,255,.24)');g2.addColorStop(1,'rgba(160,208,255,0)');poly([...st,[st.at(-1)[0],y0],[st[0][0],y0]],g2);glow(st,ICE,2);const p=st.at(-1);bulb(p[0],p[1],ICE,t,4.5)}trace([[x0,y0],[x0+zone.w,y0]],'rgba(230,240,252,.55)',1.2);if(!ph){text(T('Пришло'),x0-4,y0-14,{c:'rgba(120,232,176,.95)'});text(T('Ушло'),x0-4,y0+16,{c:'rgba(255,140,128,.95)'})}};
let priceProduct='',priceLand='',priceVia='rail';const priceGroup=()=>{const a=rows('prices').filter(p=>transportOf(p)===priceVia);if(!a.some(x=>x.product===priceProduct))priceProduct=a[0]?.product||'';return a.filter(x=>x.product===priceProduct&&(!priceLand||x.country===priceLand||x.country_of_origin===priceLand))};
const priceDetails=X.prices.right;X.prices.right=()=>'';
X.prices.left=()=>{const all=rows('prices').filter(p=>transportOf(p)===priceVia),a=priceGroup(),products=[...new Set(all.map(x=>x.product).filter(Boolean))],lands=[...new Set(all.filter(x=>x.product===priceProduct).map(x=>x.country||x.country_of_origin).filter(Boolean))];if(priceLand&&!lands.includes(priceLand))priceLand='';return `${transportIconGroup(priceVia,fuelKind({product:priceProduct})==='gas')}<div class="market"><div class="seg goods">${products.map(p=>`<button class="key" data-price-product="${E(p)}" aria-pressed="${p===priceProduct}">${E(p)}</button>`).join('')}</div><div class="seg">${['',...lands].map(c=>`<button class="key" data-price-land="${E(c)}" aria-pressed="${priceLand===c}">${c?E(c):T('Все страны')}</button>`).join('')}</div><div class="offers">${a.length?'':'<p class="sub">'+T('Нет подтверждённых цен для этого вида транспорта')+'</p>'}${a.map(p=>`<div><span>${E(p.producer||'—')}</span><button class="key" data-select-id="${E(idOf('prices',p))}">${E(roadOf(p)?(p.basis||transportAddress(p)||'—'):(p.final_station||p.basis||'—'))}<b>${MONEY(p.sale_price,p.currency)}</b></button></div>`).join('')}</div></div>`+(()=>{const p=chosen('prices',a);return (p?`<dl class="facts terms"><dt>${T('Действует')}</dt><dd>${E([p.delivery_period_from,p.delivery_period_to].filter(Boolean).join(' — ')||'—')}</dd><dt>${T('Опубликовано')}</dt><dd>${E(p.published_at||'—')}</dd><dt>${T('Видят')}</dt><dd>${p.publish_client?T('Клиенты'):T('Нет доступа')}${p.publish_agent?' · '+T('Агенты'):''}</dd></dl>`:'')+`<button class="key r act" type="button" data-real="price-details">${T('Опубликовать новые')}</button>`;})();};
X.prices.mid=()=>{const a=priceGroup(),x=chosen('prices',a);return `<div class="term"><div class="thead"><div class="tick"><h2>${E(x?.product||priceProduct||'—')}</h2><span>${E(x?.producer||'—')} · ${E(roadOf(x)?(x?.basis||transportAddress(x)||'—'):(x?.final_station||x?.basis||'—'))}</span><h1>${MONEY(x?.sale_price,x?.currency)}</h1></div></div><div class="cmp"><span class="avg">${T('Действующий прайс')}</span></div><div class="plot"><div class="hold"><h2>${T('История цен недоступна')}</h2><p>${T('Подтверждённая история цены этого прайса не поступила.')}</p></div></div></div>`;};
let newsRead='',newsSearch='',newsDate='',newsSource='';
const NEWS_PLATE='M103.2 2.8L136.9 45.7L105.4 66.8C114.4 72.2 121.6 78.6 126.9 85.9C132.3 93.2 136.5 102.7 139.5 114.3C140.9 119.9 142.3 124 143.7 126.6C144.7 128.3 146.5 130.3 149.2 132.6L158.9 124.3L162.3 127.8L138.6 147.9C133.9 145 130.4 141.8 128.4 138.4C126.9 136.1 124.1 128.4 120.2 115.2C118 108.3 115.3 102.3 111.9 97.4C108.6 92.4 105.1 88.7 101.4 86.2C97.7 83.7 92.7 81.4 86.3 79.3L79.8 83.7L79.8 124.3C85.7 126.3 92 129 98.6 132.6L108.7 123.7L111.8 127.1L86.4 147.9C77.2 143.3 69.2 140 62.4 138.1C55.6 136.2 48.7 135.3 41.8 135.3C33.2 135.3 24.8 136.7 16.8 139.6C12.6 141.1 7.9 143.9 2.7 147.9L0 145.6C6.5 137.3 13 131.3 19.5 127.3C26.1 123.4 34.1 120.8 43.7 119.4L43.7 115C43.7 108.7 42.8 103.6 41.2 99.6C39.6 95.6 36.6 91.4 32.3 87C28 82.6 23.5 79 18.7 76.2C15.6 74.4 11.3 72.7 5.8 70.9L5.8 66.9C11 64.9 17.5 61.4 25.2 56.2L43.7 43.8C43.7 35.4 43.1 29.4 41.9 25.8C40.7 22.2 38.4 19.2 35 16.8C31.6 14.4 27.9 13.2 23.7 13.2C21.1 13.2 18.8 13.6 16.7 14.4C14.6 15.1 12.1 16.6 9 18.8L5.8 16.4C10.8 11.2 15.4 7.7 19.5 5.8C23.6 4 28.6 3 34.6 3C41.3 3 46.9 4.4 51.3 7C55.8 9.7 59.1 13.3 61.3 18C62.6 20.8 63.4 24.8 63.6 30.1ZM90.1 17.3L79.8 24.4L79.8 78.3L118 52.8ZM75.3 27.4L63.6 35.5L63.6 120.1C67.5 120.7 71.4 121.6 75.3 122.8ZM43.7 49.3L21.9 64C26 65.9 29.4 67.9 32.1 69.8C34.8 71.8 38.7 75 43.7 79.6ZM251.8 2C263.1 3.1 272 4.8 278.4 6.8C288 9.9 296.4 14.2 303.7 19.9C310.9 25.5 316.6 32.2 320.7 39.8C324.7 47.5 326.8 55.9 326.8 64.8C326.8 73.2 324.6 81.4 320.3 89.5C316 97.5 308.6 106.6 298.2 116.7C287.7 126.8 277.2 134.5 266.6 139.9C256 145.3 245.6 147.9 235.4 147.9C224.6 147.9 214.1 145.2 203.9 139.8C193.8 134.4 185.9 127 180.4 117.5C174.8 108.1 172.1 97.6 172.1 86.1C172.1 79.6 172.8 73.2 174.1 67.1C175.5 61.1 177.9 54 181.3 46C187.7 42.8 195.3 38.4 203.9 32.8C208.5 29.8 220.2 22.3 239 10.5C242.8 8.2 247.1 5.3 251.8 2ZM244.3 21.4C239.9 21.1 235.5 20.9 231.3 20.8L231.3 78.5C231.3 84.8 230.8 89.1 230 91.6C229.1 94.1 227.6 96.7 225.3 99.3L207.2 116.7C213.4 121.9 219.1 125.6 224.6 127.8C230 130 236.6 131.3 244.3 131.8ZM248.5 47.5C253.2 51.5 257.7 54.4 261.9 56.2C266.1 58 270.6 58.9 275.6 58.9C280.1 58.9 284.4 58 288.2 56.2C292.1 54.4 296.2 51.5 300.5 47.5C296.8 42.6 293.3 39.1 290.1 36.7C284.3 32.5 278 29.2 271.2 26.8C264.5 24.3 256.9 22.7 248.5 21.7ZM211.2 33.6C205.7 37.7 201.7 41.1 199.3 43.9C196.1 47.7 193.5 52.2 191.3 57.5C189.2 62.9 188.1 68.7 188.1 75.1C188.1 88.9 193.4 101.7 204 113.7C207 110.9 208.9 108.1 209.9 105.3C210.8 102.5 211.2 97.1 211.2 89.1ZM248.5 88.2C253.2 83.6 257.5 80.4 261.5 78.6C265.5 76.8 270.1 75.9 275.4 75.9C280.9 75.9 285.9 76.9 290.3 78.8C294.8 80.8 299.5 84.1 304.6 89C306.3 82.5 307.2 76.9 307.2 72.2C307.2 67.8 306.9 64 306.3 60.7C305.7 58.3 304.7 55.3 303 51.8C297.4 56.3 292.4 59.4 288.3 61.1C284.1 62.7 279.5 63.6 274.4 63.6C269.8 63.6 265.6 62.8 261.7 61.3C257.9 59.7 253.5 57 248.5 53ZM248.5 131.8C256.7 131.4 263.4 130 268.6 127.8C276.4 124.5 283.1 119.9 288.9 114.1C294.6 108.3 299.3 101.2 303 93C294 84.5 284.9 80.3 275.5 80.3C270 80.3 264.8 81.7 259.9 84.7C256.2 86.8 252.4 90.3 248.5 95.2ZM462.5 0C473.8 2.8 482.7 6.2 489.1 10.4C497.7 15.9 504.2 22.7 508.6 30.7C513.1 38.7 515.3 47.2 515.3 56.2C515.3 62.6 514.2 69 512.1 75.3C509.9 81.6 506.3 88.6 501.4 96.2C499.6 98.9 491.1 110.5 475.8 130.8C483.6 127.4 491.5 125.7 499.3 125.7C502.7 125.7 505.6 125.9 508 126.4C510.3 126.9 512.2 127.1 513.4 127.1C514.5 127.1 515.5 126.6 516.5 125.6C517.4 124.6 519.5 121 522.7 114.7L527.4 116.6L510.7 147.9C501.8 145 494.5 143.5 488.7 143.5C482.1 143.5 476.7 144.7 472.5 147.3C468.3 149.8 464.2 154.2 460.2 160.5L456.3 158.5C458.5 151.9 462.4 143.6 468.2 133.8C477.6 117.6 484.7 104.3 489.4 93.9C483.4 90 478 87.3 473.1 85.6C468.3 83.9 463.1 83.1 457.6 83.1C453.1 83.1 448.8 83.7 444.8 84.8C440.8 86 436.1 88 430.7 91L430.7 108.2C430.7 118.7 430.1 126.2 429.1 130.7C428 135.2 425.6 139.7 421.8 144.4C418.1 149 413.3 152.9 407.4 156C401.5 159.1 395.4 160.6 389.1 160.6C386.5 160.6 384 160.4 381.6 159.9C380.1 159.6 376.1 158.5 369.3 156.5C362.6 154.5 358.8 153.4 357.9 153.2C356.1 152.9 354.2 152.7 352.1 152.7C349 152.7 346.3 153.2 343.9 154C341.6 154.9 338.8 156.4 335.5 158.6L332.7 156.2C339.4 144.4 348.4 138.5 359.8 138.5C364.4 138.5 370.4 139.3 377.7 140.9C382.2 141.9 385.3 142.4 386.9 142.4C390.4 142.4 393.5 141 396 138.1C398.5 135.3 399.8 131.7 399.8 127.2C399.8 121.5 397.8 116.7 393.9 112.8C390 108.9 385.1 106.9 379.4 106.9C375.7 106.9 371.6 108.5 367.3 111.7L364.6 109.2C367.5 105.6 370.4 102.9 373.2 101.3C376.1 99.7 379.3 98.9 382.9 98.9C385 98.9 387.2 99.3 389.4 100C391.7 100.7 394 101.8 396.4 103.2C395.3 97.5 393.3 93.1 390.5 90C385.7 84.7 379.5 82 372.2 82C369.1 82 366.5 82.4 364.5 83C362.9 83.5 361 84.7 358.6 86.4L356.3 83C359.8 79.4 363 76.9 365.9 75.5C368.8 74.1 372.1 73.4 375.6 73.4C378.6 73.4 381.3 73.9 383.9 74.8C386.4 75.6 389.8 77.5 394.1 80.4C394.1 75.1 393.3 70.9 391.6 67.8C389.8 64.7 386.8 61.9 382.5 59.4C378.2 56.8 374 55.6 369.9 55.6C366.2 55.6 362.4 56.9 358.6 59.5L356.3 56.2C359.2 53 361.9 50.9 364.5 49.7C367.6 48.1 371.1 47.3 374.8 47.3C378 47.3 381 47.7 383.7 48.7C386.4 49.6 389.9 51.5 394.1 54.3L394.1 32.5ZM430.7 52.5C436.8 56.1 442.2 58.6 446.7 60C451.2 61.4 455.9 62.1 460.7 62.1C466.3 62.1 471.5 61.2 476.5 59.5C481.5 57.8 487.3 54.7 493.9 50.2C490.3 40.9 484.1 33.4 475.4 27.7C466.7 22.1 456.9 19.2 446 19.2C441.4 19.2 436.3 20.1 430.7 21.8ZM426.2 23.1L414.3 29.1L414.3 113.1C414.3 122.9 413.3 129.9 411.3 134C409.4 138.2 405.6 142.2 400 146C406.7 145.5 411.6 144.2 414.6 142C419 138.9 422 135.1 423.7 130.6C425.3 126 426.2 118.3 426.2 107.4ZM430.7 85.7C436.4 83 441.3 81.1 445.3 80.1C449.3 79 453.6 78.5 458.2 78.5C464.1 78.5 469.5 79.4 474.6 81.1C479.6 82.8 485.1 85.6 490.9 89.6C492.7 85 494.1 80.6 495 76.4C495.9 72.1 496.4 68.1 496.4 64.3C496.4 61.5 496 58.4 495.3 55C488.2 59.5 482 62.6 477 64.3C472 66 466.7 66.8 461.2 66.8C456.5 66.8 451.8 66.1 447.2 64.8C442.5 63.5 437 61.1 430.7 57.7ZM671.4 0L673.3 4.5C668.7 6.8 665.2 9.1 662.9 11.3C660.7 13.5 659.1 16 658.2 18.8C657.3 21.6 656.8 25.7 656.8 31.2C656.8 32.9 656.9 35.3 656.9 38.2L658.6 111.1C658.7 119.1 659.6 124.4 661.1 126.9C662.2 128.6 663.6 129.5 665.1 129.5C667 129.5 669.9 127.6 673.9 123.8L676.8 127.5L658.6 143L652.5 147.9C647.4 145.5 643.7 142.4 641.6 138.4C639.4 134.4 638.2 128.1 637.9 119.3L600.1 147.9C579.1 134.1 564.8 127.1 557.1 127.1C555.2 127.1 553.6 127.7 552.3 128.9C551.4 129.8 550.9 131 550.9 132.5C550.9 134.2 551.5 136.1 552.7 138.1C554.4 140.8 555.2 142.6 555.2 143.5C555.2 144.7 554.7 145.8 553.8 146.6C552.9 147.5 551.8 147.9 550.5 147.9C548.9 147.9 547.6 147.3 546.6 146C545.1 144.2 544.4 142 544.4 139.2C544.4 136 545.3 132.5 547.1 128.7C548.9 124.8 551.6 120.6 555.1 116C555.8 115 556.4 114.1 557 113.3L571 94.2C561.6 87.1 554.9 80.3 551.1 73.8C547.3 67.3 545.4 60 545.4 52C545.4 42.6 547.8 33.9 552.6 25.9C557.4 17.9 564.6 11.6 574.2 6.9C583.8 2.3 593.7 0 603.8 0C619.4 0 634.4 5.4 648.8 16.2C652.3 12.5 655.7 9.5 659 7.1C662.2 4.7 666.4 2.3 671.4 0ZM623.4 22.7C615.2 18.6 607.1 16.6 598.9 16.6C590.3 16.6 582.1 18.5 574.5 22.3C566.9 26.1 561.2 31 557.4 37C553.6 43.1 551.8 49.2 551.8 55.5C551.8 68.9 559 80.7 573.4 91L606.1 46.4C601.2 43.7 596.8 42.4 592.9 42.4C587.5 42.4 583.1 44.9 579.6 50C579 51 578.3 51.6 577.7 51.6C577.3 51.6 576.9 51.4 576.5 51C576.2 50.6 576 50.1 576 49.5C576 47.5 577 44.7 579.1 41.1C581.1 37.5 584.1 34.6 588.1 32.4C592.1 30.2 596.3 29.1 600.8 29.1C605.3 29.1 610.5 30.2 616.3 32.4ZM636 32.7C634.2 30.6 632.9 29.3 632.2 28.7C631.8 28.3 630.2 27.1 627.4 25.1L584.7 83.3L637.2 83.3ZM574.3 97.6L565.4 109.7L615 131.1L638 114L637.6 97.6ZM815.6 3.5L820.1 3.5L820.1 21.2L847.2 3.5C860.9 12.2 870.4 19.1 875.7 24.3C880.9 29.5 884.3 34.4 886 39C887.6 43.5 888.5 50.2 888.5 59.1L888.5 121.3L858.4 147.9C850.4 144.7 843.5 142.3 837.6 140.8C831.8 139.3 825.9 138.3 820.1 137.9L820.1 176.1L783.7 176.1L783.7 136.1C773.9 136.7 765.9 138.2 759.5 140.5C753.1 142.9 746.7 146.6 740.3 151.8L737.1 147.9C746 138.2 753.7 131.4 760.2 127.5C766.6 123.6 774.4 120.7 783.7 118.8C783.6 110 782.5 102.9 780.3 97.5C778.1 92.1 774.1 87.3 768.3 82.9C762.5 78.5 755.1 75.1 746.1 72.7L746.1 68.6C750.7 66.3 754.8 63.9 758.4 61.6L783.7 45L783.7 38.1C783.7 31.8 783.1 27.1 781.8 24.1C780.6 21.2 778.3 18.7 774.9 16.8C771.5 14.8 767.8 13.9 763.7 13.9C759.2 13.9 754.2 15.5 748.7 18.8L746.1 15.8C750.7 11.6 755.1 8.5 759.5 6.5C763.9 4.5 768.8 3.5 774.1 3.5C780 3.5 785.4 4.8 790.3 7.3C795.1 9.8 798.6 12.9 800.6 16.6C802.7 20.4 803.8 25.5 803.9 31.8L815.6 23.8ZM820.1 58C825 61.3 829.2 63.6 832.9 64.8C836.5 66.1 840.3 66.7 844.4 66.7C848.5 66.7 852.4 66.1 856.1 64.8C859.8 63.6 864.1 61.3 869 58C869 52.4 868.1 47.8 866.5 44C864.9 40.3 861.4 36.3 856.1 32C850.8 27.7 843 23 832.8 17.9L820.1 26.3ZM815.6 29.3L803.9 37L803.9 171.8L815.6 171.8ZM783.7 50.4L762.4 64.6C766.8 66.5 770.6 68.6 773.7 70.8C776.9 72.9 780.2 75.8 783.7 79.4ZM820.1 93.5C825.3 90.6 829.8 88.6 833.4 87.5C837.1 86.4 840.9 85.8 844.7 85.8C848.6 85.8 852.3 86.4 855.8 87.5C859.4 88.5 863.8 90.5 869 93.5L869 63.1C863.6 66.2 859.1 68.4 855.5 69.5C851.9 70.6 848 71.1 843.8 71.1C839.7 71.1 836 70.6 832.6 69.6C829.2 68.6 825.1 66.7 820.1 63.8ZM820.1 118.8C827.8 119.1 835.4 120.2 842.8 122.2C850.3 124.2 859 127.6 869 132.3L869 99C864.2 95.7 859.9 93.4 856.3 92.2C852.8 91 848.9 90.4 844.7 90.4C840.6 90.4 836.7 91 833.1 92.2C829.4 93.4 825.1 95.7 820.1 99ZM979.2 58.1L979.2 131.2C969.4 135.1 962.3 138.4 958 140.9C954.6 142.8 951.5 145.1 948.4 147.9C938.9 142.2 931.1 138.2 924.9 136C920.2 134.3 914.9 133.4 909 133.1L908 131.2C910.5 129.1 912 127.2 912.7 125.5C913.6 123.3 914.1 119.5 914.1 114.3L914.1 60.6C926 56.7 936.2 51.1 944.7 43.8C953.9 50 965.4 54.7 979.2 58.1ZM933.8 121.7L959.3 132.1L959.3 70.1C951.3 66.4 945.6 63.9 942.3 62.7C939.9 61.9 937.1 61.1 933.8 60.5ZM1048.7 80.1L1071.4 91.9L1071.4 133C1065.9 133.5 1061 134.9 1056.5 137C1052.1 139.2 1047.1 142.8 1041.5 147.9C1036.6 145.1 1032.4 143.1 1028.9 142C1025.3 140.9 1021.6 140.3 1017.6 140.3C1011.5 140.3 1006 142.2 1001.3 145.9C999.5 147.3 998.2 147.9 997.5 147.9C996.7 147.9 996 147.6 995.3 146.9C994.6 146.2 994.2 145.4 994.2 144.7C994.2 143.9 994.9 142.9 996.3 141.6C997.1 140.8 998.4 139.3 1000.3 137.1L1009.2 126.1L1021.7 109.4L1000.4 97.9L1000.4 61.4C1007.1 59.3 1012.4 57 1016.2 54.4C1020 51.9 1023.7 48.3 1027.2 43.8C1035.5 47.4 1042.2 49.8 1047.3 51.3C1051 52.2 1054.4 52.7 1057.8 52.7C1061.4 52.7 1064.3 51.9 1066.3 50.3C1068.3 48.7 1069.3 47.1 1069.3 45.3C1069.3 44.1 1068.7 43 1067.4 41.8C1064.8 39.5 1063.6 37.3 1063.6 35.2C1063.6 33.1 1064.1 31.5 1065.2 30.3C1066.3 29.1 1067.6 28.5 1068.9 28.5C1070.8 28.5 1072.4 29.3 1073.9 31C1075.3 32.7 1076.1 34.9 1076.1 37.6C1076.1 40.4 1075.5 43.1 1074.3 45.8C1073.1 48.5 1070.9 51.9 1067.5 56.2ZM1020.1 86.8L1033.5 93.7L1054.8 65.4C1050.4 66.7 1046.6 67.3 1043.5 67.3C1035.4 67.3 1027.7 64.6 1020.1 59.3ZM1036.9 95.7L1013.4 127.2C1016.2 126.3 1018.9 125.6 1021.4 125.1C1023.9 124.6 1026.1 124.4 1028.1 124.4C1035.6 124.4 1043.4 126.9 1051.5 131.8L1051.5 103.5ZM1085.7 54.5L1113 20.9L1115.8 20.9L1114.8 47.9L1134.5 47.9L1134.5 58.8L1114.8 58.8L1114.8 124.6L1125.8 132.7L1132 127.8L1134.5 130.8L1112.9 147.9C1105.6 140.5 1097.3 135.4 1088.1 132.7L1088.1 130.8C1090.7 129 1092.4 127.2 1093.3 125.3C1094.4 122.9 1094.9 119.4 1094.9 114.8L1094.9 58.8L1085.7 58.8Z';
const newspaperMast=`<svg viewBox="-4 -4 1142.5 184.1" role="img" aria-label="RONA Post"><path d="${NEWS_PLATE}"/></svg>`;
const newsRows=()=>rows('news').filter(n=>(!newsSearch||[n.headline,n.content_text,n.summary].some(v=>txt(v).toLowerCase().includes(newsSearch.toLowerCase())))&&(!newsDate||txt(n.source_published_at).slice(0,10)===newsDate)&&(!newsSource||n.source_name===newsSource));
function newsArticle(n,lead=false){const id=idOf('news',n),content=txt(n.summary||n.content_text);return `<article class="${lead?'lead':''}"><em>${E(n.category||n.product)}</em><h3><button data-news-read="${E(id)}">${E(n.headline)}</button></h3>${lead?`<p class="deck">${E(n.summary||'')}</p>`:''}<p class="by">${E(n.source_name)}, ${E(txt(n.source_published_at||n.created_at).slice(0,10))}</p><div class="txt"><p>${E(content.slice(0,lead?500:280))}</p></div><button class="more" data-news-read="${E(id)}">${T('Читать')}</button></article>`}
X.news.mid=()=>{const rs=newsRows(),n=rs.find(x=>idOf('news',x)===newsRead),sources=[...new Set(rows('news').map(x=>x.source_name).filter(Boolean))];const form=`<div class="desk"><label><span>${T('Поиск')}</span><input type="search" id="newsSearch" value="${E(newsSearch)}" placeholder="${T('Слово или тема')}"></label><label><span>${T('Дата')}</span><input type="date" id="newsDate" value="${E(newsDate)}"></label><label><span>${T('Источник')}</span><select id="newsSource"><option value="">${T('Все источники')}</option>${sources.map(x=>`<option value="${E(x)}" ${newsSource===x?'selected':''}>${E(x)}</option>`).join('')}</select></label></div>`;return `<div class="press"><div class="paper${n?' in-page':''}">${n?`<header class="run"><button data-news-read="">${T('На первую полосу')}</button><b>${newspaperMast}</b><span>${E(txt(n.source_published_at||n.created_at).slice(0,10))}</span></header><div class="full"><em>${E(n.category||n.product)}</em><h2>${E(n.headline)}</h2><p class="deck">${E(n.summary)}</p><p class="by">${E(n.source_name)}</p><div class="txt two">${txt(n.content_text||n.summary).split(/\n+/).map(p=>`<p>${E(p)}</p>`).join('')}</div></div>`:`<header class="mast"><p>${T('Новостной выпуск')}</p><h1>${newspaperMast}</h1><p>${T('Топливный рынок')}<br>${T('стран СНГ')}</p></header><p class="dateline"><span>${E(txt(rs[0]?.source_published_at||'').slice(0,10))}</span><span>${T('Найдено:')} ${rs.length}</span></p>${form}${rs.length?`<div class="front"><section>${rs.slice(1,3).map(n=>newsArticle(n)).join('')}</section><section class="lead">${newsArticle(rs[0],true)}</section><section>${rs.slice(3).map(n=>newsArticle(n)).join('')}</section></div>`:`<div class="none"><h2>${T('По этому запросу материалов нет')}</h2></div>`}`}</div></div>`};
D.addEventListener('click',e=>{const n=e.target.closest('[data-cash-cur],[data-cash-kind],[data-price-product],[data-price-land],[data-news-read]');if(!n)return;const ds=n.dataset;if(ds.cashCur!==undefined){cashCur=ds.cashCur;cashKind='';}if(ds.cashKind!==undefined)cashKind=cashKind===ds.cashKind?'':ds.cashKind;if(ds.priceProduct!==undefined){priceProduct=ds.priceProduct;priceLand='';delete selections.prices;}if(ds.priceLand!==undefined){priceLand=ds.priceLand;delete selections.prices;}if(ds.newsRead!==undefined)newsRead=ds.newsRead;render(false);});
D.addEventListener('change',e=>{const x=e.target;if(x.id==='newsSearch')newsSearch=x.value.trim();else if(x.id==='newsDate')newsDate=x.value;else if(x.id==='newsSource')newsSource=x.value;else return;newsRead='';render(false);});

/* Existing authenticated access operations; same backend payloads, approved keys/dialog. */
const userRole=u=>txt(u?.role)||(arr(u?.roles).some(x=>UPCASE(x)==='AGENT')?'Агент':'Клиент');
const userContracts=()=>arr(data.people?.authority?.contracts).filter(x=>!['REVOKED','ARCHIVED','CANCELLED','EXPIRED'].includes(UPCASE(x.contractStatus||x.status))&&!['ARCHIVED','SUPERSEDED'].includes(UPCASE(x.lifecycleState||x.lifecycle_state))&&!['REJECTED','SUPERSEDED'].includes(UPCASE(x.authorityState||x.authority_state)));
const contractKey=x=>txt(x?.contractId||x?.contract_id||x?.id), contractLabel=x=>txt(x?.currentExternalContractNumber||x?.externalContractNumber||x?.contractNumber||contractKey(x));
const contractList=(xs,name='contractIds')=>`<div class="form">${xs.map(c=>`<label><input type="checkbox" name="${E(name)}" value="${E(contractKey(c))}">${E(c.companyName||c.company_name||c.clientName||'')} · ${E(contractLabel(c))}</label>`).join('')}</div>`;
const passwordPolicy=p=>p.length>=10&&/[A-ZА-ЯЁ]/.test(p)&&/[a-zа-яё]/.test(p)&&/[0-9]/.test(p)&&/[^A-Za-zА-Яа-яЁё0-9\s]/.test(p);
const passwordFields=()=>fieldInput('Пароль','password','password','autocomplete="new-password" minlength="10"')+fieldInput('Повторите пароль','repeat','password','autocomplete="new-password" minlength="10"');
function getPassword(f){const p=txt(f.get('password'));required(p===txt(f.get('repeat')),'ADMIN_PASSWORD_MISMATCH');required(passwordPolicy(p),'PASSWORD_POLICY_FAILED');return p;}
const signedPDF=(f)=>{const file=f.get('file');required(file instanceof File&&file.size>0&&(!file.type||file.type==='application/pdf')&&file.name.toLowerCase().endsWith('.pdf'),'PDF_REQUIRED');return file;};
async function attachSigned(clientId,contractId,file){required(clientId&&contractId,'CONTRACT_CONTEXT_MISSING');const fd=new FormData();fd.set('clientId',clientId);fd.set('adminClaimsBilateralSigned','true');fd.set('adminAttestation',JSON.stringify({type:'BILATERAL_SIGNED_CONTRACT_ATTESTATION',confirmed:true}));fd.set('file',file);return auth('/contracts/'+encodeURIComponent(contractId)+'/signed-document/attach',fd);}
const accessActions=()=>keys(BTN('Добавить компанию','company-create',true),BTN('Создать доступ','access-create'));
const basePeopleLeft=X.people.left;X.people.left=()=>basePeopleLeft()+accessActions();
const basePeopleRight=X.people.right;X.people.right=()=>{const x=chosen('people',peopleRows());let out=basePeopleRight();if(!x)return accessActions();if(filters.people==='companies'&&x.client_id){const cs=userContracts().filter(c=>txt(c.clientId||c.client_id||c.companyId||c.company_id)===txt(x.client_id)||contractKey(c)===txt(x.contract_id));out+=keys(BTN('Войти в кабинет','entity:COMPANY',true),BTN('Удалить компанию','retire:COMPANY'));out+=`<h2>${T('Договоры')}</h2>${LIST(cs.map(c=>ROW(contractLabel(c),localLabel(c.contractStatus||c.status),BTN('Прикрепить договор','attach-contract:'+contractKey(c)))))}`;}if(filters.people==='agents'){if(x.agentCompanyId){out+=`<h2>${T('Подписанные агентские документы')}</h2>${LIST(arr(x.documents).map(d=>ROW(localLabel(d.kind)+' · '+txt(d.reference),d.filename,BTN('Скачать','agency-download:'+d.documentId))))}${keys(BTN('Прикрепить подписанный PDF','agency-upload',true))}`;}const reps=arr(x.representatives);for(const q of reps){const id=txt(q.agent_person_id);if(id)out+=keys(BTN('Войти в кабинет','entity-agent:'+id,true),BTN('Удалить агента','retire-agent:'+id));}if(x.agent_person_id)out+=keys(BTN('Войти в кабинет','entity:AGENT',true),BTN('Удалить агента','retire:AGENT'));}if(filters.people==='users'&&x.id){const pending=x.deletionPending===true;out+=`<h2>${T('Договоры / права')}</h2>${LIST(arr(x.bindings).map(b=>ROW(b.company||b.contractId,`${txt(b.representationRole)} ${txt(b.rights)} · ${localLabel(b.status)}`,(!b.kind||UPCASE(b.kind)==='CLIENT_CONTRACT')&&['REVOKED','SUSPENDED'].includes(UPCASE(b.status))?BTN('Восстановить','binding-restore:'+b.contractId):'')))}`;out+=keys(!pending&&!userRole(x).toLowerCase().includes('агент')?BTN('Добавить договор','user-add-contract'):'',!pending?BTN('Сменить пароль','user-password'):'',BTN(pending?'Повторить удаление':'Удалить','user-delete'));}return out};
function entityId(kind,x,explicit){if(explicit)return explicit;if(kind==='COMPANY')return txt(x?.client_id);return txt(x?.agent_person_id)}
async function beginImpersonation(kind,id){required(id,'ENTITY_ID_REQUIRED');const p=await auth('/impersonation/targets/'+(kind==='AGENT'?'agent':'company')+'/'+encodeURIComponent(id)),xs=arr(p.users);const allow=!(p.canImpersonate===false)&&(xs.length===1||(kind==='COMPANY'&&xs.length>1)||p.subjectMode==='ADMIN_ENTITY');if(!allow){say(T('Для этой сущности нет активной Portal-учётной записи.'));return;}const content=(xs.length?selectInput('Пользователь кабинета','targetPortalUserId',xs.map(u=>[txt(u.portal_user_id||u.id),[u.display_name||u.name||'Пользователь',u.login_name||u.login].filter(Boolean).join(' · ')])): `<p class="sub">${T('Открытие кабинета в административном режиме просмотра.')}</p>`);dialog('Войти в кабинет',content,async f=>{const targetPortalUserId=txt(f.get('targetPortalUserId'))||null;const r=await fetch('/portal/admin-authority/impersonation/start',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'content-type':'application/json',accept:'application/json','x-rona-admin-handoff':'clients-agents-v8'},body:JSON.stringify({kind,entityId:id,targetPortalUserId})}),j=await r.json().catch(()=>null);required(r.ok&&j&&j.ok!==false,j?.code||'IMPERSONATION_START_FAILED');const a=payload(j),sessionId=txt(a.impersonation?.id),target=txt(a.targetPath);required(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sessionId)&&['/portal/client','/portal/agent'].includes(target),'IMPERSONATION_START_FAILED');location.assign(target+'?impSession='+encodeURIComponent(sessionId));},'Войти в кабинет');}
async function retireEntity(kind,id){required(id,'ENTITY_ID_REQUIRED');const path='/retirement/'+(kind==='AGENT'?'agent':'company')+'/'+encodeURIComponent(id),p=await auth(path+'/preview',{});required(p?.operationId&&p?.confirmationNonce,'RETIREMENT_PREVIEW_INVALID');const impact=p.preview?.impact||{};dialog(kind==='AGENT'?'Удалить агента':'Удалить компанию',`<p class="sub">${T('История сохраняется без удаления бизнес-данных.')}</p>`+KV(kind==='AGENT'?[['Доступы',impact.agentBindings],['Назначения',impact.companyAssignments]]:[['Доступы',impact.clientBindings],['Назначения агента',impact.agentAssignments]]),()=>mutate(()=>auth(path+'/execute',{operationId:p.operationId,confirmationNonce:p.confirmationNonce}),'people'),'Удалить');}
const originalAct=act;
act=async function(s){const [op,...rest]=s.split(':'),v=rest.join(':'),x=chosen('people',peopleRows());
if(op==='entity'||op==='entity-agent'){await beginImpersonation(op==='entity-agent'?'AGENT':v,entityId(op==='entity-agent'?'AGENT':v,x,op==='entity-agent'?v:null));return;}
if(op==='retire'||op==='retire-agent'){await retireEntity(op==='retire-agent'?'AGENT':v,entityId(op==='retire-agent'?'AGENT':v,x,op==='retire-agent'?v:null));return;}
if(op==='company-create'){const countries=['Россия','Беларусь','Казахстан','Армения','Азербайджан','Кыргызстан','Таджикистан','Узбекистан','Туркменистан','Молдова'];dialog('Добавить компанию',fieldInput('Название компании','legalName')+fieldInput('ИНН','taxIdentifier')+selectInput('Страна регистрации','registrationCountry',countries.map(x=>[x,T(x)]))+`<label><span>${T('Действующий двусторонне подписанный договор')}</span>${FILE('name="file" accept="application/pdf,.pdf" required')}</label><label><input type="checkbox" name="confirmed" required>${T('Подтверждаю двустороннее подписание договора')}</label>`,async f=>{required(f.get('confirmed')!==null,'BILATERAL_ATTESTATION_REQUIRED');const file=signedPDF(f),hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('');let created;await mutate(async()=>{const p=await auth('/companies',{legalName:txt(f.get('legalName')).trim(),taxIdentifier:txt(f.get('taxIdentifier')).trim(),registrationCountry:f.get('registrationCountry'),signedPdfSha256:hash});created=p.company||p;required(created.clientId&&created.contractId&&created.externalContractNumber&&created.registeredContractLinked===true,'COMPANY_CREATE_RESPONSE_INVALID');try{await attachSigned(created.clientId,created.contractId,file);}catch(e){await load('people',true);throw new Error('COMPANY_CREATED_CONTRACT_PENDING:'+errCode(e));}},'people');},'Добавить компанию');return;}
if(op==='attach-contract'&&x?.client_id){const c=userContracts().find(c=>contractKey(c)===v);required(c&&(txt(c.clientId||c.client_id||c.companyId||c.company_id)===txt(x.client_id)||txt(x.contract_id)===v),'CONTRACT_CONTEXT_MISSING');dialog('Прикрепить договор',`<label><span>${T('Действующий двусторонне подписанный договор')}</span>${FILE('name="file" accept="application/pdf,.pdf" required')}</label><label><input type="checkbox" name="confirmed" required>${T('Подтверждаю двустороннее подписание договора')}</label>`,f=>{required(f.get('confirmed')!==null,'BILATERAL_ATTESTATION_REQUIRED');return mutate(()=>attachSigned(x.client_id,v,signedPDF(f)),'people');},'Прикрепить');return;}
if(op==='agency-download'&&x?.agentCompanyId){const doc=arr(x.documents).find(d=>txt(d.documentId)===v);required(!!doc,'DOCUMENT_ID_REQUIRED');const d=await request('/portal/agency-contracts?action=download&companyId='+encodeURIComponent(x.agentCompanyId)+'&documentId='+encodeURIComponent(doc.documentId)).then(payload);required(/^https:\/\//.test(txt(d?.url)),'SIGNED_URL_FAILED');const a=D.createElement('a');a.href=d.url;a.target='_blank';a.rel='noopener noreferrer';a.download=d.filename||doc.filename||'agreement.pdf';D.body.append(a);a.click();a.remove();return;}
if(op==='agency-upload'&&x?.agentCompanyId){dialog('Подписанный договор',selectInput('Тип подписанного документа','kind',[['AGENCY_CONTRACT',T('Агентский договор')],['AGENCY_ADDENDUM',T('Дополнительное соглашение')]],'AGENCY_CONTRACT')+`<label><span>${T('Номер договора / ДС')}</span><input name="reference" maxlength="180"></label><label><span>${T('Подписанный PDF до 20 МБ')}</span><input type="file" name="file" accept="application/pdf,.pdf" required></label><label><input type="checkbox" name="attest" required> ${T('Подтверждаю, что PDF подписан сторонами и относится к выбранной компании')}</label>`,async f=>{const file=f.get('file'),kind=txt(f.get('kind'));required(file&&file.size>0&&file.size<=20*1024*1024&&/\.pdf$/i.test(file.name)&&(!file.type||file.type==='application/pdf')&&f.get('attest')&&['AGENCY_CONTRACT','AGENCY_ADDENDUM'].includes(kind),'SIGNED_PDF_REQUIRED');const fd=new FormData();fd.append('file',file);fd.append('kind',kind);fd.append('reference',txt(f.get('reference')).trim());fd.append('attestedSigned','true');await mutate(()=>request('/portal/agency-contracts?action=upload&companyId='+encodeURIComponent(x.agentCompanyId),'POST',fd),'people');},'Сохранить документ');return;}
if(op==='access-create'){const roles=arr(data.people?.workspace?.rightsModel?.clientRoles);const rs=roles.length?roles:['Уполномоченный представитель','Директор','Бухгалтер','Логистика'];dialog('Создать доступ',fieldInput('Ф.И.О. пользователя','name')+fieldInput('Единый логин','login')+fieldInput('Электронная почта','email','email')+`<label><span>${T('Телефон')}</span><input name="phone" type="tel"></label>`+passwordFields()+selectInput('Роль','role',[['Клиент',T('Клиент')],['Агент',T('Агент')]],'Клиент')+selectInput('Права','bindingRole',rs.map(x=>[x,T(x)]),rs[0])+`<h2>${T('Договоры')}</h2>${contractList(userContracts())}`,async f=>{const role=f.get('role'),ids=f.getAll('contractIds').map(txt).filter(Boolean);if(role==='Клиент')required(ids.length,'COMPANY_REQUIRED');const initialPassword=getPassword(f);await mutate(()=>auth('/access/users',{name:txt(f.get('name')).trim(),login:txt(f.get('login')).trim(),email:txt(f.get('email')).trim(),phone:txt(f.get('phone')).trim(),initialPassword,role,bindingRole:f.get('bindingRole')||'Уполномоченный представитель',contractIds:role==='Агент'?[]:ids}),'people');filters.people='users';render();},'Создать доступ');return;}
if(op==='user-password'&&x?.id&&!x.deletionPending){dialog('Сменить пароль',passwordFields(),f=>mutate(()=>auth('/access/users/'+encodeURIComponent(x.id)+'/password',{password:getPassword(f)}),'people'),'Сохранить');return;}
if(op==='user-add-contract'&&x?.id&&!x.deletionPending&&!userRole(x).toLowerCase().includes('агент')){const existing=new Set(arr(x.bindings).filter(b=>UPCASE(b.status)==='ACTIVE').map(b=>txt(b.contractId)));dialog('Добавить договор пользователю',contractList(userContracts().filter(c=>!existing.has(contractKey(c)))),f=>{const contractIds=f.getAll('contractIds').map(txt).filter(Boolean);required(contractIds.length,'COMPANY_REQUIRED');return mutate(()=>auth('/access/users/'+encodeURIComponent(x.id)+'/contracts',{contractIds}),'people');},'Добавить');return;}
if(op==='binding-restore'&&x?.id&&arr(x.bindings).some(b=>txt(b.contractId)===v&&(!b.kind||UPCASE(b.kind)==='CLIENT_CONTRACT')&&['REVOKED','SUSPENDED'].includes(UPCASE(b.status)))){confirmAction('Подтверждение','Восстановить доступ по договору?','Восстановить',()=>mutate(()=>auth('/access/users/'+encodeURIComponent(x.id)+'/contracts/'+encodeURIComponent(v)+'/restore',{}),'people'));return;}
if(op==='user-delete'&&x?.id){confirmAction('Удаление пользователя','Учётная запись, пароль и права доступа будут удалены. Компании, договоры и бизнес-данные останутся без изменений.','Удалить',()=>mutate(()=>auth('/access/users/'+encodeURIComponent(x.id)+'/delete',{confirm:true}),'people'));return;}
return originalAct(s)};

for(const [k,t] of NAV)TITLE[k]??=[t,''];
$('#N').innerHTML=NAV.map(([k,t])=>`<button type="button" data-go="${k}" data-page="${canonical(k)}" title="${E(t)}" style="--s:${SEC[k]}"><svg viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg><span>${E(t)}</span></button>`).join('');
D.addEventListener('pointerover',e=>{const n=e.target.closest('[data-select-id]');hover=lens==='home'&&n?rows('home').findIndex(x=>idOf('home',x)===n.dataset.selectId):-1;});D.addEventListener('pointermove',e=>{const b=fx.getBoundingClientRect();mouse=[e.clientX-b.left,e.clientY-b.top]});
D.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#box[open]')&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))goBack();});
addEventListener('resize',()=>{size();aim();if(!isHeld())lanes();if(lens==='rail'&&G3)Object.assign(G3.cam,goal(view||'route'));});L.addEventListener('scroll',lanes);
let first='home';try{first=fromCanonical(new URLSearchParams(location.search).get('page')||RONA_LANG.back()||sessionStorage.getItem('rona.admin.currentPage')||'home')}catch{};if(!TITLE[first])first='home';
D.fonts.ready.then(()=>{go(first);if(calm)frame(performance.now());else requestAnimationFrame(frame);});
if(calm){const once=()=>requestAnimationFrame(()=>frame(performance.now()));for(const e of ['click','keydown','pointermove'])D.addEventListener(e,once);addEventListener('resize',once);setTimeout(once,400);}
setInterval(()=>{if(!D.hidden&&!actionBusy&&!$('#box[open]')&&lens!=='radio'&&!D.activeElement?.matches('input,textarea,select'))load(lens,true)},90000);
})();
