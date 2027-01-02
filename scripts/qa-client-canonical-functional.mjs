import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createServer} from 'node:http';
import path from 'node:path';
import {chromium} from 'playwright';
const main=process.cwd();
const src=path.join(main,'portal-src/ecosystem-v2');
const emitted=await fs.readFile(path.join(main,'dist/portal/client.html'),'utf8');
assert.match(emitted,/client-canonical-live\.js/,'test requires current emitted canonical Client shell');
const fallback=path.resolve('dist/assets/portal-ecosystem-v2');
const seen=[];
let mode='single',pauseScope=false,releaseScope=null;
const a={client_id:'TEST-A',contract_id:'CON-A',legal_name:'SYNTHETIC <img src=x onerror=alert(1)>',current_external_contract_number:'RN-123',contract_status:'ACTIVE'};
const b={...a,client_id:'TEST-B',contract_id:'CON-B',legal_name:'SYNTHETIC B'};
const directory=c=>({...c,source:'AUTHORITATIVE_AUTHORIZED_CONTEXT_DIRECTORY_DB',documents_predicate:'CURRENT_EFFECTIVE_CONTRACTUAL_ONLY',deals_total:c.client_id==='TEST-A'?2:7,monitoring_deals_total:c.client_id==='TEST-A'?0:1,documents_total:c.client_id==='TEST-A'?5:9,applications_total:c.client_id==='TEST-A'?3:4,current_signed_contract:{document_id:'DOC-'+c.client_id.slice(-1),storage_object_id:'OBJECT-'+c.client_id.slice(-1),authoritative_filename:'Contract-'+c.client_id.slice(-1)+'.pdf'}});
const send=(res,json,status=200)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(json));};
const server=createServer(async(req,res)=>{
  const u=new URL(req.url,'http://127.0.0.1');
  if(u.pathname==='/portal/client'){res.setHeader('content-type','text/html');return res.end(emitted);}
  if(u.pathname==='/portal/monitoring-v1'){const c=[a,b].find(c=>c.client_id===u.searchParams.get('clientId')&&c.contract_id===u.searchParams.get('contractId'));seen.push({path:u.pathname,params:Object.fromEntries(u.searchParams),imp:req.headers['x-rona-impersonation-tab']});return c&&u.searchParams.get('role')==='client'&&(!['single','only-a'].includes(mode)||c===a)?send(res,{ok:true,data:{source:'RONA_MONITORING_DATA_V1',role:'client',scope:{clientId:c.client_id,contractId:c.contract_id},today:'2030-01-01',now:'2030-01-01 10:00',stale:24,src:{rail:null,road:null},deals:[],drafts:[]}}):send(res,{ok:false},403);}
  if(u.pathname.startsWith('/portal/api/')){
    seen.push({path:u.pathname,params:Object.fromEntries(u.searchParams),imp:req.headers['x-rona-impersonation-tab']});
    if(u.pathname.endsWith('/bootstrap')){
      const contexts=['single','only-a'].includes(mode)?[a]:[a,b];
      const data={contexts,company_directory:contexts.map(directory),company_directory_source:'AUTHORITATIVE_AUTHORIZED_CONTEXT_DIRECTORY_DB',company_directory_documents_predicate:'CURRENT_EFFECTIVE_CONTRACTUAL_ONLY',admin_entity_preview:mode==='single'};
      if(mode==='partial') data.company_directory=[directory(a)];
      if(mode==='no-metrics'){delete data.company_directory;delete data.company_directory_source;delete data.company_directory_documents_predicate;}
      return send(res,{ok:true,data});
    }
    if(u.pathname.endsWith('/cooperation-status')){
      const c=[a,b].find(c=>c.client_id===u.searchParams.get('clientId')&&c.contract_id===u.searchParams.get('contractId'));
      if(!c)return send(res,{ok:false},403);
      if(pauseScope&&c.client_id==='TEST-A')await new Promise(r=>{releaseScope=r;});
      return send(res,{ok:true,data:{client_id:c.client_id,contract_id:c.contract_id,suspended:false}});
    }
    if(u.pathname.endsWith('/published-prices-versions'))return send(res,{ok:true,data:{publications:1,assets:1}});
    if(u.pathname.endsWith('/published-prices-monitor'))return send(res,{ok:true,data:{source:'FORMULA_PRICE_PUBLISHED_MONITOR_V1',asOf:'2030-01-01',publishedAt:null,items:[],versions:{publications:1,assets:1}}});
    if(u.pathname.endsWith('/published-prices')){const c=[a,b].find(c=>c.client_id===u.searchParams.get('clientId')&&c.contract_id===u.searchParams.get('contractId'));return c?send(res,{ok:true,data:{source:'FORMULA_PRICE_PUBLICATION_V1',asOf:'2030-01-01',publishedAt:null,items:[]}}):send(res,{ok:false},404);}
    if(u.pathname.endsWith('/context')){
      const c=[a,b].find(c=>c.client_id===u.searchParams.get('clientId')&&c.contract_id===u.searchParams.get('contractId'));
      if(!c)return send(res,{ok:false},403);
      return send(res,{ok:true,data:{projection_contract:'ADMIN_CLIENT_SERVER_V1',contract:c,applications:[{application_id:'QA-HISTORIC-IN-2030-001',client_id:c.client_id,contract_id:c.contract_id,status:'DEAL_REGISTERED',lifecycle_state:'ARCHIVED',deal_id:'DEAL-2030-899'}],deals:[],documents:[],payments:[],prices:[]}});
    }
    return send(res,{ok:false},404);
  }
  if(u.pathname.startsWith('/assets/portal-ecosystem-v2/')){
    const name=u.pathname.split('/assets/portal-ecosystem-v2/')[1];
    let payload;
    for(const location of [fallback])try{payload=await fs.readFile(location+'/'+name);break}catch{}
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
async function nativeGo(p,k){for(let i=0;i<15;i++){const c=p.locator('#N [data-go='+k+'].c');if(await c.count()){await c.click();await p.waitForFunction(k=>document.body.dataset.lens===k,k);return;}await p.locator('.nav9 [data-roll="1"]').click();await p.waitForTimeout(70);}throw Error('native nav target unavailable '+k);}
try {
 const p=await browser.newPage({reducedMotion:'reduce'});await p.routeWebSocket('**/*',ws=>ws.close()); p.on('pageerror',e=>{errors.push(String(e));console.log('PAGE ERROR',String(e))});
 await p.goto(base+'/portal/client?impSession=synthetic-tab&page=firms');
 await p.waitForSelector('#L .cf-firms button');
 await p.waitForFunction(()=>document.body.dataset.cooperation==='active');
 assert.equal(await p.locator('#L .cf-firms button').count(),1);
 assert.match(await p.locator('#L .cf-firms button').textContent(),/SYNTHETIC <img/);
 assert.equal(await p.locator('#L .cf-firms img').count(),0);
 assert.equal(await p.locator('#client-firms-scene canvas').count(),2);
 assert.equal(await p.locator('.pass,.passes').count(),0);
 await p.waitForFunction(()=>window.RONA_CLIENT_FIRMS_VIEW.shown.length===1);
 assert.match(await p.locator('#R').textContent(),/RN-123/);
 assert.equal(await p.locator('#R dt').filter({hasText:'Сделок'}).locator('xpath=following-sibling::dd[1]').textContent(),'0');
 assert.equal(await p.locator('#R dt').filter({hasText:'Документов'}).locator('xpath=following-sibling::dd[1]').textContent(),'5');
 assert.match(await p.locator('#R').textContent(),/Вы работаете от этой компании/);
 assert.equal(seen.find(r=>r.path.endsWith('/context')).imp,'synthetic-tab');
 assert.deepEqual(seen.find(r=>r.path.endsWith('/context')).params,{clientId:'TEST-A',contractId:'CON-A'});
 await p.locator('#R [data-x=download]').click();
 await p.waitForFunction(()=>document.querySelector('#T').textContent.includes('Не удалось скачать'));
 assert.equal(seen.find(r=>r.path.endsWith('/storage/OBJECT-A/signed-url')).imp,'synthetic-tab');
 for(const section of ['mon','prices','apps','msgs','stats','news','firms']){
   await nativeGo(p,section);
   await p.waitForFunction(k=>document.body.dataset.lens===k,section);
   const mainTexts=await p.locator('main').allTextContents();assert.ok(mainTexts.length>0);assert.doesNotMatch(mainTexts.join('\n'),/DEMO-\d|Компания А|Раздел подготовлен|Завод 1|QA-HISTORIC-IN-2030-001|DEAL-2030-899/);
   if(section==='mon'){await p.locator('body[data-monitoring-native=true] #Q').waitFor({state:'visible'});await p.waitForFunction(()=>document.querySelector('#Q')?.textContent.includes('Сделок нет'));assert.equal(await p.locator('#P .pin').count(),0);assert.ok(seen.some(r=>r.path==='/portal/monitoring-v1'&&r.params.clientId==='TEST-A'&&r.params.contractId==='CON-A'&&r.imp==='synthetic-tab'));}
   if(section==='prices'){
     await p.locator('body[data-cooperation="active"][data-state="price-native-empty"]').waitFor({state:'attached'});
     for(const sel of ['.market .offers tbody tr','.term>.thead','.term>.cmp','.term>.plot'])assert.equal(await p.locator(sel).count(),1,sel);
     assert.deepEqual(await p.locator('.terms dd').allTextContents(),['—','—','—','—']);
     assert.equal(await p.locator('.market button:enabled,.via button:enabled,.term button:enabled,.published-role-actions button:enabled').count(),0);
     assert.equal(await p.locator('#pins .pin,.hold').count(),0);
     assert.match(await p.locator('.price-unbound').textContent(),/Прайс ещё не опубликован/);
   }
 }
 assert.equal(errors.length,0,errors.join('\n'));
 await p.close();
 mode='multi';seen.length=0;
 const q=await browser.newPage({reducedMotion:'reduce'});await q.routeWebSocket('**/*',ws=>ws.close());q.on('pageerror',e=>{errors.push(String(e));console.log('PAGE ERROR',String(e))});
 await q.goto(base+'/portal/client?page=firms');
 await q.waitForSelector('#L .cf-firms button');
 assert.equal(await q.locator('#L .cf-firms button').count(),2);
 await q.waitForFunction(()=>window.RONA_CLIENT_FIRMS_VIEW.shown.length===2);
 assert.equal(await q.evaluate(()=>window.RONA_CLIENT_FIRMS_VIEW.working),-1);
 assert.equal(seen.filter(r=>r.path.endsWith('/context')).length,0);
 await q.locator('#L [data-x="open:1"]').click();
 assert.equal(await q.locator('#R dt').filter({hasText:'Сделок'}).locator('xpath=following-sibling::dd[1]').textContent(),'1');
 assert.equal(await q.locator('#R dt').filter({hasText:'Документов'}).locator('xpath=following-sibling::dd[1]').textContent(),'9');
 assert.doesNotMatch(await q.locator('#R').textContent(),/TEST-A/);
 assert.equal(seen.filter(r=>r.path.endsWith('/context')).length,0);
 await q.locator('#R [data-x="use"]').click();
 await q.waitForFunction(()=>window.RONA_CLIENT_CONTEXT?.getCurrentContext()?.client_id==='TEST-B');
 await assert.rejects(async()=>q.evaluate(()=>window.RONA_CLIENT_CONTEXT.select('NO','NO')));
 await q.locator('#L [data-x="open:0"]').click();
 await q.locator('#R [data-x=download]').click();
 await q.waitForFunction(()=>document.querySelector('#T').textContent.includes('Не удалось скачать'));
 assert.equal(await q.evaluate(()=>window.RONA_CLIENT_CONTEXT.getCurrentContext().client_id),'TEST-B','download must not change active company');
 pauseScope=true;await q.locator('#R [data-x="use"]').click();
 await q.waitForFunction(()=>document.body.dataset.cooperation==='pending');
 assert.equal(await q.evaluate(()=>window.RONA_CLIENT_FIRMS_VIEW.working),1,'pending server response must not change working company');
 assert.equal(await q.evaluate(()=>window.RONA_CLIENT_CONTEXT.getCurrentContext()),null,'pending server response cannot authorize a context');
 assert.match(await q.locator('#firm').textContent(),/SYNTHETIC B/);
 for(let i=0;i<50&&!releaseScope;i++)await new Promise(r=>setTimeout(r,20));
 assert.ok(releaseScope,'real test server received pending switch');pauseScope=false;releaseScope();
 await q.waitForFunction(()=>window.RONA_CLIENT_CONTEXT?.getCurrentContext()?.client_id==='TEST-A');
 assert.equal(await q.evaluate(()=>window.RONA_CLIENT_FIRMS_VIEW.working),0);
 assert.deepEqual(seen.filter(r=>r.path.endsWith('/context')).map(r=>r.params),[{clientId:'TEST-B',contractId:'CON-B'},{clientId:'TEST-A',contractId:'CON-A'}]);
 // Persisted pages must discard even selection-only authorized directory snapshots.
 const freeze=async p=>{await p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})));assert.equal(await p.evaluate(()=>window.RONA_CLIENT_CONTEXT.getCurrentContext()),null);assert.deepEqual(await p.evaluate(()=>window.RONA_CLIENT_CONTEXT.getAuthorizedContexts()),[]);assert.equal(await p.locator('#L .cf-firms button').count(),0);assert.equal(await p.locator('#client-firms-scene').isVisible(),false);assert.equal(await p.locator('body').getAttribute('data-cooperation'),'pending');};
 const resume=async(p,id)=>{const before=seen.filter(r=>r.path.endsWith('/bootstrap')).length;await p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));await p.waitForFunction(id=>window.RONA_CLIENT_CONTEXT.getCurrentContext()?.client_id===id,id);assert.equal(seen.filter(r=>r.path.endsWith('/bootstrap')).length,before+1);};
 await freeze(q);await resume(q,'TEST-A');assert.equal(await q.locator('#L .cf-firms button').count(),2);await q.locator('#L [data-x="open:1"]').click();await q.locator('#R [data-x="use"]').click();await q.waitForFunction(()=>window.RONA_CLIENT_CONTEXT.getCurrentContext()?.client_id==='TEST-B');await nativeGo(q,'mon');await freeze(q);mode='only-a';await resume(q,'TEST-A');await nativeGo(q,'firms');await q.locator('#L .cf-firms button').first().waitFor();assert.deepEqual(await q.evaluate(()=>window.RONA_CLIENT_CONTEXT.getAuthorizedContexts().map(c=>c.client_id)),['TEST-A']);assert.equal(await q.locator('#L .cf-firms button').count(),1);await assert.rejects(async()=>q.evaluate(()=>window.RONA_CLIENT_CONTEXT.select('TEST-B','CON-B')));await q.close();
 mode='multi';const restored=await browser.newPage({reducedMotion:'reduce'});await restored.routeWebSocket('**/*',ws=>ws.close());restored.on('pageerror',e=>errors.push(String(e)));await restored.goto(base+'/portal/client?page=firms');await restored.waitForFunction(()=>document.body.dataset.cooperation==='selection');assert.equal(await restored.locator('#L .cf-firms button').count(),2);await freeze(restored);mode='only-a';await resume(restored,'TEST-A');assert.deepEqual(await restored.evaluate(()=>window.RONA_CLIENT_CONTEXT.getAuthorizedContexts().map(c=>c.client_id)),['TEST-A']);assert.equal(await restored.locator('#L .cf-firms button').count(),1);await restored.close();console.log('CLIENT_PERSISTED_DIRECTORY_REVALIDATION_PASS');
 mode='multi';const bad=await browser.newPage({reducedMotion:'reduce'});await bad.routeWebSocket('**/*',ws=>ws.close());
 await bad.goto(base+'/portal/client?impSession=synthetic-tab&page=firms');
 await bad.waitForFunction(()=>document.body.dataset.state==='error');
 assert.equal(await bad.locator('#L .cf-firms button').count(),0);
 await bad.close();
 mode='partial';const partial=await browser.newPage({reducedMotion:'reduce'});await partial.routeWebSocket('**/*',ws=>ws.close());await partial.goto(base+'/portal/client?page=firms');
 await partial.waitForFunction(()=>document.body.dataset.state==='error');assert.equal(await partial.locator('#L .cf-firms button').count(),0);await partial.close();
 mode='no-metrics';const neutral=await browser.newPage({reducedMotion:'reduce'});await neutral.routeWebSocket('**/*',ws=>ws.close());await neutral.goto(base+'/portal/client?page=firms');
 await neutral.waitForSelector('#L .cf-firms button');
 assert.equal(await neutral.locator('#R dt').filter({hasText:'Сделок'}).locator('xpath=following-sibling::dd[1]').textContent(),'—');
 assert.equal(await neutral.locator('#R dt').filter({hasText:'Документов'}).locator('xpath=following-sibling::dd[1]').textContent(),'—');
 assert.equal(await neutral.locator('#R [data-x=download]').count(),0);
 await neutral.close();
 assert.equal(errors.length,0,errors.join('\n'));
 console.log('PASS client canonical runtime: exact authorized firms, escaped name, scoped request, explicit selection, malformed impersonation and partial directory fail closed, exact independent metrics and neutral missing metrics, download preserves company, A-B-A isolation, navigation without demo');
} finally {await browser.close();await new Promise(r=>server.close(r));}
