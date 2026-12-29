import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import {makeAgentRegister} from '../portal-src/ecosystem-v2/assets/agent-register-ui.js';

const asset = name => readFileSync(new URL('../portal-src/ecosystem-v2/assets/'+name, import.meta.url),'utf8');
const source = asset('admin-clients.js');
const css = asset('admin-client-glass.css');
const renderSource = source.match(/^function render\(\).*$/m)[0];
const classList = () => { const items=new Set(); return {add(name){items.add(name)},remove(name){items.delete(name)},contains(name){return items.has(name)}} };
const panel=()=>({classList:classList(),innerHTML:'',replaceChildren(){this.innerHTML=''}});
const click = (ui, dataset) => ui.event({type:'click',target:{closest(){return {dataset}}},preventDefault(){}});
const input = (ui, sel, attrs) => ui.event({type:'input',target:{closest(){return null},matches(name){return sel===name},...attrs}});

test('agent create and existing card use original right panel and return to unmodified client layout',async()=>{
 const L=panel(), C=panel(), R=panel(), body={dataset:{lens:'people'},classList:classList()};
 const stubDocument={body,querySelector(q){return {'#L':L,'#C':C,'#R':R}[q]||null}};
 const sandbox={D:stubDocument,active:()=>true,error:'',loaded:true,mode:'list',C:()=>C,counts(){},hydrateCompanyLogos(){},fitFields(){},window:{},header:()=>'<header>Клиенты</header>',register:()=>'<article>Картотека клиентов</article>',form:()=>'<form>Клиент</form>',card:()=>'<article>Досье клиента</article>',chosen(){}};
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
 click(ui,{ar:'picker-toggle'}); assert.match(C.innerHTML,/data-ar-pick="c1"/);
 click(ui,{arPick:'c1'}); input(ui,'[data-ar-percent]',{dataset:{arPercent:'c1'},value:'12.5'}); click(ui,{arWay:'docs'}); assert.match(C.innerHTML,/data-ar-percent="c1" value="12\.5"/); assert.match(C.innerHTML,/data-ar-file/); assert.match(C.innerHTML,/data-ar-ocr-lang/); assert.ok(R.classList.contains('agent-side'));
 click(ui,{ar:'back'}); assert.equal(body.dataset.sub,'list'); assert.ok(!R.classList.contains('agent-side')); assert.ok(R.classList.contains('agent-file-controls')); assert.ok(L.classList.contains('client-file-controls'));
 click(ui,{arCard:'a1'}); assert.equal(body.dataset.sub,'card'); assert.ok(R.classList.contains('agent-side')); assert.match(C.innerHTML,/agent-dossier/); assert.equal(L.innerHTML,'');
 click(ui,{ar:'back'}); sandbox.mode='new';sandbox.render();assert.equal(R.innerHTML,''); assert.ok(!R.classList.contains('agent-side'));assert.match(L.innerHTML,/Клиенты/);assert.match(C.innerHTML,/Клиент/);
 sandbox.mode='card';sandbox.render(); assert.equal(R.innerHTML,'');assert.match(L.innerHTML,/Клиенты/);assert.match(C.innerHTML,/Досье клиента/);
 } finally {delete globalThis.window;delete globalThis.document}
});

test('mirror CSS only scoped to real agent panel, desktop columns mirrored, mobile sidebar precedes form',()=>{
 const tail=css.split('/* Agent detail: mirror')[1];assert.ok(tail);
 assert.match(tail,/main:has\(> #R\.agent-side\)>#L\{display:none\}/);
 assert.match(tail,/main>#R\.agent-side\{display:flex/);
 assert.match(tail,/@media\(min-width:901px\)\{[\s\S]*?grid-template-columns:minmax\(0,1fr\) var\(--side\)/);
 assert.match(tail,/>#C\{grid-column:1;grid-row:1\}/);
 assert.match(tail,/>#R\.agent-side\{grid-column:2;grid-row:1\}/);
 assert.match(tail,/@media\(max-width:900px\)\{[\s\S]*?>#R\.agent-side\{order:-1/);
 const html=readFileSync(new URL('../portal-src/ecosystem-v2/admin.html',import.meta.url),'utf8');
 for (const name of ['admin-clients.js','admin-client-glass.css']) assert.ok(html.includes(name+'?v='+createHash('sha256').update(asset(name)).digest('hex').slice(0,12)));
});
