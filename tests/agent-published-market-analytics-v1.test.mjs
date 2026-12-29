import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {onRequest,validateAgentProjection} from '../functions/portal/api/v1/agent/analytics.js';
const VERSION='RONA_AGENT_ANALYTICS_CANONICAL_DAILY_V1',PROJECTION='AGENT_PUBLISHED_MARKET_ONLY_V2';
const empty=()=>({dates:[],values:[],basis:'',historyOnly:true,spotFreshness:'UNAVAILABLE',dailyMonitor:null,forecast:null,datedForward:null,calculationRule:null});
const basis={AI92:'PLATTS_GASOLINE_FOB_MED',AI95:'AI92_PLUS_40_PLANNING_LAYER',DT:'PLATTS_ULSD_PHYSICAL_COMPOSITE',LPG:'PLATTS_PROPANE_CIF_NWE_FINANCIAL_FIXED_DELIVERY'};
function fixture(has=true){const d='2026-12-23',dates=['21.12','23.12'];const products={};for(const k of Object.keys(basis))products[k]=has?{dates,values:k==='AI95'?[130,140]:[90,100],basis:basis[k],historyOnly:true,spotFreshness:k==='LPG'?'TO_VERIFY_FRESHNESS':'STALE_SOURCE',dailyMonitor:{version:'RONA_MARKET_OBSERVED_DAILY_V1',granularity:'OBSERVATION_DATE',sourceFamily:'PLATTS',sourceStatus:'CONFIRMED',noInterpolation:true,notMonthlyMaturityCurve:true,observationCount:2,observedDates:['2026-12-21',d],segmentIds:[0,1],status:'VERIFIED_DAILY_OBSERVATIONS',sourceGap:true,...(k==='DT'||k==='LPG'?{deliveryMonth:k==='LPG'?'2026-12':null}:{})},forecast:null,datedForward:k==='LPG'?null:{month:'2027-01',forward:110,asOf:d,kind:'DATED_PUBLISHED_FORWARD',historical:true},calculationRule:k==='AI95'?'AI92+40':null}:empty();return {version:VERSION,projection:PROJECTION,latestTradeDate:has?d:null,products}}
const request=(headers={},method='GET',query='')=>({request:new Request('https://ronaoil.com/portal/api/v1/agent/analytics'+query,{method,headers})});
const token={cookie:'rona_portal_at=valid-token'};
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
const mock=async(fn,run)=>{const prev=globalThis.fetch;globalThis.fetch=fn;try{return await run()}finally{globalThis.fetch=prev}};

