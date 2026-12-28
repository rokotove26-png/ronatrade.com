// RONA GPS intake: POST form or current Traccar Client JSON; no raw request logging.
// Public protocol: https://www.traccar.org/osmand/ ; authenticated by owner-enrolled opaque per-trip device token.
const TOKEN=/^[A-Za-z0-9_-]{43,64}$/;
const MAX=16*1024;const iso=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;
function fail(code){throw new Error(code)}
function strictNumber(v){if(typeof v==='number')return Number.isFinite(v)?v:NaN;if(typeof v!=='string'||! /^-?\d+(?:\.\d+)?$/.test(v.trim()))return NaN;return Number(v)}
function timestamp(v){if(typeof v==='number'||typeof v==='string'&&/^\d{10}(?:\d{3})?$/.test(v)){let n=Number(v);if(n<1e12)n*=1000;return Number.isFinite(n)?n:NaN;}return typeof v==='string'&&iso.test(v)?Date.parse(v):NaN;}
async function boundedBody(req){const declared=req.headers.get('content-length');if(declared&&(!/^\d+$/.test(declared)||Number(declared)>MAX))fail('BAD_REPORT');if(!req.body)fail('BAD_REPORT');const reader=req.body.getReader(),chunks=[];let total=0;try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX){await reader.cancel();fail('BAD_REPORT')}chunks.push(value)}const bytes=new Uint8Array(total);let i=0;for(const x of chunks){bytes.set(x,i);i+=x.byteLength}return new TextDecoder('utf-8',{fatal:true}).decode(bytes);}finally{reader.releaseLock()}}
export async function readTraccarReport(req,now=Date.now()){
 if(req.method!=='POST'||new URL(req.url).protocol!=='https:')fail('BAD_REPORT');
 const url=new URL(req.url);if(url.search)fail('BAD_REPORT'); // require device token/body, never URL access-log leakage
 const raw=await boundedBody(req);let token,lat,lon,t,valid=true;const type=(req.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
 if(type==='application/json'){
  const p=JSON.parse(raw);if(!p||Array.isArray(p)||typeof p!=='object')fail('BAD_REPORT');
  if(p.location&&typeof p.location==='object'&&!Array.isArray(p.location)){
   token=p.device_id;lat=p.location.coords?.latitude;lon=p.location.coords?.longitude;t=p.location.timestamp;valid=p.location.mock!==true&&p.location.valid!==false;
  }else{token=p.id??p.deviceid;lat=p.lat;lon=p.lon;t=p.timestamp;valid=p.valid===undefined||[true,1,'1','true'].includes(p.valid);}
 }else if(type==='application/x-www-form-urlencoded'){
  const p=new URLSearchParams(raw);for(const k of ['id','deviceid','lat','lon','timestamp','location','valid'])if(p.getAll(k).length>1)fail('BAD_REPORT');
  if(p.has('id')&&p.has('deviceid'))fail('BAD_REPORT');token=p.get('id')??p.get('deviceid');lat=p.get('lat');lon=p.get('lon');t=p.get('timestamp');valid=!p.has('valid')||['true','1'].includes(p.get('valid'));
  if(p.has('location')){if(lat!==null||lon!==null)fail('BAD_REPORT');const coords=p.get('location').split(',');if(coords.length!==2)fail('BAD_REPORT');[lat,lon]=coords;}
 }else fail('BAD_REPORT');
 lat=strictNumber(lat);lon=strictNumber(lon);const at=timestamp(t);
 if(typeof token!=='string'||!TOKEN.test(token)||!valid||!Number.isFinite(lat)||!Number.isFinite(lon)||lat < -90||lat>90||lon < -180||lon>180||!Number.isFinite(at)||at>now+5*60e3||at<now-7*86400e3)fail('BAD_REPORT');
 const sha=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
 // Deliberately retain only the opaque digest, coordinates, source and observation instant.
 return {tokenSha256:Array.from(new Uint8Array(sha),x=>x.toString(16).padStart(2,'0')).join(''),longitude:lon,latitude:lat,observedAt:new Date(at).toISOString(),sourceKind:'TRACCAR'};
}
export function positionState(position,now=Date.now(),staleAfterMs=15*60e3){if(!position)return 'empty';const at=Date.parse(position.observedAt);if(!Number.isFinite(at)||at>now+5*60e3)return 'empty';return now-at>staleAfterMs?'stale':'ready';}
