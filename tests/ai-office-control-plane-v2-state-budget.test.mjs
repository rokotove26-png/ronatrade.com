import test from 'node:test';
import assert from 'node:assert/strict';
import {compactEnvelope} from '../supabase/functions/rona-mcp-gateway/state-projection.mjs';
for (const role of ['SYSTEM_ADMIN','FINANCE']) {
  test(role+' retains full policy index and tool authority as owner policy registry grows',()=>{
    const ctx={role,identity_id:'AI-'+role.replaceAll('_','-'),server_slug:'rona-mcp-'+role.toLowerCase().replaceAll('_','-')+'-pilot',scope:'mcp:read mcp:coordinate'};
    const registry={source_of_truth:'GATEWAY_ROLE_REGISTRY',registered:{names:['current_state','history','task_progress_submit']},enabled:{names:['current_state','history','task_progress_submit']},authorized:{names:['current_state','history','task_progress_submit']},client_visible:{reference_names:Array.from({length:60},(_,i)=>'reference_'+i)}};
    const policies=Array.from({length:25},(_,i)=>({policy_key:'POLICY_'+i,policy_id:'POLICY_'+i+'_V1_'+role,version:1,scope:'GLOBAL_'+role+'_ROLE',task_scoped:false,effective_at:'2026-12-01T00:00:00Z',authority_kind:'OWNER_INSTRUCTION',functional_role:role,owner_instruction_ref:'OWNER_INSTRUCTION:2026-12-01:'+('long_source_'.repeat(12))+i,policy:{full:'full policy remains in history'}}));
    if(role==='FINANCE') policies[0].policy_key='FINANCE_LK_CANONICAL_ORDER';
    const data={functional_role:role,identity_profile:{identity_id:ctx.identity_id},checkpoint:{functional_role:role,state_version:123,blockers:['PRESERVE_BLOCKER'],pending_actions:[{action:'HOLD',status:'HOLD'}],open_delta:[{scope:'STAGE2B',status:'HOLD'}],metadata:{historic:'x'.repeat(10000)},canonical_sources:[{ref:'historic',sha:'y'.repeat(4000)}]},global_role_policies:policies,active_tasks:Array.from({length:25},(_,i)=>({task_id:'TASK-'+i,title:'task title '.repeat(40),status:'WAITING',priority:'HIGH',authority_domain:'TECHNICAL',updated_at:'2026-12-01T00:00:00Z',description:'z'.repeat(300)})),coordination:{records:Array.from({length:20},(_,i)=>({record_id:'coord-'+i,status:'REQUESTED'}))},state_conflicts:[{code:'PRESERVE_CONFLICT'}],routing_capabilities:{detail:'r'.repeat(5000)},bootstrap:{procedure:['READ_CURRENT_STATE','READ_GLOBAL_ROLE_POLICIES']},technical_live_sources:{repository_main:{sha:'live-source'}}};
    const payload={ok:true,role,identity_id:ctx.identity_id,data};
    const before=structuredClone(payload);
    const envelope={jsonrpc:'2.0',id:1,result:{content:[{type:'text',text:JSON.stringify(payload)}]}};
    const out=compactEnvelope(envelope,payload,ctx,structuredClone(registry));
    assert.ok(new TextEncoder().encode(JSON.stringify(out)).length<=24000);
    assert.notEqual(out.result.isError,true);
    const p=JSON.parse(out.result.content[0].text);
    assert.equal(p.ok,true);assert.equal(p.identity_id,ctx.identity_id);
    assert.equal(p.data.checkpoint.state_version,123);
    assert.deepEqual(p.data.checkpoint.blockers,data.checkpoint.blockers);
    assert.deepEqual(p.data.checkpoint.pending_actions,data.checkpoint.pending_actions);
    assert.deepEqual(p.data.state_conflicts,data.state_conflicts);
    assert.deepEqual(p.data.tool_registry.authorized,registry.authorized);
    assert.deepEqual(p.data.global_role_policies.map(x=>[x.policy_key,x.version]),policies.map(x=>[x.policy_key,x.version]));
    assert.equal(p.data.bootstrap.result.status,'DETAIL_REQUIRED');
    assert.equal(p.data.bootstrap.result.checks.execution,'NOT_YET_AUTHORIZED_BY_THIS_CHECK');
    assert.deepEqual(payload,before);
  });
}
