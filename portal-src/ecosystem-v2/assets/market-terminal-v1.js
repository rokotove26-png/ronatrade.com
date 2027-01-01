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
let layout=null,data=null,normalized=null,flight=null,timer=null,queued=false,wasActive=false,lastRead=0,lastSuccess=0,snapshotScope=null,activeScope=null,failed=false,error='',slide=0,slideTimer=null,freshnessTimer=null,mounted=false,signature='';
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
function cancel(){cancelFreshness();if(timer!==null)clearTimeout(timer);timer=null;if(flight){flight.abort();flight=null;}if(slideTimer!==null)clearTimeout(slideTimer);slideTimer=null;}
function schedule(wait=60000){if(timer!==null)clearTimeout(timer);timer=null;if(!visible())return;timer=setTimeout(()=>{timer=null;void refresh();},wait);}
function forgetSnapshot(){data=normalized=null;lastSuccess=0;snapshotScope=null;signature='';}
function expireScope(){cancel();forgetSnapshot();lastRead=0;wasActive=false;failed=false;error='';}
async function refresh(){
 if(!visible()||flight)return;const ac=new AbortController(),scope=scopeKey();flight=ac;const timeout=setTimeout(()=>ac.abort(),15000);
 let transient=true;
 try{
  const response=await fetch('/portal/market-native-v1',{method:'GET',credentials:'same-origin',cache:'no-store',signal:ac.signal,headers:{accept:'application/vnd.rona.market-native.v2+json'}});
  if(!response.ok){let code=null;try{code=(await response.json())?.code;}catch{}const denied=[401,403].includes(response.status),authority=['SESSION_UNAVAILABLE','REFERENCE_UNAVAILABLE'].includes(code);transient=!denied&&!authority&&[408,429,500,502,503,504].includes(response.status);throw Error(denied?'auth':authority?'authAuthority':'network');}
  // A malformed successful payload is never transient, nor authority proof.
  transient=false;const raw=await response.json(),verified=V.normalize(raw);if(!verified)throw Error('invalid market DTO');
  if(flight!==ac||!visible()||scope!==scopeKey())return;
  data=raw;normalized=verified;lastRead=lastSuccess=Date.now();snapshotScope=scope;failed=false;error='';render();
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
