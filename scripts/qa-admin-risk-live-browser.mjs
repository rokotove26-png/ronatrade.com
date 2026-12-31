import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,existsSync,statSync,createReadStream} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
// All fixtures are synthetic, local and never use production authentication or records.
const roots=resolve('dist/assets/portal-ecosystem-v2'),prefix='/assets/portal-ecosystem-v2/';
const html=readFileSync('dist/portal/admin.html','utf8'),csp=readFileSync('functions/portal/admin.js','utf8').match(/const ADMIN_CSP="([^"]+)"/)?.[1];assert.ok(csp);
const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.woff':'font/woff','.woff2':'font/woff2','.json':'application/json','.wasm':'application/wasm'};
const names=['Альфа','Бета','Гамма','Delta','Echo','Zulu Risk'];
const clients=names.map((legal_name,i)=>({client_id:'QA-C'+(i+1),legal_name,lifecycle_state:'ACTIVE',registration_country:i===5?'ZZ':'KG',profile:{},agents:[],contracts:[],deals:[],applications:[],users:[]}));
const agents=names.slice(0,3).concat('Zulu Agent Risk').map((name,i)=>({id:'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),agent_id:'QA-A'+(i+1),name,kind:'INDIVIDUAL',country:i===3?'ZZ':'KG',signed:true,profile_revision:'test',clients:[],profile:{},kyc_state:'PASSED'}));
const draftClient={...clients[0],client_id:'QA-DRAFT',legal_name:'Draft company',lifecycle_state:'DRAFT'};const riskAgentId=agents.at(-1).id;const draftAgent={...agents[0],id:'00000000-0000-4000-8000-000000000099',agent_id:'QA-DRAFT-AGENT',name:'Draft agent',signed:false};
const now=new Date().toISOString(),stale=new Date(Date.now()-48*3600000).toISOString();let phase='mixed';
const finding={kind:'ENFORCEMENT',label:'Synthetic verified public-list match',sourceUrl:'https://example.com/public-list?private=not-shown#fragment',observedAt:now};
function riskProjection(){const items=[...clients.filter(c=>c.lifecycle_state==='ACTIVE').map(c=>({kind:'client',id:c.client_id,status:'CLEAR',checkedAt:now,findings:[]})),...agents.filter(a=>a.signed===true).map(a=>({kind:'agent',id:a.id,status:'CLEAR',checkedAt:now,findings:[]}))];const cRisk=items.find(x=>x.id==='QA-C6'),aRisk=items.find(x=>x.id===riskAgentId);if(phase==='mixed'||phase==='both'||phase==='retained'){Object.assign(cRisk,{status:'RISK',findings:[finding]});}if(phase==='retained'){cRisk.checkedAt=stale;cRisk.findings=[{...finding,observedAt:stale}];}if(phase==='both')Object.assign(aRisk,{status:'RISK',findings:[finding]});for(const x of [cRisk,aRisk])if(x.status==='RISK'){const fp=(x.kind==='client'?'c':'a').repeat(64);x.issueFingerprint=fp;x.review={status:'RISK',fresh:true,identityState:'CURRENT',checks:{ENFORCEMENT:{status:'CONFIRMED_ACTIVE',observedAt:now,coverage:'FULL',identityMatch:'EXACT',sourceUrl:finding.sourceUrl},DEFENDANT_CASE:{status:'CONFIRMED_NEGATIVE',observedAt:now,coverage:'FULL',identityMatch:'EXACT',sourceUrl:finding.sourceUrl}}};}if(phase==='incomplete'){items[0].checkedAt=stale;items[1].status='INCOMPLETE';items.pop();}if(phase==='drafts'){items.push({kind:'client',id:draftClient.client_id,status:'INCOMPLETE',checkedAt:null,findings:[]},{kind:'agent',id:draftAgent.id,status:'PENDING',checkedAt:null,findings:[]});}return {checkedAt:now,companies:{status:phase==='mixed'||phase==='both'||phase==='retained'?'RISK':phase==='incomplete'||phase==='drafts'?'INCOMPLETE':'CLEAR',checkedAt:phase==='retained'?stale:phase==='drafts'?null:now},agents:{status:phase==='both'?'RISK':phase==='incomplete'||phase==='drafts'?'INCOMPLETE':'CLEAR',checkedAt:phase==='drafts'?null:now},items};}
const json=(res,data)=>{res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify({ok:true,data}));};
let hits=0;
const server=createServer((req,res)=>{const u=new URL(req.url,'http://127.0.0.1');
 if(u.pathname==='/portal/admin'){res.writeHead(200,{'content-type':'text/html','content-security-policy':csp});return res.end(html);}
 if(u.pathname==='/portal/admin-authority/companies/register')return json(res,{clients:phase==='drafts'?[...clients,draftClient]:clients});
 if(u.pathname==='/portal/admin-authority/agents/cards')return json(res,{agents:phase==='drafts'?[...agents,draftAgent]:agents});
 if(u.pathname==='/portal/admin-authority/companies/risk-monitor'){hits++;if(phase==='down'){res.writeHead(503,{'content-type':'application/json'});return res.end(JSON.stringify({ok:false,code:'RISK_MONITOR_UNAVAILABLE'}));}return json(res,riskProjection());}
 if(u.pathname.startsWith(prefix)){const f=resolve(roots,decodeURIComponent(u.pathname.slice(prefix.length)));if(f.startsWith(roots+sep)&&existsSync(f)&&statSync(f).isFile()){res.writeHead(200,{'content-type':mime[extname(f)]||'application/octet-stream'});return createReadStream(f).pipe(res);}}
 res.writeHead(404);res.end();});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;

let browser;try{
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:850}});page.setDefaultTimeout(30000);
 let socket,joinTopic;const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.routeWebSocket('wss://sxawrwzeobaqwwmlkzws.supabase.co/**',ws=>{
   socket=ws;ws.onMessage(m=>{const j=JSON.parse(String(m));if(j.event==='phx_join'){joinTopic=j.topic;assert.equal(j.payload.config.postgres_changes[0].filter,'domain=eq.REGISTRY');ws.send(JSON.stringify({topic:j.topic,event:'phx_reply',ref:j.ref,payload:{status:'ok'}}));}});
 });
 await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
 await page.goto(origin+'/portal/admin?page=people',{waitUntil:'domcontentloaded',timeout:60000});
 const cp=page.locator('#L .risk-monitor'),ap=page.locator('#R .risk-monitor');await cp.locator('.risk-monitor-state').filter({hasText:'Обнаружен риск'}).waitFor();await ap.locator('.risk-monitor-state').filter({hasText:'Явных рисков не найдено'}).waitFor();assert.ok(socket&&joinTopic);
 await page.waitForTimeout(600);const baseline=hits;
 const emit=(version,domain='REGISTRY')=>socket.send(JSON.stringify({topic:joinTopic,event:'postgres_changes',payload:{data:{record:{domain,version}}}}));
 assert.equal(await page.evaluate(()=>RONA_IDLE.show()),true);assert.equal(await page.evaluate(()=>RONA_IDLE.state.on),1);
 phase='both';emit(1,'FINANCE');await page.waitForTimeout(500);assert.equal(hits,baseline);assert.equal(await page.evaluate(()=>RONA_IDLE.state.on),1,'unrelated background event must not wake');
 emit(2);emit(3);emit(3);await ap.locator('.risk-monitor-state').filter({hasText:'Обнаружен риск'}).waitFor();assert.equal(hits,baseline+1);assert.equal(await page.evaluate(()=>RONA_IDLE.state.on),0,'new verified risk requiring action wakes screen');
 assert.equal(await page.evaluate(()=>RONA_IDLE.show()),true);emit(4);await page.waitForTimeout(700);assert.equal(hits,baseline+2);assert.equal(await page.evaluate(()=>RONA_IDLE.state.on),1,'same fingerprint leaves screen idle');await page.evaluate(()=>RONA_IDLE.attention());
 phase='clear';emit(5);await cp.locator('.risk-monitor-state').filter({hasText:'Явных рисков не найдено'}).waitFor();await ap.locator('.risk-monitor-state').filter({hasText:'Явных рисков не найдено'}).waitFor();assert.equal(hits,baseline+3);
 assert.equal(page.url(),origin+'/portal/admin?page=people');assert.deepEqual(errors,[]);
 console.log('REAL BROWSER LIVE UPDATE: mixed -> both risk -> clear, no reload; unrelated event ignored, burst coalesced, exact '+(hits-baseline)+' result reads');
}catch(e){console.error(e);process.exitCode=1;}finally{await browser?.close();server.closeAllConnections?.();await new Promise(r=>server.close(r));}
