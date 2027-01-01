import test from 'node:test';
import assert from 'node:assert/strict';
import {ACCEPT_V2,parseEiaDaily,parseProviderSpot,fxExtension,extensionMeta} from '../functions/portal/market-native-extension-v2.mjs';
import {createNativeMarketHandler} from '../functions/portal/market-native-v1.js';
await import('../portal-src/ecosystem-v2/assets/market-native-view-v1.js');
const N=globalThis.RONA_MARKET_NATIVE_VIEW,NOW=Date.parse('2026-03-10T12:05:00Z');
const title='Los Angeles Reformulated RBOB Regular Gasoline Spot Price (Dollars per Gallon)';
const row=(d,a)=>'<tr><td class=\'B6\'>&nbsp;&nbsp;'+d+'</td>'+a.map(v=>"<td class='B3'>"+v+'</td>').join('')+'</tr>';
const html='<title>'+title+'</title>'+row('2026 Mar- 2 to Mar- 6',[1,2,'',3,4])+row('2026 Mar- 9 to Mar-13',[5,'','','',''])+"<td class='F2'>Release Date: 3/10/2026</td>";
const spot={currency:'USD',exchangeRate:1,name:'Silver',symbol:'XAG',price:20,updatedAt:'2026-03-10T12:04:50Z'};
test('EIA exact official table has true date gaps, release vintage, no fabricated points',()=>{
 const r=parseEiaDaily('GASOLINE',html,NOW);assert.equal(r.asOf,'2026-03-09');assert.equal(r.publishedOn,'2026-03-10');assert.equal(r.unit,'USD/gal');assert.equal(r.history.length,5);assert.equal(r.history.some(x=>x.asOf==='2026-03-04'),false);assert.equal(r.value,5);assert.equal(r.change.previousAsOf,'2026-03-06');
 for(const bad of [html.replace(title,'Wrong futures'),html.replace('3/10/2026','3/8/2026'),html.replace('Mar-13','Mar-12'),html.replace(">1</td>",">nan</td>")])assert.throws(()=>parseEiaDaily('GASOLINE',bad,NOW));
});
test('GoldAPI timestamp is provider fetch; no history, no change, no currency substitution',()=>{
 const r=parseProviderSpot('SILVER',spot,NOW);assert.equal(r.state,'PROVIDER_REFERENCE');assert.equal(r.kind,'PROVIDER_SPOT_REFERENCE');assert.equal(r.history.length,0);assert.equal(r.change,null);
 assert.equal(parseProviderSpot('SILVER',{...spot,currency:'EUR'},NOW).state,'UNAVAILABLE');assert.equal(parseProviderSpot('PLATINUM',spot,NOW).state,'UNAVAILABLE');assert.equal(parseProviderSpot('SILVER',spot,NOW+130000).state,'STALE');
 const parsed=N.normalize({schema:'RONA_MARKET_NATIVE_V2',checkedAt:new Date(NOW).toISOString(),instruments:[{...r,history:[{asOf:r.asOf,value:r.value}],change:{percent:3}}]});const x=parsed.instruments.find(v=>v.symbol==='SILVER');assert.equal(x.asOf,r.asOf);assert.deepEqual(x.history,[]);assert.equal(x.change,null);
});
test('CBU same date nominal cross rate and inverse/100 multiplier use only existing official observations',()=>{
 const hist=[{asOf:'2026-03-06',value:2},{asOf:'2026-03-09',value:4}];
 const base=['CNY/USD','KZT/RUB','KGS/RUB'].map(symbol=>({symbol,value:4,state:'DAILY_REFERENCE',history:hist}));
 const current={date:'2026-03-09',rates:new Map(['GBP','USD','JPY','CHF'].map((k,i)=>[k,{date:'2026-03-09',value:i+1}]))};
 const rows=fxExtension(base,current,NOW);assert.equal(rows.length,6);assert.deepEqual(rows.find(r=>r.symbol==='USD/CNY').history.map(p=>p.value),[.5,.25]);assert.equal(rows.find(r=>r.symbol==='100 KZT/RUB').value,400);assert.equal(rows.find(r=>r.symbol==='GBP/USD').value,.5);assert.equal(rows.find(r=>r.symbol==='GBP/USD').change,null);
 current.rates.set('JPY',{date:'2026-03-08',value:3});assert.equal(fxExtension(base,current,NOW).find(r=>r.symbol==='USD/JPY').state,'UNAVAILABLE');
});
test('V2 requires existing authority, no private-scope credentials to public sources, legacy V1 unchanged, no extra query',async()=>{
 const calls=[];const referenceRequester=async()=>new Response(JSON.stringify({ok:true,authority:'RONA_MARKET_NATIVE_REFERENCE_V1',groups:[]}));
 const fetcher=async(url,init)=>{calls.push(url);assert.equal(init.headers.has('cookie'),false);assert.equal(init.headers.has('authorization'),false);assert.equal(init.redirect,'manual');if(url===extensionMeta('GASOLINE').sourceUrl)return new Response(html);if(url===extensionMeta('SILVER').sourceUrl)return new Response(JSON.stringify(spot));throw Error('offline');};
 const handler=createNativeMarketHandler({referenceRequester,fetcher,now:()=>NOW,edgeCache:()=>null});
 const req=(cookie,accept=ACCEPT_V2,path='')=>new Request('https://example.test/portal/market-native-v1'+path,{headers:{cookie,accept}});
 assert.equal((await handler(req(''))).status,401);assert.equal((await handler(req('rona_portal_at=a.b.c',ACCEPT_V2,'?x=1'))).status,400);assert.equal(calls.length,0);
 const denied=createNativeMarketHandler({referenceRequester:async()=>new Response('',{status:403}),fetcher,now:()=>NOW});assert.equal((await denied(req('rona_portal_at=a.b.c'))).status,403);assert.equal(calls.length,0);
 const v1=await (await handler(req('rona_portal_at=a.b.c','application/json'))).json();assert.equal(v1.schema,'RONA_MARKET_NATIVE_V1');assert.equal(v1.instruments.length,24);assert.equal(calls.some(x=>x.includes('gold-api.com')||x.includes('DPGD')),false);
 const v2=await (await handler(req('rona_portal_at=a.b.c'))).json();assert.equal(v2.schema,'RONA_MARKET_NATIVE_V2');assert.equal(v2.instruments.length,34);assert.equal(v2.instruments.find(x=>x.symbol==='GASOLINE').value,5);assert.equal(v2.instruments.find(x=>x.symbol==='SILVER').value,20);assert.equal(v2.instruments.find(x=>x.symbol==='DIESEL').state,'UNAVAILABLE');assert.ok(N.normalize(v2));const count=calls.length;await handler(req('rona_portal_at=a.b.c'));assert.equal(calls.length,count);assert.equal(v2.instruments.some(x=>'procurement' in x),false);
});
test('mandatory authority and optional providers have independent hard budgets; completed sources plus approved fallback survive a hung cache',async()=>{
 const {instrumentMeta}=await import('../functions/portal/market-native-contract-v1.mjs');
 const groups=[{schema:'RONA_MARKET_NATIVE_GROUP_V1',releaseStatus:'APPROVED_EXTERNAL_REFERENCE',domain:'ENERGY',retrievedAt:new Date(NOW).toISOString(),instruments:['BRENT','WTI','GAS'].map(symbol=>({...instrumentMeta(symbol),state:'DAILY_CLOSE',value:42,asOf:'2026-03-09',publishedOn:'2026-03-10',sourceUpdatedOn:null,history:[{asOf:'2026-03-09',value:42}],change:null}))}];
 let releaseCache;const stalled=new Promise(r=>releaseCache=r);const calls=[];let background;
 const referenceRequester=async()=>{await new Promise(r=>setTimeout(r,15));return new Response(JSON.stringify({ok:true,authority:'RONA_MARKET_NATIVE_REFERENCE_V1',groups}));};
 const handler=createNativeMarketHandler({referenceRequester,now:()=>NOW,authorityTimeoutMs:100,publicBudgetMs:25,edgeCache:()=>({match:key=>key.url.includes('gold-api.com')&&key.url.includes('XAG')?null:stalled,put:async()=>{}}),fetcher:async(url)=>{calls.push(url);if(url===extensionMeta('SILVER').sourceUrl)return new Response(JSON.stringify(spot));throw Error('offline');}});
 const req=new Request('https://example.test/portal/market-native-v1',{headers:{cookie:'rona_portal_at=a.b.c',accept:ACCEPT_V2}});
 const resp=await handler(req,p=>background=p);assert.equal(resp.status,200);const payload=await resp.json();assert.equal(payload.instruments.length,34);assert.equal(payload.instruments.find(x=>x.symbol==='BRENT').value,42);assert.equal(payload.instruments.find(x=>x.symbol==='SILVER').value,20);assert.equal(payload.instruments.find(x=>x.symbol==='DIESEL').state,'UNAVAILABLE');assert.ok(N.normalize(payload));assert.ok(background);assert.deepEqual(calls,[extensionMeta('SILVER').sourceUrl]);
 releaseCache(null);await background;
 const denied=createNativeMarketHandler({referenceRequester:()=>new Promise(()=>{}),authorityTimeoutMs:20,publicBudgetMs:20,fetcher:async()=>assert.fail('provider invoked before authority'),edgeCache:()=>null});
 const r=await denied(req);assert.equal(r.status,503);assert.equal((await r.json()).code,'REFERENCE_UNAVAILABLE');
});
test('late official EIA rows warm existing public-only cache, retain exact vintage during soft refresh, expire bounded retention',async()=>{
 let at=NOW,offline=false,background=null;const cache=new Map();
 const edgeCache=()=>({match:async key=>cache.get(key.url)?.clone()||null,put:async(key,r)=>{cache.set(key.url,r.clone());}});
 const referenceRequester=async()=>new Response(JSON.stringify({ok:true,authority:'RONA_MARKET_NATIVE_REFERENCE_V1',groups:[]}));
 const fetcher=async(url)=>{if(offline)throw Error('offline');if(url===extensionMeta('GASOLINE').sourceUrl||url===extensionMeta('DIESEL').sourceUrl){await new Promise(r=>setTimeout(r,55));return new Response(url===extensionMeta('GASOLINE').sourceUrl?html:html.replace(title,'New York Harbor Ultra-Low Sulfur No 2 Diesel Spot Price (Dollars per Gallon)'));}throw Error('offline');};
 const handler=()=>createNativeMarketHandler({referenceRequester,fetcher,now:()=>at,edgeCache,publicBudgetMs:20});
 const req=new Request('https://example.test/portal/market-native-v1',{headers:{cookie:'rona_portal_at=a.b.c',accept:ACCEPT_V2}});
 const first=await (await handler()(req,p=>background=p)).json();assert.equal(first.instruments.find(x=>x.symbol==='GASOLINE').state,'UNAVAILABLE');assert.ok(background);await background;
 assert.equal([...cache.values()].filter(r=>r.headers.get('cache-control')==='public, max-age=604800').length,2);
 // Independently created isolate, same existing source-only public cache.
 const second=await (await handler()(req)).json();for(const symbol of ['GASOLINE','DIESEL']){const row=second.instruments.find(x=>x.symbol===symbol);assert.equal(row.value,5);assert.equal(row.asOf,'2026-03-09');assert.equal(row.publishedOn,'2026-03-10');assert.equal(row.state,'DAILY_CLOSE');}
 at+=2*3600000;offline=true;const third=await(await handler()(req)).json();for(const symbol of ['GASOLINE','DIESEL']){const row=third.instruments.find(x=>x.symbol===symbol);assert.equal(row.value,5);assert.equal(row.asOf,'2026-03-09');assert.equal(row.publishedOn,'2026-03-10');assert.equal(row.state,'DAILY_CLOSE');}
 at=NOW+8*86400000;const fourth=await(await handler()(req)).json();for(const symbol of ['GASOLINE','DIESEL'])assert.equal(fourth.instruments.find(x=>x.symbol===symbol).state,'UNAVAILABLE');
});
