import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,existsSync,statSync,createReadStream} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';

// Synthetic text only; no business data and no outside network requests.
const root=resolve('dist/assets/portal-ecosystem-v2'),prefix='/assets/portal-ecosystem-v2/';
const csp=readFileSync('functions/portal/admin.js','utf8').match(/const ADMIN_CSP="([^"]+)"/)?.[1];
assert.ok(csp,'deployed admin CSP missing');
const mime={'.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.gz':'application/gzip','.bcmap':'application/octet-stream','.pfb':'application/octet-stream','.ttf':'font/ttf','.json':'application/json','.css':'text/css'};
const server=createServer((req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1');
 if(url.pathname==='/fixture'){res.writeHead(200,{'Content-Type':'text/html','Content-Security-Policy':csp,'Cache-Control':'no-store'});return res.end('<!doctype html><meta charset="utf-8"><title>Local OCR test</title><body>Local synthetic documents</body>');}
 if(!url.pathname.startsWith(prefix)){res.writeHead(404);return res.end();}
 const f=resolve(root,decodeURIComponent(url.pathname.slice(prefix.length)));
 if(!f.startsWith(root+sep)||!existsSync(f)||!statSync(f).isFile()){res.writeHead(404);return res.end();}
 res.writeHead(200,{'Content-Type':mime[extname(f)]||'application/octet-stream','Content-Length':statSync(f).size,'Cache-Control':'no-store'});
 createReadStream(f).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
const lines=['AGENT: QA EXAMPLE LLC','Legal name: QA EXAMPLE LLC','Country: Kyrgyzstan','TIN: 123456789','Email: qa@example.test','AGENCY AGREEMENT No. RONA-QA-2026-01'];
function digitalPdf(rows){
 const stream='BT /F1 14 Tf 50 750 Td '+rows.map((s,i)=>(i?'0 -25 Td ':'')+'('+s.replace(/[()\\]/g,'\\$&')+') Tj').join(' ')+' ET';
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+Buffer.byteLength(stream)+' >>\nstream\n'+stream+'\nendstream'];
 let s='%PDF-1.4\n',offset=[0];for(let i=0;i<objects.length;i++){offset.push(Buffer.byteLength(s));s+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n';}
 const xref=Buffer.byteLength(s);s+='xref\n0 '+offset.length+'\n0000000000 65535 f \n'+offset.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offset.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';return Array.from(Buffer.from(s));
}
async function pageFor(fault=false){
 const page=await browser.newPage();const errors=[];const network=[];page.on('pageerror',e=>errors.push(String(e)));page.on('requestfailed',r=>network.push({url:r.url().replace(origin,''),error:r.failure()?.errorText}));
 await page.route('**/*',async r=>{const u=r.request().url();if(!u.startsWith(origin+'/'))return r.abort();if(fault&&u.endsWith('/eng.traineddata.gz'))return r.abort();await r.continue();});
 await page.goto(origin+'/fixture');return {page,errors,network};
}
async function read(page,role,kind,rows,opts={}){
 return page.evaluate(async ({role,kind,rows,bytes,opts,prefix})=>{
  const mod=await import(prefix+role+'-document-reader.js');let file;
  if(kind==='pdf')file=new File([new Uint8Array(bytes)],'synthetic-agreement.pdf',{type:'application/pdf'});
  else{const c=document.createElement('canvas');c.width=1400;c.height=950;const f=c.getContext('2d');f.fillStyle='#fff';f.fillRect(0,0,c.width,c.height);f.fillStyle='#000';f.font='38px Arial';rows.forEach((s,i)=>f.fillText(s,48,75+65*i));const blob=await new Promise(r=>c.toBlob(r,'image/png'));file=new File([blob],'synthetic-print.png',{type:'image/png'});}
  const events=[];const start=performance.now();
  const result=await mod.readClientDocuments([file],{role,lang:opts.lang||'eng+rus+uzb+ara+chi_sim',progress:p=>events.push(p.phase)});
  return {readCount:result.readCount,tax:result.fields?.tax?.v||result.fields?.taxIdentifier?.v||null,name:result.fields?.name?.v||result.fields?.legalName?.v||null,failures:result.failures,events:[...new Set(events)],ms:Math.round(performance.now()-start)};
 },{role,kind,rows,bytes:kind==='pdf'?digitalPdf(rows):[],opts,prefix});
}
try{
 let p=await pageFor();
 let r=await read(p.page,'agent','pdf',lines);console.log('AGENT_DIGITAL_PDF',JSON.stringify(r));assert.equal(r.readCount,1);assert.equal(r.tax,'123456789');assert.deepEqual(r.failures,[]);await p.page.close();
 p=await pageFor();r=await read(p.page,'agent','png',lines);console.log('AGENT_PRINT_OCR',JSON.stringify(r));assert.equal(r.readCount,1);assert.equal(r.tax,'123456789');assert.deepEqual(r.failures,[]);await p.page.close();
 p=await pageFor();r=await read(p.page,'client','pdf',lines.map(x=>x.replace('AGENT:', 'BUYER:')));console.log('CLIENT_DIGITAL_PDF',JSON.stringify(r));assert.equal(r.readCount,1);assert.deepEqual(r.failures,[]);await p.page.close();
 p=await pageFor(true);r=await read(p.page,'agent','png',lines,{lang:'eng'});console.log('AGENT_OCR_LANGUAGE_FAILURE',JSON.stringify(r));assert.equal(r.readCount,0);assert.ok(r.failures.length);assert.ok(r.ms<160000);await p.page.close();
 console.log('PORTAL_DOCUMENT_OCR_REAL_BROWSER=PASS');
}finally{await browser.close();await new Promise(r=>server.close(r));}
