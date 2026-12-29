import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {webcrypto} from 'node:crypto';
import {validateAiResult,eligibleTextPreviewFiles} from '../portal-src/ecosystem-v2/assets/document-ai-reader.mjs';
import {validateAgentCard,validateAgentProfilePatch} from '../supabase/functions/rona-admin-control-plane/agent-card-validation.mjs';
import {makeAgentRegister} from '../portal-src/ecosystem-v2/assets/agent-register-ui.js';
const ID='33333333-3333-4333-8333-333333333333',source='synthetic.docx';
const candidate=(v,from=source)=>({v,from,locator:'DOCX',sure:true,method:'ai'});
test('AI metadata number from actual Word/Excel source accepted; unrelated sources still denied; website optional',()=>{
 for(const from of ['synthetic.docx','synthetic.xlsx','synthetic.pdf']){
  const result={fields:{name:candidate('Synthetic Agent LLC',from),website:candidate('https://agent.example.invalid',from)},conflicts:{},contractNumber:candidate('SYNTH-01',from),contractNumberConflict:false,kit:[],failures:[],partyKind:'LEGAL_ENTITY'};
  const r=validateAiResult(result,[{name:from}],'agent');assert.equal(r.contractNumber.v,'SYNTH-01');assert.equal(r.contractNumber.from,from);assert.equal(r.fields.website.v,'https://agent.example.invalid');
  assert.throws(()=>validateAiResult({...result,contractNumber:candidate('SYNTH-01','unrelated.docx')},[{name:from}],'agent'),/AI_INVALID_RESULT/);
  const c=validateAiResult({...result,fields:{legalName:candidate('Synthetic Buyer LLC',from),website:candidate('https://buyer.example.invalid',from)}},[{name:from}],'client');assert.equal(c.contractNumber.from,from);
 }
});
test('Agent website valid secure contact only; number without PDF cannot attest signing or assign companies',()=>{
 const raw={kind:'LEGAL_ENTITY',name:'Synthetic Agent LLC',country:'Singapore',tax:'123456789',representative:'Sample Director',website:'agent.example.invalid',contractNumber:'SYNTH-01'};
 const c=validateAgentCard(raw,false);assert.equal(c.website,'https://agent.example.invalid/');assert.equal(c.contractNumber,'SYNTH-01');assert.equal(c.signed,false);
 assert.throws(()=>validateAgentCard({...raw,signed:true},false),/BILATERAL_CONTRACT_CONFIRMATION_REQUIRED/);
 assert.throws(()=>validateAgentCard({...raw,clients:[{id:'RONA-C001',percent:5}]},false),/SIGNED_CONTRACT_REQUIRED_FOR_ASSIGNMENTS/);
 for(const website of ['javascript:alert(1)','https://user:pass@example.invalid','https://localhost','https://a.example.invalid\nInjected: bad'])assert.throws(()=>validateAgentCard({...raw,website},false),/INVALID_WEBSITE/);
 const patch=validateAgentProfilePatch({expectedRevision:'2026-01-01T00:00:00.000Z',fields:{website:'https://agent.example.invalid'}});
 assert.equal(patch.fields.website,'https://agent.example.invalid/');
 assert.throws(()=>validateAgentProfilePatch({expectedRevision:'2026-01-01T00:00:00.000Z',fields:{signed:'true'}}),/INVALID_AGENT_PROFILE_FIELDS/);
});
test('Fast preview bounded to eligible textual files, does not download images or consume large PDFs',()=>{
 const tiny={name:'small.docx',size:10},large={name:'large.pdf',size:9*1024*1024},img={name:'image.png',size:10},xlsx={name:'a.xlsx',size:100};
 assert.deepEqual(eligibleTextPreviewFiles([tiny,large,img,xlsx]),[tiny,xlsx]);
 assert.equal(eligibleTextPreviewFiles(Array.from({length:6},(_,i)=>({name:i+'.docx',size:100}))).length,3);
});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function until(pred){for(let i=0;i<100;i++){if(pred())return;await wait(2)}throw Error('timed out waiting for fixture state')}
const response=(status,extra={})=>new Response(JSON.stringify({ok:true,data:{requestId:ID,status,...extra}}),{status:200});
test('One automatic path: source-backed Word preview immediately fills empty fields; protected AI validates; manual values and conflict choices survive',async()=>{
 const oldFetch=globalThis.fetch,oldCrypto=globalThis.crypto,oldTimer=globalThis.setTimeout;
 Object.defineProperty(globalThis,'crypto',{value:webcrypto,configurable:true});
 globalThis.setTimeout=(fn,ms,...a)=>oldTimer(fn,ms===5000?1:ms,...a);
 const status={textContent:''};globalThis.document={querySelector(q){return q==='[data-ar-notice]'?status:null}};
 let release,hold=new Promise(r=>{release=r}),calls=[],previewCalls=0,external=[];
 const local={fields:{name:candidate('Synthetic Agent LLC'),country:candidate('Singapore'),tax:candidate('123456789'),representative:candidate('Sample Director'),email:candidate('word@example.invalid'),bank:candidate('Synthetic Bank'),account:candidate('SG1234567890123456')},conflicts:{},contractNumber:candidate('SYNTH-01'),contractNumberConflict:false,kit:[]};
 globalThis.window={RONA_ECOSYSTEM_SECTIONS:{I:{people:''}},RONA_AGENT_READ(_f,opts){assert.equal(opts.fastTextOnly,true);previewCalls++;return Promise.resolve(local)}};
 const ai={fields:{...local.fields,email:candidate('ai@example.invalid'),website:candidate('https://agent.example.invalid'),phone:candidate('+99999999999')},conflicts:{},contractNumber:candidate('SYNTH-01'),contractNumberConflict:false,kit:[],failures:[],partyKind:'LEGAL_ENTITY'};
 globalThis.fetch=async(path,opts)=>{calls.push({path,method:opts.method});if(path.endsWith('/chunk'))return response('UPLOADING');if(path.endsWith('/finalize'))return response('PENDING');if(path.endsWith('/cancel'))return response('CANCELLED');if(opts.method==='GET'){await hold;return response('COMPLETE',{result:ai})}return response('UPLOADING')};
 const ui=makeAgentRegister({read:async(path,body)=>{if(path==='/agents/cards')return {data:{agents:[]}};if(path==='/companies/external-check'){external.push(body);return {data:{status:'COMPLETE',result:{fields:{website:[{v:'https://agent.example.invalid/',sourceUrl:'https://registry.example.invalid/detail',sourceLabel:'Synthetic public register',confidence:'VERIFIED'}]}}}}};throw Error('Unexpected public lookup')},render(){},companies:()=>[],open(){},back(){},esc:String,t:s=>s,pwText:s=>s});
 const click=d=>ui.event({type:'click',target:{closest(){return{dataset:d}}},preventDefault(){}});
 const f={name:source,size:4,lastModified:1,arrayBuffer:async()=>new Uint8Array([0x50,0x4b,3,4]).buffer};
 const select=()=>ui.event({type:'change',target:{closest(){return null},matches:q=>q==='[data-ar-file]',files:[f]}});
 const manual=(key,value)=>ui.event({type:'input',target:{name:key,value,type:'text',closest:q=>q==='#agent-card-create'?{}:null,matches:()=>false}});
 try{
  await ui.load();click({ar:'new'});click({arWay:'docs'});select();await until(()=>ui.form().includes('word@example.invalid'));
  let html=ui.form();assert.match(html,/Synthetic Agent LLC/);assert.match(html,/SYNTH-01/);assert.doesNotMatch(html,/name="signed"/);assert.match(html,/Предварительно заполнено/);assert.equal(external.length,0);
  manual('phone','manual-phone');release();await until(()=>ui.form().includes('ai@example.invalid'));
  html=ui.form();assert.match(html,/word@example.invalid/);assert.match(html,/ai@example.invalid/);assert.match(html,/manual-phone/);assert.doesNotMatch(html,/\+99999999999/);assert.match(html,/https:\/\/agent.example.invalid/);
  await until(()=>external.length===1);assert.deepEqual(external[0],{legalName:'Synthetic Agent LLC',registrationCountry:'Singapore',taxIdentifier:'123456789',registrationIdentifier:''});
  assert.equal(previewCalls,1);assert.equal(calls.filter(x=>x.method==='POST'&&x.path.endsWith('/document-ai')).length,1);assert.equal(calls.some(x=>x.path.endsWith('/cancel')),false);
 }finally{release();globalThis.fetch=oldFetch;globalThis.setTimeout=oldTimer;Object.defineProperty(globalThis,'crypto',{value:oldCrypto,configurable:true});delete globalThis.window;delete globalThis.document}
});
test('source guards: new SQL migration metadata only, signed PDF gate preserved; client displays metadata without contract authority',()=>{
 const sql=fs.readFileSync(new URL('../supabase/migrations/20261229141000_document_ai_format_metadata_v1.sql',import.meta.url),'utf8');
 assert.match(sql,/create or replace function portal_private\.document_ai_finish_v1/);assert.match(sql,/'bic','website'/);assert.match(sql,/contractNumber',180,false/);assert.doesNotMatch(sql,/update portal_private\.(clients|agent_persons|contracts|agent_card_profiles_v1)/);
 const s=fs.readFileSync(new URL('../portal-src/ecosystem-v2/assets/admin-clients.js',import.meta.url),'utf8');
 assert.match(s,/recognizedContract\?\.number\|\|recognizedContractMetadata\?\.v/);
 assert.match(s,/Для оформления договора нужен подписанный PDF/);
 assert.match(s,/recognizedContract&&contractConfirmed\?recognizedContract:null/);
 assert.match(s,/data-contract-number-choice/);assert.match(s,/recognizedContractChoices=\[prior,next\]/);
 assert.match(s,/identityConfirmed\('taxIdentifier'\)\|\|identityConfirmed\('registrationIdentifier'\)/);
});
