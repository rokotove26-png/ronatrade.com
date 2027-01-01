import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeAgentRegister} from '../portal-src/ecosystem-v2/assets/agent-register-ui.js';
const css=readFileSync(new URL('../portal-src/ecosystem-v2/assets/kartoteka-design-v2.css',import.meta.url),'utf8');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const card={id:'a1',agent_id:'S-011',kind:'LEGAL_ENTITY',name:'Общество с ограниченной ответственностью «TEST» (ООО «TEST»)',country:'Узбекистан',address:'Тестовый адрес',tax:'TAX',registration:'REG',representative:'Имя представителя',profile:{phone:'PHONE',email:'safe@example.test',bank:'BANK',account:'ACCOUNT',bic:'SWIFT',contractFilename:'test.pdf'},kyc_state:'REVIEW',contract_number:'TEST-CONTRACT',signed:true,clients:[{id:'C01',name:'Клиент Тест',percent:'12.5'}]};
const click=(ui,dataset)=>ui.event({type:'click',target:{closest(){return {dataset}}},preventDefault(){}});
async function dossier(x){const ui=makeAgentRegister({read:async()=>({data:{agents:[x]}}),render(){},companies:()=>[],open(){},back(){},esc,t:s=>s,pwText:s=>s});await ui.load();click(ui,{arCard:x.id});return ui.dossier()}
test('agent saved dossier matches shared client geometry and includes actual profile, contract and assigned companies',async()=>{
 const html=await dossier(card);assert.match(html,/class="dos dossier-card agent-dossier"/);assert.match(html,/<h1>TEST<\/h1>/);assert.match(html,/class="mono company-logo"/);assert.match(html,/S-011/);assert.match(html,/Узбекистан/);assert.match(html,/data-ar="edit">Изменить/);
 assert.deepEqual(Array.from(html.matchAll(/<section class="blk (b\d)"><header><h2>([^<]+)<\/h2>/g)).map(m=>m.slice(1)),[['b1','Сведения и реквизиты'],['b2','Проверка KYC'],['b6','Доступ в кабинет'],['b7','История'],['b3','Договоры'],['b4','Закреплённые компании'],['b5','Заявки и сделки']]);
 for(const field of ['Тестовый адрес','TAX','REG','Имя представителя','PHONE','safe@example.test','BANK','ACCOUNT','SWIFT','TEST-CONTRACT','Клиент Тест','C01','12.5%','На проверке'])assert.ok(html.includes(field),field);
 assert.match(html,/href="\/portal\/admin-authority\/agents\/cards\/a1\/contract">Скачать PDF/);
 assert.match(html,/<div class="figs"><div><b>1<\/b><span>Закреплённые компании<\/span><\/div><div><b>1<\/b><span>Подписанный договор<\/span><\/div><div class="nil"><b>—<\/b><span>Сделки в работе<\/span><\/div><div class="nil"><b>—<\/b><span>Вознаграждения/);
 assert.equal((html.match(/Сведения не переданы реестром/g)||[]).length,3);assert.doesNotMatch(html,/Пользователей пока нет|Нет записей|Заявок и сделок пока нет/);
});
test('no fabricated KYC, users, contract download, history or percentages; escaping remains safe',async()=>{
 const html=await dossier({...card,kind:'INDIVIDUAL',name:'Иван <script>alert(1)</script>',registration:null,representative:null,profile:{},kyc_state:undefined,contract_number:null,signed:false,clients:[{id:'C02',name:'<img onerror=x>',percent:null}],users:[],history:[]});
 assert.match(html,/Иван &lt;script&gt;/);assert.match(html,/&lt;img onerror=x&gt;/);assert.doesNotMatch(html,/<script>|<img onerror|\/contract"|KYC пройден|null%|undefined%/);assert.match(html,/Статус не подтверждён/);assert.match(html,/Пользователей пока нет/);assert.match(html,/Нет записей/);
});
test('actual access and history records are displayed only when projection provides them',async()=>{
 const html=await dossier({...card,users:[{name:'Пользователь Тест',login:'test-login',status:'ACTIVE'}],history:[{at:'2026-12-29T04:00:00Z',action:'ADMIN_AGENT_CARD_CREATED'}],deals:[{id:'TEST-DEAL',status:'ACTIVE'}]});
 for(const field of ['Пользователь Тест','test-login','ACTIVE','29.12.2026','Создана карточка агента','TEST-DEAL'])assert.ok(html.includes(field),field);
 assert.doesNotMatch(html,/Сведения не переданы реестром/);
});
test('saved agent dossier cobalt overrides are scoped and reuse shared client class geometry',()=>{
 assert.match(css,/\.dos\[data-w=ag\]\{--a:var\(--ag\)\}/);
 assert.match(css,/\.dos\[data-w=co\]\{--a:var\(--co\)\}/);
 assert.match(css,/\.dos\[data-w\]>.tab\{[^}]*width:6\.4rem/);
 assert.match(css,/\.dos \.blks\{display:grid;grid-template-columns:1\.12fr 1fr 1fr/);
 assert.match(css,/\.dos\[data-w\] :is\(\.blk,\.fset fieldset,\.kit\)\{background:linear-gradient\(165deg/);

});
test('agent dossier and side use the normal compact title, active contacts and real client card links',async()=>{
 const ui=makeAgentRegister({read:async()=>({data:{agents:[card]}}),render(){},companies:()=>[{client_id:'C01',legal_name:'Клиент Тест',lifecycle_state:'ACTIVE'}],open(){},back(){},esc,t:s=>s,pwText:s=>s});
 globalThis.window={RONA_ECOSYSTEM_SECTIONS:{I:{people:''}}};
 try{await ui.load();click(ui,{arCard:card.id});assert.match(ui.dossier(),/href="mailto:safe@example\.test"/);assert.match(ui.dossier(),/data-company="C01"/);assert.match(ui.side(),/<b title="[^"]+">TEST<\/b>/);}finally{delete globalThis.window}
});
test('agent access controls arise only from the exact per-card and per-user capabilities',async()=>{
 const x={...card,users:[{id:'u1',name:'Test',login:'test',status:'ACTIVE',access_actions:['password','block']}]};
 let html=await dossier(x);
 assert.match(html,/data-ar="access-password" data-ar-user="u1"/);assert.match(html,/data-ar="access-block" data-ar-user="u1"/);assert.doesNotMatch(html,/data-ar="access-unblock"|data-ar="access-create"/);
 html=await dossier({...card,access_actions:['create'],users:[]});assert.match(html,/data-ar="access-create"/);
 html=await dossier({...card,users:[{id:'u1',name:'Test',login:'test',status:'ACTIVE'}]});assert.doesNotMatch(html,/data-ar="access-(password|block|unblock|create)"/);
});
test('agent cabinet handoff uses the existing exact AGP scope and does not create access',async()=>{
 const x={...card,agent_person_id:'AGP-TEST',users:[],access_actions:['create'],kyc_state:'PASSED',kyc_source:'OWNER_ADMIN_ATTESTATION'};
 const calls=[];let handler;let redirected='';
 const ui=makeAgentRegister({read:async(path)=>{calls.push(path);return path==='/agents/cards'?{data:{agents:[x]}}:{data:{subjectMode:'ADMIN_ENTITY',users:[],canImpersonate:true}}},render(){},companies:()=>[],open(){},back(){},esc,t:s=>s,pwText:s=>s,sharedDialog(_title,_body,cb){handler=cb},sharedPost:async(path,body)=>{calls.push([path,body]);return {targetPath:'/portal/agent',impersonation:{id:'qa'}}}});
 globalThis.document={querySelector(){return null}};globalThis.location={assign(v){redirected=v}};
 try{await ui.load();click(ui,{arCard:x.id});assert.match(ui.dossier(),/data-ar="enter-agent">Кабинет агента/);assert.match(ui.dossier(),/Подтверждён администратором/);click(ui,{ar:'enter-agent'});await new Promise(r=>setImmediate(r));assert.equal(calls[1],'/impersonation/targets/agent/AGP-TEST');assert.equal(calls.length,2);await handler({get(){return null}});assert.deepEqual(calls[2],['/impersonation/start',{kind:'AGENT',entityId:'AGP-TEST',targetPortalUserId:null}]);assert.equal(redirected,'/portal/agent?impSession=qa');}finally{delete globalThis.document;delete globalThis.location}
});
