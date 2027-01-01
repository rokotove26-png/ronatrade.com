import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import {makeAgentRegister} from '../portal-src/ecosystem-v2/assets/agent-register-ui.js';

const asset = name => readFileSync(new URL('../portal-src/ecosystem-v2/assets/'+name, import.meta.url),'utf8');
const source = asset('admin-clients.js');
const css = asset('kartoteka-design-v2.css');
const renderSource = source.slice(source.indexOf('let listMarkup=new WeakMap()'),source.indexOf('\nasync function load(force='));
const classList = () => { const items=new Set(); return {add(name){items.add(name)},remove(name){items.delete(name)},contains(name){return items.has(name)}} };
const panel=()=>{
 let html='',children=[];
 return {dataset:{},classList:classList(),get innerHTML(){return children.length?children.map(n=>n.html).join(''):html},set innerHTML(value){html=value;children=[]},get children(){return children},replaceChildren(){this.innerHTML=''},append(n){n.parent=this;children.push(n)},replace(old,next){const i=children.indexOf(old);assert.ok(i>=0);next.parent=this;children.splice(i,1,next)},querySelector(q){return children.find(n=>q.includes('not(.agent-filing)')?!n.agent:q.includes('.agent-filing')?n.agent:false)||null}};
};
function template(){const node={content:{firstElementChild:null}};Object.defineProperty(node,'innerHTML',{set(html){const entries=Array.from(html.matchAll(/class="file-entry"/g),()=>({style:{}}));node.content.firstElementChild={html,agent:html.includes('agent-filing'),querySelector(q){return q==='.file-entry'?entries[0]||null:null},querySelectorAll(q){return q==='.file-entry'?entries:[]},replaceWith(next){this.parent.replace(this,next)}}}});return node;}

const click = (ui, dataset) => ui.event({type:'click',target:{closest(){return {dataset}}},preventDefault(){}});
const input = (ui, sel, attrs) => ui.event({type:'input',target:{closest(){return null},matches(name){return sel===name},...attrs}});

test('agent create and existing card use original right panel and return to unmodified client layout',async()=>{
 const L=panel(), C=panel(), R=panel(), body={dataset:{lens:'people'},classList:classList()};
 const stubDocument={body,querySelector(q){return {'#L':L,'#C':C,'#R':R}[q]||null},createElement(tag){assert.equal(tag,'template');return template()}};
 const sandbox={registryLiveWanted:false,syncRiskPanel(){},restoreDrawers(){},sizeRegistryRails(){},D:stubDocument,active:()=>true,error:'',loaded:true,mode:'list',C:()=>C,counts(){},hydrateCompanyLogos(){},fitFields(){},window:{},header:()=>'<header>Клиенты</header>',register:()=>'<article class="filing-reg">Картотека клиентов</article>',form:()=>'<form>Клиент</form>',card:()=>'<article>Досье клиента</article>',chosen(){}};
 const existingAgent={id:'a1',name:'Агент тест',agent_id:'T01',country:'KG',signed:false,clients:[]};
 const company={client_id:'c1',legal_name:'ООО Тест',lifecycle_state:'ACTIVE'};
 const ui=makeAgentRegister({read:async()=>({data:{agents:[existingAgent]}}),render:()=>sandbox.render(),companies:()=>[company],open(m){sandbox.mode=m;sandbox.render()},back(){sandbox.mode='list';sandbox.render()},esc:String,t:s=>s,pwText:s=>s});
 globalThis.window={RONA_ECOSYSTEM_SECTIONS:{I:{people:''}}};
 globalThis.document=stubDocument;
 sandbox.agentUI=ui; sandbox.agentControls=ui.controls; sandbox.agentCabinet=ui.cabinet;
 vm.createContext(sandbox);vm.runInContext(renderSource,sandbox);
 try{
 await ui.load();
 assert.ok(L.classList.contains('client-file-controls')); assert.ok(R.classList.contains('agent-file-controls')); assert.match(R.innerHTML,/Новый агент/);
 click(ui,{ar:'new'}); assert.equal(body.dataset.sub,'new'); assert.equal(L.innerHTML,''); assert.ok(!L.classList.contains('agent-side')); assert.ok(R.classList.contains('agent-side')); assert.ok(!R.classList.contains('agent-file-controls')); assert.match(R.innerHTML,/Агенты/); assert.match(C.innerHTML,/id="agent-card-create"/);
 for (const field of ['kind','name','country','tax','address','bank','account','bic','phone','email','contractNumber']) assert.ok(C.innerHTML.includes('name="'+field+'"'),field);
 assert.match(C.innerHTML,/type="submit" form="agent-card-create"/);
 assert.match(C.innerHTML,/data-ar="picker-toggle"/);assert.doesNotMatch(C.innerHTML,/data-ar-pick=|data-ar-percent=/);
 click(ui,{arWay:'docs'});assert.match(C.innerHTML,/Выбрано: 0/);assert.match(C.innerHTML,/data-ar-file/); assert.doesNotMatch(C.innerHTML,/data-ar-ocr-lang|data-ar="ocr-local"/); assert.ok(R.classList.contains('agent-side'));
 click(ui,{ar:'back'}); assert.equal(body.dataset.sub,'list'); assert.ok(!R.classList.contains('agent-side')); assert.ok(R.classList.contains('agent-file-controls')); assert.ok(L.classList.contains('client-file-controls'));
 click(ui,{arCard:'a1'}); assert.equal(body.dataset.sub,'card'); assert.ok(R.classList.contains('agent-side')); assert.match(C.innerHTML,/agent-dossier/); assert.equal(L.innerHTML,'');
 click(ui,{ar:'back'}); sandbox.mode='new';sandbox.render();assert.equal(R.innerHTML,''); assert.ok(!R.classList.contains('agent-side'));assert.match(L.innerHTML,/Клиенты/);assert.match(C.innerHTML,/Клиент/);
 sandbox.mode='card';sandbox.render(); assert.equal(R.innerHTML,'');assert.match(L.innerHTML,/Клиенты/);assert.match(C.innerHTML,/Досье клиента/);
 } finally {delete globalThis.window;delete globalThis.document}
});

