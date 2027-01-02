import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
const root=resolve('dist');
const labels=['Учебная международная топливная логистическая компания с очень длинным зарегистрированным названием','UNIVERSAL SYNTHETIC SOLARIS GRAND INTERNATIONAL PETROLEUM LOGISTICS COMPANY'];
const names=[`Общество с ограниченной ответственностью «${labels[0]}»`,`Совместное предприятие Общество с ограниченной ответственностью «${labels[1]}»`];
const contexts=names.map((legal_name,i)=>({client_id:'QA-'+i,contract_id:'CON-'+i,legal_name,current_external_contract_number:'RN-QA-2026-'+i,contract_status:'ACTIVE'}));
const directory=contexts.map((c,i)=>({...c,source:'AUTHORITATIVE_AUTHORIZED_CONTEXT_DIRECTORY_DB',documents_predicate:'CURRENT_EFFECTIVE_CONTRACTUAL_ONLY',deals_total:i+2,monitoring_deals_total:i,documents_total:i+5}));
const reads=[],writes=[];
const ref=process.env.QA_CLIENT_COMPANIES_REFERENCE,gl=process.env.QA_CLIENT_COMPANIES_WEBGL==='1',native=process.env.QA_CLIENT_COMPANIES_NATIVE==='1';
let reference=false;
const mime={'.html':'text/html;charset=utf-8','.css':'text/css','.js':'text/javascript','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2','.woff':'font/woff','.svg':'image/svg+xml','.json':'application/json','.wasm':'application/wasm'};
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1');
 if(req.method!=='GET'){writes.push(req.method);res.writeHead(405);res.end();return;}
 const send=(data,status=200)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify({ok:status===200,data}));};
 if(u.pathname==='/portal/api/session/authority'){assert.equal(req.headers['x-rona-client-source'],'CASH_HEADER_PROFILE_V1');res.writeHead(200,{'content-type':'application/json'});return res.end(JSON.stringify({ok:true,authority:'PORTAL_SESSION_AUTHORITY_V1',session:{state:'ACTIVE'},user:{roles:['CLIENT'],display_name:'Synthetic authorized user'}}));}
 if(u.pathname.endsWith('/bootstrap'))return send({contexts,...(reference?{selected_context:contexts[0]}:{}),company_directory:directory,company_directory_source:'AUTHORITATIVE_AUTHORIZED_CONTEXT_DIRECTORY_DB',company_directory_documents_predicate:'CURRENT_EFFECTIVE_CONTRACTUAL_ONLY'});
 if(u.pathname.endsWith('/cooperation-status')||u.pathname.endsWith('/context')){
  const ctx=contexts.find(c=>c.client_id===u.searchParams.get('clientId')&&c.contract_id===u.searchParams.get('contractId'));
  if(!ctx)return send({},403);
  if(u.pathname.endsWith('/cooperation-status'))return send({client_id:ctx.client_id,contract_id:ctx.contract_id,suspended:false});
  reads.push(ctx.client_id);return send({projection_contract:'ADMIN_CLIENT_SERVER_V1',contract:ctx,applications:[],deals:[],documents:[],payments:[],prices:[]});
 }
 if(u.pathname.startsWith('/portal/api/'))return send({},404);
 if(ref&&u.pathname.startsWith('/reference/')){const f=resolve(ref,u.pathname.slice(11));if(!f.startsWith(resolve(ref)+sep)){res.writeHead(404);return res.end();}if(u.pathname.endsWith('/firms-demo.js')){res.setHeader('content-type','text/javascript');const full=labels.map((n,i)=>({n,full:names[i],id:contexts[i].client_id,con:contexts[i].current_external_contract_number,from:'',deals:i+2,docs:i+5,pdf:0,use:i===0?1:0}));return res.end('window.FR_DEMO='+JSON.stringify({full,one:[full[0]]}));}try{res.setHeader('content-type',mime[extname(f)]||'application/octet-stream');return res.end(await readFile(f));}catch{res.writeHead(404);return res.end();}}
 const file=resolve(root,'.'+(u.pathname==='/portal/client'?'/portal/client.html':u.pathname));
 if(!file.startsWith(root+sep)){res.writeHead(404);res.end();return;}
 try{res.setHeader('content-type',mime[extname(file)]||'application/octet-stream');res.end(await readFile(file));}catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage',...(gl?['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:['--disable-webgl'])]});
