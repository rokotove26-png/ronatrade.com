/* Native RONA Demo price chart renderer, taken from the accepted admin
 * ecosystem-stage.js chart (release #1392). Role-safe exact computed selling
 * observations only; candles are exact observed intervals, never exchange OHLC or invented prices. */
(function(root){'use strict';
function createPublishedChart({D,C,fx,f,phone,calm,locale,getWidth,getMouse}){
 const {min,max,round}=Math,abs9=Math.abs,TAU=2*Math.PI,clamp=(v,a=0,b=1)=>min(b,max(a,v)),mix=(a,b,t)=>a+(b-a)*t;
 const tr=(ru,en,zh)=>({en,zh}[locale]||ru),_t=k=>k==='Изменение'?tr('Изменение','Change','变动'):k;
 const nativeQuoteWords={level:tr('Уровень предложения — не история','Offer level — not history','报价水平（非历史行情）'),validity:tr('Период действия','Validity period','有效期'),prev:tr('К пред. оценке','Vs previous observation','较前次评估'),observation:tr('Расчёт цены продажи','Calculated selling price','计算销售价格')};
 const monitorText={empty:tr('Нет наблюдений в выбранном периоде','No observations in this period','所选期间无观测'),missing:tr('Подтверждённая история недоступна','Confirmed history unavailable','暂无已确认历史')};
 let nativeQuoteWin=0,nativeQuoteLo=0,nativeQuoteHi=0,nativeQuoteLast=0,nativePricePin=null,nativePriceTip=null,priceSelectedMonitor=null,priceSelectedRow=null,priceMonitorData=null,priceSpan=6,priceMonitorBorn=0,signature='',priceKind='line',peerSeries=[],peerPins=[],comparison='land',toneIndex=0;
 const palette=['#ff5a48','#a0d0ff','#dfe8f4','#be96ff'],colors=['255,90,72','160,208,255','223,232,244','190,150,255'];
 const monitorStart=(asOf,months)=>new Date(Date.parse(asOf+'T00:00:00Z')-(({1:31,3:92,6:183}[months]||183)-1)*86400000).toISOString().slice(0,10);
 const referenceStart=(asOf,months)=>{const d=new Date(asOf+'T00:00:00Z');d.setUTCMonth(d.getUTCMonth()-months);return d.toISOString().slice(0,10);};
 const pricePoints=()=>priceMonitorData&&['FORMULA_HISTORY','LPG_REFERENCE','LPG_DAILY_REFERENCE'].includes(priceSelectedMonitor?.kind)?priceSelectedMonitor.points.filter(p=>p.date>=(priceSelectedMonitor.kind==='LPG_REFERENCE'?referenceStart(priceMonitorData.asOf,priceSpan):monitorStart(priceMonitorData.asOf,priceSpan))):[];
 const nativeDateLabel=date=>{const d=new Date(date+'T00:00:00Z');return String(d.getUTCDate()).padStart(2,'0')+'.'+String(d.getUTCMonth()+1).padStart(2,'0');};
 function hideDecorations(){nativePricePin?.remove();nativePriceTip?.remove();peerPins.forEach(p=>p.remove());peerPins=[];nativePricePin=nativePriceTip=null;}
 function clear(){root.RONA_PRICES_DESIGN_V1?.reset();hideDecorations();priceSelectedRow=priceSelectedMonitor=priceMonitorData=null;signature='';nativeQuoteWin=nativeQuoteLo=nativeQuoteHi=0;}
 function select(row,model,asOf,span,kind='line',series=[],compare='land',selectedTone=0,pinName=''){
  const next=JSON.stringify([row,model,asOf,span,kind,series,compare,selectedTone,pinName]);if(next!==signature){signature=next;priceMonitorBorn=performance.now();nativeQuoteWin=nativeQuoteLo=nativeQuoteHi=0;}
  priceSelectedRow=row;priceSelectedMonitor=model;priceMonitorData=asOf?{asOf}:null;priceSpan=span;priceKind=['FORMULA_HISTORY','LPG_DAILY_REFERENCE'].includes(model?.kind)&&kind==='bars'?'bars':'line';peerSeries=model?.kind==='FORMULA_HISTORY'?series:[];comparison=compare;toneIndex=selectedTone;peerPins.forEach(p=>p.remove());peerPins=[];
  const ref=['LPG_REFERENCE','LPG_DAILY_REFERENCE'].includes(model?.kind),value=model?.kind==='LPG_REFERENCE'?String(model.forecast.valueUsdT):model?.kind==='LPG_DAILY_REFERENCE'?model.currentValue:model?.kind==='FIXED_LEVEL'?model.currentValue:pricePoints().at(-1)?.value,box=D.querySelector('#pins');
  if(!box||!value){nativePricePin?.remove();nativePriceTip?.remove();nativePricePin=nativePriceTip=null;return;}
  if(!nativePricePin?.isConnected){nativePricePin=D.createElement('div');nativePricePin.className='pin price p0 sel';nativePricePin.dataset.publishedPricePin='true';box.append(nativePricePin);}
  const b=D.createElement('b'),s=D.createElement('span');b.textContent=value;s.textContent=pinName||row?.producer||tr('USD/т','USD/t','USD/吨');nativePricePin.replaceChildren(b,s);nativePricePin.title=ref?model.referenceTitle+' · '+(model.kind==='LPG_DAILY_REFERENCE'?model.referenceAsOf+' · '+model.observationLabel:model.forecastLabel)+' · '+tr('USD/т','USD/t','USD/吨'):(row?.producer||'')+' · '+tr('USD/т','USD/t','USD/吨');if(ref){delete nativePricePin.dataset.publishedPricePin;nativePricePin.dataset.lpgReferencePin='true';}else{delete nativePricePin.dataset.lpgReferencePin;nativePricePin.dataset.publishedPricePin='true';}nativePricePin.className='pin price p'+toneIndex+' sel';nativePricePin.style.setProperty('--c',ref||model?.kind==='FIXED_LEVEL'?'#ffce82':palette[toneIndex]);nativePricePin.style.setProperty('--prices-pin-tone',ref||model?.kind==='FIXED_LEVEL'?'#ffce82':palette[toneIndex]);
  for(const [i,p] of peerSeries.entries()){const pin=D.createElement('div'),b=D.createElement('b'),s=D.createElement('span'),tone=palette[p.colorIndex];pin.className='pin price p'+p.colorIndex;pin.dataset.publishedPeerPin='true';pin.style.setProperty('--c',tone);pin.style.setProperty('--prices-pin-tone',tone);s.textContent=p.name||p.row.producer;pin.title=p.row.producer+' · '+p.row.destination;b.textContent=p.model.points.filter(x=>x.date>=monitorStart(asOf,span)).at(-1)?.value||'—';pin.append(b,s);box.append(pin);peerPins.push(pin);}
  if(!nativePriceTip?.isConnected){nativePriceTip=D.createElement('div');nativePriceTip.className='tipc';nativePriceTip.dataset.publishedPriceTip='true';box.append(nativePriceTip);}if(ref){delete nativePriceTip.dataset.publishedPriceTip;nativePriceTip.dataset.lpgReferenceTip='true';}else{delete nativePriceTip.dataset.lpgReferenceTip;nativePriceTip.dataset.publishedPriceTip='true';}nativePriceTip.classList.remove('on');
 }
 // This model is strictly separate from the selling price and source
 // projection. It is composed only from the scoped, validated LPG DTO.
 function selectReference(payload,span,words,kind='line'){
  const valid=root.RONA_LPG_REFERENCE?.parse(payload);if(!valid||![1,3,6].includes(span))return false;
  const daily=root.RONA_LPG_REFERENCE.isDaily(valid);if(daily&&!['bars','line'].includes(kind))return false;
  const model=daily?{kind:'LPG_DAILY_REFERENCE',points:valid.observations.map(p=>({date:p.date,value:root.RONA_LPG_REFERENCE.centsText(p.valueUsdTCents),...(p.sourceDate?{sourceDate:p.sourceDate,type:p.type}:{})})),currentValue:root.RONA_LPG_REFERENCE.centsText(valid.observations.at(-1).valueUsdTCents),referenceAsOf:valid.asOf,referenceTitle:words.title+' · '+words.subtitle+' · '+words.notSale+' · '+words.source+' · '+words.note,observationLabel:words.observed,dayChangeLabel:words.dayChange,confirmedLabel:words.confirmed,referenceThread:valid.source==='RONA_LPG_MARKET_REFERENCE_V3'}:{kind:'LPG_REFERENCE',points:valid.observations.map(p=>({date:p.date,value:String(p.valueUsdT)})),forecast:valid.forecast,referenceTitle:words.title+' · '+words.subtitle+' · '+words.notSale,forecastLabel:words.forecast,observationLabel:words.observed,intervalLabel:words.interval,monthChangeLabel:words.monthChange};
  const same=priceSelectedMonitor?.kind===model.kind&&JSON.stringify(priceSelectedMonitor)===JSON.stringify(model),old={born:priceMonitorBorn,win:nativeQuoteWin,lo:nativeQuoteLo,hi:nativeQuoteHi,kind:priceKind};
  select(null,model,daily?(root.RONA_LPG_REFERENCE.isV2(valid)?valid.asOf:valid.retrievedOn):valid.forecast.date,span,daily?kind:'line',[],'land',0,daily?words.pin:words.forecast);
  if(same&&(!daily||old.kind===kind)){priceMonitorBorn=old.born;nativeQuoteWin=old.win;nativeQuoteLo=old.lo;nativeQuoteHi=old.hi;}
  return true;
 }
 function clearReference(){if(!['LPG_REFERENCE','LPG_DAILY_REFERENCE'].includes(priceSelectedMonitor?.kind))return;hideDecorations();priceSelectedMonitor=priceSelectedRow=priceMonitorData=null;signature='';nativeQuoteWin=nativeQuoteLo=nativeQuoteHi=0;}
const nativePriceLiveContext=f;
const nativeQuoteEase=t=>1-Math.pow(1-clamp(t),3);
function nativeQuoteBulb(x, y, c, t, r) { const p = calm ? .3 : (t * .55 + r * .1) % 1; f.strokeStyle = `rgba(${c},${(1 - p) * .7})`; f.lineWidth = 1.5; f.beginPath(); f.arc(x, y, r + p * 22, 0, TAU); f.stroke(); const q = f.createRadialGradient(x, y, 0, x, y, r * 4); q.addColorStop(0, `rgba(${c},.55)`); q.addColorStop(1, `rgba(${c},0)`); f.fillStyle = q; f.beginPath(); f.arc(x, y, r * 4, 0, TAU); f.fill(); f.fillStyle = `rgb(${c})`; f.beginPath(); f.arc(x, y, r, 0, TAU); f.fill(); f.fillStyle = 'rgba(255,255,255,.85)'; f.beginPath(); f.arc(x - r * .25, y - r * .3, r * .35, 0, TAU); f.fill(); }
function drawPricesBackdrop() {
 let f=nativePriceLiveContext;
 const W=getWidth();
 const pl=C.querySelector('.plot');if(!pl)return;
 const model=priceSelectedMonitor,row=priceSelectedRow,isFixed=model?.kind==='FIXED_LEVEL',isMonthlyReference=model?.kind==='LPG_REFERENCE',isDailyReference=model?.kind==='LPG_DAILY_REFERENCE',isReference=isMonthlyReference||isDailyReference,asOf=priceMonitorData?.asOf;
 const full=model?.points||[],pts=pricePoints(),now=performance.now(),t=calm?0:now/1000,age=calm?2:(now-priceMonitorBorn)/1000,dt=max(0,min(.1,(now-(nativeQuoteLast||now))/1000));nativeQuoteLast=now;
 const ph=phone(),k=calm?1:1-Math.exp(-dt*7),bx=pl.getBoundingClientRect(),fr=fx.getBoundingClientRect(),top=parseFloat(getComputedStyle(D.querySelector('main')).paddingTop);
 // Desktop panel/axes are byte-for-byte native geometry. Mobile retains the
 // already accepted top-nav chart reservation rather than the Demo bottom dock.
 const design=!!root.RONA_PRICES_DESIGN_V1;const box9=ph&&!design?{x:6,y:max(78,top-260),w:W-12,h:240}:{x:bx.left-fr.left,y:bx.top-fr.top,w:bx.width,h:bx.height};
 const rem=parseFloat(getComputedStyle(D.body).getPropertyValue('--prices-rem'))||14.2,navH=ph?0:40,chH=ph||isFixed||box9.h<330?0:46;
 const x0=box9.x+(ph?34:46),x1=box9.x+box9.w-(ph?112:9.3*rem),yB=box9.y+box9.h-(navH?navH+32:26),y1=yB-(chH?chH+14:0),y0=box9.y+16;
 if(x1<=x0||y1<=y0)return;
 const visual=window.RONA_PRICES_DESIGN_V1;
 const lab = (s, x, y, al, c = 'rgba(180,197,222,.92)', w = 400) => { f.font = `${w} ${innerWidth>2100?14:12.5}px "Golos Text",Arial,sans-serif`; f.textAlign = al; f.textBaseline = 'middle'; f.fillStyle = c; f.fillText(String(s), x, y); }, ln = (p, c, w) => { f.beginPath(); p.forEach(q => f.lineTo(q[0], q[1])); f.strokeStyle = c; f.lineWidth = w; f.stroke(); };
 if(!isFixed&&!pts.length){visual?.wallArcs(f,{x0,x1,y0,y1,fixed:false,frame:fr,phone:ph});f.setLineDash([1,6]);for(let i=0;i<8;i++){const y=round(y0+(y1-y0)*i/7)+.5;ln([[x0,y],[x1,y]],'rgba(176,204,244,.34)',1);}f.setLineDash([]);lab(model?.kind==='FORMULA_HISTORY'?monitorText.empty:monitorText.missing,(x0+x1)/2,(y0+y1)/2,'center');return;}
 const DAY=86400000,asTime=d=>Date.parse(d+'T00:00:00Z'),start=isFixed?asTime(row.validFrom):isReference?asTime(full[0].date):asTime(monitorStart(asOf,6)),finish=isFixed?asTime(row.validTo):asTime(asOf);
 const DAYS=max(1,Math.round((finish-start)/DAY)+1);if(!Number.isSafeInteger(DAYS)||DAYS>2000)return;const span9=isFixed?DAYS:max(1,Math.round((finish-asTime(isMonthlyReference?referenceStart(asOf,priceSpan):monitorStart(asOf,priceSpan)))/DAY)+1);
 if(!nativeQuoteWin)nativeQuoteWin=span9;nativeQuoteWin+=(span9-nativeQuoteWin)*k;if(abs9(nativeQuoteWin-span9)<.05)nativeQuoteWin=span9;const win=max(1,nativeQuoteWin),first=DAYS-win;
 const X=i=>x0+(x1-x0)*(i-first+.5)/win,i0=max(0,Math.floor(first)),date9=i=>{const d=new Date(start+i*DAY),code=d.toISOString().slice(0,10);return [nativeDateLabel(code),d.getUTCMonth(),d.getUTCDate(),code];};
 // Sparse data is explicit: missing dates do not receive a price.
 const M=Array(DAYS).fill(null),byDay=new Map();if(!isFixed)for(const p of full){const i=Math.round((asTime(p.date)-start)/DAY);if(i>=0&&i<DAYS){M[i]=Number(p.value);byDay.set(i,p);}}
 const peers=peerSeries.map((p,j)=>{const v=Array(DAYS).fill(null);for(const q of p.model.points){const i=Math.round((asTime(q.date)-start)/DAY);if(i>=0&&i<DAYS)v[i]=Number(q.value);}return {v,col:colors[p.colorIndex],pin:peerPins[j],row:p.row,entryIndex:p.entryIndex,colorIndex:p.colorIndex};});
 const barData=!isFixed&&!isMonthlyReference&&priceKind==='bars'?(root.RONA_PRICE_OBSERVATION_SERIES_V1?.observationBars(full,{asOf,spanMonths:priceSpan})||[]):[],maData=!isFixed&&!isMonthlyReference?(root.RONA_PRICE_OBSERVATION_SERIES_V1?.movingAverage20(full)||[]):[],MA=Array(DAYS).fill(null);for(const p of maData){const i=Math.round((asTime(p.date)-start)/DAY);if(i>=0&&i<DAYS)MA[i]=p.value;}
 const forecastValue=isMonthlyReference?model.forecast.valueUsdT:null,forecastIndex=isMonthlyReference?DAYS-1:null,fixedValue=isFixed?Number(model.currentValue):null,visible=isFixed?[fixedValue]:[...M.slice(max(0,DAYS-span9)),...peers.flatMap(p=>p.v.slice(max(0,DAYS-span9))),...MA.slice(max(0,DAYS-span9)),...(isMonthlyReference?[forecastValue]:[]),...barData.filter(p=>asTime(p.end)>=finish-(span9-1)*DAY).flatMap(p=>[p.low,p.high])].filter(Number.isFinite);
 if(!visible.length)return;let a=min(...visible),b=max(...visible);
 {const m=isFixed?max(8,b*.017):max((b-a)*.09,.1);a-=m;b+=m*(isFixed?.85:1);}
 if(!nativeQuoteHi){nativeQuoteLo=a;nativeQuoteHi=b;}nativeQuoteLo+=(a-nativeQuoteLo)*k;nativeQuoteHi+=(b-nativeQuoteHi)*k;if(abs9(nativeQuoteLo-a)+abs9(nativeQuoteHi-b)<.05){nativeQuoteLo=a;nativeQuoteHi=b;}
 const lo=nativeQuoteLo,hi=nativeQuoteHi,Y=v=>y1-(v-lo)/(hi-lo)*(y1-y0),show=nativeQuoteEase(age/1.5),xs=mix(x0,x1+4,show),col=isFixed?'255,206,130':colors[toneIndex],UP='72,214,150',DN='255,100,84';
 const segments=(v,from=i0)=>{const result=[];let current=[],previous=-99;for(let i=max(0,from);i<DAYS;i++)if(Number.isFinite(v[i])){if(i-previous>(isMonthlyReference?31:7)&&current.length){result.push(current);current=[];}current.push(i);previous=i;}if(current.length)result.push(current);return result;};
 const sharp=(v,rows=segments(v))=>{f.beginPath();for(const rr of rows){f.moveTo(X(rr[0]),Y(v[rr[0]]));for(const i of rr.slice(1))f.lineTo(X(i),Y(v[i]));}};
 const line=()=>{if(isFixed){f.beginPath();f.moveTo(x0,Y(fixedValue));f.lineTo(x1,Y(fixedValue));}else sharp(M);};
 const realRuns=isFixed?[[[x0,Y(fixedValue)],[x1,Y(fixedValue)]]]:segments(M).map(rr=>rr.map(i=>[X(i),Y(M[i])]));
 let wall=[],goldThread=null,peerThreads=[];
 const cellRect=D.querySelector('#L .offers tbody button[aria-pressed=true]')?.getBoundingClientRect(),cardRect=D.querySelector('#L .rm-price-tile')?.getBoundingClientRect();
 const layer=visual?.beginLayer(nativePriceLiveContext,{key:JSON.stringify([priceMonitorBorn,priceSpan,priceKind,comparison,isFixed,start,finish,x0,x1,y0,y1,yB,lo,hi,win,fr.width,fr.height,nativePriceLiveContext.canvas.width,nativePriceLiveContext.canvas.height,cellRect?.top,cellRect?.left,cardRect?.right,peers.map(p=>D.querySelector(`[data-published-price="row:${p.entryIndex}"]`)?.getBoundingClientRect()?.top),locale]),stable:calm||(age>1.7&&nativeQuoteWin===span9&&nativeQuoteLo===a&&nativeQuoteHi===b)});
 if(layer?.hit){wall=layer.meta.wall;goldThread=layer.meta.thread;peerThreads=layer.meta.peerThreads||[];layer.blit();}
 else{
 if(layer)f=layer.context;
 wall=visual?.wallArcs(f,{x0,x1,y0,y1,fixed:isFixed,frame:fr,phone:ph})||[];
 /* Original native grid, labels, and scale steps */
 const st = [1,2,5,10,20,25,50,100].find(s=>(hi-lo)/s<(ph?6:8))||Math.max(200,Math.pow(10,Math.ceil(Math.log10(Math.max(100,(hi-lo)/8))))); f.setLineDash([1, 6]);
 for(let v=Math.ceil(lo/st)*st;v<hi;v+=st){const y=round(Y(v))+.5;ln([[x0,y],[x1,y]],'rgba(176,204,244,.34)',1);}
 for(let i=i0;i<DAYS;i++){const d=date9(i),w=isMonthlyReference?d[2]===1:isFixed||span9<60?d[2]%7===1:d[2]===1;if(w&&X(i)>x0+4)ln([[round(X(i))+.5,y0-10],[round(X(i))+.5,yB]],'rgba(176,204,244,.22)',1);}f.setLineDash([]);
 for(let v=Math.ceil(lo/st)*st;v<hi;v+=st)if(Y(v)>y0-4&&Y(v)<y1-4)lab(v,x0-(ph?6:10),Y(v),'right','rgba(176,194,220,.85)');
 if(isMonthlyReference){const dates=[...byDay.keys(),forecastIndex].filter(i=>i>=i0),showDates=dates.filter((i,j)=>j===0||j===dates.length-1||!ph||dates.length<=4||j%2===0);for(const i of showDates){const d=date9(i),label=new Intl.DateTimeFormat(locale,{month:'short',timeZone:'UTC'}).format(new Date(d[3]+'T00:00:00Z'));lab(label,clamp(X(i),x0+14,x1-14),yB+15,'center');}}
 else if(isFixed||span9<60){for(let i=i0;i<DAYS;i++){const d=date9(i);if(d[2]%7===1&&X(i)>x0+14&&X(i)<x1-14)lab(d[0],X(i),yB+15,'center');}}
 else{const months=new Map();for(let i=i0;i<DAYS;i++){const d=date9(i),p=months.get(d[1])||{sum:0,n:0,code:d[3]};p.sum+=X(i);p.n++;months.set(d[1],p);}for(const p of months.values())if(p.n>9&&p.n*(x1-x0)/win>44)lab(new Intl.DateTimeFormat(locale,{month:ph?'short':'long',timeZone:'UTC'}).format(new Date(p.code+'T00:00:00Z')),p.sum/p.n,yB+15,'center');}

 f.save();f.beginPath();f.rect(x0-2,y0-16,xs-x0+2,yB-y0+20);f.clip();
 visual?.heat(f,{x0,x1,y1,runs:realRuns,col,phone:ph});
 /* Original light under selected series; only real connected observations
    form a historical area. Fixed is a labeled offer level, not dated facts. */
 const fill=()=>{const q=f.createLinearGradient(0,y0,0,y1);q.addColorStop(0,'rgba('+col+',.20)');q.addColorStop(.7,'rgba('+col+',.03)');q.addColorStop(1,'rgba('+col+',0)');f.fillStyle=q;f.fill();};
 if(isFixed){line();f.lineTo(x1,y1);f.lineTo(x0,y1);f.closePath();fill();}
 else for(const rr of segments(M))if(rr.length>1){sharp(M,[rr]);f.lineTo(X(rr.at(-1)),y1);f.lineTo(X(rr[0]),y1);f.closePath();fill();}
 /* Original native comparison line style, same authorized snapshot only. */
 for(const p of peers){sharp(p.v);f.strokeStyle=`rgba(${p.col},.12)`;f.lineWidth=6;f.stroke();f.strokeStyle=`rgba(${p.col},.74)`;f.lineWidth=1.4;f.stroke();f.fillStyle=`rgb(${p.col})`;for(const rr of segments(p.v))if(rr.length===1){f.beginPath();f.arc(X(rr[0]),Y(p.v[rr[0]]),3,0,TAU);f.fill();}}
 if(priceKind==='bars'&&!isFixed){const g=priceSpan===6?3:priceSpan===3?2:1,bw=(x1-x0)/win*g;for(const p of barData){const e=Math.round((asTime(p.end)-start)/DAY);if(e<i0||e>=DAYS)continue;const o=p.open,c=p.close,up=c>=o,col=up?'72,214,150':'255,100,84',x=(X(e)+X(e-g+1))/2,w=max(2.4,min(bw*.62,17)),top=min(Y(o),Y(c)),hh=max(1.6,abs9(Y(o)-Y(c)));f.fillStyle=`rgba(${col},.95)`;if(!isDailyReference||p.count>1&&p.high>p.low){const edge=isDailyReference?0:g>1?3:0;f.fillRect(round(x)-.5,Y(p.high)-edge,1.2,Y(p.low)-Y(p.high)+2*edge);}f.fillStyle=`rgba(${col},.16)`;f.beginPath();f.roundRect(x-w/2-3,top-3,w+6,hh+6,5);f.fill();const q=f.createLinearGradient(x-w/2,0,x+w/2,0);q.addColorStop(0,`rgba(${col},1)`);q.addColorStop(.42,`rgba(${col},.86)`);q.addColorStop(1,`rgba(${col},.5)`);f.fillStyle=q;f.beginPath();f.roundRect(x-w/2,top,w,hh,min(2,hh/2));f.fill();}}
 else{for(const [w,al] of [[16,.09],[8,.20],[3.2,.9]]){line();f.strokeStyle='rgba('+col+','+al+')';f.lineWidth=w;f.stroke();}line();f.strokeStyle='rgba(255,250,238,.95)';f.lineWidth=1.1;f.stroke();if(!isFixed){f.fillStyle=`rgb(${col})`;for(const rr of segments(M))if(rr.length===1){f.beginPath();f.arc(X(rr[0]),Y(M[rr[0]]),3,0,TAU);f.fill();}}}
 if(isMonthlyReference){const observed=[...byDay.keys()].filter(i=>i>=i0);f.fillStyle=`rgb(${col})`;for(const i of observed){f.beginPath();f.arc(X(i),Y(M[i]),3,0,TAU);f.fill();}
  const end=observed.at(-1);if(end!==undefined){f.setLineDash([6,5]);ln([[X(end),Y(M[end])],[X(forecastIndex),Y(forecastValue)]],'rgba(255,206,120,.92)',1.4);f.setLineDash([]);}
  f.fillStyle='rgba(255,206,120,.92)';f.beginPath();f.arc(X(forecastIndex),Y(forecastValue),3,0,TAU);f.fill();
 }
 /* Source MA20 stroke. Missing dates are never imputed; no mean with fewer than seven actual observations. */
 if(!isFixed&&!isMonthlyReference){const rr=segments(MA);if(rr.length){f.setLineDash([6,5]);sharp(MA,rr);f.strokeStyle='rgba(255,206,120,.92)';f.lineWidth=1.4;f.stroke();f.setLineDash([]);f.fillStyle='rgba(255,206,120,.92)';for(const r of rr)if(r.length===1){f.beginPath();f.arc(X(r[0]),Y(MA[r[0]]),1.4,0,TAU);f.fill();}}}
 if(!isFixed){const obs=[...byDay.keys()].sort((a,b)=>a-b);
  if(chH){const mid=yB-chH/2,w=max(1.4,(x1-x0)/win*.58),changes=[];for(let n=1;n<obs.length;n++)if(obs[n]>=i0)changes.push({i:obs[n],d:M[obs[n]]-M[obs[n-1]]});const mx=max(.1,...changes.map(q=>abs9(q.d)));for(const q of changes){const d=q.d/mx*chH/2,x=X(q.i);f.fillStyle=`rgba(${d>=0?UP:DN},.66)`;f.fillRect(x-w/2,d>=0?mid-d:mid,w,max(1,abs9(d)));}ln([[x0,mid],[x1,mid]],'rgba(190,214,246,.26)',1);}
 }
 f.restore();
 // Owner-approved V3 visual link from the selected sale row to the first visible
 // calculated reference point. This does not change either value or its source.
 goldThread=isReference&&!model.referenceThread?null:visual?.thread(f,{frame:fr,runs:realRuns,age,reducedMotion:calm,phone:ph})||null;
 // Exact source inactive golden links, each bound to its authorized row.
 for(const [i,p] of peers.entries()){const curve=visual?.thread(f,{frame:fr,runs:segments(p.v).map(rr=>rr.map(j=>[X(j),Y(p.v[j])])),age,reducedMotion:calm,phone:ph,rowElement:D.querySelector(`[data-published-price="row:${p.entryIndex}"]`),main:false});if(curve)peerThreads.push({curve,phase:i+(p.colorIndex>=toneIndex?1:0)});}
 if(chH&&!isFixed){lab(_t("Изменение"),x1+12,yB-chH/2-9,'left','rgba(176,194,220,.85)');lab(isMonthlyReference?model.monthChangeLabel:isDailyReference?model.dayChangeLabel:nativeQuoteWords.prev,x1+12,yB-chH/2+9,'left','rgba(176,194,220,.85)');}
 /* Original scan reveal */
 if(show<1){const q=f.createLinearGradient(xs-70,0,xs,0);q.addColorStop(0,'rgba(190,220,255,0)');q.addColorStop(1,'rgba(190,220,255,.20)');f.fillStyle=q;f.fillRect(max(x0,xs-70),y0-10,min(70,xs-x0),yB-y0+10);}
 /* Original half-year navigator, sparse actual observations or validity day segments. */
 if(navH){const n0=box9.y+box9.h-navH-2,XX=i=>x0+(x1-x0)*i/max(1,DAYS-1),box=(x,w,c,s)=>{f.beginPath();f.roundRect(x,n0,w,navH,8);if(c){f.fillStyle=c;f.fill();}if(s){f.strokeStyle=s;f.lineWidth=1;f.stroke();}};
  box(x0,x1-x0,'rgba(6,11,21,.62)','rgba(176,206,248,.18)');
  if(isFixed){const cd=Math.round((asTime(asOf)-start)/DAY),w=(x1-x0)/DAYS,gap=min(3,w*.22);for(let i=0;i<DAYS;i++){f.fillStyle=i<cd?`rgba(${col},.34)`:i===cd?'#ffe9c6':'rgba(150,182,228,.20)';f.beginPath();f.roundRect(x0+i*w+gap,n0+7,w-2*gap,navH-14,4);f.fill();}lab(tr('Срок','Term','期限'),x1+12,n0+navH/2-8,'left');lab(tr('осталось ','remaining ','剩余 ')+max(0,Math.round((finish-asTime(asOf))/DAY))+tr(' дн.',' days',' 天'),x1+12,n0+navH/2+9,'left','#ffe0ac');}
  else{const all=[...M.filter(Number.isFinite),...(isMonthlyReference?[forecastValue]:[])],mn=min(...all),mx=max(...all),YY=v=>mx===mn?n0+navH/2:n0+navH-6-(v-mn)/(mx-mn)*(navH-13),way=rr=>{f.beginPath();f.moveTo(XX(rr[0]),YY(M[rr[0]]));for(const i of rr.slice(1))f.lineTo(XX(i),YY(M[i]));};
   for(const rr of segments(M,0)){if(rr.length===1){f.fillStyle='rgba(176,206,248,.6)';f.beginPath();f.arc(XX(rr[0]),YY(M[rr[0]]),1.6,0,TAU);f.fill();continue;}way(rr);f.lineTo(XX(rr.at(-1)),n0+navH);f.lineTo(XX(rr[0]),n0+navH);f.closePath();f.fillStyle='rgba(150,186,236,.14)';f.fill();way(rr);f.strokeStyle='rgba(176,206,248,.6)';f.lineWidth=1.1;f.stroke();}
   if(isMonthlyReference){const last=[...byDay.keys()].at(-1);if(last!==undefined){f.setLineDash([6,5]);ln([[XX(last),YY(M[last])],[XX(forecastIndex),YY(forecastValue)]],'rgba(255,206,120,.92)',1.1);f.setLineDash([]);}}
   const xa=XX(max(0,first));box(xa,x1-xa,'rgba(255,206,130,.10)','rgba(255,206,130,.55)');}
 }
 if(layer){layer.finish({wall,thread:goldThread,peerThreads});f=nativePriceLiveContext;}
 }
 /* Original price-now pulse and filled DOM price pin. */
 const validIndices=segments(M).flat();if(!isFixed&&!validIndices.length){if(nativePricePin?.isConnected)nativePricePin.style.opacity='0';return;}
 const lastIndex=isMonthlyReference?forecastIndex:isFixed?DAYS-1:validIndices.at(-1),lastValue=isMonthlyReference?forecastValue:isFixed?fixedValue:M[lastIndex],yN=Y(lastValue);
 if(show>.98&&Number.isFinite(lastValue))visual?.liveMotion(f,{x0,x1,y0,y1,runs:realRuns,col,fixed:isFixed,phone:ph,time:t,age,reducedMotion:calm,arcs:wall,thread:goldThread,end:[isFixed?x1:X(lastIndex),yN],lineBall:isFixed||priceKind==='line',threadPhase:peers.filter(p=>p.colorIndex<toneIndex).length,peerThreads});
 const hp=ph?46:50,py=max(yN-hp/2,y0+6),over=py+hp-(ph?y1+10:yB-chH-2);
 if(nativePricePin?.isConnected){const pinFrame=nativePricePin.parentElement.getBoundingClientRect(),labels=[{pin:nativePricePin,y:yN},...peers.map(p=>({pin:p.pin,y:Y(p.v.filter(Number.isFinite).at(-1))})).filter(p=>p.pin&&Number.isFinite(p.y))].sort((a,b)=>a.y-b.y);let prev=-1e9;for(const p of labels){p.py=max(p.y-hp/2,prev+hp+4,y0);prev=p.py;}const shift=max(0,prev+hp-(ph?y1+10:yB-chH-2));for(const p of labels){p.pin.style.transform=`translate(${round(x1+10+fr.left-pinFrame.left)}px,${round(p.py-shift+fr.top-pinFrame.top)}px)`;p.pin.style.opacity=String(clamp((age-.9)/.4));}}
 /* Original crosshair tags and native .tipc card, rebuilt with textContent.
    The closest real observation is shown, never a synthetic missing day. */
 const mouse=getMouse(),tip=nativePriceTip,hover=!!(mouse&&tip&&!ph&&mouse[0]>x0&&mouse[0]<x1&&mouse[1]>y0-12&&mouse[1]<yB&&age>1.1);if(tip)tip.classList.toggle('on',hover);
 if(hover){
  const tooltipIndices=isMonthlyReference?[...validIndices,forecastIndex]:validIndices,i=isFixed?DAYS-1:tooltipIndices.reduce((a,b)=>abs9(X(a)-mouse[0])<abs9(X(b)-mouse[0])?a:b),v=isMonthlyReference&&i===forecastIndex?forecastValue:isFixed?fixedValue:M[i],xx=isFixed?round(clamp(mouse[0],x0,x1))+.5:round(X(i))+.5;
  f.setLineDash([3,4]);ln([[xx,y0-10],[xx,yB]],'rgba(235,244,255,.65)',1);if(isFixed)ln([[x0,Y(v)],[x1,Y(v)]],'rgba(235,244,255,.40)',1);else if(mouse[1]<y1)ln([[x0,mouse[1]],[x1,mouse[1]]],'rgba(235,244,255,.40)',1);f.setLineDash([]);
  const tag=(s,cx,cy,c)=>{f.font='500 13px "Golos Text",Arial,sans-serif';const w=f.measureText(s).width+16;f.fillStyle=c;f.beginPath();f.roundRect(cx-w/2,cy-11,w,22,6);f.fill();lab(s,cx,cy+1,'center','#0b1220',600);};
  if(!isFixed)tag(isMonthlyReference?date9(i)[3].slice(0,7):date9(i)[0],clamp(xx,x0+26,x1-26),yB+15,'#e9f0f9');if(!isFixed&&mouse[1]<y1)tag(round(lo+(y1-mouse[1])/(y1-y0)*(hi-lo)),x0+24,mouse[1],'#e9f0f9');f.fillStyle=`rgb(${col})`;f.beginPath();f.arc(xx,Y(v),5,0,TAU);f.fill();
  const head=D.createElement('b');head.textContent=isMonthlyReference?date9(i)[3].slice(0,7):isFixed?row.validFrom+' — '+row.validTo:date9(i)[0]+'.'+date9(i)[3].slice(0,4);if(isReference)head.title=model.referenceTitle;
  const tipRow=(label,value,cls)=>{const p=D.createElement('p'),s=D.createElement('span'),b=D.createElement('b');if(cls)p.className=cls;s.textContent=label;b.textContent=value;p.append(s,b);return p;};
  const data=isMonthlyReference&&i===forecastIndex?[tipRow(model.forecastLabel,String(forecastValue),'p0'),tipRow(model.intervalLabel,model.forecast.lowUsdT+'–'+model.forecast.highUsdT)]:isFixed?[tipRow(nativeQuoteWords.level,model.currentValue,'p0')]:[tipRow(isReference?model.observationLabel:nativeQuoteWords.observation,byDay.get(i).value,'p0')];if(!isFixed&&priceKind==='bars'){const d=date9(i)[3],p=barData.find(q=>q.first<=d&&d<=q.last);if(p)head.title=(isDailyReference?model.referenceTitle+' · ':'')+tr('Наблюдения','Observations','观测')+': '+p.first+' — '+p.last+' · '+tr('Первое / Макс. / Мин. / Последнее','First / High / Low / Last','首值 / 最高 / 最低 / 末值')+': '+[p.open,p.high,p.low,p.close].join(' / ');}if(isDailyReference&&byDay.get(i)?.sourceDate&&byDay.get(i).sourceDate!==byDay.get(i).date)data.push(tipRow(model.confirmedLabel,byDay.get(i).sourceDate));for(const p of peers)if(Number.isFinite(p.v[i]))data.push(tipRow(p.row.producer,String(p.v[i])));
  if(!isFixed&&!(isMonthlyReference&&i===forecastIndex)){const prev=[...byDay.keys()].filter(q=>q<i).at(-1);if(prev!==undefined){const d=round((v-M[prev])*10)/10;data.push(tipRow(isMonthlyReference?model.monthChangeLabel:isDailyReference?model.dayChangeLabel:nativeQuoteWords.prev,(d>0?'+':d<0?'−':'')+String(abs9(d)),d>=0?'ok':'er'));}}
  const signature=head.textContent+'|'+head.title+'|'+data.map(n=>n.textContent).join('|');if(tip.dataset.signature!==signature){tip.dataset.signature=signature;tip.replaceChildren(head,...data);}
  tip.style.transform=`translate(${round(xx+(xx>(x0+x1)/2?-tip.offsetWidth-18:18)+fr.left)}px,${round(clamp(mouse[1]-70,y0,y1-120)+fr.top)}px)`;
 }
}

 return Object.freeze({select,selectReference,clearReference,draw:drawPricesBackdrop,clear,hideDecorations});
}
root.RONA_PUBLISHED_CHART=Object.freeze({create:createPublishedChart});
})(typeof window==='undefined'?globalThis:window);
