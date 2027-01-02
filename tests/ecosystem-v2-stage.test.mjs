import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const dir='dist/assets/portal-ecosystem-v2';
const src='portal-src/ecosystem-v2';
const manifest=JSON.parse(fs.readFileSync(src+'/visual-assets.sha256.json','utf8'));
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
test('exact canonical visual assets and protected role shells',()=>{
 const approvedConsigneeDictionaries={
  'monitoring-native-v1/mon-lang-admin.js':['81b18a71a9e5894b061aff9cfdd8f79b71ca9c63d7f8f1891d2c168677a544bc','a5b67bb59ac3731411fde62883186cd20667a87d1626af2431080a1376c06701'],
  'monitoring-native-v1/mon-lang-client.js':['df013f51e73841849a04597ea96c76b27d351095f322a8d6943dc9b093dda9db','473665272bf9077d22e5c92a584d37972c4f3f9b357aab787b7301be6cfadeaa'],
 };
 for(const [name,hash] of Object.entries(manifest.source))if(!name.startsWith('lang/')){
  const exception=approvedConsigneeDictionaries[name];if(exception){assert.equal(hash,exception[0],name+' immutable original');assert.equal(manifest.published_dictionary[name],exception[1],name+' exact owner-approved consignee labels');}
  assert.equal(sha(dir+'/'+name),exception?exception[1]:hash,name);
 }
 for(const role of ['admin','client','agent']){
 const h=fs.readFileSync('dist/portal/'+role+'.html','utf8');
 assert.match(h,/data-rona-visual-canon="ecosystem-v2"/);
 assert.match(h,new RegExp('data-role="'+role+'"'));
 assert.doesNotMatch(h,/demo\.js|class="demo"|portal-canon-v4|portal-runtime/);
 if(role==='admin')assert.match(h,/ecosystem-stage\.js/);else{assert.match(h,new RegExp(role+'-canonical-live\\.js'));assert.doesNotMatch(h,/ecosystem-stage\.js/);assert.match(h,/canonical-top-navigation\.js/);if(role==='client')assert.match(h,/<\/main>\s*<button class="key firm"[^>]+data-go="firms"/);}
 }
});
test('stage cannot issue business mutations or simulated business state',()=>{
 const js=fs.readFileSync(dir+'/ecosystem-stage.js','utf8');
 assert.doesNotMatch(js,/\/portal\/api\/|\/portal\/owner-api|DEMO-|localStorage\.setItem/);
 assert.match(js,/\/portal\/auth\/logout/);
 assert.match(js,/window\.RONA_ROUTE=\(\)=>false/);
 for(const name of fs.readdirSync(dir))assert.doesNotMatch(name,/demo|^app\.js$|^client\.js$|^agent\.js$/);
 const route=fs.readFileSync('functions/portal/[[path]].js','utf8');
 const gate=route.slice(route.indexOf('async function serveStaticProtected'));
 assert.ok(gate.indexOf('if(!normalAllowed&&!impersonation?.data)')<gate.indexOf('ecosystemSource'));
 assert.ok(gate.indexOf('requireRealClientContext')<gate.indexOf('ecosystemSource'));
});
test('admin company register and draft creation stay behind server authority',()=>{
 const js=fs.readFileSync(dir+'/admin-clients.js','utf8');
 assert.match(js,/\/companies\/register/);assert.match(js,/\/companies\/draft/);
 assert.doesNotMatch(js,/localStorage|DEMO-|service_role|supabase\.co/);
 assert.match(fs.readFileSync('dist/portal/admin.html','utf8'),/admin-clients\.js/);
 for(const role of ['client','agent'])assert.doesNotMatch(fs.readFileSync('dist/portal/'+role+'.html','utf8'),/admin-clients\.js/);
 const worker=fs.readFileSync('supabase/functions/rona-admin-client-authority/index.ts','utf8');
 assert.match(worker,/await adminContext\(req\)/);
 const draft=worker.slice(worker.indexOf('async function createDraftCompany'),worker.indexOf('Deno.serve(async req'));
 assert.match(draft,/lock table portal_private\.clients/);
 assert.match(draft,/duplicate:true/);
 assert.match(draft,/'DRAFT','DRAFT'/);
 assert.doesNotMatch(draft,/insert into portal_private\.(contracts|portal_users|client_user_bindings)|createUser/);
});

