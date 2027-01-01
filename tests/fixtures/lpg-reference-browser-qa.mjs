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

export async function installLpgRingProbe(page){
 await page.addInitScript(()=>{let design;window.__qaLpgRing=[];window.__qaLpgRingCalls=0;window.__qaLpgRingMarketInput=false;Object.defineProperty(window,'RONA_PRICES_DESIGN_V1',{configurable:true,get:()=>design,set:value=>{design={...value,draw(ctx,options){window.__qaLpgRing=JSON.parse(JSON.stringify(options.rows));window.__qaLpgRingCalls++;window.__qaLpgRingMarketInput||=Object.hasOwn(options,'gold');return value.draw(ctx,options);}};}});});
}
export async function assertReferenceGraph(page,{sale,admin=false,readCount,heavyCount,emit}){
 const plot=page.locator('#C .plot'),chart=plot.locator(':scope > .lpg-reference-chart'),toggle=page.locator('#C [data-lpg-reference-toggle="true"]');
 await chart.waitFor({state:'visible'});
 const matrix=page.locator('#L .offers tbody');
 await page.waitForFunction(value=>window.__qaLpgRing?.some(x=>x.value.includes(value)),sale);
 const m=await matrix.textContent(),r=await page.evaluate(()=>window.__qaLpgRing);
 assert.ok(m.includes(sale),m);assert.ok(r.some(x=>x.value.includes(sale)),JSON.stringify(r));assert.equal(await page.evaluate(()=>window.__qaLpgRingMarketInput),false,'market quote must never feed the selling ring');
 const action=page.locator('#L .keys button'),actions=await action.evaluateAll(nodes=>nodes.map(n=>[n.textContent,n.disabled]));
 const verify=async()=>{
  assert.equal(await chart.count(),1);
  assert.equal(await chart.locator('[data-reference-point="observed"]').count(),12);
  assert.equal(await chart.locator('[data-reference-point="forecast"]').count(),1);
  assert.equal(await chart.locator('[data-reference-segment="forecast"]').getAttribute('stroke-dasharray'),'6 5');
  assert.match(await plot.getAttribute('aria-label'),/Польша.*не цена RONA.*чувствительности/);
  assert.match(await chart.locator('.lpg-reference-source').innerText(),/KAS Польша.*NBP/);
  assert.equal(await toggle.count(),1);assert.equal(await toggle.getAttribute('aria-pressed'),'true');
  assert.equal(await matrix.textContent(),m);assert.deepEqual(await page.evaluate(()=>window.__qaLpgRing),r);
  assert.deepEqual(await action.evaluateAll(nodes=>nodes.map(n=>[n.textContent,n.disabled])),actions);
 };
 await verify();const before=readCount(),heavyBefore=heavyCount();
 await toggle.click();await chart.waitFor({state:'detached'});
 assert.equal(await toggle.getAttribute('aria-pressed'),'false');
 assert.equal(await page.locator('.last .prices-native-num').getAttribute('data-price-value'),sale);
 await toggle.click();await chart.waitFor({state:'visible'});await verify();assert.equal(readCount(),before);assert.equal(heavyCount(),heavyBefore);
 // A marker while the browser document is hidden must not fetch either source.
 await page.evaluate(()=>{let hidden=false;Object.defineProperties(document,{hidden:{configurable:true,get:()=>hidden},visibilityState:{configurable:true,get:()=>hidden?'hidden':'visible'}});window.__qaSetLpgHidden=v=>{hidden=v;document.dispatchEvent(new Event('visibilitychange'));};window.__qaSetLpgHidden(true);});
 await emit();await page.waitForTimeout(300);assert.equal(readCount(),before);assert.equal(heavyCount(),heavyBefore);
 await page.evaluate(()=>window.__qaSetLpgHidden(false));
 // Role sockets ignore hidden messages by existing contract; a visible
 // authoritative marker then drives exactly one light probe. Admin queues it.
 if(!admin)await emit();
 await page.locator('.lpg-reference-chart [data-reference-point="forecast"]').waitFor({state:'attached'});
 for(let i=0;i<50&&readCount()===before;i++)await page.waitForTimeout(50);
 assert.equal(readCount(),before+1);assert.equal(heavyCount(),heavyBefore);await verify();
}
