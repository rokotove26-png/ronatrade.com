import {onRequest as canonicalPortalApi} from './api/[[path]].js';
/* Public market observations only. Protected, read-only, cached source adapters.
   No RONA prices, customer data, provider credentials or business writes. */
const CBU='https://cbu.uz/ru/arkhiv-kursov-valyut/json/';
const XAUS='https://xaus.com/api/v1/spot?compact=1';
const ENERGY=Object.freeze({
  BRENT:{url:'https://www.eia.gov/dnav/pet/hist/RBRTED.htm',title:/Europe Brent Spot Price FOB/i,unit:'USD/bbl'},
  WTI:{url:'https://www.eia.gov/dnav/pet/hist/LeafHandler.ashx?n=pet&s=rwtc&f=d',title:/Cushing, OK WTI Spot Price FOB/i,unit:'USD/bbl'},
  GAS:{url:'https://www.eia.gov/dnav/ng/hist/rngwhhdd.htm',title:/Henry Hub Natural Gas Spot Price/i,unit:'USD/MMBtu'}
});
// FRED redistributes these original EIA series under Public Domain: Citation
// Requested. Use its standard Table Data URLs and attribute EIA via FRED.
// Direct EIA responds 403 in production, so V3 never retries or bypasses it.
const FRED_ENERGY=Object.freeze({
  BRENT:{seriesId:'DCOILBRENTEU',unit:'USD/bbl',units:'Dollars per Barrel',url:'https://fred.stlouisfed.org/data/DCOILBRENTEU'},
  WTI:{seriesId:'DCOILWTICO',unit:'USD/bbl',units:'Dollars per Barrel',url:'https://fred.stlouisfed.org/data/DCOILWTICO'},
  GAS:{seriesId:'DHHNGSP',unit:'USD/MMBtu',units:'Dollars per Million BTU',url:'https://fred.stlouisfed.org/data/DHHNGSP'}
});
// EIA official registered API: exact documented daily spot series; no direct
// website fetching, no redirect, and no secret in response, cache ID or UI.
const EIA_API_ENERGY=Object.freeze({
 BRENT:{seriesId:'RBRTE',unit:'USD/bbl',units:'$/BBL',description:'Europe Brent Spot Price FOB (Dollars per Barrel)',route:'petroleum/pri/spt'},
 WTI:{seriesId:'RWTC',unit:'USD/bbl',units:'$/BBL',description:'Cushing, OK WTI Spot Price FOB (Dollars per Barrel)',route:'petroleum/pri/spt'},
 GAS:{seriesId:'RNGWHHD',unit:'USD/MMBtu',units:'$/MMBTU',description:'Henry Hub Natural Gas Spot Price (Dollars per Million Btu)',route:'natural-gas/pri/fut'}
});
const validEiaKey=k=>typeof k==='string'&&/^[A-Za-z0-9]{40}$/.test(k);
function eiaApiURL(s,key){
 const url=new URL('https://api.eia.gov/v2/'+s.route+'/data/');
 for(const [k,v] of Object.entries({frequency:'daily','data[0]':'value','facets[series][]':s.seriesId,'sort[0][column]':'period','sort[0][direction]':'desc',offset:'0',length:'40',api_key:key}))url.searchParams.set(k,v);
 return url.toString();
}
const FX_CODES=Object.freeze(['USD','RUB','EUR','KZT','KGS','UZS','TJS','TMT','BYN','AED','CNY']);
const DAY=86400000;
const positive=v=>Number.isFinite(v)&&v>0;
const boundedNumber=v=>typeof v==='string'&&/^-?\d{1,12}(?:\.\d{1,10})?$/.test(v)&&Number.isFinite(Number(v))?Number(v):null;
const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s?s:null;
const isoDay=ms=>new Date(ms).toISOString().slice(0,10);
const tzDay=(ms,tz)=>{const a=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(ms)).map(x=>[x.type,x.value]));return a.year+'-'+a.month+'-'+a.day;};
const fromDmy=s=>typeof s==='string'&&/^\d{2}\.\d{2}\.\d{4}$/.test(s)?date(s.slice(6)+'-'+s.slice(3,5)+'-'+s.slice(0,2)):null;
const stamp=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(s)&&date(s.slice(0,10))&&Number.isFinite(Date.parse(s))?s:null;
const delta=(a,b)=>{if(!positive(a)||!positive(b))return null;const p=(a/b-1)*100;return Math.abs(p)<1e-9?0:p;};
const missingFx=()=>({source:'CBU',state:'UNAVAILABLE',asOf:null,previousAsOf:null,rows:FX_CODES.map(code=>({code,usd:null,rub:null,usdChange:null,rubChange:null}))});
const missingQuote=(symbol,unit,source)=>({symbol,unit,source,state:'UNAVAILABLE',value:null,asOf:null,publishedOn:null,change:null,ageSeconds:null,market:'UNKNOWN'});
const finiteRatio=(x,y)=>positive(x)&&positive(y)&&positive(x/y)?x/y:null;
/* Rates are UZS per Nominal foreign units. Never combine effective dates. */
export function parseCbu(raw,{extraCodes=[]}={}){
  if(!Array.isArray(raw)||raw.length>300)throw Error('CBU_SHAPE');
  const rates=new Map();
  for(const row of raw){
    const code=row?.Ccy;if(![...FX_CODES,...extraCodes].includes(code)||code==='UZS')continue;
    if(rates.has(code))throw Error('CBU_DUPLICATE');
    const d=fromDmy(row.Date),n=boundedNumber(row.Nominal),r=boundedNumber(row.Rate);
    if(!d||!positive(n)||!Number.isInteger(n)||!positive(r))continue;
    rates.set(code,{date:d,value:r/n});
  }
  const usd=rates.get('USD'),rub=rates.get('RUB');if(!usd||!rub||usd.date!==rub.date)throw Error('CBU_BASE_DATE');
  rates.set('UZS',{date:usd.date,value:1});
  return {date:usd.date,rates};
}
export function normalizeFx(current,previous,now=Date.now()){
  const today=tzDay(now,'Asia/Tashkent'),day=current?.date,currentAge=(Date.parse(today)-Date.parse(day))/DAY;
  if(!date(day)||!current?.rates||currentAge<0||currentAge>30)return missingFx();
  const prior=previous?.date&&previous.date<day&&Date.parse(day)-Date.parse(previous.date)<=14*DAY?previous:null;
  const val=(data,code)=>{const x=data?.rates?.get(code);return x&&x.date===data?.date&&positive(x.value)?x.value:null;};
  const u=val(current,'USD'),r=val(current,'RUB'),pu=val(prior,'USD'),pr=val(prior,'RUB');
  return {source:'CBU',state:currentAge>4?'STALE':'DAILY_REFERENCE',asOf:day,previousAsOf:prior?.date||null,rows:FX_CODES.map(code=>{
    const v=val(current,code),old=val(prior,code),usd=finiteRatio(v,u),rub=finiteRatio(v,r);
    return {code,usd,rub,usdChange:delta(usd,finiteRatio(old,pu)),rubChange:delta(rub,finiteRatio(old,pr))};
  })};
}
const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const clean=s=>String(s).replace(/&nbsp;|&#160;/g,' ').replace(/<[^>]*>/g,'').trim();
const mdy=s=>{const m=String(s).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);return m?date(m[3]+'-'+m[1].padStart(2,'0')+'-'+m[2].padStart(2,'0')):null;};
/* EIA daily history: five weekday slots in each week; blanks are NO OBSERVATION.
   Verify the named series and week endpoints; never infer or fill a missing day. */
