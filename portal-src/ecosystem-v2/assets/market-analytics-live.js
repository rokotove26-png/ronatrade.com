/* RONA Analytics v2 native source, role-scoped existing analytics readers only.
 * Current reference DTOs lack complete venue means, aligned basis history and
 * numeric contribution provenance. They cannot be re-labelled as v2 data. */
(()=>{'use strict';
const D=document,B=D.body,BASE='/assets/portal-ecosystem-v2/analytics-native-v2/';
const lang=window.RONA_LANG?.lang||'ru',tr=k=>window.RONA_ANALYTICS_DICT?.[lang]?.[k]||k;
const scope=()=>window.RONA_MONITOR_NAV_V1?.mounted?.badgeScope?.()??null;
const preview=()=>new URLSearchParams(location.search).get('impSession')||'';
let session=null;
const active=s=>session===s&&B.dataset.lens==='stats'&&B.dataset.role===s.role;
function leave(){const s=session;if(!s)return;session=null;clearTimeout(s.cssTimer);s.ac?.abort();s.view?.dispose();s.ro?.disconnect();s.host.remove();delete B.dataset.analyticsNative;delete B.dataset.analyticsNativeState;}
function badge(){const n=window.RONA_MONITOR_NAV_V1?.mounted;return n?.signs?.stats&&n.ic9?n.ic9(n.signs.stats[2]):'';}
function render(s,mode,data=window.RONA_ANALYTICS_CONTRACT_V2.empty(lang)){
 if(!active(s))return;if(s.view&&!s.full&&mode!=='full'){s.view.state(mode);B.dataset.analyticsNativeState=mode;return;}s.view?.dispose();s.wrap.innerHTML=window.RONA_ANALYTICS_MARKUP_V2;s.full=mode==='full';
 s.view=window.RONA_ANALYTICS_VIEW_V2({root:s.root,wrap:s.wrap,data,initialMode:mode,retry:()=>void load(s),badge,lang});B.dataset.analyticsNativeState=mode;
}
function authority(data,role){if(role==='client')return data?.version==='RONA_CLIENT_MARKET_INTELLIGENCE_V1'&&Array.isArray(data.analytics)&&Array.isArray(data.news)&&data.clientCanonicalAnalytics?.version==='RONA_ADMIN_ANALYTICS_CANONICAL_DAILY_V1'&&data.clientCanonicalAnalytics?.projection==='CLIENT_LPG_HISTORICAL_SEGMENTS_V13';if(role==='admin')return data?.currentAnalytics?.status==='PUBLISHED'&&data.currentAnalytics.authority_state==='VERIFIED'&&data.currentAnalytics.audience==='ALL_CLIENTS'&&data?.canonicalAnalytics?.version==='RONA_ADMIN_ANALYTICS_CANONICAL_DAILY_V1';return data?.canonicalAnalytics?.version==='RONA_AGENT_ANALYTICS_CANONICAL_DAILY_V1'&&data.canonicalAnalytics.projection==='AGENT_PUBLISHED_MARKET_ONLY_V2';}
async function load(s){if(!active(s)||!s.view)return;s.ac?.abort();const ac=new AbortController();s.ac=ac;const timer=setTimeout(()=>{ac.abort();if(active(s)&&s.ac===ac)render(s,'error')},20000);const subject=scope();render(s,'load');try{
 // A legacy direct-only Agent RPC cannot carry the Admin preview's target
 // authority. Do not impersonate that role via the actor cookie, or redirect.
 if(s.role==='agent'&&preview()){if(active(s)&&s.ac===ac)render(s,'none');return;}
 const path=s.role==='admin'?'/portal/api/v1/admin/analytics':s.role==='client'?'/portal/api/v1/client/market-intelligence':'/portal/api/v1/agent/analytics';
 const r=await fetch(path,{method:'GET',credentials:'same-origin',cache:'no-store',signal:ac.signal,headers:{accept:'application/json',...(s.role==='client'&&preview()?{'x-rona-impersonation-tab':preview()}:{})}});const j=await r.json().catch(()=>null);
 if(!active(s)||s.ac!==ac||ac.signal.aborted)return;if(scope()!==subject){void load(s);return;}if(!r.ok||j?.ok!==true||!authority(j.data,s.role)){render(s,'error');return;}
 // The current authenticated source carries no v2 complete projection. Never
 // map old Platts reference series, internal tariffs or forecast to fictitious hubs.
 // No new endpoint, grant or price/forecast mutation is introduced here.
 render(s,'none');
 }catch(e){if(active(s)&&s.ac===ac&&!ac.signal.aborted)render(s,'error');}finally{clearTimeout(timer)}}
function enter(){const role=B.dataset.role;if(!['admin','client','agent'].includes(role)||B.dataset.lens!=='stats'){leave();return;}if(session?.role===role)return;if(session)leave();
 const host=D.createElement('div');host.dataset.analyticsNativeHost='';host.style.visibility='hidden';const root=host.attachShadow({mode:'open'}),wrap=D.createElement('div');wrap.className='an';wrap.lang=lang==='zh'?'zh-CN':lang;
 const s={host,root,wrap,role,view:null};session=s;B.dataset.analyticsNative='true';B.classList.remove('held');B.append(host);
 const defs=D.getElementById('pl9')?.closest('svg');if(defs)root.append(defs.cloneNode(true));const link=D.createElement('link');link.rel='stylesheet';link.href=BASE+'scene.css?v=db7cc91e768f3203';root.append(link,wrap);
 const measure=()=>host.style.setProperty('--an-header-height',Math.max(0,D.querySelector('header.top')?.getBoundingClientRect().height||0)+'px');measure();s.ro=new ResizeObserver(measure);const header=D.querySelector('header.top');if(header)s.ro.observe(header);
 const cssError=()=>{if(!active(s)||s.cssSettled)return;s.cssSettled=true;clearTimeout(s.cssTimer);link.remove();host.style.removeProperty('visibility');const style=D.createElement('style');style.textContent=window.RONA_ANALYTICS_FAILURE_CSS;root.append(style);wrap.innerHTML='<div class="void" role="status"><h2>'+tr('Не удалось загрузить оформление аналитики')+'</h2><p>'+tr('Повторите запрос.')+'</p><button class="key" type="button">'+tr('Повторить запрос')+'</button></div>';wrap.querySelector('button').onclick=()=>{leave();enter()};B.dataset.analyticsNativeState='error';};
 s.cssTimer=setTimeout(cssError,15000);link.addEventListener('error',cssError,{once:true});
 link.addEventListener('load',()=>{if(!active(s)||s.cssSettled)return;let ready=false;try{ready=!!link.sheet?.cssRules?.length}catch{}if(!ready){cssError();return;}s.cssSettled=true;clearTimeout(s.cssTimer);host.style.removeProperty('visibility');render(s,'load');void load(s)},{once:true});
}
new MutationObserver(enter).observe(B,{attributes:true,attributeFilter:['data-lens','data-role']});
addEventListener('online',()=>{if(session?.view)void load(session)});addEventListener('rona:client-context-changed',()=>{if(session?.role==='client'&&session.view)void load(session)});addEventListener('pagehide',leave);addEventListener('pageshow',e=>{if(e.persisted)enter()});enter();
})();
