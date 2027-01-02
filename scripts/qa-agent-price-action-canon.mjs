import {assertMonitorActionStyle} from '../tests/fixtures/monitor-semantic-actions-qa.mjs';
import assert from 'node:assert/strict';

// Compare each real disabled business control against the original Demo
// markup in the same native grid. The reference has no event handlers and is
// inserted only synchronously inside synthetic browser QA, never in the app.
export async function assertAgentPriceActionCanon(page,{published=false,canPrepare=false,canBrowse=false}={}){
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
 assert.equal(proof.actual.length,2);
 const geometry=x=>x.map(b=>Object.fromEntries(['weight','font','size','padding','border','width','height'].map(k=>[k,b[k]])));assert.deepEqual(geometry(proof.actual),geometry(proof.reference),'Agent actions retain the exact native grid and typography');
 const keys=page.locator('#L .keys.two button');await assertMonitorActionStyle(keys.nth(0),published?'blue':'neutral',{solid:true});await assertMonitorActionStyle(keys.nth(1),published?'blue':'neutral');
 assert.deepEqual(proof.gates,published?[{disabled:!canPrepare,type:'button',data:['data-agent-cp-prepare'],align:'center',cursor:canPrepare?'pointer':'not-allowed'},{disabled:!canBrowse,type:'button',data:['data-agent-cp'],align:'center',cursor:canBrowse?'pointer':'not-allowed'}]:Array.from({length:2},()=>({disabled:true,type:'button',data:[],align:'center',cursor:'not-allowed'})));
 const arrangement=await page.locator('#L .keys.two').evaluate(el=>{const c=getComputedStyle(el),b=el.getBoundingClientRect(),children=[...el.children].map(n=>n.getBoundingClientRect());return {display:c.display,tracks:c.display==='grid'?c.gridTemplateColumns.split(' ').length:children.length,inside:children.every(n=>n.left>=b.left-.5&&n.right<=b.right+.5),nonoverlap:children[0].right<=children[1].left+.5||children[0].bottom<=children[1].top+.5};});assert.equal(arrangement.tracks,2,'no empty third track');assert.ok(arrangement.inside&&arrangement.nonoverlap,JSON.stringify(arrangement));if(published)assert.equal(arrangement.display,'flex','separate Prices source action row uses flex');
 assert.equal(await page.locator('#L .published-request-action,#L .keys.two [data-go=apps]').count(),0);
 const labels=await page.locator('#L .keys.two button').allTextContents();assert.ok(labels.every(x=>!/(?:Заявка|Request|申请)/i.test(x)));
 const before=await page.locator('body').getAttribute('data-lens');
 // Native disabled activation must not navigate or open any modal.
 const writes=await page.evaluate(()=>{
  const row=document.querySelector('#L .keys.two');let clicks=0;
  row.addEventListener('click',()=>clicks++);
  [...row.querySelectorAll('button:disabled')].forEach(b=>b.click());return clicks;
 });
 assert.equal(writes,0);
 assert.equal(await page.locator('body').getAttribute('data-lens'),before);
 assert.equal(await page.locator('dialog[open]').count(),0);
 return proof;
}
