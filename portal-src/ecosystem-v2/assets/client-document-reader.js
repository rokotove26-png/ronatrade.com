/* Lazy, browser-local document reading. The selected files never leave this browser.
   Self-hosted pinned PDF/OCR/ZIP assets; no external model or fetch of private bytes. */
import {extractClientFields} from './client-document-core.js?v=c092766cad8ae15b';
const BASE=new URL('./ocr/',import.meta.url).href;
const MAX_FILE=40*1024*1024,MAX_FILES=20,MAX_XML=6*1024*1024,MAX_PDF_PAGES=30;
let pdfMod,zipMod,ocrMod;
const textNode=(n)=>n?.textContent||'';
const parseXML=u=>{const doc=new DOMParser().parseFromString(new TextDecoder().decode(u),'application/xml');if(doc.querySelector('parsererror'))throw Error('INVALID_XML');return doc;};
const ns=(n,local)=>[...n.getElementsByTagNameNS('*',local)];
function limited(s,n=200000){return String(s||'').slice(0,n);}
async function zipRead(file){
 const bytes=new Uint8Array(await file.arrayBuffer());zipMod??=await import(BASE+'fflate.mjs');
 return zipMod.unzipSync(bytes,{filter:f=>/^(word\/document\.xml|word\/header\d+\.xml|word\/footer\d+\.xml|xl\/sharedStrings\.xml|xl\/worksheets\/sheet\d+\.xml)$/.test(f.name)&&f.originalSize<=MAX_XML});
}
async function readDocx(file){
 const zip=await zipRead(file),out=[];
 for(const [name,bytes] of Object.entries(zip)){
  if(!name.startsWith('word/'))continue;const d=parseXML(bytes);
  const rows=ns(d,'tr').map(r=>ns(r,'tc').map(c=>ns(c,'p').map(p=>ns(p,'t').map(textNode).join('')).join(' ')).join(' | '));
  const paras=ns(d,'p').filter(p=>{let q=p.parentElement;while(q&&q.localName!=='body'){if(q.localName==='tc')return false;q=q.parentElement}return true}).map(p=>ns(p,'t').map(textNode).join(''));
  out.push({text:limited([...rows,...paras].join('\n')),method:'structured',locator:name==='word/document.xml'?'DOCX':'DOCX '+name.split('/').pop()});
 }return out;
}

