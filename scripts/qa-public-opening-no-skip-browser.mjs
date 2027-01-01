import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
const root=resolve('dist'),mime={'.html':'text/html;charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.webp':'image/webp','.png':'image/png','.woff':'font/woff','.woff2':'font/woff2','.svg':'image/svg+xml','.json':'application/json'};
const langs=['','en/','zh/','ar/'];
for(const lang of langs)for(const path of ['index.html','pages/home_compact.html','pages/home_large.html']){
 const html=await readFile(resolve(root,lang,path),'utf8'),ini=html.match(/<div class="ini"[^\n]*?<\/div>/)?.[0];
 assert.ok(ini);assert.doesNotMatch(ini,/<button\b/i);assert.match(ini,/<b aria-hidden="true">0<\/b>/);
 assert.match(html,/intro\.js\?v=20270101-no-skip/);assert.match(html,/film\.js\?v=20270101-no-skip/);
}
const server=createServer(async(req,res)=>{const u=new URL(req.url,'http://127.0.0.1'),pathname=u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname,f=resolve(root,'.'+pathname);if(req.method!=='GET'||!f.startsWith(root+sep)){res.writeHead(404);return res.end();}try{res.setHeader('content-type',mime[extname(f)]||'application/octet-stream');res.end(await readFile(f));}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const launch=async gl=>chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage',...(gl?['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:['--disable-webgl'])]});
async function open(browser,motion='no-preference',phone=false){const p=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1024,height:768},reducedMotion:motion}),errors=[],writes=[];p.on('pageerror',e=>errors.push(String(e)));await p.route('**/*',r=>{if(r.request().method()!=='GET'){writes.push(r.request().method());return r.abort()}return r.request().url().startsWith(origin+'/')?r.continue():r.abort()});await p.addInitScript(()=>{
 window.__filmProof={draw:0,phases:[]};for(const ctor of [window.WebGL2RenderingContext,window.WebGLRenderingContext])if(ctor)for(const m of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){const f=ctor.prototype[m];if(!f)continue;ctor.prototype[m]=function(...args){if(this.canvas?.closest?.('.film'))++__filmProof.draw;return f.apply(this,args);};}
 const observe=()=>{const i=document.querySelector('.ini');if(i&&document.documentElement.classList.contains('intro'))__filmProof.phases.push(+i.dataset.s);};setInterval(observe,50);
 });return{p,errors,writes};}
const state=p=>p.evaluate(()=>({intro:document.documentElement.classList.contains('intro'),seen:sessionStorage.getItem('rona-opening'),skip:document.querySelectorAll('.ini button').length,flat:document.querySelector('.film')?.classList.contains('flat'),percent:+(document.querySelector('.ini b')?.textContent||0),...__filmProof}));
const go=(p,path)=>p.goto(origin+path,{waitUntil:'domcontentloaded'});
const noErrors=x=>{assert.deepEqual(x.errors,[]);assert.deepEqual(x.writes,[]);};
let browser;
try{
 browser=await launch(true);
 for(const lang of langs){const x=await open(browser,'no-preference',lang==='zh/'),{p}=x;await go(p,'/'+lang);await p.waitForFunction(()=>__filmProof.draw>0,{},{timeout:20000});const first=await state(p);assert.equal(first.intro,true,JSON.stringify(first));assert.equal(first.skip,0);assert.equal(first.seen,'1');
  if(lang===''){// The former three keyboard paths and old top-right skip area must not end the scene.
   await p.keyboard.press('Escape');await p.keyboard.press('Enter');await p.keyboard.press('Space');await p.mouse.click(1000,45);
   const after=await state(p);assert.equal(after.intro,true,JSON.stringify(after));assert.ok(after.percent<100,JSON.stringify(after));
   await p.waitForFunction(()=>!document.documentElement.classList.contains('intro'),{},{timeout:18000});const end=await state(p);assert.ok(end.draw>first.draw);assert.ok(end.phases.includes(1)&&end.phases.includes(2)&&end.phases.includes(3),JSON.stringify(end));
   // A real navigation from home to another section and via the logo back.
   if(await p.locator('.hd .mb').isVisible())await p.locator('.hd .mb').click();await p.locator('.hd a[href="pages/contacts.html"]').click();await p.waitForURL('**/pages/contacts.html');await p.locator('.hd a.lo').click();await p.waitForURL('**/index.html');const returned=await state(p);assert.equal(returned.intro,false);
   await go(p,'/?intro');assert.equal((await state(p)).intro,false,'query must not replay');
   await p.reload({waitUntil:'domcontentloaded'});assert.equal((await state(p)).intro,false);console.log('OPENING_NO_SKIP_KEYS_FULL_SCENE_RETURN_RELOAD_PASS',JSON.stringify({draws:end.draw,phases:[...new Set(end.phases)]}));
  }
  noErrors(x);await p.close();console.log('OPENING_LOCALE_PASS',lang||'ru',first.draw);
 }
 for(const lang of langs){const x=await open(browser,'no-preference'),{p}=x;await go(p,'/'+lang+'pages/contacts.html');assert.equal((await state(p)).seen,'1');await p.locator('.hd a.lo').click();await p.waitForURL('**/index.html');assert.equal((await state(p)).intro,false);noErrors(x);await p.close();console.log('DIRECT_SECTION_TO_HOME_NO_REPLAY_PASS',lang||'ru');}
 const reduced=await open(browser,'reduce');await go(reduced.p,'/');assert.equal((await state(reduced.p)).intro,false);assert.equal((await state(reduced.p)).seen,'1');await reduced.p.emulateMedia({reducedMotion:'no-preference'});await reduced.p.reload({waitUntil:'domcontentloaded'});assert.equal((await state(reduced.p)).intro,false);noErrors(reduced);await reduced.p.close();console.log('REDUCED_MOTION_NO_REPLAY_PASS');
 await browser.close();browser=await launch(false);const fallback=await open(browser);await go(fallback.p,'/');await fallback.p.waitForSelector('.film.flat',{state:'attached'});const flat=await state(fallback.p);assert.equal(flat.intro,false);assert.equal(flat.skip,0);assert.equal(flat.draw,0);assert.equal(flat.seen,'1');noErrors(fallback);await fallback.p.close();console.log('WEBGL_FALLBACK_PASS');
}finally{await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
