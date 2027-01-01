import {ACCEPT_V2,createExtensionReader,fxExtension,PUBLIC_EXTENSION_SYMBOLS,unavailableExtension} from './market-native-extension-v2.mjs';
import {onRequest as canonicalPortalApi} from './api/[[path]].js';
import {parseGold,parseCbu} from './market-terminal-v1.js';
import {instrumentMeta,publicProjection,validateGroup,stamp,DOMAIN_SYMBOLS,tashkentDay} from './market-native-contract-v1.mjs';
const CBU='https://cbu.uz/ru/arkhiv-kursov-valyut/json/';
const GOLD_SPOT='https://xaus.com/api/v1/spot?compact=1';
const GOLD_HISTORY='https://xaus.com/api/v1/intraday?symbol=xau&hours=96';
const nativeFetch=(url,init)=>globalThis.fetch(url,init);
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{
 'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff','cross-origin-resource-policy':'same-origin','x-frame-options':'DENY'}});
const access=req=>{const cookies=String(req.headers.get('cookie')||'').split(';').map(s=>s.trim()).filter(s=>s.startsWith('rona_portal_at='));
 const token=cookies.length===1?cookies[0].slice('rona_portal_at='.length):'';return token.length<=8192&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)?token:null;};
export async function canonicalReferenceRequester(request,token,signal){
 const url=new URL(request.url);url.pathname='/portal/api/v1/market-native-reference';url.search='';url.hash='';
 return canonicalPortalApi({request:new Request(url,{method:'GET',headers:{accept:'application/json',cookie:'rona_portal_at='+token},signal}),marketNativeReferenceOnly:true});
}
async function boundedJSON(r,max){
 if(!r.ok||r.status>=300||Number(r.headers.get('content-length'))>max)throw Error('SOURCE');
 const reader=r.body?.getReader();if(!reader)throw Error('SOURCE');
 let size=0;const chunks=[];try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max)throw Error('SOURCE_LIMIT');chunks.push(value);}}finally{try{await reader.cancel();}catch{}}
 const b=new Uint8Array(size);let offset=0;for(const c of chunks){b.set(c,offset);offset+=c.byteLength;}return JSON.parse(new TextDecoder().decode(b));
}
async function fetchJSON(fetcher,url,max,timeout){
 const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),timeout);
 try{return await boundedJSON(await fetcher(url,{method:'GET',headers:new Headers({accept:'application/json'}),redirect:'manual',signal:ac.signal}),max);}
 finally{clearTimeout(timer);}
}
export function normalizeGoldHistory(raw,now){
 // XAUS intraday is sampled first-party indicative spot, never COMEX proxy history.
 if(raw?.symbol!=='xau'||raw?.unit!=='USD/troy_oz'||raw?.interval_seconds!==300||raw?.data_state?.source!=='sampler'||!['fresh','stale'].includes(raw?.data_state?.status)||!Array.isArray(raw.points)||raw.points.length>1200||raw.count!==raw.points.length)return [];
 const out=[];let previous=-Infinity;
 for(const p of raw.points){
  if(!p||typeof p!=='object'||!Number.isInteger(p.t)||typeof p.p!=='number'||!Number.isFinite(p.p)||p.p<=0||p.p>=1e9)return [];
  const ms=p.t*1000;if(ms<=previous||ms>now+15000||ms<now-97*3600000)return [];
  previous=ms;out.push({asOf:new Date(ms).toISOString(),value:p.p});
 }
 return out.slice(-30);
}
export function createNativeMarketHandler({referenceRequester=canonicalReferenceRequester,fetcher=nativeFetch,now=Date.now,edgeCache=()=>globalThis.caches?.default,authorityTimeoutMs=9000,publicBudgetMs=4500}={}){
 let spotCache=null,historyCache=null,fxCache=null;
 const readExtension=createExtensionReader({fetcher,now,edgeCache});
 const negative=new Map();
 async function publicSource(url,max,ttl,timeout){
  const at=now();if((negative.get(url)||0)>at)throw Error('SOURCE_BACKOFF');
  let cache=null,key=null;try{cache=edgeCache();if(cache){key=new Request('https://ronaoil.com/__native_market_public_source_cache_v1/'+encodeURIComponent(url));const r=await cache.match(key);if(r?.ok){const entry=await r.json();if(entry.until>at&&entry.until<=at+ttl&&new TextEncoder().encode(JSON.stringify(entry.data)).length<=max)return entry.data;}}}catch{cache=null;key=null;}
  let data;try{data=await fetchJSON(fetcher,url,max,timeout);}catch(e){negative.set(url,at+30000);throw e;}
  if(cache&&key)try{await cache.put(key,new Response(JSON.stringify({until:at+ttl,data}),{headers:{'content-type':'application/json','cache-control':'public, max-age='+Math.floor(ttl/1000)}}));}catch{}
  return data;
 }
 async function marketGold(groups){
  const at=now();let spot=spotCache?.until>at?spotCache.data:null;
  if(!spot)try{const candidate=parseGold(await publicSource(GOLD_SPOT,65536,25000,5000),now());if(candidate.value!==null){spot=candidate;spotCache={data:spot,until:at+25000};}}catch{}
  if(!spot)return null;
  let history=historyCache?.until>at?historyCache.data:null;
  if(!history)try{const candidate=normalizeGoldHistory(await publicSource(GOLD_HISTORY,128000,300000,5000),now());if(candidate.length){history=candidate;historyCache={data:history,until:at+300000};}}catch{}
  const approved=groups.find(g=>g.domain==='GOLD')?.instruments?.[0]?.history||[];
  const byTime=new Map();for(const p of [...approved,...(history||[])])if(stamp(p.asOf)&&Date.parse(p.asOf)<=Date.parse(spot.asOf))byTime.set(Date.parse(p.asOf),p);
  const points=[...byTime.values()].sort((a,b)=>Date.parse(a.asOf)-Date.parse(b.asOf)).slice(-30);
  // Current spot is separate; never append it to sampler history across a gap.
  const prior=points.at(-1),elapsed=prior?Date.parse(spot.asOf)-Date.parse(prior.asOf):Infinity;
  const change=prior&&elapsed>=240000&&elapsed<=360000?{percent:(spot.value/prior.value-1)*100,previousAsOf:prior.asOf,basis:'PREVIOUS_5MIN_SAMPLE'}:null;
  return {...instrumentMeta('GOLD'),state:spot.state,value:spot.value,asOf:spot.asOf,publishedOn:null,sourceUpdatedOn:null,history:points.length?points:[{asOf:spot.asOf,value:spot.value}],change};
 }
 async function marketFx(groups){
  const at=now();let current=fxCache?.until>at?fxCache.data:null;
  if(!current)try{current=parseCbu(await publicSource(CBU,160000,300000,5000),{extraCodes:['GBP','JPY','CHF']});if(current.date>tashkentDay(at))current=parseCbu(await publicSource(CBU+'all/'+tashkentDay(at)+'/',160000,300000,5000),{extraCodes:['GBP','JPY','CHF']});if(current.date>tashkentDay(at))return null;fxCache={data:current,until:at+300000};}catch{return null;}
  const lookup=code=>{const r=current.rates.get(code);return r?.date===current.date&&r.value>0?r.value:null;};
  const stored=new Map((groups.find(g=>g.domain==='FX')?.instruments||[]).map(x=>[x.symbol,x]));
  const instruments=[];for(const symbol of DOMAIN_SYMBOLS.FX){const [base,quote]=symbol.split('/'),a=lookup(base),b=lookup(quote);if(a===null||b===null)return null;const value=a/b;if(!Number.isFinite(value)||value<=0)return null;const old=stored.get(symbol);if(old&&current.date<old.asOf)return null;const history=[...(old?.history||[]).filter(p=>p.asOf<current.date),{asOf:current.date,value}].slice(-30),prev=history.at(-2);
   const change=prev&&Date.parse(current.date)-Date.parse(prev.asOf)<=14*86400000?{percent:(value/prev.value-1)*100,previousAsOf:prev.asOf,basis:'PREVIOUS_OFFICIAL_REFERENCE'}:null;
   instruments.push({...instrumentMeta(symbol),state:'DAILY_REFERENCE',value,asOf:current.date,publishedOn:null,sourceUpdatedOn:null,history,change});}
  const g={schema:'RONA_MARKET_NATIVE_GROUP_V1',releaseStatus:'DIRECT_OFFICIAL_SOURCE_READ',domain:'FX',retrievedAt:new Date(at).toISOString(),instruments};return validateGroup(g,{directOfficialRead:true})?g:null;
 }
 return async (request,waitUntil)=>{
  if(request.method!=='GET')return json({ok:false,code:'METHOD_NOT_ALLOWED'},405);
  const url=new URL(request.url),origin=request.headers.get('origin'),site=request.headers.get('sec-fetch-site');
  if(url.search)return json({ok:false,code:'QUERY_NOT_ALLOWED'},400);
  if((origin&&origin!==url.origin)||(site&&site==='cross-site'))return json({ok:false,code:'ORIGIN_DENIED'},403);
  const token=access(request);if(!token)return json({ok:false,code:'PORTAL_ACCESS_DENIED'},401);
  let groups;const ac=new AbortController();let timer;
  try{
   // Authority is mandatory and bounded independently of optional sources.
   // Never return a prior source snapshot against denied/unknown authority.
   const authority=async()=>{
    const r=await referenceRequester(request,token,ac.signal);
    if(r.status===401||r.status===403)return {denied:r.status};
    if(!r.ok||r.status>=300||Number(r.headers.get('content-length'))>160000)throw Error('AUTHORITY');
    const payload=await r.json();if(new TextEncoder().encode(JSON.stringify(payload)).byteLength>160000)throw Error('AUTHORITY_LIMIT');
    if(payload?.ok!==true||payload?.authority!=='RONA_MARKET_NATIVE_REFERENCE_V1'||!Array.isArray(payload.groups)||payload.groups.length>3||!payload.groups.every(validateGroup)||new Set(payload.groups.map(g=>g.domain)).size!==payload.groups.length)throw Error('AUTHORITY');
    return payload;
   };
   const payload=await Promise.race([authority(),new Promise((_,reject)=>{timer=setTimeout(()=>{ac.abort();reject(Error('AUTHORITY_TIMEOUT'));},authorityTimeoutMs);})]);
   if(payload.denied)return json({ok:false,code:'PORTAL_ACCESS_DENIED'},payload.denied);
   groups=payload.groups;
  }catch{return json({ok:false,code:'REFERENCE_UNAVAILABLE'},503);}finally{clearTimeout(timer);}
  const v2=request.headers.get('accept')===ACCEPT_V2,extra=new Map(PUBLIC_EXTENSION_SYMBOLS.map(s=>[s,unavailableExtension(s)]));
  let gold=null,fx=null,budgetTimer;
  // Only after verified authority: public enrichments share one hard budget.
  // Cache/provider delays are optional, never a blocker for confirmed records.
  // Capture completed sources individually, not a single all-or-nothing batch.
  const optional=Promise.allSettled([
   Promise.resolve().then(()=>marketGold(groups)).then(x=>{gold=x;}),
   Promise.resolve().then(()=>marketFx(groups)).then(x=>{fx=x;}),
   ...(v2?[Promise.resolve().then(()=>readExtension(row=>extra.set(row.symbol,row)))]:[])
  ]);
  let finished=false;const completed=optional.then(()=>{finished=true;});
  await Promise.race([completed,new Promise(resolve=>{budgetTimer=setTimeout(resolve,publicBudgetMs);})]);clearTimeout(budgetTimer);
  const projection=publicProjection(groups,now(),gold,fx);
  const dto=v2?{...projection,schema:'RONA_MARKET_NATIVE_V2',instruments:[...projection.instruments,...extra.values(),...fxExtension(projection.instruments,fx&&fxCache?.until>now()?fxCache.data:null,now())]}:projection;
  // Cloudflare can finish already-started public-only work to warm existing
  // caches. The response is a closed snapshot; late results cannot alter it.
  if(!finished&&typeof waitUntil==='function')try{waitUntil(completed);}catch{}
  return json(dto);
 };
}
const handle=createNativeMarketHandler();
export const onRequest=context=>handle(context.request,context.waitUntil?.bind(context));
