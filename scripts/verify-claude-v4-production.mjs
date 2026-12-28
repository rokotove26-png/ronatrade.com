import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const base=String(process.env.TARGET_ORIGIN||'https://ronaoil.com').replace(/\/$/,'');
const nonce=()=>`_qa=${Date.now()}`;
const get=(p)=>fetch(base+p+(p.includes('?')?'&':'?')+nonce(),{cache:'no-store',redirect:'manual'});
const hash=b=>createHash('sha256').update(b).digest('hex');
const local=async p=>await readFile(p);
async function verify(){
 const r=await get('/canonical-visual-integrity.json'); assert.equal(r.status,200);const m=await r.json(),c=m.effective_role_runtime;
 assert.equal(c?.visual_canon,'claude-v4');assert.equal(c?.login_canon,'claude-v5');assert.equal(m.legacy_metadata_scope,'HISTORICAL_INTERMEDIATE_ONLY_NOT_ACTIVE_ADMIN_OR_CLIENT_PRESENTATION');
 for(const role of ['admin','client']){
  assert.equal(c[role].emitted_html_sha256,hash(await local(`portal-src/claude-canon-v4/${role}-canon.html`)));
  assert.equal(m[`${role}_runtime`].legacy_runtime_in_deployment,false);
  const denied=await get('/portal/'+role);assert.equal(denied.status,302);const url=new URL(denied.headers.get('location'),base);assert.equal(url.pathname,'/portal/login');assert.equal(url.searchParams.get('next'),'/portal/'+role);
 }
 assert.equal(c.admin.role_protected,true);assert.equal(c.client.context,'SERVER_SESSION_AUTHORITY');assert.equal(c.agent.unchanged,true);
 const denyRuntime=await get(c.admin.runtime);assert.equal(denyRuntime.status,401,'Missing Admin runtime authorization');
 const approved=JSON.parse(await local('portal-src/claude-canon-v4/visual-assets.sha256.json'));assert.deepEqual(c.assets,approved);
 for(const [name,want] of Object.entries(approved)){const asset=await get('/assets/portal-canon-v4/'+name);assert.equal(asset.status,200,name);assert.equal(hash(Buffer.from(await asset.arrayBuffer())),want,name);}
 const client=await get(c.client.runtime);assert.equal(client.status,200);const body=Buffer.from(await client.arrayBuffer());assert.equal(hash(body),c.client.runtime_sha256);assert.equal(hash(body),hash(await local('assets/portal-canon-v4/client-canon.js')));
 for(const [name,want] of Object.entries(c.login_assets)){assert.equal(want,hash(await local('assets/portal-redesign/'+name)));const asset=await get('/assets/portal-redesign/'+name);assert.equal(asset.status,200,name);assert.equal(hash(Buffer.from(await asset.arrayBuffer())),want,name);}
 const login=await get('/portal/login');assert.equal(login.status,200);const html=await login.text();assert.match(html,/class="orb"/);assert.match(html,/orb-earth\.js/);assert.match(html,/orb\.js/);assert.doesNotMatch(html,/login-demo\.js/);
 console.log('CLAUDE_V4_V5_PRODUCTION_PUBLIC_BOUNDARY_AND_ASSET_IDENTITY=PASS');
}
let failure;for(let i=0;i<15;i++){try{await verify();failure=null;break}catch(e){failure=e;if(i<14)await new Promise(r=>setTimeout(r,3000))}}if(failure)throw failure;
