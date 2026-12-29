import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {makeAgentRegister} from '../portal-src/ecosystem-v2/assets/agent-register-ui.js';
const ID='33333333-3333-4333-8333-333333333333',name='synthetic.pdf';
const file={name,size:8,lastModified:1,arrayBuffer:async()=>new TextEncoder().encode('%PDF-1.7').buffer};
const c=(v)=>({v,from:name,locator:'Стр. 1',sure:true,method:'ai'});
const result={fields:{name:c('Synthetic Person'),country:c('Test Country'),phone:c('987654321')},conflicts:{},contractNumber:c('SYNTH-01'),contractNumberConflict:false,kit:[],failures:[],partyKind:'INDIVIDUAL'};
const r=(status,extra={})=>new Response(JSON.stringify({ok:true,data:{requestId:ID,status,...extra}}),{status:200});
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(pred){for(let i=0;i<100;i++){if(pred())return;await delay(2)}throw Error('timed out waiting for fixture state')}
function fixture(){
 const status={textContent:''};globalThis.document={querySelector(q){return q==='[data-ar-notice]'?status:null}};
 const events=[];let local=0;globalThis.window={RONA_ECOSYSTEM_SECTIONS:{I:{people:''}},RONA_AGENT_READ(_files,opts){if(opts.fastTextOnly)return Promise.resolve({fields:{},conflicts:{},failures:[]});local++;return Promise.resolve({fields:{name:{v:'Local Person'}},conflicts:{},failures:[]})}};
 const ui=makeAgentRegister({read:async()=>({data:{agents:[]}}),render(){},companies:()=>[],open(){},back(){},esc:String,t:s=>s,pwText:s=>s});
 const click=d=>ui.event({type:'click',target:{closest(){return{dataset:d}}},preventDefault(){}});
 const select=f=>ui.event({type:'change',target:{closest(){return null},matches:q=>q==='[data-ar-file]',files:[f]}});
 const manual=(key,value)=>ui.event({type:'input',target:{name:key,value,type:'text',closest:q=>q==='#agent-card-create'?{}:null,matches:()=>false}});
 return {ui,click,select,manual,status,events,get local(){return local}};
}
test('automatic protected read: pending hides duplicate controls; reconnects to same request; COMPLETE fills current form only',async()=>{
 const oldFetch=globalThis.fetch,oldCrypto=globalThis.crypto,oldTimeout=globalThis.setTimeout;
 Object.defineProperty(globalThis,'crypto',{value:webcrypto,configurable:true});
 globalThis.setTimeout=(fn,ms,...a)=>oldTimeout(fn,ms===5000?1:ms,...a);
 const f=fixture();let calls=[],poll=0,release,hold=new Promise(resolve=>{release=resolve});
 globalThis.fetch=async(path,opts)=>{calls.push({path,method:opts.method});if(path.endsWith('/chunk'))return r('UPLOADING');if(path.endsWith('/finalize'))return r('PENDING');if(path.endsWith('/cancel'))return r('CANCELLED');if(opts.method==='GET'){
  poll++;if(poll===1)throw Error('temporary network failure');if(poll===2)return r('PROCESSING');await hold;return r('COMPLETE',{result});
 }return r('UPLOADING')};
 try{
  await f.ui.load();f.click({ar:'new'});f.click({arWay:'docs'});f.select(file);
  await until(()=>f.status.textContent.includes('очереди')||poll>0);
  let html=f.ui.form();assert.match(html,/data-ar="ocr-cancel"/);assert.doesNotMatch(html,/data-ar="ocr"|data-ar="ocr-local"|data-ar-ocr-lang/);
  f.manual('phone','manual-phone');await until(()=>poll>=3);release();
  await until(()=>f.ui.form().includes('Synthetic Person'));
  html=f.ui.form();assert.match(html,/Synthetic Person/);assert.match(html,/Test Country/);assert.match(html,/SYNTH-01/);assert.match(html,/manual-phone/);assert.doesNotMatch(html,/987654321/);
  assert.match(html,/Заполнено автоматически: 3/);assert.doesNotMatch(html,/data-ar="ocr"|data-ar="ocr-local"|data-ar="ocr-cancel"|data-ar-ocr-lang/);
  assert.equal(calls.filter(x=>x.method==='POST'&&x.path.endsWith('/document-ai')).length,1);assert.equal(calls.some(x=>x.path.endsWith('/cancel')),false);
 }finally{globalThis.fetch=oldFetch;globalThis.setTimeout=oldTimeout;Object.defineProperty(globalThis,'crypto',{value:oldCrypto,configurable:true});delete globalThis.window;delete globalThis.document}
});
test('fallback and retry appear only for actual failure; fallback success hides both',async()=>{
 const oldFetch=globalThis.fetch,oldCrypto=globalThis.crypto;Object.defineProperty(globalThis,'crypto',{value:webcrypto,configurable:true});
 const f=fixture();globalThis.fetch=async path=>path.endsWith('/finalize')?r('FAILED',{result:{error:'AI_UNREADABLE'}}):r('UPLOADING');
 try{
  await f.ui.load();f.click({ar:'new'});f.click({arWay:'docs'});
  assert.doesNotMatch(f.ui.form(),/data-ar="ocr"|data-ar="ocr-local"|data-ar-ocr-lang/);
  f.select(file);await until(()=>f.ui.form().includes('data-ar="ocr-local"'));
  assert.match(f.ui.form(),/data-ar="ocr"/);assert.match(f.ui.form(),/data-ar-ocr-lang/);assert.doesNotMatch(f.ui.form(),/data-ar="ocr-cancel"/);
  f.click({ar:'ocr-local'});await until(()=>f.ui.form().includes('Local Person'));
  assert.equal(f.local,1);assert.doesNotMatch(f.ui.form(),/data-ar="ocr"|data-ar="ocr-local"|data-ar-ocr-lang/);
 }finally{globalThis.fetch=oldFetch;Object.defineProperty(globalThis,'crypto',{value:oldCrypto,configurable:true});delete globalThis.window;delete globalThis.document}
});
test('ordinary navigation retains exact agent draft and ongoing job, never applies result to another profile',async()=>{
 const oldFetch=globalThis.fetch,oldCrypto=globalThis.crypto,oldTimeout=globalThis.setTimeout;
 Object.defineProperty(globalThis,'crypto',{value:webcrypto,configurable:true});
 globalThis.setTimeout=(fn,ms,...a)=>oldTimeout(fn,ms===5000?1:ms,...a);
 const f=fixture();let calls=[],release,hold=new Promise(resolve=>{release=resolve}),poll=0;
 globalThis.fetch=async(path,opts)=>{calls.push({path,method:opts.method});if(path.endsWith('/chunk'))return r('UPLOADING');if(path.endsWith('/finalize'))return r('PENDING');if(path.endsWith('/cancel'))return r('CANCELLED');if(opts.method==='GET'){poll++;await hold;return r('COMPLETE',{result});}return r('UPLOADING')};
 try{
  await f.ui.load();f.click({ar:'new'});f.click({arWay:'docs'});f.select(file);
  await until(()=>poll>0);f.manual('phone','manual-phone');f.click({ar:'back'});
  assert.match(f.ui.controls(),/Продолжить черновик агента/);assert.doesNotMatch(f.ui.form(),/manual-phone|Synthetic Person/);
  f.click({arCard:'unrelated'});release();await delay(15);
  assert.doesNotMatch(f.ui.form(),/Synthetic Person/);
  f.click({ar:'new'});await until(()=>f.ui.form().includes('Synthetic Person'));
  assert.match(f.ui.form(),/manual-phone/);assert.match(f.ui.form(),/SYNTH-01/);
  assert.equal(calls.filter(x=>x.method==='POST'&&x.path.endsWith('/document-ai')).length,1);assert.equal(calls.some(x=>x.path.endsWith('/cancel')),false);
 }finally{release();await delay(5);globalThis.fetch=oldFetch;globalThis.setTimeout=oldTimeout;Object.defineProperty(globalThis,'crypto',{value:oldCrypto,configurable:true});delete globalThis.window;delete globalThis.document}
});
test('explicit cancellation deletes only the current pending queue and never fills the discarded result',async()=>{
 const oldFetch=globalThis.fetch,oldCrypto=globalThis.crypto,oldTimeout=globalThis.setTimeout;Object.defineProperty(globalThis,'crypto',{value:webcrypto,configurable:true});
 globalThis.setTimeout=(fn,ms,...a)=>oldTimeout(fn,ms===5000?1:ms,...a);
 const f=fixture();let calls=[],poll=0;
 globalThis.fetch=async(path,opts)=>{calls.push({path,method:opts.method});if(path.endsWith('/chunk'))return r('UPLOADING');if(path.endsWith('/finalize'))return r('PENDING');if(path.endsWith('/cancel'))return r('CANCELLED');if(opts.method==='GET'){poll++;return r('PROCESSING')}return r('UPLOADING')};
 try{
  await f.ui.load();f.click({ar:'new'});f.click({arWay:'docs'});f.select(file);
  await until(()=>poll>0);f.manual('phone','manual-phone');f.click({ar:'ocr-cancel'});
  await until(()=>calls.some(x=>x.path.endsWith('/'+ID+'/cancel')));
  const html=f.ui.form();assert.match(html,/manual-phone/);assert.doesNotMatch(html,/Synthetic Person|data-ar="ocr-cancel"/);assert.equal(calls.filter(x=>x.path.endsWith('/'+ID+'/cancel')).length,1);
 }finally{globalThis.fetch=oldFetch;globalThis.setTimeout=oldTimeout;Object.defineProperty(globalThis,'crypto',{value:oldCrypto,configurable:true});delete globalThis.window;delete globalThis.document}
});
test('client uses the same conditional state, language selection no longer starts the local reader',()=>{
 const s=readFileSync(new URL('../portal-src/ecosystem-v2/assets/admin-clients.js',import.meta.url),'utf8');
 assert.match(s,/readUiState==='failed'\?key\('ocr-retry'/);
 assert.match(s,/readControl\?key\('ocr-cancel'/);
 assert.match(s,/readUiState='pending'/);
 assert.match(s,/suspendedClient=\{mode,selected,draft,way,selectedFiles,readControl,readJob/);assert.match(s,/readJob!==job\|\|readControl!==job.controller/);assert.match(s,/if\(discard\|\|!suspendClientDraft\(\)\)resetReading\(\)/);assert.doesNotMatch(s,/sessionStorage\.setItem|localStorage\.setItem/);
 assert.match(s,/if\(readUiState==='failed'\)void startDocumentRead\(true\)/);
 assert.match(s,/ocrLang=e\.target\.value;\}else if\(e\.target\.matches\('\[data-contract-number-choice\]'/);
});