export function parseEia(html,symbol,now=Date.now()){
  const s=ENERGY[symbol];if(!s||typeof html!=='string'||html.length>1200000||!s.title.test(html))throw Error('EIA_WRONG_SERIES');
  const pub=mdy(html.match(/>\s*Release Date:\s*([0-9/]+)\s*</i)?.[1]);
  if(!pub||pub>isoDay(now)||Date.parse(isoDay(now))-Date.parse(pub)>45*DAY)throw Error('EIA_PUBLICATION_DATE');
  const points=new Map();let weeks=0;
  for(const match of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/gi)){
    const row=match[1],label=row.match(/<td\b[^>]*\bclass\s*=\s*['"]B6['"][^>]*>([\s\S]*?)<\/td\s*>/i);
    if(!label)continue;
    const week=clean(label[1]).match(/^(\d{4})\s+([A-Za-z]{3})-\s*(\d{1,2})\s+to\s+([A-Za-z]{3})-\s*(\d{1,2})$/);
    if(!week)continue;
    const mo=MONTHS.indexOf(week[2]),endMo=MONTHS.indexOf(week[4]),y=Number(week[1]),d=Number(week[3]),endD=Number(week[5]);
    const start=Date.UTC(y,mo,d),finish=new Date(start+4*DAY),sd=new Date(start);
    if(mo<0||endMo<0||sd.getUTCMonth()!==mo||sd.getUTCDate()!==d||sd.getUTCDay()!==1||finish.getUTCMonth()!==endMo||finish.getUTCDate()!==endD)continue;
    const cells=[...row.matchAll(/<td\b[^>]*\bclass\s*=\s*['"]B3['"][^>]*>([\s\S]*?)<\/td\s*>/gi)].map(x=>clean(x[1]));
    if(cells.length!==5)continue;weeks++;
    for(let i=0;i<5;i++){
      const v=boundedNumber(cells[i]),d=isoDay(start+i*DAY);if(v===null||d>pub)continue;
      if(points.has(d)&&points.get(d)!==v)throw Error('EIA_CONFLICT');
      points.set(d,v);
    }
  }
  if(!weeks)throw Error('EIA_NO_WEEKS');
  const dates=[...points.keys()].sort(),last=dates.at(-1),prev=dates.at(-2);
  if(!last||Date.parse(isoDay(now))-Date.parse(last)>45*DAY)return missingQuote(symbol,s.unit,'EIA');
  const current=points.get(last),prior=prev&&Date.parse(last)-Date.parse(prev)<=14*DAY?points.get(prev):null;
  return {symbol,unit:s.unit,source:'EIA',state:Date.parse(isoDay(now))-Date.parse(last)>10*DAY?'STALE':'DAILY_CLOSE',value:current,asOf:last,publishedOn:pub,change:delta(current,prior),ageSeconds:null,market:'NOT_PROVIDED'};
}
/* Strict FRED table-data parser: exact series/source/frequency/unit metadata,
   exact dated observations from the visible table and its supplied continuation.
   FRED Last Updated is mirror metadata, never an invented EIA release date. */
const missingFred=(id,s)=>({...missingQuote(id,s.unit,'FRED_EIA'),seriesId:s.seriesId,sourceUpdatedOn:null,previousAsOf:null});
export function parseFredEia(html,symbol,now=Date.now()){
  const s=FRED_ENERGY[symbol];if(!s||typeof html!=='string'||html.length>1200000)throw Error('FRED_WRONG_SERIES');
  const metadata=label=>clean(html.match(new RegExp('<th[^>]*>\\s*'+label+'\\s*</th>\\s*<td[^>]*>([^<]*)</td>','i'))?.[1]||'');
  if(metadata('Series ID')!==s.seriesId||metadata('Source')!=='U.S. Energy Information Administration'||metadata('Frequency')!=='Daily'||metadata('Units')!==s.units)throw Error('FRED_WRONG_SERIES');
  const range=metadata('Date Range').match(/^(\d{4}-\d{2}-\d{2}) to (\d{4}-\d{2}-\d{2})$/),updated=metadata('Last Updated').match(/^(\d{4}-\d{2}-\d{2}) \d{1,2}:\d{2} [AP]M (?:CST|CDT)$/),today=tzDay(now,'America/Chicago');
  const first=date(range?.[1]),lastRange=date(range?.[2]),sourceUpdatedOn=date(updated?.[1]);
  if(!first||!lastRange||!sourceUpdatedOn||first>lastRange||lastRange>sourceUpdatedOn||sourceUpdatedOn>today||Date.parse(today)-Date.parse(sourceUpdatedOn)>45*DAY)throw Error('FRED_VINTAGE');
  const table=html.match(/<table\b[^>]*\bid\s*=\s*["']data-table-observations["'][^>]*>([\s\S]*?)<\/table\s*>/i)?.[1];if(!table)throw Error('FRED_NO_TABLE');
  const points=new Map(),observedDates=new Set();let lastSeen=null;
  const add=(rawDate,rawValue)=>{const d=date(rawDate),value=String(rawValue).trim();if(!d||d<first||d>lastRange||lastSeen&&d<=lastSeen)throw Error('FRED_OBSERVATION_DATE');lastSeen=d;observedDates.add(d);if(value==='.'||value==='')return;const v=boundedNumber(value);if(v===null||Math.abs(v)>1000000)throw Error('FRED_OBSERVATION_VALUE');points.set(d,v);};
  const rowPattern=/<tr\b[^>]*>\s*<th\b[^>]*>\s*(\d{4}-\d{2}-\d{2})\s*<\/th>\s*<td\b[^>]*>([^<]*)<\/td>\s*<\/tr>/gi;
  const firstTable=table.match(/<tr\b[^>]*>\s*<th\b[^>]*>\s*(\d{4}-\d{2}-\d{2})\s*<\/th>/i)?.[1];if(firstTable!==first)throw Error('FRED_INCOMPLETE_RANGE');
  const extra=html.match(/<div\b[^>]*\bid\s*=\s*["']extra-rows["'][^>]*>([\s\S]*?)<\/div\s*>/i)?.[1];
  // The official table contains older rows first, then its chronological text
  // continuation. Only the recent tail is needed for current/prior observations.
  // Bound the parse workload even if the historical series spans decades.
  if(extra&&extra.length>16000){let tail=extra.slice(-16000);tail=tail.slice(tail.indexOf('\n')+1);for(const line of tail.trim().split(/\r?\n/)){const row=line.trim().match(/^#(\d{4}-\d{2}-\d{2})\|\s*([.\-0-9]*)$/);if(!row)throw Error('FRED_CONTINUATION');add(row[1],row[2]);}}
  else{for(const row of table.matchAll(rowPattern))add(row[1],row[2]);if(extra)for(const line of extra.trim().split(/\r?\n/)){const row=line.trim().match(/^#(\d{4}-\d{2}-\d{2})\|\s*([.\-0-9]*)$/);if(!row)throw Error('FRED_CONTINUATION');add(row[1],row[2]);}}
  if(lastSeen!==lastRange)throw Error('FRED_INCOMPLETE_RANGE');
  const dates=[...points.keys()].sort(),asOf=dates.at(-1),previousAsOf=dates.at(-2)||null;
  if(!asOf||Date.parse(today)-Date.parse(asOf)>45*DAY)return missingFred(symbol,s);
  const comparable=previousAsOf&&Date.parse(asOf)-Date.parse(previousAsOf)<=14*DAY?points.get(previousAsOf):null;
  return {symbol,unit:s.unit,source:'FRED_EIA',seriesId:s.seriesId,state:Date.parse(today)-Date.parse(asOf)>10*DAY?'STALE':'DAILY_CLOSE',value:points.get(asOf),asOf,publishedOn:null,sourceUpdatedOn,previousAsOf,change:delta(points.get(asOf),comparable),ageSeconds:null,market:'NOT_PROVIDED'};
}
const missingEiaApi=(id,s)=>({...missingQuote(id,s.unit,'EIA_API'),seriesId:s.seriesId,sourceUpdatedOn:null,previousAsOf:null});
export function parseEiaApi(raw,symbol,now=Date.now()){
 const s=EIA_API_ENERGY[symbol],r=raw?.response,today=isoDay(now);
 if(!s||raw?.error||r?.frequency!=='daily'||!Array.isArray(r.data)||!r.data.length||r.data.length>40)throw Error('EIA_API_SHAPE');
 const points=new Map(),seen=new Set();let last=null;
 for(const row of r.data){
  const d=date(row?.period);
  if(!d||d>today||seen.has(d)||last&&d>=last||row.series!==s.seriesId||row.units!==s.units||row['series-description']!==s.description)throw Error('EIA_API_SERIES');
  seen.add(d);last=d;if(row.value===null||row.value==='')continue;
  const v=typeof row.value==='number'?row.value:boundedNumber(row.value);
  if(v===null||!Number.isFinite(v)||Math.abs(v)>1000000)throw Error('EIA_API_VALUE');
  points.set(d,v);
 }
 const [asOf,previousAsOf=null]=points.keys();
 if(!asOf||Date.parse(today)-Date.parse(asOf)>45*DAY)return missingEiaApi(symbol,s);
 const comparable=previousAsOf&&Date.parse(asOf)-Date.parse(previousAsOf)<=14*DAY?points.get(previousAsOf):null;
 // API's request/retrieval metadata is not the publication date.
 return {symbol,unit:s.unit,source:'EIA_API',seriesId:s.seriesId,state:Date.parse(today)-Date.parse(asOf)>10*DAY?'STALE':'DAILY_CLOSE',value:points.get(asOf),asOf,publishedOn:null,sourceUpdatedOn:null,previousAsOf,change:delta(points.get(asOf),comparable),ageSeconds:null,market:'NOT_PROVIDED'};
}
/* XAUS feed is indicative spot, not an exchange execution price. Freshness
   describes the source's timestamp, not whether an exchange session is open. */
export function parseGold(raw,now=Date.now()){
  const x=raw?.xau,ds=raw?.data_state,at=stamp(ds?.as_of),v=raw?.spot_usd_oz;
  if(raw?.source!=='xaus.com'||x?.currency!=='USD'||x?.unit!=='troy_oz'||!positive(v)||!positive(x.price)||Math.abs(v-x.price)>.02||!at||!['fresh','stale'].includes(ds.status)||!['upstream','cache','archive'].includes(ds.source)||!Number.isFinite(ds.age_seconds)||ds.age_seconds<0||Date.parse(at)>now+15000)return missingQuote('GOLD','USD/oz','XAUS');
  const age=Math.max(0,Math.floor((now-Date.parse(at))/1000),Math.ceil(ds.age_seconds));
  if(age>7*86400)return missingQuote('GOLD','USD/oz','XAUS');
  return {symbol:'GOLD',unit:'USD/oz',source:'XAUS',state:ds.status==='fresh'&&raw.stale!==true&&age<=120?'FRESH_SPOT':'STALE',value:v,asOf:at,publishedOn:null,change:null,ageSeconds:age,market:'NOT_PROVIDED'};
}
function access(request){const c=String(request.headers.get('cookie')||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith('rona_portal_at='));
  if(c.length!==1)return '';const t=c[0].slice('rona_portal_at='.length);return /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(t)&&t.length<=8192?t:'';}
const sourceException=(code,providerStatus)=>Object.assign(new Error(code),{sourceCode:code,...(Number.isInteger(providerStatus)&&providerStatus>=100&&providerStatus<=599?{providerStatus}:{})});
// EIA HTTP 403 diagnostics: public, finite enum only. The API key must be
// in the official request URL; never disclose that URL or provider messages.
const EIA_DENIAL_CODES=new Set(['API_KEY_MISSING','API_KEY_INVALID','API_KEY_DISABLED','API_KEY_UNAUTHORIZED','API_KEY_UNVERIFIED']);
const EIA_DENIAL_FORMATS=new Set(['JSON','HTML','OTHER','UNKNOWN']);
const EIA_DENIAL_READS=new Set(['READ','NOT_JSON','LIMIT','UNAVAILABLE','INVALID_JSON']);
function sanitizedDenial(e){
 const out={};
 if(EIA_DENIAL_CODES.has(e?.eiaDenialCode))out.eiaDenialCode=e.eiaDenialCode;
 if(EIA_DENIAL_FORMATS.has(e?.eiaDenialFormat))out.eiaDenialFormat=e.eiaDenialFormat;
 if(EIA_DENIAL_READS.has(e?.eiaDenialRead))out.eiaDenialRead=e.eiaDenialRead;
 return out;
}
async function eia403(response){
 const err=sourceException('UPSTREAM_HTTP',403),limit=8192;
 let format='UNKNOWN';try{const type=(response.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();format=type==='application/json'||type.endsWith('+json')?'JSON':type==='text/html'||type==='application/xhtml+xml'?'HTML':type?'OTHER':'UNKNOWN';}catch{}
 err.eiaDenialFormat=format;
 if(format!=='JSON'){err.eiaDenialRead='NOT_JSON';return err;}
 let reader;
 try{
  if(Number(response.headers.get('content-length'))>limit){err.eiaDenialRead='LIMIT';return err;}
  reader=response.body?.getReader();if(!reader){err.eiaDenialRead='UNAVAILABLE';return err;}
  const bytes=new Uint8Array(limit);let n=0;
  while(true){const {done,value}=await reader.read();if(done)break;if(!(value instanceof Uint8Array)){err.eiaDenialRead='UNAVAILABLE';return err;}if(n+value.byteLength>limit){err.eiaDenialRead='LIMIT';return err;}bytes.set(value,n);n+=value.byteLength;}
  let j;try{j=JSON.parse(new TextDecoder().decode(bytes.subarray(0,n)));}catch{err.eiaDenialRead='INVALID_JSON';return err;}
  const code=j?.error?.code;if(EIA_DENIAL_CODES.has(code))err.eiaDenialCode=code;
  err.eiaDenialRead='READ';return err;
 }catch{err.eiaDenialRead='UNAVAILABLE';return err;}finally{try{if(reader)void reader.cancel().catch(()=>{});}catch{}}
}
async function limited(response,max){
  if(response.status>=300&&response.status<400)throw sourceException('UPSTREAM_REDIRECT',response.status);
  if(!response.ok)throw sourceException('UPSTREAM_HTTP',response.status);
  const length=Number(response.headers.get('content-length'));if(length>max)throw sourceException('UPSTREAM_RESPONSE_LIMIT');
  let body;try{body=await response.text();}catch{throw sourceException('UPSTREAM_RESPONSE_READ');}
  if(typeof body!=='string')throw sourceException('UPSTREAM_RESPONSE_READ');
  if(new TextEncoder().encode(body).byteLength>max)throw sourceException('UPSTREAM_RESPONSE_LIMIT');
  return body;
}
async function provider(fetcher,url,max,accept,timeoutMs=8000,eiaDiagnostic=false){
  const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),timeoutMs);
  try{
   // Only the fixed public URL and Accept header. No portal headers, cookies,
   // session credentials or browser-only fetch options. Redirect is never followed.
   const response=await fetcher(url,{method:'GET',headers:new Headers({accept}),redirect:'manual',signal:ac.signal});
   if(eiaDiagnostic&&response.status===403)throw await eia403(response);
   return await limited(response,max);
  }catch(e){if(ac.signal.aborted||e?.name==='AbortError')throw sourceException('UPSTREAM_TIMEOUT');if(e?.sourceCode)throw e;const message=String(e?.message||'').toLowerCase();if(message.includes('illegal invocation'))throw sourceException('UPSTREAM_FETCH_INVOCATION');if(message.includes('redirect'))throw sourceException('UPSTREAM_REDIRECT');if(e?.name==='TypeError'||/network|fetch failed|failed to fetch|connection|dns|socket/.test(message))throw sourceException('UPSTREAM_FETCH_NETWORK');throw sourceException('UPSTREAM_FETCH_EXCEPTION');}finally{clearTimeout(timer);}
}
function json(body,status=200){return new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff','cross-origin-resource-policy':'same-origin','x-frame-options':'DENY','x-rona-market-terminal':'v2-source-runtime'}});}
// Keep the Workers native receiver. Never capture the runtime's bare global fetch.
const nativeFetch=(input,init)=>globalThis.fetch(input,init);
const AUTHORITY_TIMEOUTS=Object.freeze([5000,4000]);
const AUTHORITY_MAX_BYTES=65536;
// Use the SAME already-working Portal API handler internally. No request to a
// second public URL, no refresh/impersonation cookies or new authorization path.
export async function canonicalAuthorityRequester(request,token,signal){
  const url=new URL(request.url);url.pathname='/portal/api/session/authority';url.search='';url.hash='';
  const internal=new Request(url,{method:'GET',headers:{accept:'application/json',cookie:'rona_portal_at='+token},signal});
  return canonicalPortalApi({request:internal,marketAuthorityOnly:true});
}
function authorityError(err,signal){
  if(signal.aborted||err?.name==='AbortError')return 'AUTHORITY_TIMEOUT';
  const message=String(err?.message||'').toLowerCase();
  if(message.includes('illegal invocation'))return 'AUTHORITY_PROXY_INVOCATION';
  if(message.includes('redirect'))return 'AUTHORITY_REDIRECT';
  if(/network|fetch failed|failed to fetch|connection|dns|socket/.test(message))return 'AUTHORITY_PROXY_NETWORK';
  return 'AUTHORITY_PROXY_EXCEPTION';
}
export function createMarketTerminalHandler({fetcher=nativeFetch,authorityRequester=canonicalAuthorityRequester,now=Date.now,edgeCache=()=>globalThis.caches?.default,version=1}={}){
 const marketEnergy=version===4?{}:version===3?FRED_ENERGY:version===2?{BRENT:ENERGY.BRENT}:ENERGY;
 const sourceFailure=r=>{const e=r?.reason;const code=e?.sourceCode;const allowed=new Set(['UPSTREAM_TIMEOUT','UPSTREAM_REDIRECT','UPSTREAM_HTTP','UPSTREAM_RESPONSE_LIMIT','UPSTREAM_RESPONSE_READ','UPSTREAM_FETCH_INVOCATION','UPSTREAM_FETCH_NETWORK','UPSTREAM_FETCH_EXCEPTION','UPSTREAM_PARSE_JSON','UPSTREAM_DATA_MISSING','UPSTREAM_PROCESSING']);const reason=allowed.has(code)?code:e?.name==='SyntaxError'?'UPSTREAM_PARSE_JSON':/^(CBU_|FX_|GOLD_|EIA_|FRED_)/.test(String(e?.message||''))?'UPSTREAM_DATA_MISSING':'UPSTREAM_PROCESSING';return {reason,...(Number.isInteger(e?.providerStatus)&&e.providerStatus>=100&&e.providerStatus<=599?{providerStatus:e.providerStatus}:{}),...sanitizedDenial(e)};};
 const mem=new Map(),negative=new Map();
 async function cached(id,ttl,load,failureTtl=0){
   const t=now(),local=mem.get(id);if(local&&local.until>t)return local.payload;
   const fail=negative.get(id);if(fail?.until>t)throw Object.assign(sourceException(fail.reason,fail.providerStatus),sanitizedDenial(fail));
   // Cache API is optional in Pages deployment. Its getter, key construction,
   // match and JSON decoding can all throw. None may suppress a real source read.
   let cache=null,key=null;
   try{cache=edgeCache();if(cache){key=new Request('https://ronaoil.com/__market_terminal_public_source_cache_v2/'+id);const r=await cache.match(key);if(r?.ok){const x=await r.json();if(x?.until>t&&x.until<=t+ttl){mem.set(id,x);return x.payload;}}}}catch{cache=null;key=null;}
   // No shared in-flight promises: Cloudflare I/O is request-context bound.
   // Only validated pure JSON is reused across requests for a bounded TTL.
   let payload;try{payload=await load();}catch(e){if(failureTtl>0)negative.set(id,{...sourceFailure({reason:e}),until:now()+failureTtl});throw e;}
   negative.delete(id);const envelope={until:now()+ttl,payload};mem.set(id,envelope);
   try{if(cache&&key)await cache.put(key,new Response(JSON.stringify(envelope),{headers:{'content-type':'application/json','cache-control':'public, max-age='+Math.floor(ttl/1000)}}));}catch{}
   return payload;
 }
 async function authenticate(request){
   const token=access(request);if(!token)return {status:401};
   let reason='AUTHORITY_PROXY_NETWORK';
   for(let i=0;i<AUTHORITY_TIMEOUTS.length;i++){
    if(i)await new Promise(resolve=>setTimeout(resolve,350));
    const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),AUTHORITY_TIMEOUTS[i]);
    try{
     // Exact same DB-backed role/session authority via the established proxy.
     const r=await authorityRequester(request,token,ac.signal);
     if(r.status>=300&&r.status<400)return {status:503,reason:'AUTHORITY_REDIRECT'};
     if(r.status===401||r.status===403)return {status:r.status};
     if(!r.ok){reason='AUTHORITY_HTTP';if(r.status===429||r.status>=500)continue;return {status:503,reason};}
     // Native Response JSON reader matches the canonical session probe; do not
     // consume the authority's body via the market-provider ReadableStream path.
     if(Number(r.headers.get('content-length'))>AUTHORITY_MAX_BYTES){reason='AUTHORITY_RESPONSE_LIMIT';continue;}
     let j;try{j=await r.json();}catch{reason=ac.signal.aborted?'AUTHORITY_TIMEOUT':'AUTHORITY_RESPONSE';continue;}
     if(new TextEncoder().encode(JSON.stringify(j)).byteLength>AUTHORITY_MAX_BYTES){reason='AUTHORITY_RESPONSE_LIMIT';continue;}
     if(j?.ok!==true||j.authority!=='PORTAL_SESSION_AUTHORITY_V1'||!Array.isArray(j.user?.roles)){reason='AUTHORITY_RESPONSE';continue;}
     return {status:j.user.roles.some(x=>['ADMIN','CLIENT','AGENT'].includes(x))?200:403};
    }catch(e){reason=authorityError(e,ac.signal);}
    finally{clearTimeout(timer);}
   }
   return {status:503,reason};
 }
 async function fx(){
   const today=tzDay(now(),'Asia/Tashkent'),yesterday=isoDay(Date.parse(today)-DAY);
   let current,previous=null;
   if(version>=2){
    const [main,prior]=await Promise.allSettled([provider(fetcher,CBU,160000,'application/json'),provider(fetcher,CBU+'all/'+yesterday+'/',160000,'application/json')]);
    if(main.status==='rejected')throw main.reason;current=parseCbu(JSON.parse(main.value));
    if(prior.status==='fulfilled')try{previous=parseCbu(JSON.parse(prior.value));}catch{}
    if(current.date>today)current=parseCbu(JSON.parse(await provider(fetcher,CBU+'all/'+today+'/',160000,'application/json')));
    if(previous?.date!==isoDay(Date.parse(current.date)-DAY)){previous=null;/* A valid current reference is more useful than delaying all sections for an optional historical comparison. */}
   }else{
    current=parseCbu(JSON.parse(await provider(fetcher,CBU,160000,'application/json')));
    if(current.date>today)current=parseCbu(JSON.parse(await provider(fetcher,CBU+'all/'+today+'/',160000,'application/json')));
    try{previous=parseCbu(JSON.parse(await provider(fetcher,CBU+'all/'+isoDay(Date.parse(current.date)-DAY)+'/',160000,'application/json')));}catch{}
   }
   const x=normalizeFx(current,previous,now());if(x.state==='UNAVAILABLE')throw Error('FX_MISSING');return x;
 }
 return async (request,{eiaApiKey}={})=>{
   const url=new URL(request.url);if(request.method!=='GET')return json({ok:false,code:'METHOD_NOT_ALLOWED'},405);
   if(url.search||request.headers.get('sec-fetch-site')==='cross-site')return json({ok:false,code:'MARKET_REQUEST_DENIED'},400);
   const auth=await authenticate(request);if(auth.status!==200)return json({ok:false,code:auth.status===503?'SESSION_UNAVAILABLE':'PORTAL_ACCESS_DENIED',...(auth.status===503?{reason:auth.reason}:{})},auth.status);
   const useEiaApi=version===3&&validEiaKey(eiaApiKey),selectedEnergy=useEiaApi?EIA_API_ENERGY:marketEnergy;
   const fixed=async(id,s)=>useEiaApi?cached('EIA-API-'+id,3600000,async()=>{const v=parseEiaApi(JSON.parse(await provider(fetcher,eiaApiURL(s,eiaApiKey),160000,'application/json',15000,true)),id,now());if(v.state==='UNAVAILABLE')throw Error('EIA_API_MISSING');return v;},120000):cached((version===3?'FRED-':'EIA-')+id,3600000,async()=>{const html=await provider(fetcher,s.url,1200000,'text/html',version===3?15000:8000),v=version===3?parseFredEia(html,id,now()):parseEia(html,id,now());if(v.state==='UNAVAILABLE')throw Error(version===3?'FRED_MISSING':'EIA_MISSING');return v;},version===3?120000:0);
   const [f,g,...e]=await Promise.allSettled([cached('CBU-v'+version,900000,fx),cached('XAUS',30000,async()=>{const v=parseGold(JSON.parse(await provider(fetcher,XAUS,65536,'application/json')),now());if(v.state==='UNAVAILABLE')throw Error('GOLD_MISSING');return v;}),...Object.entries(selectedEnergy).map(([id,s])=>fixed(id,s))]);
   // Re-evaluate the exact provider quote time even if just read from cache.
   let gold=g.status==='fulfilled'?{...g.value}:{...missingQuote('GOLD','USD/oz','XAUS'),...sourceFailure(g)};
   if(gold.asOf){gold.ageSeconds=Math.max(gold.ageSeconds,Math.floor((now()-Date.parse(gold.asOf))/1000));if(gold.ageSeconds>120)gold.state='STALE';}
   const commodities=[gold,...Object.entries(selectedEnergy).map(([id,s],i)=>e[i].status==='fulfilled'?e[i].value:({...(useEiaApi?missingEiaApi(id,s):version===3?missingFred(id,s):missingQuote(id,s.unit,'EIA')),...sourceFailure(e[i])}))];
   return json({ok:true,schema:version===4?'RONA_MARKET_TERMINAL_V4':version===3?'RONA_MARKET_TERMINAL_V3':version===2?'RONA_MARKET_TERMINAL_V2':'RONA_MARKET_TERMINAL_V1',checkedAt:new Date(now()).toISOString(),fx:f.status==='fulfilled'?f.value:({...missingFx(),...sourceFailure(f)}),commodities});
 };
}
const handle=createMarketTerminalHandler();
export const onRequest=context=>handle(context.request);
