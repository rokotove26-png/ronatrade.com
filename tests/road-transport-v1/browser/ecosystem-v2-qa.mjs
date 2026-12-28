import http from 'node:http';
import path from 'node:path';
import {readFile,mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const dist=path.resolve('dist'),mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.woff2':'font/woff2','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.json':'application/json','.png':'image/png'};
const calls=[];const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1');if(u.pathname==='/portal/admin-authority/companies/register'&&req.method==='GET'){res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({ok:true,data:{clients:[]}}));return;}const f=/^\/portal\/(admin|client|agent)$/.test(u.pathname)?path.join(dist,u.pathname+'.html'):u.pathname==='/portal/admin-canon-runtime.js'||u.pathname.startsWith('/assets/')?path.join(dist,u.pathname):null;
 if(f){res.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});res.end(await readFile(f));return;}
 calls.push([req.method,u.pathname]);res.writeHead(403,{'content-type':'application/json'});res.end('{"ok":false}');
 }catch(e){if(!res.headersSent)res.writeHead(404);res.end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader']});

const expected={admin:12,client:10,agent:10};
await mkdir('ecosystem-v2-screens',{recursive:true});
try {
 for(const [width,height] of [[1440,900],[1366,768],[1024,768],[390,844]]){
  await Promise.all(Object.entries(expected).map(async([role,count])=>{
   const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'});const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400&&r.url().includes('/assets/'))errors.push(r.status()+' '+r.url())});
   const base='http://127.0.0.1:'+server.address().port+'/portal/'+role;
   await page.goto(base,{waitUntil:'domcontentloaded'});
   await page.locator('#N [data-go]').first().waitFor({timeout:10000});
   assert.equal(await page.locator('#N [data-go]').count(),count);
   const ids=await page.locator('#N [data-page]').evaluateAll(x=>x.map(n=>n.dataset.page));
   for(const id of ids){
    const button=page.locator('#N [data-page="'+id+'"]');await button.scrollIntoViewIfNeeded();await button.click();
    assert.equal(await page.locator('body').getAttribute('id'),'page-'+id);
    if(role==='admin'){const hs={home:'Активных сделок нет',prices:'Прайс не опубликован',applications:'Заявок нет',deals:'Сделок нет',payments:'Платежей нет',monitoring:'Груза в пути нет',accounting:'Операций нет',access:'Клиентов нет','agent-settlements':'Расчётов с агентами нет',messages:'Сообщений нет',analytics:'Котировок нет','market-news':'Свежих новостей нет'};await page.getByRole('heading',{name:hs[id],exact:true}).waitFor();if(id==='access')assert.ok(await page.getByText('Новая компания',{exact:true}).first().isVisible());}else assert.equal(await page.locator('#C .hold h2').textContent(),'Раздел подготовлен');
    assert.doesNotMatch(await page.locator('main').innerText(),/DEMO-|Клиент А|Демо|850 USD|Загружаем/);
    const dim=await page.evaluate(()=>({w:document.documentElement.scrollWidth,i:innerWidth}));assert.ok(dim.w<=dim.i+2,'horizontal overflow '+role+' '+id+' '+width);
    if(id==='home'||id==='deals')await page.screenshot({path:'ecosystem-v2-screens/'+role+'-'+id+'-'+width+'.png'});
   }
   if(role==='agent'){await page.locator('[data-go="me"]').click();assert.equal(await page.locator('body').getAttribute('id'),'page-profile');}
   if(width===390){for(const [lang,heading] of [['en','Section ready'],['zh','页面已就绪']]){await page.goto(base+'?lang='+lang,{waitUntil:'domcontentloaded'});await page.locator('#C .hold h2').waitFor({state:'visible'});if(role!=='admin')assert.equal(await page.locator('#C .hold h2').textContent(),heading);else assert.ok((await page.locator('#C .hold h2').textContent()).length>0);}}
   assert.deepEqual(errors,[]);await ctx.close();console.log('PASS '+role+' '+width+'×'+height);
  }));
 }
 assert.deepEqual(calls,[],'no business calls');
}finally{await browser.close();server.close();}
