/* Public external references only. Never read or join RONA commercial prices. */
const DAY=86400000;
export const tashkentDay=ms=>new Date(ms+5*3600000).toISOString().slice(0,10);
const ENERGY={BRENT:['USD/bbl','RBRTE','https://www.eia.gov/dnav/pet/hist/rbrted.htm'],WTI:['USD/bbl','RWTC','https://www.eia.gov/dnav/pet/hist/rwtcd.htm'],GAS:['USD/MMBtu','RNGWHHD','https://www.eia.gov/dnav/ng/hist/rngwhhdD.htm']};
const FX=['USD/RUB','RUB/USD',...['EUR','KZT','KGS','UZS','TJS','TMT','BYN','AED','CNY'].flatMap(c=>[c+'/USD',c+'/RUB'])];
export const DOMAIN_SYMBOLS=Object.freeze({ENERGY:Object.keys(ENERGY),FX,GOLD:['GOLD']});
export const SYMBOLS=Object.freeze(['GOLD',...DOMAIN_SYMBOLS.ENERGY,...FX]);
const keys=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join('|')===k.split('|').sort().join('|');
export const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
export const stamp=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(s)&&date(s.slice(0,10))&&Number.isFinite(Date.parse(s));
const number=(n,negative=false)=>typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<1e9&&(negative||n>0);
export function instrumentMeta(symbol){
 if(symbol==='GOLD')return {symbol,unit:'USD/oz',kind:'INDICATIVE_SPOT',source:'XAUS',sourceTitle:'XAUS · indicative spot',sourceUrl:'https://xaus.com/api/',seriesId:null};
 if(ENERGY[symbol]){const [unit,seriesId,sourceUrl]=ENERGY[symbol];return {symbol,unit,kind:'DAILY_CLOSE',source:'EIA_OFFICIAL',sourceTitle:'U.S. EIA · daily spot',sourceUrl,seriesId};}
 if(FX.includes(symbol))return {symbol,unit:symbol.split('/')[1],kind:'OFFICIAL_FX_REFERENCE',source:'CBU',sourceTitle:'CBU · official daily',sourceUrl:'https://cbu.uz/en/arkhiv-kursov-valyut/veb-masteram/',seriesId:null};
 return null;
}
export function missing(symbol){return {...instrumentMeta(symbol),state:'UNAVAILABLE',value:null,asOf:null,publishedOn:null,sourceUpdatedOn:null,change:null,history:[]};}
const basis=s=>s==='GOLD'?'PREVIOUS_5MIN_SAMPLE':ENERGY[s]?'PREVIOUS_OBSERVATION':'PREVIOUS_OFFICIAL_REFERENCE';
const equal=(a,b)=>a===b||Math.abs(a-b)<Math.max(Math.abs(a),Math.abs(b),1)*1e-12;
export function validateInstrument(x,retrievedAt){
 const expected=instrumentMeta(x?.symbol),gold=x?.symbol==='GOLD',energy=!!ENERGY[x?.symbol];
 if(!expected||!keys(x,'symbol|unit|kind|source|sourceTitle|sourceUrl|seriesId|state|value|asOf|publishedOn|sourceUpdatedOn|change|history')||Object.entries(expected).some(([k,v])=>x[k]!==v))return false;
 if(!number(x.value,energy)||!(gold?stamp(x.asOf):date(x.asOf))||(gold?Date.parse(x.asOf)>Date.parse(retrievedAt)+15000:energy?x.asOf>retrievedAt.slice(0,10):x.asOf>tashkentDay(Date.parse(retrievedAt))))return false;
 if(energy?(!date(x.publishedOn)||x.publishedOn<x.asOf||x.publishedOn>retrievedAt.slice(0,10)):x.publishedOn!==null)return false;
 if(x.sourceUpdatedOn!==null&&(!date(x.sourceUpdatedOn)||x.sourceUpdatedOn<x.asOf.slice(0,10)||x.sourceUpdatedOn>retrievedAt.slice(0,10)))return false;
 if(!['STALE',gold?'FRESH_SPOT':energy?'DAILY_CLOSE':'DAILY_REFERENCE'].includes(x.state))return false;
 if(!Array.isArray(x.history)||x.history.length<1||x.history.length>30)return false;
 let prior=-Infinity;for(const p of x.history){if(!keys(p,'asOf|value')||!number(p.value,energy)||!(gold?stamp(p.asOf):date(p.asOf))||Date.parse(p.asOf)<=prior||Date.parse(p.asOf)>Date.parse(x.asOf))return false;prior=Date.parse(p.asOf);}
 const last=x.history.at(-1);
 if(!gold&&(last.asOf!==x.asOf||last.value!==x.value))return false;
 if(x.change!==null){
   const c=x.change,prev=gold?last.asOf===x.asOf?x.history.at(-2):last:x.history.at(-2);
   if(!keys(c,'percent|previousAsOf|basis')||!prev||c.previousAsOf!==prev.asOf||c.basis!==basis(x.symbol)||!number(c.percent,true)||prev.value===0||!equal(c.percent,(x.value/prev.value-1)*100)||Date.parse(x.asOf)-Date.parse(prev.asOf)>(gold?360000:14*DAY)||Date.parse(x.asOf)<=Date.parse(prev.asOf))return false;
 }
 return true;
}
export function validateGroup(g,{directOfficialRead=false}={}){
 if(!keys(g,'schema|releaseStatus|domain|retrievedAt|instruments')||g.schema!=='RONA_MARKET_NATIVE_GROUP_V1'||g.releaseStatus!==(directOfficialRead?'DIRECT_OFFICIAL_SOURCE_READ':'APPROVED_EXTERNAL_REFERENCE')||!stamp(g.retrievedAt))return false;
 const symbols=DOMAIN_SYMBOLS[g.domain];
 return !!symbols&&Array.isArray(g.instruments)&&g.instruments.length===symbols.length&&g.instruments.every((x,i)=>x.symbol===symbols[i]&&validateInstrument(x,g.retrievedAt));
}
export function reclassify(x,now){
 const gold=x.symbol==='GOLD',energy=!!ENERGY[x.symbol],age=gold?now-Date.parse(x.asOf):Date.parse(energy?new Date(now).toISOString().slice(0,10):tashkentDay(now))-Date.parse(x.asOf),limit=gold?7*DAY:energy?45*DAY:30*DAY;
 if(age>limit||age < -15000)return missing(x.symbol);
 const stale=gold?120000:energy?10*DAY:4*DAY;
 return {...x,state:x.state==='STALE'||age>stale?'STALE':gold?'FRESH_SPOT':energy?'DAILY_CLOSE':'DAILY_REFERENCE'};
}
export function publicProjection(groups,now,liveGold=null,liveFx=null){
 const by=new Map();
 for(const g of groups||[]){if(!validateGroup(g))continue;for(const x of g.instruments)by.set(x.symbol,reclassify(x,now));}
 if(liveGold&&validateInstrument(liveGold,new Date(now).toISOString())&&(!by.get('GOLD')?.asOf||Date.parse(liveGold.asOf)>=Date.parse(by.get('GOLD').asOf)))by.set('GOLD',reclassify(liveGold,now));
 if(liveFx&&validateGroup(liveFx,{directOfficialRead:true})&&liveFx.domain==='FX')for(const x of liveFx.instruments)if(!by.get(x.symbol)?.asOf||x.asOf>=by.get(x.symbol).asOf)by.set(x.symbol,reclassify(x,now));
 return {schema:'RONA_MARKET_NATIVE_V1',checkedAt:new Date(now).toISOString(),instruments:SYMBOLS.map(s=>by.get(s)||missing(s))};
}
