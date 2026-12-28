(() => {
 'use strict';
 const admin=location.pathname==='/portal/admin'||location.pathname==='/portal/admin.html';
 const client=location.pathname==='/portal/client'||location.pathname==='/portal/client.html';
 if (!admin&&!client) return;
 document.documentElement.dataset.ronaRedesign='v1';
 const ids={home:'home',prices:'prices',apps:'applications',applications:'applications',deals:'deals',documents:'documents',payments:'payments',rail:'monitoring',monitoring:'monitoring',cash:'accounting',accounting:'accounting',people:'access',access:'access',bonus:'agent-settlements','agent-settlements':'agent-settlements',radio:'messages',msgs:'messages',messages:'messages',stats:'analytics',analytics:'analytics',news:'market-news','market-news':'market-news',firms:'companies',companies:'companies',closing:'closing',archive:'archive',claims:'claims'};
 const getPage=k=>document.getElementById('page-'+ids[k]);
 const tr=k=>window._t?.(k)||k;
 const labels={empty:'Данных пока нет.',load:'Загружаем данные…',error:'Не удалось загрузить данные.',denied:'Нет доступа к разделу.',stale:'Данные устарели'};
 const I = { home: '<path d="M3 11.5 12 4l9 7.5M5.5 10v10h13V10"/>', prices: '<path d="M20 13.5 13.5 20a2 2 0 0 1-2.8 0L4 13.2V4h9.2l6.8 6.7a2 2 0 0 1 0 2.8Z"/><circle cx="8.5" cy="8.5" r="1.2"/>', apps: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 9h6M9 13h6M9 17h3"/>', deals: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V4h8v3M3 13h18"/>', payments: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>', rail: '<rect x="3" y="8" width="18" height="8" rx="4"/><circle cx="7.5" cy="18.5" r="1.5"/><circle cx="16.5" cy="18.5" r="1.5"/><path d="M10 8V5h4v3"/>', cash: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3"/>', people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.500 20c.5-4 3-6 6.500-6s6 2 6.500 6M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500c2 .8 3.200 2.600 3.500 5.500"/>', bonus: '<circle cx="12" cy="12" r="9"/><path d="m8.500 15.500 7-7"/><circle cx="9" cy="9" r="1.200"/><circle cx="15" cy="15" r="1.200"/>', radio: '<path d="M12 12v9M8.500 15.500a5 5 0 1 1 7 0M5.600 18.400a9 9 0 1 1 12.800 0"/>', stats: '<path d="M4 20V11M10 20V4M16 20v-7M21 20H3"/>', news: '<path d="M4 5h13v15H6a2 2 0 0 1-2-2ZM17 9h3v9a2 2 0 0 1-3 0M8 9h5M8 13h5M8 17h3"/>' };
 const iconKey={home:'home',prices:'prices',applications:'apps',deals:'deals',documents:'apps',payments:'payments',monitoring:'rail',accounting:'cash',access:'people','agent-settlements':'bonus',messages:'radio',analytics:'stats','market-news':'news',companies:'people',closing:'apps',archive:'apps',claims:'apps'};
 let activeSection='',pendingBack='',trail=[];
 const visibleNav=key=>[...document.querySelectorAll('#nav button[data-page]')].find(x=>x.dataset.page===key&&x.getAttribute('aria-hidden')!=='true'&&!x.hidden&&!x.disabled);
 const makeIcon=key=>{const x=document.createElement('span');x.className='rona-redesign-nav-icon';x.setAttribute('aria-hidden','true');x.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" focusable="false">'+(I[iconKey[key]]||I.apps)+'</svg>';return x};
 function decorate(){
  const top=document.querySelector('.topbar');
  if(top&&!top.querySelector('.rona-redesign-logo')){const img=document.createElement('img');img.className='rona-redesign-logo';img.src='/assets/portal-redesign/logo-w.webp';img.alt='RONA Trade';top.prepend(img)}
  if(top&&!top.querySelector('.rona-redesign-back')){
   const b=document.createElement('button');b.type='button';b.className='rona-redesign-back';b.textContent=tr('← Назад');b.hidden=true;
   b.addEventListener('click',()=>{let target='';while(trail.length&&!target){const k=trail.pop();if(k!==activeSection&&visibleNav(k))target=k}if(target){pendingBack=target;visibleNav(target).click();setTimeout(()=>{if(pendingBack===target)pendingBack=''},2000)}});const logout=top.querySelector('button.logout,#adminLogoutBtn,#clientLogoutBtn');if(logout?.parentElement===top)top.insertBefore(b,logout);else top.append(b)
  }
  const mast=document.querySelector('#page-market-news .mn-masthead');
  if(mast&&!mast.querySelector('.rona-redesign-news-plate')){const i=document.createElement('img');i.className='rona-redesign-news-plate';i.src='/assets/portal-redesign/rona-post.svg';i.alt='RONA Post';mast.prepend(i)}
  for(const n of document.querySelectorAll('#nav button[data-page]')){
   if(n.getAttribute('aria-hidden')==='true'||n.hidden||!iconKey[n.dataset.page])continue;
   if(admin&&!n.querySelector(':scope > .rona-redesign-nav-icon'))n.prepend(makeIcon(n.dataset.page));
   // Client already has a canonical two-child SVG+label owner; never compete with it.
  }
 }
 function updateSection(){
  const p=document.querySelector('.page.active');if(!p)return;
  const key=p.id.slice(5);
  if(activeSection!==key){
   if(activeSection&&pendingBack!==key&&visibleNav(activeSection))trail.push(activeSection);
   if(trail.length>40)trail.shift();
   if(pendingBack===key)pendingBack='';
   activeSection=key;document.documentElement.dataset.ronaRedesignSection=key;
  }
  const b=document.querySelector('.rona-redesign-back');if(b)b.hidden=!trail.some(k=>k!==key&&visibleNav(k))
 }
 // Preserve live DOM, original navigation, module-owned controls and existing IDs.
 // Callers must provide authoritative state; absence of records is never inferred from zeros.
 window.RONA_STATE=(section,state,detail={})=>{
  const pages=section==='*'?[...new Set(Object.values(ids))].map(k=>document.getElementById('page-'+k)).filter(Boolean):[getPage(section)].filter(Boolean);
  for(const p of pages){
   let banner=p.querySelector(':scope > .rona-redesign-state');
   if(!state||state==='ready'){if(banner)banner.remove();continue}
   if(!Object.hasOwn(labels,state))continue;
   if(!banner){banner=document.createElement('div');banner.className='rona-redesign-state';banner.setAttribute('role','status');p.prepend(banner)}
   const signature=state+'|'+String(detail.at||'');if(banner.dataset.signature===signature)continue;banner.dataset.signature=signature;banner.dataset.state=state;
   banner.textContent=tr(labels[state])+(state==='stale'&&detail.at?' · '+String(detail.at):'');
   if(state==='error'||state==='stale'){const b=document.createElement('button');b.type='button';b.className='rona-redesign-key';b.textContent=tr('Повторить');b.addEventListener('click',()=>window.RONA_RETRY(p.id.slice(5)));banner.append(b)}
  }
 };
 // Bridge only explicitly reported runtime statuses. Unknown or partially loaded
 // sections remain under their existing canonical state owner rather than guessed.
 const toState=v=>({loading:'load',load:'load',ready:'ready',empty:'empty',error:'error',denied:'denied',stale:'stale'})[String(v||'').toLowerCase()];
 const bridge=()=>{
   const page=document.querySelector('.page.active');if(!page)return;
   const k=page.id.slice(5), h=document.documentElement.dataset;
   const context=client?window.RONA_CLIENT_CONTEXT?.getCurrentContext?.():null;
   const fromContext=x=>!!context&&!!x&&String(x.client_id||'')===String(context.client_id||'')&&String(x.contract_id||'')===String(context.contract_id||'');
   let mode,at;
   if(client){
     if(k==='home')mode=toState(h.ronaClientHomeState);
     if(k==='applications'){
       const x=window.__RONA_CLIENT_APPLICATION_ACTIVE_STATE__;
       if(h.ronaClientOperationsState==='error')mode='error';
       else if(fromContext(x)&&Array.isArray(x.active_application_ids))mode=x.active_application_ids.length?'ready':'empty';
     }
     if(k==='prices'){
       const x=window.__RONA_CLIENT_PRICE_SYNC_STATE__;
       if(x?.refreshFailed&&fromContext(x.context)){mode=x.loadedAt?'stale':'error';at=x.loadedAt}
       else if(x?.loadedAt&&fromContext(x.context)&&Array.isArray(x.prices))mode=x.prices.length?'ready':'empty';
       else if(context&&x?.context&&fromContext(x.context)&&!x.loadedAt)mode='load'
     }
     if(k==='monitoring'){
       const x=window.__RONA_CLIENT_RAIL_AUTHORITY_STATE__;
       if(fromContext(x)&&x.source==='AUTHORITATIVE_CLIENT_RAIL_CANONICAL_READ_MODEL_V1')mode='ready';
     }
     if(k==='market-news'&&page.dataset.ronaClientMarketNewsReady==='true')mode='ready';
     if(k==='companies'&&h.ronaClientContextReady==='true')mode='ready';
     if(k==='deals')mode=toState(h.ronaClientDealsPaintState);
     if(k==='payments')mode=toState(h.ronaClientPaymentsPaintState);
     if(k==='analytics'){
       const x=window.__RONA_CLIENT_MARKET_INTELLIGENCE_STATE__;
       if(x)mode=x.error?(x.loaded?'stale':'error'):x.loading&&!x.loaded?'load':x.loaded?'ready':undefined;
       if(mode==='stale')at=x.updatedAt;
     }
   }else{
     if(k==='prices')mode=window.__RONA_PRICES_CURRENT_ERROR__?'error':window.__RONA_PRICES_CURRENT_STATE__?'ready':undefined;
     if(k==='monitoring')mode=window.__RONA_RAIL_CURRENT_V4_ERROR__?(window.__RONA_RAIL_CURRENT_STATE__?'stale':'error'):window.__RONA_RAIL_CURRENT_STATE__?'ready':undefined;
     if(k==='monitoring'&&mode==='stale')at=window.__RONA_RAIL_CURRENT_STATE__?.generatedAt;
     if(k==='access'){const x=window.__RONA_CLIENTS_AGENTS_CURRENT_STATE__;mode=({BOOTING:'load',READY:'ready',ERROR:'error'})[x]}
     if(k==='accounting'){
       const x=window.__RONA_CASH_R2_STATE__;
       if(x)mode=x.status==='READY'?(x.degraded?'stale':'ready'):({RETRYING:'load',TO_VERIFY:'error'})[x.status]
     }
     if(k==='deals')mode=window.__RONA_DEALS_CURRENT_STATE_ERROR__?(window.__RONA_DEALS_CURRENT_STATE_SNAPSHOT__?'stale':'error'):window.__RONA_DEALS_CURRENT_STATE_SNAPSHOT__?'ready':undefined;
     if(k==='payments')mode=window.__RONA_PAYMENTS_V8_UI_ERROR__?'error':window.__RONA_PAYMENTS_CURRENT_STATE__?'ready':undefined;
     if(!mode){
       const modules=window.__RONA_ADMIN_MODULES__||{}, key=({home:'main',applications:'applications',documents:'main',analytics:'analytics',messages:'remaining','market-news':'remaining','agent-settlements':'agentRewards'})[k], status=modules[key]?.status;
       if(status==='LOADING'||status==='RETRY')mode='load';
       if(status==='FAILED'||status==='FAILED_EXECUTION')mode='error';
       // READY of a script is not proof of data, so do not mark a live projection complete here.
     }
   }
   if(mode)window.RONA_STATE(k,mode,{at});
 };
 const stateTimer=setInterval(()=>{if(!document.hidden){decorate();updateSection();bridge()}},500);
 addEventListener('pagehide',()=>clearInterval(stateTimer),{once:true});
  window.RONA_RETRY=section=>{
  if(admin&&ids[section]==='access'&&typeof window.__RONA_CLIENTS_AGENTS_CURRENT_REPAIR__==='function'){window.__RONA_CLIENTS_AGENTS_CURRENT_REPAIR__();return}
  // Existing authenticated reload is fail-closed and retains client session binding.
  location.reload();
 };
 window.RONA_LOGOUT=async()=>{
  const r=await fetch(admin?'/portal/auth/logout':'/portal/logout',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{accept:'application/json'}});
  if(!r.ok)throw new Error('LOGOUT_FAILED');
 };
 let leaving=false;
 addEventListener('click',async e=>{
  const b=e.target?.closest?.('#clientLogoutBtn,#adminLogoutBtn,[data-action="logout"],#ronaLogout,#logoutBtn,[data-rona-logout-control]');
  if(!b)return;
  // Admin impersonation has its own existing return-to-admin authority protocol.
  if(client&&new URLSearchParams(location.search).has('impSession'))return;
  e.preventDefault();e.stopImmediatePropagation();if(leaving)return;leaving=true;b.disabled=true;
  document.body.classList.add('rona-redesign-leaving');
  try{await Promise.all([window.RONA_LOGOUT(),new Promise(r=>setTimeout(r,matchMedia('(prefers-reduced-motion: reduce)').matches?500:3600))]);location.replace('https://ronaoil.com/')}
  catch{document.body.classList.remove('rona-redesign-leaving');b.disabled=false;leaving=false;const p=document.querySelector('.page.active');if(p)window.RONA_STATE(p.id.slice(5),'error')}
 },true);
 if(location.hash==='#enter')document.body.classList.add('rona-redesign-entering');
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{decorate();updateSection()},{once:true});else{decorate();updateSection()}
})();
