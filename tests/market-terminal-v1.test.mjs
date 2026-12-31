import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCbu,normalizeFx,parseEia,parseEiaApi,parseFredEia,parseGold,createMarketTerminalHandler} from '../functions/portal/market-terminal-v1.js';
const NOW=Date.parse('2030-01-03T10:00:00Z'),at=new Date(NOW-5000).toISOString();
const cb=(date,rows)=>rows.map(([Ccy,Nominal,Rate])=>({Ccy,Nominal:String(Nominal),Rate:String(Rate),Date:date,Diff:'1'}));
const today=cb('03.01.2030',[['USD',1,10000],['RUB',1,100],['EUR',1,11000],['KZT',10,200],['KGS',1,120],['TJS',1,1000],['TMT',1,2000],['BYN',1,3000],['AED',1,2700],['CNY',1,1400]]);
const prior=cb('02.01.2030',[['USD',1,9900],['RUB',1,100],['EUR',1,10900],['KZT',1,20],['KGS',1,119],['TJS',1,990],['TMT',1,2000],['BYN',1,3000],['AED',1,2700],['CNY',1,1380]]);
const gold={xau:{price:2101.12,currency:'USD',unit:'troy_oz'},spot_usd_oz:2101.12,source:'xaus.com',data_state:{status:'fresh',as_of:at,source:'upstream',age_seconds:5},stale:false};
const row=(week,v)=>'<tr><td class="B6">&nbsp;&nbsp;'+week+'</td>'+v.map(x=>'<td class="B3">'+x+'</td>').join('')+'</tr>';
const energy=title=>'<html><td class="Title1">'+title+'</td><table>'+row('2029 Dec-24 to Dec-28',['','80','81','82',''])+row('2029 Dec-31 to Jan- 4',['83','','85','',''])+'</table><td>Release Date: 1/3/2030</td></html>';
const title={BRENT:'Europe Brent Spot Price FOB (Dollars per Barrel)',WTI:'Cushing, OK WTI Spot Price FOB (Dollars per Barrel)',GAS:'Henry Hub Natural Gas Spot Price (Dollars per Million Btu)'};
test('CBU normalized cross rates and reciprocal, nominal and comparable prior values',()=>{
 const f=normalizeFx(parseCbu(today),parseCbu(prior),NOW),u=f.rows.find(x=>x.code==='USD'),r=f.rows.find(x=>x.code==='RUB'),k=f.rows.find(x=>x.code==='KZT'),uz=f.rows.find(x=>x.code==='UZS');
 assert.equal(f.state,'DAILY_REFERENCE');assert.equal(f.asOf,'2030-01-03');assert.equal(f.previousAsOf,'2030-01-02');
 assert.equal(u.rub,100);assert.equal(r.usd,.01);assert.ok(Math.abs(u.rub*r.usd-1)<1e-12);assert.equal(k.usd,.002);assert.equal(k.rub,.2);assert.equal(uz.usd,.0001);assert.equal(uz.rub,.01);assert.ok(Math.abs(u.rubChange-(100/99-1)*100)<1e-9);assert.equal(k.rubChange,0);
});
test('CBU no fabricated mismatched or future date, absent code, same or stale prior',()=>{
 const noCny=today.filter(r=>r.Ccy!=='CNY'),bad=normalizeFx(parseCbu(noCny),parseCbu(today),NOW);
 assert.equal(bad.previousAsOf,null);assert.equal(bad.rows.find(x=>x.code==='CNY').usd,null);assert.equal(bad.rows[0].rubChange,null);
 const off=today.map(r=>r.Ccy==='EUR'?{...r,Date:'02.01.2030'}:r);
 assert.equal(normalizeFx(parseCbu(off),parseCbu(prior),NOW).rows.find(x=>x.code==='EUR').usd,null);
 assert.throws(()=>parseCbu(today.map(r=>r.Ccy==='RUB'?{...r,Date:'02.01.2030'}:r)),/BASE_DATE/);
 assert.equal(normalizeFx(parseCbu(today),null,NOW-86400000).state,'UNAVAILABLE');
 assert.equal(normalizeFx(parseCbu(today),null,NOW+5*86400000).state,'STALE');
 assert.throws(()=>parseCbu([...today,today[0]]),/DUPLICATE/);
});
test('EIA exact last actual observation across year boundary and blank holidays',()=>{
 for(const [id,t] of Object.entries(title)){
  const q=parseEia(energy(t),id,NOW);assert.equal(q.state,'DAILY_CLOSE');assert.equal(q.asOf,'2030-01-02');assert.equal(q.value,85);assert.equal(q.publishedOn,'2030-01-03');assert.ok(Math.abs(q.change-(85/83-1)*100)<1e-9);
  assert.equal(q.market,'NOT_PROVIDED');
 }
 assert.throws(()=>parseEia(energy(title.WTI),'BRENT',NOW),/WRONG_SERIES/);
 assert.throws(()=>parseEia(energy(title.BRENT).replace('1/3/2030','1/4/2030'),'BRENT',NOW),/PUBLICATION_DATE/);
 assert.throws(()=>parseEia(title.BRENT+'<td>Release Date: 1/3/2030</td>','BRENT',NOW),/NO_WEEKS/);
 assert.equal(parseEia(energy(title.BRENT),'BRENT',NOW+15*86400000).state,'STALE');
});
test('XAUS exact indicative data freshness only; no fake prior change/market status',()=>{
 const q=parseGold(gold,NOW);assert.equal(q.state,'FRESH_SPOT');assert.equal(q.value,2101.12);assert.equal(q.asOf,at);assert.equal(q.change,null);assert.equal(q.market,'NOT_PROVIDED');assert.equal(q.ageSeconds,5);
 assert.equal(parseGold(gold,NOW+180000).state,'STALE');
 assert.equal(parseGold({...gold,data_state:{...gold.data_state,status:'stale'}},NOW).state,'STALE');
 assert.equal(parseGold({...gold,data_state:{...gold.data_state,as_of:'2030-01-04T10:00:00Z'}},NOW).state,'UNAVAILABLE');
 assert.equal(parseGold({...gold,xau:{...gold.xau,currency:'EUR'}},NOW).state,'UNAVAILABLE');
 assert.equal(parseGold({...gold,data_state:{...gold.data_state,source:'unknown'}},NOW).state,'UNAVAILABLE');
});
const json=x=>new Response(JSON.stringify(x),{headers:{'content-type':'application/json'}});
const req=(cookie='',params='',method='GET',site='same-origin')=>new Request('https://ronaoil.com/portal/market-terminal-v1'+params,{method,headers:{cookie,'sec-fetch-site':site}});
function setup(roles=['CLIENT'],version=1){
 let now=NOW,fail=false;const seen=[];
 const mock=async(url,opt)=>{
  seen.push({url,opt});if(url.includes('/session/authority'))return json({ok:true,authority:'PORTAL_SESSION_AUTHORITY_V1',user:{roles}});
  assert.equal(opt.method,'GET');assert.equal(opt.headers.get('authorization'),null);assert.equal(opt.headers.get('cookie'),null);assert.equal(opt.credentials,undefined);assert.equal(opt.redirect,'manual');assert.deepEqual([...opt.headers.keys()],['accept']);
  if(url.includes('cbu.uz'))return json(url.includes('/all/')?prior:today);
  if(url.includes('xaus.com'))return fail?new Response('no',{status:503}):json(gold);
  if(url.includes('RBRTED.htm'))return new Response(energy(title.BRENT));
  if(url.includes('rwtc'))return new Response(energy(title.WTI));
  if(url.includes('rngwhhd'))return new Response(energy(title.GAS));
  throw Error('unexpected upstream');
 };
 const handle=createMarketTerminalHandler({fetcher:mock,authorityRequester:(_request,token,signal)=>mock('https://sxawrwzeobaqwwmlkzws.supabase.co/functions/v1/rona-portal-api/session/authority',{method:'GET',headers:{authorization:'Bearer '+token},signal}),now:()=>now,edgeCache:()=>null,version});
 return {handle,seen,advance:ms=>{now+=ms},fail:()=>{fail=true}};
}
test('protected GET denies anonymous, malformed cross-site and non-cabinet role before external reads',async()=>{
 const x=setup(['RONA_OPERATOR']);assert.equal((await x.handle(req())).status,401);assert.equal(x.seen.length,0);
 assert.equal((await x.handle(req('rona_portal_at=foo.bar.baz','?url=evil'))).status,400);
 assert.equal((await x.handle(req('rona_portal_at=foo.bar.baz','','POST'))).status,405);
 assert.equal((await x.handle(req('rona_portal_at=foo.bar.baz','','GET','cross-site'))).status,400);assert.equal(x.seen.length,0);
 assert.equal((await x.handle(req('rona_portal_at=foo.bar.baz'))).status,403);assert.equal(x.seen.length,1);
});
test('all three authorized roles receive public-only projection; no business or credentials sent to providers',async()=>{
 for(const role of ['ADMIN','CLIENT','AGENT']){
  const x=setup([role]);const res=await x.handle(req('rona_portal_at=foo.bar.baz'));assert.equal(res.status,200);assert.equal(res.headers.get('cache-control'),'private, no-store');assert.equal(res.headers.get('access-control-allow-origin'),null);const d=await res.json();assert.equal(d.schema,'RONA_MARKET_TERMINAL_V1');assert.equal(d.fx.rows.length,11);assert.deepEqual(d.commodities.map(q=>q.state),['FRESH_SPOT','DAILY_CLOSE','DAILY_CLOSE','DAILY_CLOSE']);assert.equal(x.seen.length,7);assert.doesNotMatch(JSON.stringify(d),/foo\.bar\.baz|SESSION_AUTHORITY|customer|contract/i);
 }
});
test('source cache avoids repeated provider requests; a failed refresh goes unavailable, not fabricated or mislabeled',async()=>{
 const x=setup(),r=req('rona_portal_at=foo.bar.baz');
 await x.handle(r);assert.equal(x.seen.filter(a=>!a.url.includes('/session/authority')).length,6);
 await x.handle(r);assert.equal(x.seen.filter(a=>!a.url.includes('/session/authority')).length,6);
 x.advance(31000);x.fail();const d=await(await x.handle(r)).json();assert.equal(d.commodities[0].state,'UNAVAILABLE');assert.equal(d.commodities[0].value,null);assert.equal(d.fx.state,'DAILY_REFERENCE');assert.equal(d.commodities[1].state,'DAILY_CLOSE');
});