test('all three emitted role HTML market-terminal and role runtime URLs stamp the exact shipped bytes',()=>{
 for(const role of ['admin','client','agent']){
  const source=fs.readFileSync(src+'/'+role+'.html','utf8'),built=fs.readFileSync('dist/portal/'+role+'.html','utf8');
  for(const name of ['market-terminal-v1.js','market-terminal-v1.css','market-native-view-v1.js','market-native-view-v1.css','role-prices-design-v1.js','role-prices-design-v1.css',role==='admin'?'ecosystem-stage.js':role+'-canonical-live.js']){
   const prefix='/assets/portal-ecosystem-v2/'+name+'?v=',expected=sha(dir+'/'+name).slice(0,16);
   assert.equal(sha(dir+'/'+name),sha(src+'/assets/'+name));
   for(const html of [source,built]){assert.equal(html.split(prefix).length,2);assert.ok(html.includes(prefix+expected+'"'),role+' '+name);}
  }
 }
});

test('shared passport/proposal viewer imports match exact shipped bytes in Client and Agent',()=>{
 const expected=sha(dir+'/published-price-passport.js').slice(0,16);
 for(const role of ['client','agent']){
  const js=fs.readFileSync(dir+'/'+role+'-canonical-live.js','utf8');
  const imports=[...js.matchAll(/published-price-passport[.]js[?]v=([a-f0-9]+)/g)];
  assert.ok(imports.length);assert.ok(imports.every(x=>x[1]===expected));
 }
});

test('retired inactivity overlay and art are absent from every canonical role shell and emitted runtime',()=>{
 for(const role of ['admin','client','agent']){
  const html=fs.readFileSync('dist/portal/'+role+'.html','utf8');assert.doesNotMatch(html,/rona-idle/);
 }
 for(const name of ['rona-idle-logo.js','rona-idle.js']){
  assert.equal(fs.existsSync(dir+'/'+name),false);assert.equal(fs.existsSync(src+'/assets/'+name),false);
 }
 for(const name of ['ecosystem-stage.js','admin-clients.js','client-canonical-live.js','agent-canonical-live.js','rona-signals.js','admin-client-glass.css']){
  assert.doesNotMatch(fs.readFileSync(dir+'/'+name,'utf8'),/RONA_IDLE|ronaIdle|rona-idle/);
 }
 // Retiring a visual layer must not alter login or authority controls.
 const loginRoute=fs.readFileSync('functions/portal/[[path]].js','utf8');
 assert.doesNotMatch(loginRoute.slice(loginRoute.indexOf('function loginPage('),loginRoute.indexOf('function loginPage(')+12000),/rona-idle/);
});

