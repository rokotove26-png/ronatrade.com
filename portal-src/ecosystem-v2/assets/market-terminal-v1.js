/* Native market tape lifecycle; one protected read-only source, one mounted
 * monitor for all three cabinets. Price/business data never crosses this view. */
(()=>{
'use strict';
const D=document,B=D.body,role=B.dataset.role,L=D.getElementById('L'),R=D.getElementById('R'),V=window.RONA_MARKET_NATIVE_VIEW;
if(!L||!R||!V||!['admin','client','agent'].includes(role))return;
const reduce=window.matchMedia('(prefers-reduced-motion: reduce)'),lang=()=>['en','zh'].includes(window.RONA_LANG?.lang)?window.RONA_LANG.lang:'ru';
const active=()=>B.dataset.lens==='prices'&&!B.classList.contains('held')&&(role==='admin'||B.dataset.cooperation==='active')&&!!L.querySelector('.market');
const visible=()=>active()&&D.visibilityState==='visible';
const scopeKey=()=>{const preview=new URLSearchParams(location.search).get('impSession')||'';if(role!=='client')return role+'|'+preview;const c=window.RONA_CLIENT_CONTEXT?.getCurrentContext?.();return c?.client_id&&c?.contract_id?role+'|'+preview+'|'+c.client_id+'|'+c.contract_id:null;};
const rememberedMaxAge=5*60*1000;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
let layout=null,data=null,normalized=null,flight=null,timer=null,queued=false,wasActive=false,lastRead=0,lastSuccess=0,snapshotScope=null,activeScope=null,failed=false,error='',slide=0,slideTimer=null,freshnessTimer=null,mounted=false,signature='',authRecoveryBlocked=false,authReproofRequired=false,authRecoveryFlight=null;
const errorText=()=>({ru:{auth:'Сессия истекла · обновите кабинет',authAuthority:'Сервис авторизации недоступен',network:'Связь с источником недоступна'},en:{auth:'Session expired · refresh cabinet',authAuthority:'Session authority unavailable',network:'Source connection unavailable'},zh:{auth:'会话已过期 · 刷新页面',authAuthority:'会话验证服务不可用',network:'来源连接不可用'}}[lang()][error]||'');
function cancelFreshness(){if(freshnessTimer!==null)clearTimeout(freshnessTimer);freshnessTimer=null;}
function armFreshness(){cancelFreshness();if(!mounted||!visible())return;const delay=V.updateGoldFreshness(R,normalized,{lang:lang()});if(delay!==null)freshnessTimer=setTimeout(armFreshness,delay);}
function render(){
 if(!mounted||!active())return;
 const next=JSON.stringify([lang(),slide,normalized?.instruments||null,failed,error]);
 if(next===signature&&R.querySelector(':scope > .rona-native-monitor')){armFreshness();return;}
 signature=next;const focused=R.contains(D.activeElement)?D.activeElement?.dataset.marketSlide:null;
 V.render(R,data,{slide,lang:lang(),onSlide:n=>toggleSlide(n,true),message:errorText()});
 if(focused!=null)R.querySelector('[data-market-slide="'+focused+'"]')?.focus({preventScroll:true});armFreshness();
}
function toggleSlide(n,manual=false){slide=(n+3)%3;if(manual)resetSlides();render();}
function resetSlides(){if(slideTimer!==null)clearTimeout(slideTimer);slideTimer=null;if(!visible())return;slideTimer=setTimeout(()=>{slideTimer=null;if(!visible())return;const paused=reduce.matches||R.matches(':hover')||R.contains(D.activeElement);if(!paused)toggleSlide(slide+1);resetSlides();},15000);}
R.addEventListener('pointerenter',()=>{if(mounted)resetSlides();});R.addEventListener('pointerleave',()=>{if(mounted)resetSlides();});
R.addEventListener('focusin',()=>{if(mounted)resetSlides();});R.addEventListener('focusout',()=>{if(mounted)queueMicrotask(resetSlides);});
function removeStack(){cancelFreshness();
 if(mounted)V.unmount(R);
 if(layout?.parentNode===L){while(layout.firstChild)L.insertBefore(layout.firstChild,layout);layout.remove();}
 L.removeAttribute('data-market-terminal-stack');R.removeAttribute('data-prices-market-host');layout=null;mounted=false;signature='';slide=0;if(slideTimer!==null)clearTimeout(slideTimer);slideTimer=null;
}
function captureTile(){
 if(!layout)return;
 L.removeAttribute('data-market-terminal-stack');
 const s=getComputedStyle(L);
 for(const p of ['padding','background','borderRadius','boxShadow','backdropFilter','gap','alignItems','justifyContent','border'])layout.style[p]=s[p];
 L.dataset.marketTerminalStack='true';
}
function mount(){
 if(!active()){if(mounted||L.hasAttribute('data-market-terminal-stack'))removeStack();return;}
 if(!layout?.isConnected){L.removeAttribute('data-market-terminal-stack');layout=D.createElement('div');layout.className='rm-price-tile';layout.append(...L.childNodes);L.append(layout);captureTile();}
 R.dataset.pricesMarketHost='true';if(mounted&&R.querySelector(':scope > .rona-native-monitor'))return;
 mounted=true;render();resetSlides();
}
function cancel(){cancelFreshness();if(timer!==null)clearTimeout(timer);timer=null;if(flight){
  // A visibility interruption is not a terminal authority denial. The
  // next visible same-scope read must reprove through the canonical path,
  // never accept a bare Market 200, and never unblock a completed denial.
  if(authRecoveryFlight===flight){authRecoveryFlight=null;authRecoveryBlocked=false;authReproofRequired=true;}
  flight.abort();flight=null;
 }if(slideTimer!==null)clearTimeout(slideTimer);slideTimer=null;}
function schedule(wait=60000){if(timer!==null)clearTimeout(timer);timer=null;if(!visible()||authRecoveryBlocked)return;timer=setTimeout(()=>{timer=null;void refresh();},wait);}
function forgetSnapshot(){data=normalized=null;lastSuccess=0;snapshotScope=null;signature='';}
function expireScope(){cancel();forgetSnapshot();lastRead=0;wasActive=false;failed=false;error='';authRecoveryBlocked=false;}
function marketRequest(signal){return fetch('/portal/market-native-v1',{method:'GET',credentials:'same-origin',cache:'no-store',signal,headers:{accept:'application/vnd.rona.market-native.v2+json'}});}
async function recoverMarketSession(signal,isCurrent){
 // The Market endpoint intentionally authenticates access-cookie-only. Use
 // the existing cabinet session route (HttpOnly cookie rotation), not a
 // custom refresh token reader, longer TTL, or refresh inside market proxy.
 const preview=role!=='admin'&&!!new URLSearchParams(location.search).get('impSession');
 const expectedRole=preview?'ADMIN':role.toUpperCase();
 const r=await fetch('/portal/api/v1/me',{method:'GET',credentials:'same-origin',cache:'no-store',signal,headers:{accept:'application/json'}});
 if(!r.ok||!isCurrent())return false;
 const j=await r.json();
 if(j?.ok!==true||!Array.isArray(j.user?.roles)||!j.user.roles.includes(expectedRole)||j.session?.state!=='ACTIVE'||typeof j.session.id!=='string'||!uuid.test(j.session.id)||typeof j.user.portal_user_id!=='string'||!uuid.test(j.user.portal_user_id)||!(j.session.expires_at===null||typeof j.session.expires_at==='string'&&Number.isFinite(Date.parse(j.session.expires_at))&&Date.parse(j.session.expires_at)>Date.now())||!isCurrent())return false;
 // Revalidate the exact current cooperation/preview binding via the
 // existing scoped authority (deduplicates an in-flight check itself).
 if(role!=='admin'&&await window.RONA_COOPERATION?.check?.()!==true)return false;
 return isCurrent();
}
async function refresh(){
 if(!visible()||flight||authRecoveryBlocked)return;const ac=new AbortController(),scope=scopeKey();flight=ac;
 const isCurrent=()=>flight===ac&&!ac.signal.aborted&&scope!==null&&visible()&&scope===scopeKey();
 let timeout;const armTimeout=ms=>{clearTimeout(timeout);timeout=setTimeout(()=>ac.abort(),ms);};armTimeout(15000);
 let transient=true;
 try{
  // A previous terminal denial survives ordinary section navigation.
  // Reentry may attempt one exact scoped proof, never a global Market
  // success as a substitute for the original role/session authority.
  if(authReproofRequired){
   authRecoveryBlocked=true;transient=false;forgetSnapshot();failed=true;error='auth';lastRead=Date.now();render();armTimeout(16000);
   authRecoveryFlight=ac;let authorized=false;try{authorized=await recoverMarketSession(ac.signal,isCurrent);}catch{}finally{if(authRecoveryFlight===ac)authRecoveryFlight=null;}
   if(!isCurrent())return;
   if(!authorized)throw Error('auth');
   authReproofRequired=false;authRecoveryBlocked=false;armTimeout(15000);
  }
  let response=await marketRequest(ac.signal);
  if(response.status===401){
   let code=null;try{code=(await response.json())?.code;}catch{}
   if(!isCurrent())return;
   // A denial invalidates the remembered reference immediately. Never
   // display it while a new authority proof is pending.
   transient=false;authReproofRequired=true;forgetSnapshot();failed=true;error='auth';lastRead=Date.now();render();
   if(code!=='PORTAL_ACCESS_DENIED')authRecoveryBlocked=true;
   if(code==='PORTAL_ACCESS_DENIED'&&!authRecoveryBlocked){
    authRecoveryBlocked=true;armTimeout(16000);
    authRecoveryFlight=ac;let authorized=false;try{authorized=await recoverMarketSession(ac.signal,isCurrent);}catch{}finally{if(authRecoveryFlight===ac)authRecoveryFlight=null;}
    if(!isCurrent())return;
    if(authorized){authRecoveryBlocked=false;authReproofRequired=false;armTimeout(15000);response=await marketRequest(ac.signal);}
   }
  }
  if(response.status===401||response.status===403){authRecoveryBlocked=true;authReproofRequired=true;}
  if(!response.ok){let code=null;try{code=(await response.json())?.code;}catch{}const denied=[401,403].includes(response.status),authority=['SESSION_UNAVAILABLE','REFERENCE_UNAVAILABLE'].includes(code);transient=!denied&&!authority&&[408,429,500,502,503,504].includes(response.status);throw Error(denied?'auth':authority?'authAuthority':'network');}
  // A malformed successful payload is never transient, nor authority proof.
  transient=false;const raw=await response.json(),verified=V.normalize(raw);if(!verified)throw Error('invalid market DTO');
  if(flight!==ac||!visible()||scope!==scopeKey())return;
  data=raw;normalized=verified;lastRead=lastSuccess=Date.now();snapshotScope=scope;failed=false;error='';authRecoveryBlocked=false;render();
 }catch(e){
  if(flight!==ac||!visible()||scope!==scopeKey())return;
  const now=Date.now(),retain=transient&&scope!==null&&scope===snapshotScope&&data&&lastSuccess&&now-lastSuccess<=rememberedMaxAge;
  if(retain){
   // Last authorized same-scope public reference, not new market movement.
   // Preserve observation dates and values; mark the displayed snapshot stale.
   data={...data,instruments:data.instruments.map(x=>x.state==='UNAVAILABLE'?x:{...x,state:'STALE'})};normalized=V.normalize(data);
  }else forgetSnapshot();
  failed=true;error=['auth','authAuthority'].includes(e?.message)?e.message:'network';lastRead=now;render();
 }finally{clearTimeout(timeout);if(flight===ac){flight=null;schedule(failed?120000:60000);}}
}
function sync(){queued=false;const is=active(),scope=is?scopeKey():null;if(scope!==activeScope){expireScope();activeScope=scope;}mount();if(!is||!visible()){cancel();wasActive=false;if(!is){forgetSnapshot();failed=false;error='';lastRead=0;}return;}if(!wasActive){wasActive=true;resetSlides();if(data&&failed&&Date.now()-lastSuccess>rememberedMaxAge)forgetSnapshot();render();if(!data||Date.now()-lastRead>60000)void refresh();else schedule(Math.max(1000,60000-(Date.now()-lastRead)));}else if(!flight&&timer===null)schedule();}
function queue(){if(!queued){queued=true;queueMicrotask(sync);}}
const observer=new MutationObserver(queue);observer.observe(L,{childList:true});
const bodyObserver=new MutationObserver(queue);bodyObserver.observe(B,{attributes:true,attributeFilter:['data-lens','data-state','data-cooperation','class']});
reduce.addEventListener?.('change',resetSlides);D.addEventListener('visibilitychange',queue);window.addEventListener('pageshow',e=>{if(e.persisted){expireScope();activeScope=null;}queue();});window.addEventListener('rona:client-context-changed',queue);window.addEventListener('resize',()=>{if(layout?.isConnected&&active())captureTile();},{passive:true});
queue();
})();
