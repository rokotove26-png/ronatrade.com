import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeAgentRegister} from '../portal-src/ecosystem-v2/assets/agent-register-ui.js';
const css=readFileSync(new URL('../portal-src/ecosystem-v2/assets/admin-client-glass.css',import.meta.url),'utf8');
const click=(ui,dataset)=>ui.event({type:'click',target:{closest(){return {dataset}}},preventDefault(){}});
const input=(ui,sel,attrs)=>ui.event({type:'input',target:{closest(){return null},matches(name){return sel===name},...attrs}});
test('company picker opens, searches, adds, removes and closes in place without re-rendering agent form',()=>{
 let fullRenders=0, focusCalls=[];
 const toggle={expanded:'false',setAttribute(k,v){assert.equal(k,'aria-expanded');this.expanded=v},focus(o){focusCalls.push(['toggle',o])}};
 const popup={hidden:true},search={value:'',focus(o){focusCalls.push(['search',o])}},results={innerHTML:''},selected={innerHTML:''},label={textContent:''};
 const nodes={'.agent-picker-toggle':toggle,'.agent-picker-popup':popup,'[data-ar-picker-search]':search,'.agent-picker-results':results,'.agent-selected':selected,'[data-ar-picker-label]':label};
 const root={querySelector(q){return nodes[q]}};
 const doc={querySelector(q){return q==='#agent-card-create .agent-client-picker'?root:q==='.agent-picker-results'?results:null}};
 const companies=[{client_id:'c1',legal_name:'Первый',lifecycle_state:'ACTIVE'},{client_id:'c2',legal_name:'Второй',lifecycle_state:'ACTIVE'},{client_id:'c3',legal_name:'Черновик',lifecycle_state:'DRAFT'}];
 const ui=makeAgentRegister({read:async()=>({data:{agents:[]}}),render(){fullRenders++},companies:()=>companies,open(){},back(){},esc:String,t:s=>s,pwText:s=>s});
 globalThis.document=doc;
 try {
  ui.reset();
  assert.match(ui.form(),/id="agent-company-options" hidden/);
  assert.match(ui.form(),/data-ar-pick="c1"/);assert.doesNotMatch(ui.form(),/data-ar-pick="c3"/);
  click(ui,{ar:'picker-toggle'});assert.equal(popup.hidden,false);assert.equal(toggle.expanded,'true');
  input(ui,'[data-ar-picker-search]',{value:'Первый'});assert.match(results.innerHTML,/data-ar-pick="c1"/);assert.doesNotMatch(results.innerHTML,/data-ar-pick="c2"/);
  click(ui,{arPick:'c1'});assert.match(selected.innerHTML,/data-ar-percent="c1"/);assert.equal(label.textContent,'Выбрано: 1');assert.doesNotMatch(results.innerHTML,/data-ar-pick="c1"/);
  input(ui,'[data-ar-percent]',{dataset:{arPercent:'c1'},value:'12.5'});click(ui,{arPick:'c2'});assert.match(selected.innerHTML,/data-ar-percent="c1" value="12\.5"/);assert.equal(label.textContent,'Выбрано: 2');
  click(ui,{arPick:'c3'});assert.equal(label.textContent,'Выбрано: 2');
  click(ui,{arRemove:'c2'});assert.equal(label.textContent,'Выбрано: 1');assert.match(results.innerHTML,/data-ar-pick="c2"/);
  click(ui,{ar:'picker-toggle'});assert.equal(popup.hidden,true);assert.equal(toggle.expanded,'false');
  assert.equal(fullRenders,0);assert.ok(focusCalls.every(([,o])=>o.preventScroll===true));
  assert.match(ui.form(),/data-ar-percent="c1" value="12\.5"/);assert.match(ui.form(),/id="agent-company-options" hidden/);
 } finally {delete globalThis.document}
});
test('picker is in flow with bounded independent scroll and no reflowing absolute popup',()=>{
 assert.match(css,/\.agent-picker-popup\{position:relative;[^}]*animation:none;transition:none\}/);
 assert.match(css,/\.agent-picker-popup\[hidden\]\{display:none!important\}/);
 assert.match(css,/\.agent-picker-results\{max-height:210px;overflow-y:auto;overscroll-behavior:contain;[^}]*scrollbar-gutter:stable/);
});
