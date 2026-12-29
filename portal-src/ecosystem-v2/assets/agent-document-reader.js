/* Lazy, browser-local document reading. The selected files never leave this browser.
   Self-hosted pinned PDF/OCR/ZIP assets; no external model or fetch of private bytes. */
import {extractClientFields} from './client-document-core.js?v=a9f44cf5fb87123f';
import {boundedOperation,boundedCleanup,READ_TIMEOUTS} from './document-read-watchdog.js?v=0e86dc62f751b994';
const BASE=new URL('./ocr/',import.meta.url).href;
const MAX_FILE=40*1024*1024,MAX_FILES=20,MAX_XML=6*1024*1024,MAX_PDF_PAGES=30;
let pdfMod,zipMod,ocrMod;
const textNode=(n)=>n?.textContent||'';
const parseXML=u=>{const doc=new DOMParser().parseFromString(new TextDecoder().decode(u),'application/xml');if(doc.querySelector('parsererror'))throw Error('INVALID_XML');return doc;};
const ns=(n,local)=>[...n.getElementsByTagNameNS('*',local)];
function limited(s,n=200000){return String(s||'').slice(0,n);}
async function zipRead(file,wait){
 const bytes=new Uint8Array(await wait(()=>file.arrayBuffer(),'FILE_BYTES',READ_TIMEOUTS.fileBytes));zipMod??=await wait(()=>import(BASE+'fflate.mjs'),'ZIP_MODULE',READ_TIMEOUTS.module);
 return zipMod.unzipSync(bytes,{filter:f=>/^(word\/document\.xml|word\/header\d+\.xml|word\/footer\d+\.xml|xl\/sharedStrings\.xml|xl\/worksheets\/sheet\d+\.xml)$/.test(f.name)&&f.originalSize<=MAX_XML});
}
async function readDocx(file,wait){
 const zip=await zipRead(file,wait),out=[];
 for(const [name,bytes] of Object.entries(zip)){
  if(!name.startsWith('word/'))continue;const d=parseXML(bytes);
  // Preserve actual paragraph/table order: party heading before its details.
  // Never move all tables ahead of headings (which loses counterparty scope).
  const blocks=[],paragraph=p=>ns(p,'t').map(textNode).join('');
  const visit=n=>{
   if(n.localName==='p'){blocks.push(paragraph(n));return;}
   if(n.localName==='tbl'){
    for(const row of n.children||[]){if(row.localName!=='tr')continue;
     blocks.push([...row.children].filter(x=>x.localName==='tc').map(cell=>ns(cell,'p').map(paragraph).join(' ')).join(' | '));
    }return;
   }
   for(const child of n.children||[])visit(child);
  };
  visit(d);
  out.push({text:limited(blocks.join('\n')),method:'structured',locator:name==='word/document.xml'?'DOCX':'DOCX '+name.split('/').pop()});
 }return out;
}

async function readXlsx(file,wait){
 const zip=await zipRead(file,wait),out=[],shared=zip['xl/sharedStrings.xml']?ns(parseXML(zip['xl/sharedStrings.xml']),'si').map(x=>ns(x,'t').map(textNode).join('')):[];
 const col=ref=>{const s=String(ref||'').match(/^[A-Z]+/i)?.[0]||'';let n=0;for(const c of s.toUpperCase())n=n*26+c.charCodeAt(0)-64;return Math.max(0,n-1);};
 for(const [name,bytes] of Object.entries(zip)){
  if(!name.startsWith('xl/worksheets'))continue;const d=parseXML(bytes),raw=[];
  for(const row of ns(d,'row')){
   const cells=[];let next=0;for(const c of ns(row,'c')){const v=textNode(ns(c,'v')[0]);const tp=c.getAttribute('t');const value=tp==='s'?shared[Number(v)]||'':tp==='inlineStr'?ns(c,'t').map(textNode).join(''):v;const index=c.hasAttribute('r')?col(c.getAttribute('r')):next;cells[index]=String(value||'').trim();next=index+1;}
   if(cells.some(Boolean))raw.push(cells);
  }
  // The KYC form and other structured questionnaires explicitly contain response and guidance columns.
  // Read only the response cell. Never collapse blank cells into guidance, status or example text.
  let columns=null,rows=[];
  for(const cells of raw){
   const answer=cells.findIndex(v=>/ответ контрагента|your response|your answer|^ответ(?:\s*\/\s*answer)?$|^answer$|^значение$|^value$/iu.test(v||''));
   if(answer>=0){let label=cells.findIndex((v,i)=>i<answer&&/сведения|information|question|field|parameter|параметр|вопрос|поле/iu.test(v||''));if(label<0)label=answer-1;columns={label,answer};continue;}
   if(columns){const k=cells[columns.label],v=cells[columns.answer];if(k&&v)rows.push(k.replace(/\s+/g,' ')+' | '+v.replace(/\s+/g,' '));}
   else rows.push(cells.map((v)=>v||'').join(' | '));
  }
  if(columns&&raw.some(c=>c.some(v=>/\bKYC\b|анкета контрагента|counterparty due diligence/iu.test(v||''))))rows.unshift('KYC questionnaire');
  out.push({text:limited(rows.join('\n')),method:'structured',locator:name.split('/').pop().replace('.xml','')});
 }return out;
}

