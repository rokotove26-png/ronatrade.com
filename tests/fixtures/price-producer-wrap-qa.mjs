import assert from 'node:assert/strict';
// Synthetic name of equivalent length; never a production company or offer.
export const group='ГК «ПримерГруппа»',remainder='Длинный синтетический завод нефтяных продуктов',producer=group+', '+remainder;
export async function inspectProducerWrap(page,{role,width,height}){
 await page.locator('#C .tick>.price-producer-continuation.compact').waitFor();await page.evaluate(()=>document.fonts.ready);
 const result=await page.evaluate(()=>{const h=document.querySelector('#C .thead'),tick=h.querySelector('.tick'),sub=tick.querySelector('span'),tail=h.querySelector('.price-producer-continuation'),last=h.querySelector('.last'),num=last.querySelector('.prices-native-num')||last.querySelector('b'),plot=document.querySelector('#C .plot'),cmp=document.querySelector('#C .cmp'),dl=h.querySelector('dl'),seg=h.querySelector('.seg');
 const box=e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height];},style=e=>{const s=getComputedStyle(e);return {font:s.fontFamily,size:s.fontSize,line:s.lineHeight,weight:s.fontWeight,color:s.color};},lines=e=>{const r=document.createRange();r.selectNodeContents(e);return [...r.getClientRects()].filter(x=>x.width>.01).map(x=>[x.x,x.y,x.width,x.height]);},state=()=>({tick:box(tick),num:box(num),last:box(last),head:box(h),plot:box(plot),cmp:box(cmp),dl:box(dl),seg:box(seg),font:style(sub),lines:lines(sub),bodyWidth:document.documentElement.scrollWidth});
 const actual={...state(),prefix:sub.textContent,tail:tail.textContent,tailBox:box(tail),tailFont:style(tail),tailLines:lines(tail)};
 tail.remove();const prefix=state();tick.append(tail);return {actual,prefix};
 });
 const {actual:a,prefix:b}=result,near=(v,w)=>assert.ok(Math.abs(v-w)<.05,JSON.stringify(result));

 assert.equal(a.prefix,'Туркменистан, '+group+',');
 assert.equal(a.tail,remainder);
 assert.deepEqual(a.tailFont,a.font,'continuation must use exact native subtitle typography');assert.equal(a.bodyWidth,width);
 const overlaps=(x,y)=>Math.min(x[0]+x[2],y[0]+y[2])-Math.max(x[0],y[0])>.1&&Math.min(x[1]+x[3],y[1]+y[3])-Math.max(x[1],y[1])>.1;
 for(const l of a.tailLines){assert.ok(l[0]>=a.head[0]-.1&&l[0]+l[2]<=a.head[0]+a.head[2]+.1&&l[1]>=a.head[1]-.1&&l[1]+l[3]<=a.head[1]+a.head[3]+.1,'tail clipped');for(const r of [a.last,a.dl,a.seg])assert.ok(!overlaps(l,r),'tail overlaps another native control');}
 near(a.num[0],b.num[0]);near(a.num[2],b.num[2]);near(a.num[3],b.num[3]);near(a.plot[0],b.plot[0]);near(a.plot[2],b.plot[2]);
 assert.ok(a.tailLines.length<=2,'producer occupies at most three lines');assert.ok(Math.abs(a.tailLines[0][1]-a.lines.at(-1)[1]-parseFloat(a.font.line))<.2,'no extra interline gap');if(width>900){near(a.num[1],b.num[1]);if(width>1200){near(a.seg[0],b.seg[0]);near(a.seg[1],b.seg[1]);}else{assert.ok(a.dl[1]>=a.tailLines.at(-1)[1]+a.tailLines.at(-1)[3]-.1);assert.ok(a.seg[1]>=a.tailLines.at(-1)[1]+a.tailLines.at(-1)[3]-.1);}}else{near(a.num[1]-b.num[1],a.tick[3]-b.tick[3]);}
 if(process.env.QA_HEADER_SCREENSHOT_DIR)await page.locator('#C .thead').screenshot({path:process.env.QA_HEADER_SCREENSHOT_DIR+'/'+role+'-'+width+'.png'});
 console.log('PRODUCER_WRAP_NATIVE_PASS',JSON.stringify({role,width,height,...result}));return result;
}