test('mirror CSS only scoped to real agent panel, desktop columns mirrored, mobile sidebar precedes form',()=>{
 assert.match(css,/body\[data-role=admin\]\[data-lens=people\]:not\(\[data-sub=list\]\) main:has\(#R\.agent-side\)\{grid-template-columns:minmax\(0,1fr\) 18\.6rem\}/);
 assert.match(css,/body\[data-role=admin\]\[data-lens=people\]:not\(\[data-sub=list\]\) main>:empty\{display:none!important\}/);
 assert.match(css,/@media\(max-width:1100px\)\{[\s\S]*?>#R\.agent-side\{order:1\}/);
 assert.match(css,/>#C\{width:100%;order:2\}/);
 const html=readFileSync(new URL('../portal-src/ecosystem-v2/admin.html',import.meta.url),'utf8');
 for (const name of ['admin-clients.js','admin-client-glass.css','kartoteka-design-v2.css','kartoteka-motion-v2.js']) assert.ok(html.includes(name+'?v='+createHash('sha256').update(asset(name)).digest('hex').slice(0,12)));
});

test('independent initial registry responses preserve the already-painted filing cabinet and never restart opacity animation',()=>{
 const L=panel(), C=panel(), R=panel(), body={dataset:{lens:'people'},classList:classList()};
 const stubDocument={body,querySelector(q){return {'#L':L,'#C':C,'#R':R}[q]||null},createElement(tag){assert.equal(tag,'template');return template()}};
 let companyText='',agentText='';
 const mk=(kind,text)=>'<article class="filing-reg '+kind+'">'+(text?'<li class="file-entry">'+text+'</li>':'Загрузка…')+'</article>';
 const sandbox={registryLiveWanted:false,agentUI:null,syncRiskPanel(){},restoreDrawers(){},sizeRegistryRails(){},D:stubDocument,active:()=>true,error:'',loaded:true,mode:'list',C:()=>C,counts(){},hydrateCompanyLogos(){},fitFields(){},window:{},header:()=>'<header>Клиенты</header>',agentControls:()=>'<header>Агенты</header>',register:()=>mk('company-filing',companyText),agentCabinet:()=>mk('agent-filing',agentText)};
 vm.createContext(sandbox);vm.runInContext(renderSource,sandbox);
 sandbox.render();assert.equal(C.children.length,2);
 const emptyCompany=C.children[0],emptyAgent=C.children[1];sandbox.render();assert.equal(C.children[0],emptyCompany);assert.equal(C.children[1],emptyAgent);
 // Company response first; actual folders enter once, agent response doesn't remake them.
 companyText='Client A';sandbox.render();const company=C.children[0];assert.notEqual(company,emptyCompany);assert.equal(C.children[1],emptyAgent);assert.equal(company.querySelector('.file-entry').style.animation,undefined);
 agentText='Agent A';sandbox.render();const agent=C.children[1];assert.equal(C.children[0],company);assert.notEqual(agent,emptyAgent);assert.equal(agent.querySelector('.file-entry').style.animation,undefined);
 sandbox.render();assert.equal(C.children[0],company);assert.equal(C.children[1],agent);
 // Agent linkage changes company details: new folders are visible immediately, not faded from zero again.
 companyText='Client A • Agent A';sandbox.render();assert.notEqual(C.children[0],company);assert.equal(C.children[0].querySelector('.file-entry').style.animation,undefined);assert.equal(C.children[1],agent);
 // In the reverse response order, the already-painted agents remain unchanged.
 C.replaceChildren();companyText=agentText='';sandbox.render();agentText='Agent B';sandbox.render();const reverse=C.children[1];companyText='Client B';sandbox.render();assert.equal(C.children[1],reverse);assert.equal(C.children[0].querySelector('.file-entry').style.animation,undefined);
 assert.match(source,/enter\(\)\{[^}]*setupRiskLive\(\);render\(\);[\s\S]*?void refreshRegistryLive\(true\)/);
 assert.match(source,/if\(!alreadyPainted\)render\(\);let repaint=true;pending=/);
});
