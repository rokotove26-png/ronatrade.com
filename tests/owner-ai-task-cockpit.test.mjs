import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
const source=readFileSync(new URL('../functions/portal/admin-owner-task-cockpit-v1.js',import.meta.url),'utf8');
const runtime=source.match(/const OWNER_COCKPIT_RUNTIME=String\.raw`([\s\S]*?)`;/)[1];
const {buildOwnerCockpit,renderOwnerCockpit}=new Function(runtime+';return {buildOwnerCockpit,renderOwnerCockpit}')();
const task=(id,status='WAITING',role='FINANCE',extra={})=>({task_id:id,title:'Synthetic '+id,status,assigned_functional_role:role,...extra});
const dep=(id,extra={})=>({task_id:id,status:'OPEN',dependency_type:'ROLE',required_state:'HANDOFF_RESOLVED',source_ref:'example',...extra});
const snapshot=(tasks=[],dependencies=[],cockpit={})=>({tasks,aiOffice:{contract:'RONA_OWNER_AI_OFFICE_V1',dependencies,exceptionCockpits:[{cockpit}]}});
test('five groups and exact evidence, no generic waiting misclassification',()=>{
 const s=snapshot([task('A'),task('B','DECIDED'),task('C'),task('D'),task('E','WAITING','SYSTEM_ADMIN'),task('F'),task('F'),task('G','CLOSED')],[dep('A',{depends_on_role:'OWNER'}),dep('B',{dependency_type:'APPROVAL',depends_on_role:'OWNER'}),dep('D',{dependency_type:'EXTERNAL',depends_on_entity_type:'CLIENT'})],{WAITING_EXTERNAL:[{task_id:'C'},{task_id:'E'}],BLOCKED:[{task_id:'E',progress_record_id:'example-progress'}]});
 const model=buildOwnerCockpit(s);
 assert.deepEqual(model.groups.map(g=>g.rows.map(r=>r.id)),[['A'],['B'],['C','F'],['D'],['E']]);
 assert.equal(model.groups[2].rows[0].due,null);
 assert.equal(model.groups[2].rows[0].next,null);
 assert.ok(model.groups[4].rows[0].evidence.includes('COORDINATION:example-progress'));
});
test('blocked approval is not ready; partial snapshots marked; missing source fails closed',()=>{
 assert.equal(buildOwnerCockpit({}).ready,false);
 const m=buildOwnerCockpit(snapshot([task('A','DECIDED')],[dep('A',{dependency_type:'APPROVAL',depends_on_role:'OWNER'})],{BLOCKED:[{task_id:'A'}]}));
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
 assert.match(source,/root\.append\(top,instruments,workspace,systemsBar,renderOwnerCockpit\(e,snap\?\.ownerTaskCockpit,ronaOpsV10Open/);
 assert.doesNotMatch(runtime,/\b(fetch|post|mutate)\s*\(/);
});

test('only exact source-confirmed financial hold pairs share one card',()=>{
 const candidate=(id,type,ref)=>({task_id:id,event_id:'EVT-'+id,event_type:type,entity_ref:ref,source_ref:'PORTAL_REVERSE_EVENT:EVT-'+id,recommended_action:'REVIEW'});
 const payment='PAYMENT_EXPECTATION_CANCELLATION_FINANCIAL_HOLD',deal='DEAL_CANCELLATION_FINANCIAL_HOLD';
 const eventTask=(id,extra={})=>task(id,'WAITING','OPERATIONS_DIRECTOR',{source_type:'PORTAL_REVERSE_EVENT',source_object_id:'EVT-'+id,...extra});
 const s=snapshot([eventTask('A'),eventTask('B'),eventTask('C'),eventTask('D',{source_object_id:'OTHER'}),eventTask('E')],[],{RECONCILIATION_CANDIDATES:[candidate('A',payment,'PAYMENT_EXPECTATION:DEAL-EXAMPLE'),candidate('B',deal,'DEAL:DEAL-EXAMPLE'),candidate('C',payment,'PAYMENT_EXPECTATION:DEAL-UNRELATED'),candidate('D',deal,'DEAL:DEAL-UNRELATED'),candidate('E',deal,'DEAL:DEAL-OTHER')]});
 const group=buildOwnerCockpit(s).groups[2];
 assert.equal(group.rows.length,5);
 assert.equal(group.cards.length,4);
 assert.deepEqual(group.cards[0].children.map(x=>x.id),['B','A']);
 assert.ok(group.cards[0].children.every(x=>x.status==='WAITING'&&x.next==='REVIEW'&&x.evidence.length));
 assert.equal(group.cards[1].id,'C');
});
test('ambiguous pair does not hide any task',()=>{
 const eventTask=id=>task(id,'WAITING','OPERATIONS_DIRECTOR',{source_type:'PORTAL_REVERSE_EVENT',source_object_id:'EVT-'+id});
 const candidate=(id,pay)=>({task_id:id,event_id:'EVT-'+id,event_type:pay?'PAYMENT_EXPECTATION_CANCELLATION_FINANCIAL_HOLD':'DEAL_CANCELLATION_FINANCIAL_HOLD',entity_ref:(pay?'PAYMENT_EXPECTATION:':'DEAL:')+'DEAL-EXAMPLE',source_ref:'PORTAL_REVERSE_EVENT:EVT-'+id});
 const group=buildOwnerCockpit(snapshot(['X','Y','Z'].map(eventTask),[],{RECONCILIATION_CANDIDATES:[candidate('X',true),candidate('Y',false),candidate('Z',true)]})).groups[2];
 assert.equal(group.cards.length,3);
});

test('partial dependency projection never implies ready for approval',()=>{
 const dependencies=[dep('A',{dependency_type:'APPROVAL',depends_on_role:'OWNER'}),...Array.from({length:199},(_,i)=>dep('T'+i))];
 const model=buildOwnerCockpit(snapshot([task('A','DECIDED')],dependencies));
 assert.equal(model.partial,true);
 assert.equal(model.groups[1].rows.length,0);
 assert.equal(model.groups[0].rows[0].id,'A');
});

test('release keeps the original V10 direct import and exactly one V10 render before cockpit',()=>{
 const main=readFileSync(new URL('../functions/portal/admin-main-ui-current.js',import.meta.url),'utf8');
 assert.match(main,/import \{ patchAdminOperationsCommandCenterV10Clean, OPERATIONS_COMMAND_CENTER_VERSION \} from '\.\/admin-operations-command-center-v10-clean\.js'/);
 assert.match(main,/patchAdminOwnerTaskCockpit\(patchAdminOperationsCommandCenterV10Clean\(/);
 assert.equal((main.match(/patchAdminOperationsCommandCenterV10Clean\(/g)||[]).length,1);
 assert.doesNotMatch(source,/patchV10\(/);
});
