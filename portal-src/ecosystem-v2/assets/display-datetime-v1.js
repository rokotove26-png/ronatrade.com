/* Display only. Keep the clock carried by each source, never reinterpret an offset. */
(()=>{'use strict';
const missing='—',pad=n=>String(n).padStart(2,'0');
function source(v){if(typeof v!=='string')return missing;const m=/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(?:Z|([+-])(\d{2}):?(\d{2}))?$/.exec(v);if(!m)return missing;const [,y,mo,d,h,mi,s,,,,]=m;const date=y+'-'+mo+'-'+d,t=Date.parse(date+'T00:00:00Z');if(y==='0000'||!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==date||+h>23||+mi>59||s!==undefined&&+s>59||m[8]!==undefined&&+m[8]>23||m[9]!==undefined&&+m[9]>59)return missing;return `${d}.${mo}.${y.slice(2)}, ${h}:${mi}`;}
function local(v){if(source(v)===missing)return missing;const d=new Date(v);return Number.isFinite(d.getTime())?`${pad(d.getDate())}.${pad(d.getMonth()+1)}.${String(d.getFullYear()).slice(-2).padStart(2,'0')}, ${pad(d.getHours())}:${pad(d.getMinutes())}`:missing;}
Object.defineProperty(globalThis,'RONA_DISPLAY_DATETIME_V1',{value:Object.freeze({source,local}),configurable:true});
})();
