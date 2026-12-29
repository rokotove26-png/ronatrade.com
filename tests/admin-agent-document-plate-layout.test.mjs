import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeAgentRegister} from '../portal-src/ecosystem-v2/assets/agent-register-ui.js';
const css=readFileSync(new URL('../portal-src/ecosystem-v2/assets/admin-client-glass.css',import.meta.url),'utf8');
const click=(ui,dataset)=>ui.event({type:'click',target:{closest(){return {dataset}}},preventDefault(){}});
const input=(ui,sel,attrs)=>ui.event({type:'input',target:{closest(){return null},matches(name){return sel===name},...attrs}});
const legends=s=>Array.from(s.matchAll(/<legend>([^<]+)<\/legend>/g)).map(x=>x[1]);
const fieldNames=s=>Array.from(s.matchAll(/\bname="([^"\s]+)"/g)).map(x=>x[1]).sort();
const formBody=s=>s.match(/<form id="agent-card-create" class="fset">([\s\S]*?)<\/form>/)[1];
test('document mode has two independent form stacks and manual fields/actions unchanged',async()=>{
 const ui=makeAgentRegister({read:async()=>({data:{agents:[]}}),render(){},companies:()=>[{client_id:'c1',legal_name:'ООО Тест',lifecycle_state:'ACTIVE'}],open(){},back(){},esc:String,t:s=>s,pwText:s=>s});
 globalThis.document={querySelector(){return null}};
 try {
 await ui.load(); click(ui,{ar:'new'});
 const manual=ui.form(),manualBody=formBody(manual);assert.deepEqual(legends(manualBody),['Агент','Банк','Контакты','Работа с RONA']);assert.doesNotMatch(manualBody,/agent-form-column/);
 click(ui,{ar:'picker-toggle'});assert.match(ui.form(),/data-ar-pick="c1"/);click(ui,{arPick:'c1'});input(ui,'[data-ar-percent]',{dataset:{arPercent:'c1'},value:'12.5'});
 click(ui,{arWay:'docs'});const docs=ui.form(),body=formBody(docs);
 const middle=body.split('<div class="agent-form-column agent-form-work">')[0],right=body.split('<div class="agent-form-column agent-form-work">')[1];
 assert.match(middle,/^<div class="agent-form-column agent-form-profile">/);assert.deepEqual(legends(middle),['Агент','Компании агента']);assert.deepEqual(legends(right),['Банк','Контакты','Работа с RONA']);
 assert.match(middle,/data-ar-percent="c1" value="12\.5"/);assert.match(middle,/data-ar-picker-search/);assert.doesNotMatch(middle,/name="contractNumber"/);assert.match(right,/name="contractNumber"/);assert.doesNotMatch(right,/data-ar-percent|agent-client-picker/);
 assert.deepEqual(fieldNames(body),fieldNames(manualBody));assert.match(docs,/data-ar-file/);assert.doesNotMatch(docs,/data-ar-ocr-lang|data-ar="ocr-local"/);assert.match(docs,/form="agent-card-create"/);
 click(ui,{arWay:'hand'});assert.deepEqual(legends(formBody(ui.form())),legends(manualBody));assert.match(ui.form(),/data-ar-percent="c1" value="12\.5"/);
 } finally {delete globalThis.document}
});
test('document stacks are independently sized, responsive, with no spanning fieldset rules',()=>{
 assert.match(css,/\.dos\.agent-editor\.from \.agent-form-column\{display:flex;flex-direction:column;gap:14px;min-width:0\}/);
 assert.match(css,/\.dos\.agent-editor\.from \.fset\{grid-template-rows:auto;align-items:start\}/);
 assert.match(css,/@media\(min-width:901px\)\{\s*[^}]*\.agent-editor\.from \.fset\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}/);
 assert.match(css,/@media\(max-width:900px\)\{\s*[^}]*\.agent-editor\.from \.fset\{grid-template-columns:minmax\(0,1fr\)\}/);
 assert.doesNotMatch(css,/\.agent-editor\.from \.fset fieldset:last-child\{grid-column:1\/-1/);
});
