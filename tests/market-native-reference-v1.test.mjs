import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {DOMAIN_SYMBOLS,SYMBOLS,instrumentMeta,validateGroup,publicProjection} from '../functions/portal/market-native-contract-v1.mjs';
import {createNativeMarketHandler,normalizeGoldHistory} from '../functions/portal/market-native-v1.js';

const NOW=Date.parse('2026-03-10T12:05:00Z');
const group=(d,shift=0)=>({schema:'RONA_MARKET_NATIVE_GROUP_V1',releaseStatus:'APPROVED_EXTERNAL_REFERENCE',domain:d,retrievedAt:'2026-03-10T12:05:00Z',instruments:DOMAIN_SYMBOLS[d].map(symbol=>{
 const gold=d==='GOLD',history=gold?[{asOf:'2026-03-10T11:55:00Z',value:100+shift},{asOf:'2026-03-10T12:00:00Z',value:101+shift}]:[{asOf:'2026-03-06',value:100+shift},{asOf:'2026-03-09',value:101+shift}];
 return {...instrumentMeta(symbol),state:gold?'FRESH_SPOT':d==='ENERGY'?'DAILY_CLOSE':'DAILY_REFERENCE',value:101+shift,asOf:gold?'2026-03-10T12:05:00Z':'2026-03-09',publishedOn:d==='ENERGY'?'2026-03-10':null,sourceUpdatedOn:null,history,change:gold?null:{percent:((101+shift)/(100+shift)-1)*100,previousAsOf:history[0].asOf,basis:d==='ENERGY'?'PREVIOUS_OBSERVATION':'PREVIOUS_OFFICIAL_REFERENCE'}};
})});
const invalid=(g,f)=>{const copy=structuredClone(g);f(copy);return copy;};
test('fixed source order, no unapproved payload, private field, synthetic history or fabricated changes',()=>{
 for(const d of Object.keys(DOMAIN_SYMBOLS))assert.ok(validateGroup(group(d)));
 const g=group('ENERGY');const live=invalid(group('FX'),x=>x.releaseStatus='DIRECT_OFFICIAL_SOURCE_READ');assert.equal(validateGroup(live),false);assert.equal(validateGroup(live,{directOfficialRead:true}),true);
 for(const bad of [
 invalid(g,x=>x.releaseStatus='REVIEW_ONLY_NOT_PUBLISHED'),
 invalid(g,x=>x.instruments[0].sourceUrl='https://unverified.test/'),
 invalid(g,x=>x.instruments[0].procurement=123),
 invalid(g,x=>x.instruments[0].history.push(x.instruments[0].history[1])),
 invalid(g,x=>x.instruments[0].change.percent=9),
 invalid(g,x=>x.instruments[0].value=45),
 invalid(g,x=>x.instruments[0].publishedOn=null),
 ])assert.equal(validateGroup(bad),false);
 const p=publicProjection([g,group('FX'),group('GOLD')],NOW);
 assert.deepEqual(p.instruments.map(x=>x.symbol),SYMBOLS);
 assert.equal(p.instruments[0].state,'FRESH_SPOT');
 assert.equal(publicProjection([group('GOLD')],NOW+121000).instruments[0].state,'STALE');
 assert.equal(publicProjection([group('GOLD')],NOW+8*86400000).instruments[0].state,'UNAVAILABLE');
});
test('private SQL validates exact payload and authorization, replay/stale fail closed; no source seeds',async()=>{
 const db=new PGlite();await db.exec(`create schema portal_private;create role anon;create role authenticated;create role service_role;
 create function portal_private.formula_price_draft_owner_v1(uuid,uuid,uuid) returns boolean language sql as $$select $1 = '00000000-0000-0000-0000-000000000001'::uuid$$;`);
 await db.exec(await readFile(new URL('../supabase/migrations/20270101014000_market_native_public_reference_v1.sql',import.meta.url),'utf8'));
 const sqlValid=async g=>(await db.query('select portal_private.market_native_group_valid_v1($1::jsonb) v',[JSON.stringify(g)])).rows[0].v;
 const read=async()=> (await db.query('select portal_private.market_native_reference_current_v1() g')).rows[0].g;
 assert.deepEqual(await read(),[]);
 for(const d of Object.keys(DOMAIN_SYMBOLS))assert.equal(await sqlValid(group(d)),true,d);
 const g=group('ENERGY');
 for(const bad of [invalid(g,x=>x.releaseStatus='REVIEW_ONLY_NOT_PUBLISHED'),invalid(g,x=>x.instruments[0].sourceUrl='https://unverified.test'),invalid(g,x=>x.instruments[0].private=1),invalid(g,x=>x.instruments[0].change.percent=999)])assert.equal(await sqlValid(bad),false);
 const actor='00000000-0000-0000-0000-000000000001',other='00000000-0000-0000-0000-000000000002',sha='a'.repeat(64);
 const hash=async j=>(await db.query("select encode(sha256(convert_to(($1::jsonb)::text,'UTF8')),'hex') h",[JSON.stringify(j)])).rows[0].h;
 const publish=async(j,who=actor,confirmation='APPROVE_EXTERNAL_REFERENCE_ONLY')=>db.query('select portal_private.market_native_publish_v1($1,$2,$3,$4::jsonb,$5,$6,$7) n',[who,actor,actor,JSON.stringify(j),await hash(j),sha,confirmation]);
 await assert.rejects(publish(g,other),/OWNER_REQUIRED/);await assert.rejects(publish(g,actor,'REVIEW_ONLY'),/REFERENCE_APPROVAL_INVALID/);
 const n=(await publish(g)).rows[0].n;assert.equal((await publish(g)).rows[0].n,n);assert.deepEqual(await read(),[g]);
 const newer=invalid(g,x=>x.retrievedAt='2026-03-11T00:00:00Z');await publish(newer);
 await assert.rejects(publish(g),/REFERENCE_STALE|REFERENCE_SUPERSEDED/);
 await db.exec('set role anon');await assert.rejects(db.query('select portal_private.market_native_reference_current_v1()'),/permission denied/);await db.exec('reset role');await db.close();
});
test('native read route checks canonical authority first; never sends portal credentials to providers',async()=>{
 const calls=[];const referenceRequester=async()=>new Response(JSON.stringify({ok:true,authority:'RONA_MARKET_NATIVE_REFERENCE_V1',groups:[group('ENERGY'),group('GOLD')]}));
 const fetcher=async(url,init)=>{calls.push(url);assert.equal(init.headers.has('cookie'),false);assert.equal(init.headers.has('authorization'),false);assert.equal(init.redirect,'manual');throw Error('offline');};
 const handler=createNativeMarketHandler({referenceRequester,fetcher,now:()=>NOW});
 const req=(headers={},method='GET',path='')=>new Request('https://example.test/portal/market-native-v1'+path,{method,headers});
 assert.equal((await handler(req())).status,401);assert.equal((await handler(req({'origin':'https://other.test','cookie':'rona_portal_at=a.b.c'}))).status,403);assert.equal(calls.length,0);
 const forbidden=createNativeMarketHandler({referenceRequester:async()=>new Response('',{status:403}),fetcher,now:()=>NOW});
 assert.equal((await forbidden(req({cookie:'rona_portal_at=a.b.c'}))).status,403);assert.equal(calls.length,0);
 const r=await handler(req({cookie:'rona_portal_at=a.b.c'}));assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.equal(calls.length,2);
 const p=await r.json();assert.equal(p.instruments[0].value,101);assert.equal(p.instruments[1].source,'EIA_OFFICIAL');assert.equal(p.instruments.find(x=>x.symbol==='USD/RUB').state,'UNAVAILABLE');assert.equal(p.instruments.length,SYMBOLS.length);
});
test('documented XAUS sampler objects are sampled history, do not append an unrelated current spot',async()=>{
 const raw={symbol:'xau',unit:'USD/troy_oz',interval_seconds:300,count:5,data_state:{status:'stale',source:'sampler'},points:Array.from({length:5},(_,i)=>({t:NOW/1000-3600+i*300,p:100+i}))};
 assert.equal(normalizeGoldHistory(raw,NOW).length,5);
 assert.equal(normalizeGoldHistory({...raw,points:[...raw.points].reverse()},NOW).length,0);
 const fx={source:'xaus.com',xau:{currency:'USD',unit:'troy_oz',price:125},spot_usd_oz:125,data_state:{as_of:new Date(NOW).toISOString(),status:'fresh',source:'upstream',age_seconds:0}};
 const handler=createNativeMarketHandler({referenceRequester:async()=>new Response(JSON.stringify({ok:true,authority:'RONA_MARKET_NATIVE_REFERENCE_V1',groups:[]})),fetcher:async(url)=>new Response(JSON.stringify(url.includes('intraday')?raw:fx)),now:()=>NOW});
 const r=await handler(new Request('https://example.test/portal/market-native-v1',{headers:{cookie:'rona_portal_at=a.b.c'}}));const gold=(await r.json()).instruments[0];
 assert.equal(gold.value,125);assert.equal(gold.history.length,5);assert.equal(gold.history.at(-1).value,104);assert.equal(gold.change,null);assert.equal(gold.state,'FRESH_SPOT');
});
test('CBU reference uses same-date nominal conversion, Tashkent calendar and no fictitious prior points',async()=>{
 const raw=['USD','RUB','EUR','KZT','KGS','TJS','TMT','BYN','AED','CNY'].map((Ccy,i)=>({Ccy,Nominal:'10',Rate:String(1000+i*10),Date:'10.03.2026'}));
 const handler=createNativeMarketHandler({referenceRequester:async()=>new Response(JSON.stringify({ok:true,authority:'RONA_MARKET_NATIVE_REFERENCE_V1',groups:[group('FX')]})),fetcher:async(url)=>{if(url.includes('cbu.uz'))return new Response(JSON.stringify(raw));throw Error('offline');},now:()=>NOW});
 const resp=await handler(new Request('https://example.test/portal/market-native-v1',{headers:{cookie:'rona_portal_at=a.b.c'}}));const rows=(await resp.json()).instruments;
 const usd=rows.find(x=>x.symbol==='USD/RUB'),rub=rows.find(x=>x.symbol==='RUB/USD');
 assert.equal(usd.asOf,'2026-03-10');assert.equal(usd.value,100/101);assert.equal(rub.value,101/100);assert.equal(usd.history.length,3);assert.equal(usd.change.previousAsOf,'2026-03-09');
});
test('private preparation does not approve or publish input; exact hash and explicit review artifact',async()=>{
 const {prepareReviewCandidate}=await import('../scripts/prepare-market-native-reference-v1.mjs');
 const {createHash}=await import('node:crypto'),bytes=Buffer.from(JSON.stringify({schema:'RONA_MARKET_NATIVE_ENERGY_REVIEW_V1',release_status:'ALREADY_PUBLISHED'}));
 const sha=createHash('sha256').update(bytes).digest('hex');
 assert.throws(()=>prepareReviewCandidate(bytes,sha,new Date(NOW).toISOString()),/REVIEW_SOURCE_VALIDATION/);
 assert.throws(()=>prepareReviewCandidate(bytes,'0'.repeat(64),new Date(NOW).toISOString()),/REVIEW_SOURCE_VALIDATION/);
});
test('trusted postgres worker requires explicit scoped approval, truthful actor, proof dedup and revocation without owner impersonation',async()=>{
 const db=new PGlite();await db.exec(`create schema portal_private;create role anon;create role authenticated;create role service_role;
 create function portal_private.formula_price_draft_owner_v1(uuid,uuid,uuid) returns boolean language sql as $$select false$$;`);
 for(const f of ['20270101014000_market_native_public_reference_v1.sql','20270101015000_market_native_public_worker_v1.sql'])await db.exec(await readFile(new URL('../supabase/migrations/'+f,import.meta.url),'utf8'));
 const approval='a'.repeat(64),proof='b'.repeat(64),scope='RONA_PUBLIC_MARKET_EIA_CBU_XAUS_V1',g=group('ENERGY');
 const sha=async j=>(await db.query("select encode(sha256(convert_to(($1::jsonb)::text,'UTF8')),'hex') h",[JSON.stringify(j)])).rows[0].h;
 const publish=async(j,review=proof)=>db.query('select portal_private.market_native_worker_publish_v1($1::jsonb,$2,$3,$4,$5) n',[JSON.stringify(j),await sha(j),review,approval,'PUBLISH_VALIDATED_OFFICIAL_PUBLIC_MARKET_REFERENCE_ONLY']);
 await assert.rejects(publish(g),/WORKER_APPROVAL_REQUIRED/);
 await assert.rejects(db.query('select portal_private.market_native_worker_authorize_v1($1,$2,$3)',[approval,'RONA_BUSINESS','REGISTER_EXPLICIT_OWNER_PUBLIC_SOURCE_APPROVAL_ONLY']),/WORKER_APPROVAL_INVALID/);
 await db.query('select portal_private.market_native_worker_authorize_v1($1,$2,$3)',[approval,scope,'REGISTER_EXPLICIT_OWNER_PUBLIC_SOURCE_APPROVAL_ONLY']);
 const n=(await publish(g)).rows[0].n;
 const later=invalid(g,x=>x.retrievedAt='2026-03-11T00:00:00Z');assert.equal((await publish(later)).rows[0].n,n);assert.equal((await publish(later,'e'.repeat(64))).rows[0].n,n);
 const changed=group('ENERGY',1);await assert.rejects(publish(changed),/REFERENCE_PROOF_REUSE/);
 await assert.rejects(publish(invalid(g,x=>x.releaseStatus='REVIEW_ONLY_NOT_PUBLISHED'),'c'.repeat(64)),/REFERENCE_APPROVAL_INVALID/);
 const row=(await db.query('select publication_mode,actor_user,actor_auth,actor_session,db_actor,worker_approval_sha from portal_private.market_native_publications_v1')).rows[0];
 assert.deepEqual(row,{publication_mode:'POSTGRES_PUBLIC_SOURCE_WORKER',actor_user:null,actor_auth:null,actor_session:null,db_actor:'postgres',worker_approval_sha:approval});
 await db.exec('set role service_role');await assert.rejects(db.query('select portal_private.market_native_worker_authorize_v1($1,$2,$3)',[approval,scope,'REGISTER_EXPLICIT_OWNER_PUBLIC_SOURCE_APPROVAL_ONLY']),/permission denied|TRUSTED_POSTGRES_OPERATOR_REQUIRED/);await db.exec('reset role');
 await db.query('select portal_private.market_native_worker_revoke_v1($1,$2)',[approval,'REVOKE_PUBLIC_SOURCE_WORKER_APPROVAL']);await assert.rejects(publish(group('ENERGY',1),'d'.repeat(64)),/WORKER_APPROVAL_REQUIRED/);
 await assert.rejects(db.query('select portal_private.market_native_worker_authorize_v1($1,$2,$3)',[approval,scope,'REGISTER_EXPLICIT_OWNER_PUBLIC_SOURCE_APPROVAL_ONLY']),/WORKER_APPROVAL_REVOKED/);
 // Existing owner function never accepts Worker policy as an owner session.
 const uid='00000000-0000-0000-0000-000000000001';await assert.rejects(db.query('select portal_private.market_native_publish_v1($1,$1,$1,$2::jsonb,$3,$4,$5)',[uid,JSON.stringify(g),await sha(g),proof,'APPROVE_EXTERNAL_REFERENCE_ONLY']),/OWNER_REQUIRED/);await db.close();
});
