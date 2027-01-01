import assert from 'node:assert/strict';
const lpgRound=(c,x,ceil=false)=>{const a=BigInt(c)*100000n,b=BigInt(x)*541n;return Number(ceil?(a+b-1n)/b:(2n*a+b)/(2n*b));};
const lpgMonth=(m)=>'2026-'+String(m).padStart(2,'0')+'-01';
const lpgFxDay=(d)=>{let t=new Date(d+'T00:00:00Z');t.setUTCDate(t.getUTCDate()-1);while([0,6].includes(t.getUTCDay()))t.setUTCDate(t.getUTCDate()-1);return t.toISOString().slice(0,10);};
// Synthetic input series only. No actual source rows, private tariffs or RONA
// price in test fixtures. Density is a statutory public conversion convention.
export const referenceFixture=(forecastFx=45000)=>{
 const observations=Array.from({length:12},(_,i)=>{const date=lpgMonth(i+1),plnCentsPerM3=110500+2500*i+(i%3)*4000,fxPlnPerUsdX10000=39000+i*370;return {date,period:date.slice(0,7),valueUsdT:lpgRound(plnCentsPerM3,fxPlnPerUsdX10000),type:'HISTORICAL_CONVERTED_PUBLIC_REFERENCE',plnCentsPerM3,fxPlnPerUsdX10000,fxDate:lpgFxDay(date)};});
 const last=observations.at(-1),fxPlnPerUsdX10000=forecastFx,date='2027-01-01',fxDate=lpgFxDay(date),valueUsdT=lpgRound(last.plnCentsPerM3,fxPlnPerUsdX10000),margin=Math.max(...observations.slice(3).map((o,i)=>lpgRound(Math.abs(o.plnCentsPerM3-observations[i+2].plnCentsPerM3),o.fxPlnPerUsdX10000,true)));
 return {source:'RONA_LPG_MARKET_REFERENCE_V1',status:'PUBLISHED_EXTERNAL_REFERENCE',method:'PL_KAS_VAT_MONTHLY_USD_T_V1',unit:'USD/t',retrievedOn:'2027-01-01',densityKgM3:541,observations,forecast:{date,asOf:fxDate,valueUsdT,lowUsdT:valueUsdT-margin,highUsdT:valueUsdT+margin,type:'FORECAST_SCENARIO',method:'LAST_PLN_M3_CARRY_FORWARD_REVALUE_NBP',intervalKind:'SCENARIO_SENSITIVITY_NOT_CONFIDENCE_INTERVAL',plnCentsPerM3:last.plnCentsPerM3,fxPlnPerUsdX10000,fxDate}};
};

