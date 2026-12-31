import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,existsSync,statSync,mkdirSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
import {onRequest as marketTape} from '../functions/market-cfd-reference/[[path]].js';
import {marketFixture} from '../tests/fixtures/market-terminal-synthetic-v1.mjs';
import {assertPriceFlow,assertPriceScrollCanvas} from '../tests/fixtures/market-price-flow-qa.mjs';
import {checkMarketCarousel} from '../tests/fixtures/market-terminal-carousel-qa.mjs';
const root=resolve(process.env.QA_ASSET_ROOT||'dist/assets/portal-ecosystem-v2'),prefix='/assets/portal-ecosystem-v2/';
const override=process.env.QA_ASSET_OVERRIDE?resolve(process.env.QA_ASSET_OVERRIDE):null;
const html=readFileSync(process.env.QA_ADMIN_HTML||'dist/portal/admin.html','utf8');
const csp=readFileSync(process.env.QA_ADMIN_ROUTER||'functions/portal/admin.js','utf8').match(/const ADMIN_CSP="([^"]+)"/)?.[1];assert.ok(csp);
const mime={'.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.woff':'font/woff','.woff2':'font/woff2','.json':'application/json','.wasm':'application/wasm'};
const draft={id:'11111111-1111-4111-8111-111111111111',revision:1,status:'DRAFT',createdAt:'2030-01-01T00:00:00Z',product:'QA FORMULA PRODUCT',producer:'QA PRODUCER',supplier:'QA INTERNAL',currency:'USD',unit:'TONNE',transport:'RAIL',minimumWagons:1,originCountryCode:'US',destinationCountryCode:'CA',destination:'QA DESTINATION',border:'QA BORDER',basis:'DAP',formula:{indexCode:'AAWZA00',purchasePremium:'12.345678',salePremium:'23.456789',pricingDateBasis:'SHIPMENT_DATE'},fixedPrice:null,paymentDeadlineBankingDays:4,validFrom:'2030-01-01',validTo:'2030-01-31',buyerPayments:[{advancePercent:20,balancePercent:80,balanceTrigger:'DAP_DELIVERY'},{advancePercent:0,balancePercent:100,balanceTrigger:'DAP_DELIVERY'}],supplierPayment:{advancePercent:20,balancePercent:80,balanceTrigger:null},qualityPassportRegistryId:null,sourceReference:null,sourceDate:null};
const fixed={...draft,id:'22222222-2222-4222-8222-222222222222',product:'QA FIXED PRODUCT',formula:null,fixedPrice:'555.123456'};
const points=Array.from({length:25},(_,i)=>({date:new Date(Date.UTC(2030,0,1+i*7)).toISOString().slice(0,10),indexValue:String(100+i),value:String(123+i)+'.456789'}));
let expanded=false;const extra=Array.from({length:5},(_,i)=>({...fixed,id:String(i+3).repeat(8)+"-3333-4333-8333-333333333333",producer:"QA MAKER "+i}));const extraProducts=Array.from({length:4},(_,i)=>({...fixed,id:String(i+5).repeat(8)+"-4444-4444-8444-444444444444",product:"QA PRODUCT "+i}));let fixedValue=fixed.fixedPrice,calls=0,all=[];
let qaVersion=1,qaPubVersion=1,markerFails=false,monitorFails=false,markerCalls=0;
const server=createServer((req,res)=>{const u=new URL(req.url,'http://127.0.0.1');
 if(u.pathname==='/portal/admin'){res.writeHead(200,{'Content-Type':'text/html','Content-Security-Policy':csp});return res.end(html);}
 if(u.pathname.startsWith(prefix)){const rel=u.pathname.slice(prefix.length),p0=override?resolve(override,rel):null,p=p0&&p0.startsWith(override+sep)&&existsSync(p0)&&statSync(p0).isFile()?p0:resolve(root,rel);if((p.startsWith(root+sep)||(override&&p.startsWith(override+sep)))&&existsSync(p)&&statSync(p).isFile()){res.writeHead(200,{'Content-Type':mime[extname(p)]||'application/octet-stream'});return res.end(readFileSync(p));}}
 if(u.pathname.startsWith('/portal/'))all.push({path:u.pathname,method:req.method});
 if(u.pathname==='/portal/admin-authority/prices/versions'&&req.method==='GET'){markerCalls++;if(markerFails){markerFails=false;res.writeHead(503,{'Content-Type':'application/json'});return res.end('{\"ok\":false}');}res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(JSON.stringify({ok:true,data:{source:'FORMULA_PRICE_VERSIONS_V1',prices:{version:qaVersion,updatedAt:'2030-01-01T00:00:00Z'},publications:{version:qaPubVersion,updatedAt:'2030-01-01T00:00:00Z'}}}));}
 if(u.pathname==='/market-cfd-reference/tape'){const r=marketTape({request:new Request('https://ronaoil.com'+u.pathname)});res.writeHead(r.status,Object.fromEntries(r.headers));return r.text().then(text=>res.end(text));}
 if(u.pathname==='/portal/market-terminal-v4'){res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(marketFixture()));}
 if(u.pathname==='/portal/admin-authority/prices/formula-monitor'){calls++;if(monitorFails){monitorFails=false;res.writeHead(503,{'Content-Type':'application/json'});return res.end('{\"ok\":false}');}res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(JSON.stringify({ok:true,data:{source:'FORMULA_DRAFT_MONITOR_V1',asOf:'2030-07-01',items:[draft,{...fixed,fixedPrice:fixedValue},...(expanded?[...extra,...extraProducts]:[])],monitors:{[draft.id]:{kind:'FORMULA_HISTORY',indexCode:'AAWZA00',pricingDateBasis:'SHIPMENT_DATE',historicalSales:false,ohlc:false,premium:draft.formula.salePremium,points},[fixed.id]:{kind:'FIXED_LEVEL',currentValue:fixedValue,points:[]},...(expanded?Object.fromEntries([...extra,...extraProducts].map(x=>[x.id,{kind:'FIXED_LEVEL',currentValue:x.fixedPrice,points:[]}])):{})}}}));}
 res.writeHead(404);res.end();
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{}),headless:true,args:['--no-sandbox']});
try{for(const [width,height] of [[1440,900],[1024,768],[390,844]]){
 const sizes=[];for(const large of [false,true]){expanded=large;const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());await page.routeWebSocket('**/*',ws=>ws.close());await page.goto(origin+'/portal/admin?page=prices&lang=ru');await page.locator('.offers tbody button').first().waitFor();await page.locator('.goods .key').filter({hasText:'QA FIXED PRODUCT'}).click();await page.locator('.rm-shell[data-status=ready]').waitFor();sizes.push(await assertPriceFlow(page,{role:'admin',width,height,offers:large?6:1,products:large?6:2}));if(large)await assertPriceScrollCanvas(page);if(!large)await checkMarketCarousel(page,{role:'admin',width,height,dir:process.env.QA_SCREENSHOT_DIR});if(process.env.QA_SCREENSHOT_DIR){mkdirSync(process.env.QA_SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:resolve(process.env.QA_SCREENSHOT_DIR,'admin-flow-'+width+'-'+(large?'6':'1')+'.png'),fullPage:true,animations:'disabled'});}await page.close();}
 assert.ok(sizes[1].tile>sizes[0].tile+100,JSON.stringify(sizes));assert.equal(sizes[1].panel,sizes[0].panel);assert.equal(sizes[1].chart,sizes[0].chart);
 }}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
