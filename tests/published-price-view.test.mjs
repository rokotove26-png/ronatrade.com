import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import '../portal-src/ecosystem-v2/assets/price-observation-series-v1.js';
import '../portal-src/ecosystem-v2/assets/published-price-view.js';
import '../portal-src/ecosystem-v2/assets/role-prices-design-v1.js';
const {parse,parseJoined,parseMonitor,store,view,publicationEvents}=globalThis.RONA_PUBLISHED_PRICES;
const row={product:'QA PRODUCT',producer:'QA MAKER',originCountryCode:'AA',destinationCountryCode:'BB',destination:'DAP QA STATION',border:null,basis:'DAP',currency:'USD',unit:'TONNE',transport:'RAIL',minimumWagons:1,formula:null,fixedPrice:'731.125',validFrom:'2030-01-01',validTo:'2030-01-31',buyerPayments:[{advancePercent:20,balancePercent:80,balanceTrigger:'DAP_DELIVERY'},{advancePercent:0,balancePercent:100,balanceTrigger:'DAP_DELIVERY'}],paymentDeadlineBankingDays:null,availability:'CURRENT'};
const make=(items=[row])=>({source:'FORMULA_PRICE_PUBLICATION_V1',publishedAt:'2030-01-01T10:00:00.123456+00:00',asOf:'2030-01-01',items});
test('exact sales only projection, date validity and decimal precision fail closed',()=>{
 assert.equal(parse(make()).items[0].fixedPrice,'731.125');
 for(const val of [{...row,supplier:'secret'},{...row,id:'draft'},{...row,fixedPrice:731},{...row,validTo:'2029-12-31'},{...row,availability:'UPCOMING'},{...row,formula:{indexCode:'IDX',salePremium:'1.2',purchasePremium:'0.3',pricingDateBasis:'SHIPMENT_DATE'},fixedPrice:null},{...row,buyerPayments:[{...row.buyerPayments[0],supplier:'hidden'}]}])assert.throws(()=>parse(make([val])));
 assert.throws(()=>parse({...make(),drafts:[]}));assert.throws(()=>parse({...make(),publishedAt:null}));assert.throws(()=>parse({...make(),asOf:'2030-02-31'}));
 assert.equal(parse({...make([]),publishedAt:null}).items.length,0);
 const upcoming={...row,validFrom:'2030-01-03',availability:'UPCOMING',formula:{indexCode:'QA_INDEX',salePremium:'-1.000001',pricingDateBasis:'SHIPMENT_DATE'},fixedPrice:null};assert.equal(parse(make([upcoming])).items[0].formula.salePremium,'-1.000001');
});
const key='a'.repeat(64),versions={publications:1,assets:1};
function joined(items=[row],v=versions){const sales=make(items);return {sales,monitor:{source:'FORMULA_PRICE_PUBLISHED_MONITOR_V1',publishedAt:sales.publishedAt,asOf:sales.asOf,versions:v,items:items.map(offer=>({offer,monitor:offer.formula?{kind:'FORMULA_HISTORY',currentValue:null,points:[{date:'2029-12-30',value:'712.125'},{date:'2030-01-01',value:'713.25'}]}:{kind:'FIXED_LEVEL',currentValue:offer.fixedPrice,points:[]},passportKey:key}))}};}
test('native display uses actual formula points, fixed validity, no fake history or actions, and canonical payment type without changing actual buyer options',()=>{
 for(const role of ['client','agent']){const v=view({lang:'ru',role,headline:via=>via,transportIcon:()=>''});v.set(parseJoined(joined()));const d=v.render();assert.match(d.left,/731\.125 USD\/т/);assert.match(d.left,/<dl class="facts terms"><dt>Цена<\/dt><dd>Фиксированная<\/dd><dt>Оплата<\/dt><dd>Опция<\/dd><dt>Действует<\/dt><dd>Январь 2030 г\.<\/dd><dt>Опубликовано<\/dt><dd>01\.01\.2030, 16:00<\/dd><\/dl>/);assert.doesNotMatch(d.left,/DAP DAP|supplier|purchase|data-c=/);assert.match(d.mid,/Уровень предложения — не история/);assert.match(d.mid,/2030-01-01.*2030-01-31/);assert.doesNotMatch(d.mid,/Фиксированная цена/);assert.equal(d.model.kind,'FIXED_LEVEL');assert.equal(d.model.points.length,0);assert.equal(v.passport().key,key);assert.ok(!d.left.includes(key));
 v.set(parseJoined(joined([{...row,producer:'<img src=x onerror=alert(1)>',formula:{indexCode:'QA_IDX',salePremium:'-12.345678',pricingDateBasis:'SHIPMENT_DATE'},fixedPrice:null,validFrom:'2030-01-03',availability:'UPCOMING'}])));const f=v.render();assert.match(f.left,/&lt;img src=x onerror=alert\(1\)&gt;/);assert.match(f.left,/QA_IDX − 12\.345678/);assert.match(f.left,/<dt>Цена<\/dt><dd>Формула<\/dd>/);assert.match(f.left,/Будет действовать 2030-01-03/);assert.doesNotMatch(f.mid,/published-fixed-line|<img/);assert.match(f.mid,/class="avg"[^>]+ hidden/);assert.match(f.mid,/data-published-price="kind:1" aria-pressed="true"/);assert.match(f.mid,/prices-hero-number">713\.25<\/b><small class="prices-hero-unit"> USD\/т/);assert.match(f.mid,/712\.125/);assert.equal(f.model.points.length,2);assert.equal(v.click('span:3'),true);assert.equal(v.render().span,3);v.set(parseJoined(joined([{...row,buyerPayments:[{advancePercent:100,balancePercent:0,balanceTrigger:'PREPAYMENT'}]}])));assert.match(v.render().left,/100% предоплата/);assert.doesNotMatch(v.render().left,/100\/0/);}
});
test('monitor join exact scope and published snapshot; unexpected fields disable graph and passport',()=>{let raw=joined();assert.equal(parseJoined(raw).monitors[0].passportKey,key);assert.deepEqual(parseJoined(raw).versions,versions);assert.deepEqual(parseMonitor(raw.monitor),parseJoined(raw));assert.throws(()=>parseMonitor({...raw.monitor,items:[{...raw.monitor.items[0],offer:{...row,supplier:'PRIVATE'}}]}));for(const invalid of [{...raw.monitor,publishedAt:'2030-01-01T10:00:01Z'},{...raw.monitor,items:[{...raw.monitor.items[0],offer:{...row,producer:'FOREIGN'}}]},{...raw.monitor,items:[{...raw.monitor.items[0],monitor:{...raw.monitor.items[0].monitor,indexValue:'secret'}}]},{...raw.monitor,versions:{publications:1,assets:1,raw:'secret'}}])assert.equal(parseJoined({...raw,monitor:invalid}).monitors,null);});
test('native graph source lineage, original primitives and no private benchmark tooltip',()=>{const admin=readFileSync('portal-src/ecosystem-v2/assets/ecosystem-stage.js','utf8'),role=readFileSync('portal-src/ecosystem-v2/assets/published-price-chart.js','utf8');const segment=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)));
 // Owner-approved open hall replaces the old opaque panel fill. Keep
 // actual sparse price/validity chart, navigator, pulse and tooltip semantics;
 // exact CSS/gradient parity with the obsolete closed panel is not required.
 for(const src of [admin,role]){assert.match(src,/nativeQuoteEase/);assert.match(src,/liveMotion/);assert.match(src,/Array\(DAYS\)\.fill\(null\)/);assert.match(src,/byDay/);assert.match(src,/Original half-year navigator/);assert.match(src,/Original price-now pulse/);}
 assert.match(role,/visual\?\.wallArcs/);assert.match(role,/visual\?\.heat/);

 assert.match(role,/f\.createLinearGradient/);assert.match(role,/f\.setLineDash\(\[1, 6\]\)/);assert.match(role,/liveMotion/);assert.match(role,/Array\(DAYS\)\.fill\(null\)/);assert.match(role,/movingAverage20/);assert.match(role,/observationBars/);assert.doesNotMatch(role,/indexValue|model\.indexCode|purchasePremium|supplierPayment|published-fixed-line/);});
