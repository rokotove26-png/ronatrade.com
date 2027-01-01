// Read-side guard for the existing verified LPG ledger. The SQL validator
// authenticates the immutable payload/digest; this boundary rejects a new
// daily DTO with extra/private keys, wrong basis or malformed date/value.
const exact=(v,k)=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join('|')===[...k].sort().join('|');
const V3='RONA_LPG_MARKET_REFERENCE_V3',METHOD_V3='PLATTS_PROPANE_CIF_NWE_M1_EXPERT_NETBACK_MOZYR_DAP_KIRGILI_V1',ACTUAL='DAILY_CALCULATED_REFERENCE',CARRY='LAST_CONFIRMED_REFERENCE_CARRY';
function validV3(p){
 if(!exact(p,['source','status','method','unit','basis','retrievedOn','asOf','observations'])||p.source!==V3||p.status!=='PUBLISHED_DERIVED_REFERENCE'||p.method!==METHOD_V3||p.unit!=='USD/t'||p.basis!=='DAP ст. Киргили'||p.retrievedOn!=='2027-01-01'||p.asOf!=='2026-12-30'||!Array.isArray(p.observations))return false;
 const start=Date.UTC(2026,0,28),count=(Date.UTC(2027,0,1)-start)/86400000+1;
 if(p.observations.length!==count)return false;
 let prior=null,n=0;
 for(const [i,x] of p.observations.entries()){
  if(!exact(x,['date','sourceDate','valueUsdTCents','type'])||x.date!==new Date(start+i*86400000).toISOString().slice(0,10)||!Number.isSafeInteger(x.valueUsdTCents)||x.valueUsdTCents<=0||x.valueUsdTCents>=10000000)return false;
  if(x.type===ACTUAL){if(x.sourceDate!==x.date||x.date>p.asOf)return false;prior=x;n++;}
  else if(x.type!==CARRY||!prior||x.sourceDate!==prior.sourceDate||x.sourceDate>=x.date||x.valueUsdTCents!==prior.valueUsdTCents)return false;
 }
 return n===168&&prior?.sourceDate===p.asOf;
}
export function validLpgReferenceDto(data){
 if(data?.source===V3)return validV3(data);
 // Keep the accepted, SQL-validated monthly reference backward compatible.
 if(data?.source==='RONA_LPG_MARKET_REFERENCE_V1')return true;
 if(!exact(data,['source','status','method','unit','basis','retrievedOn','asOf','observations'])||data.source!=='RONA_LPG_MARKET_REFERENCE_V2'||data.status!=='PUBLISHED_DERIVED_REFERENCE'||data.method!=='PL_ORLEN_MIX_PLOCK_EXPERT_NETBACK_MOZYR_DAP_KIRGILI_V1'||data.unit!=='USD/t'||data.basis!=='DAP ст. Киргили'||data.retrievedOn!=='2027-01-01'||data.asOf!=='2027-01-01'||!Array.isArray(data.observations)||data.observations.length!==366)return false;
 const start=Date.parse('2026-01-01T00:00:00Z');
 return data.observations.every((x,i)=>exact(x,['date','valueUsdTCents','type'])&&x.date===new Date(start+i*86400000).toISOString().slice(0,10)&&x.type==='DAILY_CALCULATED_REFERENCE'&&Number.isSafeInteger(x.valueUsdTCents)&&x.valueUsdTCents>0&&x.valueUsdTCents<10000000);
}
