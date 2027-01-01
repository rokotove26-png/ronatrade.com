import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {makeAgentRegister} from '../portal-src/ecosystem-v2/assets/agent-register-ui.js';
const src=readFileSync(new URL('../portal-src/ecosystem-v2/assets/admin-clients.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../portal-src/ecosystem-v2/assets/admin-client-glass.css',import.meta.url),'utf8');
const motionSource=src.match(/^let fileMotion=.*$/m)[0]+'\n'+src.slice(src.indexOf('function stopCardMotion(){'),src.indexOf('\nfunction filingSortControls()'));
const click=(ui,b)=>ui.event({type:'click',target:{closest(){return b}},preventDefault(){}});
const card=(id,kind='folder')=>({kind,dataset:{arCard:id},style:{},classList:{contains:s=>kind==='folder'&&s==='filing-card'},focusCalls:0,focus(o){assert.equal(o.preventScroll,true);this.focusCalls++},getBoundingClientRect(){return {top:50,bottom:120}},scrollIntoView(o){this.scrolled=o},animate(k,o){this.animation=o}});
function fixture(reduced=false,available=true){
 let agentUI,visible=true,opened=[],scroll=[],transitions=[],folders=[],dossier=null;
 const sandbox={refreshRiskOnReturn(){},revealDrawer(){},mode:'list',active:()=>visible,matchMedia:()=>({matches:reduced}),innerHeight:900,window:{scrollY:372,scrollTo(x,y){scroll.push([x,y])}},D:{},C:()=>({querySelector(q){return q==='.agent-dossier'?dossier:null},querySelectorAll(q){assert.equal(q,'.agent-filing .filing-card');return folders}}),render(){if(sandbox.mode==='agent-card'){dossier=card(agentUI.selectedId(),'dossier');folders=[]}else if(sandbox.mode==='list'){dossier=null;folders=Array.from(agentUI.cabinet().matchAll(/data-ar-card="([^"\s]+)"/g),m=>card(m[1]))}else{dossier=null;folders=[]}},resetReading(){},error:''};
 if(available)sandbox.D.startViewTransition=callback=>{let done;const finish=new Promise(resolve=>{done=resolve}),t={callback,finished:finish,skipTransition(){this.skipped=true;done()},complete(){callback();done()}};transitions.push(t);return t;};
 vm.createContext(sandbox);vm.runInContext(motionSource,sandbox);
 const agents=[{id:'a1',name:'Агент 1',agent_id:'A1',country:'KG',kind:'INDIVIDUAL',signed:true,profile_revision:'rev',clients:[]},{id:'a2',name:'Агент 2',agent_id:'A2',country:'KG',kind:'INDIVIDUAL',signed:false,profile_revision:'rev2',clients:[]}];
 agentUI=makeAgentRegister({read:async()=>({data:{agents}}),render:sandbox.render,companies:()=>[],open(...args){opened.push(args);sandbox.openAgentCard(...args)},back:sandbox.closeAgentCard,esc:String,t:s=>s,pwText:s=>s});sandbox.agentUI=agentUI;
 return {sandbox,ui:agentUI,opened,scroll,transitions,get folders(){return folders},get dossier(){return dossier},hide(){visible=false},show(){visible=true}};
}
const settle=async()=>{await Promise.resolve();await Promise.resolve();await Promise.resolve()};
test('agent folder opens and top back collapses into exact source folder with shared transition name and focus',async()=>{
 const f=fixture();await f.ui.load();const origin=f.folders[0];click(f.ui,origin);
 assert.equal(f.ui.selectedId(),'a1');assert.equal(f.opened[0][1],origin);assert.equal(f.transitions.length,1);assert.equal(origin.style.viewTransitionName,'client-file-motion');
 f.transitions[0].complete();const detail=f.dossier;assert.equal(f.sandbox.mode,'agent-card');assert.equal(detail.style.viewTransitionName,'client-file-motion');await settle();assert.equal(origin.style.viewTransitionName,'');assert.equal(detail.style.viewTransitionName,'');
 // Actual top-back callback's exact sequence (including selected identity).
 const id=f.ui.selectedId();assert.equal(f.ui.cancelEdit(),false);assert.equal(f.ui.suspendCreate(),false);f.ui.reset();f.sandbox.closeAgentCard(id);
 assert.equal(f.transitions.length,2);assert.equal(detail.style.viewTransitionName,'client-file-motion');f.transitions[1].complete();const target=f.folders.find(x=>x.dataset.arCard===id);assert.equal(f.sandbox.mode,'list');assert.equal(target.style.viewTransitionName,'client-file-motion');assert.deepEqual(f.scroll,[[0,372]]);assert.equal(target.scrolled.block,'center');assert.ok(target.focusCalls);await settle();assert.equal(target.style.viewTransitionName,'');assert.equal(detail.style.viewTransitionName,'');
 assert.match(src,/const id=agentUI\?\.selectedId\?\.\(\);if\(!agentUI\?\.suspendCreate\?\.\(\)\)agentUI\?\.reset\(\);closeAgentCard\(id\)/);assert.match(css,/::view-transition-group\(client-file-motion\)/);
});
test('sidebar selection replaces detail, filtered list restores selected folder, and edit back only cancels edit',async()=>{
 const f=fixture();await f.ui.load();click(f.ui,{dataset:{arState:'ACTIVE'}});assert.deepEqual(f.folders.map(x=>x.dataset.arCard),['a1']);click(f.ui,f.folders[0]);f.transitions[0].complete();await settle();
 const side=card('a2','sidebar');click(f.ui,side);assert.equal(f.sandbox.mode,'agent-card');assert.equal(f.ui.selectedId(),'a2');assert.equal(f.transitions.length,1);
 click(f.ui,{dataset:{ar:'edit'}});assert.equal(f.sandbox.mode,'agent-new');assert.equal(f.ui.cancelEdit(),true);assert.equal(f.sandbox.mode,'agent-card');assert.equal(f.ui.selectedId(),'a2');assert.equal(f.transitions.length,1);
 click(f.ui,{dataset:{ar:'back'}});assert.equal(f.transitions.length,2);f.transitions[1].complete();assert.deepEqual(f.folders.map(x=>x.dataset.arCard),['a1','a2']);const target=f.folders[1];assert.equal(target.style.viewTransitionName,'client-file-motion');await settle();assert.ok(target.focusCalls);
});
test('reduced motion is immediate without animation; unsupported browser uses existing fallback',async()=>{
 const r=fixture(true);await r.ui.load();click(r.ui,r.folders[0]);assert.equal(r.sandbox.mode,'agent-card');assert.equal(r.transitions.length,0);assert.equal(r.dossier.animation,undefined);click(r.ui,{dataset:{ar:'back'}});assert.equal(r.sandbox.mode,'list');assert.ok(r.folders[0].focusCalls);assert.equal(r.folders[0].animation,undefined);
 const f=fixture(false,false);await f.ui.load();click(f.ui,f.folders[0]);assert.equal(f.dossier.animation.duration,280);click(f.ui,{dataset:{ar:'back'}});assert.equal(f.folders[0].animation.duration,280);assert.ok(f.folders[0].focusCalls);
});
test('superseded folder transition cleans old names, and stale callbacks cannot switch selection or route',async()=>{
 const f=fixture();await f.ui.load();const first=f.folders[0],second=f.folders[1];click(f.ui,first);click(f.ui,second);assert.equal(f.transitions[0].skipped,true);assert.equal(first.style.viewTransitionName,'');assert.equal(second.style.viewTransitionName,'client-file-motion');f.transitions[0].complete();assert.equal(f.sandbox.mode,'list');f.transitions[1].complete();assert.equal(f.ui.selectedId(),'a2');assert.equal(f.dossier.dataset.arCard,'a2');await settle();assert.equal(second.style.viewTransitionName,'');
 click(f.ui,{dataset:{ar:'back'}});f.hide();f.transitions[2].complete();await settle();assert.equal(f.sandbox.mode,'agent-card');assert.equal(f.dossier.style.viewTransitionName,'');
});