test('all four historical source-backed series, dated forward separately, no stale scenario ranges',()=>{
 const p=fixture();assert.deepEqual(validateAgentProjection(p),p);assert.deepEqual(validateAgentProjection(fixture(false)),fixture(false));
 assert.equal(validateAgentProjection({version:VERSION,projection:PROJECTION,latestTradeDate:null,products:{}}),null);
 p.products.AI92.forecast={month:'2027-01',low:90,base:100,high:110,forward:100,sourceAsOf:'2026-12-23',sourceRef:'PLATTS_CONFIRMED_PUBLISHED_MODEL',kind:'INDICATIVE_SCENARIO_RANGE'};assert.deepEqual(validateAgentProjection(p),p);
});
test('malformed, non-allowlisted and cross-role fields fail closed at every schema depth',()=>{
 for(const tamper of [
  p=>p.rona={reference:123},p=>p.products.AI92.rona={reference:123},p=>p.products.AI92.basis='RONA supplier',p=>p.products.AI92.clients=['x'],p=>p.products.AI92.datedForward.low=44,p=>p.products.AI92.datedForward.sourceRef='ARGUS',p=>p.products.AI92.dailyMonitor.sourceFamily='ARGUS',p=>p.products.AI92.dailyMonitor.sourceRef='abc',p=>p.products.AI92.dailyMonitor.noInterpolation=false,p=>p.products.AI92.values=[null],p=>p.products.AI92.values=[100,100,100],p=>p.products.AI92.dates=['22.12'],p=>p.products.AI92.dailyMonitor.observedDates=['2026-12-22'],p=>p.products.AI92.dailyMonitor.segmentIds=[1,0],p=>p.products.AI95=structuredClone(p.products.AI92),p=>p.products.DT.prices=[],p=>p.products.LPG.datedForward={month:'2027-01',forward:110,asOf:'2026-12-23',kind:'DATED_PUBLISHED_FORWARD',historical:true},p=>p.latestTradeDate='2026-02-31',p=>p.version='RONA_ADMIN_ANALYTICS_CANONICAL_DAILY_V1',p=>p.projection='CLIENT_LPG_HISTORICAL_SEGMENTS_V13'
 ]){const p=fixture();tamper(p);assert.equal(validateAgentProjection(p),null,tamper.toString())}
});
test('method, origin, query, unauthenticated fail before downstream RPC',async()=>mock(()=>{throw Error('must not fetch')},async()=>{
 for(const [req,status] of [[request({},'POST'),405],[request({origin:'https://other.invalid'}),403],[request({'sec-fetch-site':'cross-site'}),403],[request(token,'GET','?clientId=secret'),400],[request(),401]])assert.equal((await onRequest(req)).status,status);
}));
test('dedicated RPC, cache disabled, exact projection, no header token leakage',async()=>mock(async(url,init)=>{
 assert.match(url,/\/rest\/v1\/rpc\/owner_agent_market_analytics_v1$/);assert.equal(init.method,'POST');assert.equal(init.body,'{}');assert.equal(init.headers.authorization,'Bearer valid-token');return reply(fixture());
},async()=>{const r=await onRequest(request(token));assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store, no-cache, must-revalidate');assert.equal(r.headers.get('access-control-allow-origin'),null);assert.deepEqual(await r.json(),{ok:true,data:{canonicalAnalytics:fixture()}})}));
test('wrong role/inactive or revoked agent cannot get market data; upstream errors hidden',async()=>{
 for(const status of [403,400])await mock(()=>reply({code:'42501',message:'private user identity'},status),async()=>{const r=await onRequest(request(token));assert.equal(r.status,403);assert.deepEqual(await r.json(),{ok:false,code:'ANALYTICS_ACCESS_DENIED'})});
 await mock(()=>reply({code:'XX000',message:'private DB detail'},500),async()=>{const r=await onRequest(request(token));assert.equal(r.status,502);assert.deepEqual(await r.json(),{ok:false,code:'ANALYTICS_UNAVAILABLE'})});
});
test('missing publication/forecast is empty rather than synthesized; invalid output rejected',async()=>{
 await mock(()=>reply(fixture(false)),async()=>{const r=await onRequest(request(token));assert.deepEqual(await r.json(),{ok:true,data:{canonicalAnalytics:fixture(false)}})});
 await mock(()=>reply({secret:'bad'}),async()=>{const r=await onRequest(request(token));assert.equal(r.status,502);assert.deepEqual(await r.json(),{ok:false,code:'ANALYTICS_PROJECTION_INVALID'})});
});
test('expired token refresh still requires successful dedicated authenticated RPC',async()=>{
 let calls=0;await mock(async(url,init)=>{calls++;if(calls===1){assert.match(url,/owner_agent_market_analytics_v1/);return reply({},401)}if(calls===2){assert.match(url,/\/auth\/v1\/token/);return reply({access_token:'new-token',refresh_token:'new-refresh',expires_in:3600})}assert.equal(init.headers.authorization,'Bearer new-token');return reply({code:'42501'},403)},async()=>{const r=await onRequest(request({cookie:'rona_portal_at=old-token; rona_portal_rt=old-refresh'}));assert.equal(r.status,403);assert.equal(calls,3)});
});
test('SQL checks active AGENT session, strict publication/source allowlists, no business mutations or broad grants',()=>{
 const sql=readFileSync(new URL('../supabase/migrations/20261229071600_agent_published_market_analytics_v1.sql',import.meta.url),'utf8');
 for(const gate of ["auth.uid() is null","owner_r1_actor('AGENT')","p.status::text='PUBLISHED'","p.authority_state::text='VERIFIED'","pi.authority_state::text='VERIFIED'","pi.distribution_allowed=true","pi.source_visibility_state='ALL_LK_AUTO_PUBLISHED'","pi.price is null and pi.payment_terms is null","g.raw_exposed='false'","g.grade_diff='40'","f.product='АИ-92'","f.market_family='GASOLINE'","f.market_family='FINANCIAL_FORWARD'","sd.source_family='PLATTS'","g.forecast_value=f.assessment_value","g.forecast_value=f.assessment_value+40","g.chart#>'{values,2}'=to_jsonb(g.forecast_value)","coalesce(pi.metadata->>'agent_visible','true')='true'","a.anchor_date-m.snapshot_date between 0 and 4 and today-m.snapshot_date between 0 and 6","market_intelligence_daily_monitor_v1","revoke all on function portal_private.agent_published_market_projection_v1() from public, anon, authenticated","grant execute on function public.owner_agent_market_analytics_v1() to authenticated"]){assert.ok(sql.includes(gate),gate)}
 assert.doesNotMatch(sql,/\b(insert into|update portal_private|delete from|alter table|grant select|create policy)\b/i);
 assert.doesNotMatch(sql,/owner_(admin|client)_analytics|owner_analytics_admin_bootstrap|owner_client_market_intelligence_feed/);
});
