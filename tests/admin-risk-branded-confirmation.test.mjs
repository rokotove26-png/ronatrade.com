import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../portal-src/ecosystem-v2/assets/admin-clients.js',import.meta.url),'utf8');
const begin=src.indexOf('let riskAcceptBusy=false,riskConfirmDialog='),end=src.indexOf('async function loadRiskMonitor(');assert.ok(begin>=0&&end>begin);const code=src.slice(begin,end);
const fp='a'.repeat(64),next='b'.repeat(64);
function scenario(kind,action='manual-suspend'){
 const id='QA-card',identity='exact-synthetic-identity',record={id,identity,name:'Test'},posts=[];
 let current={kind,id,status:'CLEAR',manualSuspendFingerprint:fp,review:{resumeFingerprint:fp,suspension:action==='resume'?{state:'SUSPENDED'}:null}};
 const riskKey=(k,i)=>JSON.stringify([k,i]),D={querySelectorAll:()=>[],querySelector:()=>null};
 const c={D,active:()=>true,riskAvailability:'ready',riskKey,riskHash:x=>/^[a-f0-9]{64}$/.test(x)?x:null,riskIdentities:new Map([[riskKey(kind,id),identity]]),riskRecords:k=>k===kind?[record]:[],riskEntry:()=>current,riskSuspended:x=>!!x.review?.suspension,effectiveRiskStatus:x=>x.status,riskAccepted:()=>false,mode:kind==='client'?'card':'agent-card',selected:id,agentUI:{selectedId:()=>id},post:async(path,b)=>posts.push({path,body:b}),loadRiskMonitor:async()=>{},render(){},toast(){},refreshOpenRiskDialog(){}};
 vm.createContext(c);vm.runInContext(code,c);let resolve;const pending=new Promise(r=>resolve=r);c.brandedRiskConfirmation=()=>pending;const button={dataset:{riskAcceptKind:kind,riskAcceptId:id,riskAcceptFingerprint:fp,riskAction:action},isConnected:true,closest:s=>s==='.counterparty-card-footer'?{}:null};
 return {c,button,posts,resolve,change:()=>{current={...current,manualSuspendFingerprint:next,review:{...current.review,resumeFingerprint:next}}},navigate:()=>{c.mode='list'}};
}
for(const kind of ['client','agent'])for(const action of ['manual-suspend','resume']){
 test(kind+' '+action+' one exact POST only after explicit confirmation',async()=>{const x=scenario(kind,action);const a=x.c.acceptRiskClick(x.button);await x.c.acceptRiskClick(x.button);assert.equal(x.posts.length,0);x.resolve(true);await a;assert.equal(x.posts.length,1);assert.equal(x.posts[0].path,'/companies/risk-monitor/'+action);assert.equal(x.posts[0].body.kind,kind);assert.equal(x.posts[0].body.id,'QA-card');assert.equal(x.posts[0].body.issueFingerprint,fp);assert.equal(x.posts[0].body.confirm,true);});
 test(kind+' '+action+' cancel and stale scope cannot POST',async()=>{for(const condition of ['cancel','token','navigate']){const x=scenario(kind,action);const a=x.c.acceptRiskClick(x.button);if(condition==='token')x.change();if(condition==='navigate')x.navigate();x.resolve(condition!=='cancel');await a;assert.equal(x.posts.length,0,condition);}});
}
test('branded dialog requires trusted confirmation, never browser prompt or form submit',()=>{assert.match(code,/dlg.id='box';dlg.className='counterparty-sanction-dialog'/);assert.match(code,/confirm.addEventListener\('click',e=>\{if\(e.isTrusted\)finish\(true\);\}\)/);assert.match(code,/addEventListener\('submit',e=>e.preventDefault\(\)\)/);assert.doesNotMatch(code,/window\.confirm/);assert.match(code,/cancel.focus\(\)/);});