test('v2 canonical Brent URL without redirects, two commodities and independent public sources',async()=>{const x=setup(['ADMIN'],2),r=await x.handle(req('rona_portal_at=foo.bar.baz')),d=await r.json();assert.equal(r.status,200);assert.equal(d.schema,'RONA_MARKET_TERMINAL_V2');assert.deepEqual(d.commodities.map(x=>x.symbol),['GOLD','BRENT']);assert.equal(d.fx.rows.length,11);assert.ok(d.commodities.every(x=>x.value!==null));assert.equal(x.seen.filter(a=>a.url.includes('eia.gov')).length,1);assert.ok(x.seen.some(a=>a.url==='https://www.eia.gov/dnav/pet/hist/RBRTED.htm'));x.advance(31000);x.fail();const fail=await (await x.handle(req('rona_portal_at=foo.bar.baz'))).json();assert.equal(fail.commodities[0].state,'UNAVAILABLE');assert.equal(fail.commodities[0].reason,'UPSTREAM_HTTP');assert.ok(fail.commodities[1].value>0);assert.ok(fail.fx.rows[0].rub>0);});

const validAuthority=roles=>json({ok:true,authority:'PORTAL_SESSION_AUTHORITY_V1',user:{roles}});
const publicOnly=(url)=>{if(url.includes('cbu.uz'))return json(url.includes('/all/')?prior:today);if(url.includes('xaus.com'))return json(gold);if(url.includes('RBRTED.htm'))return new Response(energy(title.BRENT));if(url.endsWith('/rwtcd.htm'))return new Response(energy(title.WTI));if(url.endsWith('/rngwhhdd.htm'))return new Response(energy(title.GAS));throw Error('unexpected provider');};
test('production default uses the same canonical proxy handler, region, exact access cookie, no refresh/impersonation and manual redirect',async()=>{
 const previous=globalThis.fetch,seen=[];globalThis.fetch=function(input,init){seen.push(input);if(input.includes('/session/authority')){assert.equal(init.method,'GET');assert.equal(init.headers.get('x-region'),'eu-central-1');assert.equal(init.headers.get('authorization'),'Bearer foo.bar.baz');assert.equal(init.headers.get('accept'),'application/json');assert.equal(init.headers.get('cookie'),null);assert.equal(init.headers.get('x-rona-admin-impersonation-token'),null);assert.equal(init.headers.get('apikey'),null);assert.equal(init.redirect,'manual');assert.ok(init.signal instanceof AbortSignal);return Promise.resolve(validAuthority(['CLIENT']));}assert.equal(this,globalThis,'native Worker provider receiver');return Promise.resolve(publicOnly(input));};
 try{const h=createMarketTerminalHandler({now:()=>NOW,edgeCache:()=>null,version:2});const r=await h(req('rona_portal_at=foo.bar.baz; rona_portal_rt=synthetic-refresh; rona_admin_imp=synthetic-impersonation')),d=await r.json();assert.equal(r.status,200);assert.equal(d.fx.rows.length,11);assert.ok(d.commodities.every(x=>x.value>0));assert.equal(seen.length,5);}finally{globalThis.fetch=previous;}
});
test('canonical proxy never follows a redirect or refreshes an invalid market access cookie',async()=>{
 const before=globalThis.fetch;for(const testStatus of [302,401,403]){let n=0;globalThis.fetch=function(input,init){n++;assert.match(input,/session\/authority$/);assert.equal(init.redirect,'manual');return Promise.resolve(new Response('',{status:testStatus,headers:testStatus===302?{location:'https://example.invalid/never'}:{}}));};try{const h=createMarketTerminalHandler({edgeCache:()=>null,version:2}),r=await h(req('rona_portal_at=foo.bar.baz; rona_portal_rt=synthetic-refresh'));assert.equal(r.status,testStatus===302?503:testStatus);assert.equal(n,1);if(testStatus===302)assert.equal((await r.json()).reason,'AUTHORITY_REDIRECT');}finally{globalThis.fetch=before;}}
});
test('authority uses native JSON reader and retries transient failures without relaxing role gate',async()=>{
 let auth=0,providers=0;const h=createMarketTerminalHandler({version:2,now:()=>NOW,edgeCache:()=>null,authorityRequester:async()=>{auth++;if(auth===1)return new Response('retry',{status:429});return {status:200,ok:true,headers:new Headers(),get body(){throw Error('legacy stream unavailable');},json:async()=>({ok:true,authority:'PORTAL_SESSION_AUTHORITY_V1',user:{roles:['ADMIN']}})};},fetcher:async(url)=>{providers++;return publicOnly(url);}});
 const r=await h(req('rona_portal_at=foo.bar.baz'));assert.equal(r.status,200);assert.equal(auth,2);assert.equal(providers,4);
});
test('authority denies 401/403 immediately; malformed, capped or transient responses fail closed with safe reason',async()=>{
 const cases=[
  {status:401,make:()=>new Response('private sentinel',{status:401}),attempts:1},
  {status:403,make:()=>new Response('private sentinel',{status:403}),attempts:1},
  {status:403,make:()=>validAuthority(['RONA_OPERATOR']),attempts:1},
  {status:503,reason:'AUTHORITY_HTTP',make:()=>new Response('private sentinel',{status:503}),attempts:2},
  {status:503,reason:'AUTHORITY_RESPONSE',make:()=>new Response('non-JSON private sentinel',{status:200}),attempts:2},
  {status:503,reason:'AUTHORITY_RESPONSE',make:()=>json({ok:true,user:{roles:['ADMIN']},authority:'wrong'}),attempts:2},
  {status:503,reason:'AUTHORITY_RESPONSE_LIMIT',make:()=>new Response('{}',{headers:{'content-length':'65537'}}),attempts:2},
  {status:503,reason:'AUTHORITY_RESPONSE_LIMIT',make:()=>json({ok:true,authority:'PORTAL_SESSION_AUTHORITY_V1',user:{roles:['ADMIN']},private:'x'.repeat(70000)}),attempts:2},
  {status:503,reason:'AUTHORITY_PROXY_EXCEPTION',make:()=>{throw Error('private sentinel');},attempts:2},
  {status:503,reason:'AUTHORITY_PROXY_INVOCATION',make:()=>{throw TypeError('Illegal invocation private sentinel');},attempts:2},
  {status:503,reason:'AUTHORITY_PROXY_NETWORK',make:()=>{throw TypeError('fetch failed private sentinel');},attempts:2}
 ];
 for(const c of cases){let n=0;const h=createMarketTerminalHandler({version:2,edgeCache:()=>null,authorityRequester:async()=>{n++;return c.make();},fetcher:async()=>{throw Error('providers must never run');}});const r=await h(req('rona_portal_at=foo.bar.baz')),body=await r.text();assert.equal(r.status,c.status);assert.equal(n,c.attempts);assert.doesNotMatch(body,/private sentinel|foo\.bar\.baz/);if(c.reason)assert.equal(JSON.parse(body).reason,c.reason);}
});

