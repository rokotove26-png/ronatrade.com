/* RU / EN / 中文. Persist only the language, never credentials or client data. */
(() => {
'use strict';
const D=document,H=D.documentElement,ALL=[['ru','Русский','RU'],['en','English','EN'],['zh','中文','中文']],valid=v=>ALL.some(a=>a[0]===v)?v:'';
const get=()=>{try{return valid(localStorage.getItem('rona-lang'))}catch{return ''}};
const save=v=>{try{localStorage.setItem('rona-lang',v)}catch{}};
const asked=valid(new URLSearchParams(location.search).get('lang'));if(asked)save(asked);
const lang=asked||get()||'ru',dict=window.RONA_DICT?.[lang]||{},own=k=>Object.hasOwn(dict,k);
const t=(k,...v)=>{const s=own(k)?dict[k]:String(k??'');return v.length?s.replace(/\{(\d+)\}/g,(m,i)=>v[i]??m):s};
window._t=t;window._n=v=>lang==='ru'?String(v):String(v).replace(/(\d)[ \u00a0](?=\d{3}(?!\d))/g,'$1,');window._f=v=>lang==='ru'?String(v).replace('.',','):String(v);
window._day=(d,m=12)=>new Intl.DateTimeFormat(lang==='zh'?'zh-CN':lang,{month:'long',day:'numeric',timeZone:'UTC'}).format(new Date(Date.UTC(2026,m-1,d)));
const login=!!D.querySelector('.gate'),portal=H.dataset.ronaRedesignRole==='admin'||H.dataset.ronaRedesignRole==='client';if(!login&&!portal)return;
H.lang=lang==='zh'?'zh-CN':lang;
function set(l){if(!valid(l)||l===lang)return;save(l);if(login){try{sessionStorage.setItem("rona-orb","0")}catch{}}const u=new URL(location.href);u.searchParams.set('lang',l);if(portal){const section=D.querySelector('.page.active')?.id?.slice(5);if(section)u.searchParams.set('rd-section',section)}u.hash='';location.replace(u.href)}
window.RONA_LANG={lang,set,th:lang==='ru'?'\u00a0':',',back:()=>new URLSearchParams(location.search).get('rd-section')};
function install(){if(D.querySelector('.rona-lang-toggle'))return;const host=login?D.body:D.querySelector('.topbar');if(!host)return;
 const wrap=D.createElement('div');wrap.className='rona-lang-toggle'+(login?' solo':'');
 const key=D.createElement('button');key.type='button';key.className='rona-lang-key';key.setAttribute('aria-haspopup','true');key.setAttribute('aria-expanded','false');key.setAttribute('aria-label','Язык / Language / 语言');key.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c5 5.5 5 12.5 0 18M12 3c-5 5.5-5 12.5 0 18"/></svg>';key.append(ALL.find(a=>a[0]===lang)[2]);
 const list=D.createElement('div');list.className='rona-lang-list';list.hidden=true;
 const show=v=>{list.hidden=!v;key.setAttribute('aria-expanded',String(v))};
 for(const a of ALL){const b=D.createElement('button');b.type='button';b.lang=a[0]==='zh'?'zh-CN':a[0];b.textContent=a[1];b.setAttribute('aria-pressed',String(a[0]===lang));b.addEventListener('click',()=>{show(false);set(a[0])});list.append(b)}
 wrap.append(key,list);key.addEventListener('click',()=>show(list.hidden));wrap.addEventListener('keydown',e=>{if(e.key==='Escape'){show(false);key.focus()}});D.addEventListener('pointerdown',e=>{if(!wrap.contains(e.target))show(false)});host.append(wrap);
}
const attrs=['title','aria-label','placeholder','alt'];
if(login){if(lang!=='ru'){D.title=t(D.title);const w=D.createTreeWalker(D.body,NodeFilter.SHOW_TEXT);while(w.nextNode()){const n=w.currentNode,k=n.data.trim();if(k&&own(k)&&!n.parentElement.closest('script,style,svg'))n.data=n.data.replace(k,t(k))}for(const a of attrs)D.querySelectorAll('['+a+']').forEach(n=>{const k=n.getAttribute(a);if(own(k))n.setAttribute(a,t(k))})}install();return}
// Do not mutate canonical textContent or option values, which legacy runtime uses as
// business selectors. Translate known interface labels visually and accessibly.
// Real company names, messages, news articles, document content and inputs are excluded.
const candidates='.asof,.rona-cc-live-title,.rona-cc-panel-sub,.rona-cc-live-note,.rona-cc-kpi-label,.rona-cc-kpi-note,.rona-cc-label,.rona-cc-pill,.rona-cc-empty,.rona-cc-panel-meta,.rona-cc-alert>strong,.rona-cc-alert>span,.rona-cc-action>span,.rona-cc-context-required,.rona-cc-finance-foot>span,.context-banner>span,.nav-label,.role-pill-kicker,.role-pill-title,.logout-title,.logout-kicker,.rona-redesign-back,.rona-redesign-state,.rona-rd-flow-heading,.rona-rd-flow-header span,.rona-rd-world-toggle,h1,h2,h3,h4,label,th,legend,button,.sub,.eyebrow,.page-title,.section-title,.status,.badge,[role="status"],.rona-visual-sub,.rona-visual-title,.rona-cc-panel-title,.rona-cc-section-title';
const excluded='script,style,svg,canvas,textarea,input,select,option,.rona-lang-toggle,#clientContextTitle,#clientContextEyebrow,.top-contract,[contenteditable=true],.mn-lead-title,.mn-card-title,.mn-rail-headline,.mn-lead-copy,.mn-card-copy,.message-content,.message-text,.message-body,[data-message-body],.rf-feed,.rf-compose textarea,[data-rona-document-name],.rona-redesign-nav-icon';
const statusKeys=new Set(['В пути','Доставлено','Оплачено','Не оплачено','Отменено','Отклонено','Завершено','Загрузка','В исполнении','Ожидает оплаты','В работе','Новые','На согласовании','Подтверждено','Активен','Закрыто','Ошибка','Нет данных','Доступ запрещён','Ожидается сейчас','Позднее','Получено','Ресурс одобрен','Ресурс подтвержден','Ресурс подтверждён','Оплата не наступила','Ресурс ожидает подтверждения','Ресурс не подтвержден','Сделка','Ресурс','Оплата']);
const isData=n=>n.closest('td,[data-deal-id],[data-client-id],[data-application-id],.client-deal-card')&&!n.matches('button,.status,.badge,[role=status]')&&!statusKeys.has(n.textContent.trim());
const caseKeys=new Map(Object.keys(dict).map(k=>[k.toLocaleLowerCase('ru').replace(/ё/g,'е'),k]));
const prefixes=['Обновлено:','Последнее событие в источниках:','Ошибка '];
function apply(n){if(!(n instanceof HTMLElement)||n.closest(excluded)||isData(n))return;
 const raw=n.textContent.trim(), prior=n.querySelector(':scope > .rona-i18n-original');
 const leaf=n.childElementCount===0||(n.childElementCount===1&&prior);
 const norm=k=>k.toLocaleLowerCase('ru').replace(/ё/g,'е');
 const exact=own(raw)?raw:caseKeys.get(norm(raw));
 const translate=exact?t(exact):prefixes.reduce((value,key)=>value.startsWith(key)?t(key)+value.slice(key.length):value,raw);
 if(leaf&&raw&&translate!==raw){
  if(!prior){const span=D.createElement('span');span.className='rona-i18n-original';span.setAttribute('aria-hidden','true');while(n.firstChild)span.append(n.firstChild);n.append(span);}
  if(n.dataset.ronaI18n!==translate){n.dataset.ronaI18n=translate;if(!n.hasAttribute('aria-label')||n.dataset.ronaI18nAria){n.dataset.ronaI18nAria='1';n.setAttribute('aria-label',translate)}}
 }else if(n.hasAttribute('data-rona-i18n')){delete n.dataset.ronaI18n;if(prior)prior.replaceWith(...prior.childNodes);if(n.dataset.ronaI18nAria){delete n.dataset.ronaI18nAria;n.removeAttribute('aria-label')}}
 for(const a of attrs){const raw=n.getAttribute(a);if(raw&&own(raw)&&t(raw)!==raw)n.setAttribute(a,t(raw))}}
function refresh(){install();if(lang==='ru')return;D.title=t(D.title);D.querySelectorAll(candidates).forEach(apply);}
let queued=false;const schedule=()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;refresh()})};
if(D.readyState==='loading')D.addEventListener('DOMContentLoaded',refresh,{once:true});else refresh();
const observer=new MutationObserver(schedule);observer.observe(D.body,{childList:true,subtree:true,characterData:true});addEventListener('pagehide',()=>observer.disconnect(),{once:true});
// Return via canonical nav after bootstrap, rather than altering the router or URL paths.
const section=window.RONA_LANG.back();if(section&&/^[a-z-]+$/.test(section)){let count=0;const timer=setInterval(()=>{const n=[...D.querySelectorAll('#nav button[data-page]')].find(x=>x.dataset.page===section&&!x.hidden&&!x.disabled&&x.getAttribute('aria-hidden')!=='true');if(n){clearInterval(timer);n.click()}else if(++count>40)clearInterval(timer)},250)}
})();
