/* Approved public-reference extension; no business data or upstream credentials. */
import {date,stamp,tashkentDay} from './market-native-contract-v1.mjs';
export const ACCEPT_V2='application/vnd.rona.market-native.v2+json';
const DAY=86400000;
export const EXTRA_FX=['GBP/USD','USD/CNY','USD/JPY','USD/CHF','100 KZT/RUB','100 KGS/RUB'];
const EIA={
 GASOLINE:['EER_EPMRR_PF4_Y05LA_DPGD','Los Angeles Reformulated RBOB Regular Gasoline Spot Price (Dollars per Gallon)'],
 DIESEL:['EER_EPD2DXL0_PF4_Y35NY_DPGD','New York Harbor Ultra-Low Sulfur No 2 Diesel Spot Price (Dollars per Gallon)']
};
const SPOT={SILVER:['XAG','Silver'],PLATINUM:['XPT','Platinum']};
const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const valid=v=>typeof v==='number'&&Number.isFinite(v)&&v>0&&v<1e9;
const utcDay=at=>new Date(at).toISOString().slice(0,10);
export function extensionMeta(symbol){
 if(EIA[symbol])return {symbol,unit:'USD/gal',kind:'DAILY_CLOSE',source:'EIA_OFFICIAL',sourceTitle:'U.S. EIA · daily physical spot',sourceUrl:'https://www.eia.gov/dnav/pet/hist/'+EIA[symbol][0]+'.htm',seriesId:EIA[symbol][0]};
 if(SPOT[symbol])return {symbol,unit:'USD/oz',kind:'PROVIDER_SPOT_REFERENCE',source:'GOLD_API',sourceTitle:'GoldAPI · indicative spot; provider fetch time',sourceUrl:'https://api.gold-api.com/price/'+SPOT[symbol][0],seriesId:null};
 if(EXTRA_FX.includes(symbol))return {symbol,unit:symbol.split('/')[1],kind:'OFFICIAL_FX_REFERENCE',source:'CBU',sourceTitle:'CBU · official daily cross rate',sourceUrl:'https://cbu.uz/en/arkhiv-kursov-valyut/veb-masteram/',seriesId:null};
 return null;
}
export const PUBLIC_EXTENSION_SYMBOLS=Object.freeze([...Object.keys(EIA),...Object.keys(SPOT)]);
export const unavailableExtension=s=>({...extensionMeta(s),state:'UNAVAILABLE',value:null,asOf:null,publishedOn:null,sourceUpdatedOn:null,history:[],change:null});
const change=(points,basis,max=14*DAY)=>{const a=points.at(-2),b=points.at(-1);return a&&b&&Date.parse(b.asOf)-Date.parse(a.asOf)<=max?{percent:(b.value/a.value-1)*100,previousAsOf:a.asOf,basis}:null;};
const makeDate=(y,m,d)=>{const s=String(y).padStart(4,'0')+'-'+String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0');return date(s)?s:null;};
export function parseEiaDaily(symbol,html,now){
 if(!EIA[symbol]||typeof html!=='string'||html.length>600000)throw Error('EIA_SHAPE');
 const title=/<title>([^<]+)<\/title>/i.exec(html)?.[1]?.trim().replace(/\s+/g,' ');
 if(title!==EIA[symbol][1])throw Error('EIA_SERIES');
 const releases=[...html.matchAll(/<td\b[^>]*>\s*Release Date:\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*<\/td>/gi)];
 if(releases.length!==1)throw Error('EIA_RELEASE');
 const [,rm,rd,ry]=releases[0],publishedOn=makeDate(ry,rm,rd);if(!publishedOn||publishedOn>utcDay(now))throw Error('EIA_RELEASE');
 const rows=[...html.matchAll(/<td\s+class=['"]B6['"]>\s*(?:&nbsp;\s*)*(\d{4})\s+([A-Z][a-z]{2})-\s*(\d{1,2})\s+to\s+([A-Z][a-z]{2})-\s*(\d{1,2})\s*<\/td>\s*((?:<td\s+class=['"]B3['"]>[^<]*<\/td>\s*){5})<\/tr>/g)];
 if(!rows.length||rows.length>6000)throw Error('EIA_ROWS');
 const points=[];let prior=-Infinity;
 for(const [,year,startMonth,startDay,endMonth,endDay,cells] of rows){
  const y=Number(year),m=MONTHS.indexOf(startMonth)+1,end=MONTHS.indexOf(endMonth)+1;
  const start=makeDate(y,m,Number(startDay)),last=makeDate(y+(end<m?1:0),end,Number(endDay)),at=Date.parse(start);
  if(!start||!last||new Date(at).getUTCDay()!==1||Date.parse(last)-at!==4*DAY||at<=prior)throw Error('EIA_DATES');prior=at;
  const values=[...cells.matchAll(/<td\s+class=['"]B3['"]>([^<]*)<\/td>/g)];
  if(values.length!==5)throw Error('EIA_CELLS');
  for(let i=0;i<5;i++){const str=values[i][1].trim();if(['','-','--','NA','W','&nbsp;'].includes(str))continue;if(!/^\d+(?:\.\d+)?$/.test(str)||!valid(Number(str)))throw Error('EIA_VALUE');const asOf=utcDay(at+i*DAY);if(asOf>publishedOn)throw Error('EIA_FUTURE');points.push({asOf,value:Number(str)});}
 }
 const history=points.slice(-30),last=history.at(-1);if(!last||Date.parse(utcDay(now))-Date.parse(last.asOf)>45*DAY)return unavailableExtension(symbol);
 return {...extensionMeta(symbol),...last,publishedOn,sourceUpdatedOn:null,state:Date.parse(utcDay(now))-Date.parse(last.asOf)>10*DAY?'STALE':'DAILY_CLOSE',history,change:change(history,'PREVIOUS_OBSERVATION')};
}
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
const ENERGY_SOFT_TTL=3600000,ENERGY_RETENTION=7*DAY,ENERGY_TIMEOUT=20000,SPOT_TIMEOUT=7000;
function usableEnergy(row,retainUntil,at){
 if(!row||row.state==='UNAVAILABLE'||!Number.isFinite(retainUntil)||retainUntil<=at||!date(row.asOf)||!date(row.publishedOn)||row.publishedOn>utcDay(at))return null;
 const age=Date.parse(utcDay(at))-Date.parse(row.asOf);
 if(age<0||age>45*DAY)return null;
 return {...row,state:age>10*DAY?'STALE':'DAILY_CLOSE'};
}
export function createExtensionReader({fetcher,now,edgeCache}){
 const mem=new Map(),flights=new Map();
 async function source(symbol,onEach){
  const meta=extensionMeta(symbol),url=meta.sourceUrl,energy=!!EIA[symbol],ttl=energy?ENERGY_SOFT_TTL:25000,max=energy?600000:4096,at=now(),cached=mem.get(symbol);
  let fallback=energy?usableEnergy(cached?.row,cached?.retainUntil,at):null,fallbackRetain=fallback?cached.retainUntil:0;
  if(cached?.until>at)return energy?fallback||unavailableExtension(symbol):cached.row;
  // A validated EIA weekly publication does not cease to exist when the
  // hourly refresh window expires. Keep its actual dates and source value
  // while exactly one refresh runs. No such prolonged retention for spot.
  if(fallback)onEach(fallback);
  if(flights.has(symbol))return flights.get(symbol);
  const f=(async()=>{
   let cache,key;try{
    cache=edgeCache();key=new Request('https://ronaoil.com/__native_market_public_source_extension_v2/'+encodeURIComponent(url));const hit=await cache?.match(key);
    if(hit?.ok){
     const entry=await hit.json(),keep=energy?(entry.retainUntil??entry.until):entry.until;
     if(Number.isFinite(entry.until)&&entry.until<=at+ttl&&Number.isFinite(keep)&&keep>=entry.until&&keep<=at+(energy?ENERGY_RETENTION:ttl)&&keep>at&&typeof entry.text==='string'&&entry.text.length<=max){
      const row=energy?parseEiaDaily(symbol,entry.text,now()):parseProviderSpot(symbol,JSON.parse(entry.text),now());
      if(row.state!=='UNAVAILABLE'){
       if(!fallback||(!energy||row.asOf>=fallback.asOf&&row.publishedOn>=fallback.publishedOn)){
        fallback=energy?row:null;fallbackRetain=energy?keep:0;
        if(entry.until>at){mem.set(symbol,{until:entry.until,row,retainUntil:keep});return row;}
        if(fallback){mem.set(symbol,{until:at+30000,row:fallback,retainUntil:fallbackRetain});onEach(fallback);}
       }
      }
     }
    }
   }catch{}
   // Large official EIA history can legitimately take >7 seconds. The
   // protected response is separately bounded; its already-started public
   // fetch can finish under waitUntil and warm the existing source cache.
   const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),energy?ENERGY_TIMEOUT:SPOT_TIMEOUT);
   try{
    const r=await fetcher(url,{method:'GET',headers:new Headers({accept:energy?'text/html':'application/json'}),redirect:'manual',signal:ac.signal});
    if(!r.ok||r.status>=300||Number(r.headers.get('content-length'))>max)throw Error('SOURCE');
    const reader=r.body?.getReader();if(!reader)throw Error('SOURCE');let n=0,text='';const decoder=new TextDecoder();try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>max)throw Error('SOURCE_LIMIT');text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}finally{try{await reader.cancel();}catch{}}
    const row=energy?parseEiaDaily(symbol,text,now()):parseProviderSpot(symbol,JSON.parse(text),now());if(row.state==='UNAVAILABLE'||fallback&&(row.asOf<fallback.asOf||row.publishedOn<fallback.publishedOn))throw Error('SOURCE_INVALID_OR_REGRESSION');
    const freshAt=now(),retainUntil=freshAt+(energy?ENERGY_RETENTION:ttl),until=freshAt+ttl;
    mem.set(symbol,{until,row,retainUntil});onEach(row);
    if(cache&&key)try{await cache.put(key,new Response(JSON.stringify({until,retainUntil,text}),{headers:{'content-type':'application/json','cache-control':'public, max-age='+Math.floor((energy?ENERGY_RETENTION:ttl)/1000)}}));}catch{}
    return row;
   }catch{
    const previous=energy?usableEnergy(fallback,fallbackRetain,now()):null;
    const row=previous||unavailableExtension(symbol);mem.set(symbol,{until:now()+30000,row,retainUntil:previous?fallbackRetain:0});return row;
   }finally{clearTimeout(timer);}
  })();flights.set(symbol,f);try{return await f;}finally{flights.delete(symbol);}
 }
 return async(onEach=()=>{})=>Promise.all(PUBLIC_EXTENSION_SYMBOLS.map(symbol=>source(symbol,onEach).then(row=>{onEach(row);return row;})));
}
