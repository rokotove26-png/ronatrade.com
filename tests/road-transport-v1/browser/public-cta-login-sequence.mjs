import http from 'node:http';
import path from 'node:path';
import {readFile,mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {onRequest} from '../../../functions/portal/[[path]].js';
const dist=path.resolve('dist'),mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.woff2':'font/woff2','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.png':'image/png','.json':'application/json','.mp4':'video/mp4'};
const nativeFetch=globalThis.fetch;let authCalls=0,role='ADMIN';
globalThis.fetch=async (u,opts)=>{const p=new URL(String(u)).pathname;if(p.endsWith('/auth/v1/token')){authCalls++;const body=JSON.parse(opts.body);return body.password==='QA_TEST_OK'?Response.json({access_token:'synthetic-fresh',refresh_token:'synthetic-refresh',expires_in:3600}):Response.json({error:'denied'},{status:401});}if(p.endsWith('/session/authority'))return Response.json({ok:true,authority:'PORTAL_SESSION_AUTHORITY_V1',user:{roles:[role]}});throw Error('Unexpected mocked upstream '+p)};
const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1:'+server.address().port);
 if(u.pathname==='/portal/entry'||u.pathname==='/portal/login'||u.pathname==='/portal/auth/login'){
   let body='';for await(const part of req)body+=part;
   const r=await onRequest({request:new Request(u,{method:req.method,headers:req.headers,...(req.method==='POST'?{body}:{})}),next:()=>{throw Error('Unexpected static route')}});
   res.statusCode=r.status;for(const [k,v] of r.headers){if(k!=='set-cookie')res.setHeader(k,v);}const cookies=r.headers.getSetCookie();if(cookies.length)res.setHeader('set-cookie',cookies);res.end(Buffer.from(await r.arrayBuffer()));return;
 }
 if(['/portal/admin','/portal/client'].includes(u.pathname)){res.writeHead(200,{'content-type':'text/html'});res.end('<html>synthetic destination '+u.pathname+'</html>');return;}
 const file=path.join(dist,u.pathname==='/'?'index.html':u.pathname);const bytes=await readFile(file);res.writeHead(200,{'content-type':mime[path.extname(file)]||'application/octet-stream'});res.end(bytes);
 }catch(e){if(!res.headersSent)res.writeHead(404);res.end('Not found');}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/tmp/chromium',headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader']});
await mkdir('orb-screens',{recursive:true});
try{
 for(const [name,prior,nextRole,target] of [['saved-admin',true,'ADMIN','admin'],['fresh-client',false,'CLIENT','client']]){
  role=nextRole;const ctx=await browser.newContext({viewport:{width:1440,height:900}});if(prior)await ctx.addCookies([{name:'rona_portal_at',value:'synthetic-prior',domain:'127.0.0.1',path:'/portal',httpOnly:true}]);
  const page=await ctx.newPage();await page.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a){return t==='webgl2'?null:original.call(this,t,...a)}});const before=authCalls;await page.goto(base+'/',{waitUntil:'domcontentloaded'});await page.locator('a.cab[href="/portal/entry"]').first().click();await page.waitForURL(/\/portal\/entry$/);
  await page.locator('.orb').waitFor({state:'visible',timeout:5000});assert.equal(authCalls,before);assert.equal(await page.locator('input[type=password]').count(),0);await page.waitForFunction(()=>{const v=document.querySelector('.orb-movie');return v&&v.videoWidth>0&&v.currentTime>0.8},{},{timeout:8000});assert.match(page.url(),/\/portal\/entry$/);await page.screenshot({path:'orb-screens/'+name+'-planet.png'});
  await page.waitForURL(/\/portal\/login$/,{timeout:15000});assert.equal(await page.locator('.orb').count(),0);await page.locator('#email').waitFor({state:'visible'});assert.ok(await page.locator('#email').isVisible());assert.ok(await page.locator('#password').isVisible());assert.equal(authCalls,before);await page.screenshot({path:'orb-screens/'+name+'-form.png'});
  if(prior){await page.locator('#email').fill('qa@example.invalid');await page.locator('#password').fill('QA_BAD');await page.locator('form button[type=submit]').click();await page.locator('.why.on').waitFor({timeout:5000});assert.ok(!await page.locator('.orb').isVisible());assert.match(page.url(),/\/portal\/login$/);assert.equal(authCalls,before+1);}
  await page.locator('#email').fill('qa@example.invalid');await page.locator('#password').fill('QA_TEST_OK');await page.locator('form button[type=submit]').click();
  await page.waitForFunction(()=>document.body.classList.contains('go-way')||document.body.classList.contains('go-in'),{},{timeout:10000});
  assert.match(page.url(),/\/portal\/login$/);await page.waitForTimeout(3000);if(page.url().endsWith('/portal/login'))await page.screenshot({path:'orb-screens/'+name+'-greeting.png'});
  await page.waitForURL(new RegExp('/portal/'+target+'(?:#enter)?$'),{timeout:20000});assert.equal(authCalls,before+(prior?2:1));console.log('PASS',name,'public site CTA -> planet -> credential form -> greeting -> role destination');await ctx.close();
 }
}finally{globalThis.fetch=nativeFetch;await browser.close();server.close();}