try {
 if(native){
  reference=true;
  const gpuProbe=p=>p.addInitScript(()=>{window.__clientGpu={count:0,linked:false,rgba:null,renderer:null};const proto=WebGL2RenderingContext.prototype,draw=proto.drawArrays;proto.drawArrays=function(...args){const result=draw.apply(this,args);if(this.canvas.id==='G'||this.canvas.hasAttribute('data-firms-metal')){const q=window.__clientGpu;q.count++;if(this.getParameter(this.FRAMEBUFFER_BINDING)===null&&(!q.rgba||q.count%30===0)){q.linked=this.getProgramParameter(this.getParameter(this.CURRENT_PROGRAM),this.LINK_STATUS);const ex=this.getExtension('WEBGL_debug_renderer_info');q.renderer=ex?this.getParameter(ex.UNMASKED_RENDERER_WEBGL):this.getParameter(this.RENDERER);const a=new Uint8Array(4);this.readPixels(Math.floor(this.drawingBufferWidth/2),Math.floor(this.drawingBufferHeight/2),1,1,this.RGBA,this.UNSIGNED_BYTE,a);if(a[3]>0)q.rgba=Array.from(a);}}return result;};});
  const gpuAssert=async p=>{await p.waitForFunction(()=>window.__clientGpu?.linked&&window.__clientGpu?.rgba?.[3]===255,{},{timeout:60000});const q=await p.evaluate(()=>window.__clientGpu);assert.ok(q.count>0&&q.rgba.some((v,i)=>i<3&&v>0),JSON.stringify(q));console.log('CLIENT_GPU_DRAW_PROOF',q);return q;};
  const snap=async(p,n)=>{if(process.env.SCREENSHOT_DIR)await p.screenshot({path:resolve(process.env.SCREENSHOT_DIR,n+'.png'),timeout:25000});};
  const open=async(w,h,locale,reduced)=>{const p=await browser.newPage({viewport:{width:w,height:h},reducedMotion:reduced,hasTouch:w<=900});if(gl)await gpuProbe(p);p.on('pageerror',e=>{throw e});p.on('console',m=>{if(m.type()==='error')console.log('BROWSER',m.text().slice(0,200))});await p.routeWebSocket('**/*',ws=>ws.close());await p.route('**/*',r=>r.request().url().startsWith(origin+'/')&&r.request().method()==='GET'?r.continue():r.abort());await p.goto(origin+'/portal/client?page=firms&lang='+locale);await p.waitForFunction(()=>window.RONA_CLIENT_FIRMS_VIEW?.working===0&&window.RONA_CLIENT_FIRMS_VIEW?.shown.length===2);return p;};
  if(gl&&process.env.QA_CLIENT_COMPANIES_GL_LOSS==='1'){const p=await open(1024,768,'ru','reduce');await p.waitForFunction(()=>window.RONA_CLIENT_FIRMS_VIEW.ready&&!window.RONA_CLIENT_FIRMS_VIEW.flat,{},{timeout:60000});await gpuAssert(p);assert.ok(await p.locator('[data-firms-metal]').evaluate(c=>{const e=c.getContext('webgl2').getExtension('WEBGL_lose_context');if(!e)return false;e.loseContext();return true;}));await p.waitForFunction(()=>window.RONA_CLIENT_FIRMS_VIEW.flat);assert.equal(await p.evaluate(()=>window.RONA_CLIENT_FIRMS_VIEW.working),0);assert.ok(await p.locator('[data-firms-front]').evaluate(c=>c.toDataURL().length>10000));await snap(p,'client-webgl-context-lost-fallback');await p.close();console.log('CLIENT_REDUCED_WEBGL_CONTEXT_LOST_FALLBACK_PASS');}
  else if(gl){const p=await open(1024,768,'ru','no-preference');await p.waitForFunction(()=>window.RONA_CLIENT_FIRMS_VIEW.ready&&!window.RONA_CLIENT_FIRMS_VIEW.flat,{},{timeout:60000});await gpuAssert(p);await p.waitForTimeout(1200);const first=await p.evaluate(()=>window.RONA_CLIENT_FIRMS_VIEW.shown);await snap(p,'client-webgl-1024-first');const before=await p.locator('[data-firms-front]').evaluate(c=>c.toDataURL());await p.waitForTimeout(500);assert.notEqual(before,await p.locator('[data-firms-front]').evaluate(c=>c.toDataURL()),'actual source threads animate');await p.keyboard.press('ArrowRight');await p.waitForFunction(()=>window.RONA_CLIENT_FIRMS_VIEW.selected===1);await p.waitForTimeout(1200);const second=await p.evaluate(()=>window.RONA_CLIENT_FIRMS_VIEW.shown);assert.notEqual(first.find(x=>x.i===0).x,second.find(x=>x.i===0).x);assert.equal(await p.evaluate(()=>window.RONA_CLIENT_FIRMS_VIEW.working),0);assert.equal(await p.evaluate(()=>window.RONA_CLIENT_CONTEXT.getCurrentContext().client_id),'QA-0');await snap(p,'client-webgl-1024-second');await p.locator('#N [data-go=home]').click();await p.waitForFunction(()=>!window.RONA_CLIENT_FIRMS_VIEW.active);assert.equal(await p.locator('#client-firms-scene').isVisible(),false);await p.close();console.log('CLIENT_WEBGL_NATIVE_MOTION_PASS',first,second);}
  else for(const [w,h,locale] of [[1366,768,'ru'],[1024,768,'en'],[390,844,'zh']]){const p=await open(w,h,locale,'reduce');assert.equal(await p.evaluate(()=>window.RONA_CLIENT_FIRMS_VIEW.flat),true);assert.equal(await p.locator('#L h1').innerText(),{ru:'Мои компании',en:'My companies',zh:'我的公司'}[locale]);await p.keyboard.press('ArrowRight');await p.waitForFunction(()=>window.RONA_CLIENT_FIRMS_VIEW.selected===1);assert.equal(await p.locator('#R [data-x=use]').innerText(),{ru:'Работать от неё',en:'Work as this company',zh:'以该公司身份操作'}[locale]);assert.equal(await p.evaluate(()=>window.RONA_CLIENT_FIRMS_VIEW.working),0);await p.keyboard.press('ArrowLeft');await p.waitForFunction(()=>window.RONA_CLIENT_FIRMS_VIEW.selected===0);const r=await p.locator('#client-firms-scene').boundingBox();const x=r.x+r.width/2,y=r.y+r.height*.46;if(w>900){await p.mouse.move(x+50,y);await p.mouse.down();await p.mouse.move(x-55,y,{steps:5});await p.mouse.up();}else {const c=await p.context().newCDPSession(p);await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x+50,y}]});await c.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-55,y}]});await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await c.detach();}await p.waitForFunction(()=>window.RONA_CLIENT_FIRMS_VIEW.selected===1);assert.equal(await p.evaluate(()=>window.RONA_CLIENT_FIRMS_VIEW.working),0);await p.keyboard.press('ArrowLeft');await p.waitForFunction(()=>window.RONA_CLIENT_FIRMS_VIEW.selected===0);await snap(p,'client-localized-'+w+'-'+locale);await p.close();console.log('CLIENT_NATIVE_LOCALE_PASS',w,h,locale);}
  if(ref){const p=await open(1366,768,'ru','reduce');if(gl){await p.waitForFunction(()=>window.RONA_CLIENT_FIRMS_VIEW.ready&&!window.RONA_CLIENT_FIRMS_VIEW.flat,{},{timeout:60000});await gpuAssert(p);}await p.waitForTimeout(500);await snap(p,'client-native-reference-1366');const a=await p.locator('#L').boundingBox();await p.close();const demo=await browser.newPage({viewport:{width:1366,height:768},reducedMotion:'reduce'});if(gl)await gpuProbe(demo);await demo.routeWebSocket('**/*',ws=>ws.close());await demo.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());await demo.goto(origin+'/reference/companies.html');await demo.waitForSelector('#L .firms button');if(gl){await demo.locator('#G.on').waitFor({timeout:60000});await gpuAssert(demo);await demo.waitForTimeout(1500);await demo.setViewportSize({width:1367,height:768});await demo.setViewportSize({width:1366,height:768});}await demo.waitForTimeout(500);await snap(demo,'source-native-reference-1366');const b=await demo.locator('#L').boundingBox();assert.ok(Math.abs(a.x-b.x)<=1&&Math.abs(a.width-b.width)<=1,JSON.stringify({a,b}));console.log('CLIENT_SOURCE_GEOMETRY_PASS',a,b);await demo.close();}
  assert.deepEqual(writes,[]);console.log('CLIENT_COMPANIES_NATIVE_PASS');
 }else {
 for(const [width,height] of [[1920,1080],[1366,768],[1024,768],[720,900],[390,844]]){
  reads.length=0;writes.length=0;
  const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));const attemptedWrites=[];
  await page.routeWebSocket('**/*',ws=>ws.close());await page.route('**/*',r=>{if(r.request().method()!=='GET'){attemptedWrites.push(r.request().method());return r.abort()}return r.request().url().startsWith(origin+'/')?r.continue():r.abort()});
  await page.goto(origin+'/portal/client?page=firms');
  await page.waitForSelector('#L .cf-firms button');
  await page.waitForFunction(()=>window.RONA_CLIENT_FIRMS_VIEW?.shown.length===2);
  assert.equal(await page.locator('.pass,.passes').count(),0);
  assert.equal(await page.locator('#client-firms-scene canvas').count(),2);
  assert.deepEqual(await page.locator('#L .cf-firms button').evaluateAll(nodes=>nodes.map(n=>n.title)),names);
  assert.deepEqual(await page.locator('#L .cf-firms b').allTextContents(),labels);
  let working=-1;
  for(const idx of [0,1,0]){
   await page.locator('#L [data-x="open:'+idx+'"]').click();
   assert.equal(await page.locator('#R h1').innerText(),labels[idx]);
   assert.equal(await page.locator('#R h1').getAttribute('title'),names[idx]);
   assert.equal(await page.locator('#R dt').filter({hasText:'Название'}).locator('xpath=following-sibling::dd[1]').innerText(),names[idx]);
   assert.equal(await page.locator('#R dt').filter({hasText:'Сделок'}).locator('xpath=following-sibling::dd[1]').innerText(),String(idx));
   assert.equal(await page.evaluate(()=>window.RONA_CLIENT_FIRMS_VIEW.working),working);
   assert.equal(await page.evaluate(()=>window.RONA_CLIENT_FIRMS_VIEW.selected),idx);
   if(idx!==working)await page.locator('#R [data-x=use]').click();
   else assert.equal(await page.locator('.cf-now').count(),1);
   working=idx;
   await page.waitForFunction(i=>window.RONA_CLIENT_CONTEXT?.getCurrentContext()?.client_id==='QA-'+i,idx);
   // Explicit selection may switch to the dashboard. Return to the unchanged Companies route.
   if(await page.locator('body').getAttribute('data-lens')!=='firms')await page.locator('#N [data-go=firms]').click();
   await page.waitForSelector('#L .cf-firms button');
   assert.equal(await page.locator('#firm').textContent(),labels[idx]);
   assert.equal(await page.locator('body>.firm').getAttribute('title'),names[idx]);
   await page.waitForFunction(label=>document.querySelector('.me9 .me b')?.textContent===label,labels[idx]);assert.equal(await page.locator('.me9 .me').getAttribute('title'),labels[idx]);assert.equal(await page.locator('body>.firm:visible').count(),0,'approved common tab replaces the duplicate old pill');
  }
  assert.deepEqual(reads,['QA-0','QA-1','QA-0']);
  await assert.rejects(async()=>page.evaluate(()=>window.RONA_CLIENT_CONTEXT.select('NO','NO')));
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.waitForFunction(()=>document.fonts.status==='loaded');await page.locator('.top .logo img').evaluate(e=>e.decode());
  const metrics=await page.evaluate(()=>{
   const rect=x=>x.getBoundingClientRect(),get=s=>document.querySelector(s),style=x=>getComputedStyle(x);
   const header=rect(get('.top')),nav=rect(get('#N')),logo=rect(get('.top .logo')),logoImg=get('.top .logo img'),image=rect(logoImg),who=(()=>{const el=get('.top .who'),r=rect(el);if(r.width)return r;const a=[...el.children].map(rect).filter(x=>x.width&&x.height);return {left:Math.min(...a.map(x=>x.left)),right:Math.max(...a.map(x=>x.right)),top:Math.min(...a.map(x=>x.top)),bottom:Math.max(...a.map(x=>x.bottom))};})(),left=get('#L'),right=get('#R'),badge=get('.me9');
   const boxes=[...document.querySelectorAll('#L .cf-firms b,#L .cf-firms small,#R h1,#R .cf-facts dd,#firm')];
   return {headerBottom:header.bottom,navBottom:nav.bottom,navCentre:(nav.left+nav.right)/2,navLeft:nav.left,navRight:nav.right,whoLeft:who.left,logoWidth:logo.width,logoHeight:logo.height,logoImageWidth:image.width,logoImageHeight:image.height,logoIntrinsicWidth:logoImg.naturalWidth,logoIntrinsicHeight:logoImg.naturalHeight,logoLeft:logo.left,logoRight:logo.right,logoTop:logo.top,logoBottom:logo.bottom,logoControlGap:Math.max(who.left-logo.right,who.top-logo.bottom),leftTop:rect(left).top,rightTop:rect(right).top,rightBottom:rect(right).bottom,
    badgeRight:rect(badge).right,badgeTop:rect(badge).top,badgeBottom:rect(badge).bottom,badgeHeight:rect(badge).height,
    background:style(left).backgroundImage,nameSize:parseFloat(style(get('#L .cf-firms b')).fontSize),titleSize:parseFloat(style(get('#R h1')).fontSize),
    overflow:boxes.filter(x=>x.scrollWidth>x.clientWidth+1).map(x=>x.textContent),
    passCount:document.querySelectorAll('.pass,.passes').length,nativeCount:window.RONA_CLIENT_FIRMS_VIEW.shown.length,hull:window.RONA_CLIENT_FIRMS_VIEW.shown.find(x=>x.i===0)?.hull,leftRight:rect(left).right,rightLeft:rect(right).left,flat:window.RONA_CLIENT_FIRMS_VIEW.flat,bodyWidth:document.documentElement.scrollWidth};
  });
  const upper=Math.max(metrics.headerBottom,metrics.navBottom);
  assert.ok(metrics.leftTop>=upper+14.25 && metrics.rightTop>=upper+14.25,JSON.stringify(metrics));
  if(width>1100||width<=900)assert.ok(Math.abs(metrics.navCentre-width/2)<3,JSON.stringify(metrics));
  else assert.ok(metrics.navLeft>=metrics.logoRight&&metrics.navRight<=metrics.whoLeft,JSON.stringify(metrics));
  // The owner-approved Cash common header uses its own exact source rem; body inset retains normal pixel rounding.
  const headerRem=Math.max(14.2,Math.min(19.6,width*.005+6.4));
  const expectedLogoWidth=width<=640?112:width<=900?132:Math.min(230,Math.max(150,11.2*headerRem));
  assert.ok(Math.abs(metrics.logoWidth-expectedLogoWidth)<=.75&&metrics.logoWidth>=111.25,JSON.stringify(metrics));
  assert.ok(metrics.logoIntrinsicWidth>0&&metrics.logoIntrinsicHeight>0&&Math.abs(metrics.logoHeight-expectedLogoWidth*309/640)<=.75&&Math.abs(metrics.logoImageWidth-metrics.logoWidth)<=.75&&Math.abs(metrics.logoImageHeight-metrics.logoHeight)<=.75,JSON.stringify(metrics));
  assert.ok(metrics.logoLeft>=0&&metrics.logoRight<=width&&metrics.logoTop>=0&&metrics.logoBottom<=metrics.headerBottom+.75&&metrics.logoControlGap>=5,JSON.stringify(metrics));
  assert.ok(metrics.badgeRight<=width-5&&Math.abs(metrics.badgeHeight-headerRem*(width>900&&height<=800?1.615:1.9))<=.75,JSON.stringify(metrics));
  assert.ok(metrics.badgeBottom<=Math.min(metrics.leftTop,metrics.rightTop)-7,JSON.stringify(metrics));
  assert.ok(metrics.badgeTop>=0&&metrics.badgeBottom<=metrics.navBottom&&Math.abs(metrics.badgeBottom-(await page.locator('#N').boundingBox()).y)<=1,JSON.stringify(metrics));
  const sourceRem=Math.max(14.2,Math.min(19.6,width*.005+6.4));
  assert.ok(Math.abs(metrics.nameSize-sourceRem)<.1&&Math.abs(metrics.titleSize-1.55*sourceRem)<.1,JSON.stringify(metrics));
  assert.equal(metrics.overflow.length,0,JSON.stringify(metrics));
  assert.equal(metrics.passCount,0);assert.equal(metrics.nativeCount,2);assert.equal(metrics.flat,true);
  if(width>900)assert.ok(metrics.hull.every(([x])=>x>=metrics.leftRight&&x<=metrics.rightLeft),JSON.stringify(metrics));
  assert.ok(metrics.bodyWidth<=width+1,JSON.stringify(metrics));
  assert.match(metrics.background,/44, 52, 90/);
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
 await strict.routeWebSocket('**/*',ws=>ws.close());await strict.route('**/*',r=>r.request().url().startsWith(origin+'/')&&r.request().method()==='GET'?r.continue():r.abort());
 await strict.goto(origin+'/portal/client?page=firms');
 await strict.waitForSelector('#L .cf-firms button');
 assert.deepEqual(await strict.locator('#L .cf-firms b').allTextContents(),['SYNTHETIC UNQUOTED GRAND',fallback[1]]);
 assert.deepEqual(await strict.locator('#L .cf-firms button').evaluateAll(nodes=>nodes.map(n=>n.title)),fallback);
 await strict.close();console.log('CLIENT_COMPANY_LABEL_AMBIGUOUS_AND_UNQUOTED_FALLBACK_PASS');
 }
} finally {await browser.close();await new Promise(r=>server.close(r));}
