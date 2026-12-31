import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const dir='dist/assets/portal-ecosystem-v2';
const src='portal-src/ecosystem-v2';
const manifest=JSON.parse(fs.readFileSync(src+'/visual-assets.sha256.json','utf8'));
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
test('exact canonical visual assets and protected role shells',()=>{
 for(const [name,hash] of Object.entries(manifest.source))if(!name.startsWith('lang/'))assert.equal(sha(dir+'/'+name),hash,name);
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
  for(const name of ['market-terminal-v1.js','market-terminal-v1.css',role==='admin'?'ecosystem-stage.js':role+'-canonical-live.js']){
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
