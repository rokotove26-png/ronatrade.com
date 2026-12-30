import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readCurrentAgentDirectory} from '../supabase/functions/rona-portal-api/agent-card-directory-projection.mjs';
const person='10000000-0000-4000-8000-000000000001',legal='20000000-0000-4000-8000-000000000002',identity={agent_person_key:person,agent_legal_entity_key:legal};
function fake(rows){let captured;return {db:async(strings,...args)=>{captured={sql:strings.join('?'),args};return rows},get capture(){return captured}}}
test('current directory is exact-card scoped and not a grant to new deals',async()=>{
 const f=fake([{card_count:1,client_id:'TEST-C1',client_name:'Synthetic company',registration_country:'ZZ',agent_legal_entity_id:'TEST-A',legal_name:'Synthetic agent'},{card_count:1,client_id:'TEST-C2',client_name:'Another synthetic company',registration_country:'ZZ',bank:'do not expose',account:'do not expose',commission_percent:25}]);
 const r=await readCurrentAgentDirectory(f.db,identity,false,new Map([['TEST-C1',['TEST-D1']],['UNRELATED',['OTHER-DEAL']]]));
 assert.deepEqual(f.capture.args,[person,false,legal]);assert.match(f.capture.sql,/ac\.agent_person_key=\?::uuid/);assert.match(f.capture.sql,/agent_legal_entity_key is not distinct from \?::uuid/);assert.match(f.capture.sql,/l\.agent_card_key=ch\.id/);assert.match(f.capture.sql,/cl\.lifecycle_state='ACTIVE'/);assert.match(f.capture.sql,/client_card_profiles/);assert.doesNotMatch(f.capture.sql,/agent_client_assignments|bank|commission_percent|insert|update|delete/i);
 assert.deepEqual(r,{status:'READY',clients:[{clientId:'TEST-C1',name:'Synthetic company',country:'ZZ',deals:['TEST-D1'],contract:null},{clientId:'TEST-C2',name:'Another synthetic company',country:'ZZ',deals:[],contract:null}],legalEntity:{id:'TEST-A',name:'Synthetic agent'}});
});
test('admin entity preview exact person and ambiguity fail closed',async()=>{
 const f=fake([{card_count:2,client_id:'MUST_NOT_LEAK',client_name:'Forbidden'}]);const r=await readCurrentAgentDirectory(f.db,{agent_person_key:person,agent_legal_entity_key:null},true,new Map());assert.deepEqual(f.capture.args,[person,true,null]);assert.deepEqual(r,{status:'AMBIGUOUS',clients:[],legalEntity:null});
 const g=fake([{card_count:0}]);assert.deepEqual(await readCurrentAgentDirectory(g.db,identity,false),{status:'NOT_AVAILABLE',clients:[],legalEntity:null});
});
test('invalid person never queries and an exact card with no links has a real empty directory',async()=>{
 const f=fake([{card_count:1,client_id:null}]);assert.deepEqual(await readCurrentAgentDirectory(f.db,{agent_person_key:'bad'},false),{status:'NOT_AVAILABLE',clients:[],legalEntity:null});assert.equal(f.capture,undefined);
 assert.deepEqual(await readCurrentAgentDirectory(f.db,identity,false),{status:'READY',clients:[],legalEntity:null});
});
test('both server projections explicitly whitelist the directory and keep legacy clients separate',()=>{
 const backend=readFileSync('supabase/functions/rona-portal-api/index.ts','utf8'),proxy=readFileSync('functions/portal/api/[[path]].js','utf8'),agent=readFileSync('supabase/functions/rona-portal-api/agent.ts','utf8');
 assert.match(agent,/directory=await readCurrentAgentDirectory\(sql,identity,isAdminEntityAgent\(c\),new Map\(\)\)/);const bootstrap=agent.slice(agent.indexOf('export async function agentBootstrap'));assert.doesNotMatch(bootstrap,/agent_client_assignments|agent_deal_terms|agentDocuments\(/);assert.match(bootstrap,/clients:\[\],deals:\[\]/);
 assert.match(backend,/directoryClients:data\.directoryStatus==="READY"/);assert.match(proxy,/directoryStatus==='READY'&&Array\.isArray\(data\?\.directoryClients\)/);
});

test('new working agent scope has no legacy company/deal/storage fallback; admin directory also uses new card links only',()=>{
 const scope=readFileSync('supabase/functions/rona-portal-api/shared.ts','utf8'),section=scope.slice(scope.indexOf('if(c.roles.includes("AGENT")){'),scope.indexOf('return{client_ids:'));
 assert.match(section,/agent_card_profiles_v1/);assert.doesNotMatch(section,/agent_client_assignments|agent_deal_terms|clients\.add|contracts\.add|deals\.add/);
 const admin=readFileSync('portal-src/ecosystem-v2/assets/admin-clients.js','utf8');assert.match(admin,/const directoryAgents=x=>agentUI\?\.clientAgents\(x.client_id\)\|\|\[\]/);assert.doesNotMatch(admin,/\.\.\.\(x\.agents\|\|\[\]\)/);
 const route=readFileSync('supabase/functions/rona-portal-api/index.ts','utf8');for(const call of ['await agentDocument(c,','await agentPayment(c,','await agentStorageObject(c,'])assert.ok(!route.includes(call));
});
