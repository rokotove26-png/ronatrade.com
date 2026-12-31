import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {readFileSync,existsSync,statSync,mkdirSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
const root=resolve(process.env.QA_ASSET_ROOT||'dist/assets/portal-ecosystem-v2'),prefix='/assets/portal-ecosystem-v2/',override=process.env.QA_ASSET_OVERRIDE?resolve(process.env.QA_ASSET_OVERRIDE):null;
const html=readFileSync(process.env.QA_ADMIN_HTML||'dist/portal/admin.html','utf8');
const csp=readFileSync(process.env.QA_ADMIN_ROUTER||'functions/portal/admin.js','utf8').match(/const ADMIN_CSP="([^"]+)"/)?.[1];assert.ok(csp);
const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.woff':'font/woff','.woff2':'font/woff2','.json':'application/json','.wasm':'application/wasm'};
const draft={id:'11111111-1111-4111-8111-111111111111',revision:1,status:'DRAFT',createdAt:'2030-01-01T00:00:00Z',product:'QA PRODUCT A',producer:'QA PRODUCER A',supplier:'QA INTERNAL',currency:'USD',unit:'TONNE',transport:'RAIL',minimumWagons:1,originCountryCode:'US',destinationCountryCode:'CA',destination:'QA DESTINATION',border:'QA BORDER',basis:'DAP',formula:null,fixedPrice:'555.123456',paymentDeadlineBankingDays:null,validFrom:'2030-01-01',validTo:'2030-01-31',buyerPayments:[{advancePercent:20,balancePercent:80,balanceTrigger:'DAP_DELIVERY'},{advancePercent:0,balancePercent:100,balanceTrigger:'DAP_DELIVERY'}],supplierPayment:{advancePercent:20,balancePercent:80,balanceTrigger:null},qualityPassportRegistryId:null,sourceReference:null,sourceDate:null};
const other={...draft,id:'22222222-2222-4222-8222-222222222222',product:'QA PRODUCT B',producer:'QA PRODUCER B',fixedPrice:'777.25'};
// Tiny valid multi-page fixture built in memory; no real business documents.
function makePdf(label,n){const obj=[],add=x=>(obj.push(x),obj.length);add('<< /Type /Catalog /Pages 2 0 R >>');add('');const font=add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'),ids=[];
 for(let i=1;i<=n;i++){const text='BT /F1 22 Tf 40 720 Td ('+label+' - Synthetic page '+i+') Tj ET',st=add('<< /Length '+Buffer.byteLength(text)+' >>\nstream\n'+text+'\nendstream'),pg=add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 '+font+' 0 R >> >> /Contents '+st+' 0 R >>');ids.push(pg+' 0 R');}
 obj[1]='<< /Type /Pages /Count '+n+' /Kids ['+ids.join(' ')+'] >>';
 let out='%PDF-1.4\n',offset=[0];for(let i=0;i<obj.length;i++){offset.push(Buffer.byteLength(out));out+=(i+1)+' 0 obj\n'+obj[i]+'\nendobj\n';}const xref=Buffer.byteLength(out);out+='xref\n0 '+offset.length+'\n0000000000 65535 f \n'+offset.slice(1).map(v=>String(v).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offset.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';return Buffer.from(out);}
const pdfA=makePdf('QA A',2),pdfB=makePdf('QA B',3),docs=new Map([[draft.id,pdfA],[other.id,pdfB]]),calls=[];let stale=false;
let qaVersion=1,qaPubVersion=1;
const server=createServer((req,res)=>{const u=new URL(req.url,'http://127.0.0.1');
 if(u.pathname==='/portal/admin'){res.writeHead(200,{'Content-Type':'text/html','Content-Security-Policy':csp});return res.end(html);}
 if(u.pathname.startsWith(prefix)){const rel=u.pathname.slice(prefix.length),p0=override?resolve(override,rel):null,p=p0&&p0.startsWith(override+sep)&&existsSync(p0)&&statSync(p0).isFile()?p0:resolve(root,rel);if((p.startsWith(root+sep)||(override&&p.startsWith(override+sep)))&&existsSync(p)&&statSync(p).isFile()){res.writeHead(200,{'Content-Type':mime[extname(p)]||'application/octet-stream'});return res.end(readFileSync(p));}}
 if(u.pathname==='/portal/admin-authority/prices/versions'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(JSON.stringify({ok:true,data:{source:'FORMULA_PRICE_VERSIONS_V1',prices:{version:qaVersion,updatedAt:'2030-01-01T00:00:00Z'},publications:{version:qaPubVersion,updatedAt:'2030-01-01T00:00:00Z'}}}));}
 if(u.pathname==='/portal/admin-authority/prices/formula-monitor'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(JSON.stringify({ok:true,data:{source:'FORMULA_DRAFT_MONITOR_V1',asOf:'2030-07-01',items:[draft,other],monitors:{[draft.id]:{kind:'FIXED_LEVEL',currentValue:draft.fixedPrice,points:[]},[other.id]:{kind:'FIXED_LEVEL',currentValue:other.fixedPrice,points:[]}}}}));}
 if(u.pathname.startsWith('/portal/admin-authority/prices/quality-passport/')){const id=u.pathname.split('/').at(-1);calls.push({id,method:req.method,query:u.search});const pdf=docs.get(id);
  if(stale||!pdf){res.writeHead(409,{'Content-Type':'application/json'});return res.end(JSON.stringify({ok:false,code:'QUALITY_PASSPORT_NOT_CURRENT'}));}
  res.writeHead(200,{'Content-Type':'application/pdf','Content-Disposition':"inline; filename*=UTF-8''QA%20Passport%20%28%D0%B2%D0%B5%D1%80%D1%81%D0%B8%D1%8F%202%29.PDF",'Cache-Control':'private,no-store','X-Rona-PDF-SHA256':createHash('sha256').update(pdf).digest('hex')});return res.end(pdf);
 }
 res.writeHead(404);res.end();
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{}),headless:true,args:['--no-sandbox']});
try {
 for(const [width,height,lang] of [[1440,900,'ru'],[1024,768,'en'],[390,844,'zh']]){
  stale=false;const before=calls.length,page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce',acceptDownloads:true}),errors=[];
  await page.addInitScript(()=>{class MockWebSocket{constructor(){this.readyState=1;setTimeout(()=>this.onopen?.(),0);}send(x){const m=JSON.parse(x);if(m.event==='phx_join')setTimeout(()=>this.onmessage?.({data:JSON.stringify({topic:m.topic,event:'phx_reply',ref:m.ref,payload:{status:'ok'}})}),0);}close(){this.readyState=3;}}window.WebSocket=MockWebSocket;});
  page.on('pageerror',e=>errors.push(String(e)));await page.goto(origin+'/portal/admin?page=prices&lang='+lang);
  const passport=page.locator('[data-price-passport]');await page.locator('.offers tbody button').waitFor();
  assert.equal(await page.locator('[data-price-publish]').isDisabled(),true);assert.equal(await passport.isDisabled(),false);assert.equal(await passport.evaluate(el=>el.previousElementSibling.hasAttribute('data-price-publish')),true);assert.equal(calls.length,before);
  await passport.click();const modal=page.locator('#box.price-quality-passport');await modal.waitFor();await modal.locator('canvas').nth(1).waitFor();assert.equal(await modal.locator('canvas').count(),2);assert.match(await modal.locator('.sub').first().innerText(),/QA PRODUCT A/);
  const sample=await modal.locator('canvas').first().evaluate(c=>{const p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let dark=0;for(let i=0;i<p.length;i+=4)if(p[i]<100&&p[i+1]<100&&p[i+2]<100&&p[i+3])dark++;return dark;});assert.ok(sample>10,'actual local PDF.js page must render visible content');
  assert.equal(await modal.evaluate(d=>getComputedStyle(d,'::backdrop').backdropFilter.includes('blur')),true);
  if(process.env.QA_SCREENSHOT_DIR){mkdirSync(process.env.QA_SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:resolve(process.env.QA_SCREENSHOT_DIR,'passport-'+width+'.png')});}
  const download=modal.locator('button.key.r');const event=page.waitForEvent('download');await download.click();const received=await event;assert.equal(received.suggestedFilename(),'QA Passport (версия 2).PDF');assert.equal(readFileSync(await received.path()).equals(pdfA),true);
  assert.deepEqual(calls.slice(before).map(c=>c.id),[draft.id,draft.id]);
  await modal.locator('button.key:not(.r)').click();assert.equal(await modal.count(),0);
  await page.locator('.goods button').filter({hasText:'QA PRODUCT B'}).click();await passport.click();await modal.locator('canvas').nth(2).waitFor();assert.equal(await modal.locator('canvas').count(),3);assert.match(await modal.locator('.sub').first().innerText(),/QA PRODUCT B/);
  stale=true;await download.click();await modal.locator('[role=status]').filter({hasText:/не привязан|registered version has changed|注册版本已更改/}).waitFor();assert.equal(await download.isDisabled(),true);
  await page.keyboard.press('Escape');assert.equal(await modal.count(),0);assert.deepEqual(calls.slice(before).map(c=>c.id),[draft.id,draft.id,other.id,other.id]);
  assert.ok(calls.slice(before).every(c=>c.method==='GET'&&!c.query));assert.deepEqual(errors,[]);await page.close();console.log('ADMIN_PRIVATE_QUALITY_PASSPORT_BROWSER_PASS',width,height,lang);
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
