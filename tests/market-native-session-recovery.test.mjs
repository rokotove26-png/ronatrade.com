import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs/promises';
import {onRequest as canonical} from '../functions/portal/api/[[path]].js';
import {nativeMarketFixtureV2} from './fixtures/market-terminal-synthetic-v1.mjs';
await import('../portal-src/ecosystem-v2/assets/market-native-view-v1.js');
const N=globalThis.RONA_MARKET_NATIVE_VIEW;
const source=await fs.readFile(new URL('../portal-src/ecosystem-v2/assets/market-terminal-v1.js',import.meta.url),'utf8');

function fixture(role,{preview=false}={}){
 let now=Date.parse('2026-12-30T12:00:00Z'),context={client_id:'QA-A',contract_id:'QA-1'},renders=[],timers=new Map(),seq=0,monitor=false,marketReads=0,meReads=0,refreshes=0,cooperationReads=0;
 let refreshedRole=preview?'ADMIN':role.toUpperCase(),refreshAllowed=true,cooperationAllowed=true,marketOverride=null,holdMe=null,invalidOld=false,sessionExpiry=null;
 const jar={rona_portal_at:'old.qa.jwt',rona_portal_rt:'qa-refresh-old'};
 const listeners=new Map(),style={};const L={dataset:{},childNodes:[],removeAttribute(n){delete this.dataset.marketTerminalStack;},hasAttribute(){return !!this.dataset.marketTerminalStack;},querySelector(){return {};},append(el){el.isConnected=true;}};
 const R={dataset:{},contains:()=>false,matches:()=>false,addEventListener(){},removeAttribute(){},querySelector:()=>monitor?{}:null};
 const D={body:{dataset:{role,lens:'prices',cooperation:'active'},classList:{contains:()=>false}},getElementById:id=>id==='L'?L:R,visibilityState:'visible',activeElement:null,createElement:()=>({style,append(){}}),addEventListener:(name,cb)=>listeners.set(name,cb)};
 const view={normalize:N.normalize,render(_r,data,{message}){monitor=true;renders.push({data,message});},unmount(){monitor=false;},updateGoldFreshness:()=>null};
 const win={RONA_MARKET_NATIVE_VIEW:view,RONA_CLIENT_CONTEXT:{getCurrentContext:()=>context},RONA_COOPERATION:{check:async()=>{cooperationReads++;return cooperationAllowed;}},matchMedia:()=>({matches:true,addEventListener(){}}),addEventListener:(name,cb)=>listeners.set(name,cb)};
 const location={search:preview?'?impSession=00000000-0000-4000-8000-000000000001':''};
 const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
 // Actual canonical gateway performs cookie rotation. Only its Auth/Edge
 // upstream is simulated; no real endpoints, credential or clock mutation.
 const oldFetch=globalThis.fetch;
 globalThis.fetch=async (url,init)=>{
  const u=String(url);
  if(u.includes('/auth/v1/token?grant_type=refresh_token')){
   refreshes++;assert.equal(JSON.parse(init.body).refresh_token,'qa-refresh-old');
   return refreshAllowed?json({access_token:'new.qa.jwt',refresh_token:'qa-refresh-new',expires_in:3600}):json({},401);
  }
  assert.match(u,/\/v1\/me$/);
  if(holdMe)await holdMe;
  if(init.headers.get('authorization')!=='Bearer new.qa.jwt')return json({ok:false},401);
  return json({ok:true,user:{roles:[refreshedRole],portal_user_id:'00000000-0000-4000-8000-000000000002'},session:{id:'00000000-0000-4000-8000-000000000003',state:'ACTIVE',expires_at:sessionExpiry}});
 };
 const env={window:win,document:D,location,URLSearchParams,AbortController,Date:{now:()=>now,parse:Date.parse},queueMicrotask,MutationObserver:class{observe(){}},getComputedStyle:()=>style,setTimeout:(fn,delay)=>{timers.set(++seq,{fn,delay});return seq;},clearTimeout:id=>timers.delete(id),fetch:async(path,init)=>{
  assert.equal(init.credentials,'same-origin');assert.equal(init.cache,'no-store');
  if(path==='/portal/market-native-v1'){
   marketReads++;
   if(marketOverride!==null)return json({code:marketOverride===401?'PORTAL_ACCESS_DENIED':'REFERENCE_UNAVAILABLE'},marketOverride);
   return jar.rona_portal_at&&!(invalidOld&&jar.rona_portal_at==='old.qa.jwt')?json(nativeMarketFixtureV2(new Date(now))):json({code:'PORTAL_ACCESS_DENIED'},401);
  }
  assert.equal(path,'/portal/api/v1/me');meReads++;
  const headers=new Headers(init.headers);headers.set('cookie',Object.entries(jar).map(([k,v])=>k+'='+v).join('; '));
  const r=await canonical({request:new Request('https://example.test'+path,{method:init.method,headers,signal:init.signal})});
  if(init.signal.aborted)throw new DOMException('Aborted','AbortError');
  for(const cookie of r.headers.getSetCookie()){const [pair]=cookie.split(';'),i=pair.indexOf('='),name=pair.slice(0,i),value=pair.slice(i+1);if(value)jar[name]=value;else delete jar[name];}
  return r;
 }};
 const flush=async()=>{for(let i=0;i<8;i++)await new Promise(setImmediate);};
 const tick=async(delay)=>{const entry=[...timers].find(([,x])=>x.delay===delay);assert.ok(entry,'timer '+delay);timers.delete(entry[0]);now+=delay;entry[1].fn();await flush();};
 return {jar,renders,D,location,listeners,flush,tick,hasTimer:delay=>[...timers.values()].some(t=>t.delay===delay),counts:()=>({marketReads,meReads,refreshes,cooperationReads}),start:async()=>{vm.runInNewContext(source,env);await flush();},close:()=>{globalThis.fetch=oldFetch;},expire:()=>delete jar.rona_portal_at,expireJwt:()=>{invalidOld=true;},setRole:v=>refreshedRole=v,setExpiry:v=>sessionExpiry=v,setRefresh:v=>refreshAllowed=v,setCooperation:v=>cooperationAllowed=v,setMarket:v=>marketOverride=v,setHold:v=>holdMe=v,changeContext:()=>{context={client_id:'QA-B',contract_id:'QA-2'};listeners.get('rona:client-context-changed')();}};
}
test('visible unchanged Admin, Client, Agent and scoped previews recover one valid expired access cookie through canonical session and revalidate exact scope',async()=>{
 for(const [role,preview] of [['admin',false],['client',false],['agent',false],['client',true],['agent',true]]){
  const f=fixture(role,{preview});try{
   await f.start();assert.ok(f.renders.at(-1).data);if(preview)f.expireJwt();else f.expire();await f.tick(60000);
   assert.ok(f.renders.at(-1).data,role);assert.equal(f.jar.rona_portal_at,'new.qa.jwt');assert.equal(f.jar.rona_portal_rt,'qa-refresh-new');
   assert.deepEqual(f.counts(),{marketReads:3,meReads:1,refreshes:1,cooperationReads:role==='admin'?0:1});
   assert.ok(f.renders.some(x=>x.data===null&&/Сессия истекла/.test(x.message)),'old unauthorized snapshot cleared during proof');
   await f.tick(60000);assert.ok(f.renders.at(-1).data);assert.equal(f.counts().meReads,1);
  }finally{f.close();}
 }
});
test('revoked or denied recovery never retries automatically, 403 and unavailable authority never request renewal',async()=>{
 for(const mode of ['revoked','role','expiredSession','cooperation','repeat401','403','503']){
  const f=fixture('client');try{
   await f.start();f.expire();
   if(mode==='revoked')f.setRefresh(false);
   if(mode==='role')f.setRole('AGENT');if(mode==='expiredSession')f.setExpiry('2026-01-01T00:00:00Z');
   if(mode==='cooperation')f.setCooperation(false);
   if(mode==='repeat401')f.setMarket(401);
   if(mode==='403')f.setMarket(403);
   if(mode==='503')f.setMarket(503);
   await f.tick(60000);assert.equal(f.renders.at(-1).data,null,mode);
   const count=f.counts();assert.equal(count.meReads,['403','503'].includes(mode)?0:1);
   if(mode==='revoked')assert.equal(f.jar.rona_portal_rt,undefined);
   // Terminal denial must not poll or accept a later global Market 200
   // under a different role. A real 503 remains a bounded normal retry.
   if(mode==='503'){
    f.setMarket(401);await f.tick(120000);assert.equal(f.counts().meReads,1);
   }else{
    f.setMarket(null);assert.equal(f.hasTimer(120000),false,mode);
    f.listeners.get('visibilitychange')();await f.flush();
    assert.equal(f.counts().marketReads,count.marketReads,mode);assert.equal(f.renders.at(-1).data,null,mode);
    // Even explicit navigation must not accept global Market 200 after
    // wrong-role renewal. It must prove the current exact role again.
    if(mode==='role'){
     f.D.body.dataset.lens='home';f.listeners.get('visibilitychange')();await f.flush();
     f.D.body.dataset.lens='prices';f.listeners.get('visibilitychange')();await f.flush();
     assert.equal(f.counts().marketReads,count.marketReads);
     assert.equal(f.renders.at(-1).data,null);
    }
    // Normal navigation/reentry can prove same-role authority after actual login.
    f.D.body.dataset.lens='home';f.listeners.get('visibilitychange')();await f.flush();
    f.jar.rona_portal_at='new.qa.jwt';f.jar.rona_portal_rt='qa-refresh-new';f.setRole('CLIENT');f.setExpiry(null);f.setCooperation(true);
    f.D.body.dataset.lens='prices';f.listeners.get('visibilitychange')();await f.flush();
    assert.ok(f.renders.at(-1).data,mode);
   }
  }finally{f.close();}
 }
});
test('scope changes during authority renewal cannot restore old data or trigger a same-flight market retry',async()=>{
 const f=fixture('client');try{
  await f.start();f.expire();let release;f.setHold(new Promise(r=>release=r));
  const pending=f.tick(60000);await pending;
  assert.equal(f.renders.at(-1).data,null);
  // Mark the current lens unavailable before the delayed /me response.
  f.D.body.dataset.cooperation='pending';f.changeContext();await f.flush();
  release();await f.flush();assert.equal(f.renders.at(-1).data,null);
  assert.equal(f.counts().marketReads,2);assert.equal(f.counts().cooperationReads,0);
 }finally{f.close();}
});