test('scope-bound cache prevents late response, unchanged/reopen no read, actual event once, catchup only on advance',async()=>{let scope='A',visible=true,vv={...versions};const pending=[],states=[];const s=store({scope:()=>scope,visible:()=>visible,parser:parseJoined,read:signal=>new Promise(r=>pending.push({signal,r})),readVersions:async()=>vv,notify:x=>states.push(x)});await s.verify();scope='B';s.reset();await s.verify();assert.equal(pending[0].signal.aborted,true);pending[0].r(joined());await new Promise(r=>setImmediate(r));assert.equal(s.current(),null);pending[1].r(joined([{...row,product:'QA B'}]));await new Promise(r=>setImmediate(r));assert.equal(s.current().items[0].product,'QA B');visible=false;s.leave();visible=true;await s.refresh();assert.equal(pending.length,2);s.changed('PRICES',99);s.changed('PRICE_PUBLICATIONS',1);assert.equal(pending.length,2);vv={publications:2,assets:1};s.changed('PRICE_PUBLICATIONS',2);s.changed('PRICE_PUBLICATIONS',2);assert.equal(pending.length,3);assert.equal(s.current(),null);pending[2].r(joined([],vv));await new Promise(r=>setImmediate(r));assert.equal(s.current().items.length,0);s.unsync();assert.equal(s.current(),null);await s.verify();assert.equal(pending.length,3);vv={publications:2,assets:2};s.unsync();await s.verify();assert.equal(pending.length,4);pending[3].r(joined([row],vv));await new Promise(r=>setImmediate(r));assert.equal(s.current().items.length,1);s.reset();assert.equal(s.current(),null);});
test('publication-only markers cannot signal admin draft updates; stop cancels transport',()=>{let ws,joined=0,changed=0,sent=[];const p=publicationEvents({socketFactory:()=>ws={readyState:1,sent:[],send:s=>sent.push(JSON.parse(s)),close(){this.closed=true;}},isVisible:()=>true,joined:()=>joined++,changed:()=>changed++,later:()=>1,cancel:()=>{},interval:()=>2,clearEvery:()=>{}});p.connect();ws.onopen();const j=sent[0];assert.deepEqual(j.payload.config.postgres_changes.map(x=>x.filter),['domain=eq.PRICE_PUBLICATIONS','domain=eq.PRICE_PUBLICATION_ASSETS']);ws.onmessage({data:JSON.stringify({topic:j.topic,event:'phx_reply',ref:j.ref,payload:{status:'ok'}})});assert.equal(joined,1);const emit=(domain,version)=>ws.onmessage({data:JSON.stringify({topic:j.topic,event:'postgres_changes',payload:{data:{record:{domain,version}}}})});emit('PRICES',99);assert.equal(changed,0);emit('PRICE_PUBLICATIONS',1);emit('PRICE_PUBLICATIONS',1);emit('PRICE_PUBLICATION_ASSETS',1);assert.equal(changed,2);p.stop();assert.equal(ws.closed,true);});

