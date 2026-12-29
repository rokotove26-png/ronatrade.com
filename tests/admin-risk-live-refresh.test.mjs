import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const src=fs.readFileSync(new URL('../portal-src/ecosystem-v2/assets/admin-clients.js',import.meta.url),'utf8');
const code=fs.readFileSync(new URL('../portal-src/ecosystem-v2/assets/risk-registry-events.js',import.meta.url),'utf8').replace('export function','function');
const make=vm.runInNewContext(code+'\nmakeRiskLiveRefresh');
function fixture(){
 let time=0,visible=true,reads=0,n=1;
 const timers=new Map(),every=new Map(),sockets=[];
 function later(fn,ms){const id=n++;timers.set(id,{fn,at:time+ms});return id;}
 function cancel(id){timers.delete(id);}
 function tick(ms){const end=time+ms;while(true){const next=[...timers].filter(([,v])=>v.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;const [k,v]=next;timers.delete(k);time=v.at;v.fn();}time=end;}
 function socketFactory(url){const ws={url,readyState:0,sent:[],send(s){this.sent.push(JSON.parse(s));},close(){this.readyState=3;this.onclose?.();},open(){this.readyState=1;this.onopen?.();},receive(o){this.onmessage?.({data:JSON.stringify(o)});}};sockets.push(ws);return ws;}
 const ctrl=make({socketFactory,isVisible:()=>visible,refresh:()=>reads++,now:()=>time,later,cancel,interval:(fn,ms)=>{const id=n++;every.set(id,{fn,ms});return id;},clearEvery:id=>every.delete(id)});
 const topic='realtime:rona-risk-registry-updates',join=ws=>{ws.open();let req=ws.sent[0];assert.equal(req.topic,topic);assert.equal(req.payload.config.postgres_changes[0].filter,'domain=eq.REGISTRY');ws.receive({topic,event:'phx_reply',ref:req.ref,payload:{status:'ok'}});},sig=(ws,v,domain='REGISTRY')=>ws.receive({topic,event:'postgres_changes',payload:{data:{record:{domain,version:v}}}});
 return {ctrl,sockets,tick,join,sig,reads:()=>reads,timers,every,setVisible:x=>visible=x};
}
test('event-triggered refresh, generic registry signal only, no polling, coalesces updates',()=>{const f=fixture();f.ctrl.viewChanged();assert.equal(f.sockets.length,1);const w=f.sockets[0];f.join(w);f.tick(301);assert.equal(f.reads(),1);f.sig(w,1,'FINANCE');f.tick(1000);assert.equal(f.reads(),1);f.sig(w,2);f.sig(w,3);f.sig(w,3);f.tick(301);assert.equal(f.reads(),2);f.tick(86400000);assert.equal(f.reads(),2);assert.equal(f.every.size,1);});
test('hidden stops socket and does not read; resume reconciles; disconnected retry bounded, no reload',()=>{const f=fixture();f.ctrl.viewChanged();const w=f.sockets[0];f.join(w);f.tick(301);f.setVisible(false);f.ctrl.viewChanged();assert.equal(w.readyState,3);assert.equal(f.every.size,0);f.tick(500000);assert.equal(f.reads(),1);f.setVisible(true);f.ctrl.viewChanged();assert.equal(f.sockets.length,2);f.join(f.sockets[1]);f.tick(301);assert.equal(f.reads(),2);f.sockets[1].close();f.tick(4999);assert.equal(f.sockets.length,2);f.tick(1);assert.equal(f.sockets.length,3);f.join(f.sockets[2]);f.tick(301);assert.equal(f.reads(),3);});
test('only authenticated same-origin endpoint produces state, never event payload',()=>{assert.match(src,/read\('\/companies\/risk-monitor'\)/);assert.match(src,/requestRiskRefresh\(\);\}/);assert.match(src,/active\(\)&&mode==='list'\)render\(\)/);assert.doesNotMatch(code,/riskItems|findings|localStorage|fetch\(/);});
