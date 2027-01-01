/* SYNTHETIC market monitor fixture. Never used by production. */
export function marketFixture(now=new Date('2030-01-03T10:00:00Z')){
 
 const checkedAt=now.toISOString(),asOf=new Date(now.getTime()-2*86400000).toISOString().slice(0,10),previousAsOf=new Date(now.getTime()-3*86400000).toISOString().slice(0,10);
 const vals=[['USD',1,81.2345,0,.4],['RUB',1/81.2345,1,-.4,0],['EUR',1.0812,87.8274,-.17,.23],['KZT',.0021,.1706,.26,.66],['KGS',.01123,.9122,.29,.69],['UZS',.00008125,.0066,.08,.48],['TJS',.09302,7.556,.07,.47],['TMT',.28391,23.064,-.09,.31],['BYN',.30478,24.758,-.12,.28],['AED',.2722,22.1114,.02,.42],['CNY',.13819,11.225,-.16,.24]];
 return {ok:true,schema:'RONA_MARKET_TERMINAL_V4',checkedAt,fx:{source:'CBU',state:'DAILY_REFERENCE',asOf,previousAsOf,rows:vals.map(([code,usd,rub,usdChange,rubChange])=>({code,usd,rub,usdChange,rubChange}))},commodities:[
 {symbol:'GOLD',unit:'USD/oz',source:'XAUS',state:'FRESH_SPOT',value:2101.12,asOf:checkedAt,publishedOn:null,change:null,ageSeconds:0,market:'NOT_PROVIDED'}]};
}

export function nativeMarketFixture(now=new Date('2030-01-03T10:00:00Z'),partial=false){
 const old=marketFixture(now),checkedAt=old.checkedAt,day=n=>new Date(now.getTime()-n*86400000).toISOString().slice(0,10);
 const energy={BRENT:['USD/bbl','RBRTE','https://www.eia.gov/dnav/pet/hist/rbrted.htm',80.2],WTI:['USD/bbl','RWTC','https://www.eia.gov/dnav/pet/hist/rwtcd.htm',76.1],GAS:['USD/MMBtu','RNGWHHD','https://www.eia.gov/dnav/ng/hist/rngwhhdD.htm',3.24]};
 const gold={symbol:'GOLD',unit:'USD/oz',kind:'INDICATIVE_SPOT',source:'XAUS',sourceTitle:'XAUS · indicative spot',sourceUrl:'https://xaus.com/api/',seriesId:null,state:partial?'UNAVAILABLE':'FRESH_SPOT',value:partial?null:2101.12,asOf:partial?null:checkedAt,publishedOn:null,sourceUpdatedOn:null,change:null,history:partial?[]:[{asOf:checkedAt,value:2101.12}]};
 const daily=(symbol,unit,kind,source,sourceTitle,sourceUrl,seriesId,value)=>{const history=[6,5,4,3,2].map((n,i)=>({asOf:day(n),value:value*(1+[.01,-.01,.005,-.004,0][i])})),prev=history.at(-2);return{symbol,unit,kind,source,sourceTitle,sourceUrl,seriesId,state:kind==='DAILY_CLOSE'?'DAILY_CLOSE':'DAILY_REFERENCE',value,asOf:day(2),publishedOn:kind==='DAILY_CLOSE'?day(1):null,sourceUpdatedOn:null,change:{percent:(value/prev.value-1)*100,previousAsOf:prev.asOf,basis:kind==='DAILY_CLOSE'?'PREVIOUS_OBSERVATION':'PREVIOUS_OFFICIAL_REFERENCE'},history};};
 const instruments=[gold,...Object.entries(energy).map(([s,[u,id,url,v]])=>daily(s,u,'DAILY_CLOSE','EIA_OFFICIAL','U.S. EIA · daily spot',url,id,v))];
 for(const row of old.fx.rows)for(const axis of ['usd','rub']){const c=axis.toUpperCase();if(c===row.code)continue;instruments.push(daily(row.code+'/'+c,c,'OFFICIAL_FX_REFERENCE','CBU','CBU · official daily','https://cbu.uz/en/arkhiv-kursov-valyut/veb-masteram/',null,row[axis]));}
 return{schema:'RONA_MARKET_NATIVE_V1',checkedAt,instruments};
}
/* V2 rich synthetic fixture: intentionally no actual market values. */
export function nativeMarketFixtureV2(now=new Date()){
 const v1=nativeMarketFixture(now),day=n=>new Date(now.getTime()-n*86400000).toISOString().slice(0,10);
 const make=(symbol,unit,kind,source,sourceUrl,history)=>{const last=history.at(-1),prev=history.at(-2);return{symbol,unit,kind,source,sourceUrl,sourceTitle:'QA',seriesId:null,state:kind==='DAILY_CLOSE'?'DAILY_CLOSE':kind==='PROVIDER_SPOT_REFERENCE'?'PROVIDER_REFERENCE':'DAILY_REFERENCE',value:last.value,asOf:last.asOf,publishedOn:kind==='DAILY_CLOSE'||kind==='DAILY_CASH_REFERENCE'||kind==='MONTHLY_REFERENCE'?day(1):null,sourceUpdatedOn:null,history:kind==='PROVIDER_SPOT_REFERENCE'?[]:history,change:prev?{percent:(last.value/prev.value-1)*100,previousAsOf:prev.asOf,basis:kind==='OFFICIAL_FX_REFERENCE'?'PREVIOUS_OFFICIAL_REFERENCE':'PREVIOUS_OBSERVATION'}:null};};
 const daily=value=>[6,5,4,3,2].map((n,i)=>({asOf:day(n),value:value*(1+[.01,-.01,.005,-.004,0][i])}));
 const commodity=[
 make('SILVER','USD/oz','PROVIDER_SPOT_REFERENCE','GOLD_API','https://api.gold-api.com/price/XAG',[{asOf:now.toISOString(),value:20}]),
 make('PLATINUM','USD/oz','PROVIDER_SPOT_REFERENCE','GOLD_API','https://api.gold-api.com/price/XPT',[{asOf:now.toISOString(),value:1000}])

 ];
 // Test mixed deploy state: pre-retirement V2 response has exactly the
 // retired two synthetic rows. New renderer must ignore them, not blank.
 if(process.env.QA_MARKET_NATIVE_V2_LEGACY==='1')commodity.push(
  make('GASOLINE','USD/gal','DAILY_CLOSE','EIA_OFFICIAL','https://www.eia.gov/dnav/pet/hist/EER_EPMRR_PF4_Y05LA_DPGD.htm',daily(2)),
  make('DIESEL','USD/gal','DAILY_CLOSE','EIA_OFFICIAL','https://www.eia.gov/dnav/pet/hist/EER_EPD2DXL0_PF4_Y35NY_DPGD.htm',daily(3))
 );
 const fx=['GBP/USD','USD/CNY','USD/JPY','USD/CHF','100 KZT/RUB','100 KGS/RUB'].map((s,i)=>make(s,s.split('/')[1],'OFFICIAL_FX_REFERENCE','CBU','https://cbu.uz/en/arkhiv-kursov-valyut/veb-masteram/',daily(i+1)));
 return {...v1,schema:'RONA_MARKET_NATIVE_V2',instruments:[...v1.instruments,...commodity,...fx]};
}