function canvasFor(w,h){
 const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.floor(w));canvas.height=Math.max(1,Math.floor(h));return canvas;
}
function pageRows(items){
 const groups=[];
 for(const it of items){if(typeof it.str!=='string'||!it.str.trim())continue;const x=it.transform?.[4]||0,y=it.transform?.[5]||0;let row=groups.find(g=>Math.abs(g.y-y)<3);if(!row){row={y,items:[]};groups.push(row);}row.items.push({x,w:it.width||0,s:it.str});}
 return groups.sort((a,b)=>b.y-a.y).map(row=>{
  const cells=row.items.sort((a,b)=>a.x-b.x);const rtl=/[\u0600-\u06FF]/u.test(cells.at(-1)?.s||'')&&!/[A-Za-zА-Яа-я]/u.test(cells.at(-1)?.s||'');if(rtl)cells.reverse();let r='',end=null;
  for(const c of cells){r+=(end==null?'':(rtl?end-(c.x+c.w):c.x-end)>20?' | ':' ')+c.s;end=rtl?c.x:c.x+c.w;}
  return r;
 }).join('\n');
}
function splitColumns(items,width){
 const left=items.filter(i=>(i.transform?.[4]||0)<width*.5),right=items.filter(i=>(i.transform?.[4]||0)>=width*.5);
 return {left:pageRows(left),right:pageRows(right)};
}
export async function readClientDocuments(files,{progress=()=>{},lang='eng+rus+uzb+ara+chi_sim',signal,role='client',fastTextOnly=false}={}){
 const chosen=Array.from(files||[]).slice(0,MAX_FILES),sources=[],failures=[];
 if(files?.length>MAX_FILES)failures.push({name:'',code:'FILE_LIMIT'});
 let worker=null,workerInit=null,workerLang=null,currentName='',workerEpoch=0,closed=false;
 const failedWorkerLangs=new Set();
 const stop=()=>signal?.aborted;
 const wait=(start,stage,timeoutMs=READ_TIMEOUTS.pdf,extra={})=>boundedOperation(start,{signal,timeoutMs,code:'READ_TIMEOUT_'+stage,...extra});
 async function disposeWorker(){const old=worker;worker=null;workerInit=null;workerLang=null;workerEpoch++;if(old)await boundedCleanup(()=>old.terminate());}
 async function getWorker(selectedLang=lang){
  if(worker&&workerLang!==selectedLang)await disposeWorker();
  if(worker)return worker;if(workerInit)return workerInit;
  if(failedWorkerLangs.has(selectedLang))throw Error('OCR_ENGINE_UNAVAILABLE');
  workerLang=selectedLang;const epoch=++workerEpoch;
  progress({name:currentName,phase:'loading-ocr',percent:0});
  ocrMod??=await wait(()=>import(BASE+'tesseract.esm.min.js'),'OCR_MODULE',READ_TIMEOUTS.module);
  const createWorker=ocrMod.createWorker||ocrMod.default?.createWorker;
  if(!createWorker)throw Error('OCR_ENGINE_UNAVAILABLE');
  // Its versioned cache holds only immutable public traineddata, never file/image bytes.
  // Tesseract 6.0.1 can leave its outer createWorker promise pending if
  // loadLanguage/initialize rejects. Its errorHandler must reject our wait.
  let reportEngineError;const engineError=new Promise((_,reject)=>{reportEngineError=()=>reject(Error('OCR_ENGINE_FAILURE'));});
  const creation=Promise.resolve().then(()=>createWorker(selectedLang,1,{workerPath:BASE+'worker.min.js',corePath:BASE+'core',langPath:BASE+'lang',workerBlobURL:false,cacheMethod:'write',cachePath:'rona-ocr-tesseract-6.0.1-best-int-v1',errorHandler:reportEngineError,logger:m=>{if(!closed&&!stop()&&epoch===workerEpoch)progress({name:currentName,phase:m.status||'recognizing',percent:Math.round((m.progress||0)*100)});}}));
  workerInit=Promise.race([creation,engineError]);workerInit.catch(()=>{});
  try{worker=await wait(()=>workerInit,'OCR_INIT',READ_TIMEOUTS.ocrInit);return worker;}
  catch(e){failedWorkerLangs.add(selectedLang);workerInit=null;workerLang=null;workerEpoch++;creation.then(w=>boundedCleanup(()=>w.terminate()),()=>{});throw e;}
 }
 async function ocr(canvas,selectedLang=lang){
  if(stop())throw Error('CANCELLED');const w=await getWorker(selectedLang);
  let r;try{r=await wait(()=>w.recognize(canvas),'OCR_PAGE',READ_TIMEOUTS.ocrPage);}catch(e){await disposeWorker();throw e;}
  if(stop())throw Error('CANCELLED');
  return {text:limited(r.data?.text||''),confidence:r.data?.confidence};
 }
 async function renderPage(page,ctx,viewport){const task=page.render({canvasContext:ctx,viewport});return wait(()=>task.promise,'PDF_RENDER',READ_TIMEOUTS.pdf,{onStop:()=>task.cancel()});}
 async function image(file){
  const bitmap=await wait(()=>createImageBitmap(file),'IMAGE_DECODE',READ_TIMEOUTS.fileBytes,{onLateValue:b=>b.close()}),scale=Math.min(1,2300/Math.max(bitmap.width,bitmap.height));
  if(!bitmap.width||!bitmap.height)throw Error('EMPTY_IMAGE');
  const c=canvasFor(bitmap.width*scale,bitmap.height*scale);c.getContext('2d').fillStyle='#fff';c.getContext('2d').fillRect(0,0,c.width,c.height);c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);bitmap.close();
  const r=await ocr(c);return [{...r,method:'ocr',locator:'1'}];
 }
 async function pdf(file){
  pdfMod??=await wait(()=>import(BASE+'pdf.min.mjs'),'PDF_MODULE',READ_TIMEOUTS.module);
  pdfMod.GlobalWorkerOptions.workerSrc=BASE+'pdf.worker.min.mjs';
  const task=pdfMod.getDocument({data:new Uint8Array(await wait(()=>file.arrayBuffer(),'FILE_BYTES',READ_TIMEOUTS.fileBytes)),isEvalSupported:false,cMapUrl:BASE+'cmaps/',cMapPacked:true,standardFontDataUrl:BASE+'standard_fonts/',useSystemFonts:true,stopAtErrors:false});
  let doc;const out=[];let bilingualContract=false,scannedContract=false,pureImageContract=false,buyerSectionRead=false;
  try{
   doc=await wait(()=>task.promise,'PDF_OPEN');
   if(doc.numPages>MAX_PDF_PAGES)failures.push({name:file.name,code:'PAGE_LIMIT'});
   const pages=doc.numPages<=MAX_PDF_PAGES?Array.from({length:doc.numPages},(_,i)=>i+1):[...Array.from({length:MAX_PDF_PAGES-4},(_,i)=>i+1),...Array.from({length:4},(_,i)=>doc.numPages-3+i)];
   for(const p of pages){
    if(stop())throw Error('CANCELLED');progress({name:file.name,phase:'pdf-page',percent:Math.round((p-1)/doc.numPages*100)});
    const page=await wait(()=>doc.getPage(p),'PDF_PAGE'),viewport=page.getViewport({scale:1}),tc=await wait(()=>page.getTextContent(),'PDF_TEXT'),txt=pageRows(tc.items);
     if(fastTextOnly){
      // A scan may contain a broken invisible text layer. Never preview it
      // before the protected AI worker reads the actual source pixels.
      if(txt.replace(/[^\p{L}\p{N}]+/gu,'').length<60){page.cleanup();continue;}
      const ops=await wait(()=>page.getOperatorList(),'PDF_OPERATORS');
      const imageLayer=ops.fnArray.some((op,i)=>op===pdfMod.OPS.paintImageXObject&&(ops.argsArray[i]?.[1]||0)>=750&&(ops.argsArray[i]?.[2]||0)>=750);
      if(imageLayer){page.cleanup();continue;}
     }
    if(role==='agent'){
     const cols=splitColumns(tc.items,viewport.width);
     const letters=x=>String(x||'').replace(/[^\p{L}\p{N}]+/gu,'').length;
     const bilingual=(/[А-Яа-яЁё]/u.test(cols.left)&&/[A-Za-z]/u.test(cols.right)&&letters(cols.left)>30&&letters(cols.right)>30&&(/(?:АГЕНТСКИЙ|ПРИНЦИПАЛ|АГЕНТ|ИНН|ДОГОВОР)/iu.test(cols.left)||/(?:AGENCY|PRINCIPAL|AGENT|TIN|AGREEMENT)/iu.test(cols.right)));
     if(letters(txt)>=60){
       if(bilingual){out.push({text:limited(cols.left),method:'text',locator:String(p),language:'ru'});out.push({text:limited(cols.right),method:'text',locator:String(p),language:'en'});}
       else out.push({text:limited(txt),method:'text',locator:String(p)});
     }else{
       const scale=Math.min(3,2400/Math.max(viewport.width,viewport.height)),vp=page.getViewport({scale}),can=canvasFor(vp.width,vp.height);
       await renderPage(page,can.getContext('2d'),vp);
       const z=await ocr(can);out.push({...z,method:'ocr',locator:String(p)});
       if(/АГЕНТ|AGENT/iu.test(z.text)&&/ПРИНЦИПАЛ|PRINCIPAL/iu.test(z.text)){for(let i=0;i<2;i++){const w=Math.floor(can.width/2),part=canvasFor(w,can.height);part.getContext('2d').drawImage(can,i*w,0,w,can.height,0,0,w,can.height);const z2=await ocr(part);out.push({...z2,method:'ocr',locator:String(p),language:i?'en':'ru'});}}
     }page.cleanup();continue;
    }

    // A scanned contract may contain a broken invisible OCR text layer. Do not
    // trust its superficially long text; re-read actual pixels at relevant places.
    if(p===1){
     const scanOps=await wait(()=>page.getOperatorList(),'PDF_OPERATORS');
     const pageImage=scanOps.fnArray.some((op,i)=>op===pdfMod.OPS.paintImageXObject&&(scanOps.argsArray[i]?.[1]||0)>=750&&(scanOps.argsArray[i]?.[2]||0)>=750);
     const title=pageRows(tc.items.filter(i=>(i.transform?.[5]||0)>viewport.height*.67));
     scannedContract=pageImage&&(/(?:\bCONTRACT\b|\bAGREEMENT\b|КОНТРАКТ|ДОГОВОР|KOHTPAKT)\s*(?:№|NO|NE|#|N[°o])/iu.test(title)||/(?:contract|договор|контракт)/iu.test(file.name)&&/\bCONTRACT\b|KOHTPAKT|КОНТРАКТ|ДОГОВОР/iu.test(title));
     if(pageImage&&!scannedContract&&txt.replace(/[^\p{L}\p{N}]+/gu,'').length<60&&doc.numPages>1&&/(?:contract|договор|контракт)/iu.test(file.name)){
      const scale=Math.min(3.6,3000/Math.max(viewport.width,viewport.height)),vp=page.getViewport({scale}),c=canvasFor(vp.width,vp.height);
      await renderPage(page,c.getContext('2d'),vp);
      const half=Math.floor(c.width*.50),leftEnd=Math.floor(c.width*.535),height=Math.floor(c.height*.40);
      const crop=async(x,w,l)=>{const a=canvasFor(w,height);a.getContext('2d').drawImage(c,x,0,w,height,0,0,w,height);return ocr(a,l);};
      const en=await crop(half,c.width-half,'eng'),ru=await crop(0,leftEnd,'rus');
      const enTitle=/\b(?:CONTRACT|AGREEMENT)\b/iu.test(en.text),ruTitle=/(?:КОНТРАКТ|ДОГОВОР)/iu.test(ru.text);
      if(enTitle||ruTitle){
       scannedContract=true;pureImageContract=true;
       if(enTitle)out.push({...en,method:'ocr',locator:'1',contractScan:true,section:'preamble',language:'en'});
       if(ruTitle)out.push({...ru,method:'ocr',locator:'1',contractScan:true,section:'preamble',language:'ru'});
       if(!enTitle){const full=await crop(0,c.width,'rus+eng');if(/(?:КОНТРАКТ|ДОГОВОР)/iu.test(full.text))out.push({...full,method:'ocr',locator:'1',contractScan:true,section:'preamble',language:'ru'});}
       // Last page usually contains details. Try it first; only OCR earlier
       // pages if no explicit buyer section was found.
       pages.splice(1,pages.length-1,...pages.slice(1).reverse());
       page.cleanup();continue;
      }
     }
     const cardHint=/(?:partner[ _-]*card|карта[ _-]*партн[её]ра|карточка[ _-]*(?:партн[её]ра|реквизитов))/iu.test(file.name);
     if(pageImage&&!scannedContract&&doc.numPages===1&&(cardHint||scanOps.fnArray.some(op=>op===pdfMod.OPS.paintImageMaskXObject))){
      const scale=Math.min(3.6,3000/Math.max(viewport.width,viewport.height)),vp=page.getViewport({scale}),c=canvasFor(vp.width,vp.height);
      await renderPage(page,c.getContext('2d'),vp);
      const r=await ocr(c,cardHint?'rus+eng':lang);out.push({...r,method:'ocr',locator:'1',partnerCard:/(?:КАРТА\s+ПАРТН[ЕЁ]РА|КАРТОЧКА\s+(?:ПАРТН[ЕЁ]РА|РЕКВИЗИТОВ)|PARTNER\s+CARD)/iu.test(r.text)});page.cleanup();continue;
     }
     if(scannedContract){
      const english=/\bCONTRACT\s*(?:NO|NUMBER|#)/i.test(splitColumns(tc.items,viewport.width).right.replace(/\s*\|\s*/g,' '));
      const scale=Math.min(3.6,3000/Math.max(viewport.width,viewport.height)),vp=page.getViewport({scale}),c=canvasFor(vp.width,vp.height);
      await renderPage(page,c.getContext('2d'),vp);
      const h=Math.floor(c.height*.40);
      const crop=async(sx,ex,l)=>{const x=Math.floor(c.width*sx),w=Math.ceil(c.width*ex)-x,part=canvasFor(w,h);part.getContext('2d').drawImage(c,x,0,w,h,0,0,w,h);return ocr(part,l);};
      if(english){const en=await crop(.50,1,'eng');out.push({...en,method:'ocr',locator:String(p),contractScan:true,section:'preamble',language:'en'});const ru=await crop(0,.50,'rus+eng');if(/(?:КОНТРАКТ|ДОГОВОР)/iu.test(ru.text))out.push({...ru,method:'ocr',locator:String(p),contractScan:true,section:'preamble',language:'ru'});}
      else{const r=await crop(0,1,lang);out.push({...r,method:'ocr',locator:String(p),contractScan:true,section:'preamble',language:null});}
      pages.splice(1,pages.length-1,...pages.slice(1).reverse());
      page.cleanup();continue;
     }
    }
    if(pureImageContract){
     if(!buyerSectionRead&&p>=Math.max(2,doc.numPages-5)){
      const scale=Math.min(3.6,3000/Math.max(viewport.width,viewport.height)),vp=page.getViewport({scale}),c=canvasFor(vp.width,vp.height);
      await renderPage(page,c.getContext('2d'),vp);
      const half=Math.floor(c.width*.50),part=canvasFor(c.width-half,c.height);
      part.getContext('2d').drawImage(c,half,0,c.width-half,c.height,0,0,c.width-half,c.height);
      const en=await ocr(part,'eng');
      const lines=en.text.split(/\r?\n/),start=lines.findIndex(v=>/^\s*\d+(?:\.\d+)*\.?\s+(?:BUYER|CUSTOMER)\s*[:：]\s*$/iu.test(v));
      if(start>=0){const after=lines.slice(start),end=after.findIndex((v,i)=>i>0&&/^\s*\d+(?:\.\d+)*\.?\s+SIGNATURES\b/iu.test(v));const buyer=after.slice(0,end<0?undefined:end).join('\n');if(/TIN|INN|Registration|Address|Republic/i.test(buyer)&&/Bank|SWIFT|Account/i.test(buyer)){out.push({text:buyer,method:'ocr',locator:String(p),side:'buyer',contractScan:true,section:'buyer-stacked',language:'en'});buyerSectionRead=true;}}
      if(buyerSectionRead){
       const left=canvasFor(Math.floor(c.width*.50),c.height);left.getContext('2d').drawImage(c,0,0,left.width,c.height,0,0,left.width,c.height);
       const ru=await ocr(left,'rus+eng'),ls=ru.text.split(/\r?\n/),a=ls.findIndex(v=>/^\s*\d+(?:\.\d+)*\.?\s+ПОКУПАТЕЛЬ\s*[:：.]?\s*$/iu.test(v));
       if(a>=0){const after=ls.slice(a),z=after.findIndex((v,i)=>i>0&&/^\s*\d+(?:\.\d+)*\.?\s+ПОДПИСИ\b/iu.test(v));const txt=after.slice(0,z<0?undefined:z).join('\n');if(/ИНН|ОГРН|Юридический адрес/iu.test(txt))out.push({text:txt,method:'ocr',locator:String(p),side:'buyer',contractScan:true,section:'buyer-stacked',language:'ru'});}
      }
      if(!buyerSectionRead){
       // A two-by-two bilingual party table may have no native text or
       // numbered section. Try visually separated quarters and independently
       // require an explicit buyer heading before using the crop.
       for(const region of [[.72,1,'eng'],[.25,.5,'rus']]){
        const sx=Math.floor(c.width*region[0]),ex=Math.floor(c.width*region[1]),piece=canvasFor(ex-sx,c.height);
        piece.getContext('2d').drawImage(c,sx,0,ex-sx,c.height,0,0,ex-sx,c.height);
        const z=await ocr(piece,region[2]),ls=z.text.split(/\r?\n/),a=ls.findIndex(v=>/^[\s"'«»“”]*(?:BUYER|ПОКУПАТЕЛЬ)\s*["'«»“”:]?\s*$/iu.test(v.trim()));
        if(a>=0&&/TIN|ИНН|SWIFT|Account|Сч[её]т/iu.test(ls.slice(a).join(' '))){out.push({text:ls.slice(a).join('\n'),method:'ocr',locator:String(p),side:'buyer',contractScan:true,section:'party-details',language:region[2]==='eng'?'en':'ru'});buyerSectionRead=true;break;}
       }
      }
     }
     page.cleanup();continue;
    }
    if(scannedContract){
     if(buyerSectionRead){page.cleanup();continue;}
     // An explicit buyer/supplier heading on the same row identifies a real
     // party details column. Crop only its own column, never the seller's.
     const labels=tc.items.filter(i=>i.str?.trim()&&i.transform?.length).map(i=>({s:i.str,x:i.transform[4],y:i.transform[5],w:i.width||0}));
     const roleOf=v=>/^[\s"'«»“”’.<>]*(?:BUYER|ПОКУПАТЕЛЬ|CUSTOMER|XARIDOR|买方|المشتري)(?:[\s"'«»“”’:：|I<>]*$)/iu.test(v)?'buyer':/^[\s"'«»“”’.<>]*(?:SUPPLIER|SELLER|ПОСТАВЩИК|ПРОДАВЕЦ|YETKAZIB BERUVCHI|卖方|البائع|المورد)(?:[\s"'«»“”’:：|I<>]*$)/iu.test(v)?'seller':null;
     const headings=labels.filter(v=>roleOf(v.s)).map(v=>({...v,role:roleOf(v.s)}));
     const paired=headings.filter(v=>v.role==='buyer'&&headings.some(z=>z.role==='seller'&&Math.abs(z.y-v.y)<viewport.height*.035&&Math.abs(z.x-v.x)>viewport.width*.12)&&v.y>viewport.height*.25);
     if(paired.length){
      const english=paired.filter(v=>/BUYER|CUSTOMER/i.test(v.s)),picks=english.length?english:paired;
      const scale=Math.min(3.6,3000/Math.max(viewport.width,viewport.height)),vp=page.getViewport({scale}),c=canvasFor(vp.width,vp.height);
      await renderPage(page,c.getContext('2d'),vp);
      for(const heading of picks){
       const next=headings.filter(v=>v.x>heading.x+viewport.width*.12&&Math.abs(v.y-heading.y)<viewport.height*.035).sort((a,b)=>a.x-b.x)[0];
       const sx=Math.max(0,Math.floor((heading.x/viewport.width-.012)*c.width)),ex=next?Math.floor((next.x/viewport.width-.012)*c.width):c.width;
       const sy=Math.max(0,Math.floor((1-heading.y/viewport.height-.023)*c.height)),ey=Math.min(c.height,Math.floor(c.height*.87));
       if(ex-sx<100||ey-sy<120)continue;
       const part=canvasFor(ex-sx,ey-sy);part.getContext('2d').drawImage(c,sx,sy,ex-sx,ey-sy,0,0,ex-sx,ey-sy);
       const r=await ocr(part,/BUYER|CUSTOMER/i.test(heading.s)?'eng':lang);
       // OCR must independently recover the buyer heading; if not, do not infer fields from this crop.
       if(r.text.split(/\r?\n/).slice(0,5).some(v=>roleOf(v.trim())==='buyer')){out.push({...r,method:'ocr',locator:String(p),side:'buyer',contractScan:true,section:'party-details',language:/BUYER|CUSTOMER/i.test(heading.s)?'en':null});buyerSectionRead=true;}
      }
     }
     if(!buyerSectionRead&&p>=Math.max(2,doc.numPages-4)){
      const scale=Math.min(3.6,3000/Math.max(viewport.width,viewport.height)),vp=page.getViewport({scale}),c=canvasFor(vp.width,vp.height);
      await renderPage(page,c.getContext('2d'),vp);
      for(const [a,b,l] of [[.73,1,'eng'],[.25,.50,'rus+eng']]){
       const sx=Math.floor(c.width*a),ex=Math.floor(c.width*b),sy=Math.floor(c.height*.28),part=canvasFor(ex-sx,c.height-sy);
       part.getContext('2d').drawImage(c,sx,sy,ex-sx,c.height-sy,0,0,ex-sx,c.height-sy);
       const z=await ocr(part,l),ls=z.text.split(/\r?\n/),start=ls.findIndex(v=>roleOf(v.trim())==='buyer');
       if(start>=0&&/TIN|ИНН|SWIFT|Account|Сч[её]т/iu.test(ls.slice(start).join(' '))){out.push({...z,text:ls.slice(start).join('\n'),method:'ocr',locator:String(p),side:'buyer',contractScan:true,section:'party-details',language:l==='eng'?'en':'ru'});buyerSectionRead=true;break;}
      }
     }
     page.cleanup();continue;
    }
    if(txt.replace(/[^\p{L}\p{N}]+/gu,'').length>=60){
     const sides=splitColumns(tc.items,viewport.width);if(/(?:КОНТРАКТ|ДОГОВОР)\s*№/iu.test(sides.left)&&/CONTRACT\s*(?:NO|NUMBER|#)/iu.test(sides.right))bilingualContract=true;
     if(bilingualContract){for(const v of Object.values(sides))if(v.length>35)out.push({text:limited(v),method:'text',locator:String(p)});}
     else if(/покупатель|buyer|المشتري|买方|xaridor/i.test(txt)&&/поставщик|продавец|seller|supplier|البائع|المورد|卖方|yetkazib beruvchi/i.test(txt)){
      const cols=splitColumns(tc.items,viewport.width);
      const classify=v=>/покупатель|buyer|المشتري|买方|xaridor/i.test(v)&&!/поставщик|seller|supplier/i.test(v)?'buyer':/поставщик|seller|supplier/i.test(v)&&!/покупатель|buyer|المشتري|买方|xaridor/i.test(v)?'seller':null;
      if(classify(cols.left)&&classify(cols.right)&&classify(cols.left)!==classify(cols.right)){
        for(const v of Object.values(cols))if(v.length>35)out.push({text:limited(v),method:'text',locator:String(p),side:classify(v)});
      }else out.push({text:limited(txt),method:'text',locator:String(p)});
     }else out.push({text:limited(txt),method:'text',locator:String(p)});
    }else{
     const scale=Math.min(3,2400/Math.max(viewport.width,viewport.height)),vp=page.getViewport({scale}),c=canvasFor(vp.width,vp.height),ctx=c.getContext('2d');
     await renderPage(page,ctx,vp);
     const r=await ocr(c);out.push({...r,method:'ocr',locator:String(p)});
     if(/покупатель|buyer|المشتري|买方|xaridor/i.test(r.text)&&/поставщик|продавец|seller|supplier|البائع|المورد|卖方|yetkazib beruvchi/i.test(r.text)){
       for(let half=0;half<2;half++){const w=Math.floor(c.width/2),part=canvasFor(w,c.height);part.getContext('2d').drawImage(c,half*w,0,w,c.height,0,0,w,c.height);const z=await ocr(part);out.push({...z,method:'ocr',locator:String(p),side:/покупатель|buyer|المشتري|买方|xaridor/i.test(z.text)&&!/поставщик|seller|supplier/i.test(z.text)?'buyer':/поставщик|seller|supplier/i.test(z.text)&&!/покупатель|buyer|المشتري|买方|xaridor/i.test(z.text)?'seller':half?'right':'left'});}
     }
    }
    page.cleanup();
   }
   return out;
  }finally{await boundedCleanup(()=>doc?doc.destroy():task.destroy());}
 }
 try{
  for(const file of chosen){
   if(stop())throw Error('CANCELLED');currentName=file.name;progress({name:file.name,phase:'reading',percent:0});
   if(!file.size||file.size>MAX_FILE){failures.push({name:file.name,code:'FILE_SIZE'});continue;}
   const ext=file.name.split('.').pop().toLowerCase();
   try{
    let segments;if(ext==='pdf')segments=await pdf(file);else if(ext==='docx')segments=await readDocx(file,wait);else if(ext==='xlsx')segments=await readXlsx(file,wait);else if(['png','jpg','jpeg','webp','bmp'].includes(ext))segments=await image(file);else throw Error('UNSUPPORTED_TYPE');
    if(!segments.some(s=>s.text&&s.text.trim()))throw Error('NO_READABLE_TEXT');
    sources.push({name:file.name,segments});progress({name:file.name,phase:'file-done',percent:100});
   }catch(e){if(stop())throw e;failures.push({name:file.name,code:String(e?.message||'READ_FAILED').slice(0,80)});}
  }
  const result=role==='agent'?(await wait(()=>import('./agent-document-core.js?v=18746b6d8ef46ebb'),'EXTRACTOR_MODULE',READ_TIMEOUTS.module)).extractAgentFields(sources):extractClientFields(sources);
  return {...result,failures,readCount:sources.length,selectedCount:chosen.length};
 }finally{closed=true;await disposeWorker();if(stop())progress({phase:'cancelled'});}
}
