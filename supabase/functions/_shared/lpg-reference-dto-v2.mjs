// Read-side guard for the existing verified LPG ledger. The SQL validator
// authenticates the immutable payload/digest; this boundary rejects a new
// daily DTO with extra/private keys, wrong basis or malformed date/value.
const exact=(v,k)=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join('|')===[...k].sort().join('|');
export function validLpgReferenceDto(data){
 // Keep the accepted, SQL-validated monthly reference backward compatible.
 if(data?.source==='RONA_LPG_MARKET_REFERENCE_V1')return true;
 if(!exact(data,['source','status','method','unit','basis','retrievedOn','asOf','observations'])||data.source!=='RONA_LPG_MARKET_REFERENCE_V2'||data.status!=='PUBLISHED_DERIVED_REFERENCE'||data.method!=='PL_ORLEN_MIX_PLOCK_EXPERT_NETBACK_MOZYR_DAP_KIRGILI_V1'||data.unit!=='USD/t'||data.basis!=='DAP ст. Киргили'||data.retrievedOn!=='2027-01-01'||data.asOf!=='2027-01-01'||!Array.isArray(data.observations)||data.observations.length!==366)return false;
 const start=Date.parse('2026-01-01T00:00:00Z');
 return data.observations.every((x,i)=>exact(x,['date','valueUsdTCents','type'])&&x.date===new Date(start+i*86400000).toISOString().slice(0,10)&&x.type==='DAILY_CALCULATED_REFERENCE'&&Number.isSafeInteger(x.valueUsdTCents)&&x.valueUsdTCents>0&&x.valueUsdTCents<10000000);
}
