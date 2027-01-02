import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createServer} from 'node:http';
import path from 'node:path';
import {chromium} from 'playwright';
const A={client_id:'QA-A',contract_id:'CON-A',legal_name:'Synthetic A'}, B={client_id:'QA-B',contract_id:'CON-B',legal_name:'Synthetic B'};
const seen=[],status={ 'QA-A':true,'QA-B':false,agent:true };
let multi=false,invalid=false,delayA=false;
const send=(res,json,code=200)=>{res.writeHead(code,{'content-type':'application/json'});res.end(JSON.stringify(json))};
const srv=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1');
 if(['/portal/client','/portal/agent'].includes(u.pathname)){res.setHeader('content-type','text/html');return res.end(await fs.readFile('dist'+u.pathname+'.html'));}
 if(u.pathname.startsWith('/portal/api/')){
  seen.push({path:u.pathname,params:Object.fromEntries(u.searchParams),imp:req.headers['x-rona-impersonation-tab']});
  if(u.pathname.endsWith('/client/bootstrap'))return send(res,{ok:true,data:{contexts:multi?[A,B]:[A]}});
  if(u.pathname.endsWith('/client/cooperation-status')){
   const c=[A,B].find(c=>c.client_id===u.searchParams.get('clientId')&&c.contract_id===u.searchParams.get('contractId'));if(!c)return send(res,{ok:false},403);
   const answer={ok:true,data:{client_id:invalid?'FOREIGN':c.client_id,contract_id:c.contract_id,suspended:status[c.client_id]}};
   if(delayA&&c===A)await new Promise(r=>setTimeout(r,700));
   return send(res,answer);
  }
  if(u.pathname.endsWith('/client/context')){
   const c=[A,B].find(c=>c.client_id===u.searchParams.get('clientId')&&c.contract_id===u.searchParams.get('contractId'));
   return send(res,{ok:true,data:{projection_contract:'ADMIN_CLIENT_SERVER_V1',contract:c,applications:[],deals:[],documents:[],payments:[],prices:[]}});
  }
  if(u.pathname.endsWith('/published-prices-versions'))return send(res,{ok:true,data:{publications:1,assets:1}});
    if(u.pathname.endsWith('/published-prices-monitor'))return send(res,{ok:true,data:{source:'FORMULA_PRICE_PUBLISHED_MONITOR_V1',asOf:'2030-01-01',publishedAt:null,items:[],versions:{publications:1,assets:1}}});
    if(u.pathname.endsWith('/published-prices'))return send(res,{ok:true,data:{source:'FORMULA_PRICE_PUBLICATION_V1',asOf:'2030-01-01',publishedAt:null,items:[]}});
  if(u.pathname.endsWith('/agent/bootstrap'))return send(res,{ok:true,data:{agentPersonId:'AGENT-QA',displayAlias:'Synthetic agent',directoryStatus:'READY',directoryClients:[]}});
  if(u.pathname.endsWith('/agent/cooperation-status'))return send(res,{ok:true,data:{agent_person_id:invalid?'FOREIGN':'AGENT-QA',suspended:status.agent}});
  return send(res,{ok:false},404);
 }
 if(u.pathname.startsWith('/assets/portal-ecosystem-v2/')){try{const file='dist'+u.pathname,types={'.js':'text/javascript','.css':'text/css','.webp':'image/webp','.woff2':'font/woff2'};res.setHeader('content-type',types[path.extname(file)]||'application/octet-stream');return res.end(await fs.readFile(file));}catch{}}
 res.statusCode=404;res.end('{}');
});
await new Promise(r=>srv.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+srv.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-webgl']});
const errors=[];
const state=(p,s)=>p.waitForFunction(s=>document.body.dataset.cooperation===s,s);
const refresh=p=>p.evaluate(()=>window.dispatchEvent(new Event('focus')));
async function locked(p){
 await state(p,'suspended');
 assert.equal(await p.locator('body').getAttribute('data-lens'),'mon','suspended target stays on the approved unified Monitoring lens');
 assert.equal(await p.locator('#N').evaluate(n=>n.inert),true);
 if(await p.locator('body').getAttribute('data-role')==='client')assert.equal(await p.evaluate(()=>window.RONA_CLIENT_CONTEXT.getCurrentContext()),null);
 assert.equal(await p.locator('main').evaluate(n=>n.inert),true);
 assert.equal(await p.locator('#exit').evaluate(n=>n.inert),false);
 assert.equal(await p.locator('#cooperation-retry').isVisible(),false);
 assert.equal(await p.locator('#cooperation-lock .risk-excommunicado-stamp').isVisible(),true);
 assert.match(await p.locator('#cooperation-lock').textContent(),/RONA TRADE.*EXCOMMUNICADO/s);
 const rect=await p.locator('#cooperation-lock .risk-excommunicado-stamp').boundingBox();assert.ok(rect.width>200&&rect.height>200);
 // Programmatic ordinary click must not bypass the presentation lock.
 await p.evaluate(()=>document.querySelector('#N [data-go="prices"]').click());
 assert.equal(await p.locator('body').getAttribute('data-lens'),'mon','suspended target stays on the approved unified Monitoring lens');
}
try{
 const a=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});await a.routeWebSocket('**/*',ws=>ws.close());a.on('pageerror',e=>errors.push(String(e)));
 await a.goto(base+'/portal/client?page=payments');await locked(a);
 assert.equal(await a.evaluate(()=>window.RONA_CLIENT_FIRMS_VIEW.working),-1,'suspended first target never becomes working company');
 assert.equal(seen.filter(x=>x.path.endsWith('/client/context')).length,0);
 status['QA-A']=false;await refresh(a);await state(a,'active');
 await a.waitForFunction(()=>window.RONA_CLIENT_CONTEXT.getCurrentContext()?.client_id==='QA-A');
 await a.locator('#N [data-go=prices]').click();assert.equal(await a.locator('body').getAttribute('data-lens'),'prices');
 status['QA-A']=true;await refresh(a);await locked(a);
 invalid=true;await refresh(a);await state(a,'error');
 assert.equal(await a.locator('#N').evaluate(n=>n.inert),true);
 assert.equal(await a.locator('#cooperation-lock .risk-excommunicado-stamp').isVisible(),false);
 invalid=false;status['QA-A']=false;await a.locator('#cooperation-retry').click();await state(a,'active');await a.close();
 multi=true;status['QA-A']=true;
 const m=await browser.newPage({viewport:{width:1024,height:768},reducedMotion:'reduce'});await m.routeWebSocket('**/*',ws=>ws.close());m.on('pageerror',e=>errors.push(String(e)));
 await m.goto(base+'/portal/client?page=firms');await state(m,'selection');
 await m.locator('#R [data-x=use]').click();await locked(m);
 assert.equal(await m.evaluate(()=>window.RONA_CLIENT_FIRMS_VIEW.working),-1,'suspended selected target never becomes working company');
 assert.equal(await m.locator('#cooperation-company option').count(),1);
 assert.equal(await m.locator('#cooperation-company option').textContent(),'Synthetic B');
 await m.locator('#cooperation-switch button').click();await state(m,'active');
 assert.equal(await m.evaluate(()=>window.RONA_CLIENT_CONTEXT.getCurrentContext().client_id),'QA-B');
 // A delayed old response must not re-lock B after choosing it.
 delayA=true;await m.evaluate(()=>{window.RONA_CLIENT_CONTEXT.select('QA-A','CON-A');});
 await state(m,'pending');await m.locator('#cooperation-switch button').click();await state(m,'active');
 await m.waitForTimeout(850);assert.equal(await m.locator('body').getAttribute('data-cooperation'),'active');
 assert.equal(await m.evaluate(()=>window.RONA_CLIENT_CONTEXT.getCurrentContext().client_id),'QA-B');delayA=false;await m.close();
 const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});await p.routeWebSocket('**/*',ws=>ws.close());p.on('pageerror',e=>errors.push(String(e)));
 await p.goto(base+'/portal/agent?page=clients');await locked(p);
 assert.equal(await p.locator('#cooperation-switch').isVisible(),false);
 status.agent=false;await state(p,'active'); // actual visible scheduled poll, no refresh/relogin
 // The source-native mobile carousel exposes the selected tab at its centre.
 for(let turn=0;turn<15&&!await p.locator('#N [data-go=people].c').count();turn++){
   await p.locator('.nav9 [data-roll="1"]').click();await p.waitForTimeout(70);
 }
 const people=p.locator('#N [data-go=people].c');await people.waitFor({state:'visible'});
 assert.equal(await people.evaluate(e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2));}),true,'centered Agent Clients tab receives the real pointer after resume');
 assert.equal(await people.isEnabled(),true);await people.click();
 assert.equal(await p.locator('body').getAttribute('data-lens'),'people');
 status.agent=true;await refresh(p);await locked(p);await p.close();
 assert.equal(errors.length,0,errors.join('\n'));
 console.log('ROLE_COOPERATION_LOCK_BROWSER=PASS deep links, exact scopes, no context fetch suspended, trusted explicit switch, stale response, owner resume, fail closed, logout and no agent global scope bleed');
}finally{await browser.close();await new Promise(r=>srv.close(r));}
