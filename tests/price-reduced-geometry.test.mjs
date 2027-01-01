import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
test('reduced Prices geometry watcher coalesces actual changes, fonts and leaves without polling or stale callbacks',async()=>{
 const ro=[],mo=[],listeners=new Map();let resolveFonts,enabled=false,schedules=0;const ready=new Promise(r=>resolveFonts=r);
 const make=(x,y,w,h)=>({r:{x,y,width:w,height:h},getBoundingClientRect(){return this.r;}});
 const plot=make(10,110,370,260),fx=make(0,0,390,844),pins=make(0,0,390,844),body={},C=make(10,100,370,510);C.querySelector=()=>plot;
 const by={'#C':C,'#fx':fx,'#pins':pins,'#L':make(10,40,370,600),'main':make(0,20,390,1700),'header.top':make(0,0,390,20)};
 class Observer{constructor(cb,kind){this.cb=cb;this.targets=new Set();this.disconnects=0;(kind==='ro'?ro:mo).push(this);}observe(e){this.targets.add(e);}unobserve(e){this.targets.delete(e);}disconnect(){this.disconnects++;this.targets.clear();}}
 const window={ResizeObserver:class extends Observer{constructor(cb){super(cb,'ro');}},MutationObserver:class extends Observer{constructor(cb){super(cb,'mo');}}};
 const D={body,querySelector:s=>by[s],fonts:{ready,addEventListener:(k,fn)=>listeners.set(k,fn),removeEventListener:(k,fn)=>{if(listeners.get(k)===fn)listeners.delete(k);}}};
 runInNewContext(readFileSync(new URL('../portal-src/ecosystem-v2/assets/role-prices-design-v1.js',import.meta.url),'utf8'),{window,Intl});window.RONA_PRICES_DESIGN_V1.watchReducedPriceGeometry({D,active:()=>enabled,schedule:()=>schedules++});
 const life=mo.find(x=>x.targets.has(body));assert.ok(life);assert.equal(schedules,0);assert.equal(ro[0].targets.size,0);
 enabled=true;life.cb();assert.equal(schedules,1);assert.ok(ro[0].targets.has(plot));ro[0].cb();assert.equal(schedules,1);
 plot.r={...plot.r,y:195};ro[0].cb();assert.equal(schedules,2);ro[0].cb();assert.equal(schedules,2);listeners.get('loadingdone')();assert.equal(schedules,3);
 enabled=false;life.cb();assert.equal(ro[0].targets.size,0);assert.equal(listeners.size,0);assert.ok(ro[0].disconnects>0);resolveFonts();await Promise.resolve();assert.equal(schedules,3);ro[0].cb();assert.equal(schedules,3);
 enabled=true;life.cb();assert.equal(schedules,4);await Promise.resolve();assert.equal(schedules,5);enabled=false;life.cb();assert.equal(listeners.size,0);
});
