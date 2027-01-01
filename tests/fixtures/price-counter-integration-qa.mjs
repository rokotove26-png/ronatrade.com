import assert from 'node:assert/strict';
const selector='#C .last .num';
export async function auditCounter(page,{role,exact,other,emit=null,expected,source=false}){
 const c=await page.context().newCDPSession(page);await c.send('Emulation.setCPUThrottlingRate',{rate:4});
 const read=()=>page.locator(selector).getAttribute('aria-label');
 const capture=async(label,action)=>{
  await page.waitForTimeout(1850);
  await page.evaluate(sel=>{
   const frames=[],nodes=[],events=[],tasks=[],start=performance.now(),seen=new WeakSet();
   const record=n=>{if(n.nodeType!==1)return;for(const e of [n,...n.querySelectorAll('.num')])if(e.matches('.num')&&!seen.has(e)){seen.add(e);nodes.push({t:performance.now()-start,v:e.dataset.priceValue||e.getAttribute('aria-label')});}};
   const mo=new MutationObserver(records=>{for(const r of records)for(const n of r.addedNodes)record(n);});
   mo.observe(document.querySelector('#C'),{childList:true,subtree:true});
   const po=new PerformanceObserver(list=>{for(const e of list.getEntries())tasks.push(Math.round(e.duration));});try{po.observe({type:'longtask',buffered:false});}catch{}
   const ev=e=>{if(e.target.matches(sel+' i[data-v]'))events.push(e.type);};for(const type of ['transitionrun','transitioncancel','transitionend'])document.addEventListener(type,ev);
   let active=true;function tick(t){const n=document.querySelector(sel),ds=n?[...n.querySelectorAll('i[data-v]')].map(e=>{const s=getComputedStyle(e),m=new DOMMatrixReadOnly(s.transform==='none'?'matrix(1,0,0,1,0,0)':s.transform);return Number((-m.m42/parseFloat(s.fontSize)).toFixed(2));}):[];frames.push({t:t-start,d:ds});if(active)requestAnimationFrame(tick);}requestAnimationFrame(tick);
   window.__qaCounterFinish=()=>{active=false;mo.disconnect();po.disconnect();for(const type of ['transitionrun','transitioncancel','transitionend'])document.removeEventListener(type,ev);return {nodes,frames,events,tasks};};
  },selector);
  await action();await page.waitForTimeout(1700);
  const x=await page.evaluate(()=>__qaCounterFinish()),dt=x.frames.slice(1).map((f,i)=>f.t-x.frames[i].t).filter(x=>x>0).sort((a,b)=>a-b),mid=dt[Math.floor(dt.length*.5)],p95=dt[Math.floor(dt.length*.95)],max=dt.at(-1),distinct=new Set(x.frames.map(f=>f.d.join('|'))).size;
  const result={role,label,targets:x.nodes.map(n=>n.v),frames:x.frames.length,distinct,medianFrameMs:mid,p95FrameMs:p95,maxFrameMs:max,longtasks:x.tasks,events:x.events.reduce((a,k)=>(a[k]=(a[k]||0)+1,a),{}),final:await read()};console.log('COUNTER_INTEGRATION',JSON.stringify(result));return result;
 };
 if(process.env.QA_COUNTER_FOCUS_ONLY){const focus=await capture('focus-cached-authority',()=>page.evaluate(()=>dispatchEvent(new Event('focus'))));if(process.env.QA_COUNTER_STRICT){assert.deepEqual(focus.targets,[],'no redraw of current verified cache');assert.equal(focus.distinct,1,'no same-value roll on focus');assert.equal(focus.events.transitionrun||0,0);}await c.detach();return;}
 const same=await capture('same-selected-row',()=>exact.click());
 if(process.env.QA_COUNTER_STRICT){assert.equal(same.targets.length,1,'one final target on repeat action');assert.equal(same.distinct,1,'same value must not animate again');}
 if(source){await capture('rapid-two-selections',async()=>{await other.click();await page.waitForTimeout(120);await exact.click();});}
 else{const rapid=await capture('rapid-two-selections',async()=>{await other.click();await page.waitForTimeout(120);await exact.click();});if(process.env.QA_COUNTER_STRICT)assert.ok(rapid.targets.length<=2,'one target per selection');assert.ok(rapid.final.includes(expected));}
 if(emit){await capture('new-marker-same-dto',emit);const duplicate=await capture('duplicate-marker',emit);if(process.env.QA_COUNTER_STRICT){assert.deepEqual(duplicate.targets,[]);assert.equal(duplicate.events.transitionrun||0,0);}}
 await c.detach();return same;
}
