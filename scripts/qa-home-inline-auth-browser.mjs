import { readFile, stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

// Exercise the emitted v2 public UI and its unchanged canonical auth loader.
// Route every request to local build bytes or an explicit mock: no live service,
// no real credentials, no script injection, and no externally routed navigation.
const DIST=resolve('dist');
const origin='https://rona-ci.invalid';
const PLACEHOLDER='Серверная авторизация будет подключена после утверждения дизайна.';
const cases=[['ru','/pages/home_compact.html?layout=compact'],['en','/en/'],['zh','/zh/'],['ar','/ar/']];
const mime=path=>({'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2'}[extname(path)]||'application/octet-stream');
async function fileFor(pathname){
  const clean=resolve(DIST,'.'+pathname);
  assert(clean===DIST||clean.startsWith(DIST+sep),'local fixture path escapes dist');
  for(const candidate of [clean,resolve(clean,'index.html'),clean+'.html']){
    const metadata=await stat(candidate).catch(()=>null);
    if(metadata?.isFile())return candidate;
  }
  return null;
}
let browser;
try {
  const localExecutable=process.env.RONA_QA_CHROMIUM_EXECUTABLE;
  let visited=0;
  for(const [lang,path] of cases)for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
    browser=await chromium.launch({headless:true,...(localExecutable?{executablePath:localExecutable,args:['--no-sandbox','--disable-gpu','--disable-webgl','--no-zygote','--single-process']}: {})});
    const context=await browser.newContext({viewport,reducedMotion:'reduce'});
    const page=await context.newPage();
    const posts=[],errors=[],unexpected=[];
    let mode='deny';
    page.on('pageerror',e=>errors.push(String(e.message||e)));
    await page.route('**/*',async route=>{
      const req=route.request(),u=new URL(req.url());
      if(u.origin!==origin){unexpected.push('external request');return route.abort()}
      if(u.pathname==='/portal/auth/login'&&req.method()==='POST'){
        const body=req.postDataJSON();posts.push({body,headers:req.headers()});
        const reply=mode==='deny'?{ok:false,code:'LOGIN_DENIED'}:mode==='unsafe'?{ok:true,redirect:'https://other.invalid/portal/admin'}:{ok:true,redirect:'/portal/admin'};
        return route.fulfill({status:mode==='deny'?401:200,contentType:'application/json',body:JSON.stringify(reply)});
      }
      if(req.method()!=='GET'){unexpected.push(req.method()+' '+u.pathname);return route.abort()}
      if(u.pathname==='/portal/admin'&&mode==='allow')return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><style>@view-transition{navigation:auto}</style><title>Local mock account</title><p id="success">Mock account</p>'});
      if(u.pathname.startsWith('/portal/')){unexpected.push('unexpected portal navigation '+u.pathname);return route.abort()}
      const file=await fileFor(u.pathname);
      if(!file){unexpected.push('missing local fixture '+u.pathname);return route.fulfill({status:404,body:'not found'})}
      return route.fulfill({status:200,contentType:mime(file),body:await readFile(file)});
    });
    await page.goto(origin+path,{waitUntil:'domcontentloaded'});
    const modal=page.locator('#rona-v2-portal-login');
    await modal.waitFor({state:'attached'});
    assert.equal(await modal.isVisible(),false,'credentials unexpectedly visible before click');
    const opener=page.locator('a.cab[href="/portal/login"]:visible').first();
    await opener.click();
    await modal.waitFor({state:'visible'});
    const id=modal.locator('input[name="login"]'),pwd=modal.locator('input[name="password"]'),submit=modal.locator('button[type="submit"]');
    await id.waitFor({state:'visible'});await pwd.waitFor({state:'visible'});
    await page.waitForFunction(()=>window.__RONA_G82_HOME_INLINE_AUTH_V2__===true&&!document.querySelector('#rona-v2-portal-login button[type=submit]').disabled);
    assert.equal(page.url(),origin+path,'click must not open the role chooser');
    assert.equal(posts.length,0,'no credentials submitted by opening dialog');
    assert.equal(await page.locator('script[src*="portal-real-auth-entry-v1.js"]').count(),0,'retired redirect shim loaded');
    const identifier='qa-inline@example.invalid',password='qa-synthetic-password';
    const sendAuth=async(expected)=>{
      await id.fill(identifier);await pwd.fill(password);await submit.click();
      await page.waitForFunction(()=>!document.querySelector('#rona-v2-portal-login button[type=submit]')?.disabled);
      assert.equal(posts.length,expected,'expected one POST per explicit submit');
      assert.deepEqual(posts.at(-1).body,{identifier,password},'canonical credentials payload mismatch');
      assert.equal(posts.at(-1).headers.referer,undefined,'credential request must not leak referrer');
    };
    const status=modal.locator('[data-rona-inline-auth-status="g82-v2"]');
    await sendAuth(1);await status.waitFor({state:'visible'});
    assert.match(await status.innerText(),/Неверный логин или пароль/);
    assert.equal(await pwd.inputValue(),'','denied password not cleared');
    assert.equal(await page.url(),origin+path,'denial must stay in modal');
    assert(!((await modal.innerText()).includes(PLACEHOLDER)),'legacy placeholder visible');
    mode='unsafe';await sendAuth(2);await status.waitFor({state:'visible'});
    assert.match(await status.innerText(),/Не удалось определить разрешённый кабинет/);
    assert.equal(await page.url(),origin+path,'cross-origin redirect must be denied');
    assert.equal(await pwd.inputValue(),'','unsafe response password not cleared');
    await modal.locator('.x').click();await modal.waitFor({state:'hidden'});
    await opener.click();await modal.waitFor({state:'visible'});
    assert.equal(await pwd.inputValue(),'','closed modal retained credentials');
    mode='allow';await id.fill(identifier);await pwd.fill(password);
    await Promise.all([page.waitForURL(origin+'/portal/admin'),submit.click()]);
    assert.equal(posts.length,3,'success must submit once');
    assert.deepEqual(posts.at(-1).body,{identifier,password});
    assert.equal(posts.at(-1).headers.referer,undefined);
    await page.locator('#success').waitFor({state:'visible'});
    assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0,'auth credentials must not use browser storage');
    assert.deepEqual(unexpected,[],'unmocked request or navigation');assert.deepEqual(errors,[],'browser page errors');
    console.log(`HOME_INLINE_REAL_AUTH_BROWSER_QA_CASE=PASS lang=${lang} width=${viewport.width} posts=3`);visited++;
    await context.close();await browser.close();browser=null;
  }
  assert.equal(visited,8);console.log('HOME_INLINE_REAL_AUTH_BROWSER_QA=PASS');
}catch(e){console.error('HOME_INLINE_REAL_AUTH_BROWSER_QA=FAIL',e?.stack||e);process.exitCode=1;}
finally{if(browser)await browser.close().catch(()=>{});}
