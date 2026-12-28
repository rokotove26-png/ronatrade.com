import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const read=p=>readFile(p,'utf8');const sha=b=>createHash('sha256').update(b).digest('hex');
const ap='assets/portal-canon-v4/',sp='portal-src/claude-canon-v4/';
test('final emitted Admin and Client are exact approved canonical HTML; all approved artwork hashes remain identical',async()=>{
 const approved=JSON.parse(await read(sp+'visual-assets.sha256.json')), manifest=JSON.parse(await read('dist/canonical-visual-integrity.json'));
 assert.equal(manifest.legacy_metadata_scope,'HISTORICAL_INTERMEDIATE_ONLY_NOT_ACTIVE_ADMIN_OR_CLIENT_PRESENTATION');const c=manifest.effective_role_runtime;assert.equal(c.visual_canon,'claude-v4');assert.equal(c.login_canon,'claude-v5');assert.equal(c.admin.role_protected,true);assert.equal(c.client.context,'SERVER_SESSION_AUTHORITY');assert.equal(c.agent.unchanged,true);assert.deepEqual(c.assets,approved);for(const [name,want] of Object.entries(c.login_assets))assert.equal(sha(await readFile('dist/assets/portal-redesign/'+name)),want);
 for(const [name,hash] of Object.entries(approved)){assert.equal(sha(await readFile(ap+name)),hash);assert.equal(sha(await readFile('dist/'+ap+name)),hash);}
 for(const role of ['admin','client']){const source=await read(sp+role+'-canon.html'),emitted=await read('dist/portal/'+role+'.html');assert.equal(emitted,source);assert.equal(manifest[role+'_runtime'].emitted_sha256,sha(Buffer.from(emitted)));assert.equal(c[role].emitted_html_sha256,sha(Buffer.from(emitted)));assert.equal(c[role].runtime_sha256,sha(await readFile('dist'+c[role].runtime)));assert.match(emitted,/data-rona-visual-canon="claude-v4"/);assert.doesNotMatch(emitted,/portal-redesign\/portal-shell|portal-canonical\/background|states-demo\.js|login-demo\.js|adminLoginGate|current-only-router-v2/);}
});
test('old Agent source remains byte-identical except existing single ISO currency bridge',async()=>{
 const source=await read('portal-src/canonical/RONA_Trade_Agent_Portal_v0_4_3_EDITOR_SECURITY_STATUS_TYPOGRAPHY_FINAL_CANDIDATE_20260812.html'),emitted=await read('dist/portal/agent.html');
 assert.equal(sha(Buffer.from(source)),'4fc9de4e561c4e55cbba9507b5eb1122f77d1efa990bef2fb6a957b2b135484c');
 const bridge='<script id="rona-portal-currency-iso-v1" src="/assets/portal-runtime/portal-currency-iso-v1.js?v=20260830-iso-currency-v1" defer></script>';
 assert.equal(emitted.split(bridge).length,2);assert.equal(emitted.replace(bridge,''),source);
});
test('Admin-only runtime not present in public assets; client uses scoped runtime',async()=>{
 const admin=await read('dist/portal/admin-canon-runtime.js'),client=await read('dist/'+ap+'client-canon.js'),html=await read('dist/portal/client.html');
 assert.doesNotMatch(admin,/__RONA_AUTH_DSID__|__RONA_AUTH_DSSHA__/);assert.doesNotMatch(client,/__RONA_AUTH_DSID__|__RONA_AUTH_DSSHA__/);assert.doesNotMatch(html,/admin-canon-runtime/);assert.match(html,/\/assets\/portal-canon-v4\/client-canon\.js/);
 assert.match(await read('dist/portal/admin.html'),/\/portal\/admin-canon-runtime\.js/);
});
