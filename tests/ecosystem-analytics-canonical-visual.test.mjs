import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const dir='portal-src/ecosystem-v2';
const js=fs.readFileSync(dir+'/assets/market-analytics-live.js','utf8');
const css=fs.readFileSync(dir+'/assets/market-analytics-live.css','utf8');
test('all three roles share one canonical interactive analytics renderer and the same news component',()=>{
 for(const role of ['admin','client','agent']){
  const h=fs.readFileSync(dir+'/'+role+'.html','utf8');
  for(const name of ['market-analytics-live.js','market-analytics-live.css']){
   const v=crypto.createHash('sha256').update(fs.readFileSync(dir+'/assets/'+name)).digest('hex').slice(0,16);
   assert.ok(h.includes(name+'?v='+v),role+': '+name);
  }
  assert.match(h,/\/news-live\.js\?v=/);
 }
 assert.match(js,/lens3\(zone\.x\+zone\.w\*\(ph\?\.46:\.49\),zone\.y\+zone\.h\*\(ph\?\.88:\.86\),s,-\.30\+tilt\[0\],\.24,6\)/);
 assert.match(js,/pos\[q\]\+=\(i-pos\[q\]\)\*e/);
 assert.match(js,/mouse\[0\]\/W-\.5\)\*\.16/);
 assert.match(js,/requestAnimationFrame\(frame\)/);
 assert.match(js,/segments\[j\]!==q\.segments\[j-1\]/);
 assert.match(js,/Date\.parse\(Q4\[i\]\.dates\[j\]\)/);
 assert.doesNotMatch(js,/<svg viewBox|4211|Date\.UTC\(2026, 11, 28\)/);
 assert.match(css,/#market-canonical-fx\{position:fixed;inset:0;width:100%;height:100%;pointer-events:none\}/);
});
test('Agent has dedicated read-only path and strict projection version; no unverified forecast range',()=>{
 const load=js.slice(js.indexOf('async function load(){'),js.indexOf('function check(){'));
 assert.match(load,/role==='agent'\?'\/portal\/api\/v1\/agent\/analytics'/);
 assert.match(js,/RONA_AGENT_ANALYTICS_CANONICAL_DAILY_V1/);
 assert.match(js,/AGENT_PUBLISHED_MARKET_ONLY_V2/);
 assert.match(js,/PLATTS_CONFIRMED_PUBLISHED_MODEL/);
 assert.doesNotMatch(js,/localStorage|service_role|supabase\.co/);
});
import vm from 'node:vm';
test('canvas projection moves with pointer and swaps selected glass wall without fabricated dates',()=>{
 const calls=[];
 const c={fillStyle:'',strokeStyle:'',lineWidth:1,beginPath(){},closePath(){},moveTo(x,y){calls.push(['move',x,y])},lineTo(x,y){calls.push(['line',x,y])},stroke(){},fill(){},arc(){},fillText(s,x,y){calls.push(['text',s,x,y])},setLineDash(){},createLinearGradient(){return {addColorStop(){}}},createRadialGradient(){return {addColorStop(){}}}};
 const cfg={body:{dataset:{role:'admin',lens:'home'}},querySelector(){return null},addEventListener(){}};
 const context={window:{RONA_LANG:{lang:'ru'}},document:cfg,matchMedia:()=>({matches:false}),innerWidth:1366,addEventListener(){},setInterval(){},MutationObserver:class{observe(){}},performance:{now:()=>1000},console};
 vm.createContext(context);
 const source=js.replace('check();\n})();',`window.testScene=(state)=>{f=state.c;model=state.model;selected=state.selected;W=1366;H=768;zone={x:390,y:96,w:586,h:560};mouse=state.mouse;pins=[];tip=null;for(let i=0;i<80;i++)draw(0,9,.1);return {tilt:tilt[0],pos:[...pos]};};\n})();`);
 vm.runInContext(source,context);
 const model={latest:'2026-12-28',products:Object.fromEntries(['AI92','AI95','DT','LPG'].map((k,i)=>[k,{dates:['2026-12-01','2026-12-04','2026-12-28'],values:[800+i*15,810+i*15,805+i*15],segments:[0,0,1],forecast:{month:'2027-01',low:780,base:810,high:850}}]))};
 const l=context.window.testScene({c,model,selected:'AI92',mouse:[250,350]});const left=calls.filter(x=>x[0]==='move').at(-20);calls.length=0;
 const r=context.window.testScene({c,model,selected:'AI95',mouse:[1100,350]});const right=calls.filter(x=>x[0]==='move').at(-20);
 assert.ok(l.tilt<0&&r.tilt>0);assert.notDeepEqual(left,right);assert.ok(r.pos[1]<.0001&&r.pos[0]>.9999);assert.ok(calls.some(x=>x[0]==='text'&&x[1]==='2027-01'));
 assert.ok(calls.flatMap(x=>x.slice(1).filter(v=>typeof v==='number')).every(Number.isFinite));
});
test('agent normalizer strictly rejects other projections and preserves sparse genuine forward rather than inventing fan',()=>{
 const ctx={window:{RONA_LANG:{lang:'ru'}},document:{body:{dataset:{role:'agent',lens:'home'}},querySelector(){return null},addEventListener(){}},matchMedia:()=>({matches:false}),innerWidth:1366,addEventListener(){},setInterval(){},MutationObserver:class{observe(){}},performance:{now:()=>1000}};
 vm.createContext(ctx);vm.runInContext(js.replace('check();\n})();','window.qaNormalize=normalize;\n})();'),ctx);
 const source={version:'RONA_AGENT_ANALYTICS_CANONICAL_DAILY_V1',projection:'AGENT_PUBLISHED_MARKET_ONLY_V2',latestTradeDate:'2026-12-23',products:{AI92:{dates:['23.12'],values:[800],historyOnly:true,dailyMonitor:{version:'RONA_MARKET_OBSERVED_DAILY_V1',granularity:'OBSERVATION_DATE',sourceFamily:'PLATTS',sourceStatus:'CONFIRMED',noInterpolation:true,notMonthlyMaturityCurve:true,observationCount:1,observedDates:['2026-12-23']},basis:'PLATTS_GASOLINE_FOB_MED',forecast:null,datedForward:{month:'2027-01',forward:810,asOf:'2026-12-23',kind:'DATED_PUBLISHED_FORWARD',historical:true},rona:{reference:1,bases:[['internal',1]]}}}};
 const p=ctx.window.qaNormalize(source).products.AI92;assert.equal(p.values[0],800);assert.equal(p.forecast,null);assert.equal(p.forward.value,810);assert.equal(p.rona.length,0);
 source.products.AI92.forecast={month:'2027-01',low:790,base:810,high:830,forward:810,sourceAsOf:'2026-12-23',sourceRef:'PLATTS_CONFIRMED_PUBLISHED_MODEL',kind:'INDICATIVE_SCENARIO_RANGE'};
 assert.equal(ctx.window.qaNormalize(source).products.AI92.forecast.base,810);
 source.products.AI92.forecast.sourceRef='INTERNAL';assert.equal(ctx.window.qaNormalize(source).products.AI92.forecast,null);
 const wrong={...source,version:'RONA_ADMIN_ANALYTICS_CANONICAL_DAILY_V1'};assert.equal(ctx.window.qaNormalize(wrong),null);
 source.products.AI92.dailyMonitor.noInterpolation=false;const bad=ctx.window.qaNormalize(source).products.AI92;assert.equal(bad.values.length,0);assert.equal(bad.forward,null);
});
