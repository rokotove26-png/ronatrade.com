import {assertAgentPriceActionCanon} from './qa-agent-price-action-canon.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createServer} from 'node:http';
import path from 'node:path';
import {chromium} from 'playwright';
const fixture={agentPersonId:'AGENT-QA',displayAlias:'Synthetic agent',directoryStatus:'READY',directoryLegalEntity:{id:'LE-QA',name:'Synthetic Legal'},directoryClients:[]};
const TAB='44444444-4444-4444-8444-444444444444';let mode='active';const seen=[];
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1');
 if(req.method!=='GET'){seen.push({method:req.method,path:u.pathname});res.writeHead(405);return res.end();}
 if(u.pathname==='/portal/agent'){res.setHeader('content-type','text/html');return res.end(await fs.readFile('dist/portal/agent.html'))}
 if(u.pathname==='/portal/api/v1/agent/bootstrap'){seen.push({path:u.pathname,method:req.method,imp:req.headers['x-rona-impersonation-tab']});res.setHeader('content-type','application/json');if(mode==='denied')res.statusCode=403;if(mode==='error')res.statusCode=500;return res.end(JSON.stringify({ok:!['denied','error'].includes(mode),data:fixture}));}
 if(u.pathname==='/portal/api/v1/agent/cooperation-status'){seen.push({path:u.pathname,method:req.method,imp:req.headers['x-rona-impersonation-tab']});res.setHeader('content-type','application/json');return res.end(JSON.stringify({ok:true,data:{agent_person_id:fixture.agentPersonId,suspended:mode==='suspended'}}));}
 if(u.pathname==='/portal/api/v1/agent/published-prices-versions')return res.end(JSON.stringify({ok:true,data:{publications:1,assets:1}}));
 if(u.pathname==='/portal/api/v1/agent/published-prices-monitor')return res.end(JSON.stringify({ok:true,data:{source:'FORMULA_PRICE_PUBLISHED_MONITOR_V1',asOf:'2030-01-01',publishedAt:null,items:[],versions:{publications:1,assets:1}}}));
 if(u.pathname==='/portal/api/v1/agent/published-prices'){seen.push({path:u.pathname,method:req.method,imp:req.headers['x-rona-impersonation-tab']});return res.end(JSON.stringify({ok:true,data:{source:'FORMULA_PRICE_PUBLICATION_V1',asOf:'2030-01-01',publishedAt:null,items:[]}}));}
 if(u.pathname.startsWith('/assets/portal-ecosystem-v2/')&&!u.pathname.includes('..')){try{const file='dist'+u.pathname,types={'.js':'text/javascript','.css':'text/css','.webp':'image/webp','.woff2':'font/woff2'};res.setHeader('content-type',types[path.extname(file)]||'application/octet-stream');return res.end(await fs.readFile(file));}catch{}}
 res.statusCode=404;res.end('{}');
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-webgl']});
const errors=[];const prepare=async(viewport)=>{const page=await browser.newPage({viewport,reducedMotion:'reduce'});await page.routeWebSocket('**/*',ws=>ws.close());page.on('pageerror',e=>errors.push(String(e)));await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());return page;};
try{
 for(const [lang,width,height] of [['ru',1440,900],['en',1024,768],['zh',390,844],['en',390,844]]){
  const p=await prepare({width,height});await p.goto(base+'/portal/agent?page=prices&lang='+lang+'&impSession='+TAB);await p.locator('body[data-role=agent][data-lens=prices][data-state=agent-price-empty][data-cooperation=active].held .term').waitFor();
  assert.equal(await p.locator('#L .market .goods button').count(),5);assert.equal(await p.locator('#L .head .via button').count(),2);assert.equal(await p.locator('#L .offers tbody tr').count(),0);assert.equal(await p.locator('#L .terms dd').allTextContents().then(x=>x.join('')), '————');assert.equal(await p.locator('#L .keys.two button:disabled').count(),2);assert.equal(await p.locator('#C .last b').textContent(),'—');assert.equal(await p.locator('#C .agent-price-empty').count(),1);assert.equal(await p.locator('#pins .price').count(),0);assert.equal(await p.locator('#R').textContent(),'');
  assert.match(await p.locator('.agent-price-empty').textContent(),{ru:/Прайс ещё не опубликован/,en:/The price list is not published yet/,zh:/价格表尚未发布/}[lang]);
  const layout=await p.evaluate(()=>{const q=s=>document.querySelector(s).getBoundingClientRect();return {nav:q('#N').bottom,head:q('#L').top,chart:q('#C').top,left:q('#L').x,right:q('#C').x,termRight:q('.term').right,clientWidth:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth}});assert.ok(Math.min(layout.head,layout.chart)>=layout.nav+7,JSON.stringify(layout));assert.ok(layout.termRight<=layout.clientWidth+1&&layout.scrollWidth<=layout.clientWidth+1,JSON.stringify(layout));if(width>900)assert.ok(layout.left<layout.right,JSON.stringify(layout));
  for(const key of ['via:road','prod:4','span:31','kind:line']){await p.locator('[data-q="'+key+'"]').click();assert.equal(await p.locator('[data-q="'+key+'"]').getAttribute('aria-pressed'),'true');assert.equal(await p.locator('#C .last b').textContent(),'—');assert.equal(await p.locator('#L .offers tbody tr').count(),0);}
  assert.equal(await p.locator('#box[open]').count(),0);
  assert.match(await p.locator('#C .tick h2').textContent(),{ru:/СУГ/,en:/LPG/,zh:/液化气/}[lang]);
  assert.match(await p.locator('#L .keys.two').textContent(),{ru:/Подготовить КП/,en:/Prepare an offer/,zh:/编制报价/}[lang]);
  const canon=await assertAgentPriceActionCanon(p);console.log('DEMO_AGENT_EMPTY_PRICE_ACTIONS_EXACT_PASS',lang,width,height,JSON.stringify(canon.actual));
  if(width<=900){const b=await p.evaluate(()=>({firmTop:document.querySelector('.firm').getBoundingClientRect().top,firmBottom:document.querySelector('.firm').getBoundingClientRect().bottom,nav:document.querySelector('#N').getBoundingClientRect().bottom,left:document.querySelector('#L').getBoundingClientRect().top}));assert.ok(b.firmTop>=b.nav+7&&b.firmBottom<=b.left-7,JSON.stringify(b));}
  if(process.env.SCREENSHOT_DIR){await fs.mkdir(process.env.SCREENSHOT_DIR,{recursive:true});await p.evaluate(()=>window.scrollTo(0,0));await p.screenshot({path:path.join(process.env.SCREENSHOT_DIR,'agent-price-'+lang+'-'+width+'.png'),animations:'disabled',fullPage:true});}
  await p.locator('#N [data-go="home"]').click();await p.locator('body[data-lens=home]').waitFor();assert.equal(await p.locator('.term').count(),0);await p.locator('#N [data-go="prices"]').click();await p.locator('.term').waitFor();await p.evaluate(()=>RONA_STATE('prices','error'));await p.locator('body[data-lens=prices][data-state=error] .hold').waitFor();assert.equal(await p.locator('.term').count(),0);await p.evaluate(()=>RONA_STATE('prices','denied'));await p.locator('body[data-lens=prices][data-state=denied] .hold').waitFor();assert.equal(await p.locator('.term').count(),0);await p.close();console.log('AGENT_PRICE_NATIVE_EMPTY_SHELL_PASS',lang,width,height);
 }
 for(const fail of ['denied','error','suspended']){mode=fail;const p=await prepare({width:1440,height:900});await p.goto(base+'/portal/agent?page=prices');await p.locator('body[data-cooperation="'+(fail==='suspended'?'suspended':'error')+'"] #cooperation-lock').waitFor();assert.equal(await p.locator('.term').count(),0);assert.equal(await p.locator('main').evaluate(el=>el.inert),true);await p.close();}
 assert.equal(errors.length,0,errors.join('\n'));assert.ok(seen.length>=9);assert.ok(seen.every(x=>x.method==='GET'&&['/portal/api/v1/agent/bootstrap','/portal/api/v1/agent/cooperation-status','/portal/api/v1/agent/published-prices'].includes(x.path)),JSON.stringify(seen));console.log('AGENT_PRICE_AUTHORITY_AND_NO_MUTATION_PASS');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
