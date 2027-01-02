// Dedicated read-only Agent market endpoint. Never invokes a Client/Admin RPC.
const SUPABASE_URL='https://sxawrwzeobaqwwmlkzws.supabase.co';
const SUPABASE_PUBLISHABLE_KEY='sb_publishable_W2MxTx00ILiugSyZKp8uyQ_zBzcyorL';
const ACCESS_COOKIE='rona_portal_at',REFRESH_COOKIE='rona_portal_rt';
const VERSION='RONA_AGENT_ANALYTICS_CANONICAL_DAILY_V1',PROJECTION='AGENT_PUBLISHED_MARKET_ONLY_V2';
const PRODUCTS=['AI92','AI95','DT','LPG'];
const SECURITY_HEADERS=Object.freeze({'cache-control':'no-store, no-cache, must-revalidate','pragma':'no-cache','referrer-policy':'no-referrer','x-content-type-options':'nosniff','x-frame-options':'DENY','permissions-policy':'camera=(), microphone=(), geolocation=(), payment=()','cross-origin-opener-policy':'same-origin','cross-origin-resource-policy':'same-origin'});
function json(body,status=200,cookies=[]){const h=new Headers({'content-type':'application/json; charset=utf-8','x-rona-agent-analytics':'published-market-only-v2'});for(const[k,v]of Object.entries(SECURITY_HEADERS))h.set(k,v);for(const c of cookies)h.append('set-cookie',c);return new Response(JSON.stringify(body),{status,headers:h})}
function cookie(name,value,age){return `${name}=${value}; Max-Age=${age}; Path=/portal; Secure; HttpOnly; SameSite=Lax`}
function clear(){return[cookie(ACCESS_COOKIE,'',0),cookie(REFRESH_COOKIE,'',0)]}
function parseCookies(header){const values=Object.create(null);for(const part of String(header||'').split(';')){const i=part.indexOf('=');if(i>0)values[part.slice(0,i).trim()]=part.slice(i+1).trim()}return values}
function sameOrigin(request){const u=new URL(request.url);if(request.headers.get('sec-fetch-site')==='cross-site')return false;const origin=request.headers.get('origin');if(origin)return origin===u.origin;const ref=request.headers.get('referer');if(!ref)return true;try{return new URL(ref).origin===u.origin}catch{return false}}
const tokenSafe=v=>typeof v==='string'&&v.length>0&&v.length<16000&&/^[A-Za-z0-9._~-]+$/.test(v);
async function refreshSession(refresh,signal){signal.throwIfAborted();if(!tokenSafe(refresh))return null;const r=await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`,{method:'POST',headers:{apikey:SUPABASE_PUBLISHABLE_KEY,'content-type':'application/json'},body:JSON.stringify({refresh_token:refresh}),signal});signal.throwIfAborted();const t=await r.json().catch(()=>null);signal.throwIfAborted();return r.ok&&tokenSafe(t?.access_token)&&tokenSafe(t?.refresh_token)?t:null}
function sessionCookies(t){return[cookie(ACCESS_COOKIE,t.access_token,Math.min(Math.max(Number(t.expires_in)||3600,60),7200)),cookie(REFRESH_COOKIE,t.refresh_token,604800)]}
async function rpc(token,signal){signal.throwIfAborted();return fetch(`${SUPABASE_URL}/rest/v1/rpc/owner_agent_market_analytics_v1`,{method:'POST',cache:'no-store',headers:{apikey:SUPABASE_PUBLISHABLE_KEY,authorization:`Bearer ${token}`,accept:'application/json','content-type':'application/json'},body:'{}',signal})}
const exact=(obj,keys)=>obj!==null&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(obj,k));
const num=v=>typeof v==='number'&&Number.isFinite(v)&&v>0;
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const month=v=>typeof v==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(v);
const common=['dates','values','basis','historyOnly','spotFreshness','dailyMonitor','forecast','datedForward','calculationRule'];
const BASIS={AI92:'PLATTS_GASOLINE_FOB_MED',AI95:'AI92_PLUS_40_PLANNING_LAYER',DT:'PLATTS_ULSD_PHYSICAL_COMPOSITE',LPG:'PLATTS_PROPANE_CIF_NWE_FINANCIAL_FIXED_DELIVERY'};
const freshness=['CURRENT','STALE_SOURCE','TO_VERIFY_FRESHNESS','UNAVAILABLE'];
const monitorFields=['version','granularity','sourceFamily','sourceStatus','noInterpolation','notMonthlyMaturityCurve','observationCount','observedDates','segmentIds','status','sourceGap'];
export function validateAgentProjection(payload){
 // Strict complete schema: no extra internal prices, tariffs, raw source ids,
 // customer or commercial fields survive this endpoint even on upstream drift.
 if(!exact(payload,['version','projection','latestTradeDate','products'])||payload.version!==VERSION||payload.projection!==PROJECTION||!exact(payload.products,PRODUCTS))return null;
 if(payload.latestTradeDate!==null&&!date(payload.latestTradeDate))return null;
 const products={};
 for(const k of PRODUCTS){const p=payload.products[k],n=p?.dates?.length;
  if(!exact(p,common)||!Array.isArray(p.dates)||!Array.isArray(p.values)||n!==p.values.length||n>30||typeof p.historyOnly!=='boolean'||!freshness.includes(p.spotFreshness)||p.historyOnly!==(p.spotFreshness!=='CURRENT')||p.basis!==(n?BASIS[k]:'')||p.calculationRule!==(k==='AI95'&&n?'AI92+40':null))return null;
  if(n===0&&p.dailyMonitor!==null)return null;
  let monitor=null;
  if(n){const m=p.dailyMonitor,fields=k==='DT'||k==='LPG'?[...monitorFields,'deliveryMonth']:monitorFields;
   if(!date(payload.latestTradeDate)||!exact(m,fields)||m.version!=='RONA_MARKET_OBSERVED_DAILY_V1'||m.granularity!=='OBSERVATION_DATE'||m.sourceFamily!=='PLATTS'||m.sourceStatus!=='CONFIRMED'||m.noInterpolation!==true||m.notMonthlyMaturityCurve!==true||m.observationCount!==n||!Array.isArray(m.observedDates)||m.observedDates.length!==n||!Array.isArray(m.segmentIds)||m.segmentIds.length!==n||typeof m.sourceGap!=='boolean'||!['VERIFIED_DAILY_OBSERVATIONS','SINGLE_CONFIRMED_OBSERVATION'].includes(m.status))return null;
   if((n===1)!==(m.status==='SINGLE_CONFIRMED_OBSERVATION')||!p.values.every(num))return null;
   for(let i=0;i<n;i++){const d=m.observedDates[i],seg=m.segmentIds[i];if(!date(d)||d>payload.latestTradeDate||p.dates[i]!==d.slice(8,10)+'.'+d.slice(5,7)||(i&&d<=m.observedDates[i-1])||!Number.isInteger(seg)||seg<0||seg>30||(i&&seg<m.segmentIds[i-1]))return null;}
   if(k==='LPG'&&m.deliveryMonth!==payload.latestTradeDate.slice(0,7)||k==='DT'&&m.deliveryMonth!==null)return null;
   monitor={version:m.version,granularity:m.granularity,sourceFamily:m.sourceFamily,sourceStatus:m.sourceStatus,noInterpolation:true,notMonthlyMaturityCurve:true,observationCount:n,observedDates:[...m.observedDates],segmentIds:[...m.segmentIds],status:m.status,sourceGap:m.sourceGap,...((k==='DT'||k==='LPG')?{deliveryMonth:m.deliveryMonth}:{})};
  }
  const f=p.forecast;if(f!==null&&(!date(payload.latestTradeDate)||!exact(f,['month','low','base','high','forward','sourceAsOf','sourceRef','kind'])||f.kind!=='INDICATIVE_SCENARIO_RANGE'||f.sourceRef!=='PLATTS_CONFIRMED_PUBLISHED_MODEL'||!month(f.month)||f.month<=payload.latestTradeDate.slice(0,7)||!date(f.sourceAsOf)||f.sourceAsOf>payload.latestTradeDate||![f.low,f.base,f.high,f.forward].every(num)||f.low>f.base||f.base>f.high))return null;
  const df=p.datedForward;if(df!==null&&(!exact(df,['month','forward','asOf','kind','historical'])||df.kind!=='DATED_PUBLISHED_FORWARD'||k==='LPG'||!month(df.month)||!date(df.asOf)||!num(df.forward)||typeof df.historical!=='boolean'||df.historical!==(p.spotFreshness!=='CURRENT')))return null;
  if(p.spotFreshness==='UNAVAILABLE'&&(n||f!==null||df!==null))return null;
  products[k]={dates:[...p.dates],values:[...p.values],basis:p.basis,historyOnly:p.historyOnly,spotFreshness:p.spotFreshness,dailyMonitor:monitor,
   forecast:f===null?null:{month:f.month,low:f.low,base:f.base,high:f.high,forward:f.forward,sourceAsOf:f.sourceAsOf,sourceRef:f.sourceRef,kind:f.kind},
   datedForward:df===null?null:{month:df.month,forward:df.forward,asOf:df.asOf,kind:df.kind,historical:df.historical},calculationRule:p.calculationRule};
 }
 return {version:VERSION,projection:PROJECTION,latestTradeDate:payload.latestTradeDate,products};
}
export async function onRequest({request}){
 if(request.method!=='GET')return json({ok:false,code:'METHOD_NOT_ALLOWED'},405);
 if(!sameOrigin(request))return json({ok:false,code:'ORIGIN_DENIED'},403);
 if(new URL(request.url).search)return json({ok:false,code:'INVALID_QUERY'},400);
 const signal=request.signal;signal.throwIfAborted();
 const cookies=parseCookies(request.headers.get('cookie'));let access=cookies[ACCESS_COOKIE],refresh=cookies[REFRESH_COOKIE],setCookies=[],refreshed=false;
 try{
  if(!tokenSafe(access)&&refresh){const t=await refreshSession(refresh,signal);if(t){access=t.access_token;setCookies=sessionCookies(t);refreshed=true}}
  if(!tokenSafe(access))return json({ok:false,code:'PORTAL_ACCESS_DENIED'},401,clear());
  let response=await rpc(access,signal);signal.throwIfAborted();
  if(response.status===401&&refresh&&!refreshed){const t=await refreshSession(refresh,signal);if(t){setCookies=sessionCookies(t);response=await rpc(t.access_token,signal);signal.throwIfAborted()}}
  if(response.status===401)return json({ok:false,code:'PORTAL_ACCESS_DENIED'},401,clear());
  if(!response.ok){const e=await response.json().catch(()=>null);signal.throwIfAborted();const denied=response.status===403||e?.code==='42501';return json({ok:false,code:denied?'ANALYTICS_ACCESS_DENIED':'ANALYTICS_UNAVAILABLE'},denied?403:502,setCookies)}
  const canonical=validateAgentProjection(await response.json().catch(()=>null));signal.throwIfAborted();
  if(!canonical)return json({ok:false,code:'ANALYTICS_PROJECTION_INVALID'},502,setCookies);
  return json({ok:true,data:{canonicalAnalytics:canonical}},200,setCookies);
 }catch(error){if(signal.aborted)throw error;return json({ok:false,code:'ANALYTICS_UNAVAILABLE'},502,setCookies)}
}
