import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright';
import { redesignEntryView, redesignLoginView } from '../functions/portal/redesign-login-view.js';

const ROOT=process.cwd();
const DIST=join(ROOT,'dist');
const PLACEHOLDER='Серверная авторизация будет подключена после утверждения дизайна.';
let authPosts=0;
const authBodies=[];

function mime(path){const e=extname(path).toLowerCase();return e==='.html'?'text/html; charset=utf-8':e==='.js'?'application/javascript; charset=utf-8':e==='.css'?'text/css; charset=utf-8':e==='.svg'?'image/svg+xml':e==='.png'?'image/png':e==='.jpg'||e==='.jpeg'?'image/jpeg':'application/octet-stream'}
function send(res,status,body,type='text/plain; charset=utf-8',headers={}){res.writeHead(status,{'content-type':type,'cache-control':'no-store',...headers});res.end(body)}
function safeDist(pathname){const clean=normalize(pathname).replace(/^([.][.][/\\])+/, '').replace(/^[/\\]+/,'');const full=join(DIST,clean);return full.startsWith(DIST)?full:null}
async function serveStatic(res,pathname){const path=safeDist(pathname);if(!path)return false;try{const s=await stat(path);if(!s.isFile())return false;const b=await readFile(path);send(res,200,b,mime(path));return true}catch{return false}}

const server=http.createServer(async(req,res)=>{
  const u=new URL(req.url||'/', 'http://127.0.0.1');
  if(u.pathname==='/')return serveStatic(res,'/index.html');
  if(u.pathname==='/portal/entry')return send(res,200,redesignEntryView(),'text/html; charset=utf-8');
  if(u.pathname==='/portal/login')return send(res,200,redesignLoginView(),'text/html; charset=utf-8');
  if(/^\/portal\/(?:admin|client|agent|staff)$/.test(u.pathname))return send(res,303,'','text/plain; charset=utf-8',{location:'/portal/login?next='+encodeURIComponent(u.pathname)});
  if(u.pathname==='/portal/auth/login'&&req.method==='POST'){
    authPosts+=1;let body='';for await(const chunk of req)body+=chunk;let parsed=null;try{parsed=JSON.parse(body)}catch{}authBodies.push(parsed);
    return send(res,401,JSON.stringify({ok:false,code:'LOGIN_DENIED'}),'application/json; charset=utf-8');
  }
  if(await serveStatic(res,u.pathname))return;
  send(res,404,'not found');
});
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
const origin=`http://127.0.0.1:${server.address().port}`;

function assert(v,m){if(!v)throw new Error(m)}
async function credentialFrame(page){
  for(let attempt=0;attempt<60;attempt++){
    for(const frame of page.frames()){
      const pwd=frame.locator('input[type="password"],input[name*="pass" i]').first();
      if(await pwd.count()&&await pwd.isVisible().catch(()=>false))return frame;
    }
    await page.waitForTimeout(100);
  }
  return null;
}
async function allText(page){let text='';for(const frame of page.frames())text+='\n'+await frame.locator('body').innerText().catch(()=> '');return text}

let browser;
try{
  browser=await chromium.launch({headless:true, ...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{}),args:['--no-sandbox','--enable-unsafe-swiftshader']});
  const context=await browser.newContext({viewport:{width:1920,height:1080}});
  const page=await context.newPage();
  const errors=[];let phase='public-entry';
  page.on('pageerror',e=>errors.push({phase,message:String(e?.message||e)}));
  await page.goto(origin+'/',{waitUntil:'domcontentloaded',timeout:30000});
  const entry=page.locator('header a[href="/portal/entry"]').filter({hasText:'Личный кабинет'}).last();
  assert(await entry.count(),'public cabinet link does not lead to canonical entry');
  await entry.click();
  await page.waitForURL(origin+'/portal/entry',{timeout:15000});
  assert(await page.locator('body[data-entry="true"]').count(),'canonical entry animation not shown');
  assert(await page.locator('input[type="password"]').count()===0,'credentials exposed before animation');
  assert(authPosts===0,'unexpected credential submission before login');
  await page.waitForURL(origin+'/portal/login',{timeout:25000});
  phase='auth';
  const frame=await credentialFrame(page);assert(frame,'visible canonical credential form not found');
  const pwd=frame.locator('input[type="password"],input[name*="pass" i]').first();
  let id=frame.locator('input[name*="login" i],input[name*="user" i],input[type="email"],input[name*="email" i]').first();
  if(!(await id.count()))id=frame.locator('input[type="text"],input:not([type])').first();
  assert(await id.count(),'identifier input not found');
  let button=frame.locator('button[type="submit"],input[type="submit"]').first();
  if(!(await button.count()))button=frame.getByRole('button',{name:/войти|login|sign in/i}).first();
  assert(await button.count(),'login button not found');
  await id.fill('qa-inline@example.invalid');
  await pwd.fill('wrong-password');
  await button.click();
  for(let i=0;i<30&&!authBodies.some(x=>x?.identifier==='qa-inline@example.invalid');i++)await page.waitForTimeout(100);
  const credentialBody=authBodies.find(x=>x?.identifier==='qa-inline@example.invalid');
  assert(authPosts===1,`expected exactly one credential POST, got ${authPosts}`);
  assert(credentialBody?.identifier==='qa-inline@example.invalid','real auth identifier payload missing');
  assert(credentialBody?.password==='wrong-password','real auth password payload missing');
  await frame.locator('#why.on.er').waitFor({state:'visible',timeout:10000});
  const text=await allText(page);
  assert(!text.includes(PLACEHOLDER),'legacy design-only auth placeholder became visible');
  assert(text.includes('Логин или пароль не подошли. Проверьте и попробуйте ещё раз.'),'real auth denial message did not render');
  assert(await pwd.getAttribute('aria-invalid')==='true','wrong-password field not marked');
  assert(await pwd.inputValue()==='', 'wrong password was not cleared');
  assert(await button.isEnabled(), 'login retry is not available');
  const marker=await page.evaluate(()=>typeof window.RONA_LOGIN==='function').catch(()=>false);
  const frameMarker=await frame.evaluate(()=>typeof window.RONA_LOGIN==='function').catch(()=>false);
  assert(marker||frameMarker,'canonical real auth adapter missing');
  assert(new URL(page.url()).pathname==='/portal/login','rejected credentials caused role redirect');
  // The public page opts into cross-document CSS view transitions; the portal entry does not.
  // Chromium reports this exact transition cancellation, independent of application JS.
  // Permit it only on the public-to-entry navigation, never during the login boundary.
  const expectedTransitionAbort=errors.filter(e=>e.phase==='public-entry'&&e.message==='Transition was aborted because of invalid state. ViewTransition opt-in disabled');
  const unexpected=errors.filter(e=>!expectedTransitionAbort.includes(e));
  assert(unexpected.length===0,'browser page errors: '+JSON.stringify(unexpected));
  assert(expectedTransitionAbort.length<=1,'repeated transition cancellation');
  console.log('HOME_INLINE_REAL_AUTH_BROWSER_QA=PASS');
  console.log(JSON.stringify({origin,authPosts,topMarker:marker,frameMarker,placeholderVisible:false,realDenialVisible:true,entryAnimationPassed:true,expectedTransitionAbort:expectedTransitionAbort.length}));
  await context.close();
}catch(e){console.error('HOME_INLINE_REAL_AUTH_BROWSER_QA=FAIL',e?.stack||e);process.exitCode=1}
finally{if(browser)await browser.close().catch(()=>{});await new Promise(resolve=>server.close(resolve))}
