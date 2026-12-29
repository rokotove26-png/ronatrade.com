import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,existsSync,statSync,createReadStream} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
import {zipSync,strToU8} from 'fflate';

const root=resolve('dist/assets/portal-ecosystem-v2'),prefix='/assets/portal-ecosystem-v2/';
const csp=readFileSync('functions/portal/admin.js','utf8').match(/const ADMIN_CSP="([^"]+)"/)?.[1];
assert.ok(csp,'deployed admin CSP missing');
const mime={'.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.gz':'application/gzip','.bcmap':'application/octet-stream','.pfb':'application/octet-stream','.ttf':'font/ttf','.json':'application/json','.css':'text/css'};
const server=createServer((req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1');
 if(url.pathname==='/fixture'){res.writeHead(200,{'Content-Type':'text/html','Content-Security-Policy':csp,'Cache-Control':'no-store'});return res.end('<!doctype html><meta charset="utf-8"><title>Synthetic format QA</title><body>Local synthetic documents only</body>');}
 if(!url.pathname.startsWith(prefix)){res.writeHead(404);return res.end();}
 const f=resolve(root,decodeURIComponent(url.pathname.slice(prefix.length)));
 if(!f.startsWith(root+sep)||!existsSync(f)||!statSync(f).isFile()){res.writeHead(404);return res.end();}
 res.writeHead(200,{'Content-Type':mime[extname(f)]||'application/octet-stream','Content-Length':statSync(f).size,'Cache-Control':'no-store'});createReadStream(f).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
const xml=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[x]));
const paragraph=s=>'<w:p><w:r><w:t>'+xml(s)+'</w:t></w:r></w:p>';
const table=rows=>'<w:tbl>'+rows.map(r=>'<w:tr>'+r.map(v=>'<w:tc>'+paragraph(v)+'</w:tc>').join('')+'</w:tr>').join('')+'</w:tbl>';
const contentTypes='<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>';
const ooxml=(role,kind)=>{
 const c=role==='agent'?'Agent':'Buyer',title=(role==='agent'?'AGENCY AGREEMENT':'CONTRACT')+' No. SYNTH-'+role.toUpperCase()+'-01',principal=role==='agent'?'PRINCIPAL':'SELLER',party=role==='agent'?'AGENT':'BUYER';
 const name='Synthetic '+c+' LLC',other=[['Email','principal@example.invalid'],['Bank name','Principal Bank'],['Account number','9999999999999999']];
 const fields=[['Legal name',name],['Country of registration','Singapore'],['Director','Sample Director'],['Registration number','202612345S'],['TIN','123456789'],['Registered address','Synthetic Street 1'],['Phone','+12345678901'],['E-mail',role+'@example.invalid'],['Website','https://'+role+'.example.invalid'],['Bank name','Synthetic '+c+' Bank'],['Account number','SG1234567890123456'],['SWIFT','SYNTHSGX']];
 const rows=[[title],[principal+': RONA Trade'],...other,[party+': '+name],...fields];
 if(kind==='docx'){
  const body=paragraph(title)+paragraph(principal+': RONA Trade')+table(other)+paragraph(party+': '+name)+table(fields);
  return Array.from(zipSync({'[Content_Types].xml':strToU8(contentTypes),'word/document.xml':strToU8('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+body+'</w:body></w:document>')}));
 }
 if(kind==='xlsx'){
  const body=rows.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((v,j)=>'<c r="'+String.fromCharCode(65+j)+(i+1)+'" t="inlineStr"><is><t>'+xml(v)+'</t></is></c>').join('')+'</row>').join('');
  return Array.from(zipSync({'[Content_Types].xml':strToU8(contentTypes),'xl/worksheets/sheet1.xml':strToU8('<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+body+'</sheetData></worksheet>')}));
 }
 return digitalPdf(rows.map(r=>r.join(': ')));
};
function digitalPdf(rows){
 const stream='BT /F1 12 Tf 40 750 Td '+rows.map((s,i)=>(i?'0 -22 Td ':'')+'('+s.replace(/[()\\]/g,'\\$&')+') Tj').join(' ')+' ET';
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+Buffer.byteLength(stream)+' >>\nstream\n'+stream+'\nendstream'];
 let s='%PDF-1.4\n',offset=[0];for(let i=0;i<objects.length;i++){offset.push(Buffer.byteLength(s));s+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n';}
 const xref=Buffer.byteLength(s);s+='xref\n0 '+offset.length+'\n0000000000 65535 f \n'+offset.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offset.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';return Array.from(Buffer.from(s));
}
try{
 const page=await browser.newPage();const blocked=[];await page.route('**/*',async r=>{if(!r.request().url().startsWith(origin+'/')){blocked.push(r.request().url());return r.abort()}await r.continue()});await page.goto(origin+'/fixture');
 for(const role of ['agent','client'])for(const kind of ['docx','xlsx','pdf']){
  const bytes=ooxml(role,kind);
  const r=await page.evaluate(async({role,kind,bytes,prefix})=>{
   const reader=await import(prefix+role+'-document-reader.js');const file=new File([new Uint8Array(bytes)],'synthetic-'+role+'.'+kind);
   const events=[],start=performance.now(),result=await reader.readClientDocuments([file],{role,fastTextOnly:true,lang:'eng',progress:e=>events.push(e.phase)});
   return {fields:Object.fromEntries(Object.entries(result.fields||{}).map(([k,o])=>[k,{v:o.v,sure:o.sure,from:o.from,locator:o.locator}])),number:result.contractNumber,failures:result.failures,events:[...new Set(events)],ms:Math.round(performance.now()-start)};
  },{role,kind,bytes,prefix});
  const label=role==='agent'?'Agent':'Buyer';console.log('FORMAT',role,kind,JSON.stringify({number:r.number?.v,fields:Object.keys(r.fields),ms:r.ms,events:r.events}));
  assert.deepEqual(r.failures,[]);assert.equal(r.number.v,'SYNTH-'+role.toUpperCase()+'-01');assert.equal(r.number.from,'synthetic-'+role+'.'+kind);
  assert.equal(r.fields.email.v,role+'@example.invalid');assert.equal(r.fields.website.v,'https://'+role+'.example.invalid/');assert.equal(r.fields.bank.v,'Synthetic '+label+' Bank');assert.equal(r.fields.account.v,'SG1234567890123456');
  assert.equal(r.fields[role==='agent'?'name':'legalName'].v,'Synthetic '+label+' LLC');assert.equal(r.fields.email.sure,true);
  assert.ok(!r.events.some(e=>/ocr/i.test(e)));assert.ok(!JSON.stringify(r.fields).includes('principal@example.invalid'));
 }
 // Actual controller + actual emitted reader on a real browser DOM; all API
 // calls mocked to a synthetic PENDING/COMPLETE queue, no Supabase/network.
 const lifecycle=await page.evaluate(async({prefix,bytes})=>{
  const {makeAgentRegister}=await import(prefix+'agent-register-ui.js');
  const reader=await import(prefix+'agent-document-reader.js');
  window.RONA_AGENT_READ=(files,opts)=>reader.readClientDocuments(files,{...opts,role:'agent'});
  const root=document.createElement('main');document.body.append(root);let ui,ready=false,uploads=0,external=0;
  const id='33333333-3333-4333-8333-333333333333',source='synthetic.docx',c=v=>({v,from:source,locator:'DOCX',sure:true,method:'ai'});
  const result={fields:{name:c('Synthetic Agent LLC'),country:c('Singapore'),tax:c('123456789'),email:c('ai@example.invalid'),website:c('https://agent.example.invalid/'),bank:c('Synthetic Agent Bank'),account:c('SG1234567890123456')},conflicts:{},contractNumber:c('SYNTH-AGENT-01'),contractNumberConflict:false,kit:[],failures:[],partyKind:'LEGAL_ENTITY'};
  const previousFetch=window.fetch,reply=(status,extra={})=>new Response(JSON.stringify({ok:true,data:{requestId:id,status,...extra}}),{status:200});
  window.fetch=(url,opts)=>{if(!String(url).startsWith('/portal/admin-authority/document-ai'))return previousFetch(url,opts);if(String(url).endsWith('/chunk'))return Promise.resolve(reply('UPLOADING'));if(String(url).endsWith('/finalize'))return Promise.resolve(reply('PENDING'));if(String(url).endsWith('/cancel'))return Promise.resolve(reply('CANCELLED'));if(opts.method==='GET')return Promise.resolve(ready?reply('COMPLETE',{result}):reply('PENDING'));uploads++;return Promise.resolve(reply('UPLOADING'));};
  ui=makeAgentRegister({read:async(p,b)=>{if(p==='/agents/cards')return {data:{agents:[]}};if(p==='/companies/external-check'){external++;return {data:{status:'COMPLETE',result:{fields:{}}}}}throw Error('unexpected lookup')},render(){root.innerHTML=ui.form()},companies:()=>[],open(){root.innerHTML=ui.form()},back(){},esc:s=>String(s).replace(/[&<>"']/g,''),t:s=>s,pwText:s=>s});
  root.addEventListener('click',e=>ui.event(e));root.addEventListener('change',e=>ui.event(e));root.addEventListener('input',e=>ui.event(e));
  await ui.load();ui.event({type:'click',target:{closest(){return {dataset:{ar:'new'}}}},preventDefault(){}});root.querySelector('[data-ar-way="docs"]').click();
  if(root.querySelector('[data-ar="external"]')?.hidden!==false)throw Error('external action missing before upload');
  const file=new File([new Uint8Array(bytes)],source,{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});const dt=new DataTransfer();dt.items.add(file);const input=root.querySelector('[data-ar-file]');input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));
  const until=async predicate=>{const end=performance.now()+15000;while(!predicate()){if(performance.now()>end)throw Error('fixture timeout');await new Promise(r=>setTimeout(r,30));}};
  try{
   const t=performance.now();await until(()=>root.querySelector('[name="email"]')?.value==='agent@example.invalid');const previewMs=Math.round(performance.now()-t);
   if(root.querySelector('[name="signed"]')||!root.innerText.includes('Предварительно заполнено'))throw Error('invalid preview state');
   if(root.querySelector('[data-ar="external"]')?.hidden!==false)throw Error('external action hidden during document preview');
   const phone=root.querySelector('[name="phone"]');phone.value='manual-phone';phone.dispatchEvent(new Event('input',{bubbles:true}));ready=true;
   await until(()=>root.querySelector('[data-ar-candidate="email"]'));await until(()=>external===1);await until(()=>root.querySelector('[data-ar="external"]')?.disabled===false);
   const externalAction=root.querySelector('[data-ar="external"]');if(!externalAction||externalAction.hidden)throw Error('external action hidden after automatic check');externalAction.click();await until(()=>root.innerText.includes('Сверка уже завершена'));
   return {previewMs,uploads,external,phone:root.querySelector('[name="phone"]').value,choices:[...root.querySelector('[data-ar-candidate="email"]').options].map(x=>x.textContent),signed:!!root.querySelector('[name="signed"]')};
  }finally{window.fetch=previousFetch;root.remove();}
 },{prefix,bytes:ooxml('agent','docx')});
 console.log('FORMAT_UI_SYNTHETIC',JSON.stringify(lifecycle));assert.equal(lifecycle.uploads,1);assert.equal(lifecycle.external,1);assert.equal(lifecycle.phone,'manual-phone');assert.equal(lifecycle.signed,false);assert.ok(lifecycle.choices.some(x=>x.includes('agent@example.invalid')));assert.ok(lifecycle.choices.some(x=>x.includes('ai@example.invalid')));assert.deepEqual(blocked,[]);
 console.log('PORTAL_DOCUMENT_FORMATS_REAL_BROWSER=PASS');
}finally{await browser.close();await new Promise(r=>server.close(r));}
