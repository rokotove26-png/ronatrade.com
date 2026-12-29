import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {dispatchDocumentAiWake,scheduleDocumentAiWake,isDocumentAiFinalized} from '../supabase/functions/rona-admin-client-authority/document-ai-wake-dispatch.mjs';
const id='33333333-3333-4333-8333-333333333333',other='44444444-4444-4444-8444-444444444444',configRecipient='wake@example.invalid',projectUrl='https://synthetic.supabase.co';
function db({enabled=true,hasToken=true,claim=true}={}){
 let prepared=false,claimed=false,failed=0,finished=0,queries=[];
 const sql=async(strings,...args)=>{const q=strings.join('?').replace(/\s+/g,' ');queries.push({q,args});
  if(q.includes('wake_prepare')){const ok=enabled&&!prepared&&args[0]===id;if(ok)prepared=true;return [{ok}]}
  if(q.includes('runtime_secret'))return hasToken?[{token:'SYNTHETIC_TOKEN_NO_REAL_SECRET'}]:[];
  if(q.includes('wake_dispatch_failed')){failed++;return[]}
  if(q.includes('wake_claim')){if(!claim||claimed||args[0]!==id)return[];claimed=true;return [{recipient:configRecipient}]}
  if(q.includes('wake_finish')){finished++;return[]}
  throw Error('Unexpected SQL')
 };
 return {sql,queries,get failed(){return failed},get finished(){return finished}};
}
const finalized={requestId:id,status:'PENDING'};
const path='/document-ai/'+id+'/finalize';
test('only actual committed exact finalize schedules one background wake; no waitUntil means fail-open',async()=>{
 const x=db();let work,requests=0;
 const options={sql:x.sql,projectUrl,path,method:'POST',data:finalized,fetcher:async(url,request)=>{
  requests++;assert.equal(url,projectUrl+'/functions/v1/rona-mail-bridge');assert.equal(request.redirect,'error');assert.equal(request.headers['x-rona-mail-internal-key'],'SYNTHETIC_TOKEN_NO_REAL_SECRET');
  assert.deepEqual(JSON.parse(request.body),{action:'document-ai-wake',requestId:id});return new Response(null,{status:200});
 }};
 assert.equal(isDocumentAiFinalized(path,'POST',finalized),true);
 assert.equal(isDocumentAiFinalized(path,'POST',{requestId:other,status:'PENDING'}),false);
 assert.equal(scheduleDocumentAiWake(options),false);assert.equal(x.queries.length,0);
 assert.equal(scheduleDocumentAiWake({...options,waitUntil:p=>{work=p}}),true);await work;assert.equal(requests,1);
 assert.equal(scheduleDocumentAiWake({...options,waitUntil:p=>{work=p}}),true);await work;assert.equal(requests,1);
 assert.equal(x.failed,0);
});
test('default disabled config, no secret, invalid endpoint and network failure do not disrupt intake; no resend',async()=>{
 const disabled=db({enabled:false});await dispatchDocumentAiWake({sql:disabled.sql,requestId:id,projectUrl,fetcher:()=>{throw Error('must not fetch')}});
 assert.ok(!disabled.queries.some(q=>q.q.includes('runtime_secret')));
 const x=db({hasToken:false});await dispatchDocumentAiWake({sql:x.sql,requestId:id,projectUrl,fetcher:()=>{throw Error('must not fetch')}});assert.equal(x.failed,1);
 const hostile=db();await dispatchDocumentAiWake({sql:hostile.sql,requestId:id,projectUrl:'https://synthetic.supabase.co.evil.example.invalid',fetcher:()=>{throw Error('must not fetch')}});assert.equal(hostile.queries.length,0);
 const net=db();let calls=0;const options={sql:net.sql,requestId:id,projectUrl,fetcher:async()=>{calls++;throw Error('timeout')}};
 await dispatchDocumentAiWake(options);await dispatchDocumentAiWake(options);assert.equal(net.failed,1);assert.equal(calls,1);
});
test('source guards: no generic mail outbox, no pg_net token, private default deny, trigger fail-open, no public recipient literal',()=>{
 const s=fs.readFileSync(new URL('../supabase/migrations/20261229133500_document_ai_wake_v1.sql',import.meta.url),'utf8');
 assert.match(s,/values\(true,false,null\)/);assert.match(s,/enable row level security/);assert.match(s,/from public,anon,authenticated/);
 assert.match(s,/exception when others then[\s\S]{0,180}return new/);assert.match(s,/old\.status='UPLOADING' and new\.status='PENDING'/);
 assert.match(s,/on conflict\(request_id\) do nothing/);assert.match(s,/on delete cascade/);
 assert.doesNotMatch(s,/gmail\.com|net\.http_post|rona_mail_outbox/);
 const route=fs.readFileSync(new URL('../supabase/functions/rona-admin-client-authority/index.ts',import.meta.url),'utf8');
 assert.ok(route.indexOf('const ctx = await adminContext(req)')<route.indexOf('scheduleDocumentAiWake({sql'));
 assert.ok(route.indexOf('await documentAiIntake(sql,ctx,req,path)')<route.indexOf('scheduleDocumentAiWake({sql'));
});
