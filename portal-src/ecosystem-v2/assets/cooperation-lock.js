/* Exact-scope, read-only cooperation status. This presentation lock is not a substitute for server business authority. */
(() => {
'use strict';
const doc=document, body=doc.body;
const tr=(ru,en,zh)=>({en,zh}[window.RONA_LANG?.lang]||ru);
const overlay=doc.createElement('section');
overlay.id='cooperation-lock';overlay.setAttribute('aria-live','polite');overlay.setAttribute('role','status');
overlay.innerHTML=`<svg class="risk-excommunicado-stamp" viewBox="0 0 500 500" aria-hidden="true" focusable="false"><defs><path id="portal-stamp-rona-arc" d="M75 250a175 175 0 0 1 350 0"/></defs><circle class="stamp-rim" cx="250" cy="250" r="230"/><circle class="stamp-rim-inner" cx="250" cy="250" r="212"/><circle class="stamp-inner" cx="250" cy="250" r="154"/><text class="stamp-round-title"><textPath href="#portal-stamp-rona-arc" startOffset="50%" text-anchor="middle" textLength="357" lengthAdjust="spacing">RONA TRADE</textPath></text><path class="stamp-rule" d="M98 206H402M98 294H402"/><text class="stamp-main-title" x="250" y="270" text-anchor="middle" textLength="386" lengthAdjust="spacingAndGlyphs">EXCOMMUNICADO</text><g class="stamp-star"><path d="M250 335l7 17h19l-15 12 6 18-17-11-17 11 6-18-15-12h19z"/><path d="M188 348l4 10h11l-9 7 3 10-9-6-9 6 3-10-9-7h11zM312 348l4 10h11l-9 7 3 10-9-6-9 6 3-10-9-7h11z"/></g></svg><p id="cooperation-lock-message"></p><form id="cooperation-switch" hidden><label for="cooperation-company">${tr('Сменить компанию','Switch company','切换公司')}</label><select class="key" id="cooperation-company"></select><button class="key" type="submit">${tr('Открыть','Open','打开')}</button></form><button type="button" class="key" id="cooperation-retry" hidden>${tr("Повторить","Retry","重试")}</button></section>`;
body.append(overlay);
const retryButton=overlay.querySelector('#cooperation-retry');
const message=overlay.querySelector('#cooperation-lock-message'), form=overlay.querySelector('form'), select=form.querySelector('select');
const lockedNodes=new Map();
const setInert=(n,lock)=>{if(lock){if(!lockedNodes.has(n))lockedNodes.set(n,n.inert);n.inert=true;}else if(lockedNodes.has(n)){n.inert=lockedNodes.get(n);lockedNodes.delete(n);}};
let state='pending', generation=0, flight=null, scope=null, pollTimer=null, bootstrapRetry=null, switchAction=null, options=[], listener=null, initial=true;
const interval=15000;
function paint(next) {
 state=next;body.dataset.cooperation=next;
 const lock=!['active','selection'].includes(next);
 const isSelection=next==='selection';
 for(const n of body.children){
  if(n===overlay||n.matches('script,style,link,header,canvas,.veil'))continue;
  // The canonical company directory stays available before a firm is selected.
  setInert(n,lock);
 }
 // The Prices source header moves the existing navigation into header while
 // access is pending. Restore/lock that same node in either location.
 const nav=doc.getElementById('N');if(nav)setInert(nav,lock);
 for(const n of doc.querySelectorAll('header button'))if(!n.matches('#exit,#ronaReturnAdmin'))setInert(n,lock);
 if(lock)for(const d of doc.querySelectorAll('dialog[open]'))d.close();
 overlay.hidden=!lock;
 overlay.setAttribute('aria-label',next==='suspended'?'EXCOMMUNICADO':'');
 message.textContent=next==='suspended'?'':next==='pending'?tr('Проверяем доступ…','Checking access…','正在检查访问权限…'):tr('Не удалось проверить статус сотрудничества.','Cooperation status unavailable.','合作状态暂不可用。');
 form.hidden=!lock||options.length===0;
 retryButton.hidden=next!=='error'||(!scope&&!bootstrapRetry);
 if(isSelection){for(const n of ['#N','main','.firm']){const el=doc.querySelector(n);if(el)setInert(el,false);}for(const n of doc.querySelectorAll('header .me9 button'))setInert(n,false);}
}
function allowed(event){
 if(['active','selection'].includes(state))return true;
 const el=event.target instanceof Element?event.target:null;
 return !!el?.closest('#exit,#ronaReturnAdmin,#cooperation-switch,#cooperation-retry');
}
for(const type of ['click','dblclick','pointerdown','mousedown','touchstart','keydown','keyup','submit','change','input'])doc.addEventListener(type,e=>{if(!allowed(e)){e.preventDefault();e.stopImmediatePropagation();}},true);
retryButton.addEventListener('click',e=>{if(!e.isTrusted||state!=='error')return;if(scope)check();else bootstrapRetry?.();});
form.addEventListener('submit',e=>{e.preventDefault();if(!switchAction||!e.isTrusted)return;const item=options.find(x=>x.key===select.value);if(item)switchAction(item);});
function setOptions(rows,action){
 options=Array.isArray(rows)?rows:[];switchAction=action;
 select.replaceChildren(...options.map(x=>{const n=doc.createElement('option');n.value=x.key;n.textContent=x.label;return n;}));
 form.hidden=['active','selection'].includes(state)||!options.length;
}
function stop(){if(pollTimer!==null)clearTimeout(pollTimer);pollTimer=null;flight?.abort();flight=null;}
function schedule(){clearTimeout(pollTimer);if((scope||bootstrapRetry)&&doc.visibilityState==='visible')pollTimer=setTimeout(()=>{if(doc.visibilityState==='visible'){if(scope)check();else bootstrapRetry?.();}},interval);}
async function check(){
 if(!scope)return;
 if(flight)return flight.promise;
 const s=scope,g=generation,controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),8000);
 const req={abort:()=>controller.abort(),promise:null};flight=req;
 req.promise=(async()=>{
  let next='error';
  try{
   const r=await fetch(s.url,{credentials:'same-origin',cache:'no-store',headers:s.headers,signal:controller.signal});
   if(!r.ok)throw Error('COOPERATION_HTTP');
   const j=await r.json();if(j?.ok!==true||typeof j.data?.suspended!=='boolean'||!s.matches(j.data))throw Error('COOPERATION_SCOPE');
   next=j.data.suspended?'suspended':'active';
  }catch{}
  finally{clearTimeout(timeout);}
  if(g!==generation||scope!==s)return false;
  flight=null;
  const before=state;paint(next);
  const first=initial;initial=false;
  if(before!==next||first)listener?.(next,{initial:first});
  schedule();return next==='active';
 })();
 return req.promise;
}
function enter(s,fn){stop();++generation;bootstrapRetry=null;scope=s;listener=fn;initial=true;paint('pending');return check();}
function reset(next='pending',retry=null){stop();++generation;scope=null;listener=null;initial=true;bootstrapRetry=typeof retry==='function'?retry:null;paint(next);if(bootstrapRetry)schedule();}
function wake(){if(doc.visibilityState==='visible'){if(scope)check();else if(bootstrapRetry)bootstrapRetry();}else clearTimeout(pollTimer);}
doc.addEventListener('visibilitychange',wake);window.addEventListener('focus',wake);
window.addEventListener('pagehide',()=>{stop();++generation;if(scope)paint('pending');});
window.addEventListener('pageshow',wake);
// Dialogs/signals mounted dynamically must not create focused or interactive elements while locked.
new MutationObserver(records=>{if(['active','selection'].includes(state))return;for(const rec of records)for(const n of rec.addedNodes)if(n instanceof HTMLElement&&n.parentElement===body&&!n.matches('script,style,link,header,canvas,.veil')&&n!==overlay){setInert(n,true);if(n.matches('dialog[open]'))n.close();}}).observe(body,{childList:true});
window.RONA_COOPERATION=Object.freeze({enter,reset,setOptions,check,state:()=>state,active:()=>state==='active'});
paint('pending');
})();