test('optional Cloudflare cache getter, match and put failures never stop public source requests; pure validated memory cache remains',async()=>{
 for(const edgeCache of [()=>{throw Error('cache getter unavailable');},()=>({match:async()=>{throw Error('cache read unavailable');},put:async()=>{throw Error('cache write unavailable');}}),()=>({match:async()=>null,put:async()=>{throw Error('cache write unavailable');}})]){
  let requests=0;const h=createMarketTerminalHandler({version:2,edgeCache,now:()=>NOW,authorityRequester:async()=>validAuthority(['CLIENT']),fetcher:async(url,opt)=>{requests++;assert.deepEqual([...opt.headers.keys()],['accept']);assert.equal(opt.redirect,'manual');assert.equal(opt.credentials,undefined);const raw=publicOnly(url);return {ok:true,status:200,headers:raw.headers,get body(){throw Error('legacy stream unavailable');},text:()=>raw.text()};}});
  const r=await h(req('rona_portal_at=foo.bar.baz')),d=await r.json();assert.equal(r.status,200);assert.equal(r.headers.get('x-rona-market-terminal'),'v2-source-runtime');assert.equal(d.fx.rows.filter(q=>q.usd!==null&&q.rub!==null).length,11);assert.ok(d.commodities.every(q=>q.value>0));assert.equal(requests,4);await h(req('rona_portal_at=foo.bar.baz'));assert.equal(requests,4);
 }
});
test('source-specific safe reasons classify redirect, network, response-limit and malformed data independently, no raw error or credentials',async()=>{
 const h=createMarketTerminalHandler({version:2,edgeCache:()=>{throw Error('cache unavailable');},now:()=>NOW,authorityRequester:async()=>validAuthority(['ADMIN']),fetcher:async url=>{if(url.includes('cbu.uz'))return new Response('',{status:302,headers:{location:'https://example.invalid/untrusted'}});if(url.includes('xaus.com'))throw TypeError('fetch failed private-sentinel');return new Response('body',{headers:{'content-length':'1200001'}});}});
 const res=await h(req('rona_portal_at=foo.bar.baz')),raw=await res.text(),d=JSON.parse(raw);assert.equal(res.status,200);assert.equal(d.fx.reason,'UPSTREAM_REDIRECT');assert.equal(d.fx.providerStatus,302);assert.equal(d.commodities[0].reason,'UPSTREAM_FETCH_NETWORK');assert.equal(d.commodities[1].reason,'UPSTREAM_RESPONSE_LIMIT');assert.doesNotMatch(raw,/private-sentinel|foo\.bar\.baz|example\.invalid/);assert.ok(d.commodities.every(q=>q.value===null));
 const malformed=createMarketTerminalHandler({version:2,edgeCache:()=>null,now:()=>NOW,authorityRequester:async()=>validAuthority(['ADMIN']),fetcher:async url=>url.includes('cbu.uz')?new Response('not json'):url.includes('xaus.com')?json({source:'xaus.com'}):new Response('<html></html>')});const data=await(await malformed(req('rona_portal_at=foo.bar.baz'))).json();assert.equal(data.fx.reason,'UPSTREAM_PARSE_JSON');assert.equal(data.commodities[0].reason,'UPSTREAM_DATA_MISSING');assert.equal(data.commodities[1].reason,'UPSTREAM_DATA_MISSING');
});

