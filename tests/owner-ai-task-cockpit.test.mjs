import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
const source=readFileSync(new URL('../functions/portal/admin-operations-command-center-v11-owner-ai.js',import.meta.url),'utf8');
const runtime=source.match(/const OWNER_COCKPIT_RUNTIME=String\.raw`([\s\S]*?)`;/)[1];
const {buildOwnerCockpit,renderOwnerCockpit}=new Function(runtime+';return {buildOwnerCockpit,renderOwnerCockpit}')();
const task=(id,status='WAITING',role='FINANCE',extra={})=>({task_id:id,title:'Synthetic '+id,status,assigned_functional_role:role,...extra});
const dep=(id,extra={})=>({task_id:id,status:'OPEN',dependency_type:'ROLE',required_state:'HANDOFF_RESOLVED',source_ref:'example',...extra});
const snapshot=(tasks=[],dependencies=[],cockpit={})=>({tasks,aiOffice:{contract:'RONA_OWNER_AI_OFFICE_V1',dependencies,exceptionCockpits:[{cockpit}]}});
test('five groups and exact evidence, no generic waiting misclassification',()=>{
 const s=snapshot([task('A'),task('B','READY_FOR_APPROVAL'),task('C'),task('D'),task('E','WAITING','SYSTEM_ADMIN'),task('F'),task('F'),task('G','CLOSED')],[dep('A',{depends_on_role:'OWNER'}),dep('B',{dependency_type:'APPROVAL',depends_on_role:'OWNER'}),dep('D',{dependency_type:'EXTERNAL',depends_on_entity_type:'CLIENT'})],{WAITING_EXTERNAL:[{task_id:'C'},{task_id:'E'}],BLOCKED:[{task_id:'E',progress_record_id:'example-progress'}]});
 const model=buildOwnerCockpit(s);
 assert.deepEqual(model.groups.map(g=>g.rows.map(r=>r.id)),[['A'],['B'],['C','F'],['D'],['E']]);
 assert.equal(model.groups[2].rows[0].due,null);
 assert.equal(model.groups[2].rows[0].next,null);
 assert.ok(model.groups[4].rows[0].evidence.includes('COORDINATION:example-progress'));
});
test('blocked approval is not ready; partial snapshots marked; missing source fails closed',()=>{
 assert.equal(buildOwnerCockpit({}).ready,false);
 const m=buildOwnerCockpit(snapshot([task('A','READY_FOR_APPROVAL')],[dep('A',{dependency_type:'APPROVAL',depends_on_role:'OWNER'})],{BLOCKED:[{task_id:'A'}]}));
 assert.equal(m.groups[0].rows[0].id,'A');
 assert.equal(buildOwnerCockpit(snapshot(Array.from({length:200},(_,i)=>task('T'+i)))).partial,true);
});
test('read-only renderer fail closed and navigation works',()=>{
 const e=(tag,attrs,...children)=>({tag,attrs,children,style:{},append(...xs){this.children.push(...xs)}});
 const flatten=n=>[n,...n.children.flatMap(flatten)];
 const missing=renderOwnerCockpit(e,{},()=>{},null);
 assert.ok(flatten(missing).some(n=>n.attrs?.text?.includes('Нулевые значения')));
 let opened=null;
 const valid=renderOwnerCockpit(e,snapshot([task('X','IN_PROGRESS','FINANCE',{deal_id:'SYNTHETIC-DEAL'})]),r=>opened=r,null);
 flatten(valid).find(n=>n.tag==='button').attrs.onclick();
 assert.deepEqual(opened,{target:'deals',dealId:'SYNTHETIC-DEAL'});
 assert.ok(!flatten(valid).some(n=>n.attrs?.text?.startsWith('Срок:')));
});
test('existing owner center adapter integrates cockpit without a new endpoint',()=>{
 assert.match(source,/root\.append\(top,instruments,workspace,systemsBar,renderOwnerCockpit\(e,adminData\?\.operations,ronaOpsV10Open/);
 assert.doesNotMatch(runtime,/\b(fetch|post|mutate)\s*\(/);
});
