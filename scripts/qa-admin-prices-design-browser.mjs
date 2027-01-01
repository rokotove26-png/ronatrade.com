import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,existsSync,statSync,mkdirSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {nativeMarketFixture} from '../tests/fixtures/market-terminal-synthetic-v1.mjs';
// Real admin shell with isolated fixtures and no external network or real writes.
const root=resolve(process.env.QA_ASSET_ROOT||'dist/assets/portal-ecosystem-v2'),prefix='/assets/portal-ecosystem-v2/';
const own=resolve(process.env.QA_ADMIN_ASSETS||root),shared=resolve(process.env.QA_SHARED_ASSETS||root);
const ownFiles=new Set(['ecosystem-stage.js','admin-prices-design-v1.css']);
const sharedFiles=new Set(['prices-hall-design-v1.webp','role-prices-design-v1.js','market-terminal-v1.js']);
const html=readFileSync(process.env.QA_ADMIN_HTML||'dist/portal/admin.html','utf8');
const csp=readFileSync('functions/portal/admin.js','utf8').match(/const ADMIN_CSP="([^"]+)"/)?.[1];assert.ok(csp);
const mime={'.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.woff':'font/woff','.woff2':'font/woff2','.json':'application/json','.wasm':'application/wasm'};
for(const n of [...ownFiles,...sharedFiles].filter(x=>x.endsWith('.js')||x.endsWith('.css'))){const base=ownFiles.has(n)?own:shared,hash=createHash('sha256').update(readFileSync(resolve(base,n))).digest('hex').slice(0,16);assert.ok(html.includes(n+'?v='+hash),n+' exact stamp');}
const base={revision:1,status:'DRAFT',createdAt:'2030-07-01T00:00:00Z',product:'СУГ · QA',producer:'Завод QA 3',supplier:'QA INTERNAL ONLY',currency:'USD',unit:'TONNE',transport:'RAIL',minimumWagons:1,originCountryCode:'BY',destinationCountryCode:'UZ',destination:'ст. Сарыагаш',border:null,basis:'DAP',formula:null,fixedPrice:'640',paymentDeadlineBankingDays:null,validFrom:'2030-07-01',validTo:'2030-07-30',buyerPayments:[{advancePercent:100,balancePercent:0,balanceTrigger:'PREPAYMENT'}],supplierPayment:{advancePercent:20,balancePercent:80,balanceTrigger:null},qualityPassportRegistryId:null,sourceReference:null,sourceDate:null};
const id=n=>String(n).repeat(8)+'-1111-4111-8111-111111111111';
const fixed={...base,id:id(1)};
const formula={...base,id:id(2),product:'ЭКО-93 · QA',producer:'Завод QA 1',originCountryCode:'TM',destination:'ст. Фарап',formula:{indexCode:'QA_INDEX1',purchasePremium:'99.654321',salePremium:'280',pricingDateBasis:'SHIPMENT_DATE'},fixedPrice:null,buyerPayments:[{advancePercent:20,balancePercent:80,balanceTrigger:'DAP_DELIVERY'},{advancePercent:0,balancePercent:100,balanceTrigger:'DAP_DELIVERY'}]};
const other={...formula,id:id(3),producer:'Завод QA 2',originCountryCode:'KZ',destination:'ст. Сарыагаш',formula:{...formula.formula,salePremium:'265'}};
const road={...fixed,id:id(4),transport:'ROAD',minimumWagons:null,producer:'Завод QA Auto',fixedPrice:'675'};
const expired={...fixed,id:id(5),product:'QA EXPIRED',validFrom:'2030-05-01',validTo:'2030-05-30',fixedPrice:'913.21'};
const sale=row=>{const {id,revision,status,createdAt,supplier,supplierPayment,sourceDate,sourceReference,qualityPassportRegistryId,...fields}=row;return{...fields,formula:row.formula?{indexCode:row.formula.indexCode,salePremium:row.formula.salePremium,pricingDateBasis:row.formula.pricingDateBasis}:null}};
const values=Array.from({length:43},(_,i)=>[new Date(Date.UTC(2030,0,1+i*4)).toISOString().slice(0,10),String(Math.round(620+36*Math.sin(i*.22)+18*Math.cos(i*.51)+i*.6+9*Math.sin(i*1.7)))]);
const monitor=row=>row.formula?{kind:'FORMULA_HISTORY',indexCode:row.formula.indexCode,pricingDateBasis:'SHIPMENT_DATE',historicalSales:false,ohlc:false,premium:row.formula.salePremium,points:values.map(([date,indexValue])=>({date,indexValue,value:String(Number(indexValue)+Number(row.formula.salePremium))}))}:{kind:'FIXED_LEVEL',currentValue:row.fixedPrice,points:[]};
let mode='fixed',published=true,version=1,posts=0,ringCaptures=0;
const minA={...fixed,id:id(6),product:'QA MIN',producer:'QA MIN A',fixedPrice:'640.125'},minB={...minA,id:id(7),producer:'QA MIN B',fixedPrice:'641.250'},minOther={...minA,id:id(8),destination:'QA SECOND BASIS',basis:'CPT',fixedPrice:'800'};
const items=()=>mode==='fixed'?[fixed]:[formula,other,fixed,road,expired,minA,minB,minOther];
const server=createServer(async(req,res)=>{const u=new URL(req.url,'http://127.0.0.1');
 if(req.method!=='GET'){posts++;res.writeHead(405);return res.end();}
 if(u.pathname==='/portal/admin'){res.writeHead(200,{'Content-Type':'text/html','Content-Security-Policy':csp});return res.end(html);}
 if(u.pathname.startsWith(prefix)){
  const rel=u.pathname.slice(prefix.length),b=ownFiles.has(rel)?own:sharedFiles.has(rel)?shared:root,p=resolve(b,rel);
  if(p.startsWith(b+sep)&&existsSync(p)&&statSync(p).isFile()){res.writeHead(200,{'Content-Type':mime[extname(p)]||'application/octet-stream'});return res.end(readFileSync(p));}
 }
 const json=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
 if(u.pathname==='/portal/market-native-v1')return json(200,nativeMarketFixture(new Date()));
 if(u.pathname==='/portal/admin-authority/prices/versions')return json(200,{ok:true,data:{source:'FORMULA_PRICE_VERSIONS_V1',prices:{version,updatedAt:'2030-07-01T00:00:00Z'},publications:{version,updatedAt:'2030-07-01T00:00:00Z'}}});
 if(u.pathname==='/portal/admin-authority/prices/formula-monitor')return json(200,{ok:true,data:{source:'FORMULA_DRAFT_MONITOR_V1',asOf:'2030-07-01',items:items(),monitors:Object.fromEntries(items().map(r=>[r.id,monitor(r)]))}});
 if(u.pathname==='/portal/admin-authority/prices/publication-preview')return json(200,{ok:true,data:{source:'FORMULA_PRICE_PUBLICATION_PREVIEW_V1',items:items().map(sale),fingerprint:'a'.repeat(64),audience:['CLIENT','AGENT'],publishedAt:published?'2030-07-01T00:00:00Z':null,alreadyPublished:published}});
 res.writeHead(404);res.end();
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const dir=process.env.QA_SCREENSHOT_DIR;if(dir)mkdirSync(dir,{recursive:true});
try{
 for(const [width,height] of [[2560,1324],[1920,1080],[1366,768],[390,844]].filter(([w])=>!process.env.QA_WIDTH||String(w)===process.env.QA_WIDTH)){
  for(const sample of ['fixed','history'].filter(x=>!process.env.QA_SAMPLE||x===process.env.QA_SAMPLE)){
   mode=sample;published=true;version++;
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'}),errors=[];
   await page.route('**/*',r=>{const url=r.request().url();if(url.startsWith(origin+'/')&&r.request().method()==='GET')return r.continue();if(url.startsWith('https://www.tradingview-widget.com/embed-widget/ticker-tape/'))return r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><style>body{margin:0;background:#0b0c19;color:#b9c9de;display:flex;align-items:center;min-height:100vh;font:12px system-ui}span{flex:1;border-right:1px solid #41506a;padding:8px;text-align:center}small{display:block;color:#a8b4c8;margin-top:8px}</style><span>Brent CFD · OANDA<small>—</small></span><span>WTI CFD · OANDA<small>—</small></span><span>Natural gas CFD · OANDA<small>—</small></span>'});return r.abort();});
   await page.routeWebSocket('**/*',ws=>ws.close());
   page.on('pageerror',e=>errors.push(String(e)));
   await page.addInitScript(()=>{Object.defineProperty(window,'RONA_PRICES_DESIGN_V1',{configurable:true,set(v){Object.defineProperty(window,'RONA_PRICES_DESIGN_V1',{configurable:true,value:{...v,draw(ctx,o){window.__ring=structuredClone(o.rows);window.__gold=o.gold;return v.draw(ctx,o)}}});}})});
   await page.goto(origin+'/portal/admin?page=prices&lang=ru');await page.evaluate(()=>document.fonts.ready);
   await page.locator('#R .rona-native-monitor[data-status=ready]').waitFor();await page.locator('[data-price-publish][data-price-already-published]').waitFor();
   await page.waitForFunction(()=>window.__ring?.length>0);const ring=await page.evaluate(()=>window.__ring);
   ringCaptures++;assert.ok(ring.length===(sample==='fixed'?1:7),JSON.stringify(ring));assert.doesNotMatch(JSON.stringify(ring),/QA INTERNAL|99\.654321|QA EXPIRED|913\.21/);
   if(sample==='history')assert.ok(ring.some(r=>r.value==='Формула QA_INDEX1 + 280 USD/t'));
   if(sample==='history'){await page.locator('#L .goods button',{hasText:'QA MIN'}).click();assert.equal(await page.locator('[data-price-offer-id=\"'+minA.id+'\"] small').textContent(),'минимум');assert.equal(await page.locator('[data-price-offer-id=\"'+minB.id+'\"] small').textContent(),'+1.125');assert.equal(await page.locator('[data-price-offer-id=\"'+minOther.id+'\"] small').textContent(),'USD/t');await page.locator('#L .goods button',{hasText:'ЭКО-93 · QA'}).click();}
   assert.ok(await page.evaluate(()=>!window.__gold),'ring uses only authorized published selling rows; no public quote injected');
   assert.equal(await page.locator('#R .xau').getAttribute('data-symbol'),'BRENT');
   assert.equal(await page.locator('header.top').count(),1);assert.equal(await page.locator('nav#N').count(),1);assert.equal(await page.locator('.rona-native-monitor').count(),1);
   assert.equal(await page.locator('#R iframe').count(),0);assert.ok((await page.locator('#R a').evaluateAll(ns=>ns.map(n=>n.href))).some(h=>h.startsWith('https://www.eia.gov/')));
   assert.equal(await page.locator('.cmp .seg:last-child button:first-child').isDisabled(),sample==='fixed','owner-approved real observation candles only for actual history');
   if(sample==='fixed')assert.equal(await page.locator('.thead .seg button:not(:disabled)').count(),0);
   else{await page.locator('.thead .seg button').last().click();assert.equal(await page.locator('.thead .seg button').last().getAttribute('aria-pressed'),'true');}
   await page.evaluate(()=>window.scrollTo(0,0));await page.waitForTimeout(100);
   const geometry=await page.evaluate(()=>{const q=s=>document.querySelector(s),box=e=>{const r=e.getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,width:r.width,height:r.height}};return{width:innerWidth,height:innerHeight,L:box(q('#L')),C:box(q('#C')),R:box(q('#R')),plot:box(q('.plot')),nav:box(q('#N')),tape:box(q('.rona-native-monitor')),overflow:document.documentElement.scrollWidth>innerWidth,oldMap:getComputedStyle(q('#bg')).display,oldVeil:getComputedStyle(q('.veil')).display,termBg:getComputedStyle(q('#C .term')).backgroundImage,ringBottom:getComputedStyle(document.body).getPropertyValue('--prices-ring-bottom'),headerCount:document.querySelectorAll('header.top').length}});
   assert.equal(geometry.overflow,false,JSON.stringify(geometry));assert.equal(geometry.oldMap,'none');assert.equal(geometry.oldVeil,'none');assert.equal(geometry.termBg,'none');
   assert.ok(geometry.L.top>=geometry.nav.bottom&&geometry.R.top>=geometry.C.bottom-1&&geometry.plot.height>=190,JSON.stringify(geometry));
   if(width>900)assert.ok(geometry.C.left>geometry.L.right&&Math.abs(geometry.C.left-geometry.R.left)<2,JSON.stringify(geometry));
   else assert.ok(geometry.C.top>=geometry.L.bottom-1,JSON.stringify(geometry));
   if(dir){await page.mouse.move(1,1);await page.screenshot({path:resolve(dir,'admin-prices-'+sample+'-'+width+'.png'),fullPage:false,animations:'disabled'});}
   if(width<=900){
    await page.evaluate(()=>window.scrollTo(0,scrollY+document.querySelector('#C').getBoundingClientRect().top-190));await page.waitForTimeout(220);
    const onScreen=await page.evaluate(()=>{const p=document.querySelector('.plot').getBoundingClientRect(),c=document.querySelector('#fx'),r=c.getBoundingClientRect(),scale=c.width/r.width;const ctx=c.getContext('2d'),x=Math.max(0,Math.floor(p.left*scale)),y=Math.max(0,Math.floor(p.top*scale)),w=Math.floor(Math.min(p.width,innerWidth-p.left)*scale),h=Math.floor(Math.min(p.height,innerHeight-p.top)*scale);const data=ctx.getImageData(x,y,w,h).data;let colored=0;for(let i=0;i<data.length;i+=4)if(data[i]>150&&data[i+1]>70&&data[i+2]<175&&data[i+3]>100)colored++;const pin=document.querySelector('#pins .pin')?.getBoundingClientRect();return {colored,pin:pin?.top||0,plot:p.top,scroll:scrollY};});
    assert.ok(onScreen.scroll>300&&onScreen.colored>50&&onScreen.pin>=onScreen.plot-10,JSON.stringify(onScreen));
    if(dir)await page.screenshot({path:resolve(dir,'admin-prices-'+sample+'-'+width+'-chart.png'),animations:'disabled'});
    await page.locator('#R .rona-native-monitor').scrollIntoViewIfNeeded();await page.waitForTimeout(100);
    if(dir)await page.screenshot({path:resolve(dir,'admin-prices-'+sample+'-'+width+'-market.png'),animations:'disabled'});
   }
   // Real owner-only procurement remains a single disclosure and never enters ring or publication dialog.
   await page.locator('[data-price-internal] summary').click();assert.match(await page.locator('.price-internal-terms').innerText(),/QA INTERNAL ONLY/);
   if(sample==='history')assert.match(await page.locator('.price-internal-terms').innerText(),/99\.654321/);
   await page.locator('[data-price-internal] summary').click();
   await page.locator('[data-market-slide="1"]').click();await page.locator('.q[data-symbol="USD/RUB"]:not([aria-hidden=true])').waitFor();
   assert.equal(await page.locator('#R iframe').count(),0);assert.equal(await page.locator('#R .xau').getAttribute('data-symbol'),'BRENT');
   await page.locator('[data-market-slide="0"]').click();await page.locator('.q[data-symbol="WTI"]:not([aria-hidden=true])').waitFor();
   // New/dirty unpublished price snapshot must remove every RONA ring row.
   published=false;version++;await page.evaluate(()=>window.dispatchEvent(new CustomEvent('rona:formula-price-changed')));
   await page.locator('[data-price-publish]:enabled').waitFor();await page.waitForFunction(()=>window.__ring?.length===0);
   await page.locator('[data-price-publish]').click();await page.locator('#box.price-publication').waitFor();
   assert.doesNotMatch(await page.locator('#box.price-publication').innerText(),/QA INTERNAL|99\.654321/);
   await page.locator('#box.price-publication button.key:not(.r)').click();
   await page.locator('#N [data-go="apps"]').click({noWaitAfter:true});await page.waitForFunction(()=>document.body.dataset.lens==='apps');assert.equal(await page.locator('.rona-native-monitor').count(),0);assert.equal(await page.locator('.term').count(),0);
   assert.deepEqual(errors,[]);await page.close();console.log('ADMIN_PRICES_DESIGN_PASS',sample,width,height,JSON.stringify(geometry));
  }
 }
 assert.equal(posts,0);assert.equal(ringCaptures,(process.env.QA_WIDTH?1:4)*(process.env.QA_SAMPLE?1:2));
} finally {await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
