import assert from 'node:assert/strict';
// Real browser canvas commands, not a copied visual. Read actual mounted ring
// data via existing probe; deterministic independent draw measures its velocity.
export async function assertMarketRingMonthSpeed(page,{role,width,height,lang,expected}){
 await page.waitForFunction(()=>window.__qaLpgRing?.length>0);
 const actual=await page.evaluate(({expected})=>{
  const d=window.RONA_PRICES_DESIGN_V1,rows=window.__qaLpgRing;
  const geometry=()=>Object.fromEntries(['#N','#L','#C','#R'].map(s=>{const r=document.querySelector(s)?.getBoundingClientRect();return [s,r&&[r.x,r.y,r.width,r.height]];}));
  const before=geometry(),layout=d.layout(innerWidth,innerHeight),qrows=[{product:'Q',value:'777 USD/t',detail:'Synthetic',validity:expected}];
  function capture(time,reducedMotion){const canvas=document.createElement('canvas'),context=canvas.getContext('2d');const positions=[];let x=null;const ctx=new Proxy(context,{get(t,k){if(k==='translate')return (a,b)=>{x=a;return t.translate(a,b)};if(k==='fillText')return (c,...args)=>{if(c==='Q'&&x!==null)positions.push(x);return t.fillText(c,...args)};const v=t[k];return typeof v==='function'?v.bind(t):v;},set(t,k,v){t[k]=v;return true;}});
   d.draw(ctx,{width:innerWidth,height:innerHeight,rows:qrows,time,reducedMotion,role:document.body.dataset.role});return positions.sort((a,b)=>Math.abs(a-innerWidth/2)-Math.abs(b-innerWidth/2))[0];}
  const angle=x=>{const ratio=(x-layout.ox)*2/(2560*layout.scale)-1;let lo=-1.12,hi=1.12;for(let i=0;i<60;i++){let mid=(lo+hi)/2;if(5*Math.sin(mid)/(1+5*Math.cos(mid))<ratio)lo=mid;else hi=mid;}return (lo+hi)/2;};
  const x0=capture(0,false),x1=capture(1,false),r0=capture(0,true),r1=capture(1,true);
  const validity=document.querySelector('.price-value-period')?.textContent||Array.from(document.querySelectorAll('#L .terms dt')).find(x=>['Действует','Valid','有效期'].includes(x.textContent))?.nextElementSibling?.textContent;
  return {rows,validity,speed:5*(angle(x0)-angle(x1)),reducedDelta:r1-r0,geometrySame:JSON.stringify(before)===JSON.stringify(geometry()),positions:[x0,x1,r0,r1]};
 },{expected});
 assert.ok(actual.rows.some(r=>r.validity===expected),JSON.stringify(actual.rows));
 assert.equal(actual.validity,expected);
 assert.ok(Math.abs(actual.speed-.1625)<1e-8,JSON.stringify(actual));
 assert.ok(Math.abs(actual.reducedDelta)<1e-8);
 assert.equal(actual.geometrySame,true);
 console.log('UPPER_RING_MONTH_SPEED_PASS',role,width,height,lang,JSON.stringify({speed:actual.speed,multiplier:actual.speed/.13,validity:actual.validity,reducedDelta:actual.reducedDelta,geometrySame:actual.geometrySame}));
}
