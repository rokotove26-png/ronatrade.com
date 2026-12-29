import test from 'node:test';
import assert from 'node:assert/strict';
import {makeAgentRegister} from '../portal-src/ecosystem-v2/assets/agent-register-ui.js';
const click=(ui,dataset)=>ui.event({type:'click',target:{closest(){return {dataset}}},preventDefault(){}});
const input=(ui,name,value)=>ui.event({type:'input',target:{name,value,type:'text',closest(q){return q==='#agent-card-create'?{}:null},matches(){return false}}});
const changeKind=(ui,kind)=>ui.event({type:'change',target:{value:kind,closest(){return null},matches(q){return q==='[data-ar-kind-select]'}}});
const next=()=>new Promise(r=>setImmediate(r));
function setup(read){
 let renders=0;
 const status={textContent:''},button={disabled:false};
 const doc={querySelector(q){return q==='[data-ar-external-state]'?status:q==='[data-ar="external"]'?button:null}};
 globalThis.document=doc;
 const ui=makeAgentRegister({read,render(){renders++},companies:()=>[],open(){},back(){},esc:s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;'),t:s=>s,pwText:s=>s});
 ui.reset();changeKind(ui,'LEGAL_ENTITY');input(ui,'name','ООО Тест');input(ui,'country','Узбекистан');input(ui,'tax','123456789');
 return {ui,status,button,renders:()=>renders,finish(){delete globalThis.document}};
}
test('cached NO_MATCH explains the actual result without re-render or sending extra data',async()=>{
 const calls=[];const s=setup(async(path,b)=>{calls.push([path,b]);return {data:{status:'NO_MATCH',requestId:'abc',result:{fields:{},note:'Официальный реестр требует входа.'}}}});
 try{const before=s.renders();click(s.ui,{ar:'external'});await next();assert.equal(s.renders(),before);assert.equal(s.button.disabled,false);assert.match(s.status.textContent,/ранее выполненной сверки/);assert.match(s.status.textContent,/Точное совпадение/);assert.match(s.status.textContent,/Официальный реестр требует входа/);assert.equal(calls.length,1);assert.deepEqual(calls[0],['/companies/external-check',{legalName:'ООО Тест',registrationCountry:'Узбекистан',taxIdentifier:'123456789',registrationIdentifier:''}]);}finally{s.finish()}
});
test('failed start is actionable instead of silently stopping',async()=>{
 const s=setup(async()=>{throw Error('EXTERNAL_CHECK_LIMIT')});
 try{const before=s.renders();click(s.ui,{ar:'external'});await next();assert.match(s.status.textContent,/лимит запросов/);assert.equal(s.renders(),before);assert.equal(s.button.disabled,false)}finally{s.finish()}
});
test('changed identity invalidates in-flight lookup and never applies old identity results',async()=>{
 let resolve;const s=setup(()=>new Promise(r=>resolve=r));
 try{click(s.ui,{ar:'external'});assert.equal(s.button.disabled,true);input(s.ui,'name','ООО Другое');assert.equal(s.button.disabled,false);resolve({data:{status:'COMPLETE',result:{fields:{phone:[{v:'+100',sourceUrl:'https://example.com/',confidence:'VERIFIED'}]},note:'Old result'}}});await next();assert.match(s.status.textContent,/Реквизиты изменились/);assert.doesNotMatch(s.ui.form(),/\+100|Old result/)}finally{s.finish()}
});
test('verified returned fields continue to merge and note is preserved',async()=>{
 const s=setup(async()=>({data:{status:'COMPLETE',result:{fields:{phone:[{v:'+100',sourceUrl:'https://example.com/',confidence:'VERIFIED'}]},note:'Подтверждён один контакт'}}}));
 try{click(s.ui,{ar:'external'});await next();assert.match(s.status.textContent,/Заполнено: 1/);assert.match(s.status.textContent,/Подтверждён один контакт/);assert.match(s.ui.form(),/\+100/)}finally{s.finish()}
});
test('manual public check remains visible before upload, during request, and after success; same completed identity uses result',async()=>{
 let resolve,calls=0;const s=setup(()=>{calls++;return new Promise(r=>resolve=r)});
 try{click(s.ui,{arWay:'docs'});assert.match(s.ui.form(),/data-ar="external"(?! hidden)/);click(s.ui,{ar:'external'});assert.equal(s.button.disabled,true);assert.equal(s.button.hidden,false);assert.match(s.ui.form(),/data-ar="external" disabled/);resolve({data:{status:'COMPLETE',result:{fields:{website:[{v:'https://example.invalid/',sourceUrl:'https://register.example.invalid/',confidence:'VERIFIED'}]},note:'Подтверждён источник'}}});await next();assert.equal(s.button.disabled,false);assert.equal(s.button.hidden,false);assert.match(s.ui.form(),/data-ar="external">Сверить с внешними источниками/);click(s.ui,{ar:'external'});await next();assert.equal(calls,1);assert.match(s.status.textContent,/Сверка уже завершена.*Подтверждён источник/);input(s.ui,'name','ООО Другое');click(s.ui,{ar:'external'});assert.equal(calls,2);resolve({data:{status:'NO_MATCH',result:{fields:{}}}});await next();}finally{s.finish()}
});
