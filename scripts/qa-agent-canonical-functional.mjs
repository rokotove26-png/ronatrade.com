import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createServer} from 'node:http';
import path from 'node:path';
import {chromium} from 'playwright';
const seen=[], errors=[];const TAB='44444444-4444-4444-8444-444444444444';let mode='ready';
const fixture={agentPersonId:'AGENT-QA',displayAlias:'Synthetic agent',directoryStatus:'READY',directoryLegalEntity:{id:'LE-QA',name:'Synthetic Legal'},directoryClients:[{clientId:'CLIENT-QA',name:'Synthetic <client>',country:'QA',deals:[]},{clientId:'CLIENT-QB',name:'Synthetic B',country:'QB',deals:[]}],clients:[{clientId:'LEGACY',name:'Legacy-only'}],deals:[{dealId:'OLD-DEAL',clientId:'CLIENT-QA'}],applications:[],settlements:[]};
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1');
 if(u.pathname==='/portal/agent'){res.setHeader('content-type','text/html');return res.end(await fs.readFile('dist/portal/agent.html'))}
 if(u.pathname==='/portal/api/v1/agent/bootstrap'){seen.push({path:u.pathname,method:req.method,imp:req.headers['x-rona-impersonation-tab']});res.setHeader('content-type','application/json');if(mode==='denied')res.statusCode=403;return res.end(JSON.stringify({ok:mode!=='denied',data:mode==='missing'?{...fixture,directoryStatus:'NOT_AVAILABLE'}:mode==='empty'?{...fixture,directoryClients:[]}:fixture}));}
 if(u.pathname==='/portal/api/v1/agent/cooperation-status'){seen.push({path:u.pathname,method:req.method,imp:req.headers['x-rona-impersonation-tab']});return res.end(JSON.stringify({ok:true,data:{agent_person_id:fixture.agentPersonId,suspended:false}}));}
 if(u.pathname==='/portal/api/v1/agent/published-prices-versions')return res.end(JSON.stringify({ok:true,data:{publications:1,assets:1}}));
 if(u.pathname==='/portal/api/v1/agent/published-prices-monitor')return res.end(JSON.stringify({ok:true,data:{source:'FORMULA_PRICE_PUBLISHED_MONITOR_V1',asOf:'2030-01-01',publishedAt:null,items:[],versions:{publications:1,assets:1}}}));
 if(u.pathname==='/portal/api/v1/agent/published-prices'){seen.push({path:u.pathname,method:req.method,imp:req.headers['x-rona-impersonation-tab']});return res.end(JSON.stringify({ok:true,data:{source:'FORMULA_PRICE_PUBLICATION_V1',asOf:'2030-01-01',publishedAt:null,items:[]}}));}
 if(u.pathname.startsWith('/assets/portal-ecosystem-v2/')){try{const file='dist'+u.pathname,types={'.js':'text/javascript','.css':'text/css','.webp':'image/webp','.woff2':'font/woff2'};res.setHeader('content-type',types[path.extname(file)]||'application/octet-stream');return res.end(await fs.readFile(file));}catch{}}
 res.statusCode=404;res.end('{}');
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-webgl']});
const wait=async(fn)=>{for(let i=0;i<100;i++){if(await fn())return;await new Promise(r=>setTimeout(r,60));}throw Error('TIMEOUT');};
try{
 const p=await browser.newPage({reducedMotion:'reduce'});await p.routeWebSocket('**/*',ws=>ws.close());p.on('pageerror',e=>{errors.push(String(e));console.log('PAGE ERROR',String(e))});
 await p.goto(base+'/portal/agent?impSession='+TAB+'&page=clients');
 await p.waitForSelector('#L .firms button',{timeout:15000});
 assert.equal(await p.locator('#L .firms button').count(),2);assert.match(await p.locator('#L').textContent(),/Synthetic <client>/);assert.equal(await p.locator('#L img').count(),0);
 assert.match(await p.locator('#R').textContent(),/CLIENT-QA/);assert.match(await p.locator('#R').textContent(),/Сведения недоступны/);
 await p.locator('#L [data-client-i="1"]').click();assert.match(await p.locator('#R').textContent(),/CLIENT-QB/);
 for(const tab of ['docs','work','log','info']){await p.locator('#R [data-client-tab="'+tab+'"]').click();assert.doesNotMatch(await p.locator('#R').textContent(),/OLD-DEAL|Legacy-only/);}
 assert.deepEqual(seen,[{path:'/portal/api/v1/agent/bootstrap',method:'GET',imp:TAB},{path:'/portal/api/v1/agent/cooperation-status',method:'GET',imp:TAB}]);
 for(const section of ['home','deals','prices','rail','econ','reward','msgs','stats','news','people']){await p.locator('#N [data-go="'+section+'"]').click();await wait(()=>p.locator('body').getAttribute('data-lens').then(v=>v===section));assert.doesNotMatch(await p.locator('main').textContent(),/DEMO-|Legacy-only|OLD-DEAL|Раздел подготовлен|Рабочее пространство агента/);}
 await p.locator('.firm').click();await wait(()=>p.locator('body').getAttribute('data-lens').then(v=>v==='me'));assert.match(await p.locator('#R').textContent(),/AGENT-QA/);assert.match(await p.locator('#R').textContent(),/Synthetic Legal/);
 assert.equal(errors.length,0,errors.join('\n'));await p.close();
 for(const [m,want] of [['empty','empty'],['missing','error'],['denied','denied']]){mode=m;const b=await browser.newPage({reducedMotion:'reduce'});await b.routeWebSocket('**/*',ws=>ws.close());b.on('pageerror',e=>errors.push(String(e)));await b.goto(base+'/portal/agent?page=people');await wait(()=>b.locator('body').getAttribute('data-state').then(v=>v===want));assert.equal(await b.locator('#L .firms button').count(),0);assert.equal(await b.locator('body.agent-clients-native').count(),m==='empty'?1:0);await b.close();}
 assert.equal(errors.length,0,errors.join('\n'));console.log('AGENT_CANONICAL_FUNCTIONAL=PASS');
}finally{await browser.close();await new Promise(r=>server.close(r));}
