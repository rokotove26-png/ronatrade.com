import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
const root=resolve('dist'),mime={'.html':'text/html;charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff','.json':'application/json','.wasm':'application/wasm'};
const server=createServer(async(req,res)=>{
 if(req.method!=='GET'){res.writeHead(405);res.end();return;}
 const u=new URL(req.url,'http://127.0.0.1'),path=u.pathname.endsWith('/contacts')?u.pathname+'.html':u.pathname,f=resolve(root,'.'+path);
 if(!f.startsWith(root+sep)){res.writeHead(404);res.end();return;}
 try{res.setHeader('content-type',mime[extname(f)]||'application/octet-stream');res.end(await readFile(f));}catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-webgl']});
try {
 const cases=[...['','en/','zh/','ar/'].flatMap(lang=>[[lang,1440,900],[lang,390,844]]),['',320,840],['ar/',320,840]];
 for(const [lang,width,height] of cases){
  const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'}),writes=[],errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',r=>{if(r.request().method()!=='GET'){writes.push(r.request().method());return r.abort()}if(r.request().url()===origin+'/assets/v2/rona-online-call-capability.mjs')return r.fulfill({contentType:'text/javascript',body:`export const createCapability=()=>({mode:'public'});export const makeCallController=()=>{throw Error('Call must never start in visual QA')};`});return r.request().url().startsWith(origin+'/')?r.continue():r.abort();});
  await page.goto(origin+'/'+lang+'pages/contacts.html',{waitUntil:'domcontentloaded'});
  await page.locator('.contact-telegram').scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>document.querySelector('.contact-qr img')?.complete&&document.querySelector('.contact-qr img').naturalWidth===414);
  await page.waitForFunction(()=>document.fonts.status==='loaded');
  await page.locator('.rona-online-call--floating').waitFor({state:'visible'});
  const data=await page.evaluate(()=>{
   const q=s=>document.querySelector(s),box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}},a=q('.con'),card=q('.contact-telegram'),row=q('.contact-phone-messenger'),phone=q('a[href="tel:+79857182539"]'),wa=q('.contact-messenger-wa'),img=q('.contact-qr img'),style=getComputedStyle(card);
   const other=[...a.children].filter(x=>x!==card).map(box);
   const overlaps=(x,y)=>Math.min(x.right,y.right)-Math.max(x.x,y.x)>1&&Math.min(x.bottom,y.bottom)-Math.max(x.y,y.y)>1;
   return {card:box(card),row:box(row),phone:box(phone),wa:box(wa),qr:box(img),bodyWidth:document.documentElement.scrollWidth,
    email:box(q('.con a[data-mail]')),address:box(q('.con>p')),floating:box(q('.rona-online-call--floating')),inlineVisible:getComputedStyle(q('.rona-online-call--inline')).display!=='none',visibleCalls:[...document.querySelectorAll('.rona-online-call')].filter(e=>e.getClientRects().length).length,inside:box(a),overlap:other.some(x=>overlaps(x,box(card))),phoneOverlap:overlaps(box(phone),box(wa)),style:style.backgroundColor,
    tel:[...a.querySelectorAll('a[href^="tel:"]')].map(e=>e.getAttribute('href')),
    waHref:wa.getAttribute('href'),tgHref:card.getAttribute('href'),handle:q('.contact-telegram-handle').textContent,
    qrNatural:[img.naturalWidth,img.naturalHeight],qrAlt:img.alt,waText:wa.textContent.trim(),lang:document.documentElement.lang};
  });
  assert.equal(data.waHref,'https://wa.me/79857182539');assert.equal(data.tgHref,'https://t.me/RonaTrade');
  assert.equal(data.handle,'@RonaTrade');assert.equal(data.waText,'WhatsApp');
  assert.deepEqual(data.tel,['tel:+996778883388','tel:+79857182539','tel:+79103499463','tel:+19432059281']);
  assert.deepEqual(data.qrNatural,[414,447]);assert.ok(data.qrAlt);
  assert.ok(data.card.w>0&&data.card.x>=-1&&data.card.right<=width+1&&data.qr.w>=110,JSON.stringify(data));
  assert.ok(Math.abs(data.qr.w/data.qr.h-414/447)<.02,JSON.stringify(data));
  assert.equal(data.overlap,false,JSON.stringify(data));assert.equal(data.phoneOverlap,false,JSON.stringify(data));
  assert.ok(data.bodyWidth<=width+1,JSON.stringify(data));assert.match(data.style,/255, 255, 255/);
  assert.ok(data.card.y>=data.email.bottom+10&&data.address.y>=data.card.bottom+10,JSON.stringify(data));
  assert.equal(data.inlineVisible,false);assert.equal(data.visibleCalls,1);assert.ok(data.floating.right>=width-30&&data.floating.bottom>=height-30,JSON.stringify(data));
  await page.locator('.rona-online-call--floating').click();await page.locator('#rona-online-call-dialog[open]').waitFor();
  assert.equal(await page.locator('.rona-online-call-modal__action').isDisabled(),true);
  await page.locator('.rona-online-call-modal__close').click();assert.equal(await page.locator('#rona-online-call-dialog').evaluate(d=>d.open),false);
  assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  console.log('PUBLIC_MESSENGERS_BROWSER_PASS',lang||'ru/',width,height,JSON.stringify(data));
  if(process.env.SCREENSHOT_DIR&&(lang===''||lang==='ar/')&&width!==320){
   await mkdir(process.env.SCREENSHOT_DIR,{recursive:true});
   await page.evaluate(()=>window.scrollTo(0,0));await page.locator('.con').scrollIntoViewIfNeeded();
   await page.waitForFunction(()=>getComputedStyle(document.querySelector('.con')).opacity==='1');
   await page.locator('.hero-con').screenshot({path:resolve(process.env.SCREENSHOT_DIR,(lang||'ru/').replace('/','')+'-'+width+'.png'),animations:'disabled'});
  }
  await page.close();
 }
} finally {await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
