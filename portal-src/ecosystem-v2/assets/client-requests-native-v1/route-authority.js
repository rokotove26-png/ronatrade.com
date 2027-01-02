/* Native visual route input gate. No lookup, inference, geocoding or writes. */
(()=>{'use strict';
const text=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=250?x:null;
const pos=x=>Array.isArray(x)&&x.length===2&&x.every(n=>typeof n==='number'&&Number.isFinite(n))&&Math.abs(x[0])<=180&&Math.abs(x[1])<=90?Object.freeze([...x]):null;
const epoch=x=>typeof x==='number'&&Number.isFinite(x)?x:NaN;
const routeKey=(via,origin,kind,dest)=>JSON.stringify([via,origin,kind,dest]);
function create(data,station){
 const authority=data?.routeAuthority,revision=text(data?.routeRevision),scope=text(data?.routeScope),index=new Map(),conflicts=new Set();
 const freshness=(a,now)=>Number.isFinite(epoch(a?.verifiedAt))&&epoch(a.verifiedAt)<=now&&Number.isFinite(epoch(a?.expiresAt))&&now<epoch(a.expiresAt)&&a.verifiedAt<a.expiresAt;
 if(authority?.source==='VERIFIED_ROUTE_COORDINATES_V1'&&authority.scopeKey===scope&&authority.revision===revision&&scope&&revision&&Array.isArray(authority.routes))for(const r of authority.routes){
  const via=r?.transport,kind=r?.destinationKind,origin=text(r?.origin?.id),dest=text(r?.destination?.id),a=pos(r?.origin?.coordinates),b=pos(r?.destination?.coordinates);
  if(!['rail','road'].includes(via)||!['list','station','address'].includes(kind)||(kind==='station'&&via!=='rail')||(kind==='address'&&via!=='road')||!origin||!dest||!a||!b||r.verified!==true||r.origin.verified!==true||r.destination.verified!==true||r.scopeKey!==scope||r.revision!==revision)continue;
  const k=routeKey(via,origin,kind,dest),row={pair:Object.freeze([a,b]),verifiedAt:r.verifiedAt,expiresAt:r.expiresAt};
  if(index.has(k)&&JSON.stringify(index.get(k))!==JSON.stringify(row))conflicts.add(k);else index.set(k,row);
 }
 for(const k of conflicts)index.delete(k);
 const live=(company,now)=>data.routeAuthority===authority&&data.routeScope===scope&&data.routeRevision===revision&&company?.routeScope===scope&&company?.routeRevision===revision&&scope!==null&&revision!==null&&authority?.scopeKey===scope&&authority?.revision===revision&&authority?.source==='VERIFIED_ROUTE_COORDINATES_V1'&&freshness(authority,now);
 const get=(via,origin,kind,dest,now)=>{const r=index.get(routeKey(via,origin,kind,dest));return r&&freshness(r,now)?r.pair:null;};
 const offer=(q)=>data?.offers?.[q?.v]?.[q?.p]?.[q?.o],basis=(q)=>data?.basis?.[q?.v]?.[q?.b];
 const candidate=(q,now)=>{if(!q||!['rail','road'].includes(q.v))return null;const origin=text(offer(q)?.[2]?.originId);if(!origin)return null;
  if(q.to==='list'){const id=text(basis(q)?.destinationId);return id?get(q.v,origin,'list',id,now):null;}
  if(q.to!=='dest')return null;
  if(q.v==='rail'){const land=text(q.land),code=text(q.code),s=land&&code?station?.get?.(land,code):null;if(!s||s.c!==land||s.k!==code||s.n!==q.dest)return null;return get('rail',origin,'station',`station:${land}:${code}`,now);}
  const dest=text(q.routeDestinationId),label=text(q.routeDestinationLabel),land=text(q.land);if(!dest||!label||label!==q.dest||!land||q.routeDestinationCountry!==land)return null;return get('road',origin,'address',dest,now);
 };
 // The source quiet network includes only offered price-list destination pairs, never arbitrary stored route records.
 const quiet=[];for(const v of ['rail','road'])for(const group of data?.offers?.[v]||[])for(const o of group||[]){const origin=text(o?.[2]?.originId);if(!origin||!Array.isArray(o?.[1]))continue;o[1].forEach((value,i)=>{const id=text(data?.basis?.[v]?.[i]?.destinationId);if(value!=null&&value!==0&&id)quiet.push(routeKey(v,origin,'list',id));});}
 let cachedWays=null,lastActive=false,nextChange=-Infinity;
 const empty=Object.freeze([]);
 function snapshot(company,q,form=false,now=Date.now()){
  const active=!!live(company,now);if(!active){lastActive=false;cachedWays=null;return{ways:empty,way:null,key:'[]/null'};}
  if(!lastActive||!cachedWays||now>=nextChange){lastActive=true;nextChange=authority.expiresAt;const seen=new Set(),ways=[];
   for(const k of quiet){const r=index.get(k);if(!r)continue;if(Number.isFinite(r.verifiedAt)&&r.verifiedAt>now)nextChange=Math.min(nextChange,r.verifiedAt);if(Number.isFinite(r.expiresAt)&&r.expiresAt>now)nextChange=Math.min(nextChange,r.expiresAt);if(!freshness(r,now))continue;const id=JSON.stringify(r.pair);if(!seen.has(id)){seen.add(id);ways.push(r.pair);}}
   cachedWays=Object.freeze(ways);
  }
  const way=q&&(!q.off||form)?candidate(q,now):null;return{ways:cachedWays,way,key:JSON.stringify(cachedWays)+'/'+JSON.stringify(way)};
 }
 return Object.freeze({snapshot});
}
window.RONA_REQUESTS_ROUTE_AUTHORITY_V1=Object.freeze({create});
})();
