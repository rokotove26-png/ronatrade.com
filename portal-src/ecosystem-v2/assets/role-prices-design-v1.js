/* Approved round exchange hall: perspective and ornament only. The caller
 * supplies only verified published selling-price rows.
 * Never accesses a private price, external API, mock dataset or history. */
(function(root){'use strict';
const IW=2560,IH=1324,ASP=IW/IH,RR=5,EM=.245,clamp=x=>Math.max(0,Math.min(1,x)),FONT='300 100px Geologica,"Segoe UI",sans-serif';
const HUB=[[-74,40.7],[-.1,51.5],[8.5,47.4],[37.6,55.7],[55.3,25.2],[71.4,51.1],[103.8,1.35],[121.5,31.2],[139.7,35.7]];
const TIE=[[0,1],[1,2],[1,3],[2,4],[3,5],[4,6],[5,7],[6,7],[7,8],[4,5],[1,4]];
const clean=(v,n=240)=>typeof v==='string'&&v.trim()&&v.length<=n&&!/[\x00-\x1f\x7f]/.test(v)?v.trim():'';
const day=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))?v:null;
const dec=v=>typeof v==='string'&&/^-?(?:0|[1-9][0-9]{0,8})(?:\.[0-9]{1,6})?$/.test(v);
const fmtDay=(v,lang)=>lang==='zh'?v:lang==='en'?v:v.slice(8,10)+'.'+v.slice(5,7)+'.'+v.slice(0,4);
// Exact canonical tile monthly label; authoritative validity still uses full dates.
const exactDate=v=>day(v)&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
function validityMonth(lang,from,to){
 if(!exactDate(from)||!exactDate(to)||from>=to||from.slice(0,7)!==to.slice(0,7))return null;
 const value=new Intl.DateTimeFormat(({ru:'ru-RU',en:'en-GB',zh:'zh-CN'})[lang]||'ru-RU',{year:'numeric',month:'long',timeZone:'UTC'}).format(new Date(from+'T00:00:00Z')).replace(/\u00a0/g,' ');
 return value.charAt(0).toUpperCase()+value.slice(1);
}
const ringValidity=(lang,from,to)=>validityMonth(lang,from,to)??(fmtDay(from,lang)+' – '+fmtDay(to,lang));
const dayfmt=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bishkek',year:'numeric',month:'2-digit',day:'2-digit'});
const nowDay=()=>{const p=Object.fromEntries(dayfmt.formatToParts(new Date()).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day;};
let memo=null;
function project(data,lang='ru'){
 const today=nowDay(),asOf=day(data?.asOf),effective=asOf&&asOf>today?asOf:today;
 if(memo?.data===data&&memo.lang===lang&&memo.day===effective)return memo.rows;
 let out=[];
 if(data?.source==='FORMULA_PRICE_PUBLICATION_V1'&&data.publishedAt&&asOf&&Array.isArray(data.items)){
  let regions;try{regions=new Intl.DisplayNames([lang],{type:'region'});}catch{}
  for(const r of data.items){
   if(r.availability!=='CURRENT'||!day(r.validFrom)||!day(r.validTo)||r.validFrom>effective||r.validTo<effective||r.currency!=='USD'||r.unit!=='TONNE')continue;
   const product=clean(r.product),basis=clean(r.basis,10),dest=clean(r.destination),country=/^[A-Z]{2}$/.test(r.originCountryCode)?(regions?.of(r.originCountryCode)||r.originCountryCode):'';
   let value='';if(r.formula===null&&dec(r.fixedPrice)&&Number(r.fixedPrice)>0)value=r.fixedPrice+' USD/t';
   else if(r.fixedPrice===null&&r.formula&&clean(r.formula.indexCode,80)&&dec(r.formula.salePremium)&&r.formula.pricingDateBasis==='SHIPMENT_DATE')value=({ru:'Формула',en:'Formula',zh:'公式'}[lang]||'Формула')+' '+(r.formula.indexCode==='AAWZA00'?'Platts':r.formula.indexCode)+' '+(Number(r.formula.salePremium)>=0?'+':'−')+r.formula.salePremium.replace(/^-/,'')+' USD/t';
   if(product&&basis&&dest&&country&&value)out.push({product,value,detail:country+' · '+(basis==='DAP'&&dest==='Фарап — Ходжа-Давлет'?'DAP Фарап':basis+' '+dest),validity:ringValidity(lang,r.validFrom,r.validTo)});
  }
 }
 out=[...new Map(out.map(x=>[JSON.stringify(x),x])).values()].slice(0,48).map(Object.freeze);memo={data,lang,day:effective,rows:Object.freeze(out)};return memo.rows;
}
let lastLayout='',cachedBelt=null,publication=null,flashAt=-1e9;
// A settled, scoped publication receipt is the only trigger. Invalidation's
// transient empty canvas, localization and selecting another offer are not.
function observePublication({scope,version,publishedAt,hasRows,time}={}){
 if(typeof scope!=='string'||!scope||!Number.isSafeInteger(version)||version<1||!(publishedAt===null||typeof publishedAt==='string'&&Number.isFinite(Date.parse(publishedAt)))||!Number.isFinite(time))return;
 if(!publication||publication.scope!==scope){publication={scope,version,publishedAt};flashAt=-1e9;return;}
 if(version<=publication.version)return;
 if(hasRows&&publishedAt&&publishedAt!==publication.publishedAt)flashAt=time;
 publication={scope,version,publishedAt};
}
function resetPublication(){publication=null;flashAt=-1e9;}
function layout(width,height,offsetTop){
 const vh=root.innerHeight||height,mobile=width<=900,scale=mobile?vh*.62/IH:Math.max(width/IW,vh/IH);
 const ox=(width-IW*scale)/2;
 const b=root.document?.body;
 const automatic=()=>Math.max(0,...['.top','#N','.firm'].map(s=>root.document?.querySelector(s)?.getBoundingClientRect().bottom||0))+10;
 const top=Number.isFinite(offsetTop)?offsetTop:automatic(),oy=mobile?Math.max(0,top-.13*IH*scale+8):0;
 const ringBottom=oy+.2085*IH*scale;const rem=Math.min(19.6,Math.max(14.2,width*.005+6.4));
 const sig=[width,vh,oy,scale].join('|');
 if(b&&sig!==lastLayout){lastLayout=sig;b.style.setProperty('--prices-hall-size',IW*scale+'px '+IH*scale+'px');b.style.setProperty('--prices-hall-top',oy+'px');b.style.setProperty('--prices-ring-bottom',ringBottom+'px');b.style.setProperty('--prices-rem',rem+'px');}
 return {scale,ox,oy,mobile,ringBottom};
}
function anglePoint(c,a,Y){return c.eye(RR*Math.sin(a),Y,1+RR*Math.cos(a));}
function belt(ctx,rows,lang){
 const safe=(Array.isArray(rows)?rows:[]).slice(0,48).flatMap(r=>{const p=clean(r?.product),v=clean(r?.value),d=clean(r?.detail),valid=clean(r?.validity);return p&&v&&d&&valid?[[p,v,d,valid]]:[];});const intervals=[...new Set(safe.map(r=>r[3]))];
 if(!safe.length)return null;
 const sig=JSON.stringify(safe);if(cachedBelt?.sig===sig)return cachedBelt;
 ctx.save();ctx.font=FONT;let s=0;const letters=[];
 const put=(text,kind)=>{for(const char of text){const w=ctx.measureText(char).width/100;letters.push([char,kind,s+w/2]);s+=w;}};
 let count=0;do{for(const row of safe.filter(r=>r[3])){put(row[0]+'  ',0);put(row[1],1);put('  '+row[2],2);put('      ',0);}for(const interval of intervals){put(({ru:'Цены действуют',en:'Prices valid',zh:'价格有效期'}[lang]||'Цены действуют')+'  ',0);put(interval,1);put('      ',0);}}while(s*EM<31.4&&++count<12);
 ctx.restore();return cachedBelt={sig,letters,length:s*EM};
}
function draw(ctx,{width,height,rows=[],time=0,reducedMotion=false,offsetTop,role,lang}={}){
 if(!ctx||!Number.isFinite(width)||width<=0||!Number.isFinite(height)||height<=0)return;
 role=role||root.document?.body?.dataset.role||'admin';lang=lang||root.RONA_LANG?.lang||'ru';
 const c=layout(width,height,offsetTop),{scale,ox,oy,mobile}=c;
 c.eye=(X,Y,Z)=>[ox+(X/Z+1)/2*IW*scale,oy+(1-((Y/Z-.10)*ASP+1)/2)*IH*scale];
 ctx.save();
 const flashAge=time-flashAt,flashing=!reducedMotion&&flashAge>=0&&flashAge<2.4;
 const v=belt(ctx,rows,lang);if(v){ctx.font=FONT;ctx.textAlign='center';ctx.textBaseline='middle';
  const move=reducedMotion?0:(Number.isFinite(time)?time:0)*.1625,edge=mobile?1.1:Math.min(.59,((root.document?.querySelector('.who,.firm')?.getBoundingClientRect().left||width)-12)/(width/2)-1);
  for(const [ch,kind,s] of v.letters){if(ch===' ')continue;let d=((s*EM-move)%v.length+v.length)%v.length;if(d>v.length/2)d-=v.length;const a=d/RR;if(Math.abs(a)>1.12)continue;const Z=1+RR*Math.cos(a),X=RR*Math.sin(a),e=Math.abs(X/Z)/(width/(IW*scale)),al=clamp((edge-e)/.12);if(!al)continue;const [x,y]=c.eye(X,2.665,Z),[x1,y1]=anglePoint(c,a+.01,2.665),q=EM/100/(.01*RR);ctx.save();ctx.translate(x,y);ctx.transform((x1-x)*q,(y1-y)*q,0,IW*scale/(2*Z)*EM/100,0,0);ctx.globalAlpha=al*(kind===2?.62:.96);const g=flashing?Math.exp(-(((Math.abs(a)-flashAge*.75)/.12)**2)):0;ctx.fillStyle=g>.3?'#fff':kind===1?'#ffd693':kind===2?'#a9c2e6':'#eaf2ff';ctx.fillText(ch,0,0);ctx.restore();}
  if(!reducedMotion){ctx.globalCompositeOperation='lighter';const glow=(a,len,col,wd)=>{for(let i=0;i<14;i++){const u=a-i*len/14,b=u-len/14;if(Math.abs(u)>1.2)continue;const p=anglePoint(c,u,2.462),q=anglePoint(c,b,2.462);ctx.strokeStyle='rgba('+col+','+((1-i/14)**2*.9)+')';ctx.lineWidth=wd*(1-i/20);ctx.beginPath();ctx.moveTo(...p);ctx.lineTo(...q);ctx.stroke();}};glow((time*.16%3.4)-1.5,.42,'255,196,150',2.4);if(flashing){glow(flashAge*.75,.5,'255,226,170',4);glow(-flashAge*.75,-.5,'255,226,170',4);}}
 }
 ctx.restore();
}

// Exact source charts' wall topology, matrix, moving glow and golden thread.
// The caller provides only existing actual row geometry and real line segments.
const paths=new WeakMap(), rolls=new WeakMap();
// Source P/F architecture: draw authoritative vector 'P' once for stable
// geometry, then composite it with live F sparks on the existing canvas.
// This is an offscreen native canvas, never a screenshot/reference image.
let staticLayers=new WeakMap();
function beginLayer(live,{key,stable}){
 if(!stable||!live?.canvas)return null;const old=staticLayers.get(live);
 const blit=canvas=>{live.save();live.setTransform(1,0,0,1,0,0);live.drawImage(canvas,0,0);live.restore();};
 if(old?.key===key)return{hit:true,meta:old.meta,blit:()=>blit(old.canvas)};
 const C=root.OffscreenCanvas,canvas=C?new C(live.canvas.width,live.canvas.height):root.document?.createElement('canvas');if(!canvas)return null;
 canvas.width=live.canvas.width;canvas.height=live.canvas.height;const context=canvas.getContext('2d');if(!context)return null;
 context.setTransform(live.getTransform());context.lineJoin=context.lineCap='round';
 return{hit:false,context,finish(meta){staticLayers.set(live,{key,canvas,meta});blit(canvas);}};
}

function wallArcs(ctx,{x0,x1,y0,y1,fixed,frame,phone}){
 const w=root.innerWidth||frame.width,h=root.innerHeight||frame.height,c=layout(w,h),eye=(X,Y,Z)=>[c.ox+(X/Z+1)/2*IW*c.scale,c.oy+(1-((Y/Z-.10)*ASP+1)/2)*IH*c.scale];
 const wall=(lon,lat)=>{const a=(lon-12)/178*62*Math.PI/180,y=(lat+38)/118*4.9-1.35,p=eye(12.9*Math.sin(a),y,1+12.9*Math.cos(a));return [p[0]-frame.left,p[1]-frame.top];};
 const panel=root.document?.querySelector('#C')?.getBoundingClientRect(),rem=Number.parseFloat(root.getComputedStyle?.(root.document.body).getPropertyValue('--prices-rem'))||14.2;
 if(panel){const xx=panel.left-frame.left-(phone?rem:1.5*rem),yy=panel.top-frame.top-(phone?.6:1)*rem,ww=panel.width+(phone?2:3)*rem,hh=panel.height+1.4*rem,ramp=ww*.05,grad=ctx.createLinearGradient(0,yy,0,yy+hh);grad.addColorStop(0,'rgba(4,8,16,.50)');grad.addColorStop(.4,'rgba(4,8,16,.46)');grad.addColorStop(1,'rgba(4,8,16,.72)');ctx.save();ctx.fillStyle=grad;ctx.beginPath();ctx.roundRect(xx,yy,ww,hh,2*rem);ctx.clip();ctx.fillRect(xx+ramp,yy,ww-2*ramp,hh);for(let z=0;z<ramp;z++){ctx.globalAlpha=z/ramp;ctx.fillRect(xx+z,yy,1,hh);ctx.fillRect(xx+ww-z-1,yy,1,hh);}ctx.restore();}
 const arcs=TIE.map(([i,j])=>{const p=wall(...HUB[i]),q=wall(...HUB[j]),d=Math.hypot(q[0]-p[0],q[1]-p[1]);return[p,[(p[0]+q[0])/2,Math.min(p[1],q[1])-d*.24],q];});
 ctx.save();ctx.beginPath();ctx.rect(x0,y0-10,x1-x0,y1-y0+10);ctx.clip();const ga=fixed?.62:.14;
 for(const [p,m,q] of arcs){ctx.beginPath();ctx.moveTo(...p);ctx.quadraticCurveTo(...m,...q);ctx.strokeStyle='rgba(255,196,112,'+(ga*.16)+')';ctx.lineWidth=5;ctx.stroke();ctx.strokeStyle='rgba(255,212,144,'+ga+')';ctx.lineWidth=1;ctx.stroke();}
 for(const c of HUB){const p=wall(...c);ctx.fillStyle='rgba(255,222,170,'+(ga*1.3)+')';ctx.beginPath();ctx.arc(...p,2.2,0,7);ctx.fill();}ctx.restore();return arcs;
}
function actualLineAt(x,runs){
 for(const run of runs){if(run.length<2||x<run[0][0]||x>run.at(-1)[0])continue;for(let i=1;i<run.length;i++){const a=run[i-1],b=run[i];if(x<=b[0])return a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]||1);}}return null;
}
function heat(ctx,{x0,x1,y1,runs,col,phone}){
 const stride=phone?7:9,sig=JSON.stringify([x0,x1,y1,runs,phone]),old=paths.get(ctx);
 let cached=old?.sig===sig?old:null;
 if(!cached){const bins=[[],[],[],[],[]],P=root.Path2D;for(let x=x0+stride/2;x<x1;x+=stride){const top=actualLineAt(x,runs);if(top===null)continue;for(let y=y1-stride/2;y>top+5;y-=stride){const d=(y-top)/(y1-top+1),r=Math.abs(Math.sin(x*12.9898+y*78.233)*43758.5453%1),v=(1-d)**1.7*(.55+.45*r);bins[Math.min(4,Math.max(0,Math.floor(v*5)))].push(x,y);}}
 const vectors=P?bins.map(q=>{const path=new P;for(let j=0;j<q.length;j+=2){path.moveTo(q[j]+1.7,q[j+1]);path.arc(q[j],q[j+1],phone?1.2:1.55,0,7);}return path;}):null;cached={sig,bins,vectors};paths.set(ctx,cached);}
 for(let i=0;i<5;i++){ctx.fillStyle='rgba('+col+','+[.08,.17,.29,.44,.62][i]+')';if(cached.vectors)ctx.fill(cached.vectors[i]);else{ctx.beginPath();const q=cached.bins[i];for(let j=0;j<q.length;j+=2){ctx.moveTo(q[j]+1.7,q[j+1]);ctx.arc(q[j],q[j+1],phone?1.2:1.55,0,7);}ctx.fill();}}
}
function spark(ctx,x,y,r,a){const q=ctx.createRadialGradient(x,y,0,x,y,r);q.addColorStop(0,'rgba(255,246,226,'+a+')');q.addColorStop(.25,'rgba(255,206,130,'+(a*.55)+')');q.addColorStop(1,'rgba(255,190,110,0)');ctx.fillStyle=q;ctx.fillRect(x-r,y-r,2*r,2*r);}
function thread(ctx,{frame,runs,age,reducedMotion,phone,rowElement=null,main=true}){
 if(phone||!runs.length)return null;const el=rowElement||root.document?.querySelector('#L .offers tbody button[aria-pressed=true]'),row=el?.closest('tr')?.getBoundingClientRect(),card=root.document?.querySelector('#L .rm-price-tile')?.getBoundingClientRect();if(!row||!card||row.top<card.top||row.bottom>card.bottom)return null;const a=[card.right-frame.left,row.top+row.height/2-frame.top],b=runs[0][0],w=b[0]-a[0];if(w<=0)return null;const t=[a,[a[0]+w*.55,a[1]],[a[0]+w*.45,b[1]],b],sh=reducedMotion?1:1-(1-clamp((age-.1)/.8))**3;
 ctx.save();ctx.beginPath();ctx.rect(a[0],0,w*sh,frame.height);ctx.clip();for(const [wd,al] of main?[[7,.10],[3,.22],[1.2,.95]]:[[4,.05],[1,.42]]){ctx.beginPath();ctx.moveTo(...a);ctx.bezierCurveTo(...t[1],...t[2],...b);ctx.strokeStyle='rgba(255,210,138,'+al+')';ctx.lineWidth=wd;ctx.stroke();}ctx.restore();return t;
}
function liveMotion(ctx,{x0,x1,y0,y1,runs,col,fixed,phone,time,age,reducedMotion,arcs,thread:endThread,end,lineBall=true,threadPhase=0,peerThreads=[]}){
 if(age<1&&!reducedMotion)return;const al=reducedMotion?1:clamp((age-1)/.8);ctx.save();ctx.globalCompositeOperation='lighter';
 if(!reducedMotion){const span=x1-x0+420,xw=x0-160+(time*150%span),stride=phone?7:9;ctx.fillStyle='rgb('+col+')';ctx.save();ctx.beginPath();ctx.rect(x0,y0-10,x1-x0,y1-y0+10);ctx.clip();
 for(let i=Math.ceil((xw-130-x0)/stride);i*stride<xw+40-x0;i++){const x=x0+stride*(i+.5);if(x<x0||x>x1)continue;const top=actualLineAt(x,runs);if(top===null)continue;const u=(x-xw)/(x>xw?16:60);ctx.globalAlpha=Math.exp(-u*u)*.75*al;ctx.beginPath();for(let y=y1-stride/2;y>top+5;y-=stride){if(Math.abs(Math.sin(x*3.1+y*7.7)*437.5)%1<.35+.45*(y-top)/(y1-top+1))continue;ctx.moveTo(x+1.8,y);ctx.arc(x,y,1.75,0,7);}ctx.fill();}ctx.globalAlpha=1;
 const top=actualLineAt(xw,runs);if(lineBall&&xw>x0&&xw<x1&&top!==null)spark(ctx,xw,top,26,.8*al);
 for(let i=0;i<arcs.length;i++){const [p,m,q]=arcs[i],u=(time*.11+i*.37)%1.6;if(u>1)continue;const w=1-u;spark(ctx,w*w*p[0]+2*w*u*m[0]+u*u*q[0],w*w*p[1]+2*w*u*m[1]+u*u*q[1],9,(fixed?.95:.5)*al*Math.sin(u*Math.PI));}ctx.restore();
 if(endThread){const u=(time*.34+threadPhase*.31)%1.3;if(u<=1){const w=1-u,z=j=>w**3*endThread[0][j]+3*w*w*u*endThread[1][j]+3*w*u*u*endThread[2][j]+u**3*endThread[3][j];spark(ctx,z(0),z(1),12,al);}}for(const {curve:b,phase} of peerThreads){const u=(time*.34+phase*.31)%2.2;if(u>1)continue;const w=1-u,z=j=>w**3*b[0][j]+3*w*w*u*b[1][j]+3*w*u*u*b[2][j]+u**3*b[3][j];spark(ctx,z(0),z(1),8,.6*al);}}
 if(end)spark(ctx,end[0]+2,end[1],24+(reducedMotion?0:5*Math.sin(time*2.2)),.95*al);ctx.restore();
}
// Keep the native header's leading label at its original width. A long
// producer continues in a separate full-width line; no abbreviation or
// fabricated name. The original Admin 40-character cutoff now wraps instead.
function producerHeadingParts(country,producer,separator=', ',status=''){
 const start=country+separator,base=start+producer,suffix=status?' · '+status:'',full=base+suffix;
 if(base.length<=40)return {head:full,tail:'',full};
 const bound=Math.max(1,40-start.length),comma=producer.indexOf(',');let end=comma>0&&comma+1<=bound&&producer.slice(comma+1).trim()?comma+1:0;
 if(!end){end=producer.lastIndexOf(' ',bound);if(end<1)return {head:country+separator.trimEnd(),tail:producer+suffix,full};}
 return {head:start+producer.slice(0,end).trimEnd(),tail:producer.slice(end).trimStart()+suffix,full};
}
function compactProducerProduct(product){return /^(?:ЭКО[- ]?93|ECO[- ]?93|СУГ(?:\s*\(СПБТ\))?)$/iu.test(String(product||'').trim());}
function setProducerHeading(header,country,producer,separator=', ',status=''){
 const sub=header?.querySelector('.tick span');if(!sub)return null;
 delete sub.dataset.lpgProducerHeading;header.querySelector('.price-producer-continuation')?.remove();
 const compact=compactProducerProduct(header.querySelector('.tick h2')?.textContent),p=producerHeadingParts(country,producer,separator,compact?'':status);sub.textContent=p.head;
 if(p.tail){const tail=sub.ownerDocument.createElement('span');tail.className='price-producer-continuation'+(compact?' compact':'');tail.textContent=p.tail;(compact?sub.parentElement:header).append(tail);}
 return p;
}
function roll(last){if(!last)return;const b=last.querySelector('b.prices-hero-number,b:not(.prices-hero-formula)');if(!b||b.classList.contains('prices-native-num'))return;const text=b.textContent.trim();if(!/^[\d\s.,]+$/.test(text))return;const d=last.ownerDocument,n=d.createElement('span');n.className='num prices-native-num';n.setAttribute('role','img');n.setAttribute('aria-label',text+' USD');n.dataset.priceValue=text;let was=rolls.get(d)||'';for(let i=0;i<text.length;i++){const c=text[i],it=d.createElement('i');if(/\d/.test(c)){it.style.setProperty('--k',i);it.style.transform='translateY(-'+(/\d/.test(was[i]||'')?was[i]:0)+'em)';it.dataset.v=c;for(const digit of '0123456789'){const glyph=d.createElement('s');glyph.textContent=digit;it.append(glyph);}}else{it.style.width='.3em';const glyph=d.createElement('s');glyph.textContent=c;it.append(glyph);}n.append(it);}b.replaceWith(n);rolls.set(d,text);n.offsetWidth;for(const it of n.querySelectorAll('i[data-v]'))it.style.transform='translateY(-'+it.dataset.v+'em)';}
// Reduced-motion Prices have no continuous painter. A settled header,
// font or content reflow must refresh the existing canvas/pins once, even
// before the first scroll. Observe only the active price scene.
function watchReducedPriceGeometry({D,active,schedule}){
 if(typeof root.ResizeObserver!=='function'||typeof root.MutationObserver!=='function'||!D?.body)return;
 let bound=false,plot=null,key='',generation=0;
 const C=D.querySelector('#C'),targets=[D.querySelector('header.top'),D.querySelector('main'),D.querySelector('#L'),C,D.querySelector('#fx')].filter(Boolean);
 const check=(force=false)=>{if(!bound||!active())return;const p=C?.querySelector('.plot');if(p!==plot){if(plot)resize.unobserve(plot);plot=p;if(p)resize.observe(p);}if(!p)return;
  const next=[p,D.querySelector('#fx'),D.querySelector('#pins')].map(e=>{const r=e?.getBoundingClientRect();return r?[r.x,r.y,r.width,r.height].join(','):'';}).join('|');
  if(force||next!==key){key=next;schedule();}
 };
 const resize=new root.ResizeObserver(()=>check()),content=new root.MutationObserver(()=>check()),font=()=>check(true);
 const lifecycle=()=>{if(!active()){if(bound){bound=false;generation++;resize.disconnect();content.disconnect();D.fonts?.removeEventListener('loadingdone',font);D.fonts?.removeEventListener('loadingerror',font);plot=null;key='';}return;}
  if(!bound){bound=true;const observed=++generation;for(const e of targets)resize.observe(e);if(C)content.observe(C,{childList:true,subtree:true});D.fonts?.addEventListener('loadingdone',font);D.fonts?.addEventListener('loadingerror',font);D.fonts?.ready.then(()=>{if(bound&&observed===generation)font();});}check();
 };
 new root.MutationObserver(lifecycle).observe(D.body,{attributes:true,attributeFilter:['data-lens','data-state','data-cooperation','style','class']});lifecycle();
}
function reset(){if(root.document)rolls.delete(root.document);cachedBelt=null;memo=null;staticLayers=new WeakMap();}
// The source shell uses the existing role navigation node. No demo routes.
let syncHeader=()=>{};
if(root.document?.body&&typeof root.requestAnimationFrame==='function'&&typeof root.MutationObserver==='function'){
 const D=root.document,b=D.body,top=D.querySelector('header.top'),nav=D.querySelector('#N'),main=D.querySelector('main');let attached=false,pending=false;
 const active=()=>b.dataset.lens==='prices'&&['admin','client','agent'].includes(b.dataset.role);
 function measure(){if(!attached||!top||!nav)return;if(root.RONA_MONITOR_NAV_V1?.owns(nav)){delete b.dataset.pricesHeaderStack;b.style.setProperty('--prices-source-header-height',top.getBoundingClientRect().height+'px');root.RONA_MONITOR_NAV_V1.measure();return;}const mobile=root.innerWidth<=900;const r=top.getBoundingClientRect();const logo=top.querySelector('.logo')?.getBoundingClientRect(),who=top.querySelector('.who')?.getBoundingClientRect();if(!mobile&&logo&&who){delete b.dataset.pricesHeaderStack;const nr=nav.getBoundingClientRect(),lr=top.querySelector('.logo')?.getBoundingClientRect(),wr=top.querySelector('.who')?.getBoundingClientRect();const stack=nr.left<lr.right-.5||nr.right>wr.left+.5||nr.right>root.innerWidth+.5;if(stack)b.dataset.pricesHeaderStack='true';}else delete b.dataset.pricesHeaderStack;const h=top.getBoundingClientRect().height;b.style.setProperty('--prices-source-header-height',h+'px');}
 function sync(){pending=false;if(!top||!nav||!main)return;const on=active();if(on){if(!root.RONA_MONITOR_NAV_V1?.owns(nav)&&nav.parentElement!==top)top.insertBefore(nav,top.querySelector('.who'));b.dataset.pricesSourceHeader='true';attached=true;measure();}else if(attached){attached=false;delete b.dataset.pricesSourceHeader;delete b.dataset.pricesHeaderStack;b.style.removeProperty('--prices-source-header-height');if(!root.RONA_MONITOR_NAV_V1?.owns(nav)&&!(b.dataset.role==='admin'&&b.dataset.lens==='people')&&nav.parentElement===top)b.insertBefore(nav,main);}}
 syncHeader=()=>{if(active()){D.documentElement.classList.remove('in');layout(root.innerWidth,root.innerHeight);}sync();delete D.documentElement.dataset.pricesBoot;};
 const schedule=()=>{if(!pending){pending=true;root.requestAnimationFrame(sync);}};
 new MutationObserver(schedule).observe(b,{attributes:true,attributeFilter:['data-lens','data-state','data-cooperation']});root.addEventListener('resize',schedule);D.fonts?.ready.then(schedule);if(top&&root.ResizeObserver)new ResizeObserver(()=>{if(attached)measure()}).observe(top);schedule();
}
root.RONA_PRICES_DESIGN_V1=Object.freeze({draw,layout,project,validityMonth,ringValidity,wallArcs,actualLineAt,heat,thread,liveMotion,beginLayer,producerHeadingParts,compactProducerProduct,setProducerHeading,roll,watchReducedPriceGeometry,reset,observePublication,resetPublication,syncHeader});

})(typeof window==='undefined'?globalThis:window);
