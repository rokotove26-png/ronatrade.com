import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createServer} from 'node:http';
import path from 'node:path';
import {chromium} from 'playwright';
const main=process.cwd();
const src=path.join(main,'portal-src/ecosystem-v2');
const fallback=path.resolve('dist/assets/portal-ecosystem-v2');
const seen=[];
let mode='single';
const a={client_id:'TEST-A',contract_id:'CON-A',legal_name:'SYNTHETIC <img src=x onerror=alert(1)>',current_external_contract_number:'RN-123',contract_status:'ACTIVE'};
const b={...a,client_id:'TEST-B',contract_id:'CON-B',legal_name:'SYNTHETIC B'};
const directory=c=>({...c,source:'AUTHORITATIVE_AUTHORIZED_CONTEXT_DIRECTORY_DB',documents_predicate:'CURRENT_EFFECTIVE_CONTRACTUAL_ONLY',deals_total:0,documents_total:1,applications_total:0,current_signed_contract:{document_id:'DOC-A',storage_object_id:'OBJECT-A',authoritative_filename:'Contract.pdf'}});
const send=(res,json,status=200)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(json));};
const server=createServer(async(req,res)=>{
  const u=new URL(req.url,'http://127.0.0.1');
  if(u.pathname==='/portal/client'){res.setHeader('content-type','text/html');return res.end(await fs.readFile(src+'/client.html'));}
  if(u.pathname.startsWith('/portal/api/')){
    seen.push({path:u.pathname,params:Object.fromEntries(u.searchParams),imp:req.headers['x-rona-impersonation-tab']});
    if(u.pathname.endsWith('/bootstrap')){
      const contexts=mode==='single'?[a]:[a,b];
      return send(res,{ok:true,data:{contexts,company_directory:contexts.map(directory),company_directory_source:'AUTHORITATIVE_AUTHORIZED_CONTEXT_DIRECTORY_DB',company_directory_documents_predicate:'CURRENT_EFFECTIVE_CONTRACTUAL_ONLY',admin_entity_preview:mode==='single'}});
    }
    if(u.pathname.endsWith('/context')){
      const c=[a,b].find(c=>c.client_id===u.searchParams.get('clientId')&&c.contract_id===u.searchParams.get('contractId'));
      if(!c)return send(res,{ok:false},403);
      return send(res,{ok:true,data:{projection_contract:'ADMIN_CLIENT_SERVER_V1',contract:c,applications:[],deals:[],documents:[],payments:[],prices:[]}});
    }
    return send(res,{ok:false},404);
  }
  if(u.pathname.startsWith('/assets/portal-ecosystem-v2/')){
    const name=u.pathname.split('/assets/portal-ecosystem-v2/')[1];
    let payload;
    for(const location of [src+'/assets',fallback])try{payload=await fs.readFile(location+'/'+name);break}catch{}
    if(!payload){res.statusCode=404;return res.end();}
    const ext=path.extname(name),types={'.js':'text/javascript','.css':'text/css','.webp':'image/webp','.woff2':'font/woff2'};
    res.setHeader('content-type',types[ext]||'application/octet-stream');return res.end(payload);
  }
  res.statusCode=404;res.end();
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const errors=[];
try {
 const p=await browser.newPage({reducedMotion:'reduce'}); p.on('pageerror',e=>{errors.push(String(e));console.log('PAGE ERROR',String(e))});
 await p.goto(base+'/portal/client?impSession=synthetic-tab&page=firms');
 await p.waitForSelector('.passes .pass');
 assert.equal(await p.locator('.pass').count(),1);
 assert.match(await p.locator('.pass').textContent(),/SYNTHETIC <img/);
 assert.equal(await p.locator('.pass img').count(),1);
 assert.match(await p.locator('#R').textContent(),/RN-123/);
 assert.match(await p.locator('#R').textContent(),/Вы работаете от этой компании/);
 assert.equal(seen.find(r=>r.path.endsWith('/context')).imp,'synthetic-tab');
 assert.deepEqual(seen.find(r=>r.path.endsWith('/context')).params,{clientId:'TEST-A',contractId:'CON-A'});
 await p.locator('#R [data-x=download]').click();
 await p.waitForFunction(()=>document.querySelector('#T').textContent.includes('Не удалось скачать'));
 assert.equal(seen.find(r=>r.path.endsWith('/storage/OBJECT-A/signed-url')).imp,'synthetic-tab');
 for(const section of ['home','deals','payments','prices','apps','rail','msgs','stats','news','firms']){
   await p.locator('#N [data-go="'+section+'"]').click();
   await p.waitForFunction(k=>document.body.dataset.lens===k,section);
   assert.doesNotMatch(await p.locator('main').textContent(),/DEMO-\d|Компания А|Раздел подготовлен|Завод 1/);
 }
 assert.equal(errors.length,0,errors.join('\n'));
 await p.close();
 mode='multi';seen.length=0;
 const q=await browser.newPage({reducedMotion:'reduce'});q.on('pageerror',e=>{errors.push(String(e));console.log('PAGE ERROR',String(e))});
 await q.goto(base+'/portal/client?page=firms');
 await q.waitForSelector('.passes .pass');
 assert.equal(await q.locator('.pass').count(),2);
 assert.equal(seen.filter(r=>r.path.endsWith('/context')).length,0);
 await q.locator('#L [data-x="open:1"]').click();
 await q.locator('#R [data-x="use"]').click();
 await q.waitForFunction(()=>window.RONA_CLIENT_CONTEXT?.getCurrentContext()?.client_id==='TEST-B');
 await assert.rejects(async()=>q.evaluate(()=>window.RONA_CLIENT_CONTEXT.select('NO','NO')));
 await q.close();
 const bad=await browser.newPage({reducedMotion:'reduce'});
 await bad.goto(base+'/portal/client?impSession=synthetic-tab&page=firms');
 await bad.waitForFunction(()=>document.body.dataset.state==='error');
 assert.equal(await bad.locator('.pass').count(),0);
 await bad.close();
 assert.equal(errors.length,0,errors.join('\n'));
 console.log('PASS client canonical runtime: exact authorized firms, escaped name, scoped request, explicit selection, malformed impersonation fails closed, navigation without demo');
} finally {await browser.close();await new Promise(r=>server.close(r));}