const fredMeta={DCOILBRENTEU:'Dollars per Barrel',DCOILWTICO:'Dollars per Barrel',DHHNGSP:'Dollars per Million BTU'};
const fredPage=(series,{source='U.S. Energy Information Administration',frequency='Daily',units=fredMeta[series],last='2030-01-02',updated='2030-01-03 09:00 AM CST',extra='#2030-01-01| .\n#2030-01-02| 78.9'}={})=>`<table><tr><th scope="row">Series ID</th><td>${series}</td></tr><tr><th scope="row">Source</th><td>${source}</td></tr><tr><th scope="row">Frequency</th><td>${frequency}</td></tr><tr><th scope="row">Units</th><td>${units}</td></tr><tr><th scope="row">Date Range</th><td>2029-12-28 to ${last}</td></tr><tr><th scope="row">Last Updated</th><td>${updated}</td></tr></table><table id="data-table-observations"><tbody><tr><th scope="row" class="pe-5">2029-12-28</th><td class="pe-5">81.25</td></tr><tr><th scope="row" class="pe-5">2029-12-31</th><td class="pe-5">80.04</td></tr></tbody></table><div id="extra-rows">${extra}</div>`;
test('FRED public-domain EIA exact series metadata, actual observations including continuation, no fabricated EIA release date',()=>{
 const q=parseFredEia(fredPage('DCOILBRENTEU'),'BRENT',NOW);assert.equal(q.state,'DAILY_CLOSE');assert.equal(q.source,'FRED_EIA');assert.equal(q.seriesId,'DCOILBRENTEU');assert.equal(q.asOf,'2030-01-02');assert.equal(q.previousAsOf,'2029-12-31');assert.equal(q.publishedOn,null);assert.equal(q.sourceUpdatedOn,'2030-01-03');assert.equal(q.value,78.9);assert.ok(Math.abs(q.change-(78.9/80.04-1)*100)<1e-10);
 assert.throws(()=>parseFredEia(fredPage('DCOILWTICO'),'BRENT',NOW),/FRED_WRONG_SERIES/);for(const opts of [{source:'different source'},{frequency:'Weekly'},{units:'EUR'},{updated:'2030-01-05 09:00 AM CST'},{last:'2030-01-03'},{extra:'#2030-01-02| 78.9\n#2030-01-02| 79.9'},{extra:'#2030-01-02| FAKE'}])assert.throws(()=>parseFredEia(fredPage('DCOILBRENTEU',opts),'BRENT',NOW),/FRED_/);
});
test('v3 independent FRED EIA energy series plus existing XAU and FX, V1/V2 untouched, no direct EIA request',async()=>{const seen=[];const h=createMarketTerminalHandler({version:3,edgeCache:()=>null,now:()=>NOW,authorityRequester:async()=>validAuthority(['CLIENT']),fetcher:async(url,opt)=>{seen.push(url);assert.deepEqual([...opt.headers.keys()],['accept']);assert.equal(opt.redirect,'manual');if(url.startsWith('https://fred.stlouisfed.org/data/'))return new Response(fredPage(url.split('/').at(-1)));return publicOnly(url);}});const r=await h(req('rona_portal_at=foo.bar.baz')),d=await r.json();assert.equal(r.status,200);assert.equal(d.schema,'RONA_MARKET_TERMINAL_V3');assert.deepEqual(d.commodities.map(q=>[q.symbol,q.source,q.unit,q.state]),[['GOLD','XAUS','USD/oz','FRESH_SPOT'],['BRENT','FRED_EIA','USD/bbl','DAILY_CLOSE'],['WTI','FRED_EIA','USD/bbl','DAILY_CLOSE'],['GAS','FRED_EIA','USD/MMBtu','DAILY_CLOSE']]);assert.equal(d.fx.rows.length,11);assert.ok(d.commodities.every(q=>q.value>0));assert.ok(d.commodities.slice(1).every(q=>q.publishedOn===null&&q.sourceUpdatedOn==='2030-01-03'));assert.deepEqual(seen.filter(x=>x.startsWith('https://fred.stlouisfed.org/data/')).sort(),['DCOILBRENTEU','DCOILWTICO','DHHNGSP'].map(id=>'https://fred.stlouisfed.org/data/'+id).sort());assert.ok(!seen.some(u=>u.includes('eia.gov')));});

