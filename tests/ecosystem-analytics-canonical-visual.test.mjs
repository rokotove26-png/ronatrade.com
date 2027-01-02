import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import crypto from 'node:crypto';
const dir='portal-src/ecosystem-v2';const read=p=>fs.readFileSync(dir+'/assets/'+p,'utf8');const js=read('market-analytics-live.js'),css=read('market-analytics-live.css'),scene=read('analytics-native-v2/analytics.js'),markup=read('analytics-native-v2/scene-markup.js');
// Owner-approved Analytics v2 (original SHA256 543fcb75...a746) supersedes
// prior four-wall projection, mouse yaw and old canvas IDs. Keep all existing
// authenticated role/source gateway tests; assert current approved source owner.
test('all three roles share one exact native Analytics v2 renderer, existing shared header and News remain',()=>{
 for(const role of ['admin','client','agent']){const h=fs.readFileSync(dir+'/'+role+'.html','utf8');for(const name of ['market-analytics-live.js','market-analytics-live.css','analytics-native-v2/analytics-lang.js','analytics-native-v2/earth.js','analytics-native-v2/planet.js','analytics-native-v2/source-contract.js','analytics-native-v2/scene-markup.js','analytics-native-v2/analytics.js']){const v=crypto.createHash('sha256').update(fs.readFileSync(dir+'/assets/'+name)).digest('hex').slice(0,16);assert.ok(h.includes(name+'?v='+v),role+': '+name);}
 assert.match(h,/\/news-live\.js\?v=/);assert.match(h,/\/monitoring-native-v1\/navigation\.js\?v=/);assert.doesNotMatch(h,/analytics-data\.js|analytics-native-v2\/head\.js/);}
 assert.match(js,/attachShadow\(\{mode:'open'\}\)/);assert.match(css,/body\[data-analytics-native=true\]>main\{display:none!important\}/);assert.doesNotMatch(css,/header\.top\{/);
 assert.match(scene,/T1 = performance\.now\(\) - \(still \? 2000 : 0\)/);assert.match(scene,/\(now - T1\) \/ 950/);assert.match(scene,/requestAnimationFrame\(frame\)/);assert.match(scene,/RONA_PLANET\(G\)/);assert.match(scene,/streams\(still \? 4 : t, still \? 9 : age\)/);assert.match(scene,/mode==='full'\s*\? Q\.map/);assert.match(scene,/if\(mode==='full'\)\{T\(th\(last\(g\.quotes\)\)/);
 assert.match(markup,/id=\\"G\\"/);assert.match(markup,/id=\\"B\\"/);assert.match(markup,/id=\\"O\\"/);assert.doesNotMatch(markup,/data-service|data-demo|<header class=\\"top/);
});
test('legacy role feed remains strictly scoped and never becomes artificial full forecast, no unproved prices',()=>{
 for(const path of ['/portal/api/v1/admin/analytics','/portal/api/v1/client/market-intelligence','/portal/api/v1/agent/analytics'])assert.ok(js.includes(path));
 assert.match(js,/method:'GET',credentials:'same-origin',cache:'no-store'/);assert.match(js,/RONA_AGENT_ANALYTICS_CANONICAL_DAILY_V1/);assert.match(js,/AGENT_PUBLISHED_MARKET_ONLY_V2/);assert.match(js,/CLIENT_LPG_HISTORICAL_SEGMENTS_V13/);assert.match(js,/authority_state==='VERIFIED'/);assert.match(js,/scope\(\)!==subject/);assert.match(js,/s\.ac!==ac\|\|ac\.signal\.aborted/);assert.match(js,/render\(s,'none'\)/);assert.doesNotMatch(js,/localStorage|service_role|supabase\.co|method:'POST'|render\(s,'full'/);
 // The actual Agent route's strict published-only schema still validates
 // provenance, noInterpolation and rejects wrong-role/internal extra fields.
 const agent=fs.readFileSync('functions/portal/api/v1/agent/analytics.js','utf8');assert.match(agent,/PLATTS_CONFIRMED_PUBLISHED_MODEL/);assert.match(agent,/m\.noInterpolation!==true/);assert.match(agent,/validateAgentProjection/);
});
