import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
test('exact source marker is atomic, preserves all existing domains and increments only on real reference INSERT',async()=>{
 const db=new PGlite();await db.exec(`create schema portal_private;create role anon;create role authenticated;create role service_role;
 create table public.rona_admin_operations_invalidation_v1(domain text primary key,version bigint not null,updated_at timestamptz not null,constraint rona_admin_operations_invalidation_v1_domain_check check(domain in ('OPERATIONS','DEALS','DOCUMENTS','FINANCE','RAIL','REGISTRY','PRICES','PRICE_PUBLICATIONS','PRICE_PUBLICATION_ASSETS','AGENT_CP')));
 insert into public.rona_admin_operations_invalidation_v1 values('AGENT_CP',50,now()),('PRICE_PUBLICATIONS',60,now());
 create table portal_private.lpg_market_reference_publications_v1(publication_revision bigint primary key);`);
 await db.exec(await readFile(new URL('../supabase/migrations/20270101015500_lpg_reference_event_marker_v1.sql',import.meta.url),'utf8'));
 const rows=async()=>Object.fromEntries((await db.query('select domain,version::int v from public.rona_admin_operations_invalidation_v1')).rows.map(x=>[x.domain,x.v]));
 assert.deepEqual(await rows(),{AGENT_CP:50,PRICE_PUBLICATIONS:60,LPG_REFERENCE_PUBLICATIONS:1});
 await db.exec('insert into portal_private.lpg_market_reference_publications_v1 values(1)');assert.equal((await rows()).LPG_REFERENCE_PUBLICATIONS,2);
 await db.exec('insert into portal_private.lpg_market_reference_publications_v1 values(1) on conflict do nothing');assert.equal((await rows()).LPG_REFERENCE_PUBLICATIONS,2);
 await db.exec("delete from public.rona_admin_operations_invalidation_v1 where domain='LPG_REFERENCE_PUBLICATIONS'");
 await assert.rejects(db.exec('insert into portal_private.lpg_market_reference_publications_v1 values(2)'),/LPG_REFERENCE_EVENT_NOT_READY/);
 assert.equal((await db.query('select count(*)::int n from portal_private.lpg_market_reference_publications_v1')).rows[0].n,1);
 assert.equal((await rows()).AGENT_CP,50);assert.equal((await rows()).PRICE_PUBLICATIONS,60);await db.close();
});
test('LPG event transport is opt-in and accepts each new real technical marker exactly once, not arbitrary event domains',async()=>{
 const {makePriceMonitorEvents}=await import('../portal-src/ecosystem-v2/assets/price-monitor-events.js');
 await import('../portal-src/ecosystem-v2/assets/published-price-view.js');
 for(const create of [makePriceMonitorEvents,globalThis.RONA_PUBLISHED_PRICES.publicationEvents])for(const enabled of [false,true]){
  let ws,visible=true;const observed=[],controller=create({lpgReference:enabled,socketFactory:()=>ws={readyState:1,sent:[],send(s){this.sent.push(JSON.parse(s));},close(){}},isVisible:()=>visible,joined:()=>{},changed:(d,v)=>observed.push([d,v]),later:()=>1,cancel:()=>{},interval:()=>1,clearEvery:()=>{}});
  controller.connect();ws.onopen();const join=ws.sent[0];assert.equal(join.payload.config.postgres_changes.filter(x=>x.filter==='domain=eq.LPG_REFERENCE_PUBLICATIONS').length,enabled?1:0);
  ws.onmessage({data:JSON.stringify({topic:join.topic,event:'phx_reply',ref:join.ref,payload:{status:'ok'}})});
  const emit=(domain,version)=>ws.onmessage({data:JSON.stringify({topic:join.topic,event:'postgres_changes',payload:{data:{record:{domain,version}}}})});
  emit('LPG_REFERENCE_PUBLICATIONS',2);emit('LPG_REFERENCE_PUBLICATIONS',2);emit('LPG_REFERENCE_PUBLICATIONS',1);emit('INVENTED',999);visible=false;emit('LPG_REFERENCE_PUBLICATIONS',3);
  assert.deepEqual(observed,enabled?[['LPG_REFERENCE_PUBLICATIONS',2]]:[]);controller.stop();
 }
});

// Exercise the exact V2 replacement through the existing CI marker suite.
import "./lpg-reference-derived-publication-v2.test.mjs";