async function readXlsx(file){
 const zip=await zipRead(file),out=[],shared=zip['xl/sharedStrings.xml']?ns(parseXML(zip['xl/sharedStrings.xml']),'si').map(x=>ns(x,'t').map(textNode).join('')):[];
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
export async function readClientDocuments(files,{progress=()=>{},lang='eng+rus+uzb+ara+chi_sim',signal}={}){
 const chosen=Array.from(files||[]).slice(0,MAX_FILES),sources=[],failures=[];
 if(files?.length>MAX_FILES)failures.push({name:'',code:'FILE_LIMIT'});
 let worker=null,workerInit=null,currentName='';
 const stop=()=>signal?.aborted;
 async function getWorker(){
  if(worker)return worker;if(workerInit)return workerInit;
  progress({name:currentName,phase:'loading-ocr',percent:0});
  ocrMod??=await import(BASE+'tesseract.esm.min.js');
  const createWorker=ocrMod.createWorker||ocrMod.default?.createWorker;
  if(!createWorker)throw Error('OCR_ENGINE_UNAVAILABLE');
  workerInit=createWorker(lang,1,{workerPath:BASE+'worker.min.js',corePath:BASE+'core',langPath:BASE+'lang',workerBlobURL:false,cacheMethod:'none',logger:m=>progress({name:currentName,phase:m.status||'recognizing',percent:Math.round((m.progress||0)*100)})});
  worker=await workerInit;return worker;
 }
 async function ocr(canvas){
  if(stop())throw Error('CANCELLED');const w=await getWorker();
  const r=await w.recognize(canvas);
  if(stop())throw Error('CANCELLED');
  return {text:limited(r.data?.text||''),confidence:r.data?.confidence};
 }
 async function image(file){
  const bitmap=await createImageBitmap(file),scale=Math.min(1,2300/Math.max(bitmap.width,bitmap.height));
  if(!bitmap.width||!bitmap.height)throw Error('EMPTY_IMAGE');
  const c=canvasFor(bitmap.width*scale,bitmap.height*scale);c.getContext('2d').fillStyle='#fff';c.getContext('2d').fillRect(0,0,c.width,c.height);c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);bitmap.close();
  const r=await ocr(c);return [{...r,method:'ocr',locator:'1'}];
 }
 async function pdf(file){
  pdfMod??=await import(BASE+'pdf.min.mjs');
  pdfMod.GlobalWorkerOptions.workerSrc=BASE+'pdf.worker.min.mjs';
  const task=pdfMod.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,cMapUrl:BASE+'cmaps/',cMapPacked:true,standardFontDataUrl:BASE+'standard_fonts/',useSystemFonts:true,stopAtErrors:false});
  const doc=await task.promise,out=[];let bilingualContract=false;
  try{
   if(doc.numPages>MAX_PDF_PAGES)failures.push({name:file.name,code:'PAGE_LIMIT'});
   const pages=doc.numPages<=MAX_PDF_PAGES?Array.from({length:doc.numPages},(_,i)=>i+1):[...Array.from({length:MAX_PDF_PAGES-4},(_,i)=>i+1),...Array.from({length:4},(_,i)=>doc.numPages-3+i)];
   for(const p of pages){
    if(stop())throw Error('CANCELLED');progress({name:file.name,phase:'pdf-page',percent:Math.round((p-1)/doc.numPages*100)});
    const page=await doc.getPage(p),viewport=page.getViewport({scale:1}),tc=await page.getTextContent(),txt=pageRows(tc.items);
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
     await page.render({canvasContext:ctx,viewport:vp}).promise;
     const r=await ocr(c);out.push({...r,method:'ocr',locator:String(p)});
     if(/покупатель|buyer|المشتري|买方|xaridor/i.test(r.text)&&/поставщик|продавец|seller|supplier|البائع|المورد|卖方|yetkazib beruvchi/i.test(r.text)){
       for(let half=0;half<2;half++){const w=Math.floor(c.width/2),part=canvasFor(w,c.height);part.getContext('2d').drawImage(c,half*w,0,w,c.height,0,0,w,c.height);const z=await ocr(part);out.push({...z,method:'ocr',locator:String(p),side:/покупатель|buyer|المشتري|买方|xaridor/i.test(z.text)&&!/поставщик|seller|supplier/i.test(z.text)?'buyer':/поставщик|seller|supplier/i.test(z.text)&&!/покупатель|buyer|المشتري|买方|xaridor/i.test(z.text)?'seller':half?'right':'left'});}
     }
    }
    page.cleanup();
   }
   return out;
  }finally{await doc.destroy();}
 }
 try{
  for(const file of chosen){
   if(stop())throw Error('CANCELLED');currentName=file.name;progress({name:file.name,phase:'reading',percent:0});
   if(!file.size||file.size>MAX_FILE){failures.push({name:file.name,code:'FILE_SIZE'});continue;}
   const ext=file.name.split('.').pop().toLowerCase();
   try{
    let segments;if(ext==='pdf')segments=await pdf(file);else if(ext==='docx')segments=await readDocx(file);else if(ext==='xlsx')segments=await readXlsx(file);else if(['png','jpg','jpeg','webp','bmp'].includes(ext))segments=await image(file);else throw Error('UNSUPPORTED_TYPE');
    if(!segments.some(s=>s.text&&s.text.trim()))throw Error('NO_READABLE_TEXT');
    sources.push({name:file.name,segments});progress({name:file.name,phase:'file-done',percent:100});
   }catch(e){if(stop())throw e;failures.push({name:file.name,code:String(e?.message||'READ_FAILED').slice(0,80)});}
  }
  const result=extractClientFields(sources);
  return {...result,failures,readCount:sources.length,selectedCount:chosen.length};
 }finally{if(worker)await worker.terminate().catch(()=>{});if(stop())progress({phase:'cancelled'});}
}