test('V3 FRED error backoff is bounded and does not stop successful FX/GOLD refresh',async()=>{let now=NOW,fred=0,goldReads=0;const h=createMarketTerminalHandler({version:3,edgeCache:()=>null,now:()=>now,authorityRequester:async()=>validAuthority(['CLIENT']),fetcher:async(url)=>{if(url.includes('fred.stlouisfed.org')){fred++;return new Response('unavailable',{status:503});}if(url.includes('xaus.com'))goldReads++;return publicOnly(url);}});const r=req('rona_portal_at=foo.bar.baz');let d=await(await h(r)).json();assert.equal(fred,3);assert.equal(d.fx.state,'DAILY_REFERENCE');assert.ok(d.commodities[0].value>0);assert.ok(d.commodities.slice(1).every(q=>q.value===null&&q.reason==='UPSTREAM_HTTP'));now+=60000;d=await(await h(r)).json();assert.equal(fred,3);assert.equal(goldReads,2);assert.ok(d.commodities[0].value>0);now+=61000;await h(r);assert.equal(fred,6);});

const apiIds={BRENT:'RBRTE',WTI:'RWTC',GAS:'RNGWHHD'},qaApiKey='S'.repeat(40);
const apiFixture=symbol=>({response:{frequency:'daily',data:['2030-01-02','2030-01-01','2029-12-31'].map((period,i)=>({period,series:apiIds[symbol],units:symbol==='GAS'?'$/MMBTU':'$/BBL','series-description':title[symbol],value:['78.9',null,'80.04'][i]}))}});
test('EIA official exact series, published spot observations only, no inferred release dates',()=>{
 for(const s of Object.keys(apiIds)){const q=parseEiaApi(apiFixture(s),s,NOW);assert.equal(q.state,'DAILY_CLOSE');assert.equal(q.source,'EIA_API');assert.equal(q.asOf,'2030-01-02');assert.equal(q.previousAsOf,'2029-12-31');assert.equal(q.value,78.9);assert.equal(q.publishedOn,null);assert.equal(q.sourceUpdatedOn,null);assert.ok(Math.abs(q.change-(78.9/80.04-1)*100)<1e-10);}
 for(const key of ['series','units','series-description','period']){const f=apiFixture('BRENT');f.response.data[0][key]='wrong';assert.throws(()=>parseEiaApi(f,'BRENT',NOW),/EIA_API_/);}
 const f=apiFixture('BRENT');f.response.frequency='weekly';assert.throws(()=>parseEiaApi(f,'BRENT',NOW),/EIA_API_/);
});
test('V3 registered official API sends only the bound synthetic credential to fixed EIA API, never to client, cache key, or other sources',async()=>{
 const seen=[],keys=[];const h=createMarketTerminalHandler({version:3,now:()=>NOW,edgeCache:()=>({match:async k=>{keys.push(k.url);return null;},put:async(k,v)=>{keys.push(k.url);assert.ok(!(await v.text()).includes(qaApiKey));}}),authorityRequester:async()=>validAuthority(['CLIENT']),fetcher:async(url,opt)=>{seen.push(url);assert.deepEqual([...opt.headers.keys()],['accept']);assert.equal(opt.redirect,'manual');if(!url.startsWith('https://api.eia.gov/')){assert.ok(!url.includes(qaApiKey));return publicOnly(url);}const u=new URL(url),id=u.searchParams.get('facets[series][]'),symbol=Object.keys(apiIds).find(s=>apiIds[s]===id);assert.ok(symbol);assert.equal(u.pathname,symbol==='GAS'?'/v2/natural-gas/pri/fut/data/':'/v2/petroleum/pri/spt/data/');assert.equal(u.searchParams.get('api_key'),qaApiKey);assert.equal(u.searchParams.get('frequency'),'daily');assert.equal(u.searchParams.get('length'),'40');return json(apiFixture(symbol));}});
 const denied=await h(req(),{eiaApiKey:qaApiKey});assert.equal(denied.status,401);assert.equal(seen.length,0);
 const r=req('rona_portal_at=foo.bar.baz'),res=await h(r,{eiaApiKey:qaApiKey}),raw=await res.text(),d=JSON.parse(raw);assert.equal(res.status,200);assert.ok(!raw.includes(qaApiKey));assert.ok(keys.every(k=>!k.includes(qaApiKey)));assert.equal(d.fx.rows.length,11);assert.deepEqual(d.commodities.map(q=>q.source),['XAUS','EIA_API','EIA_API','EIA_API']);assert.ok(d.commodities.every(q=>q.value>0));assert.equal(seen.filter(x=>x.startsWith('https://api.eia.gov/')).length,3);await h(r,{eiaApiKey:qaApiKey});assert.equal(seen.filter(x=>x.startsWith('https://api.eia.gov/')).length,3);
});
test('EIA official error or redirect never discloses URL/key or retries another provider; FX/GOLD are independently available',async()=>{
 let n=0;const h=createMarketTerminalHandler({version:3,now:()=>NOW,edgeCache:()=>null,authorityRequester:async()=>validAuthority(['AGENT']),fetcher:async url=>{if(url.startsWith('https://api.eia.gov/')){n++;if(url.includes('RNGWHHD'))throw TypeError('fetch failed '+url);return new Response(qaApiKey,{status:403});}return publicOnly(url);}});
 const r=req('rona_portal_at=foo.bar.baz'),raw=await(await h(r,{eiaApiKey:qaApiKey})).text(),d=JSON.parse(raw);assert.equal(n,3);assert.ok(!raw.includes(qaApiKey));assert.equal(d.fx.state,'DAILY_REFERENCE');assert.ok(d.commodities[0].value>0);assert.ok(d.commodities.slice(1).every(q=>q.source==='EIA_API'&&q.value===null));assert.equal(d.commodities[3].reason,'UPSTREAM_FETCH_NETWORK');assert.equal(d.commodities[1].providerStatus,403);await h(r,{eiaApiKey:qaApiKey});assert.equal(n,3);
});

