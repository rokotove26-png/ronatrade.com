import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeAgentRegister} from '../portal-src/ecosystem-v2/assets/agent-register-ui.js';
const css=readFileSync(new URL('../portal-src/ecosystem-v2/assets/kartoteka-design-v2.css',import.meta.url),'utf8');
const click=(ui,dataset)=>ui.event({type:'click',target:{closest(){return {dataset}}},preventDefault(){}});
const input=(ui,sel,attrs)=>ui.event({type:'input',target:{closest(){return null},matches(name){return sel===name},...attrs}});
const legends=s=>Array.from(s.matchAll(/<legend>([^<]+)<\/legend>/g)).map(x=>x[1]);
const fieldNames=s=>Array.from(s.matchAll(/\bname="([^"\s]+)"/g)).map(x=>x[1]).sort();
const formBody=s=>s.match(/<form id="agent-card-create" class="fset">([\s\S]*?)<\/form>/)[1];
test('new document mode has kit and four source fieldsets, Work directly below Agent; manual fields/actions unchanged',async()=>{
 const ui=makeAgentRegister({read:async()=>({data:{agents:[]}}),render(){},companies:()=>[{client_id:'c1',legal_name:'ООО Тест',lifecycle_state:'ACTIVE'}],open(){},back(){},esc:String,t:s=>s,pwText:s=>s});
 globalThis.document={querySelector(){return null}};
 try {
 await ui.load(); click(ui,{ar:'new'});
 const manual=ui.form(),manualBody=formBody(manual);assert.deepEqual(legends(manualBody),['Агент','Работа с RONA','Банк','Контакты']);assert.doesNotMatch(manualBody,/agent-form-column/);
 assert.match(ui.form(),/data-ar="picker-toggle"/);assert.doesNotMatch(ui.form(),/data-ar-pick=|data-ar-percent=|data-ar-picker-search/);
 click(ui,{arWay:'docs'});const docs=ui.form(),body=formBody(docs);
 assert.match(body,/^<div class="kit">/);assert.deepEqual(legends(body),['Агент','Работа с RONA','Банк','Контакты']);
 assert.deepEqual([...body.matchAll(/<fieldset class="(f[1-4])">/g)].map(x=>x[1]),['f1','f4','f2','f3']);
 assert.match(body,/<div class="new-card-primary"><fieldset class="f1">[\s\S]*?<\/fieldset><fieldset class="f4">[\s\S]*?<\/fieldset><\/div><fieldset class="f2">/);
 assert.match(body,/<fieldset class="f4">[\s\S]*name="contractNumber"[\s\S]*data-ar="picker-toggle"/);
 assert.match(body,/aria-haspopup="dialog"/);assert.match(body,/Выбрано: 0/);assert.doesNotMatch(body,/data-ar-percent|data-ar-picker-search|agent-form-column/);
 assert.deepEqual(fieldNames(body),fieldNames(manualBody));assert.match(docs,/data-ar-file/);assert.doesNotMatch(docs,/data-ar-ocr-lang|data-ar="ocr-local"/);assert.match(docs,/form="agent-card-create"/);
 click(ui,{arWay:'hand'});assert.deepEqual(legends(formBody(ui.form())),legends(manualBody));assert.match(ui.form(),/Выбрано: 0/);
 } finally {delete globalThis.document}
});
test('source document grid spans the full width and is one column on narrow screens',()=>{
 assert.match(css,/\.dos\[data-w\]\.ed\.kt9 \.fset\{grid-template-columns:1fr 1fr 1fr;grid-template-areas:"k a b" "k a c" "k d d"/);
 assert.match(css,/\.dos\[data-w\]\.ed \.fset>\.kit\{grid-area:k/);
 assert.match(css,/\.dos\[data-w\]\.ed \.fill\{display:contents\}/);
 assert.match(css,/\.dos\[data-w\]\.ed\.kt9 \.fset\{grid-template-columns:minmax\(0,1fr\);grid-template-areas:none/);
});
