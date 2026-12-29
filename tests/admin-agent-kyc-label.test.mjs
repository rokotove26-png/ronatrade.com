import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeAgentRegister} from '../portal-src/ecosystem-v2/assets/agent-register-ui.js';
test('passed KYC uses the same label in agent filter, filing pill and saved dossier',async()=>{
 const agents=[{id:'a1',agent_id:'A1',name:'Test agent',kind:'INDIVIDUAL',country:'KG',signed:true,kyc_state:'PASSED',clients:[]},{id:'a2',agent_id:'A2',name:'Agent pending',kind:'INDIVIDUAL',country:'KG',signed:false,kyc_state:'NEED',clients:[]}];
 const prior=globalThis.window;globalThis.window={RONA_ECOSYSTEM_SECTIONS:{I:{people:''}}};
 try{
 const ui=makeAgentRegister({read:async()=>({data:{agents}}),render(){},companies:()=>[],open(){},back(){},esc:String,t:s=>s,pwText:s=>s});await ui.load();
 const controls=ui.controls();assert.match(controls,/data-ar-kyc="PASSED"[^>]*>.*?<b>KYC пройден<\/b>/);assert.match(controls,/data-ar-kyc="NEED"[^>]*>.*?<b>KYC не завершён<\/b>/);
 const cabinet=ui.cabinet();assert.match(cabinet,/folder-kyc ok[^>]*><i class="lamp"><\/i>KYC пройден/);assert.match(cabinet,/folder-kyc am[^>]*><i class="lamp"><\/i>KYC не завершён/);assert.doesNotMatch(controls+cabinet,/>Проверен</);
 ui.event({type:'click',target:{closest(){return{dataset:{arCard:'a1'}}}},preventDefault(){}});assert.match(ui.dossier(),/<strong>KYC пройден<\/strong>/);
 }finally{if(prior===undefined)delete globalThis.window;else globalThis.window=prior;}
});
