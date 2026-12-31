import {createServer} from 'node:http';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {onRequest} from '../functions/market-cfd-reference/[[path]].js';
const server=createServer(async(req,res)=>{
 const r=onRequest({request:new Request('http://127.0.0.1'+req.url,{method:req.method,headers:req.headers})});
 res.writeHead(r.status,Object.fromEntries(r.headers));res.end(await r.text());
});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}}),requests=[];
 await page.route('https://widgets.tradingview-widget.com/w/en/tv-single-ticker.js',async route=>{
  requests.push(new URL(route.request().url()).origin);
  // Synthetic component only: no market prices or source values in tests.
  await route.fulfill({status:200,contentType:'text/javascript',headers:{'access-control-allow-origin':'*'},body:`customElements.define('tv-single-ticker',class extends HTMLElement{connectedCallback(){let isolated=false;try{window.parent.document.body}catch(e){isolated=e.name==='SecurityError'}this.innerHTML='<div style="font:14px system-ui;height:68px;padding:8px;color:#e8c98c">QA WIDGET · '+this.getAttribute('symbol')+'<br>TradingView</div>';this.dataset.isolated=String(isolated);this.dataset.referrer=String(document.referrer==='');fetch('/portal/api/session/authority').then(()=>{this.dataset.blocked='false'}).catch(()=>{this.dataset.blocked='true'})}})`});
 });
 let forbidden=false;await page.route('**/portal/api/session/authority',r=>{forbidden=true;return r.abort()});
 await page.goto(base+'/market-cfd-reference/preview');
 for(const size of [[1440,900],[390,844]]){
  await page.setViewportSize({width:size[0],height:size[1]});
  const result=await page.locator('.rm').evaluateAll(nodes=>nodes.map(e=>({h:e.clientHeight,scroll:e.scrollHeight,w:e.clientWidth,scrollw:e.scrollWidth,frame:e.querySelector('iframe').getBoundingClientRect().height})));
  assert.deepEqual(result.map(e=>e.h),[220,200,240]);assert.ok(result.every(e=>e.scroll<=e.h&&e.scrollw<=e.w&&e.frame>=100),JSON.stringify(result));
  for(const name of ['brent','wti','gas']){
   const child=page.frameLocator('iframe[src$="/'+name+'"]').locator('tv-single-ticker');
   await child.waitFor();await page.waitForFunction(()=>document.querySelectorAll('iframe').length===3);
   await child.locator('div').waitFor();
   assert.equal(await child.getAttribute('data-isolated'),'true');
   assert.equal(await child.getAttribute('data-referrer'),'true');
   await child.waitFor();assert.equal(await child.getAttribute('data-blocked'),'true');
  }
  console.log('CFD_REFERENCE_SYNTHETIC_ISOLATION_LAYOUT_PASS',size,result);
 }
 assert.equal(forbidden,false,'child cannot send parent app requests');assert.equal(requests.length,3);
}finally{await browser.close();server.close();}