test('hidden interrupted renewal reproves only when visible; successful same scope resumes, denial or changed scope stays blank',async()=>{
 for(const mode of ['VALID','REVOKED','WRONG_SCOPE']){
  const f=fixture('client');try{
   await f.start();f.expire();let release;f.setHold(new Promise(r=>release=r));
   await f.tick(60000);assert.equal(f.renders.at(-1).data,null);
   assert.equal(f.counts().meReads,1);
   f.D.visibilityState='hidden';f.listeners.get('visibilitychange')();await f.flush();
   f.setHold(null);
   if(mode==='REVOKED')f.setRefresh(false);
   if(mode==='WRONG_SCOPE'){f.changeContext();f.setCooperation(false);}
   f.D.visibilityState='visible';f.listeners.get('visibilitychange')();await f.flush();
   release();await f.flush();
   assert.equal(f.counts().meReads,2,mode);
   if(mode==='VALID'){
    assert.ok(f.renders.at(-1).data);assert.equal(f.counts().marketReads,3);
    await f.tick(60000);assert.equal(f.counts().meReads,2);
   }else{
    assert.equal(f.renders.at(-1).data,null);assert.equal(f.counts().marketReads,2);
    assert.equal(f.hasTimer(120000),false);
   }
  }finally{f.close();}
 }
});
