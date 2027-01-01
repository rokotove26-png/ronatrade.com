/* Transforms an exact verified REVIEW_ONLY artifact into a candidate for a separate
 * supervised owner SQL publication. No DB/network access. Output is NOT published. */
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {DOMAIN_SYMBOLS,instrumentMeta,validateGroup,stamp,date} from '../functions/portal/market-native-contract-v1.mjs';
const DAY=86400000,hash=/^[0-9a-f]{64}$/;
function need(ok){if(!ok)throw Error('REVIEW_SOURCE_VALIDATION');}
const exact=(a,b)=>Math.abs(a-b)<=Math.max(Math.abs(a),Math.abs(b),1)*1e-10;
const change=(last,prev,basis)=>prev&&prev.value!==0&&Date.parse(last.asOf)-Date.parse(prev.asOf)<=14*DAY?{percent:(last.value/prev.value-1)*100,previousAsOf:prev.asOf,basis}:null;
export function prepareReviewCandidate(bytes,expectedSha,verifiedAt){
 need(Buffer.isBuffer(bytes)&&hash.test(expectedSha)&&createHash('sha256').update(bytes).digest('hex')===expectedSha&&stamp(verifiedAt));
 const j=JSON.parse(bytes.toString('utf8'));need(j.release_status==='REVIEW_ONLY_NOT_PUBLISHED');
 let domain,instruments;
 if(j.schema==='RONA_MARKET_NATIVE_ENERGY_REVIEW_V1'){
  domain='ENERGY';need(j.kind==='DAILY_CLOSE'&&date(j.publicationDate)&&j.observationsPerSeries===30&&Array.isArray(j.series)&&j.series.length===3&&date(j.retrievedOn)&&j.publicationDate<=j.retrievedOn&&j.retrievedOn<=verifiedAt.slice(0,10)&&Date.parse(verifiedAt)-Date.parse(j.retrievedOn)<45*DAY);
  instruments=DOMAIN_SYMBOLS.ENERGY.map(s=>{
   const x=j.series.find(x=>x.s===s),meta=instrumentMeta(s);need(x&&x.source===meta.source&&x.seriesId===meta.seriesId&&x.unit===meta.unit&&x.url===meta.sourceUrl&&x.publishedOn===j.publicationDate&&x.history?.length===30&&x.crossCheck?.checked===30&&x.crossCheck?.mismatch===0&&x.crossCheck?.mirrorUrl==='https://fred.stlouisfed.org/data/'+({BRENT:'DCOILBRENTEU',WTI:'DCOILWTICO',GAS:'DHHNGSP'}[s]));
   const last=x.history.at(-1),prev=x.history.at(-2),delta=change(last,prev,'PREVIOUS_OBSERVATION');
   need(last.asOf===x.latest.asOf&&last.value===x.latest.value&&prev.asOf===x.previous.asOf&&prev.value===x.previous.value&&exact(delta?.percent,x.changePercent));
   return {...meta,state:'DAILY_CLOSE',value:last.value,asOf:last.asOf,publishedOn:j.publicationDate,sourceUpdatedOn:null,history:x.history.map(p=>({asOf:p.asOf,value:p.value})),change:delta};
  });
 }else if(j.schema==='RONA_MARKET_NATIVE_CBU_REVIEW_V1'){
  domain='FX';need(j.source==='CBU'&&j.sourceDocs===instrumentMeta('USD/RUB').sourceUrl&&Array.isArray(j.observations)&&j.observations.length===30);
  instruments=DOMAIN_SYMBOLS.FX.map(symbol=>{
   const [base,quote]=symbol.split('/'),meta=instrumentMeta(symbol);
   const history=j.observations.map(o=>{
    const a=o.sourceRates?.[base],b=o.sourceRates?.[quote];need(!o.future&&date(o.date)&&hash.test(o.sourceResponseUtf8Sha256)&&(o.retrievedUri==='https://cbu.uz/ru/arkhiv-kursov-valyut/json/'&&o.requestedDate===''||date(o.requestedDate)&&o.retrievedUri==='https://cbu.uz/ru/arkhiv-kursov-valyut/json/all/'+o.requestedDate+'/')&&a&&b&&a.nominal>0&&b.nominal>0&&a.rate>0&&b.rate>0&&exact(a.rate/a.nominal,a.uzsPerUnit)&&exact(b.rate/b.nominal,b.uzsPerUnit));
    const value=a.uzsPerUnit/b.uzsPerUnit,reported=o.crossRates?.[base]?.[quote.toLowerCase()];need(exact(value,reported));return {asOf:o.date,value};
   });
   const last=history.at(-1);return {...meta,state:'DAILY_REFERENCE',value:last.value,asOf:last.asOf,publishedOn:null,sourceUpdatedOn:null,history,change:change(last,history.at(-2),'PREVIOUS_OFFICIAL_REFERENCE')};
  });
 }else if(j.schema==='RONA_MARKET_NATIVE_XAUS_REVIEW_V1'){
  domain='GOLD';const meta=instrumentMeta('GOLD');
  need(j.source==='XAUS'&&j.sourceDocs===meta.sourceUrl&&j.kind===meta.kind&&j.unit===meta.unit&&j.symbol==='GOLD'&&hash.test(j.spot?.sourceResponseUtf8Sha256)&&hash.test(j.history?.sourceResponseUtf8Sha256)&&j.spot.sourceUri==='https://xaus.com/api/v1/spot?compact=1'&&j.history.sourceUri==='https://xaus.com/api/v1/intraday?symbol=xau&hours=96'&&j.history.intervalSeconds===300&&j.change===null);
  const x=j.spot;instruments=[{...meta,state:x.stateAtRetrieval==='FRESH_SPOT'&&Date.parse(verifiedAt)-Date.parse(x.asOf)<=120000?'FRESH_SPOT':'STALE',value:x.value,asOf:x.asOf,publishedOn:null,sourceUpdatedOn:null,history:j.history.points.map(p=>({asOf:p.asOf,value:p.value})),change:null}];
 }else throw Error('REVIEW_SCHEMA_UNKNOWN');
 // retrievedAt = actual exact artifact verification timestamp, not quote/publication time.
 const payload={schema:'RONA_MARKET_NATIVE_GROUP_V1',releaseStatus:'APPROVED_EXTERNAL_REFERENCE',domain,retrievedAt:verifiedAt,instruments};
 need(validateGroup(payload));return {candidateOnly:true,publicationStatus:'NOT_PUBLISHED_REQUIRES_OWNER_APPROVAL',sourceReviewSha:expectedSha,payload};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const [file,sha,confirmation]=process.argv.slice(2);
 if(confirmation!=='PREPARE_REVIEW_CANDIDATE_ONLY')throw Error('EXPLICIT_PREPARATION_REQUIRED');
 const candidate=prepareReviewCandidate(await readFile(file),sha,new Date().toISOString());
 process.stdout.write(JSON.stringify(candidate)+'\n');
}