test('Bishkek business midnight invalidates the unchanged marker once, expires offers and activates upcoming in both roles; hidden resume does not poll',async()=>{
 const settle=()=>new Promise(r=>setImmediate(r));
 for(const role of ['client','agent']){
  let clock=Date.parse('2030-01-01T17:59:59Z'),visible=true,reads=0,probes=0,serial=0;const jobs=new Map(),states=[];
  const now=()=>clock, later=(fn,ms)=>{jobs.set(++serial,{fn,at:clock+ms});return serial;},cancelLater=id=>jobs.delete(id);
  const day=()=>new Date(clock+6*3600000).toISOString().slice(0,10);
  const makeDay=()=>{const asOf=day(),expired={...row,product:'QA EXPIRING',validTo:'2030-01-01'},upcoming={...row,product:'QA UPCOMING',validFrom:'2030-01-02',validTo:'2030-01-02',availability:asOf==='2030-01-01'?'UPCOMING':'CURRENT'},items=asOf==='2030-01-01'?[expired,upcoming]:asOf==='2030-01-02'?[upcoming]:[];
   return {source:'FORMULA_PRICE_PUBLISHED_MONITOR_V1',publishedAt:'2029-12-31T23:26:07.066478+00:00',asOf,versions,items:items.map(offer=>({offer,passportKey:key,monitor:{kind:'FIXED_LEVEL',currentValue:offer.fixedPrice,points:[]}}))};};
  const s=store({scope:()=>role,visible:()=>visible,now,later,cancelLater,read:async()=>{reads++;return makeDay();},readVersions:async()=>{probes++;return versions;},notify:x=>states.push(x)});
  const v=view({lang:'ru',role,headline:x=>x,transportIcon:()=>''});
  await s.verify();await settle();assert.equal(reads,1);assert.equal(jobs.size,1);v.set(s.current());assert.match(v.render().left,/QA EXPIRING/);v.click('product:1');assert.match(v.render().left,/Будет действовать 2030-01-02/);assert.match(v.render().left,/Опубликовано<\/dt><dd>01\.01\.2030, 05:26/);
  const [id,job]=jobs.entries().next().value;assert.equal(job.at-clock,1001);clock=job.at;jobs.delete(id);assert.equal(s.current(),null);job.fn();await settle();assert.equal(reads,2);assert.equal(probes,1);assert.equal(jobs.size,1);assert.equal(s.current().asOf,'2030-01-02');v.set(s.current());assert.doesNotMatch(v.render().left,/QA EXPIRING|Будет действовать/);assert.match(v.render().left,/QA UPCOMING/);
  await s.refresh();await s.verify();await settle();assert.equal(reads,2);assert.equal(jobs.size,1);
  visible=false;s.unsync();assert.equal(jobs.size,0);clock=Date.parse('2030-01-02T18:00:01Z');assert.equal(reads,2);visible=true;await s.verify();await settle();assert.equal(reads,3);assert.equal(s.current().items.length,0);assert.equal(states.at(-1),'empty');v.set(s.current());assert.equal(v.passport(),null);s.reset();assert.equal(jobs.size,0);
 }
});

