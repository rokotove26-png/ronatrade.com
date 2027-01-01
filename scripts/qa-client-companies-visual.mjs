import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
const root=resolve('dist');
const labels=['Учебная международная топливная логистическая компания с очень длинным зарегистрированным названием','UNIVERSAL SYNTHETIC SOLARIS GRAND INTERNATIONAL PETROLEUM LOGISTICS COMPANY'];
const names=[`Общество с ограниченной ответственностью «${labels[0]}»`,`Совместное предприятие Общество с ограниченной ответственностью «${labels[1]}»`];
const contexts=names.map((legal_name,i)=>({client_id:'QA-'+i,contract_id:'CON-'+i,legal_name,current_external_contract_number:'RN-QA-2026-'+i,contract_status:'ACTIVE'}));
const directory=contexts.map((c,i)=>({...c,source:'AUTHORITATIVE_AUTHORIZED_CONTEXT_DIRECTORY_DB',documents_predicate:'CURRENT_EFFECTIVE_CONTRACTUAL_ONLY',deals_total:i+2,documents_total:i+5}));
const reads=[],writes=[];
const mime={'.html':'text/html;charset=utf-8','.css':'text/css','.js':'text/javascript','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2','.woff':'font/woff','.svg':'image/svg+xml','.json':'application/json','.wasm':'application/wasm'};
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1');
 if(req.method!=='GET'){writes.push(req.method);res.writeHead(405);res.end();return;}
 const send=(data,status=200)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify({ok:status===200,data}));};
 if(u.pathname.endsWith('/bootstrap'))return send({contexts,company_directory:directory,company_directory_source:'AUTHORITATIVE_AUTHORIZED_CONTEXT_DIRECTORY_DB',company_directory_documents_predicate:'CURRENT_EFFECTIVE_CONTRACTUAL_ONLY'});
 if(u.pathname.endsWith('/cooperation-status')||u.pathname.endsWith('/context')){
  const ctx=contexts.find(c=>c.client_id===u.searchParams.get('clientId')&&c.contract_id===u.searchParams.get('contractId'));
  if(!ctx)return send({},403);
  if(u.pathname.endsWith('/cooperation-status'))return send({client_id:ctx.client_id,contract_id:ctx.contract_id,suspended:false});
  reads.push(ctx.client_id);return send({projection_contract:'ADMIN_CLIENT_SERVER_V1',contract:ctx,applications:[],deals:[],documents:[],payments:[],prices:[]});
 }
 if(u.pathname.startsWith('/portal/api/'))return send({},404);
 const file=resolve(root,'.'+(u.pathname==='/portal/client'?'/portal/client.html':u.pathname));
 if(!file.startsWith(root+sep)){res.writeHead(404);res.end();return;}
 try{res.setHeader('content-type',mime[extname(file)]||'application/octet-stream');res.end(await readFile(file));}catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-webgl']});
