/* One scoped, read-only notification contract for cabinet navigation. A public
 * invalidation is never an event: only an accepted authoritative snapshot may
 * establish or advance an individual source baseline. Unconnected sections
 * are declared explicitly and cannot receive a notification. */
(function(root){'use strict';
 const routes=Object.freeze({
  admin:Object.freeze({mon:['MONITORING_DATA'],home:[],people:['REGISTRY_CLIENTS','REGISTRY_AGENTS','REGISTRY_RISKS'],prices:['ADMIN_PRICE_DRAFTS','ADMIN_PRICE_PUBLICATIONS','LPG_REFERENCE_PUBLICATIONS'],apps:[],deals:[],payments:[],rail:[],cash:[],bonus:[],radio:[],stats:[],news:[]}),
  client:Object.freeze({mon:['MONITORING_DATA'],home:[],prices:['PRICE_PUBLICATIONS','LPG_REFERENCE_PUBLICATIONS'],apps:[],deals:[],payments:[],rail:[],msgs:[],stats:[],news:[],firms:[]}),
  agent:Object.freeze({mon:['MONITORING_DATA'],home:[],people:[],prices:['AGENT_CP','PRICE_PUBLICATIONS','LPG_REFERENCE_PUBLICATIONS'],deals:[],rail:[],econ:[],reward:[],stats:[],news:[],msgs:[],me:[]})
 });
 function create(role,onChange=()=>{}){
  const map=routes[role];if(!map)throw Error('SECTION_EVENT_ROLE');
  const sources=new Map(),entries=new Map(),dirty=new Set();for(const [section,ids] of Object.entries(map))for(const id of ids){if(sources.has(id))throw Error('SECTION_EVENT_DUPLICATE_SOURCE');sources.set(id,section);}
  const snapshot=()=>[...dirty].map(id=>sources.get(id)).filter((v,i,a)=>a.indexOf(v)===i);
  function clear(source){const hadEntry=entries.delete(source),hadBadge=dirty.delete(source);if(hadEntry||hadBadge)onChange(snapshot());}
  function clearAll(){entries.clear();dirty.clear();onChange(snapshot());}
  function observe(source,scope,fingerprint){if(!sources.has(source)||typeof scope!=='string'||!scope||typeof fingerprint!=='string'||!fingerprint)return false;
   const last=entries.get(source);if(!last||last.scope!==scope){dirty.delete(source);entries.set(source,{scope,fingerprint});onChange(snapshot());return false;}
   if(last.fingerprint===fingerprint)return false;entries.set(source,{scope,fingerprint});dirty.add(source);onChange(snapshot());return true;
  }
  function viewed(section){let changed=false;for(const [id,k] of sources)if(k===section)changed=dirty.delete(id)||changed;if(changed)onChange(snapshot());}
  return Object.freeze({observe,clear,clearAll,viewed,pending:snapshot});
 }
 // Stable semantic comparison with keys sorted; arrays retain visible ordering
 // unless the individual source explicitly sorts by its authoritative key.
 function fingerprint(v){const walk=x=>x&&typeof x==='object'?Array.isArray(x)?x.map(walk):Object.fromEntries(Object.keys(x).sort().map(k=>[k,walk(x[k])])):x;return JSON.stringify(walk(v));}
 const api={routes,create,fingerprint};if(typeof module==='object'&&module.exports)module.exports=api;
 if(!root?.document)return;const D=root.document,role=D.body.dataset.role,lang=root.RONA_LANG?.lang,controller=create(role,paint);let last='';
 const label={ru:'Раздел обновлён',en:'Section updated',zh:'栏目已更新'}[lang]||'Раздел обновлён';
 function paint(){const pending=new Set(controller.pending());for(const b of D.querySelectorAll('#N [data-go],.firm[data-go]')){const show=pending.has(b.dataset.go)&&!b.querySelector('.bd');let mark=b.querySelector('.section-event-dot');if(!show){mark?.remove();continue;}if(mark)continue;mark=D.createElement('u');mark.className='section-event-dot';mark.setAttribute('role','status');mark.setAttribute('aria-label',label);mark.title=label;b.append(mark);}}
 const watch=()=>{const current=D.body.dataset.lens;if(current!==last){last=current;controller.viewed(current);}paint();};
 new MutationObserver(watch).observe(D.body,{attributes:true,attributeFilter:['data-lens']});const nav=D.querySelector('#N');if(nav)new MutationObserver(paint).observe(nav,{subtree:true,childList:true});
 D.addEventListener('click',e=>{const b=e.target.closest('#N [data-go],.firm[data-go]');if(e.isTrusted&&b)controller.viewed(b.dataset.go);},true);
 root.addEventListener('pagehide',()=>controller.clearAll());root.RONA_SECTION_EVENTS=Object.freeze({...controller,fingerprint,routes:map});
})(typeof window==='object'?window:null);
