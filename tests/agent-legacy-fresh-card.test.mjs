import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createAgentCardService} from '../supabase/functions/rona-admin-control-plane/agent-card-service.mjs';
const U='11111111-1111-4111-8111-111111111111', OLD='22222222-2222-4222-8222-222222222222', P='33333333-3333-4333-8333-333333333333', NEW='44444444-4444-4444-8444-444444444444', CARD='55555555-5555-4555-8555-555555555555', RAW='66666666-6666-4666-8666-666666666666', STORAGE='77777777-7777-4777-8777-777777777777', DOC='88888888-8888-4888-8888-888888888888', OLD_STORAGE='99999999-9999-4999-8999-999999999999';
const bytes=new TextEncoder().encode('%PDF-1.7\nSynthetic fixture only'),SHA=createHash('sha256').update(bytes).digest('hex');
const name='Synthetic Legacy Company Ltd', entity={id:OLD,legal_name:name,tax_identifier:null,registration_identifier:null};
function fixture(options={}){
 const calls=[],writes=[],audits=[],uploads=[],removals=[];
 const tx=async(strings,...values)=>{const q=strings.join('?').replace(/\s+/gu,' ').trim();calls.push({q,values});
  if(q.includes('pg_advisory_xact_lock')||q.startsWith('select id,full_name,display_alias'))return [];
  if(q.startsWith('select id,legal_name,tax_identifier,registration_identifier'))return options.entities??[entity];
  if(q.startsWith('select le.id,le.legal_name'))return options.old??[entity];
  if(q.startsWith('select d.id as document_id'))return options.proof??[{document_id:DOC,agent_legal_entity_key:OLD,storage_object_key:OLD_STORAGE}];
  if(q.startsWith('select c.id,c.client_id'))return options.clients??[];
  if(q.startsWith('select 1 from portal_private.agent_card_profiles_v1 ac join'))return options.duplicate?[{}]:[];
  if(q.startsWith('select coalesce(max(substring'))return [{n:17}];
  if(q.startsWith('insert into portal_private.')){writes.push({q,values});if(options.failAt&&q.includes(options.failAt))throw Error('SYNTHETIC_TX_FAILURE');if(q.includes('agent_persons'))return[{id:P}];if(q.includes('agent_legal_entities'))return[{id:NEW}];if(q.includes('storage_objects'))return[{id:STORAGE}];if(q.includes('agent_card_profiles_v1'))return[{id:CARD}];return[];}
  throw Error(q);
 };
 const sql=async(strings,...values)=>{const q=strings.join('?');assert.match(q,/select id from storage\.objects/);return options.noRaw?[]:[{id:RAW}];};sql.begin=fn=>fn(tx);sql.json=x=>x;
 const service={storage:{from(bucket){assert.equal(bucket,'rona-portal-private');return{upload:async(path,body,opts)=>{uploads.push({path,body,opts});return{};},remove:async(paths)=>{removals.push(...paths);return{};}};}}};
 const api=createAgentCardService({sql,service,audit:async(...a)=>audits.push(a),nextAgentPersonId:async()=> 'AGP-TEST-NEW'});
 return{api,calls,writes,audits,uploads,removals};
}
function req(fields={},file=true,fileBytes=bytes){const f=new FormData();f.set('profile',JSON.stringify({kind:'LEGAL_ENTITY',name,country:'Test Country',tax:'SYNTH-TAX',registration:'SYNTH-REG',representative:'Synthetic Representative',contractNumber:'SYNTH-01',signed:file,kycAccepted:true,clients:[],...fields}));if(file)f.set('file',new File([fileBytes],'synthetic.pdf',{type:'application/pdf'}));return new Request('https://unit.invalid/',{method:'POST',body:f});}
test('exact frozen predecessor and independently verified PDF permit only newly allocated identities and storage; no history copied',async()=>{
 const f=fixture({clients:[{id:'synthetic-client-key',client_id:'RONA-C001'}]});const r=await f.api.create({user:U},req({clients:[{id:'RONA-C001',percent:4}]}));assert.deepEqual(r,{id:CARD,agentId:'S-017',signed:true});
 assert.equal(f.uploads.length,1);assert.equal(f.removals.length,0);assert.equal(f.writes.length,6);assert.ok(f.writes.every(x=>x.q.startsWith('insert into portal_private.')&&!x.q.includes('agent_user_bindings')&&!x.q.includes('agent_client_assignments')&&!x.q.includes('deal_terms')));
 const legal=f.writes.find(x=>x.q.includes('agent_legal_entities'));assert.ok(legal.values.includes('S-017')&&legal.values.includes(name)&&!legal.values.includes(OLD));
 const archive=f.writes.find(x=>x.q.includes('agent_agency_contract_documents'));assert.ok(archive.values.includes(NEW)&&archive.values.includes(STORAGE)&&archive.values.includes(SHA)&&!archive.values.includes(OLD_STORAGE));
 const card=f.writes.find(x=>x.q.includes('agent_card_profiles_v1'));assert.ok(card.values.includes(P)&&card.values.includes(NEW)&&card.values.includes(STORAGE)&&!card.values.includes(OLD));
 const link=f.writes.find(x=>x.q.includes('agent_card_client_links'));assert.ok(link.values.includes(CARD)&&link.values.includes('synthetic-client-key')&&link.values.includes(4));
 const guard=f.calls.find(x=>x.q.startsWith('select le.id'));assert.match(guard.q,/source_system='SOURCE_FREEZE_V5\/AGENT' and le.source_version='v0\.4'/);assert.match(guard.q,/lifecycle_state='ACTIVE' and le.authority_state='CONFIRMED'/);assert.match(guard.q,/not exists\(select 1 from portal_private.agent_card_profiles_v1/);assert.match(guard.q,/ub.status is distinct from 'REVOKED' or ub.revoked_at is null/);assert.match(guard.q,/for update of le/);
 const proof=f.calls.find(x=>x.q.startsWith('select d.id'));assert.ok(proof.values.filter(x=>x===SHA).length===2&&proof.values.filter(x=>x===bytes.length).length===2);assert.match(proof.q,/d.document_kind='AGENCY_CONTRACT'/);assert.match(proof.q,/join storage\.objects ob on ob.id=so.storage_object_id and ob.bucket_id=so.bucket_id and ob.name=so.object_name/);assert.match(proof.q,/so.storage_state='VERIFIED' and so.verified_by is not null and so.verified_at is not null/);assert.match(proof.q,/for share of d,so,ob/);
 assert.deepEqual(f.audits[0].at(-1).legacy_predecessor_evidence,{source_entity_id:OLD,source_document_id:DOC,source_storage_key:OLD_STORAGE,source_class:'SOURCE_FREEZE_V5/AGENT:v0.4',identity_reused:false,legacy_records_changed:false});
});
test('reject name-only, multiple matches, identifier-only, wrong source/status/current card/live binding, conflicting tax/reg, no/ambiguous/wrong-owner proof; cleanup tentative upload',async()=>{
 const cases=[
  [{},req({},false)],
  [{entities:[entity,{...entity,id:NEW}]},req()],
  [{entities:[{...entity,legal_name:'Different legal name',tax_identifier:'SYNTH-TAX'}]},req()],
  [{old:[]},req()],
  [{old:[{...entity,tax_identifier:'CONFLICT'}]},req()],
  [{old:[{...entity,registration_identifier:'CONFLICT'}]},req()],
  [{proof:[]},req()],
  [{proof:[{document_id:DOC,agent_legal_entity_key:NEW,storage_object_key:OLD_STORAGE}]},req()],
  [{proof:[{document_id:DOC,agent_legal_entity_key:OLD,storage_object_key:OLD_STORAGE},{document_id:RAW,agent_legal_entity_key:NEW,storage_object_key:STORAGE}]},req()],
 ];
 for(const [options,request] of cases){const f=fixture(options);await assert.rejects(f.api.create({user:U},request),/AGENT_LEGAL_ENTITY_ALREADY_EXISTS/);assert.equal(f.writes.length,0);assert.equal(f.audits.length,0);assert.deepEqual(f.removals,f.uploads.map(x=>x.path));}
});
test('new or duplicate current-card contract path and failed transaction maintain existing behavior and cleanup',async()=>{
 const normal=fixture({entities:[]});await normal.api.create({user:U},req());assert.equal(normal.calls.some(x=>x.q.startsWith('select d.id')),false);assert.equal(normal.audits[0].at(-1).legacy_predecessor_evidence,undefined);
 for(const options of [{duplicate:true},{failAt:'agent_card_profiles_v1'},{noRaw:true}]){const f=fixture(options);await assert.rejects(f.api.create({user:U},req()),/AGENT_CONTRACT_ALREADY_REGISTERED|SYNTHETIC_TX_FAILURE|STORAGE_OBJECT_ID_MISSING/);assert.equal(f.audits.length,0);assert.deepEqual(f.removals,f.uploads.map(x=>x.path));}
 const f=fixture();await assert.rejects(f.api.create({user:U},req({signed:false})),/BILATERAL_CONTRACT_CONFIRMATION_REQUIRED/);assert.equal(f.uploads.length,0);
});
