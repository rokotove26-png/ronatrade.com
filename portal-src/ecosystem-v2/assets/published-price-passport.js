/* Native Demo #box glass modal, using the accepted Admin PDF renderer.
 * Role read callback is bound to the exact current published offer and scope. */
const BASE=new URL('./',import.meta.url),PDF_MAX=16*1024*1024;
const strings={
 ru:{title:'Паспорт качества',loading:'Загружаем паспорт…',render:'Подготавливаем просмотр…',download:'Скачать PDF',close:'Закрыть',page:'Страница',notCurrent:'Паспорт не привязан или его зарегистрированная версия изменилась.',error:'Не удалось загрузить проверенный паспорт.',changed:'Паспорт изменился. Откройте его заново.',preview:'Просмотр документа недоступен. Проверенный PDF можно скачать.'},
 en:{title:'Quality passport',loading:'Loading passport…',render:'Preparing preview…',download:'Download PDF',close:'Close',page:'Page',notCurrent:'The passport is not linked or its registered version has changed.',error:'Unable to load verified passport.',changed:'Passport changed. Reopen it.',preview:'Preview unavailable. The verified PDF may be downloaded.'},
 zh:{title:'质量证书',loading:'正在加载证书…',render:'正在准备预览…',download:'下载 PDF',close:'关闭',page:'页',notCurrent:'证书未关联或注册版本已更改。',error:'无法加载已验证的证书。',changed:'证书已更改，请重新打开。',preview:'无法预览，可下载已验证的 PDF。'}
};
const keyPattern=/^[0-9a-f]{64}$/;
const cpKey=keyPattern;
const cpStrings={
 ru:{...strings.ru,title:'Коммерческое предложение',loading:'Загружаем КП…',notCurrent:'КП больше не доступно по текущему прайсу.',error:'Не удалось загрузить проверенное КП.',changed:'КП изменилось. Откройте его заново.'},
 en:{...strings.en,title:'Commercial proposal',loading:'Loading offer…',notCurrent:'This offer is no longer available for the current price list.',error:'Unable to load verified offer.',changed:'Offer changed. Reopen it.'},
 zh:{...strings.zh,title:'商业报价',loading:'正在加载报价…',notCurrent:'该报价不再适用于当前价格表。',error:'无法加载已验证的报价。',changed:'报价已更改，请重新打开。'}
};
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
function node(tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;}
export function filename(header){const matches=[...String(header||'').matchAll(/(?:^|;)\s*filename\*=UTF-8''([^;]+)/ig)];if(matches.length!==1)throw Error('QUALITY_PASSPORT_UNAVAILABLE');let name;try{name=decodeURIComponent(matches[0][1].trim());}catch{throw Error('QUALITY_PASSPORT_UNAVAILABLE');}if(typeof name!=='string'||name!==name.trim()||!/^.+\.pdf$/i.test(name)||/[\x00-\x1f\x7f/\\<>:"|?*]/.test(name)||new TextEncoder().encode(name).length>255||/^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(name))throw Error('QUALITY_PASSPORT_UNAVAILABLE');return name;}
async function readPdf(key,signal,read,{pattern=keyPattern,expectedName=null,privateOnly=false}={}){
 if(!pattern.test(key)||typeof read!=='function')throw Error('QUALITY_PASSPORT_NOT_CURRENT');
 const response=await read(key,signal);
 if(!response.ok)throw Error(([404,409].includes(response.status)||privateOnly&&[401,403].includes(response.status))?'QUALITY_PASSPORT_NOT_CURRENT':'QUALITY_PASSPORT_UNAVAILABLE');
 if(privateOnly&&(!/\bprivate\b/i.test(response.headers.get('cache-control')||'')||!/\bno-store\b/i.test(response.headers.get('cache-control')||'')))throw Error('QUALITY_PASSPORT_UNAVAILABLE');
 if(!/^application\/pdf(?:;|$)/i.test(response.headers.get('content-type')||''))throw Error('QUALITY_PASSPORT_UNAVAILABLE');
 const sha=response.headers.get('x-rona-pdf-sha256')||'',sb=Number(response.headers.get('content-length')||0);if(!/^[a-f0-9]{64}$/.test(sha)||sb>PDF_MAX)throw Error('QUALITY_PASSPORT_UNAVAILABLE');
 const reader=response.body?.getReader();if(!reader)throw Error('QUALITY_PASSPORT_UNAVAILABLE');
 let length=0,chunks=[];try{for(;;){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>PDF_MAX){void reader.cancel().catch(()=>{});throw Error('QUALITY_PASSPORT_UNAVAILABLE');}chunks.push(value);}}finally{reader.releaseLock();}
 if(length<5)throw Error('QUALITY_PASSPORT_UNAVAILABLE');const bytes=new Uint8Array(length);let off=0;for(const c of chunks){bytes.set(c,off);off+=c.byteLength;}chunks=[];
 if(new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-'||await digest(bytes)!==sha)throw Error('QUALITY_PASSPORT_UNAVAILABLE');
 const name=filename(response.headers.get('content-disposition'));if(expectedName!==null&&name!==expectedName)throw Error('QUALITY_PASSPORT_NOT_CURRENT');return {bytes,sha,name};
}
const applicationStrings={
 ru:{...cpStrings.ru,title:'Заявка клиента (PDF)',loading:'Загружаем заявку…',notCurrent:'Заявка или её PDF недоступны.',error:'Не удалось загрузить проверенный PDF заявки.',changed:'PDF заявки изменился. Откройте его заново.'},
 en:{...cpStrings.en,title:'Client application (PDF)',loading:'Loading application…',notCurrent:'The application or its PDF is unavailable.',error:'Unable to load verified application PDF.',changed:'Application PDF changed. Reopen it.'},
 zh:{...cpStrings.zh,title:'客户申请（PDF）',loading:'正在加载申请…',notCurrent:'申请或 PDF 不可用。',error:'无法加载已验证的申请 PDF。',changed:'申请 PDF 已更改，请重新打开。'}
};
let current=null;
export function closeQualityPassport(){current?.close();}
export function closeCommercialProposal(){if(current?.cp)current.close();}
export function openQualityPassport({row,key,read,locale='ru',isCurrent=()=>false}){
 if(!row){closeQualityPassport();return;}return openVerifiedPdf({subtitle:row.product+' · '+row.producer,key,read,locale,isCurrent});}
export function openCommercialProposal({item,key,read,locale='ru',isCurrent=()=>false,onInvalid=()=>{}}){
 if(!item||typeof item.product!=='string'||typeof item.filename!=='string')return;return openVerifiedPdf({subtitle:item.product+' · '+item.filename,key,read,locale,isCurrent,onInvalid,cp:true,expectedName:item.filename});}
export function openApplicationAttachment({applicationId,item,read,locale='ru',isCurrent=()=>false}){
 if(!item||typeof applicationId!=='string'||typeof item.filename!=='string')return;return openVerifiedPdf({subtitle:applicationId+' · '+item.filename,key:item.sha256,read,locale,isCurrent,cp:true,application:true,expectedName:item.filename});
}
function openVerifiedPdf({subtitle,key,read,locale,isCurrent,onInvalid=()=>{},cp=false,application=false,expectedName=null}){
 const options={pattern:cp?cpKey:keyPattern,expectedName,privateOnly:cp};
 closeQualityPassport();if(!options.pattern.test(key)||!isCurrent()||document.querySelector('#box[open]'))return;
 document.querySelector('#box:not([open])')?.remove();
 const table=application?applicationStrings:cp?cpStrings:strings,t=table[locale]||table.ru,dialog=node('dialog');dialog.id='box';dialog.className='price-quality-passport'+(cp?' agent-commercial-proposal':'');dialog.setAttribute('aria-labelledby','quality-passport-title');
 const h=node('h1',t.title);h.id='quality-passport-title';const sub=node('p',subtitle,'sub');const status=node('p',t.loading,'sub');status.setAttribute('role','status');
 const preview=node('div',null,'price-quality-passport-preview');preview.setAttribute('role','region');preview.setAttribute('aria-label',t.title);preview.style.cssText='max-height:min(55vh,580px);overflow:auto;margin-top:12px;border-radius:6px;scrollbar-width:thin';
 const keys=node('div',null,'keys');const download=node('button',t.download,'key r'),close=node('button',t.close,'key');download.type=close.type='button';download.disabled=true;keys.append(download,close);dialog.append(h,sub,status,preview,keys);
 let closed=false,task=null,renderTask=null,controller=new AbortController(),sha=null,currentName=null,downloadBusy=false,objectUrls=new Set();
 const alive=()=>!closed&&dialog.open&&isCurrent();
 const applicationEscape=e=>{if(application&&e.key==='Escape'&&dialog.open){e.preventDefault();e.stopImmediatePropagation();cleanup();}};
 const cleanup=()=>{if(closed)return;closed=true;if(application){document.removeEventListener('keydown',applicationEscape,true);window.removeEventListener('pagehide',cleanup);}controller.abort();try{renderTask?.cancel();}catch{};try{void task?.destroy().catch(()=>{});}catch{};task=renderTask=null;sha=null;for(const u of objectUrls)URL.revokeObjectURL(u);objectUrls.clear();preview.replaceChildren();if(dialog.open)dialog.close();dialog.remove();if(current===state)current=null;};
 const state={close:cleanup,cp};current=state;
 close.onclick=cleanup;dialog.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();cleanup();}},true);dialog.addEventListener('cancel',e=>{e.preventDefault();cleanup();});dialog.addEventListener('close',cleanup);
 dialog.addEventListener('click',e=>{if(e.target===dialog){const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)cleanup();}});
 document.body.append(dialog);dialog.showModal();if(application){document.addEventListener('keydown',applicationEscape,true);window.addEventListener('pagehide',cleanup,{once:true});}close.focus();
 const err=e=>{if(!alive())return;status.textContent=String(e?.message||e)==='QUALITY_PASSPORT_NOT_CURRENT'?t.notCurrent:t.error;download.disabled=true;sha=null;if(cp){preview.replaceChildren();try{renderTask?.cancel();}catch{};try{void task?.destroy().catch(()=>{});}catch{};task=renderTask=null;onInvalid();}};
 download.onclick=async()=>{if(!alive()||!sha||downloadBusy)return;downloadBusy=true;download.disabled=true;try{
  // Recheck exact current binding before download, not a stale preview Blob.
  const next=await readPdf(key,controller.signal,read,options);if(!alive())return;
  if(next.sha!==sha||application&&next.sha!==key||next.name!==currentName){if(cp){err(Error('QUALITY_PASSPORT_NOT_CURRENT'));}else{status.textContent=t.changed;sha=null;}return;}
  const url=URL.createObjectURL(new Blob([next.bytes],{type:'application/pdf'}));objectUrls.add(url);
  const a=node('a');a.href=url;a.download=next.name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>{if(objectUrls.delete(url))URL.revokeObjectURL(url);},1000);
 }catch(e){err(e);}finally{downloadBusy=false;if(alive()&&sha)download.disabled=false;}};
 void(async()=>{try{
  const verified=await readPdf(key,controller.signal,read,options);if(!alive())return;if(application&&verified.sha!==key)throw Error('QUALITY_PASSPORT_NOT_CURRENT');sha=verified.sha;currentName=verified.name;status.textContent=t.render;download.disabled=false;
  try{
   const lib=await import(new URL('./ocr/pdf.min.mjs',BASE).href);if(!alive())return;
   lib.GlobalWorkerOptions.workerSrc=new URL('./ocr/pdf.worker.min.mjs',BASE).href;
   task=lib.getDocument({data:verified.bytes,isEvalSupported:false,cMapUrl:new URL('./ocr/cmaps/',BASE).href,cMapPacked:true,standardFontDataUrl:new URL('./ocr/standard_fonts/',BASE).href});
   const pdf=await task.promise;if(!alive())return;if(!Number.isInteger(pdf.numPages)||pdf.numPages<1||pdf.numPages>100)throw Error('PDF_PAGES');
   status.textContent='';for(let i=1;i<=pdf.numPages;i++){
    const page=await pdf.getPage(i);if(!alive())return;
    const base=page.getViewport({scale:1}),vp=page.getViewport({scale:Math.min(1.7,1250/Math.max(base.width,base.height))});
    const canvas=node('canvas');canvas.width=Math.ceil(vp.width);canvas.height=Math.ceil(vp.height);canvas.style.cssText='display:block;width:100%;height:auto;background:white;border-radius:4px;margin:0 0 8px';canvas.setAttribute('role','img');canvas.setAttribute('aria-label',t.page+' '+i+' / '+pdf.numPages);
    renderTask=page.render({canvasContext:canvas.getContext('2d'),viewport:vp});await renderTask.promise;renderTask=null;if(!alive()||cp&&!sha)return;preview.append(canvas);page.cleanup();
   }
   await task.destroy().catch(()=>{});task=null;
  }catch(e){if(alive()&&(!cp||sha))status.textContent=t.preview;}
 }catch(e){err(e);}})();
 return state;
}
