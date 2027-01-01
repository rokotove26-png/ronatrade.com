/* Approved public-reference extension; no business data or upstream credentials. */
import {date,stamp,tashkentDay} from './market-native-contract-v1.mjs';
export const ACCEPT_V2='application/vnd.rona.market-native.v2+json';
const DAY=86400000;
export const EXTRA_FX=['GBP/USD','USD/CNY','USD/JPY','USD/CHF','100 KZT/RUB','100 KGS/RUB'];
const SPOT={SILVER:['XAG','Silver'],PLATINUM:['XPT','Platinum']};
const valid=v=>typeof v==='number'&&Number.isFinite(v)&&v>0&&v<1e9;
export function extensionMeta(symbol){
 if(SPOT[symbol])return {symbol,unit:'USD/oz',kind:'PROVIDER_SPOT_REFERENCE',source:'GOLD_API',sourceTitle:'GoldAPI · indicative spot; provider fetch time',sourceUrl:'https://api.gold-api.com/price/'+SPOT[symbol][0],seriesId:null};
 if(EXTRA_FX.includes(symbol))return {symbol,unit:symbol.split('/')[1],kind:'OFFICIAL_FX_REFERENCE',source:'CBU',sourceTitle:'CBU · official daily cross rate',sourceUrl:'https://cbu.uz/en/arkhiv-kursov-valyut/veb-masteram/',seriesId:null};
 return null;
}
export const PUBLIC_EXTENSION_SYMBOLS=Object.freeze(Object.keys(SPOT));
export const unavailableExtension=s=>({...extensionMeta(s),state:'UNAVAILABLE',value:null,asOf:null,publishedOn:null,sourceUpdatedOn:null,history:[],change:null});
const change=(points,basis,max=14*DAY)=>{const a=points.at(-2),b=points.at(-1);return a&&b&&Date.parse(b.asOf)-Date.parse(a.asOf)<=max?{percent:(b.value/a.value-1)*100,previousAsOf:a.asOf,basis}:null;};
export function parseProviderSpot(symbol,raw,now){
 const expected=SPOT[symbol];
 if(!expected||raw?.symbol!==expected[0]||raw?.name!==expected[1]||raw?.currency!=='USD'||raw?.exchangeRate!==1||!valid(raw?.price)||!stamp(raw?.updatedAt)||Date.parse(raw.updatedAt)>now+15000||Date.parse(raw.updatedAt)<now-7*DAY)return unavailableExtension(symbol);
 // updatedAt is provider retrieval time, expressly not a market trade timestamp.
 return {...extensionMeta(symbol),state:now-Date.parse(raw.updatedAt)>120000?'STALE':'PROVIDER_REFERENCE',value:raw.price,asOf:raw.updatedAt,publishedOn:null,sourceUpdatedOn:null,history:[],change:null};
}
export function fxExtension(base,current,now){
 const by=new Map(base.map(x=>[x.symbol,x]));
 const known={'USD/CNY':['CNY/USD',v=>1/v],'100 KZT/RUB':['KZT/RUB',v=>100*v],'100 KGS/RUB':['KGS/RUB',v=>100*v]};
 const rates=current?.rates;
 return EXTRA_FX.map(symbol=>{
  let history=[],state='DAILY_REFERENCE';const derivation=known[symbol];
  if(derivation){const row=by.get(derivation[0]);if(row?.value&&row.state!=='UNAVAILABLE'){history=row.history.map(p=>({asOf:p.asOf,value:derivation[1](p.value)}));state=row.state;}}
  else if(date(current?.date)&&current.date<=tashkentDay(now)){
   const [a,b]=symbol.split('/'),x=rates?.get(a),y=rates?.get(b);
   if(x?.date===current.date&&y?.date===current.date&&valid(x.value)&&valid(y.value))history=[{asOf:current.date,value:x.value/y.value}];
  }
  const last=history.at(-1);if(!last||!valid(last.value)||Date.parse(tashkentDay(now))-Date.parse(last.asOf)>30*DAY)return unavailableExtension(symbol);
  return {...extensionMeta(symbol),...last,state:state==='STALE'||Date.parse(tashkentDay(now))-Date.parse(last.asOf)>4*DAY?'STALE':'DAILY_REFERENCE',publishedOn:null,sourceUpdatedOn:null,history,change:change(history,'PREVIOUS_OFFICIAL_REFERENCE')};
 });
}
// The owner retired the unreliable RBOB and ULSD slots entirely. Only the
// remaining indicative precious-metal public sources are fetched here.
export function createExtensionReader({fetcher,now,edgeCache}){
 const mem=new Map(),flights=new Map(),ttl=25000,max=4096,timeout=7000;
 async function source(symbol,onEach){
  const meta=extensionMeta(symbol),url=meta.sourceUrl,at=now(),cached=mem.get(symbol);
  if(cached?.until>at)return cached.row;if(flights.has(symbol))return flights.get(symbol);
  const f=(async()=>{
   let cache,key;try{
    cache=edgeCache();key=new Request('https://ronaoil.com/__native_market_public_source_extension_v2/'+encodeURIComponent(url));const hit=await cache?.match(key);
    if(hit?.ok){const entry=await hit.json();if(Number.isFinite(entry.until)&&entry.until>at&&entry.until<=at+ttl&&typeof entry.text==='string'&&entry.text.length<=max){const row=parseProviderSpot(symbol,JSON.parse(entry.text),now());if(row.state!=='UNAVAILABLE'){mem.set(symbol,{until:entry.until,row});return row;}}}
   }catch{}
   const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),timeout);
   try{
    const r=await fetcher(url,{method:'GET',headers:new Headers({accept:'application/json'}),redirect:'manual',signal:ac.signal});
    if(!r.ok||r.status>=300||Number(r.headers.get('content-length'))>max)throw Error('SOURCE');
    const reader=r.body?.getReader();if(!reader)throw Error('SOURCE');let n=0,text='';const decoder=new TextDecoder();try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>max)throw Error('SOURCE_LIMIT');text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}finally{try{await reader.cancel();}catch{}}
    const row=parseProviderSpot(symbol,JSON.parse(text),now());if(row.state==='UNAVAILABLE')throw Error('SOURCE_INVALID');
    const until=now()+ttl;mem.set(symbol,{until,row});onEach(row);
    if(cache&&key)try{await cache.put(key,new Response(JSON.stringify({until,text}),{headers:{'content-type':'application/json','cache-control':'public, max-age='+Math.floor(ttl/1000)}}));}catch{}
    return row;
   }catch{const row=unavailableExtension(symbol);mem.set(symbol,{until:now()+30000,row});return row;}finally{clearTimeout(timer);}
  })();flights.set(symbol,f);try{return await f;}finally{flights.delete(symbol);}
 }
 return async(onEach=()=>{})=>Promise.all(PUBLIC_EXTENSION_SYMBOLS.map(symbol=>source(symbol,onEach).then(row=>{onEach(row);return row;})));
}