test('all cabinet sections have explicit real-source or dormant event registration; scoped baseline never invents a badge',async()=>{
 const {runInNewContext}=await import('node:vm');const ctx={module:{exports:{}}};runInNewContext(fs.readFileSync(dir+'/section-event-contract.js','utf8'),ctx);const {routes,create,fingerprint}=ctx.module.exports;
 for(const role of ['admin','client','agent']){
  const s={window:{},RONA_LANG:{lang:'ru'},_t:x=>x};runInNewContext(fs.readFileSync(src+'/assets/'+role+'-sections.js','utf8'),s);
  const nav=Array.from(s.window.RONA_ECOSYSTEM_SECTIONS.NAV,x=>x[0]);if(role==='agent')nav.push('me');nav.push('mon');assert.deepEqual(Object.keys(routes[role]).sort(),nav.sort(),role+' must register every current/future nav section, including dormant');
  const html=fs.readFileSync('dist/portal/'+role+'.html','utf8');for(const n of ['section-event-contract.js','section-event-contract.css'])assert.ok(html.includes('/assets/portal-ecosystem-v2/'+n+'?v='+sha(dir+'/'+n).slice(0,16)));
 }
 const events=create('client');assert.equal(events.observe('OPERATIONS','A','1'),false);assert.equal(events.observe('PRICE_PUBLICATIONS','A','1'),false);assert.deepEqual(Array.from(events.pending()),[]);assert.equal(events.observe('PRICE_PUBLICATIONS','A','1'),false);assert.equal(events.observe('PRICE_PUBLICATIONS','A','2'),true);assert.deepEqual(Array.from(events.pending()),['prices']);
 events.viewed('apps');assert.deepEqual(Array.from(events.pending()),['prices']);events.viewed('prices');assert.deepEqual(Array.from(events.pending()),[]);assert.equal(events.observe('PRICE_PUBLICATIONS','A','2'),false);assert.equal(events.observe('PRICE_PUBLICATIONS','B','9'),false);assert.deepEqual(Array.from(events.pending()),[]);events.observe('PRICE_PUBLICATIONS','B','10');events.clear('PRICE_PUBLICATIONS');assert.deepEqual(Array.from(events.pending()),[]);
 assert.equal(fingerprint({a:1,b:2}),fingerprint({b:2,a:1}));assert.notEqual(fingerprint({a:1,b:2}),fingerprint({a:1,b:3}));
 assert.equal(create('client').observe('REGISTRY_RISKS','admin','1'),false);assert.equal(create('agent').observe('ADMIN_PRICE_DRAFTS','admin','1'),false);
 // New production live subscribers must be attached to a role/section source
 // contract. Existing transport entry points are enumerated and checked here.
 for(const role of ['admin','client','agent']){const m=create(role);assert.equal(m.observe('MONITORING_DATA','scope-A','baseline'),false);assert.equal(m.observe('MONITORING_DATA','scope-A','next'),true);assert.deepEqual(Array.from(m.pending()),['mon']);m.viewed('mon');assert.deepEqual(Array.from(m.pending()),[]);assert.equal(m.observe('MONITORING_DATA','scope-B','new'),false);}
 const runtime=['published-price-view.js','price-monitor-events.js','risk-registry-events.js','monitoring-data-v1.js'];for(const n of runtime)assert.match(fs.readFileSync(dir+'/'+n,'utf8'),/postgres_changes/);
 const real=fs.readdirSync(src+'/assets').filter(n=>/\.js$/.test(n)&&/postgres_changes/.test(fs.readFileSync(src+'/assets/'+n,'utf8'))).sort();assert.deepEqual(real,[...runtime].sort(),'a new realtime source must explicitly map its section and add scoped read/diff tests');
 const consumers=fs.readdirSync(src+'/assets').filter(n=>/\.js$/.test(n)&&/new WebSocket\(/.test(fs.readFileSync(src+'/assets/'+n,'utf8'))).sort();assert.deepEqual(consumers,['admin-clients.js','agent-canonical-live.js','client-canonical-live.js','ecosystem-stage.js','monitoring-data-v1.js'],'a new realtime consumer must use the scoped section event contract and a browser test');
});
test('company picker dynamic module import carries exact current bytes, not old modal CSS behavior',()=>{
 const source=fs.readFileSync('portal-src/ecosystem-v2/assets/admin-clients.js','utf8');
 const expected=crypto.createHash('sha256').update(fs.readFileSync('portal-src/ecosystem-v2/assets/agent-register-ui.js')).digest('hex').slice(0,16);
 const refs=[...source.matchAll(/agent-register-ui\.js\?v=([a-f0-9]{16})/g)];
 assert.equal(refs.length,1);assert.equal(refs[0][1],expected);
});