try {
 for(const [width,height] of [[1440,900],[1180,800],[720,900],[390,844]]){
  reads.length=0;writes.length=0;
  const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));const attemptedWrites=[];
  await page.route('**/*',r=>{if(r.request().method()!=='GET'){attemptedWrites.push(r.request().method());return r.abort()}return r.request().url().startsWith(origin+'/')?r.continue():r.abort()});
  await page.goto(origin+'/portal/client?page=firms');
  await page.waitForSelector('.passes .pass');
  assert.equal(await page.locator('.pass').count(),2);
  assert.deepEqual(await page.locator('#L .deal').evaluateAll(nodes=>nodes.map(n=>n.title)),names);
  assert.deepEqual(await page.locator('.pass').evaluateAll(nodes=>nodes.map(n=>n.title)),names);
  assert.deepEqual(await page.locator('#L .deal b').allTextContents(),labels);
  assert.deepEqual(await page.locator('.pass b').allTextContents(),labels);
  for(const idx of [0,1,0]){
   await page.locator('#L [data-x="open:'+idx+'"]').click();
   assert.equal(await page.locator('#R h1').innerText(),labels[idx]);
   assert.equal(await page.locator('#R h1').getAttribute('title'),names[idx]);
   assert.equal(await page.locator('#R dt').filter({hasText:'Название'}).locator('xpath=following-sibling::dd[1]').innerText(),names[idx]);
   assert.equal(await page.locator('#R dt').filter({hasText:'Сделок'}).locator('xpath=following-sibling::dd[1]').innerText(),String(idx+2));
   await page.locator('#R [data-x=use]').click();
   await page.waitForFunction(i=>window.RONA_CLIENT_CONTEXT?.getCurrentContext()?.client_id==='QA-'+i,idx);
   // Explicit selection may switch to the dashboard. Return to the unchanged Companies route.
   if(await page.locator('body').getAttribute('data-lens')!=='firms')await page.locator('#N [data-go=firms]').click();
   await page.waitForSelector('#L .deal');
   assert.equal(await page.locator('#firm').textContent(),labels[idx]);
   assert.equal(await page.locator('body>.firm').getAttribute('title'),names[idx]);
  }
  assert.deepEqual(reads,['QA-0','QA-1','QA-0']);
  await assert.rejects(async()=>page.evaluate(()=>window.RONA_CLIENT_CONTEXT.select('NO','NO')));
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.waitForFunction(()=>document.fonts.status==='loaded');await page.locator('.top .logo img').evaluate(e=>e.decode());
  const metrics=await page.evaluate(()=>{
   const rect=x=>x.getBoundingClientRect(),get=s=>document.querySelector(s),style=x=>getComputedStyle(x);
   const header=rect(get('.top')),nav=rect(get('#N')),logo=rect(get('.top .logo')),logoImg=get('.top .logo img'),image=rect(logoImg),who=rect(get('.top .who')),left=get('#L'),right=get('#R'),badge=get('body>.firm');
   const boxes=[...document.querySelectorAll('#L .deal b,#L .deal small,#R h1,#R .facts dd,#firm')];
   return {headerBottom:header.bottom,navBottom:nav.bottom,navCentre:(nav.left+nav.right)/2,logoWidth:logo.width,logoHeight:logo.height,logoImageWidth:image.width,logoImageHeight:image.height,logoIntrinsicWidth:logoImg.naturalWidth,logoIntrinsicHeight:logoImg.naturalHeight,logoLeft:logo.left,logoRight:logo.right,logoTop:logo.top,logoBottom:logo.bottom,logoControlGap:Math.max(who.left-logo.right,who.top-logo.bottom),leftTop:rect(left).top,rightTop:rect(right).top,rightBottom:rect(right).bottom,
    badgeRight:rect(badge).right,badgeTop:rect(badge).top,badgeBottom:rect(badge).bottom,badgeHeight:rect(badge).height,
    background:style(left).backgroundImage,nameSize:parseFloat(style(get('#L .deal b')).fontSize),titleSize:parseFloat(style(get('#R h1')).fontSize),
    overflow:boxes.filter(x=>x.scrollWidth>x.clientWidth+1).map(x=>x.textContent),
    passCount:document.querySelectorAll('.pass').length,passTransform:style(get('.pass.on')).transform,bodyWidth:document.documentElement.scrollWidth};
  });
  const upper=Math.max(metrics.headerBottom,metrics.navBottom);
  assert.ok(metrics.leftTop>=upper+15 && metrics.rightTop>=upper+15,JSON.stringify(metrics));
  assert.ok(Math.abs(metrics.navCentre-width/2)<3,JSON.stringify(metrics));
  const expectedLogoWidth=width<=900?112:Math.min(224,Math.max(180,width*.133));
  assert.ok(Math.abs(metrics.logoWidth-expectedLogoWidth)<=.75&&metrics.logoWidth>=111.25,JSON.stringify(metrics));
  assert.ok(metrics.logoIntrinsicWidth>0&&metrics.logoIntrinsicHeight>0&&Math.abs(metrics.logoHeight-expectedLogoWidth*309/640)<=.75&&Math.abs(metrics.logoImageWidth-metrics.logoWidth)<=.75&&Math.abs(metrics.logoImageHeight-metrics.logoHeight)<=.75,JSON.stringify(metrics));
  assert.ok(metrics.logoLeft>=0&&metrics.logoRight<=width&&metrics.logoTop>=0&&metrics.logoBottom<=metrics.headerBottom+.75&&metrics.logoControlGap>=5,JSON.stringify(metrics));
  assert.ok(metrics.badgeRight<=width-5&&metrics.badgeHeight<=52,JSON.stringify(metrics));
  assert.ok(metrics.badgeBottom<=Math.min(metrics.leftTop,metrics.rightTop)-7,JSON.stringify(metrics));
  if(width<=900)assert.ok(metrics.badgeTop>=metrics.navBottom+7,JSON.stringify(metrics));
  assert.ok(metrics.nameSize>=15&&metrics.titleSize>=23);
  assert.equal(metrics.overflow.length,0,JSON.stringify(metrics));
  assert.equal(metrics.passCount,2);assert.notEqual(metrics.passTransform,'none');
  assert.ok(metrics.bodyWidth<=width+1,JSON.stringify(metrics));
  assert.match(metrics.background,/29, 48, 66/);
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(attemptedWrites,[]);
  console.log('CLIENT_COMPANIES_VISUAL_PASS',width,height,JSON.stringify(metrics));
  if(process.env.SCREENSHOT_DIR){await mkdir(process.env.SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:resolve(process.env.SCREENSHOT_DIR,width+'x'+height+'.png'),fullPage:true,animations:'disabled'});}
  await page.close();
 }
 // Explicit unquoted legal forms may be removed; ambiguous quotation
 // remains exact, with full original names retained in hover and facts.
 const fallback=['ООО SYNTHETIC UNQUOTED GRAND','ООО «SYNTHETIC» «SECOND»'];
 for(let i=0;i<2;i++){contexts[i].legal_name=fallback[i];directory[i].legal_name=fallback[i];}
 const strict=await browser.newPage({reducedMotion:'reduce'});
 await strict.route('**/*',r=>r.request().url().startsWith(origin+'/')&&r.request().method()==='GET'?r.continue():r.abort());
 await strict.goto(origin+'/portal/client?page=firms');
 await strict.waitForSelector('.passes .pass');
 assert.deepEqual(await strict.locator('#L .deal b').allTextContents(),['SYNTHETIC UNQUOTED GRAND',fallback[1]]);
 assert.deepEqual(await strict.locator('.pass b').allTextContents(),['SYNTHETIC UNQUOTED GRAND',fallback[1]]);
 assert.deepEqual(await strict.locator('#L .deal').evaluateAll(nodes=>nodes.map(n=>n.title)),fallback);
 await strict.close();console.log('CLIENT_COMPANY_LABEL_AMBIGUOUS_AND_UNQUOTED_FALLBACK_PASS');
} finally {await browser.close();await new Promise(r=>server.close(r));}
