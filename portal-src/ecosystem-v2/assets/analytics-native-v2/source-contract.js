/* Native Analytics v2 requires a complete proven server projection. The legacy
 * published reference/forecast DTOs are not market-venue or border history. */
(()=>{'use strict';
const products=[['dt','Дизельное топливо','ДТ'],['ai','Бензин АИ-92','АИ-92'],['lpg','Сжиженный углеводородный газ','СУГ']];
const factorKeys=['trend','market','balance','season'];
const number=v=>typeof v==='number'&&Number.isFinite(v),positive=v=>number(v)&&v>0;
const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const text=v=>typeof v==='string'&&v.trim()&&v.length<=1500;
const translated=v=>v&&['ru','en','zh'].every(k=>text(v[k]));
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const forecast=f=>exact(f,['low','base','high'])&&positive(f.low)&&positive(f.base)&&positive(f.high)&&f.low<=f.base&&f.base<=f.high;
const same=(a,b)=>Math.abs(a-b)<0.000001;
const empty=lang=>({goods:products.map(([id,n,s])=>({id,name:window.RONA_ANALYTICS_DICT?.[lang]?.[n]||n,short:window.RONA_ANALYTICS_DICT?.[lang]?.[s]||s})),hubs:[],bases:[],next:null});
// A positive payload must come only from the actual authenticated server source,
// never from a data file, website or a date/forecast calculated on the page.
function validate(d,lang){
 if(!d||!date(d.now)||!d.next||!date(d.next.from)||!date(d.next.to)||d.next.from<=d.now||d.next.to<d.next.from||!d.next.from.endsWith('-01')||d.next.from.slice(0,7)!==d.next.to.slice(0,7))return null;
 const month=new Date(d.now+'T00:00:00Z');month.setUTCDate(1);month.setUTCMonth(month.getUTCMonth()+1);const nextFirst=month.toISOString().slice(0,10);month.setUTCMonth(month.getUTCMonth()+1);month.setUTCDate(0);if(d.next.from!==nextFirst||d.next.to!==month.toISOString().slice(0,10))return null;
 if(!Array.isArray(d.hubs)||d.hubs.length!==12||!Array.isArray(d.bases)||d.bases.length!==4||!Array.isArray(d.goods)||d.goods.length!==3)return null;
 const id=v=>typeof v==='string'&&/^[a-z0-9_-]{1,60}$/i.test(v);
 if(d.hubs.some(h=>!id(h?.id)||!translated(h.name)||!number(h.lon)||Math.abs(h.lon)>180||!number(h.lat)||Math.abs(h.lat)>90)||d.bases.some(b=>!id(b?.id)||!translated(b.name)))return null;
 const hubs=d.hubs.map(h=>h.id),bases=d.bases.map(b=>b.id);if(new Set(hubs).size!==12||new Set(bases).size!==4)return null;
 const start=new Date(d.now+'T00:00:00Z');start.setUTCMonth(start.getUTCMonth()-12);const firstLimit=new Date(+start+7*864e5).toISOString().slice(0,10);
 const out={now:d.now,next:{...d.next},hubs:d.hubs.map(h=>({id:h.id,name:{...h.name},lon:h.lon,lat:h.lat})),bases:d.bases.map(b=>({id:b.id,name:{...b.name}})),goods:[]};
 for(const [key,n,s] of products){const g=d.goods.find(g=>g?.id===key);if(!g||!Array.isArray(g.days)||!Array.isArray(g.quotes)||g.days.length<2||g.days.length!==g.quotes.length||g.days.length>500||g.days.at(-1)!==d.now||g.days[0]>firstLimit||g.days.filter(v=>v>=new Date(Date.parse(d.now+'T00:00:00Z')-90*864e5).toISOString().slice(0,10)).length<2||g.days.some((v,i)=>!date(v)||(i&&(v<=g.days[i-1]||Date.parse(v+'T00:00:00Z')-Date.parse(g.days[i-1]+'T00:00:00Z')>7*864e5)))||!g.quotes.every(positive)||!exact(g.hubs,hubs)||!hubs.every(h=>positive(g.hubs[h]))||!same(hubs.reduce((sum,h)=>sum+g.hubs[h],0)/hubs.length,g.quotes.at(-1))||!Array.isArray(g.factors)||g.factors.length!==4||!factorKeys.every(k=>g.factors.filter(f=>f?.k===k&&number(f.v)).length===1)||!positive(g.market)||!forecast(g.forecast)||!exact(g.bases,bases))return null;
  const sum=g.factors.reduce((z,f)=>z+f.v,0);if(!same(g.quotes.at(-1)+sum,g.forecast.base))return null;
  const bb={};for(const k of bases){const b=g.bases[k];if(!b||!Array.isArray(b.quotes)||b.quotes.length!==g.days.length||!b.quotes.every(positive)||!number(b.logistics)||!forecast(b.forecast)||!same(b.quotes.at(-1)+sum+b.logistics,b.forecast.base))return null;bb[k]={quotes:[...b.quotes],logistics:b.logistics,forecast:{...b.forecast}};}
  out.goods.push({id:key,name:window.RONA_ANALYTICS_DICT?.[lang]?.[n]||n,short:window.RONA_ANALYTICS_DICT?.[lang]?.[s]||s,days:[...g.days],quotes:[...g.quotes],hubs:Object.fromEntries(hubs.map(h=>[h,g.hubs[h]])),factors:g.factors.map(f=>({k:f.k,v:f.v})),market:g.market,forecast:{...g.forecast},bases:bb,...(text(g.note)?{note:g.note}:translated(g.note)?{note:{...g.note}}:{})});
 }
 return out;
}
window.RONA_ANALYTICS_CONTRACT_V2=Object.freeze({empty,validate});
})();
