import assert from 'node:assert/strict';

// Compare each real disabled business control against the original Demo
// markup in the same native grid. The reference has no event handlers and is
// inserted only synchronously inside synthetic browser QA, never in the app.
export async function assertAgentPriceActionCanon(page){
 await page.mouse.move(0,0);
 const proof=await page.evaluate(()=>{
  const row=document.querySelector('#L .keys.two');
  const buttons=[...row.querySelectorAll('button')];
  const measure=el=>{const c=getComputedStyle(el),b=el.getBoundingClientRect();
   return {background:c.backgroundImage,color:c.color,shadow:c.boxShadow,radius:c.borderRadius,
    weight:c.fontWeight,font:c.fontFamily,size:c.fontSize,padding:c.paddingInline,
    border:c.borderTopWidth,width:b.width,height:b.height,opacity:c.opacity,filter:c.filter};};
  const actual=buttons.map(measure);
  const gates=buttons.map(b=>({disabled:b.disabled,type:b.type,data:[...b.attributes].filter(a=>a.name.startsWith('data-')).map(a=>a.name),align:getComputedStyle(b).textAlign,cursor:getComputedStyle(b).cursor}));
  const ref=row.cloneNode(false);
  buttons.forEach((b,i)=>{const key=document.createElement('button');key.className=i===0?'key r':'key';key.type='button';key.style.visibility='hidden';key.textContent=b.textContent;ref.append(key);});
  row.replaceWith(ref);
  const reference=[...ref.children].map(measure);
  ref.replaceWith(row);
  return {actual,reference,gates};
 });
 assert.equal(proof.actual.length,3);
 assert.deepEqual(proof.actual,proof.reference,'Agent price actions must match the Demo red + two glass controls in the native grid');
 assert.match(proof.actual[0].background,/rgba\(255, 112, 94, 0.96\).*rgba\(232, 20, 8, 0.92\)/);
 assert.match(proof.actual[1].background,/rgba\(214, 230, 255, 0.24\).*rgba\(140, 170, 224, 0.11\)/);
 assert.deepEqual(proof.actual[1].background,proof.actual[2].background);
 assert.deepEqual(proof.gates,Array.from({length:3},()=>({disabled:true,type:'button',data:[],align:'center',cursor:'not-allowed'})));
 const before=await page.locator('body').getAttribute('data-lens');
 // Native disabled activation must not navigate or open any modal.
 const writes=await page.evaluate(()=>{
  const row=document.querySelector('#L .keys.two');let clicks=0;
  row.addEventListener('click',()=>clicks++);
  [...row.querySelectorAll('button')].forEach(b=>b.click());return clicks;
 });
 assert.equal(writes,0);
 assert.equal(await page.locator('body').getAttribute('data-lens'),before);
 assert.equal(await page.locator('dialog[open]').count(),0);
 return proof;
}
