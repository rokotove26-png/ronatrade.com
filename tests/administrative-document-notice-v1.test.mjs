import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readAdministrativeNoticeMetadata,NOTICE_SOURCE_SQL,noticeWriteContext,createDocumentNoticeReply,DOCUMENT_HANDOFF_REPLY_TOOL,isDocumentNoticeCompatibility,normalizeDocumentNoticeCompatibility} from '../supabase/functions/rona-mcp-gateway/administrative-document-notice.mjs';
const ROOT='34b6f24f-fd94-49f8-82b6-d872d0463cef',DOC='c27c9cb9-ba91-4eac-897c-1a05d6d9ac80',RECEIPT='4a777777-7777-4777-8777-777777777777';
const ctx={role:'LEGAL',identity_id:'AI-LEGAL',server_slug:'rona-mcp-legal-pilot',scope:'mcp:read mcp:coordinate',qaOnly:false,token_id:'8f111111-1111-4111-8111-111111111111',client_id:'test-client'};
const args={record_id:ROOT,outcome:'ACKNOWLEDGED',note:'Source metadata read; content not independently verified.',evidence_refs:['REGISTRY:RONA-DOC-2026-000051'],idempotency_key:'qa-notice-receipt-01'};
const sample={registry_row_uuid:DOC,registry_number:'RONA-DOC-2026-000051',registered_by_role:'ASSISTANT',recipient:'LEGAL',source_registry_status:'REGISTERED',exact_handoff_record_id:ROOT,sha256:'a'.repeat(64),drive_file_id:'test-drive'};
const sha=v=>createHash('sha256').update(v).digest('hex');
test('exact addressed metadata only, no signed URL or verification; role mismatch fails before SQL',async()=>{
 const calls=[],sql={unsafe:async(q,p)=>{calls.push({q,p});return [sample]}};
 const good=await readAdministrativeNoticeMetadata({sql,role:'LEGAL',identity_id:'AI-LEGAL',document_id:DOC,record_id:ROOT});
 assert.equal(good.data.metadata_only,true);assert.equal(good.data.signed_url,null);assert.equal(good.data.canonical_document_materialized,false);
 assert.equal(good.data.source_content_verified_by_bridge,false);assert.equal(good.data.legal_validation,'NOT_PERFORMED');assert.deepEqual(calls[0].p,[DOC,'LEGAL',ROOT]);
 assert.equal(await readAdministrativeNoticeMetadata({sql,role:'LEGAL',identity_id:'AI-FINANCE',document_id:DOC}),null);
 assert.equal(await readAdministrativeNoticeMetadata({sql,role:'FINANCE',identity_id:'AI-FINANCE',document_id:DOC}),null);
 assert.match(NOTICE_SOURCE_SQL,/c\.target_role::text=\$2/);assert.match(NOTICE_SOURCE_SQL,/c\.functional_role::text='ASSISTANT'/);
 assert.match(NOTICE_SOURCE_SQL,/c\.qa_only=false/);assert.match(NOTICE_SOURCE_SQL,/d\.status='REGISTERED'/);assert.match(NOTICE_SOURCE_SQL,/n\.record_id IS DISTINCT FROM reply\.record_id/);
 assert.doesNotMatch(NOTICE_SOURCE_SQL,/\bINSERT\b|\bUPDATE\b|\bDELETE\b/i);
});
function f(o={}){
 const calls=[],events=[];
 const sql={begin:async cb=>cb({unsafe:async(q,p=[])=>{
   calls.push({q,p});
   if(q.startsWith('SELECT pg_advisory'))return[{}];
   if(q.includes('WHERE identity_id=$1 AND tool_name'))return o.prior||[];
   if(q.includes('FOR UPDATE OF c'))return o.absent?[]:[{...sample,record_id:ROOT,target_id:DOC,version:1,updated_at:'2026-01-01'}];
   if(q.includes('WHERE supersedes_id=$1::uuid'))return o.newer?[{record_id:RECEIPT}]:[];
   if(q.startsWith('INSERT INTO portal_private.ai_coordination_records'))return[{record_id:RECEIPT,status:'ACKNOWLEDGED',version:2}];
   if(q.startsWith('INSERT INTO portal_private.ai_coordination_audit_events'))return[{}];
   throw Error(q);
 }})};
 const h=createDocumentNoticeReply({sql,scopeHas:(s,n)=>s.split(' ').includes(n),requestIds:()=>({correlationId:ROOT,mcpRequestId:DOC}),rateAllowed:async()=>true,recordMcpEvent:async(...a)=>events.push(a),rpcToolResponse:(id,body,isError=false)=>({body,isError}),sha256Hex:async x=>sha(x),stableStringify:JSON.stringify});
 return{calls,events,invoke:(a=args,c=ctx,s='legal-pilot')=>h(c,{}, {id:1,params:{arguments:a}},s)};
}
test('exact role and path, mcp scopes, QA, only valid outcomes',async()=>{
 for(const [a,c,s] of [[args,{...ctx,identity_id:'AI-FINANCE'},'legal-pilot'],[args,{...ctx,qaOnly:true},'legal-pilot'],[args,{...ctx,scope:'mcp:read'},'legal-pilot'],[args,ctx,'finance-pilot'],[{...args,outcome:'APPROVED'},ctx,'legal-pilot'],[{...args,role:'SYSTEM_ADMIN'},ctx,'legal-pilot'],[{...args,evidence_refs:[]},ctx,'legal-pilot']]){
  const x=f();assert.equal((await x.invoke(a,c,s)).isError,true);assert.equal(x.calls.length,0);
 }
 assert.equal(noticeWriteContext(ctx),true);assert.equal(noticeWriteContext({...ctx,server_slug:'rona-mcp-legal'}),false);
 assert.deepEqual(DOCUMENT_HANDOFF_REPLY_TOOL.inputSchema.properties.outcome.enum,['ACKNOWLEDGED','BLOCKED']);
});
test('successful receipt only, sender receives it, history preserved and no task/business mutation',async()=>{
 const x=f(),r=await x.invoke();assert.equal(r.body.ok,true);assert.equal(r.body.authority_granted,false);
 const w=x.calls.find(z=>z.q.startsWith('INSERT INTO portal_private.ai_coordination_records'));
 assert.ok(w.q.includes("'ASSISTANT'::portal_private.ai_business_role_enum,NULL"));
 assert.equal(w.p[7],ROOT);assert.equal(w.p[6],2);assert.equal(JSON.parse(w.p[12]).document_notice_reply.acknowledgement_only,true);
 assert.equal(x.calls.filter(z=>z.q.startsWith('INSERT INTO ')).length,2);
 assert.ok(x.calls.every(z=>!/^UPDATE |^DELETE |^DROP |^INSERT INTO portal_private\.(?:payments|documents|staff_tasks|deals)/i.test(z.q)));
});
test('foreign/missing, superseded or duplicate notice denied; same idempotency replay is nonmutating',async()=>{
 for(const [o,code] of [[{absent:true},'NOTICE_NOT_FOUND_OR_NOT_ADDRESSED_TO_ROLE'],[{newer:true},'NOTICE_ALREADY_REPLIED_OR_SUPERSEDED'],[{prior:[{payload_hash:'wrong'}]},'IDEMPOTENCY_CONFLICT']]){
  const x=f(o);assert.equal((await x.invoke()).body.code,code);assert.ok(!x.calls.some(z=>z.q.startsWith('INSERT')));
 }
 const hash=sha(JSON.stringify({record_id:args.record_id,outcome:args.outcome,note:args.note,evidence_refs:args.evidence_refs}));
 const x=f({prior:[{record_id:RECEIPT,status:'ACKNOWLEDGED',version:2,payload_hash:hash}]});assert.equal((await x.invoke()).body.idempotent_replay,true);assert.ok(!x.calls.some(z=>z.q.startsWith('INSERT')));
});

