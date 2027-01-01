/* Approved round exchange hall: perspective and ornament only. The caller
 * supplies verified selling-price rows and actual current gold reference.
 * Never accesses a private price, external API, mock dataset or history. */
(function(root){'use strict';
const IW=2560,IH=1324,ASP=IW/IH,RR=5,EM=.245,clamp=x=>Math.max(0,Math.min(1,x)),FONT='300 100px Geologica,"Segoe UI",sans-serif';
const HUB=[[-74,40.7],[-.1,51.5],[8.5,47.4],[37.6,55.7],[55.3,25.2],[71.4,51.1],[103.8,1.35],[121.5,31.2],[139.7,35.7]];
const TIE=[[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,8],[4,6],[5,7]];
const clean=(v,n=240)=>typeof v==='string'&&v.trim()&&v.length<=n&&!/[\x00-\x1f\x7f]/.test(v)?v.trim():'';
const day=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))?v:null;
const dec=v=>typeof v==='string'&&/^-?(?:0|[1-9][0-9]{0,8})(?:\.[0-9]{1,6})?$/.test(v);
const fmtDay=(v,lang)=>lang==='zh'?v:lang==='en'?v:v.slice(8,10)+'.'+v.slice(5,7)+'.'+v.slice(0,4);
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
   else if(r.fixedPrice===null&&r.formula&&clean(r.formula.indexCode,80)&&dec(r.formula.salePremium)&&r.formula.pricingDateBasis==='SHIPMENT_DATE')value=({ru:'Формула',en:'Formula',zh:'公式'}[lang]||'Формула')+' '+r.formula.indexCode+' '+(Number(r.formula.salePremium)>=0?'+':'−')+r.formula.salePremium.replace(/^-/,'')+' USD/t';
   if(product&&basis&&dest&&country&&value)out.push({product,value,detail:country+' · '+basis+' '+dest,validity:({ru:'До ',en:'Until ',zh:'截至 '}[lang]||'До ')+fmtDay(r.validTo,lang)});
  }
 }
 out=[...new Map(out.map(x=>[JSON.stringify(x),x])).values()].slice(0,48).map(Object.freeze);memo={data,lang,day:effective,rows:Object.freeze(out)};return memo.rows;
}
let lastLayout='',cachedBelt=null;
function layout(width,height,offsetTop){
 const vh=root.innerHeight||height,mobile=width<=900,scale=mobile?vh*.62/IH:Math.max(width/IW,vh/IH);
 const ox=(width-IW*scale)/2;
 const b=root.document?.body;
 const automatic=()=>Math.max(0,...['.top','#N','.firm'].map(s=>root.document?.querySelector(s)?.getBoundingClientRect().bottom||0))+10;
 const top=Number.isFinite(offsetTop)?offsetTop:automatic(),oy=mobile?Math.max(0,top-.13*IH*scale+8):0;
 const ringBottom=Math.ceil(oy+.2085*IH*scale);
 const sig=[width,vh,oy,scale].join('|');
 if(b&&sig!==lastLayout){lastLayout=sig;b.style.setProperty('--prices-hall-size',IW*scale+'px '+IH*scale+'px');b.style.setProperty('--prices-hall-top',oy+'px');b.style.setProperty('--prices-ring-bottom',ringBottom+'px');}
 return {scale,ox,oy,mobile,ringBottom};
}
function anglePoint(c,a,Y){return c.eye(RR*Math.sin(a),Y,1+RR*Math.cos(a));}
function goldRow(g,lang){
 if(!g||g.state!=='FRESH_SPOT'||!Number.isFinite(g.value)||g.value<=0||typeof g.asOf!=='string')return null;
 const ms=Date.parse(g.asOf),age=Date.now()-ms;if(!Number.isFinite(ms)||age<0||age>120000)return null;
 return {product:({ru:'Золото',en:'Gold',zh:'黄金'}[lang]||'Золото')+' · XAU',value:g.value.toLocaleString(lang==='ru'?'ru-RU':lang==='zh'?'zh-CN':'en-US',{maximumFractionDigits:2}),detail:'USD/oz',validity:''};
}
function belt(ctx,rows,gold,lang){
 const safe=(Array.isArray(rows)?rows:[]).slice(0,48).flatMap(r=>{const p=clean(r?.product),v=clean(r?.value),d=clean(r?.detail),valid=clean(r?.validity);return p&&v&&d&&valid?[[p,v,d,valid]]:[];});
 const g=goldRow(gold,lang);if(g)safe.push([g.product,g.value,g.detail,g.validity]);
 if(!safe.length)return null;
 const sig=JSON.stringify(safe);if(cachedBelt?.sig===sig)return cachedBelt;
 ctx.save();ctx.font=FONT;let s=0;const letters=[];
 const put=(text,kind)=>{for(const char of text){const w=ctx.measureText(char).width/100;letters.push([char,kind,s+w/2]);s+=w;}};
 let count=0;do{for(const row of safe){put(row[0]+'  ',0);put(row[1],1);put('  '+row[2]+(row[3]?' · '+row[3]:''),2);put('      ',0);}}while(s*EM<31.4&&++count<16);
 ctx.restore();return cachedBelt={sig,letters,length:s*EM};
}
function draw(ctx,{width,height,rows=[],gold=null,time=0,reducedMotion=false,offsetTop,role,lang}={}){
 if(!ctx||!Number.isFinite(width)||width<=0||!Number.isFinite(height)||height<=0)return;
 role=role||root.document?.body?.dataset.role||'admin';lang=lang||root.RONA_LANG?.lang||'ru';
 const c=layout(width,height,offsetTop),{scale,ox,oy,mobile}=c;
 c.eye=(X,Y,Z)=>[ox+(X/Z+1)/2*IW*scale,oy+(1-((Y/Z-.10)*ASP+1)/2)*IH*scale];
 ctx.save();
 // Gold threads trace decorative global exchange connections only, not a series
 // of data points. Lower opacity behind actual chart; no numeric label or axis.
 const wall=(lon,lat)=>{const a=(lon-12)/178*62*Math.PI/180,y=(lat+38)/118*4.9-1.35;return c.eye(12.9*Math.sin(a),y,1+12.9*Math.cos(a));};
 ctx.lineCap='round';for(const [i,j] of TIE){const p=wall(...HUB[i]),q=wall(...HUB[j]),distance=Math.hypot(q[0]-p[0],q[1]-p[1]),mid=[(p[0]+q[0])/2,Math.min(p[1],q[1])-distance*.24];ctx.beginPath();ctx.moveTo(...p);ctx.quadraticCurveTo(...mid,...q);ctx.strokeStyle='rgba(255,196,112,.075)';ctx.lineWidth=5;ctx.stroke();ctx.strokeStyle='rgba(255,212,144,.29)';ctx.lineWidth=1;ctx.stroke();}
 const v=belt(ctx,rows,gold,lang);if(v){ctx.font=FONT;ctx.textAlign='center';ctx.textBaseline='middle';
  const move=reducedMotion?0:(Number.isFinite(time)?time:0)*.13,edge=mobile?.98:.64;
  for(const [ch,kind,s] of v.letters){if(ch===' ')continue;let d=((s*EM-move)%v.length+v.length)%v.length;if(d>v.length/2)d-=v.length;const a=d/RR;if(Math.abs(a)>1.12)continue;const Z=1+RR*Math.cos(a),X=RR*Math.sin(a),e=Math.abs(X/Z)/(width/(IW*scale)),al=clamp((edge-e)/.12);if(!al)continue;const [x,y]=c.eye(X,2.665,Z),[x1,y1]=anglePoint(c,a+.01,2.665),q=EM/100/(.01*RR);ctx.save();ctx.translate(x,y);ctx.transform((x1-x)*q,(y1-y)*q,0,IW*scale/(2*Z)*EM/100,0,0);ctx.globalAlpha=al*(kind===2?.75:.98);ctx.fillStyle=kind===1?'#ffd693':kind===2?'#a9c2e6':'#eaf2ff';ctx.fillText(ch,0,0);ctx.restore();}
  if(!reducedMotion){const a=(time*.16%3.4)-1.5,glow=role==='client'?'108,222,210':role==='agent'?'139,183,255':'255,196,150';for(let i=0;i<14;i++){const u=a-i*.42/14,b=a-(i+1)*.42/14;if(Math.abs(u)>1.2)continue;const p=anglePoint(c,u,2.462),q=anglePoint(c,b,2.462);ctx.strokeStyle='rgba('+glow+','+((1-i/14)**2*.9)+')';ctx.lineWidth=2.4*(1-i/20);ctx.beginPath();ctx.moveTo(...p);ctx.lineTo(...q);ctx.stroke();}}
 }
 ctx.restore();
}
root.RONA_PRICES_DESIGN_V1=Object.freeze({draw,layout,project});
})(typeof window==='undefined'?globalThis:window);
