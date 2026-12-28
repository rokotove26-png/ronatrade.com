import http from 'node:http';
import path from 'node:path';
import {readFile,mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const dist=path.resolve('dist'),mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.woff2':'font/woff2','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.json':'application/json','.png':'image/png'};
const calls=[];const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1');const f=u.pathname==='/portal/admin'?path.join(dist,'portal/admin.html'):u.pathname==='/portal/admin-canon-runtime.js'||u.pathname.startsWith('/assets/')?path.join(dist,u.pathname):null;
 if(f){res.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});res.end(await readFile(f));return;}
 calls.push([req.method,u.pathname]);res.writeHead(403,{'content-type':'application/json'});res.end('{"ok":false}');
 }catch(e){if(!res.headersSent)res.writeHead(404);res.end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader']});
const nav=['home','prices','applications','deals','payments','monitoring','accounting','access','agent-settlements','messages','analytics','market-news'];
await mkdir('admin-shell-screens',{recursive:true});
try{
 for(const [width,height] of [[1440,900],[1366,768],[1024,768],[390,844]]){
 const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'});const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port+'/portal/admin',{waitUntil:'domcontentloaded'});
 await page.locator('#N [data-page]').first().waitFor({timeout:15000});
 assert.deepEqual(await page.locator('#N [data-page]').evaluateAll(x=>x.map(n=>n.dataset.page)),nav);
 for(const id of nav){
  const button=page.locator('#N [data-page="'+id+'"]');await button.scrollIntoViewIfNeeded();await button.click();
  await page.waitForFunction(pageId=>document.body.id==='page-'+pageId&&document.body.dataset.state==='setup',id,{timeout:10000});
  assert.equal(await page.locator('#C .hold h2').textContent(),'Раздел подготовлен');
  assert.equal(await page.locator('#C [data-real], #R [data-real], #L [data-real]').count(),0);
  assert.equal(await page.locator('#R').textContent(),'');
  assert.doesNotMatch(await page.locator('main').innerText(),/DEMO-|Клиент А|Демо|850 USD|Загружаем/);
  const dim=await page.evaluate(()=>({w:document.documentElement.scrollWidth,i:innerWidth}));assert.ok(dim.w<=dim.i+2,'horizontal overflow '+id+' '+width);
  if(['home','deals','accounting'].includes(id))await page.screenshot({path:'admin-shell-screens/'+id+'-'+width+'.png'});
 }
 if(width===390){for(const [lang,heading] of [['en','Section ready'],['zh','页面已就绪']]){await page.goto('http://127.0.0.1:'+server.address().port+'/portal/admin?lang='+lang,{waitUntil:'domcontentloaded'});await page.locator('#C .hold h2').waitFor({state:'visible'});assert.equal(await page.locator('#C .hold h2').textContent(),heading);}console.log('PASS EN and 中文 setup states');}
 assert.deepEqual(errors,[]);await ctx.close();console.log('PASS original 12 navigation sections, honest unconnected state, no demo/actions, '+width+'×'+height);
 }
 assert.deepEqual(calls,[],'clean shell issued no business requests');
}finally{await browser.close();server.close();}