test('price card omits two presentation rows while retaining validated rail quantity and payment deadline',()=>{const offer={...row,minimumWagons:5,paymentDeadlineBankingDays:4};assert.equal(parse(make([offer])).items[0].minimumWagons,5);assert.equal(parse(make([offer])).items[0].paymentDeadlineBankingDays,4);for(const bad of [{...offer,minimumWagons:0},{...offer,minimumWagons:1.5},{...offer,paymentDeadlineBankingDays:-1},{...offer,paymentDeadlineBankingDays:2.5}])assert.throws(()=>parse(make([bad])));for(const role of ['client','agent']){const v=view({lang:'ru',role,headline:via=>via,transportIcon:()=>''});v.set(parseJoined(joined([offer])));const d=v.render();assert.equal(d.row.minimumWagons,5);assert.equal(d.row.paymentDeadlineBankingDays,4);assert.match(d.left,/<dt>Оплата<\/dt>/);assert.doesNotMatch(d.left,/Минимум вагонов|Срок оплаты/);}});

test('canonical four facts are localized, publication time is Bishkek and payment type reflects actual buyer options',()=>{
 for(const role of ['client','agent']){
  for(const [lang,expected] of [
   ['ru',['Цена','Фиксированная','Оплата','Опция','Действует','Январь 2030 г.','Опубликовано']],
   ['en',['Price','Fixed','Payment','Option','Valid','January 2030','Published']],
   ['zh',['价格','固定价','付款','可选','有效期','2030年1月','发布时间']]
  ]){const v=view({lang,role,headline:via=>via,transportIcon:()=>''});v.set(parseJoined(joined()));const facts=v.render().left.match(/<dl class="facts terms">([\s\S]*?)<\/dl>/)[1];assert.equal((facts.match(/<dt>/g)||[]).length,4);for(const field of expected)assert.ok(facts.includes(field),facts);assert.ok(facts.includes('01.01.2030, 16:00'));}
  const v=view({lang:'ru',role,headline:via=>via,transportIcon:()=>''});
  v.set(parseJoined(joined([{...row,basis:'CPT',destination:'CPT QA STATION',buyerPayments:[{advancePercent:20,balancePercent:80,balanceTrigger:'BORDER_CROSSING'}]}])));
  const facts=v.render().left.match(/<dl class="facts terms">([\s\S]*?)<\/dl>/)[1];assert.match(facts,/<dt>Оплата<\/dt><dd>Опция<\/dd>/);assert.doesNotMatch(facts,/DAP|Поставка|20\/80|0\/100/);
  const prepaid={advancePercent:100,balancePercent:0,balanceTrigger:'PREPAYMENT'};
  v.set(parseJoined(joined([{...row,buyerPayments:[prepaid]}])));assert.match(v.render().left,/<dt>Оплата<\/dt><dd>100% предоплата<\/dd>/);
  v.set(parseJoined(joined([{...row,buyerPayments:[prepaid,row.buyerPayments[1]]}])));assert.match(v.render().left,/<dt>Оплата<\/dt><dd>Опция<\/dd>/);assert.deepEqual(v.render().row.buyerPayments,[prepaid,row.buyerPayments[1]]);
 }
});

test('Client price request stays navigation only; Agent cannot see/request applications; offer placeholders remain guarded',()=>{
 for(const role of ['client','agent']){const v=view({lang:'ru',role,headline:via=>via,transportIcon:()=>''});for(const items of [undefined,[]]){v.set(parseJoined(items===undefined?joined():joined(items)));const html=v.render().left,b=html.match(/<button[^>]*published-request-action[^>]*>/)?.[0];if(role==='client'){assert.match(b,/type="button" data-go="apps"/);if(items===undefined)assert.doesNotMatch(b,/disabled|data-live|data-x|submit/);else assert.match(b,/disabled/);}else{assert.equal(b,undefined);assert.doesNotMatch(html,/data-go="apps"|>Заявка<|>Подать заявку</);const actions=html.match(/<div class="keys two">(.*?)<\/div>/)?.[1];assert.ok(actions);assert.equal((actions.match(/<button/g)||[]).length,2);assert.equal((actions.match(/disabled/g)||[]).length,2);assert.match(actions,/Подготовить КП/);assert.match(actions,/Мои КП/);}}}
});

