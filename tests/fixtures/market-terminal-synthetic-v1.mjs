/* SYNTHETIC market monitor fixture. Never used by production. */
export function marketFixture(now=new Date('2030-01-03T10:00:00Z')){
 const api=process.env.QA_EIA_API==='1';
 const checkedAt=now.toISOString(),asOf=checkedAt.slice(0,10),previousAsOf=new Date(now.getTime()-86400000).toISOString().slice(0,10);
 const vals=[['USD',1,81.2345,0,.4],['RUB',1/81.2345,1,-.4,0],['EUR',1.0812,87.8274,-.17,.23],['KZT',.0021,.1706,.26,.66],['KGS',.01123,.9122,.29,.69],['UZS',.00008125,.0066,.08,.48],['TJS',.09302,7.556,.07,.47],['TMT',.28391,23.064,-.09,.31],['BYN',.30478,24.758,-.12,.28],['AED',.2722,22.1114,.02,.42],['CNY',.13819,11.225,-.16,.24]];
 return {ok:true,schema:'RONA_MARKET_TERMINAL_V3',checkedAt,fx:{source:'CBU',state:'DAILY_REFERENCE',asOf,previousAsOf,rows:vals.map(([code,usd,rub,usdChange,rubChange])=>({code,usd,rub,usdChange,rubChange}))},commodities:[
 {symbol:'GOLD',unit:'USD/oz',source:'XAUS',state:'FRESH_SPOT',value:2101.12,asOf:checkedAt,publishedOn:null,change:null,ageSeconds:0,market:'NOT_PROVIDED'},
 ...[['BRENT','USD/bbl',83.21,1.22],['WTI','USD/bbl',78.32,-.35],['GAS','USD/MMBtu',2.45,.21]].map(([symbol,unit,value,change])=>({symbol,unit,source:api?'EIA_API':'FRED_EIA',seriesId:(api?{BRENT:'RBRTE',WTI:'RWTC',GAS:'RNGWHHD'}:{BRENT:'DCOILBRENTEU',WTI:'DCOILWTICO',GAS:'DHHNGSP'})[symbol],state:'DAILY_CLOSE',value,asOf:previousAsOf,publishedOn:null,sourceUpdatedOn:api?null:asOf,previousAsOf:new Date(now.getTime()-2*86400000).toISOString().slice(0,10),change,ageSeconds:null,market:'NOT_PROVIDED'}))]};
}