test('explicit compatibility only: ordinary DOCUMENT and TASK conclusions unchanged; confirmed business approval rejected',()=>{
 const legacy={entity_type:'DOCUMENT_HANDOFF_RECEIPT',entity_id:ROOT,status:'APPROVED_WITH_CONDITIONS',confirmed:false,summary:'Metadata read; no legal or financial approval',recommendation:'Acknowledged notice only',open_issues:[],risks:[],mandatory_conditions:[],source_refs:['HANDOFF:'+ROOT],idempotency_key:'qa-compat-notice-01'};
 assert.equal(isDocumentNoticeCompatibility({...legacy,entity_type:'DOCUMENT'}),false);
 assert.equal(isDocumentNoticeCompatibility({...legacy,entity_type:'TASK'}),false);
 assert.equal(normalizeDocumentNoticeCompatibility({...legacy,entity_type:'DOCUMENT'}),null);
 assert.equal(normalizeDocumentNoticeCompatibility({...legacy,confirmed:true}),null);
 assert.equal(normalizeDocumentNoticeCompatibility({...legacy,status:'APPROVED'}),null);
 assert.equal(normalizeDocumentNoticeCompatibility({...legacy,source_refs:[]}),null);
 assert.equal(normalizeDocumentNoticeCompatibility({...legacy,role:'SYSTEM_ADMIN'}),null);
 assert.equal(normalizeDocumentNoticeCompatibility(legacy).outcome,'ACKNOWLEDGED');
 assert.equal(normalizeDocumentNoticeCompatibility({...legacy,status:'HOLD'}).outcome,'BLOCKED');
});

test('bearer-bound pilot on canonical gateway root permits a receipt; unauthenticated root remains denied',async()=>{
 const x=f();assert.equal((await x.invoke(args,ctx,null)).body.ok,true);
 const y=f();assert.equal((await y.invoke(args,null,null)).body.code,'EXACT_NOTICE_RECIPIENT_IDENTITY_REQUIRED');assert.equal(y.calls.length,0);
 const z=f();assert.equal((await z.invoke(args,{...ctx,server_slug:'rona-mcp-finance-pilot'},null)).body.code,'EXACT_NOTICE_RECIPIENT_IDENTITY_REQUIRED');assert.equal(z.calls.length,0);
});
