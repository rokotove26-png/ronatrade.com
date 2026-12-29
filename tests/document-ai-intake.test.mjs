import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash,webcrypto} from 'node:crypto';
import {validateManifest,validateChunk,magicForMime,documentAiIntake,AI_PART} from '../supabase/functions/rona-admin-client-authority/document-ai-intake.mjs';
import {mergeAiField,validateAiResult,readAiDocuments} from '../portal-src/ecosystem-v2/assets/document-ai-reader.mjs';
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222',id='33333333-3333-4333-8333-333333333333';
const sha='a'.repeat(64),filename='contract.pdf',mime='application/pdf';
const document={filename,mime,bytes:AI_PART+8,sha256:sha};
const payload=Buffer.from('%PDF-1.7').toString('base64');
const candidate=(v='Agent LLC',from=filename,sure=true)=>({v,from,locator:'Стр. 5',sure,method:'ai'});
const valid={fields:{name:candidate()},conflicts:{},contractNumber:candidate('01/2025'),contractNumberConflict:false,kit:[],failures:[],partyKind:'LEGAL_ENTITY'};
const file={name:filename};
test('manifest bounded, exact mime and distinct safe filenames',()=>{
 assert.equal(validateManifest({kind:'agent',files:[document]}).files[0].ordinal,0);
 for(const files of [[{...document,filename:'../x.pdf'}],[{...document,mime:'text/html'}],[document,document],[],Array.from({length:9},(_,i)=>({...document,filename:i+'.pdf'})),[{...document,bytes:25*1024*1024},{...document,filename:'other.pdf'}]])assert.throws(()=>validateManifest({kind:'agent',files}),/AI_/);
});
test('chunk strict part size/base64, and signature by declared type',()=>{
 assert.equal(validateChunk({part:1,payload},document.bytes),payload);
 for(const x of [{part:2,payload},{part:0,payload},{part:1,payload:payload+'='},{part:1,payload:'%invalid'}])assert.throws(()=>validateChunk(x,document.bytes),/AI_INVALID_CHUNK/);
 assert.equal(magicForMime(mime,Buffer.from('%PDF-1.7').toString('hex')),true);
 assert.equal(magicForMime(mime,'504b0304'),false);
});
test('result exact source, role and bounded fields; cannot attest KYC, signed, assignments/rates',()=>{
 const r=validateAiResult(valid,[file],'agent');assert.equal(r.fields.name.v,'Agent LLC');assert.equal(r.contractNumber.v,'01/2025');assert.equal(r.source,'ai');
 for(const bad of [{...valid,fields:{name:candidate('wrong','another.pdf')}},{...valid,fields:{signed:candidate('true')}},{...valid,fields:{phone:candidate('1'.repeat(121))}},{...valid,contractNumberConflict:true},{...valid,fields:{name:{v:'Agent LLC',from:filename,sure:true}}}])assert.throws(()=>validateAiResult(bad,[file],'agent'),/AI_INVALID_RESULT/);
 assert.throws(()=>validateAiResult(valid,[file],'client'),/AI_INVALID_RESULT/);
 const hostile=validateAiResult({...valid,kit:['con'],signed:true,clients:[{id:'foo',percent:4}]},[file],'agent');assert.deepEqual(hostile.kit,[]);assert.ok(!Object.hasOwn(hostile,'signed'));assert.ok(!Object.hasOwn(hostile,'clients'));
});
test('manual fields, prefilled fields, conflicts and low confidence never silently overwritten',()=>{
 assert.deepEqual(mergeAiField('Existing',[candidate('Changed')],{manual:true}),{});
 assert.deepEqual(mergeAiField('',[candidate('Changed')],{manual:true}),{});
 assert.equal(mergeAiField('Existing',[candidate('Changed')]).choices.length,2);
 assert.equal(mergeAiField('',[candidate('Unknown',filename,false)]).choices.length,1);
 assert.equal(mergeAiField('',[candidate('Verified')]).value.v,'Verified');
 assert.deepEqual(mergeAiField('The Name',[candidate('the-name')]),{});
});
function fakeDb(owner=a,shaMatch=true){
 const log=[];let status='UPLOADING';const files=[{...document,ordinal:0,parts:2,size:document.bytes,computed:shaMatch?sha:'other',header:Buffer.from('%PDF-1.7').toString('hex')}];
 const sql=async(strings,...args)=>{const q=strings.join('?').replace(/\s+/g,' ');log.push({q,args});if(q.includes('select status')&&q.includes('requested_by'))return args[1]===owner?[{status,expires_at:new Date(Date.now()+60000).toISOString(),result:{}}]:[];
  if(q.includes('select bytes'))return args[1]===0?[{bytes:document.bytes}]:[];
  if(q.includes('insert into portal_private.document_ai_chunks'))return [{part:1}];
  if(q.includes('group by f.ordinal'))return files;
  if(q.includes("set status='PENDING'")){status='PENDING';return [];}
  if(q.includes("set status='CANCELLED'")){status='CANCELLED';return [];}
  if(q.includes('count(*) filter'))return [{active:0,own:0,recent:0}];
  if(q.includes('insert into portal_private.document_ai_requests'))return [{id,status,expires_at:new Date().toISOString()}];
  return [];
 };sql.begin=fn=>fn(sql);return {sql,log,get status(){return status}};
}
function req(method='POST',data={}){return new Request('https://localhost/document-ai',{method,...(method==='POST'?{body:JSON.stringify(data)}:{})})}
test('admin-only owner-bound upload, poll, finalize, cancel; integrity before queue',async()=>{
 const db=fakeDb();
 await assert.rejects(documentAiIntake(db.sql,{user:b},req('GET'),'/document-ai/'+id),/AI_REQUEST_NOT_FOUND/);
 await assert.rejects(documentAiIntake(db.sql,{user:b},req('POST',{ordinal:0,part:1,payload}),'/document-ai/'+id+'/chunk'),/AI_REQUEST_NOT_FOUND/);
 await assert.rejects(documentAiIntake(db.sql,{user:b},req(),'/document-ai/'+id+'/finalize'),/AI_REQUEST_NOT_FOUND/);
 await assert.rejects(documentAiIntake(db.sql,{user:b},req(),'/document-ai/'+id+'/cancel'),/AI_REQUEST_NOT_FOUND/);
 await assert.rejects(documentAiIntake(db.sql,{},req('GET'),'/document-ai/'+id),/ADMIN_SESSION_REQUIRED/);
 assert.equal((await documentAiIntake(db.sql,{user:a},req('POST',{ordinal:0,part:1,payload}),'/document-ai/'+id+'/chunk')).status,'UPLOADING');
 assert.equal((await documentAiIntake(db.sql,{user:a},req(),'/document-ai/'+id+'/finalize')).status,'PENDING');
 await assert.rejects(documentAiIntake(db.sql,{user:a},req('POST',{ordinal:0,part:1,payload}),'/document-ai/'+id+'/chunk'),/AI_UPLOAD_CLOSED/);
 assert.equal((await documentAiIntake(db.sql,{user:a},req(),'/document-ai/'+id+'/cancel')).status,'CANCELLED');
 assert.equal((await documentAiIntake(db.sql,{user:a},req('GET'),'/document-ai/'+id)).status,'CANCELLED');
 const corrupt=fakeDb(a,false);await assert.rejects(documentAiIntake(corrupt.sql,{user:a},req(),'/document-ai/'+id+'/finalize'),/AI_FILE_INTEGRITY_FAILED/);
 assert.equal(corrupt.status,'UPLOADING');
 assert.ok(db.log.filter(x=>/^(?:insert|update|delete)/.test(x.q.trim())).every(x=>x.q.includes('portal_private.document_ai_')));
});
test('browser upload same-origin exact digest, stale response rejected and cancelled',async()=>{
 const bytes=Buffer.from('%PDF-1.7'),f={name:filename,size:bytes.length,arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)};
 const oldFetch=globalThis.fetch,oldCrypto=globalThis.crypto;Object.defineProperty(globalThis,'crypto',{value:webcrypto,configurable:true});
 let calls=[],stale=false;
 globalThis.fetch=async(path,opts)=>{const data=opts.body?JSON.parse(opts.body):null;calls.push({path,opts,data});
  assert.equal(opts.credentials,'same-origin');assert.ok(path.startsWith('/portal/admin-authority/document-ai'));
  const r=path.endsWith('/chunk')?{requestId:id,status:'UPLOADING'}:path.endsWith('/finalize')?{requestId:stale?b:id,status:'COMPLETE',result:valid}:path.endsWith('/cancel')?{requestId:id,status:'CANCELLED'}:{requestId:id,status:'UPLOADING'};
  return new Response(JSON.stringify({ok:true,data:r}),{status:200});
 };
 try{
 const result=await readAiDocuments([f],{kind:'agent'});assert.equal(result.fields.name.v,'Agent LLC');
 assert.equal(calls[0].data.files[0].sha256,createHash('sha256').update(bytes).digest('hex'));assert.equal(calls[1].data.payload,payload);
 stale=true;calls=[];await assert.rejects(readAiDocuments([f],{kind:'agent'}),/AI_INVALID_RESPONSE/);
 await new Promise(resolve=>setTimeout(resolve,0));assert.ok(calls.some(x=>x.path.endsWith('/cancel')));
 }finally{globalThis.fetch=oldFetch;Object.defineProperty(globalThis,'crypto',{value:oldCrypto,configurable:true});}
});
test('AI intake cancels hanging file bytes and digest without starting a queue',async()=>{
 const oldCrypto=globalThis.crypto,oldFetch=globalThis.fetch;let calls=0;
 globalThis.fetch=async()=>{calls++;throw Error('UNEXPECTED_QUEUE')};
 const hang=()=>new Promise(()=>{});
 try{
  Object.defineProperty(globalThis,'crypto',{value:webcrypto,configurable:true});
  const a=new AbortController(),p=readAiDocuments([{name:filename,size:1,arrayBuffer:hang}],{kind:'agent',signal:a.signal});
  a.abort();await assert.rejects(p,/CANCELLED|Cancelled/);
  const b=new AbortController();let digestStarted=false;
  Object.defineProperty(globalThis,'crypto',{value:{subtle:{digest(){digestStarted=true;return hang()}}},configurable:true});
  const q=readAiDocuments([{name:filename,size:1,arrayBuffer:async()=>new ArrayBuffer(1)}],{kind:'agent',signal:b.signal});
  for(let i=0;i<20&&!digestStarted;i++)await new Promise(r=>setTimeout(r,1));
  assert.equal(digestStarted,true);b.abort();await assert.rejects(q,/CANCELLED|Cancelled/);
  assert.equal(calls,0);
 }finally{globalThis.fetch=oldFetch;Object.defineProperty(globalThis,'crypto',{value:oldCrypto,configurable:true});}
});
test('migration and edge mount defense in depth',()=>{
 const sql=fs.readFileSync(new URL('../supabase/migrations/20261229085000_document_ai_intake_v1.sql',import.meta.url),'utf8');
 for(const t of ['requests','files','chunks'])assert.match(sql,new RegExp('alter table portal_private.document_ai_'+t+'_v1 enable row level security'));
 assert.match(sql,/revoke all on portal_private\.document_ai_requests_v1,portal_private\.document_ai_files_v1,portal_private\.document_ai_chunks_v1 from public,anon,authenticated/);
 assert.match(sql,/for update skip locked/);assert.match(sql,/lease_token=p_token and r\.status='PROCESSING'/);assert.match(sql,/p_count between 1 and 4/);assert.match(sql,/delete from portal_private\.document_ai_chunks_v1 where request_id=new\.id/);assert.match(sql,/delete from portal_private\.document_ai_requests_v1 where expires_at<=now\(\)/);
 assert.match(sql,/cron\.schedule\('document-ai-intake-cleanup-v1'/);
 const api=fs.readFileSync(new URL('../supabase/functions/rona-admin-client-authority/index.ts',import.meta.url),'utf8');
 assert.ok(api.indexOf('const ctx = await adminContext(req)')<api.indexOf('if(isDocumentAiPath(path))'));
 const proxy=fs.readFileSync(new URL('../functions/portal/admin-authority/[[path]].js',import.meta.url),'utf8');assert.match(proxy,/const reader=request\.body\?\.getReader\(\)/);assert.match(proxy,/size>370000/);
});
