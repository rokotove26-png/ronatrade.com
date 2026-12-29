import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {boundedOperation} from '../portal-src/ecosystem-v2/assets/document-read-watchdog.js';
import {makeAgentRegister} from '../portal-src/ecosystem-v2/assets/agent-register-ui.js';
const dir=new URL('../portal-src/ecosystem-v2/assets/',import.meta.url),read=n=>readFileSync(new URL(n,dir),'utf8');
const data=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const pending=()=>new Promise(()=>{});
let nonce=0;
async function reader(role,stub){
 // Execute the actual reader code with in-memory stand-ins for the browser vendors,
 // not a reimplementation of its control flow. Only clocks and vendor imports vary.
 const original=read(`${role}-document-reader.js`),helper=data(`export {boundedOperation,boundedCleanup} from ${JSON.stringify(new URL('document-read-watchdog.js',dir).href)};export const READ_TIMEOUTS={module:35,fileBytes:35,pdf:30,ocrInit:30,ocrPage:30,cleanup:30};`),vendor=data('export function createWorker(...args){return globalThis.__ocrFixture.createWorker(...args)};'),pdf=data('export const GlobalWorkerOptions={};export function getDocument(...args){return globalThis.__ocrFixture.getDocument(...args)};');
 let source=original.replace(/from '\.\/([^']+)'/g,(_,n)=>`from ${JSON.stringify(n.startsWith('document-read-watchdog.js')?helper:new URL(n,dir).href)}`)
 .replace(/import\('\.\/(agent-document-core\.js[^']*)'\)/g,(_,n)=>`import(${JSON.stringify(new URL(n,dir).href)})`)
 .replace("const BASE=new URL('./ocr/',import.meta.url).href;","const BASE='https://local.invalid/ocr/';")
 .replace("import(BASE+'tesseract.esm.min.js')",`import(${JSON.stringify(vendor)})`).replace("import(BASE+'pdf.min.mjs')",`import(${JSON.stringify(pdf)})`);
 globalThis.__ocrFixture=stub;
 globalThis.createImageBitmap=async()=>({width:100,height:100,close(){}});
 globalThis.document={createElement(){return {width:0,height:0,getContext(){return {fillRect(){},drawImage(){}}}}}};
 return (await import(data(source+'\n// '+ ++nonce))).readClientDocuments;
}
function cleanup(){delete globalThis.__ocrFixture;delete globalThis.createImageBitmap;delete globalThis.document;delete globalThis.window;}
const png={name:'synthetic.png',size:1},pdfFile={name:'synthetic.pdf',size:4,arrayBuffer:async()=>new ArrayBuffer(4)};
test('watchdog resolves ordinary work, settles hung work, promptly cancels and cleans late values',async()=>{
 assert.equal(await boundedOperation(()=>Promise.resolve('ok'),{timeoutMs:20}),'ok');
 let stopped=0,late=0;await assert.rejects(boundedOperation(()=>sleep(20).then(()=>1),{timeoutMs:5,code:'READ_TIMEOUT_TEST',onStop:()=>stopped++,onLateValue:()=>late++}),/READ_TIMEOUT_TEST/);await sleep(25);assert.equal(stopped,1);assert.equal(late,1);
 const c=new AbortController();let started=0;const p=boundedOperation(()=>{started++;return pending()},{signal:c.signal,timeoutMs:1000,onStop:()=>stopped++});c.abort();await assert.rejects(p,/CANCELLED/);assert.equal(started,1);assert.equal(stopped,2);
 const q=new AbortController();q.abort();await assert.rejects(boundedOperation(()=>{started++;return pending()},{signal:q.signal,timeoutMs:1000}),/CANCELLED/);assert.equal(started,1);
});
test('both actual readers handle Tesseract language/init errorHandler even while createWorker never settles',async()=>{
 try{for(const role of ['client','agent']){
  const run=await reader(role,{createWorker(lang,oem,opts){assert.equal(lang,'rus+eng');assert.equal(opts.cacheMethod,'write');assert.match(opts.cachePath,/tesseract-6\.0\.1/);queueMicrotask(()=>opts.errorHandler('language loading failed'));return pending()}});
  const r=await run([png],{lang:'rus+eng',role});assert.equal(r.readCount,0);assert.equal(r.failures[0].code,'OCR_ENGINE_FAILURE');assert.deepEqual(r.fields,{});
 }}finally{cleanup()}
});
test('late worker initialization is terminated; hung recognize terminates and returns honest failure',async()=>{
 let disposed=0;try{
 const run=await reader('agent',{createWorker(){return sleep(65).then(()=>({terminate(){disposed++},recognize(){return pending()}}))}});
 const x=await run([png],{role:'agent'});assert.equal(x.failures[0].code,'READ_TIMEOUT_OCR_INIT');assert.equal(x.readCount,0);await sleep(80);assert.equal(disposed,1);
 const run2=await reader('client',{createWorker(){return Promise.resolve({terminate(){disposed++},recognize(){return pending()}})}});const y=await run2([png]);assert.equal(y.failures[0].code,'READ_TIMEOUT_OCR_PAGE');assert.equal(y.readCount,0);assert.equal(disposed,2);
 }finally{cleanup()}
});
test('PDF load timeout destroys loading task and cancels without extracting nonexistent fields',async()=>{
 let destroyed=0;try{for(const role of ['client','agent']){
 const run=await reader(role,{getDocument(){return {promise:pending(),destroy(){destroyed++}}}});const r=await run([pdfFile],{role});assert.equal(r.failures[0].code,'READ_TIMEOUT_PDF_OPEN');assert.equal(r.readCount,0);assert.deepEqual(r.fields,{});
 }assert.equal(destroyed,2);}finally{cleanup()}
});
test('AbortSignal breaks stuck OCR recognition and worker is released',async()=>{
 let disposed=0,started=false;try{const run=await reader('agent',{createWorker(){return Promise.resolve({terminate(){disposed++},recognize(){started=true;return pending()}})}}),c=new AbortController();const p=run([png],{role:'agent',signal:c.signal});for(let i=0;i<20&&!started;i++)await sleep(1);assert.equal(started,true);c.abort();await assert.rejects(p,/CANCELLED/);assert.equal(disposed,1);}finally{cleanup()}
});
test('successful local OCR still extracts its actual source and reports no false failure',async()=>{
 try{const run=await reader('agent',{createWorker(){return Promise.resolve({terminate(){},recognize(){return Promise.resolve({data:{text:'AGENT: Test Company\nTIN: 123456789',confidence:90}})}})}});const r=await run([png],{role:'agent'});assert.equal(r.readCount,1);assert.deepEqual(r.failures,[]);}finally{cleanup()}
});
test('agent UI local fallback clears busy after a timed-out run, rejects stale completion after new file, and can retry',async()=>{
 const calls=[];let renders=0;globalThis.document={querySelector(){return null}};globalThis.window={RONA_AGENT_READ(files,opts){return new Promise((resolve,reject)=>calls.push({files,opts,resolve,reject}));}};
 const ui=makeAgentRegister({read:async()=>({data:{agents:[]}}),render(){renders++},companies:()=>[],open(){},back(){},esc:String,t:s=>s,pwText:s=>s});
 const click=d=>ui.event({type:'click',target:{closest(){return{dataset:d}}},preventDefault(){}});
 const file=(name)=>ui.event({type:'change',target:{closest(){return null},matches:q=>q==='[data-ar-file]',files:[{name,size:1,lastModified:1}]} });
 try{await ui.load();click({ar:'new'});click({arWay:'docs'});file('a.png');click({ar:'ocr-cancel'});click({ar:'ocr-local'});assert.equal(calls.length,1);file('b.png');click({ar:'ocr-cancel'});click({ar:'ocr-local'});assert.equal(calls.length,2);assert.equal(calls[0].opts.signal.aborted,true);
 calls[0].resolve({fields:{name:{v:'STALE NAME'}},failures:[]});calls[1].resolve({fields:{},failures:[{code:'READ_TIMEOUT_OCR_INIT'}]});await sleep(0);const h=ui.form();assert.doesNotMatch(h,/STALE NAME/);assert.match(h,/Модуль чтения не ответил вовремя/);assert.doesNotMatch(h,/data-ar="ocr" disabled/);assert.ok(renders>0);
 click({ar:'ocr-local'});assert.equal(calls.length,3);calls[2].reject(Error('READ_TIMEOUT_READER_MODULE'));await sleep(0);assert.doesNotMatch(ui.form(),/data-ar="ocr" disabled/);
 }finally{cleanup()}
});
test('published stage includes new helper and both readers use guarded PDF/OCR operations',()=>{
 const script=readFileSync(new URL('../scripts/build-ecosystem-v2-stage.mjs',import.meta.url),'utf8');assert.match(script,/runtime=.*'document-read-watchdog\.js'/);
 for(const role of ['client','agent']){const s=read(`${role}-document-reader.js`);assert.match(s,/document-read-watchdog\.js\?v=/);assert.match(s,/errorHandler:reportEngineError/);assert.match(s,/boundedCleanup\(\(\)=>doc\?doc\.destroy\(\):task\.destroy\(\)\)/);assert.doesNotMatch(s,/await (?:task\.promise|page\.render|w\.recognize|worker\.terminate|doc\.destroy)/);}
});