test('EIA 403 diagnostics expose only finite code/format/read state; unknown response, key and body never disclosed, cached safely',async()=>{
 const samples=[
  {response:()=>json({error:{code:'API_KEY_INVALID',message:qaApiKey}}),code:'API_KEY_INVALID',format:'JSON',read:'READ'},
  {response:()=>json({error:{code:qaApiKey,message:qaApiKey}}),format:'JSON',read:'READ'},
  {response:()=>new Response('<html>'+qaApiKey+'</html>',{headers:{'content-type':'text/html'}}),format:'HTML',read:'NOT_JSON'},
  {response:()=>new Response(qaApiKey),format:'OTHER',read:'NOT_JSON'},
  {response:()=>new Response('{bad',{headers:{'content-type':'application/json'}}),format:'JSON',read:'INVALID_JSON'},
  {response:()=>json({error:{code:'API_KEY_INVALID'},padding:'z'.repeat(9000)}),format:'JSON',read:'LIMIT'}
 ];
 for(const item of samples){
  let reads=0;const h=createMarketTerminalHandler({version:3,now:()=>NOW,edgeCache:()=>null,authorityRequester:async()=>validAuthority(['CLIENT']),fetcher:async url=>{if(!url.startsWith('https://api.eia.gov/'))return publicOnly(url);reads++;const a=item.response();return new Response(a.body,{status:403,headers:a.headers});}});
  const r=req('rona_portal_at=foo.bar.baz');for(let i=0;i<2;i++){const raw=await(await h(r,{eiaApiKey:qaApiKey})).text(),d=JSON.parse(raw);assert.ok(!raw.includes(qaApiKey));assert.ok(d.fx.rows[0].usd);assert.ok(d.commodities[0].value);for(const q of d.commodities.slice(1)){assert.equal(q.state,'UNAVAILABLE');assert.equal(q.providerStatus,403);assert.equal(q.eiaDenialCode,item.code);assert.equal(q.eiaDenialFormat,item.format);assert.equal(q.eiaDenialRead,item.read);}}assert.equal(reads,3);
 }
});

test('v4 preserves authority and FX plus XAUS only; no EIA or FRED request even with legacy binding',async()=>{const seen=[];const h=createMarketTerminalHandler({version:4,edgeCache:()=>null,now:()=>NOW,authorityRequester:async()=>validAuthority(['CLIENT']),fetcher:async(url,opt)=>{seen.push(url);assert.deepEqual([...opt.headers.keys()],['accept']);assert.ok(/cbu\.uz|xaus\.com/.test(url));return publicOnly(url);}});const r=await h(req('rona_portal_at=foo.bar.baz'),{eiaApiKey:'0'.repeat(40)}),d=await r.json();assert.equal(r.status,200);assert.equal(d.schema,'RONA_MARKET_TERMINAL_V4');assert.equal(d.fx.rows.length,11);assert.deepEqual(d.commodities.map(q=>[q.symbol,q.source,q.state]),[['GOLD','XAUS','FRESH_SPOT']]);assert.equal(seen.length>=2,true);});
