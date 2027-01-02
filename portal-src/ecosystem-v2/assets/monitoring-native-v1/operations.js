/* Native source operational actions. No modification of local deal state;
 * parent controller refreshes exact authorized projection after committed receipt. */
(()=>{'use strict';
const ids=/^DEAL-\d{4}-\d{3,}$/,uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x, text=(x,n)=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=n&&!/[\x00-\x1f\x7f]/.test(x),exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...k].sort().join('|');
const actions={gu:'GU12',gu2:'GU12',load:'LOADING_DATE',load2:'LOADING_DATE',bill:'WAYBILL',bill2:'WAYBILL',gone:'DISPATCH',gone2:'DISPATCH',come:'ARRIVAL',come2:'ARRIVAL',done:'UNLOAD',done2:'UNLOAD'};
const nativeOps=Object.freeze(Object.keys(actions));
const fail=()=>Object.assign(Error('MONITORING_OPERATION_UNAVAILABLE'),{publicMessage:'Нет подтверждённого источника операции'});
const path=(id,write=false)=>'/portal/owner-api?'+new URLSearchParams({path:'/admin/monitoring/deals/'+encodeURIComponent(id)+'/operations'+(write?'/attest':'')});
function stateOK(s,id,transport){return s&&s.dealId===id&&s.transport===transport&&typeof s.ownerEntryAvailable==='boolean'&&typeof s.legacyAuthority==='boolean'&&typeof s.existingGu12==='boolean'&&date(s.serverBusinessDate)&&Number.isSafeInteger(s.revision)&&s.revision>=0&&(s.revision===0?s.eventId===null:uuid.test(s.eventId||''))&&Array.isArray(s.events)&&s.events.length===s.revision&&s.events.every((e,i)=>e.revision===i+1&&uuid.test(e.eventId||'')&&e.sourceKind==='OWNER_ATTESTATION'&&Object.values(actions).includes(e.action)&&date(e.payload?.date))&&(s.revision===0||s.events.at(-1).eventId===s.eventId);}
function create({role,current,getDeal,fetcher=(...a)=>fetch(...a),makeKey=()=>crypto.randomUUID(),bindWaybill=null}={}){
 if(typeof current!=='function'||typeof getDeal!=='function')throw fail();
 const controller=new AbortController(),states=new Map(),keys=new Map();let busy=false;
 const active=()=>role==='admin'&&current()===true&&!controller.signal.aborted;
 function selected(id){const d=active()&&ids.test(id||'')?getDeal(id):null;return d&&d.id===id&&['rail','road'].includes(d.v)?d:null;}
 function lock(id,sig){if(!selected(id)||sig?.aborted)throw fail();}
 async function call(id,write,body,sig){lock(id,sig);const signal=sig?AbortSignal.any([sig,controller.signal]):controller.signal;const r=await fetcher(path(id,write),{method:write?'POST':'GET',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json',...(write?{'Content-Type':'application/json'}:{})},signal,...(write?{body:JSON.stringify(body)}:{})});lock(id,signal);const j=await r.json();lock(id,signal);if(!r.ok||j?.ok!==true)throw fail();return j.data;}
 async function refresh(id,signal){const d=selected(id);if(!d)throw fail();const s=await call(id,false,null,signal);if(!stateOK(s,id,d.v)){states.delete(id);throw fail();}states.set(id,structuredClone(s));return structuredClone(s);}
 const has=(s,a)=>s.events.some(e=>e.action===a);
 function available(action,id){const d=selected(id),s=states.get(id),a=actions[action];if(!d||!a||!s?.ownerEntryAvailable||s.legacyAuthority||!stateOK(s,id,d.v))return false;
   if(a==='GU12')return d.v==='rail'&&!s.existingGu12&&!has(s,'DISPATCH');
   if(a==='LOADING_DATE')return !has(s,'DISPATCH');
   // File attachment server workflow is independent. Enable only when injected
   // adapter is proven to bind exact current PDF and upload receipt, with retry.
   if(a==='WAYBILL')return typeof bindWaybill==='function'&&!has(s,'DISPATCH');
   if(a==='DISPATCH')return !has(s,'DISPATCH')&&has(s,'LOADING_DATE')&&(d.v==='road'||has(s,'GU12'))&&has(s,'WAYBILL');
   if(a==='ARRIVAL')return has(s,'DISPATCH')&&!has(s,'ARRIVAL');
   if(a==='UNLOAD')return has(s,'ARRIVAL')&&!has(s,'UNLOAD');return false;
 }
 function canAction({action,deal}={}){return !busy&&available(action,deal?.id);}
 async function onAction({action,dealId,fields={},files={},signal}={}){
  if(busy||!action?.endsWith('2')||!available(action,dealId))throw fail();const d=selected(dealId),s=states.get(dealId);busy=true;
  try{const a=actions[action];let payload;
   if(a==='GU12'&&exact(fields,['gu'])&&text(fields.gu,120)&&exact(files,[]))payload={number:fields.gu,date:s.serverBusinessDate};
   else if(a==='LOADING_DATE'&&exact(fields,['load'])&&date(fields.load)&&exact(files,[]))payload={date:fields.load};
   else if(a==='DISPATCH'&&exact(fields,['load','on'])&&date(fields.load)&&date(fields.on)&&fields.load<=fields.on&&exact(files,[]))payload={loadingDate:fields.load,date:fields.on};
   else if(['ARRIVAL','UNLOAD'].includes(a)&&exact(fields,['on'])&&date(fields.on)&&exact(files,[]))payload={date:fields.on};
   else if(a==='WAYBILL'&&exact(fields,['no','on'])&&text(fields.no,120)&&date(fields.on)&&exact(files,['pdf'])&&typeof bindWaybill==='function'){
     const f=files.pdf;if(!f||typeof f.slice!=='function'||!(f.size>0)||await f.slice(0,5).text()!=='%PDF-')throw fail();
     lock(dealId,signal);const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
     const ref=await bindWaybill({dealId,transport:d.v,file:f,sha256:sha,expectedRevision:s.revision,expectedEventId:s.eventId,signal});lock(dealId,signal);
     if(!ref||ref.dealId!==dealId||ref.sha256!==sha||ref.kind!==(d.v==='road'?'CMR':'SMGS')||!text(ref.documentId,160))throw fail();payload={number:fields.no,date:fields.on,documentId:ref.documentId,sha256:sha};
   }else throw fail();
   // An identical retry after uncertain network receipt retains its key.
   const b={expectedRevision:s.revision,expectedEventId:s.eventId,action:a,payload,confirm:true};const fp=JSON.stringify([dealId,b]);if(!keys.has(fp))keys.set(fp,makeKey());b.idempotencyKey=keys.get(fp);if(!uuid.test(b.idempotencyKey||''))throw fail();
   const receipt=await call(dealId,true,b,signal);if(receipt?.dealId!==dealId||receipt.revision!==s.revision+1||!uuid.test(receipt.eventId||'')||receipt.action!==a||receipt.sourceKind!=='OWNER_ATTESTATION'||typeof receipt.reused!=='boolean')throw fail();
   const actual=await refresh(dealId,signal);if(!actual.events.some(e=>e.eventId===receipt.eventId&&e.revision===receipt.revision&&e.action===a))throw fail();
   return {refresh:true,close:true};
  }finally{busy=false;}
 }
 return Object.freeze({refresh,canAction,onAction,stop(){controller.abort();states.clear();keys.clear();}});
}
/* Recover the already-registered exact file after an interrupted request, then
 * attest metadata. Rail imports are not created under a fabricated kind. */
function createWaybillBinder({role,current,getDeal,roadUploadAllowed=()=>false,fetcher=(...a)=>fetch(...a)}={}){
 const ok=(id,transport,sig)=>{const d=role==='admin'&&current?.()===true&&!sig?.aborted&&getDeal?.(id);if(!d||d.id!==id||d.v!==transport)throw fail();};
 const api=path=>'/portal/owner-api?'+new URLSearchParams({path}),scopeFor=id=>{const d=getDeal?.(id),s=d?.evidence?.scope;if(d?.id!==id||d.v!=='rail'||!text(s?.clientId,80)||!text(s?.contractId,120))throw fail();return {clientId:s.clientId,contractId:s.contractId,dealId:id};},same=(a,b)=>a&&b&&a.clientId===b.clientId&&a.contractId===b.contractId&&a.dealId===b.dealId;let railReady=null;
 const railPath=(s,action)=>api('/admin/monitoring/deals/'+[s.clientId,s.contractId,s.dealId].map(encodeURIComponent).join('/')+'/waybill/'+action);
 async function refreshRail(id,signal){railReady=null;ok(id,'rail',signal);const scope=scopeFor(id),r=await fetcher(railPath(scope,'state'),{method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json'},signal});ok(id,'rail',signal);const j=await r.json();ok(id,'rail',signal);const v=j?.data;if(!r.ok||j.ok!==true||!exact(v,['clientId','contractId','dealId','uploadAvailable'])||!same(v,scope)||!same(scope,scopeFor(id))||v.uploadAvailable!==true)throw fail();railReady=scope;return structuredClone(v);}
 const canRail=id=>{try{ok(id,'rail');return !!same(railReady,scopeFor(id));}catch{return false;}};
 async function bind({dealId,transport,file,sha256,expectedRevision,expectedEventId,signal}){
   ok(dealId,transport,signal);if(!ids.test(dealId)||!['rail','road'].includes(transport)||!/^[a-f0-9]{64}$/.test(sha256)||!file||await file.slice(0,5).text()!=='%PDF-')throw fail();
   const lookup=async()=>{ok(dealId,transport,signal);const r=await fetcher(api('/admin/monitoring/deals/'+dealId+'/operations/waybill-lookup'),{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify({sha256}),signal});ok(dealId,transport,signal);const j=await r.json();ok(dealId,transport,signal);const p=j?.data;if(!r.ok||j.ok!==true||p?.dealId!==dealId||p.sha256!==sha256)throw fail();if(p.document===null)return null;const doc=p.document;if(doc?.dealId!==dealId||doc.sha256!==sha256||doc.kind!==(transport==='road'?'CMR':'SMGS')||!text(doc.documentId,160))throw fail();return doc;};
   const existing=await lookup();if(existing)return existing;
   if(transport==='rail'){
     if(!canRail(dealId)||!Number.isSafeInteger(expectedRevision)||expectedRevision<0||(expectedRevision===0?expectedEventId!==null:!uuid.test(expectedEventId||''))||!text(file.name,240)||!file.name.toLowerCase().endsWith('.pdf')||file.type!=='application/pdf'||!Number.isSafeInteger(file.size)||file.size<6)throw fail();
     const scope=scopeFor(dealId);await refreshRail(dealId,signal);ok(dealId,transport,signal);if(!same(scope,scopeFor(dealId)))throw fail();const key=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([scope,expectedRevision,expectedEventId,sha256,file.name,file.size])))),b=>b.toString(16).padStart(2,'0')).join('');const fd=new FormData();fd.append('file',file,file.name);fd.append('idempotencyKey',key);fd.append('confirm','true');fd.append('expectedRevision',String(expectedRevision));fd.append('expectedEventId',expectedEventId??'');let returnedId=null;
     try{const r=await fetcher(railPath(scope,'upload'),{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json'},body:fd,signal});ok(dealId,transport,signal);const j=await r.json();ok(dealId,transport,signal);const v=j?.data;if(r.ok&&j.ok===true&&exact(v,['clientId','contractId','dealId','state','kind','documentId','filename','sha256','size','uploadedAt','eventId'])&&same(v,scope)&&v.state==='ATTACHED'&&v.kind==='SMGS'&&text(v.documentId,160)&&v.filename===file.name&&v.sha256===sha256&&v.size===file.size&&Number.isFinite(Date.parse(v.uploadedAt))&&uuid.test(v.eventId||''))returnedId=v.documentId;else throw fail();}catch(e){ok(dealId,transport,signal);if(e?.message==='MONITORING_OPERATION_UNAVAILABLE')throw e;}
     const proof=await lookup();if(!proof||returnedId&&proof.documentId!==returnedId||!same(scope,scopeFor(dealId)))throw fail();return proof;
   }
   if(transport!=='road'||roadUploadAllowed(dealId)!==true)throw fail();
   ok(dealId,transport,signal);const fd=new FormData();fd.append('file',file,file.name);
   // The existing guarded CMR upload owns all PDF validation and verified storage.
   // A bad/uncertain receipt is never retried blindly: verify exact SHA once.
   let returnedId=null;try{const r=await fetcher(api('/admin/deals/'+dealId+'/cmr'),{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json'},body:fd,signal});ok(dealId,transport,signal);const j=await r.json();if(r.ok&&j.ok===true&&j.data?.dealId===dealId&&j.data.kind==='CMR'&&text(j.data.documentId,160))returnedId=j.data.documentId;}catch(e){ok(dealId,transport,signal);}
   const proof=await lookup();if(!proof||returnedId&&proof.documentId!==returnedId)throw fail();return proof;
 }
 bind.refreshRail=refreshRail;bind.canRail=canRail;return bind;
}
window.RONA_MONITOR_OPERATIONS_V1=Object.freeze({create,createWaybillBinder,nativeOps});
})();
