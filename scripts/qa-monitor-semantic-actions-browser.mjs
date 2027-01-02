import assert from 'node:assert/strict';
import {assertMonitorActionStyle} from '../tests/fixtures/monitor-semantic-actions-qa.mjs';
import {createServer} from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
import {nativeMarketFixture} from '../tests/fixtures/market-terminal-synthetic-v1.mjs';
const roleClient={client_id:'QA-A',contract_id:'CON-A',legal_name:'Synthetic A'},pub='2030-01-01T10:00:00.123456+00:00',asOf='2030-01-01',versions={publications:1,assets:1};
const row={product:'QA FIXED',producer:'QA MAKER',originCountryCode:'BY',destinationCountryCode:'UZ',destination:'QA STATION',border:null,basis:'DAP',currency:'USD',unit:'TONNE',transport:'RAIL',minimumWagons:1,formula:null,fixedPrice:'731.125',validFrom:asOf,validTo:'2030-01-30',buyerPayments:[{advancePercent:100,balancePercent:0,balanceTrigger:'PREPAYMENT'}],paymentDeadlineBankingDays:null,availability:'CURRENT'};
const {availability,...sale}=row;
const id='11111111-1111-4111-8111-111111111111',admin={...sale,id,revision:1,status:'DRAFT',createdAt:'2030-01-01T00:00:00Z',supplier:'QA INTERNAL',supplierPayment:{advancePercent:100,balancePercent:0,balanceTrigger:'PREPAYMENT'},qualityPassportRegistryId:null,sourceReference:null,sourceDate:null};
const model={kind:'FIXED_LEVEL',currentValue:row.fixedPrice,points:[]};
let posts=0,mode='published';
// Default CI exercises the actual previously missed legacy #enter animation and slow font/source path.
const firstMotion=process.env.QA_PRICE_REDUCED!=='1',enterHash=process.env.QA_PRICE_NO_ENTER_HASH!=='1';
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const client={client_id:'RONA-C001',legal_name:'Synthetic Company Ltd',tax_identifier:'SYNTH-TAX',registration_identifier:'SYNTH-REG',registration_country:'Test',authority_state:'CONFIRMED',lifecycle_state:'ACTIVE',profile:{shortName:'Synthetic Company'},history:[],contracts:[],agents:[],applications:[],deals:[],users:[]};
const agent={id:'11111111-1111-4111-8111-111111111111',agent_id:'S-001',name:'Synthetic Agent Ltd',kind:'LEGAL_ENTITY',country:'Test',tax:'SYNTH',registration:'SYNTH',representative:'Synthetic Representative',profile:{},signed:true,contract_number:'SYNTH-01',kyc_state:'PASSED',clients:[],history:[],users:[]};
const now=new Date().toISOString();const risk={checkedAt:now,companies:{status:'INCOMPLETE',checkedAt:now},agents:{status:'INCOMPLETE',checkedAt:now},items:[]};
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1'),send=(data,status=200)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
 if(req.method!=='GET'){posts++;return send({},405);}
 if(u.pathname==='/semantic-fixture'){res.setHeader('content-type','text/html');return res.end(fixture(u.searchParams));}
 if(['/portal/admin','/portal/client','/portal/agent'].includes(u.pathname)){res.writeHead(200,{'Content-Type':'text/html'});return res.end(await fs.readFile('dist'+u.pathname+'.html'));}
 if(u.pathname.startsWith('/assets/portal-ecosystem-v2/')&&!u.pathname.includes('..')){try{const file='dist'+u.pathname,data=await fs.readFile(file);res.writeHead(200,{'Content-Type':({'.js':'text/javascript','.css':'text/css','.webp':'image/webp','.woff':'font/woff','.woff2':'font/woff2','.wasm':'application/wasm'}[path.extname(file)]||'application/octet-stream')});return res.end(data);}catch{}}
 if(u.pathname.endsWith('/companies/register'))return send({ok:true,data:{clients:[client]}});
 if(u.pathname.endsWith('/agents/cards'))return send({ok:true,data:{agents:[agent]}});
 if(u.pathname.endsWith('/companies/risk-monitor'))return send({ok:true,data:risk});
 if(u.pathname==='/portal/market-native-v1'){return send(nativeMarketFixture(new Date()));}
 if(u.pathname.endsWith('/admin-authority/prices/versions')){await pause(300);return send({ok:true,data:{source:'FORMULA_PRICE_VERSIONS_V1',prices:{version:1,updatedAt:pub},publications:{version:1,updatedAt:pub}}});}
 if(u.pathname.endsWith('/admin-authority/prices/formula-monitor')){await pause(500);return send({ok:true,data:{source:'FORMULA_DRAFT_MONITOR_V1',asOf,items:[admin],monitors:{[id]:model}}});}
 if(u.pathname.endsWith('/admin-authority/prices/publication-preview'))return send({ok:true,data:{source:'FORMULA_PRICE_PUBLICATION_PREVIEW_V1',items:[sale],fingerprint:'a'.repeat(64),audience:['CLIENT','AGENT'],publishedAt:pub,alreadyPublished:true}});
 if(u.pathname.endsWith('/client/bootstrap')){await pause(300);return send({ok:true,data:{contexts:[roleClient],selected_context:roleClient}});}
 if(u.pathname.endsWith('/client/context'))return send({ok:true,data:{projection_contract:'ADMIN_CLIENT_SERVER_V1',contract:roleClient,applications:[],deals:[],documents:[],payments:[],prices:[]}});
 if(u.pathname.endsWith('/client/cooperation-status'))return send({ok:true,data:{client_id:roleClient.client_id,contract_id:roleClient.contract_id,suspended:mode==='suspended'}});
 if(u.pathname.endsWith('/agent/bootstrap')){await pause(300);return send({ok:true,data:{agentPersonId:'AGENT-QA',displayAlias:'Synthetic Agent',directoryStatus:'READY',directoryClients:[]}});}
 if(u.pathname.endsWith('/agent/cooperation-status'))return send({ok:true,data:{agent_person_id:'AGENT-QA',suspended:mode==='suspended'}});
 if(u.pathname.endsWith('/published-prices-versions'))return send({ok:true,data:versions});
 if(u.pathname.endsWith('/published-prices-monitor')){await pause(600);return send({ok:true,data:{source:'FORMULA_PRICE_PUBLISHED_MONITOR_V1',publishedAt:mode==='empty'?null:pub,asOf,versions,items:mode==='empty'?[]:[{offer:row,passportKey:null,monitor:model}]}});}
 if(u.pathname.endsWith('/commercial-proposals'))return send({ok:true,data:{source:'AGENT_CP_LIST_V1',publishedAt:pub,items:[]}});
 return send({},404);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-webgl']});
