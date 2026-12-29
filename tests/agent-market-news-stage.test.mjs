import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=p=>fs.readFileSync(p,'utf8');
test('agent RONA Post is attached to the approved visual shell',()=>{
 const h=read('portal-src/ecosystem-v2/agent.html');
 assert.match(h,/data-role="agent"/);
 assert.match(h,/\/news-live\.css\?v=/);
 assert.match(h,/\/news-live\.js\?v=/);
 assert.match(h,/market-analytics-live\.js/);
 assert.doesNotMatch(h,/admin-clients\.js|agent-register-ui\.js/);
 const j=read('portal-src/ecosystem-v2/assets/news-live.js');
 assert.match(j,/\['admin','client','agent'\]\.includes\(role\)/);
 assert.match(j,/fetch\('\/portal\/news-feed\?edition=rona-post&offset='/);
 assert.match(j,/verification_status!==\x27VERIFIED\x27/);
 assert.doesNotMatch(j,/localStorage|service_role|\/client\/market-intelligence|\/admin\/analytics/);
});
test('news endpoint stays on established authenticated all-LK feed',()=>{
 const j=read('functions/portal/news-feed.js');
 assert.match(j,/rona_lk_market_news_feed_v1/);
 assert.match(j,/request\.method!==\x27GET\x27&&request\.method!==\x27HEAD\x27/);
 assert.match(j,/source_name\.not\.ilike\.\*argus\*/);
 assert.match(j,/ROLE_MISMATCH/);
});
