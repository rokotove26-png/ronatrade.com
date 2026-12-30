import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,existsSync,statSync,mkdirSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
const root=resolve('dist/assets/portal-ecosystem-v2'),prefix='/assets/portal-ecosystem-v2/';
const html=readFileSync('dist/portal/admin.html','utf8');
const csp=readFileSync('functions/portal/admin.js','utf8').match(/const ADMIN_CSP="([^"]+)"/)?.[1];assert.ok(csp);
const mime={'.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.woff':'font/woff','.woff2':'font/woff2','.json':'application/json','.wasm':'application/wasm'};
let api=0;
const server=createServer((req,res)=>{const u=new URL(req.url,'http://127.0.0.1');
 if(u.pathname==='/portal/admin'){res.writeHead(200,{'Content-Type':'text/html','Content-Security-Policy':csp});return res.end(html);}
 if(u.pathname.startsWith(prefix)){const p=resolve(root,u.pathname.slice(prefix.length));if(p.startsWith(root+sep)&&existsSync(p)&&statSync(p).isFile()){res.writeHead(200,{'Content-Type':mime[extname(p)]||'application/octet-stream'});return res.end(readFileSync(p));}}
 if(u.pathname==='/portal/admin-authority/prices/formula-drafts'&&req.method==='GET'){api++;res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify({ok:true,data:{source:'FORMULA_DRAFT_V1',items:[]}}));}
 if(u.pathname.startsWith('/portal/'))throw Error('UNEXPECTED_BUSINESS_ROUTE '+u.pathname);
 res.writeHead(404);res.end();
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{}),headless:true,args:['--no-sandbox']});
try {
 for(const [width,height,lang] of [[1440,900,'ru'],[1024,768,'en'],[390,844,'zh']]){
  const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});const errors=[],requests=[];
  page.on('pageerror',e=>errors.push(String(e)));page.on('request',r=>{if(r.url().includes('/portal/')&&!r.isNavigationRequest())requests.push(r.url());});
  await page.goto(origin+'/portal/admin?page=prices&lang='+lang);
  await page.locator('.mid .term .plot').waitFor({state:'attached'});
  await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(150);
  const a=await page.evaluate(()=>{const q=s=>document.querySelector(s),box=s=>{const r=q(s).getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};return {
   state:document.body.dataset.state,held:document.body.classList.contains('held'),count:document.querySelectorAll('main button').length,
   enabled:document.querySelectorAll('main button:not(:disabled)').length,all:document.querySelector('main').innerText,
   l:box('#L'),c:box('#C'),n:box('#N'),plot:box('.plot'),fx:box('#fx'),overflow:document.documentElement.scrollWidth>innerWidth,
   pad:parseFloat(getComputedStyle(q('main')).paddingTop),right:q('#R').childElementCount,
   classes:['.via','.goods','.lands','.offers','.facts.terms','.term','.thead','.cmp','.plot'].every(s=>q(s))
  }});
  assert.equal(a.state,'setup');assert.equal(a.held,false);assert.equal(a.enabled,0);assert.ok(a.count>=10);assert.ok(a.classes);assert.equal(a.right,0);assert.equal(a.overflow,false);
  assert.match(a.all,/Черновиков пока нет|No drafts yet|暂无草稿/);assert.doesNotMatch(a.all,/\b\d{3,}\b|Завод [1-4]|DEMO-|QA-SOURCE/);assert.equal(await page.locator('#pins .pin').count(),0);
  if(width>900){assert.ok(a.l.top>=a.n.bottom&&Math.abs(a.l.top-a.c.top)<3,JSON.stringify(a));assert.ok(a.plot.width>100&&a.plot.height>100,JSON.stringify(a));}
  else {assert.ok(a.pad>=a.n.bottom+245,JSON.stringify(a));assert.ok(a.fx.height>=a.pad-2,JSON.stringify(a));}
  assert.deepEqual(errors,[]);assert.equal(requests.length,1);assert.ok(requests[0].endsWith('/portal/admin-authority/prices/formula-drafts'));
  if(process.env.QA_SCREENSHOT_DIR){mkdirSync(process.env.QA_SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:resolve(process.env.QA_SCREENSHOT_DIR,'prices-'+width+'.png')});}
  await page.locator('#N [data-go="apps"]').click();await page.locator('.hold').waitFor();assert.equal(await page.locator('.term').count(),0);assert.ok(await page.locator('body').evaluate(n=>n.classList.contains('held')));
  await page.locator('#N [data-go="prices"]').click();await page.locator('.term').waitFor({state:'attached'});assert.equal(await page.locator('main button:not(:disabled)').count(),0);assert.deepEqual(errors,[]);
  await page.close();
  console.log('ADMIN_PRICES_CANONICAL_VISUAL_PASS',width,height,lang);
 }
 assert.equal(api,6);
} finally {await browser.close();await new Promise(r=>server.close(r));}
