import test from 'node:test';
import assert from 'node:assert/strict';
import {financePolicyContext,financePolicyRequest,financePolicyDetail,annotateFinanceHistory,bootstrapV2} from '../../supabase/functions/rona-mcp-gateway/state-projection.mjs';
const ctx={role:'FINANCE',identity_id:'AI-FINANCE',server_slug:'rona-mcp-finance-pilot',scope:'mcp:read mcp:coordinate'};
const req=new Request('https://example.invalid/finance-pilot/mcp');
const args={domain:'tasks',policy_key:'FINANCE_LK_CANONICAL_ORDER'};
const p={policy_key:args.policy_key,policy_id:'FINANCE_LK_CANONICAL_ORDER_V3',version:3,policy:{rule:'synthetic fixture'}};
const governance={policy_key:'RONA_AI_OFFICE_STANDING_GOVERNANCE',policy_id:'GOV_FIXTURE',version:1,policy:{rule:'source locked'}};
const data={functional_role:'FINANCE',identity_profile:{identity_id:'AI-FINANCE'},checkpoint:{state_version:42},global_role_policies:[p,governance]};
test('exact role, identity, scope and route required',()=>{
 assert.equal(financePolicyRequest(ctx,req,args),true);
 for(const c of [{...ctx,role:'LEGAL'},{...ctx,identity_id:'AI-LEGAL'},{...ctx,server_slug:'rona-mcp-finance'},{...ctx,scope:'mcp:coordinate'}]) assert.equal(financePolicyRequest(c,req,args),false);
 assert.equal(financePolicyRequest(ctx,new Request('https://example.invalid/legal-pilot/mcp'),args),false);
 for(const a of [{...args,domain:'payments'},{...args,role:'LEGAL'},{...args,policy_key:'../x'},{}]) assert.equal(financePolicyRequest(ctx,req,a),false);
});
test('exact policy without history or new authority',()=>{
 const r=financePolicyDetail(data,ctx,args.policy_key);
 assert.deepEqual(r.policy,p);assert.equal(r.state_version,42);
 assert.deepEqual(r.policy_index.map(x=>x.policy_key),[p.policy_key,governance.policy_key]);
 assert.equal(r.execution_authorized_by_read,false);assert.equal('active_tasks' in r,false);
 assert.throws(()=>financePolicyDetail(data,ctx,'UNKNOWN_POLICY'),/ROLE_POLICY_NOT_FOUND/);
 assert.throws(()=>financePolicyDetail({...data,global_role_policies:[p,p]},ctx,args.policy_key),/ROLE_POLICY_CONFLICT/);
 assert.throws(()=>financePolicyDetail({...data,functional_role:'LEGAL'},ctx,args.policy_key),/RUNTIME_IDENTITY_MISMATCH/);
});
test('additive argument; no new tools or write authority',()=>{
 const tools=[{name:'history',description:'History',inputSchema:{type:'object',properties:{domain:{type:'string'}}}},{name:'business_change_proposal_submit',description:'Proposal'},{name:'functional_conclusion_submit',description:'Conclusion'}];
 const before=structuredClone(tools);annotateFinanceHistory(tools,ctx);
 assert.deepEqual(tools.map(x=>x.name),before.map(x=>x.name));assert.ok(tools[0].inputSchema.properties.policy_key);
 assert.ok(tools[1].description.includes('PAYMENTS_V7_MATERIALIZE'));
 const other=structuredClone(before);annotateFinanceHistory(other,{...ctx,role:'LEGAL'});assert.deepEqual(other,before);
});
test('Finance bootstrap is bounded; legacy roles unchanged',()=>{
 const registry={source_of_truth:'GATEWAY_ROLE_REGISTRY',registered:{names:['history']},enabled:{names:['history']},authorized:{names:['history']}};
 const r=bootstrapV2(data,ctx,registry);
 assert.deepEqual(r.result.next.arguments,args);assert.equal(r.finance_policy_read_mode,'ONE_POLICY_PER_CALL');
 assert.deepEqual(bootstrapV2(data,{...ctx,server_slug:'rona-mcp-finance'},registry).result.next.arguments,{domain:'tasks'});
});