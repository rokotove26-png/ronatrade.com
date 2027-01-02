import assert from 'node:assert/strict';

// Reference tokens are taken literally from approved Monitoring source mon.css
// (80e68833… lines 37–41), not from the candidate stylesheet.
export async function assertMonitorActionStyle(locator,tone,{solid=false,hover=false}={}){
 const proof=await locator.evaluate((el,{tone,solid,hover})=>{
  const palette={neutral:['190,212,250'],blue:['84,150,255','112,172,255','26,92,226','12,46,146'],green:['44,214,146','86,226,166','10,142,92','3,86,58'],gold:['255,190,84','255,226,156','226,164,64','190,122,34'],red:['255,86,66','255,120,98','226,18,8','120,2,4']};const [a,hi,mi,lo]=palette[tone];
  const filled=solid&&tone!=='neutral',ref=document.createElement('span');ref.style.cssText='position:absolute;visibility:hidden;pointer-events:none';
  ref.style.setProperty('--rem','clamp(14.2px,calc(.5vw + 6.4px),19.6px)');
  const outline=`radial-gradient(85% 90% at 50% 118%,rgba(${a},.42),transparent 72%),linear-gradient(180deg,rgba(${a},.22),rgba(${a},.06) 46%,rgba(4,9,22,.34) 48%,rgba(${a},.12)),rgba(12,20,40,.72)`;
  const rim=`inset 0 1px 0 rgba(255,255,255,.42),inset 0 0 0 1px rgba(${a},.38),0 2px 0 rgba(3,7,16,.7),0 calc(.6 * var(--rem)) calc(1.2 * var(--rem)) rgba(2,5,12,.34)`;
  const raised=`inset 0 1px 0 rgba(255,255,255,.6),inset 0 0 0 1px rgba(${a},.8),0 2px 0 rgba(3,7,16,.7),0 0 calc(1.5 * var(--rem)) rgba(${a},.38)`;
  const fill=filled?`radial-gradient(75% 80% at 50% 122%,rgba(${hi},.95),transparent 74%),linear-gradient(180deg,rgb(${hi}),rgb(${mi}) 47%,rgb(${lo}) 50%,rgb(${mi}))`:outline;
  const solidRim=filled?`inset 0 1px 0 rgba(255,255,255,.75),inset 0 0 0 1px rgba(${hi},.75),0 2px 0 rgba(3,7,16,.75),0 calc(.5 * var(--rem)) calc(1.7 * var(--rem)) rgba(${mi},.42)`:rim;
  const off=el.disabled||el.getAttribute('aria-disabled')==='true';
  for(const [k,v] of Object.entries({background:fill,'box-shadow':solid?solidRim:hover&&!off?raised:rim,color:filled?(tone==='gold'?'#241503':'#fff'):'#f2f6ff','border-radius':'calc(.9 * var(--rem))','text-shadow':filled?(tone==='gold'?'0 1px 0 rgba(255,240,205,.5)':'0 1px 2px rgba(0,0,0,.35)'):'none',filter:'none'}))ref.style.setProperty(k,v,'important');document.body.append(ref);
  const props=['backgroundImage','backgroundColor','boxShadow','color','borderRadius','textShadow','filter'];const get=n=>Object.fromEntries(props.map(k=>[k,getComputedStyle(n)[k]]));const actual=get(el),source=get(ref),c=getComputedStyle(el);ref.remove();return{actual,source,tone:c.getPropertyValue('--rona-action-tone').trim(),opacity:c.opacity,off,translate:c.translate};
 },{tone,solid,hover});
 assert.equal(proof.tone,tone);assert.deepEqual(proof.actual,proof.source,`${tone} exact Monitor source paint (${solid?'primary':'outlined'})`);if(proof.off)assert.equal(proof.opacity,'0.4');if(hover&&!proof.off)assert.equal(proof.translate,'0px -1px');return proof;
}