const codes={ru:'Действие',en:'Action',zh:'操作'};
const cases=[
 ['blue-solid','agent','prices','key r','data-agent-cp-prepare','blue',true],
 ['blue-outline','client','prices','key','data-published-passport','blue',false],
 ['gold-solid','admin','prices','key r','data-price-publish','gold',true],
 ['gold-outline','admin','apps','key','data-do="give"','gold',false],
 ['green-solid','client','apps','key r','data-do="yes"','green',true],
 ['green-outline','admin','apps','key','data-do="res"','green',false],
 ['red-solid','admin','apps','key r','data-do="nores"','red',true],
 ['red-outline','client','apps','key','data-rq-response="CLIENT_DECLINE"','red',false],
 ['neutral-primary','client','prices','key r','data-go="apps"','neutral',true],
 ['neutral-unknown','agent','news','key','data-unknown="safe"','neutral',false],
 ['neutral-wrong-lens','agent','news','key r','data-do="give"','neutral',true],
 ['blue-disabled','agent','prices','key r','data-agent-cp-download disabled','blue',true],
 ['red-outline-disabled','client','apps','key','data-rq-response="CLIENT_DECLINE" aria-disabled="true"','red',false],
];
const special=[['power','key power','data-action="logout"'],['segmented','key','aria-pressed="true"'],['price-filter','key','data-published-price="product:0"'],['plus','key sq','data-do="more"'],['minus','key','data-do="less"'],['risk','key risk-suspend-button','data-risk-action="suspend"'],['retire','key counterparty-delete','data-cr="delete-counterparty"'],['step','key','data-step="1"'],['view','key','data-view="route"'],['link','lk9','data-cr="attach:0"'],['card','deal','data-deal="0"']];
function fixture(q){const lang=q.get('lang')||'ru',role=q.get('role')||'client',lens=q.get('lens')||'prices',label=codes[lang];return `<!doctype html><html lang="${lang==='zh'?'zh-CN':lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{background:#040914;color:white;font:16px sans-serif}.key{display:inline-flex;align-items:center;justify-content:center;height:40px;padding:0 12px;border:1px solid red;background:linear-gradient(red,black);color:white;font:400 16px sans-serif}.key.r{font-weight:500}.key:disabled{opacity:.55}.key[aria-pressed=true]{background:green}.test{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;padding:12px}.top{position:static}.key:hover{filter:brightness(1.18)}</style><link id="semantic" rel="stylesheet" href="/assets/portal-ecosystem-v2/monitor-semantic-actions-v1.css"></head><body data-role="${role}" data-lens="${lens}"><main class="test">${cases.filter(x=>x[1]===role&&x[2]===lens).map(([id,r,l,cl,at])=>`<button id="${id}" type="button" class="${cl}" ${at}>${label}</button>`).join('')}${special.map(([id,cl,at])=>`<button id="${id}" type="button" class="${cl}" ${at}>${label}</button>`).join('')}<header class="top"><button id="header" class="key">${label}</button><nav id="N"><button class="key" id="nav">${label}</button></nav></header><div class="seg"><button id="seg" class="key">${label}</button></div><div class="stp"><button id="stepper" class="key">${label}</button></div></main></body></html>`;}
const cssProps=['display','width','height','padding','fontFamily','fontSize','fontWeight','cursor','pointerEvents','outlineWidth'];
async function snapshot(page){return page.evaluate(props=>{const styleButtons=()=>[...document.querySelectorAll('button')].filter(e=>e.getClientRects().length).map(e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e);return {tone:c.getPropertyValue('--rona-action-tone').trim(),tag:e.id||e.getAttribute('data-do')||e.getAttribute('data-go')||e.className,geometry:{x:r.x,y:r.y,w:r.width,h:r.height},layout:Object.fromEntries(props.map(k=>[k,c[k]])),state:[e.disabled,e.getAttribute('aria-disabled'),e.getAttribute('aria-pressed'),e.getAttribute('aria-current'),e.tabIndex],paint:[c.backgroundImage,c.backgroundColor,c.boxShadow,c.color,c.opacity,c.borderRadius,c.filter]};});const css=[...document.querySelectorAll('link[rel=stylesheet]')].find(x=>x.href.includes('/monitor-semantic-actions-v1.css'));if(!css)throw Error('semantic stylesheet missing');const current=styleButtons();css.disabled=true;const original=styleButtons();css.disabled=false;return{current,original};},cssProps);}
function verifyGeometry(beforeAfter,where){const {current,original}=beforeAfter;assert.equal(current.length,original.length,where);for(let i=0;i<current.length;i++){const a=current[i],b=original[i];assert.equal(a.tag,b.tag,where);assert.deepEqual(a.geometry,b.geometry,where+' '+a.tag);assert.deepEqual(a.layout,b.layout,where+' '+a.tag);assert.deepEqual(a.state,b.state,where+' '+a.tag);if(!a.tone)assert.deepEqual(a.paint,b.paint,where+' protected control '+a.tag);else assert.ok(['neutral','blue','green','gold','red'].includes(a.tone),where+' semantic '+a.tag);}}
try{
 // Compare all five exact semantic palettes in both primary/outline states, desktop/mobile, all role/language contexts.
 for(const [role,lens] of [...new Set(cases.map(c=>c[1]+'|'+c[2]))].map(s=>s.split('|')))for(const [width,height,lang] of [[1366,768,'ru'],[1024,768,'en'],[390,844,'zh']]){
  const p=await browser.newPage({viewport:{width,height},reducedMotion:width===1366?'no-preference':'reduce'});await p.goto(origin+`/semantic-fixture?role=${role}&lens=${lens}&lang=${lang}`);await p.evaluate(()=>document.fonts.ready);verifyGeometry(await snapshot(p),`${role}/${lens}/${width}`);if(width===1366)await p.waitForTimeout(250); // Test toggled CSS synchronously; let the source 0.2s shadow transition settle.
  for(const [id,r,l,cl,at,tone,solid] of cases.filter(x=>x[1]===role&&x[2]===lens)){const b=p.locator('#'+id);await assertMonitorActionStyle(b,tone,{solid});if(!at.includes('disabled')){await b.hover();if(width===1366)await p.waitForTimeout(250);await assertMonitorActionStyle(b,tone,{solid,hover:true});await p.mouse.move(0,0);if(width===1366)await p.waitForTimeout(250);await p.keyboard.press('Tab');await b.focus();assert.equal(await b.evaluate(e=>e.matches(':focus-visible')&&getComputedStyle(e).outlineColor==='rgb(255, 255, 255)'),true);await b.evaluate(e=>e.blur());}}
  const gate=await p.evaluate(()=>{let disabledClicks=0,d=document.querySelector('button:disabled');if(d){d.addEventListener('click',()=>disabledClicks++);d.click();}return disabledClicks;});assert.equal(gate,0,'native disabled click still blocked');
  const excluded=[...special.map(x=>x[0]),'header','nav','seg','stepper'];for(const id of excluded)assert.equal(await p.locator('#'+id).evaluate(e=>getComputedStyle(e).getPropertyValue('--rona-action-tone').trim()),'',id);
  // Dedicated Monitor owns its exact source; global override never applies.
  await p.evaluate(()=>{document.body.dataset.lens='mon';document.body.classList.add('mn')});assert.equal(await p.locator('button').first().evaluate(e=>getComputedStyle(e).getPropertyValue('--rona-action-tone').trim()),'');verifyGeometry(await snapshot(p),'Monitor source excluded');console.log('MONITOR_ACTION_PALETTE_PASS',role,lens,width,lang);await p.close();
 }
 // Real emitted role entrypoints, every current navigable section at desktop and mobile, no business writes.
 const roles=['admin','client','agent'];for(const role of roles)for(const [width,height,lang] of [[1366,768,'ru'],[390,844,'zh']]){
  const p=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'}),errors=[];p.on('pageerror',e=>errors.push(String(e)));await p.route('**/*',r=>r.request().url().startsWith(origin+'/')&&r.request().method()==='GET'?r.continue():r.abort());await p.routeWebSocket('**/*',s=>s.close());await p.goto(origin+`/portal/${role}?page=prices&lang=${lang}`);await p.locator('#N [data-go=prices]').waitFor();if(role==='admin')await p.locator('[data-price-already-published]').waitFor();else await p.locator('body[data-state=price-published] .published-terminal').waitFor();await p.evaluate(()=>document.fonts.ready);
  const routes=await p.locator('#N [data-go]').evaluateAll(ns=>ns.map(n=>n.dataset.go));const expected={admin:['people','prices','apps','mon','cash','bonus','radio','stats','news'],client:['prices','apps','mon','msgs','stats','news','firms'],agent:['people','prices','mon','econ','reward','stats','news','msgs']};assert.deepEqual(routes,expected[role]);for(const lens of ['prices',...routes.filter(x=>x!=='prices')]){if(lens!=='prices'){for(let turn=0;turn<15&&!await p.locator(`#N [data-go="${lens}"].c`).count();turn++){await p.locator('.nav9 [data-roll="1"]').click();await p.waitForTimeout(70);}const target=p.locator(`#N [data-go="${lens}"].c`);await target.waitFor({state:'visible'});const hit=await target.evaluate(e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2));});assert.ok(hit,role+'/'+lens+' source carousel centre pointer must hit target');await target.click();await p.waitForFunction(x=>document.body.dataset.lens===x,lens);}await p.waitForTimeout(80);await p.mouse.move(0,0);const proof=await snapshot(p);verifyGeometry(proof,`${role}/${lens}/${width}`);const applied=proof.current.filter(x=>x.tone);const protectedCount=proof.current.length-applied.length;console.log('MONITOR_ACTION_ACTUAL_SECTION_PASS',role,width,lang,lens,applied.length,protectedCount,applied.map(x=>x.tone).join(','));}
  assert.deepEqual(errors,[]);await p.close();
 }
 assert.equal(posts,0);
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
