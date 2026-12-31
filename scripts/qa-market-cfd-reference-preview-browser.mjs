import {createServer} from 'node:http';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {onRequest} from '../functions/market-cfd-reference/[[path]].js';
const server=createServer(async(req,res)=>{
 if(req.url==='/qa-parent'){res.writeHead(200,{'content-type':'text/html','content-security-policy':"default-src 'self'; script-src 'none'; frame-src 'self'"});return res.end('<!doctype html><body><main>QA_PRIVATE_SENTINEL</main><iframe src="/market-cfd-reference/tape" referrerpolicy="no-referrer"></iframe></body>');}
 const r=onRequest({request:new Request('http://127.0.0.1'+req.url,{method:req.method,headers:req.headers})});
 res.writeHead(r.status,Object.fromEntries(r.headers));res.end(await r.text());
});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}}),requests=[];
 await page.route('https://www.tradingview-widget.com/embed-widget/ticker-tape/**',async route=>{
  requests.push({origin:new URL(route.request().url()).origin,referrer:route.request().headers().referer||''});
  // Synthetic only: verifies isolated origin, no access to parent and geometry;
  // no provider data obtained, reconstructed or recorded in test.
  await route.fulfill({status:200,contentType:'text/html',body:`<!doctype html><meta charset="utf-8"><body style="margin:0;color:#e8c98c;font:14px system-ui"><div id="qa">QA WIDGET · TradingView</div><script>let isolated=false;try{window.parent.document.body}catch(e){isolated=e.name==='SecurityError'};document.body.dataset.isolated=String(isolated);document.body.dataset.referrer=String(document.referrer==='');document.body.dataset.vendor=String(location.origin==='https://www.tradingview-widget.com')</script></body>`});
 });
 await page.goto(base+'/market-cfd-reference/preview');
 for(const size of [[1440,900],[390,844]]){
  await page.setViewportSize({width:size[0],height:size[1]});
  const result=await page.locator('.rm').evaluateAll(nodes=>nodes.map(e=>({h:e.clientHeight,scroll:e.scrollHeight,w:e.clientWidth,scrollw:e.scrollWidth,frame:e.querySelector('iframe').getBoundingClientRect().height})));
  assert.deepEqual(result.map(e=>e.h),[220,200,240]);assert.ok(result.every(e=>e.scroll<=e.h&&e.scrollw<=e.w&&e.frame>=100),JSON.stringify(result));
  for(let i=0;i<3;i++){
   const outer=page.locator('iframe').nth(i);assert.equal(await outer.getAttribute('sandbox'),'allow-scripts allow-same-origin');assert.equal(await outer.getAttribute('referrerpolicy'),'no-referrer');const child=page.frameLocator('iframe').nth(i).locator('body');
   await child.locator('#qa').waitFor();
   assert.equal(await child.getAttribute('data-isolated'),'true');
   assert.equal(await child.getAttribute('data-referrer'),'true');
   assert.equal(await child.getAttribute('data-vendor'),'true');
  }
  assert.equal(await page.locator('.rm footer a').count(),3);
  console.log('CFD_PROVIDER_IFRAME_SYNTHETIC_ISOLATION_LAYOUT_PASS',size,result);
 }
 assert.equal(requests.length,3);
 await page.goto(base+'/qa-parent');const tape=page.frameLocator('iframe'),nested=tape.frameLocator('iframe').locator('body');await nested.locator('#qa').waitFor();assert.equal(await nested.getAttribute('data-isolated'),'true');assert.equal(await nested.getAttribute('data-referrer'),'true');assert.equal(await nested.getAttribute('data-vendor'),'true');assert.equal(await tape.locator('script').count(),0);assert.equal(await tape.locator('body').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(11, 12, 25)');assert.equal(await tape.locator('iframe').evaluate(el=>getComputedStyle(el).colorScheme),'dark');assert.equal(await tape.locator('footer a').innerText(),'by TradingView');assert.equal(requests.length,4);console.log('CFD_TAPE_NESTED_ISOLATION_NO_SCRIPT_NO_PARENT_CSP_CHANGE_PASS');
assert.ok(requests.every(r=>r.origin==='https://www.tradingview-widget.com'&&r.referrer===''));
}finally{await browser.close();server.close();}
