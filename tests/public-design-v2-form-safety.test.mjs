import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import vm from 'node:vm';
import {onRequest as trade} from '../functions/api/forms/trade.js';
import {onRequest as investments} from '../functions/api/forms/investments.js';
import {onRequest as it} from '../functions/api/forms/it.js';
const base='https://ronaoil.com';
const tradeBody={'Contact Person':'DEMO person',Company:'DEMO COMPANY','Company Registration Country':'DEMO','Petroleum Product':'DEMO','Cargo Destination Country':'DEMO','Phone':'0000','Language':'RU'};
const consultBody={name:'DEMO person',contact:'example@example.invalid',company_role:'DEMO',topic:'DEMO TOPIC',message:'DEMO',Language:'AR'};
const request=(channel,body,origin=base)=>new Request(base+'/api/forms/'+channel,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)});
const makeKv=()=>{const values=new Map();return {get:async k=>values.get(k)||null,put:async(k,v)=>values.set(k,v),delete:async k=>values.delete(k)}};

test('Pages three routes fixed channel, strict confirmed SENT, retry ID, confirmed duplicate, honeypot, rate and origin',async()=>{
 const old=globalThis.fetch;try{
  let calls=[],sent=true;globalThis.fetch=async (url,options)=>{calls.push({url,body:JSON.parse(options.body)});return new Response(JSON.stringify(sent?{success:true,status:'sent'}:{success:true,status:'queued'}),{status:202})};
  for(const [channel,handler,body] of [['trade',trade,tradeBody],['investments',investments,consultBody],['it',it,consultBody]]){
   const env={FORM_DEDUPE:makeKv()};calls=[];sent=true;
   const badOrigin=await handler({request:request(channel,body,'https://other.invalid'),env});assert.equal(badOrigin.status,403);
   const bad=await handler({request:request(channel,{}),env});assert.equal(bad.status,400);
   const honey=await handler({request:request(channel,{...body,_honey:'bot'}),env});assert.equal(honey.status,202);assert.equal(calls.length,0);
   sent=false;let r=await handler({request:request(channel,{...body,channel:'evil',recipient:'wrong@example.invalid'}),env});assert.equal(r.status,502);assert.equal((await r.json()).success,false);const first=calls[0].body.submission_id;
   sent=true;r=await handler({request:request(channel,body),env});assert.equal(r.status,202);let j=await r.json();assert.equal(j.submission_id,first);assert.equal(calls[1].body.channel,channel);assert.equal(calls[1].body.language,body.Language);assert.equal(calls[1].body.recipient,undefined);assert.match(calls[1].url,/rona-mail-auth-test$/);
   r=await handler({request:request(channel,body),env});assert.equal(r.status,202);j=await r.json();assert.equal(j.duplicate,true);assert.equal(j.submission_id,first);assert.equal(calls.length,2);
   r=await handler({request:request(channel,body),env});assert.equal(r.status,202);r=await handler({request:request(channel,body),env});assert.equal(r.status,429);
  }
 }finally{globalThis.fetch=old}
});

function edgeHarness(initialMode='sent'){
 let handler,rows=new Map(),mode=initialMode,queued=[];let calls=0;
 const sql=async(strings,...args)=>{
  const q=strings.join('?').trim();
  if(q.startsWith('select count(*)'))return [{n:0}];
  if(q.startsWith('select token'))return [{token:'DEMO_INTERNAL_MOCK'}];
  if(q.startsWith('insert into public.rona_mail_outbox')){const [mailbox,to,cc,bcc,subject,txt,html,reply,by,id]=args;if(rows.has(id))return [];rows.set(id,{status:'QUEUED',by});queued.push({mailbox,to,cc,bcc,subject,txt,html,reply,by,id});return [{id,status:'QUEUED'}]}
  if(q.startsWith('select status')){const [id,by]=args;return rows.has(id)&&rows.get(id).by===by?[{status:rows.get(id).status}]:[]}
  if(q.startsWith('update public.rona_mail_outbox')){const [id,by]=args;if(rows.get(id)?.by===by)rows.get(id).status='QUEUED';return []}
  throw Error('unhandled SQL '+q);
 };
 let source=readFileSync('supabase/functions/rona-mail-auth-test/index.ts','utf8').replace(/^import .*;\n/gm,'').replace(/const sql = postgres\([^\n]+\);/,'const sql = mockSql;');
 source=stripTypeScriptTypes(source,{mode:'strip'});
 const context=vm.createContext({mockSql:sql,Deno:{serve:h=>handler=h},Response,Request,TextDecoder,TextEncoder,AbortController,setTimeout,clearTimeout,console,fetch:async(url,init)=>{calls++;assert.equal(init.headers['x-rona-mail-internal-key'],'DEMO_INTERNAL_MOCK');for(const r of rows.values())if(r.status==='QUEUED')r.status=mode==='sent'?'SENT':mode==='failed'?'FAILED':'QUEUED';return new Response('{}',{status:200})}});
 vm.runInContext(source,context);return {handler,rows,queued,setMode:m=>mode=m,calls:()=>calls};
}
const edgeReq=(body)=>new Request('https://example.test/edge',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
test('Direct edge accepts only whitelist and fixed office recipient, protects other outbox IDs, returns real sent only',async()=>{
 const h=edgeHarness();
 const tradeFields={contact_name:'DEMO',company:'DEMO',registration_country:'DEMO',product:'DEMO',destination_country:'DEMO',phone:'0000'};
 let n=1;for(const [channel,fields] of [['trade',tradeFields],['investments',{name:'DEMO',contact:'demo@example.invalid',topic:'DEMO'}],['it',{name:'DEMO',contact:'demo@example.invalid',topic:'DEMO'}]]){
  const id='00000000-0000-4000-8000-00000000000'+n++;
  const payload={channel,submission_id:id,language:'ZH',fields,recipient:'wrong@example.invalid',subject:'injected'};
  let r=await h.handler(edgeReq(payload));assert.equal(r.status,202);assert.equal((await r.json()).status,'sent');
  const row=h.queued.at(-1);assert.equal(row.mailbox,'office_kg@ronaoil.com');assert.deepEqual(Array.from(row.to),['office_kg@ronaoil.com']);assert.doesNotMatch(row.subject,/injected/);assert.match(row.txt,/ZH/);
  r=await h.handler(edgeReq(payload));assert.equal((await r.json()).duplicate,true);
 }
 const bad=await h.handler(edgeReq({channel:'other',submission_id:'00000000-0000-4000-8000-000000000004',fields:{}}));assert.equal(bad.status,400);
 const cross=await h.handler(edgeReq({channel:'it',submission_id:'00000000-0000-4000-8000-000000000001',fields:{name:'DEMO',contact:'test',topic:'DEMO'}}));assert.equal(cross.status,409);
 h.setMode('failed');const failed=await h.handler(edgeReq({channel:'it',submission_id:'00000000-0000-4000-8000-000000000006',fields:{name:'DEMO',contact:'test',topic:'DEMO'}}));assert.equal(failed.status,502);assert.equal((await failed.json()).success,false);
});