test('approved matrix keeps all exact published offers, duplicate variants and actual comparable minima without private fields',()=>{const second={...row,destination:'QA SECOND BASIS',basis:'CPT',fixedPrice:'740.125',buyerPayments:[{advancePercent:100,balancePercent:0,balanceTrigger:'PREPAYMENT'}]},variant={...row,fixedPrice:'735.125'},competitor={...row,producer:'QA OTHER MAKER',fixedPrice:'730.000'};const v=view({lang:'ru',role:'agent',headline:x=>x,transportIcon:()=>''});v.set(parseJoined(joined([row,second,variant,competitor])));const html=v.render().left;assert.match(html,/data-bases="2"/);assert.match(html,/QA SECOND BASIS/);assert.equal((html.match(/data-published-price="row:/g)||[]).length,4);assert.match(html,/price-matrix-missing/);assert.match(html,/price-matrix-min/);assert.match(html,/<small>минимум<\/small>/);assert.match(html,/<small>\+1\.125<\/small>/);assert.match(html,/<small>\+5\.125<\/small>/);for(let i=0;i<4;i++){assert.equal(v.click('row:'+i),true);assert.equal(v.render().row.fixedPrice,[row,second,variant,competitor][i].fixedPrice);assert.deepEqual(v.render().row.buyerPayments,[row,second,variant,competitor][i].buyerPayments);}assert.doesNotMatch(html,/purchasePremium|supplierPayment|FORBIDDEN/);});

test('hall ring projects only verified current published selling rows, exact formula and expiry, never private purchase terms',()=>{const fixed={...row,validTo:'2030-01-30'},formula={...row,producer:'QA B',formula:{indexCode:'QA_INDEX',salePremium:'23.456789',pricingDateBasis:'SHIPMENT_DATE'},fixedPrice:null},upcoming={...row,product:'QA UPCOMING',validFrom:'2030-01-03',availability:'UPCOMING'},expired={...row,product:'QA EXPIRED',validTo:'2029-12-31'};const project=globalThis.RONA_PRICES_DESIGN_V1.project;const actual=project(parse(make([fixed,formula,upcoming])),'ru');assert.equal(actual.length,2);assert.match(actual[0].value,/731\.125 USD\/t/);assert.match(actual[1].value,/Формула QA_INDEX \+23\.456789/);assert.doesNotMatch(JSON.stringify(actual),/QA UPCOMING|purchase|supplier/);assert.equal(project({...make([fixed]),publishedAt:null}).length,0);assert.equal(project(make([expired])).length,0);assert.throws(()=>parse(make([{...fixed,supplier:'PRIVATE'}])));});

test('all role rings render only published selling rows; public market quote cannot populate an empty ring',()=>{const measured=[];const ctx=new Proxy({measureText(s){measured.push(s);return{width:50};}},{get(target,key){return key in target?target[key]:()=>{};}});const draw=globalThis.RONA_PRICES_DESIGN_V1.draw,source=globalThis.RONA_PRICES_DESIGN_V1.project(parse(make([{...row,validTo:'2030-01-30'}])),'ru');for(const role of ['admin','client','agent']){const options={width:1920,height:1080,gold:{state:'FRESH_SPOT',value:2101.123,asOf:new Date().toISOString()},reducedMotion:true,role,lang:'ru'};measured.length=0;draw(ctx,{...options,rows:[]});assert.equal(measured.length,0);draw(ctx,{...options,rows:source.map(r=>({...r,detail:r.detail+' '+role}))});const text=measured.join('');assert.match(text,/731\.125 USD\/t/);assert.doesNotMatch(text,/XAU|2101|USD\/oz|purchase|supplier/);}});

test('current ready-offer scope spans all products independent of selected row and excludes upcoming/expired',()=>{const v=view({lang:'ru',role:'agent',headline:x=>x,transportIcon:()=>''}),other={...row,product:'QA OTHER PRODUCT'},upcoming={...row,product:'QA UPCOMING',validFrom:'2030-01-03',availability:'UPCOMING'};v.set(parseJoined(joined([row,other,upcoming])));assert.equal(v.currentOffers().length,2);v.click('product:2');assert.equal(v.selectedOffer(),null);assert.deepEqual(v.currentOffers().map(r=>r.product),[row.product,other.product]);});

 test('offscreen publication marker cancels old monitor before the new authoritative probe, even duplicate hint is ignored',async()=>{let visible=true;const monitors=[],probes=[],confirmed=[];const settle=()=>new Promise(r=>setImmediate(r));const s=store({scope:()=>"QA",visible:()=>visible,parser:parseJoined,read:signal=>new Promise(r=>monitors.push({signal,r})),readVersions:signal=>new Promise(r=>probes.push({signal,r})),onPublication:(_,version)=>confirmed.push(version),notify:()=>{}});const initial=s.verify();probes[0].r(versions);await initial;assert.equal(monitors.length,1);visible=false;s.leave();s.changed('PRICE_PUBLICATIONS',2);assert.equal(monitors[0].signal.aborted,true);assert.equal(probes.length,2);assert.equal(probes[1].signal.aborted,false);s.changed('PRICE_PUBLICATIONS',2);assert.equal(probes.length,2);monitors[0].r(joined());probes[1].r({publications:2,assets:1});await settle();assert.deepEqual(confirmed,[1,2]);assert.equal(monitors.length,1);visible=true;const next=s.refresh();assert.equal(monitors.length,2);monitors[1].r(joined([],{publications:2,assets:1}));await next;assert.equal(s.current().items.length,0);s.reset();});

test('native source motion is 150 CSS pixels/sec on actual drawn lines, not across history gaps',()=>{
 const vis=globalThis.RONA_PRICES_DESIGN_V1,calls=[];
 const ctx=new Proxy({createRadialGradient(x,y,_,__,___,r){calls.push({x,y,r});return{addColorStop(){}};}},{get(t,k){return k in t?t[k]:()=>{};}});
 const opts={x0:50,x1:650,y0:20,y1:260,runs:[[[50,100],[650,100]]],col:'255,206,130',fixed:true,phone:false,time:2,age:3,reducedMotion:false,arcs:[[[70,50],[100,20],[130,55]]],thread:[[0,100],[20,100],[40,100],[50,100]],end:[650,100]};
 vis.liveMotion(ctx,opts);const one=calls.find(x=>x.r===26);assert.equal(one.x,190);assert.ok(calls.some(x=>x.r===9));assert.ok(calls.some(x=>x.r===12));calls.length=0;vis.liveMotion(ctx,{...opts,time:2.2});const two=calls.find(x=>x.r===26);assert.ok(Math.abs((two.x-one.x)/.2-150)<1e-8);
 calls.length=0;vis.liveMotion(ctx,{...opts,runs:[[[50,100],[150,100]],[[250,120],[650,120]]],fixed:false});assert.equal(calls.some(x=>x.r===26),false);assert.equal(vis.actualLineAt(190,[[[50,100],[150,100]],[[250,120],[650,120]]]),null);
 calls.length=0;vis.liveMotion(ctx,{...opts,reducedMotion:true});assert.deepEqual(calls.map(x=>x.r),[24]);
});

test('native static P vector cache is exact-key bound, never reuses stale authority',()=>{
 const vis=globalThis.RONA_PRICES_DESIGN_V1,old=globalThis.OffscreenCanvas,drawn=[];class Canvas{constructor(w,h){this.width=w;this.height=h;this.ctx={setTransform(){}};}getContext(){return this.ctx;}}
 const live={canvas:{width:100,height:80},getTransform:()=>({a:1,d:1}),save(){},restore(){},setTransform(){},drawImage(c){drawn.push(c);}};globalThis.OffscreenCanvas=Canvas;
 try{assert.equal(vis.beginLayer(live,{key:'A',stable:false}),null);const a=vis.beginLayer(live,{key:'A',stable:true});assert.equal(a.hit,false);a.finish({wall:[1],thread:null});const b=vis.beginLayer(live,{key:'A',stable:true});assert.equal(b.hit,true);assert.deepEqual(b.meta,{wall:[1],thread:null});b.blit();assert.equal(drawn[0],drawn[1]);const c=vis.beginLayer(live,{key:'B',stable:true});assert.equal(c.hit,false);c.finish({wall:[2]});assert.notEqual(drawn[2],drawn[1]);vis.reset();assert.equal(vis.beginLayer(live,{key:'B',stable:true}).hit,false);}finally{globalThis.OffscreenCanvas=old;vis.reset();}
});


test('ring source dual publication flash is scoped, versioned, opposite direction, 2.4s, never mount/draft/reduced',()=>{
 const v=globalThis.RONA_PRICES_DESIGN_V1,rows=v.project(parse(make()),'ru'),strokes=[],ctx=new Proxy({measureText:()=>({width:50}),moveTo(x,y){this.from=[x,y];},lineTo(x,y){this.to=[x,y];},stroke(){if(String(this.strokeStyle).startsWith('rgba(255,226,170,'))strokes.push({from:this.from,to:this.to,width:this.lineWidth,blend:this.globalCompositeOperation});}},{get(t,k){return k in t?t[k]:()=>{};}});
 const receipt=(scope,version,publishedAt,time,hasRows=true)=>v.observePublication({scope,version,publishedAt,time,hasRows}),draw=(time,reducedMotion=false,actualRows=rows)=>{strokes.length=0;v.draw(ctx,{width:1920,height:1080,rows:actualRows,time,reducedMotion,offsetTop:0});return strokes.slice();};
 v.resetPublication();receipt('QA',1,'2030-01-01T10:00:00Z',1);assert.equal(draw(1).length,0);assert.equal(draw(1.3,false,[]).length,0);receipt('QA',1,'2030-01-01T10:00:00Z',2);assert.equal(draw(2).length,0);
 receipt('QA',2,'2030-01-01T10:00:01Z',3);const flash=draw(3.2);assert.equal(flash.length,28);assert.equal(flash[0].width,4);assert.equal(flash[14].width,4);assert.equal(flash[0].blend,'lighter');assert.ok((flash[0].to[0]-flash[0].from[0])*(flash[14].to[0]-flash[14].from[0])<0);assert.equal(draw(3.2,true).length,0);
 v.reset();receipt('QA',2,'2030-01-01T10:00:01Z',4);assert.ok(draw(4).length>0,'same authoritative render does not cancel live flash');assert.equal(draw(5.41).length,0);receipt('QA',3,'2030-01-01T10:00:01Z',6);assert.equal(draw(6).length,0);receipt('QA2',9,'2030-01-01T10:00:02Z',7);assert.equal(draw(7).length,0);v.resetPublication();receipt('QA2',10,null,8,false);assert.equal(draw(8,false,[]).length,0);receipt('QA2',11,'2030-01-01T10:00:03Z',9);assert.ok(draw(9).length>0);v.resetPublication();assert.equal(draw(9).length,0);
});

test('native compare modes use only actual same-product authorized formula observations, preserve exact selected offer and passport',()=>{
 const formula={...row,product:'QA FORMULA',formula:{indexCode:'QA_IDX',salePremium:'1.2',pricingDateBasis:'SHIPMENT_DATE'},fixedPrice:null};
 const countryPeer={...formula,originCountryCode:'US',producer:'QA COUNTRY'},basePeer={...formula,destination:'QA SECOND BASIS',basis:'CPT'},noPeer={...formula,originCountryCode:'CA',producer:'QA UNOBSERVED'},different={...formula,product:'QA OTHER',producer:'QA OTHER PRODUCT'};
 const raw=joined([formula,countryPeer,basePeer,noPeer,different]);raw.monitor.items[3].monitor={kind:'NO_INDEX',points:[],currentValue:null};
 for(const role of ['client','agent']){const v=view({lang:'ru',role,headline:x=>x,transportIcon:()=>''});v.set(parseJoined(raw));const initial=v.render();assert.equal(initial.kind,'line');assert.deepEqual(initial.series.map(x=>x.row.producer),['QA COUNTRY']);assert.match(initial.mid,/data-published-price="compare:0" aria-pressed="true"/);assert.equal(v.click('compare:1'),true);assert.deepEqual(v.render().series.map(x=>x.row.destination),['QA SECOND BASIS']);assert.deepEqual(v.selectedOffer(),formula);assert.equal(v.passport().key,key);assert.equal(v.click('kind:1'),true);assert.equal(v.render().kind,'line');assert.equal(v.click('kind:0'),true);assert.equal(v.render().kind,'bars');v.defaultChart();assert.equal(v.render().kind,'line');assert.deepEqual(v.selectedOffer(),formula);v.reset();v.set(parseJoined(joined([row])));assert.equal(v.render().kind,'line');assert.equal(v.click('kind:0'),false);assert.equal(v.click('compare:1'),false);assert.deepEqual(v.render().series,[]);}
});

// Presentation-only owner correction: the source destination/border is retained
// even though this one known route is shortened on price surfaces.
test('short Farap display preserves exact destinations, offer identities and payment semantics',()=>{
 const a={...row,destination:'Фарап — Ходжа-Давлет',border:'Фарап — Ходжа-Давлет'},b={...row,producer:'QA OTHER',destination:'QA TERMINAL',border:'QA BORDER'};
 for(const role of ['client','agent']){const v=view({lang:'ru',role,headline:via=>via,transportIcon:()=>''});v.set(parseJoined(joined([a,b])));const rendered=v.render();assert.match(rendered.left,/DAP Фарап/);assert.doesNotMatch(rendered.left,/Ходжа-Давлет/);assert.match(rendered.left,/QA BORDER/);assert.match(rendered.left,/<dt>Оплата<\/dt><dd>Опция<\/dd>/);assert.equal(v.selectedOffer().destination,a.destination);assert.equal(v.selectedOffer().border,a.border);assert.deepEqual(v.selectedOffer().buyerPayments,a.buyerPayments);assert.equal(v.click('row:1'),true);assert.equal(v.selectedOffer().destination,b.destination);}
 const ring=globalThis.RONA_PRICES_DESIGN_V1.project(parse(make([a,b])),'ru');assert.match(ring[0].detail,/DAP Фарап$/);assert.doesNotMatch(ring[0].detail,/Ходжа-Давлет/);assert.match(ring[1].detail,/QA TERMINAL/);
});

test('known Platts index has readable presentation and retains exact internal formula in all locales',()=>{
 const offer={...row,formula:{indexCode:'AAWZA00',salePremium:'42.125',pricingDateBasis:'SHIPMENT_DATE'},fixedPrice:null};
 for(const role of ['client','agent'])for(const lang of ['ru','en','zh']){const raw=joined([offer]),parsed=parseJoined(raw),v=view({lang,role,headline:via=>via,transportIcon:()=>''});v.set(parsed);const d=v.render();assert.equal(parsed.items[0].formula.indexCode,'AAWZA00');assert.match(d.left,/>Platts FOB Med \(Italy\) · Prem Unl 10 ppm \+ 42\.125 USD\/t<small>/);assert.match(d.left,/title="Platts FOB Med \(Italy\) · Prem Unl 10 ppm \+ 42\.125 USD\/t"/);assert.doesNotMatch(d.left,/AAWZA00/);}
 const projected=globalThis.RONA_PRICES_DESIGN_V1.project(make([offer]),'ru');assert.match(projected[0].value,/Platts \+42\.125/);assert.doesNotMatch(projected[0].value,/AAWZA00/);
});

test('full Platts cell preserves negative premium and leaves other indices unchanged',()=>{
 for(const lang of ['ru','en','zh'])for(const role of ['client','agent']){
  const v=view({lang,role,headline:via=>via,transportIcon:()=>''});
  const f={...row,formula:{indexCode:'AAWZA00',salePremium:'-42.125',pricingDateBasis:'SHIPMENT_DATE'},fixedPrice:null};
  v.set(parseJoined(joined([f])));assert.match(v.render().left,/>Platts FOB Med \(Italy\) · Prem Unl 10 ppm − 42\.125 USD\/t<small>/);assert.equal(v.selectedOffer().formula.salePremium,'-42.125');
  const g={...f,formula:{...f.formula,indexCode:'QA_INDEX',salePremium:'12.3'}};
  v.set(parseJoined(joined([g])));assert.match(v.render().left,/>QA_INDEX \+ 12\.3<small>/);assert.doesNotMatch(v.render().left,/Platts FOB/);
 }
});

test('monthly validity is a label only, localized; single-date and multi-month expiry stay exact',()=>{
 for(const role of ['client','agent']){
  const v=view({lang:'ru',role,headline:x=>x,transportIcon:()=>''});
  for(const [to,expected] of [['2030-01-30','Январь 2030 г.'],['2030-01-01','До 01.01.2030'],['2030-02-02','До 02.02.2030']]){
   const exact={...row,validTo:to};const data=parseJoined(joined([exact]));v.set(data);
   assert.ok(v.render().left.includes('<dt>Действует</dt><dd>'+expected+'</dd>'));
   assert.equal(parse(make([exact])).items[0].validTo,to);
  }
 }
});

test('native producer continuation preserves every character, short label and actual delimiter',()=>{
 const h=globalThis.RONA_PRICES_DESIGN_V1.producerHeadingParts;
 const p=h('QA Country','QA Group, Long synthetic producer name without abbreviation',' · ','Current');
 assert.equal(p.head,'QA Country · QA Group,');assert.equal(p.tail,'Long synthetic producer name without abbreviation · Current');assert.equal(p.head+' '+p.tail,p.full);
 const short=h('QA Country','QA Maker',' · ','Current');assert.equal(short.head,short.full);assert.equal(short.tail,'');
 const q=h('QA Country','Synthetic very long title with multiple words and no comma',', ');assert.equal(q.head+' '+q.tail,q.full);assert.ok(q.tail);
});

test('native producer header publishes actual selected availability from the effective business day',()=>{
 for(const role of ['client','agent'])for(const lang of ['ru','en','zh']){
  const v=view({lang,role,headline:via=>via,transportIcon:()=>''}),upcoming={...row,product:'QA LPG',validFrom:'2030-01-03',availability:'UPCOMING'};
  v.set(parseJoined(joined([upcoming])));assert.match(v.render().mid,/data-price-availability="UPCOMING"/);assert.match(v.render().mid,lang==='ru'?/Будет действовать/:lang==='en'?/Upcoming/:/即将生效/);assert.equal(v.selectedOffer(),null);
  v.set(parseJoined(joined([{...row,product:'QA LPG'}])));assert.match(v.render().mid,/data-price-availability="CURRENT"/);
 }
});

test('late manufacturer comma never exceeds the native leading title budget',()=>{
 const h=globalThis.RONA_PRICES_DESIGN_V1.producerHeadingParts,country='QA Country',producer='Synthetic unusually lengthy producer group with many words and an unusually late comma, continued factory name';
 const p=h(country,producer,', ');assert.ok(p.head.length<=40);assert.equal(p.head+' '+p.tail,p.full);assert.ok(p.tail.includes(', continued factory name'));
});

 test("ECO-93 and LPG heading only identifies producer, while the actual availability remains visible and authoritative",()=>{for(const role of ["client","agent"])for(const product of ["ЭКО-93","СУГ","СУГ (СПБТ)"]){const v=view({lang:"ru",role,headline:x=>x,transportIcon:()=>""}),item={...row,product,producer:"QA Group, Long synthetic manufacturer name for compact heading",validFrom:"2030-01-03",availability:"UPCOMING"};v.set(parseJoined(joined([item])));const html=v.render();assert.match(html.mid,/data-price-availability="UPCOMING"/);assert.match(html.mid,/title="[^"]*Будет действовать/);assert.doesNotMatch(html.mid,/>[^<]*Будет действовать[^<]*</);assert.match(html.left,/Будет действовать/);assert.equal(v.selectedOffer(),null);assert.match(html.mid,/price-producer-continuation compact/);}});

test('upper ring shares canonical monthly validity labels and preserves exact date guard and fallback',()=>{
 const d=globalThis.RONA_PRICES_DESIGN_V1;for(const [lang,expected] of [['ru','Январь 2030 г.'],['en','January 2030'],['zh','2030年1月']]){const a={...row,validTo:'2030-01-30'};assert.equal(d.project(parse(make([a])),lang)[0].validity,expected);assert.equal(d.validityMonth(lang,a.validFrom,a.validTo),expected);assert.equal(d.validityMonth(lang,a.validFrom,a.validFrom),null);assert.equal(d.validityMonth(lang,a.validFrom,'2030-02-02'),null);assert.match(d.ringValidity(lang,a.validFrom,'2030-02-02'),/2030/);assert.equal(a.validTo,'2030-01-30');}
});