// Synthetic daily calculation series: no business values or source coefficients.
export const derivedReferenceFixture=(revision=0)=>({source:'RONA_LPG_MARKET_REFERENCE_V2',status:'PUBLISHED_DERIVED_REFERENCE',method:'PL_ORLEN_MIX_PLOCK_EXPERT_NETBACK_MOZYR_DAP_KIRGILI_V1',unit:'USD/t',basis:'DAP ст. Киргили',retrievedOn:'2027-01-01',asOf:'2027-01-01',observations:Array.from({length:366},(_,i)=>({date:new Date(Date.UTC(2026,0,1+i)).toISOString().slice(0,10),valueUsdTCents:i===365?187654+revision:180000+(i*137)%5000,type:'DAILY_CALCULATED_REFERENCE'}))});
export async function installLpgRingProbe(page){
 await page.addInitScript(()=>{let design;window.__qaLpgRing=[];window.__qaLpgRingCalls=0;window.__qaLpgRingMarketInput=false;Object.defineProperty(window,'RONA_PRICES_DESIGN_V1',{configurable:true,get:()=>design,set:value=>{design={...value,draw(ctx,options){window.__qaLpgRing=JSON.parse(JSON.stringify(options.rows));window.__qaLpgRingCalls++;window.__qaLpgRingMarketInput||=Object.hasOwn(options,'gold');return value.draw(ctx,options);}};}});});
}
// Inspect actual native canvas commands (including the static offscreen layer).
export async function installLpgCanvasProbe(page){await page.addInitScript(()=>{
 const audit={main:[],forecast:[],derivedMA:[],navigator:[],bars:0,threads:0};window.__qaLpgCanvas=audit;window.__qaResetLpgCanvas=()=>{audit.main=[];audit.forecast=[];audit.derivedMA=[];audit.navigator=[];audit.bars=0;audit.threads=0;};
 const active=()=>document.querySelector('#C .plot[data-lpg-reference=true]');
 for(const proto of [CanvasRenderingContext2D.prototype,...(typeof OffscreenCanvasRenderingContext2D==='function'?[OffscreenCanvasRenderingContext2D.prototype]:[])]){
  const paths=new WeakMap(),original={beginPath:proto.beginPath,moveTo:proto.moveTo,lineTo:proto.lineTo,stroke:proto.stroke,fillRect:proto.fillRect};
  proto.beginPath=function(){paths.set(this,[]);return original.beginPath.apply(this,arguments);};
  for(const name of ['moveTo','lineTo'])proto[name]=function(x,y){paths.get(this)?.push([x,y]);return original[name].apply(this,arguments);};
  proto.stroke=function(){if(active()){const color=String(this.strokeStyle).replace(/\s/g,''),dash=this.getLineDash().join(','),path=paths.get(this)||[],row={path:path.slice(),width:this.lineWidth};if(color.includes('255,250,238')&&path.length)audit.main.push(row);if(dash==='6,5'&&color.includes('255,206,120'))(active()?.dataset.lpgAsOf?audit.derivedMA:audit.forecast).push(row);if(color.includes('176,206,248')&&path.length>2)audit.navigator.push(row);if(color.includes('255,210,138'))audit.threads++;for(const k of ['main','forecast','derivedMA','navigator'])if(audit[k].length>100)audit[k].shift();}return original.stroke.apply(this,arguments);};
  proto.fillRect=function(x,y,w,h){if(active()&&Math.abs(w-1.2)<.01&&/72,214,150|255,100,84/.test(String(this.fillStyle).replace(/\s/g,'')))audit.bars++;return original.fillRect.apply(this,arguments);};
 }
});}
export async function assertReferenceGraph(page,{sale,admin=false,readCount,heavyCount,emit}){
 const plot=page.locator('#C .plot'),chart=page.locator('#C .plot[data-lpg-reference=true]'),toggle=page.locator('#C [data-lpg-reference-toggle="true"]');
 await chart.waitFor({state:'visible'});
 const matrix=page.locator('#L .offers tbody');
 await page.waitForFunction(value=>window.__qaLpgRing?.some(x=>x.value.includes(value)),sale);
 const m=await matrix.textContent(),r=await page.evaluate(()=>window.__qaLpgRing);
 assert.ok(m.includes(sale),m);assert.ok(r.some(x=>x.value.includes(sale)),JSON.stringify(r));assert.equal(await page.evaluate(()=>window.__qaLpgRingMarketInput),false,'market quote must never feed the selling ring');
 const action=page.locator('#L .keys button'),actions=await action.evaluateAll(nodes=>nodes.map(n=>[n.textContent,n.disabled]));
 const verify=async()=>{
  assert.equal(await chart.count(),1);
  assert.equal(await chart.getAttribute('data-lpg-observed'),'12');
  assert.match(await chart.getAttribute('data-lpg-forecast'),/^2027-01-01$/);
  assert.equal(await page.locator('#C .lpg-reference-chart,#C .plot svg').count(),0);
  assert.equal(await page.locator('#pins [data-lpg-reference-pin]').count(),1);
  assert.match(await plot.getAttribute('aria-label'),/Польша.*не цена RONA.*чувствительности/);const accessible=await plot.getAttribute('aria-label');for(const o of referenceFixture().observations)assert.ok(accessible.includes(o.period+' '+o.valueUsdT+' USD/т'),'every real monthly value remains accessible');assert.equal(await page.locator('#C .tick h2').innerText(),'СУГ (СПБТ)');assert.equal(await page.locator('#C .tick span').innerText(),'Польша · ориентир KAS');
  const avg=page.locator('#C .cmp .avg');assert.match(await avg.innerText(),/Прогноз.*KAS.*NBP/);assert.equal(await avg.locator('a').count(),4);assert.match(await avg.getAttribute('title'),/PLN\/м³.*NBP/);
  assert.equal(await page.locator('#C .cmp .seg:last-child button').first().isDisabled(),true);
  assert.equal(await page.locator('#C .cmp .seg:last-child button').last().getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#C .thead .seg button:enabled').count(),3);
  assert.equal(await toggle.count(),1);assert.equal(await toggle.getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#C .last .prices-hero-unit').innerText(),'Прогноз');
  const nativeControl=page.locator('#C .cmp .seg:last-child button').last(),tb=await toggle.boundingBox(),nb=await nativeControl.boundingBox();assert.ok(Math.abs(tb.height-nb.height)<.02,'reference toggle must use exact native chart segment height');assert.equal(await nativeControl.evaluate(e=>getComputedStyle(e.parentElement).marginTop),'0px','no legacy adjacent agent segment spacing');
  assert.equal(await matrix.textContent(),m);assert.deepEqual(await page.evaluate(()=>window.__qaLpgRing),r);
  assert.deepEqual(await action.evaluateAll(nodes=>nodes.map(n=>[n.textContent,n.disabled])),actions);
 };
 await verify();const before=readCount(),heavyBefore=heavyCount();
 // Every approved period uses only confirmed monthly observations; the
 // dashed forecast has two endpoints, never a fake MA or candle.
 const periods=page.locator('#C .thead .seg button');
 for(const [index,months] of [[0,1],[1,3],[2,6]]){
  await page.evaluate(()=>__qaResetLpgCanvas());await periods.nth(index).click();
  assert.equal(await chart.getAttribute('data-lpg-period'),String(months));assert.equal(await periods.nth(index).getAttribute('aria-pressed'),'true');
  try{await page.waitForFunction(({months,mobile})=>{const a=__qaLpgCanvas;return a.main.some(x=>x.path.length===months)&&a.forecast.some(x=>x.path.length===2&&Math.abs(x.width-1.4)<.01)&&(mobile||a.navigator.some(x=>x.path.length===12)&&a.forecast.some(x=>x.path.length===2&&Math.abs(x.width-1.1)<.01));},{months,mobile:(await page.viewportSize()).width<=900},{timeout:10000});}catch(e){console.error('LPG_NATIVE_CANVAS_AUDIT_FAILED',months,await page.evaluate(()=>({audit:__qaLpgCanvas,plot:document.querySelector('#C .plot')?.getBoundingClientRect().toJSON(),period:document.querySelector('#C .plot')?.dataset.lpgPeriod,hero:document.querySelector('#C .last')?.innerText})));throw e;}
  await page.waitForFunction(months=>{const p=document.querySelector('#C .plot').getBoundingClientRect(),f=document.querySelector('#fx').getBoundingClientRect(),rem=parseFloat(getComputedStyle(document.body).getPropertyValue('--prices-rem')),mobile=innerWidth<=900,x0=p.left-f.left+(mobile?34:46),x1=p.right-f.left-(mobile?112:9.3*rem),start=new Date('2027-01-01T00:00:00Z');start.setUTCMonth(start.getUTCMonth()-months);const days=Math.round((Date.parse('2027-01-01T00:00:00Z')-start.getTime())/86400000)+1,latest=__qaLpgCanvas.forecast.findLast(x=>Math.abs(x.width-1.4)<.01);return !!latest&&Math.abs(latest.path.at(-1)[0]-(x1-(x1-x0)*.5/days))<1;},months,{timeout:10000});
  const ca=await page.evaluate(()=>__qaLpgCanvas);assert.equal(ca.bars,0);assert.equal(ca.threads,0);assert.ok(ca.forecast.every(x=>x.path.length===2),'no false MA or forecast observation history');
  const g=await page.evaluate(()=>{const p=document.querySelector('#C .plot').getBoundingClientRect(),f=document.querySelector('#fx').getBoundingClientRect(),rem=parseFloat(getComputedStyle(document.body).getPropertyValue('--prices-rem')),mobile=innerWidth<=900;return {plot:{x:p.x,y:p.y,w:p.width,h:p.height},x0:p.left-f.left+(mobile?34:46),x1:p.right-f.left-(mobile?112:9.3*rem),y0:p.top-f.top+16,y1:p.bottom-f.top-(mobile?26:72)-(mobile||p.height<330?0:60),mobile,rem,hero:document.querySelector('#C .last').getBoundingClientRect().toJSON(),headChildren:[...document.querySelector('#C .thead').children].map(e=>({text:e.innerText,rect:e.getBoundingClientRect().toJSON()})),cmpChildren:[...document.querySelector('#C .cmp').children].map(e=>({text:e.innerText,rect:e.getBoundingClientRect().toJSON()}))};});
  const mainDash=ca.forecast.findLast(x=>Math.abs(x.width-1.4)<.01),end=mainDash.path.at(-1),startDate=new Date('2027-01-01T00:00:00Z');startDate.setUTCMonth(startDate.getUTCMonth()-months);const days=Math.round((Date.parse('2027-01-01T00:00:00Z')-startDate.getTime())/86400000)+1;
  assert.ok(Math.abs(end[0]-(g.x1-(g.x1-g.x0)*.5/days))<1,'exact native chart right edge and real monthly period: '+JSON.stringify({months,g,end}));
  assert.ok(mainDash.path.every(q=>q[0]>=g.x0-1&&q[0]<=g.x1+1&&q[1]>=g.y0-2&&q[1]<=g.y1+2),'forecast in native plot bounds');
  if(!g.mobile){const nav=ca.forecast.findLast(x=>Math.abs(x.width-1.1)<.01);assert.ok(Math.abs(nav.path.at(-1)[0]-g.x1)<1,'whole-year native navigator end');}
  if(!g.mobile&&months===6){
   const f=await page.locator('#fx').boundingBox(),tip=page.locator('#pins [data-lpg-reference-tip]');
   await page.waitForTimeout(1250);
   await page.mouse.move(f.x+end[0],f.y+end[1]);
   await page.waitForFunction(()=>{const t=document.querySelector('[data-lpg-reference-tip]');return t?.classList.contains('on')&&t.textContent.includes('2027-01')&&t.textContent.includes('Прогноз')&&t.textContent.includes('чувствительности');});
   const observed=mainDash.path[0];
   await page.mouse.move(f.x+observed[0],f.y+observed[1]);
   await page.waitForFunction(()=>{const t=document.querySelector('[data-lpg-reference-tip]');return t?.classList.contains('on')&&t.textContent.includes('2026-12')&&t.textContent.includes('Месячный ориентир')&&!t.textContent.includes('Прогноз');});
   assert.ok((await tip.textContent()).includes(String(referenceFixture().observations.at(-1).valueUsdT)));
   await page.mouse.move(1,1);
   console.log('LPG_NATIVE_REFERENCE_TOOLTIP_PASS');
  }
  console.log('LPG_NATIVE_CANVAS_PERIOD_GEOMETRY',JSON.stringify({months,...g,observedCount:months,forecastCount:1,navigatorCount:g.mobile?0:12,forecastEnd:end}));
 }
 assert.equal(readCount(),before);assert.equal(heavyCount(),heavyBefore);await verify();
 if(process.env.QA_LPG_REFERENCE_SHOTS){const fs=await import('node:fs/promises'),path=await import('node:path'),dir=process.env.QA_LPG_REFERENCE_SHOTS,role=await page.locator('body').getAttribute('data-role'),width=(await page.viewportSize()).width;await fs.mkdir(dir,{recursive:true});await page.screenshot({path:path.resolve(dir,role+'-'+width+'-reference.png'),fullPage:true,animations:'disabled'});await page.locator('#C').screenshot({path:path.resolve(dir,role+'-'+width+'-chart.png'),animations:'disabled'});}
 await toggle.click();await chart.waitFor({state:'detached'});
 assert.equal(await toggle.getAttribute('aria-pressed'),'false');
 assert.equal(await page.locator('.last .prices-native-num').getAttribute('data-price-value'),sale);
 await toggle.click();await chart.waitFor({state:'visible'});await verify();assert.equal(readCount(),before);assert.equal(heavyCount(),heavyBefore);
 // Motion-only isolates frame cadence from intentionally delayed ACK race;
 // the ordinary complete fixture still runs every hidden/rejoin/scope assertion.
 if(process.env.QA_LPG_REFERENCE_MOTION)return;
 // A marker while the browser document is hidden must not fetch either source.
 await page.evaluate(()=>{let hidden=false;Object.defineProperties(document,{hidden:{configurable:true,get:()=>hidden},visibilityState:{configurable:true,get:()=>hidden?'hidden':'visible'}});window.__qaSetLpgHidden=v=>{hidden=v;document.dispatchEvent(new Event('visibilitychange'));};window.__qaSetLpgHidden(true);});
 await emit();await page.waitForTimeout(300);assert.equal(readCount(),before);assert.equal(heavyCount(),heavyBefore);
 await page.evaluate(()=>window.__qaSetLpgHidden(false));
 // Role sockets ignore hidden messages by existing contract; a visible
 // authoritative marker then drives exactly one light probe. Admin queues it.
 if(!admin)await emit();
 await page.locator('#C .plot[data-lpg-reference=true]').waitFor({state:'attached'});
 for(let i=0;i<50&&readCount()===before;i++)await page.waitForTimeout(50);
 assert.equal(readCount(),before+1);assert.equal(heavyCount(),heavyBefore);await verify();
}

export async function assertLpgNativeMotion(page,{role,sale}){
 const plot=page.locator('#C .plot'),toggle=page.locator('#C [data-lpg-reference-toggle=true]');
 assert.equal(await plot.getAttribute('data-lpg-reference'),'true');await plot.scrollIntoViewIfNeeded();
 await page.evaluate(()=>__qaResetNativeMotion());
 await page.waitForFunction(()=>new Set(__qaNativeMotion.filter(x=>x.canvas==='fx'&&x.r===26).map(x=>x.x.toFixed(2))).size>=6&&new Set(__qaNativeMotion.filter(x=>x.canvas==='fx'&&x.r===9).map(x=>x.x.toFixed(2)+':'+x.y.toFixed(2))).size>=3,{},{timeout:25000});
 const m=await page.evaluate(()=>{const list=__qaNativeMotion.filter(x=>x.canvas==='fx'),balls=list.filter(x=>x.r===26),arc=list.filter(x=>x.r===9),frames=[];for(const p of arc)if(!frames.length||p.t-frames.at(-1)>10)frames.push(p.t);const dt=frames.slice(1).map((t,i)=>t-frames[i]).filter(x=>x>15&&x<100).sort((a,b)=>a-b),speeds=[];for(let i=1;i<balls.length;i++){const a=balls[i-1],b=balls[i],dx=b.x-a.x,d=b.t-a.t;if(dx>0&&d>5&&d<350)speeds.push(dx*1000/d);}speeds.sort((a,b)=>a-b);return{frames:frames.length,medianFrameMs:dt[Math.floor(dt.length/2)],pixelsPerSecond:speeds[Math.floor(speeds.length/2)],arcSparks:arc.length,threads:list.filter(x=>x.r===12).length};});
 assert.ok(m.frames>=5&&m.medianFrameMs>=25&&m.medianFrameMs<=55&&m.pixelsPerSecond>=115&&m.pixelsPerSecond<=185,JSON.stringify(m));assert.equal(m.threads,0);
 const refValue=await page.locator('#C .last .prices-native-num').getAttribute('data-price-value');
 const sampleRoll=async(to)=>{await toggle.click();await page.locator('#C .last .prices-native-num[data-price-value="'+to+'"]').waitFor();return page.evaluate(async()=>{const el=document.querySelector('#C .last .prices-native-num'),digits=[...el.querySelectorAll('i[data-v]')],frames=[];const target=digits.map(i=>i.dataset.v);const duration=getComputedStyle(digits[0]).transitionDuration;const start=performance.now();while(performance.now()-start<1350){await new Promise(r=>requestAnimationFrame(r));frames.push(digits.map(i=>getComputedStyle(i).transform).join('|'));}return{target,duration,distinct:new Set(frames).size};});};
 const actual=await sampleRoll(sale);assert.equal(await plot.getAttribute('data-lpg-reference'),null);assert.equal(actual.duration,'1.1s');assert.ok(actual.distinct>=10,JSON.stringify(actual));
 const forecast=await sampleRoll(refValue);assert.equal(await plot.getAttribute('data-lpg-reference'),'true');assert.equal(forecast.duration,'1.1s');assert.ok(forecast.distinct>=10,JSON.stringify(forecast));
 console.log('LPG_NATIVE_REFERENCE_LIVE_MOTION_ROLL_PASS',role,JSON.stringify({m,actual,forecast}));
}

// V2 browser profile: native canvas only; all price/CP/application actions and
// published ring stay bound to the actual fixture selling offer.
// Synthetic dates and values only. Dates are deliberately not the real ledger.
export function plattsReferenceFixture(revision=0){
 const start=Date.UTC(2026,0,28),count=(Date.UTC(2027,0,1)-start)/86400000+1;
 let sourceDate,valueUsdTCents;
 return {source:'RONA_LPG_MARKET_REFERENCE_V3',status:'PUBLISHED_DERIVED_REFERENCE',method:'PLATTS_PROPANE_CIF_NWE_M1_EXPERT_NETBACK_MOZYR_DAP_KIRGILI_V1',unit:'USD/t',basis:'DAP ст. Киргили',retrievedOn:'2027-01-01',asOf:'2026-12-30',observations:Array.from({length:count},(_,i)=>{
 const date=new Date(start+i*86400000).toISOString().slice(0,10),actual=(i%2===0&&i<=332)||i===336;
 if(actual){sourceDate=date;valueUsdTCents=180000+i*17+(i%11)*822+revision;}
 return {date,sourceDate,valueUsdTCents,type:actual?'DAILY_CALCULATED_REFERENCE':'LAST_CONFIRMED_REFERENCE_CARRY'};
 })};
}
export async function assertDerivedGraph(page,{sale,readCount,heavyCount,emit,selectWrong,selectExact,role}){
 const plot=page.locator('#C .plot'),chart=page.locator('#C .plot[data-lpg-reference=true]'),toggle=page.locator('#C [data-lpg-reference-toggle=true]'),matrix=page.locator('#L .offers tbody'),mobile=(await page.viewportSize()).width<=900;
 const wait=async(fn,arg)=>{for(let i=0;i<200;i++){if(await page.evaluate(fn,arg))return;await page.waitForTimeout(50);}assert.fail('V2 native source render did not settle');};
 const cents=v=>(v/100).toFixed(2),v3=!!process.env.QA_LPG_PLATTS_ONLY,fixture=v3?plattsReferenceFixture:derivedReferenceFixture,payload=fixture(),value=cents(payload.observations.at(-1).valueUsdTCents);await chart.waitFor();await wait(v=>window.__qaLpgRing?.some(x=>x.value.includes(v)),sale);const published=await page.evaluate(()=>window.__qaLpgRing),before=readCount(),heavy=heavyCount();assert.ok((await matrix.textContent()).includes(sale));assert.equal(await page.evaluate(()=>window.__qaLpgRingMarketInput),false);
 const verify=async(expected=value)=>{assert.equal(await chart.getAttribute('data-lpg-observed'),String(payload.observations.length));assert.equal(await chart.getAttribute('data-lpg-as-of'),payload.asOf);assert.equal(await chart.getAttribute('data-lpg-forecast'),null);assert.equal(await page.locator('#C .lpg-reference-chart,#C .plot svg').count(),0);assert.equal(await page.locator('#C .tick h2').innerText(),'СУГ (СПБТ)');assert.equal(await page.locator('#C .tick span').innerText(),'Расчёт · DAP Киргили');assert.equal(await page.locator('#C .last .prices-native-num').getAttribute('data-price-value'),expected);assert.match(await page.locator('#C .last').getAttribute('title'),v3?/30\.12\.2026.*Platts.*Propane CIF NWE M1/:/01\.01\.2027.*ORLEN.*NBP/);assert.match(await page.locator('#C .last').getAttribute('title'),/экспертной оценкой нетбэка и доставки/);const geometry=await page.locator('#C .last .prices-native-num').evaluate(n=>{const box=e=>{const b=e.getBoundingClientRect();return {left:b.left,right:b.right,width:b.width};},font=parseFloat(getComputedStyle(n).fontSize);return {hero:box(n),last:box(n.closest('.last')),chart:box(n.closest('#C')),font,digits:[...n.querySelectorAll('i[data-v]')].map(e=>e.getBoundingClientRect().width/font),client:n.clientWidth,scroll:n.scrollWidth};});assert.ok(geometry.hero.left>=geometry.chart.left-1&&geometry.hero.right<=geometry.chart.right+1&&geometry.scroll<=geometry.client+1&&geometry.digits.length===6&&geometry.digits.every(x=>Math.abs(x-.63)<.015),JSON.stringify(geometry));console.log('LPG_DERIVED_FOUR_DIGIT_HERO_FIT',role,(await page.viewportSize()).width,expected,JSON.stringify(geometry));assert.equal(await page.locator('#pins [data-lpg-reference-pin]').count(),1);assert.match(await page.locator('#pins [data-lpg-reference-pin]').textContent(),new RegExp(expected.replace('.','\\.')));assert.equal(await toggle.getAttribute('aria-pressed'),'true');assert.equal(await toggle.innerText(),'Действующая цена RONA');const note=page.locator('#C .cmp .avg');if(v3){assert.equal(await page.locator('#C .thead .seg button').first().getAttribute('title'),'Ежедневные расчётные значения');assert.match(await note.innerText(),/Platts · Propane CIF NWE M1/);assert.match(await note.getAttribute('title'),/30\.12\.2026/);assert.doesNotMatch(await note.innerText(),/ORLEN|NBP/);const m=await note.evaluate(n=>{const box=e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height];},span=n.querySelector('span'),plot=document.querySelector('#C .plot'),cmp=n.closest('.cmp'),text=span.textContent,range=document.createRange(),b=n.getBoundingClientRect(),c=n.closest('#C').getBoundingClientRect();range.selectNodeContents(span);const r=range.getBoundingClientRect(),after={plot:box(plot),cmp:box(cmp),label:[r.left,r.right,r.top,r.bottom],contained:r.left>=c.left-1&&r.right<=c.right+1&&r.top>=b.top-1&&r.bottom<=b.bottom+1};span.textContent='Среднее за 20 дней · ORLEN · NBP';const before={plot:box(plot),cmp:box(cmp)};span.textContent=text;return {before,after};});assert.ok(m.after.contained,JSON.stringify(m));assert.deepEqual(m.after.plot,m.before.plot,'same native plot geometry');assert.deepEqual(m.after.cmp,m.before.cmp,'same native controls geometry');console.log('LPG_PLATTS_SOURCE_LABEL_FIT',role,(await page.viewportSize()).width,JSON.stringify(m));}else{assert.deepEqual(await note.locator('a').allTextContents(),['ORLEN','NBP']);assert.equal(await note.locator('a').first().getAttribute('href'),'https://paliwa.orlen.pl/pl/notowania/loco-terminal');}assert.equal(await page.locator('#C .cmp .seg:last-child button:enabled').count(),2);assert.equal(await page.locator('#C .thead .seg button:enabled').count(),3);assert.doesNotMatch(await chart.getAttribute('aria-label'),/Прогноз|FORECAST|сценарий/i);assert.match(await chart.getAttribute('aria-label'),v3?/2026-01-28.*2027-01-01.*2026-12-30/:/2026-01-01.*2027-01-01/);assert.deepEqual(await page.evaluate(()=>window.__qaLpgRing),published);};
 await verify();assert.equal(await chart.getAttribute('data-lpg-kind'),'bars');const periods=page.locator('#C .thead .seg button'),kind=page.locator('#C .cmp .seg:last-child button');
 for(const [i,n] of [[0,31],[1,92],[2,183]]){await page.evaluate(()=>__qaResetLpgCanvas());await periods.nth(i).click();const vals=payload.observations.slice(-n).map(x=>x.valueUsdTCents);assert.deepEqual(await page.locator('#C .thead dl dd').allTextContents(),[cents(Math.min(...vals)),cents(Math.max(...vals))]);await wait(({n,mobile,count})=>{const a=__qaLpgCanvas;return a.bars>0&&a.derivedMA.some(x=>x.path.length===n)&&(mobile||a.navigator.some(x=>x.path.length===count));},{n,mobile,count:payload.observations.length});assert.equal(await page.evaluate(()=>__qaLpgCanvas.forecast.length),0);assert.equal(await page.evaluate(()=>__qaLpgCanvas.threads),0);await page.evaluate(()=>__qaResetLpgCanvas());await kind.last().click();assert.equal(await chart.getAttribute('data-lpg-kind'),'line');await wait(({n,mobile,count})=>__qaLpgCanvas.main.some(x=>x.path.length===n)&&(mobile||__qaLpgCanvas.navigator.some(x=>x.path.length===count)),{n,mobile,count:payload.observations.length});assert.equal(await page.evaluate(()=>__qaLpgCanvas.forecast.length),0);await kind.first().click();}
 if(!mobile){await kind.last().click();const b=await plot.boundingBox(),rem=await page.evaluate(()=>parseFloat(getComputedStyle(document.body).getPropertyValue('--prices-rem'))||14.2);await page.mouse.move(b.x+b.width-9.3*rem-2,b.y+b.height*.32);const tip=page.locator('#pins [data-lpg-reference-tip].on');await tip.waitFor();assert.equal(await tip.locator(':scope > b').innerText(),'01.01.2027');assert.match(await tip.innerText(),v3?/Platts/:/ORLEN\/NBP/);if(v3)assert.match(await tip.innerText(),/Котировка от\s*2026-12-30/);assert.match(await tip.innerText(),new RegExp(value.replace('.','\\.')));}assert.equal(readCount(),before);assert.equal(heavyCount(),heavy);
 await toggle.click();assert.equal(await chart.count(),0);assert.ok((await matrix.textContent()).includes(sale));assert.equal(await page.locator('#C .last .prices-native-num').getAttribute('data-price-value'),sale);await toggle.click();await chart.waitFor();await verify();
 await selectWrong();assert.equal(await chart.count(),0);assert.equal(await toggle.isVisible(),false);await selectExact();await chart.waitFor();await verify();assert.equal(readCount(),before,'route switching uses same verified scope cache');
 await emit();if(v3){for(let i=0;i<100&&readCount()===before;i++)await page.waitForTimeout(50);await chart.waitFor();}const latest=cents(fixture(v3?0:100).observations.at(-1).valueUsdTCents);await wait(v=>document.querySelector('#C .last .prices-native-num')?.dataset.priceValue===v,latest);await verify(latest);assert.equal(readCount(),before+1);assert.equal(heavyCount(),heavy);console.log(v3?'LPG_PLATTS_NATIVE_PASS':'LPG_DERIVED_NATIVE_366_PASS',role,(await page.viewportSize()).width,latest);
}
export async function assertDerivedMotion(page,{role,sale}){
 const plot=page.locator('#C .plot[data-lpg-reference=true]'),kind=page.locator('#C .cmp .seg:last-child button'),toggle=page.locator('#C [data-lpg-reference-toggle=true]');await plot.waitFor();await plot.scrollIntoViewIfNeeded();assert.equal(await plot.getAttribute('data-lpg-kind'),'bars');
 const observe=async(line)=>{await page.evaluate(()=>__qaResetNativeMotion());let data;const deadline=Date.now()+25000;do{data=await page.evaluate(()=>({p:__qaNativeMotion.filter(x=>x.canvas==='fx'),wave:__qaNativeWave.filter(x=>x.canvas==='fx')}));const d=r=>new Set(data.p.filter(x=>x.r===r).map(x=>x.x.toFixed(2)+':'+x.y.toFixed(2))).size;if(d(9)>=3&&(line?d(26)>=6:new Set(data.wave.map(x=>x.x.toFixed(2))).size>=3))break;await page.waitForTimeout(35);}while(Date.now()<deadline);const d=r=>new Set(data.p.filter(x=>x.r===r).map(x=>x.x.toFixed(2)+':'+x.y.toFixed(2))).size;assert.ok(d(9)>=3,'actual moving exchange-wall sparks');assert.equal(d(12)+d(8),0,'no false thread linking a calculated reference to a selling offer');if(!line){assert.equal(d(26),0,'source candles have no line ball');assert.ok(new Set(data.wave.map(x=>x.x.toFixed(2))).size>=3,'source matrix wave moves');return{waveFrames:data.wave.length,arcs:d(9),lineBalls:0};}const balls=data.p.filter(x=>x.r===26),speeds=[];for(let i=1;i<balls.length;i++){const a=balls[i-1],b=balls[i],dx=b.x-a.x,dt=b.t-a.t;if(dx>0&&dt>5&&dt<350)speeds.push(dx*1000/dt);}speeds.sort((a,b)=>a-b);const speed=speeds[Math.floor(speeds.length/2)];assert.ok(speeds.length>=3&&speed>=115&&speed<=185,JSON.stringify({speed,speeds}));return {pixelsPerSecond:speed,arcs:d(9),lineBalls:d(26)};};
 const bars=await observe(false);await kind.last().click();assert.equal(await plot.getAttribute('data-lpg-kind'),'line');const line=await observe(true);const ref=await page.locator('#C .last .prices-native-num').getAttribute('data-price-value');const roll=async(to)=>{await toggle.click();await page.locator('#C .last .prices-native-num[data-price-value="'+to+'"]').waitFor();return page.evaluate(async()=>{const digits=[...document.querySelectorAll('#C .last .prices-native-num i[data-v]')],frames=[],start=performance.now();while(performance.now()-start<1400){await new Promise(r=>requestAnimationFrame(r));frames.push(digits.map(i=>getComputedStyle(i).transform).join('|'));}return{duration:getComputedStyle(digits[0]).transitionDuration,distinct:new Set(frames).size};});};const actual=await roll(sale),reference=await roll(ref);assert.equal(actual.duration,'1.1s');assert.equal(reference.duration,'1.1s');assert.ok(actual.distinct>=10&&reference.distinct>=10,JSON.stringify({actual,reference}));console.log('LPG_DERIVED_NATIVE_MOTION_ROLL_PASS',role,JSON.stringify({bars,line,actual,reference}));
}
