(() => {
 'use strict';
 const M=window.RONA_MAP;
 if(!M||!window.Path2D||!document.body)return;
 const path={shore:new Path2D(),edge:new Path2D(),main:new Path2D(),side:new Path2D()};
 function delta(p,coords,closed){let x=coords[0],y=coords[1];p.moveTo(x,y);for(let i=2;i<coords.length;i+=2)p.lineTo(x+=coords[i],y+=coords[i+1]);if(closed)p.closePath()}
 M.land.forEach(a=>delta(path.shore,a,true));M.border.forEach(a=>delta(path.edge,a,false));
 for(const k of [1,2])for(const a of M.rails[k])for(let i=0;i<a.length;i+=2)path[k===2?'main':'side'][i?'lineTo':'moveTo'](a[i],a[i+1]);
 const c=document.createElement('canvas');c.className='rona-redesign-radar';c.setAttribute('aria-hidden','true');document.body.prepend(c);const ctx=c.getContext('2d');if(!ctx){c.remove();return}
 // The approved dot-map and quiet network animation are purely decorative.
 const D=document,{sin,cos,hypot,min,max,round,log,PI}=Math,clamp=(v,l=0,h=1)=>max(l,min(h,v)),mix=(a,b,t)=>a+(b-a)*t;
 const SEC={home:'#7fb2ee',prices:'#ff7a66',applications:'#ffbe54',deals:'#9fb0ff',documents:'#9fb0ff',payments:'#5ce2a0',monitoring:'#6fc3ff',accounting:'#58d6c8',access:'#c9a2ff','agent-settlements':'#ffa25e',messages:'#ff86a2',analytics:'#7fd0ff','market-news':'#d8c9a0',companies:'#c9a2ff'},rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)).join();
 const bgc=D.createElement('canvas'),fx=D.createElement('canvas');bgc.className='rona-redesign-dot-map';fx.className='rona-redesign-motion';bgc.setAttribute('aria-hidden','true');fx.setAttribute('aria-hidden','true');D.body.insertBefore(bgc,c);c.after(fx);
 const f=fx.getContext('2d');let cells=[],nets=[],groundKey='',lens='home';
 const calm=matchMedia('(prefers-reduced-motion: reduce)').matches,phone=()=>innerWidth<=900;
 function ground() { const w = innerWidth, h = innerHeight, Q = window.RONA_WORLD_DATA, key = w + 'x' + h; if (!Q || key === groundKey) return; groundKey = key; const q = min(devicePixelRatio || 1, 1.5), c = bgc.getContext('2d'), st = 9, sx = max(w / 150, h / 88), mer = la => -log(Math.tan(PI / 4 + clamp(la, -78, 82) * PI / 360)) * 180 / PI, y0 = mer(47), at = (lo, la) => [w / 2 + (lo - 62) * sx, h * .47 + (mer(la) - y0) * sx]; bgc.width = round(w * q); bgc.height = round(h * q); c.setTransform(q, 0, 0, q, 0, 0); c.clearRect(0, 0, w, h);
  const nx = Math.ceil(w / st), ny = Math.ceil(h / st), m = D.createElement('canvas'); m.width = nx; m.height = ny; const mc = m.getContext('2d', { willReadFrequently: true }), path = l => { let x = 0, y = 0; for (let i = 0; i < l.length; i += 2) { x += l[i]; y += l[i + 1]; const p = at(x / Q.K, y / Q.K); mc[i ? 'lineTo' : 'moveTo'](p[0] / st, p[1] / st); } mc.closePath(); }; mc.beginPath(); Q.land.forEach(path); mc.fill('evenodd'); const px = mc.getImageData(0, 0, nx, ny).data; cells = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = (i + .5) * st, y = (j + .5) * st; if (px[(j * nx + i) * 4 + 3] > 120) { const v = clamp(.5 + .32 * sin(i * .21 + j * .13) + .28 * sin(i * .07 - j * .19 + 2) + .22 * sin(i * 12.9 + j * 78.2)), s = 1.3 + 1.5 * v; c.fillStyle = `rgba(156,192,240,${.10 + .30 * v})`; c.fillRect(x - s / 2, y - s / 2, s, s); cells.push([x, y, v]); } else if (i % 3 === 0 && j % 3 === 0) { c.fillStyle = 'rgba(150,184,230,.09)'; c.fillRect(x - .5, y - .5, 1, 1); } }
  nets = Q.rails.map(l => l.map(p => at(p[0], p[1]))).map(l => { const d = [0]; for (let i = 1; i < l.length; i++) d.push(d[i - 1] + hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1])); return { l, d, n: d[d.length - 1] }; }).filter(o => o.n > 60); c.lineWidth = 1; c.strokeStyle = 'rgba(170,206,250,.13)'; for (const o of nets) { c.beginPath(); o.l.forEach(p => c.lineTo(p[0], p[1])); c.stroke(); } }
function live(t) { if (phone() || !cells.length) return; const c = rgb(SEC[lens] || '#7fb2ee'); for (let i = 0; i < 54; i++) { const u = calm ? .5 : (t * .11 + i * .618) % 1, q = cells[((i + (calm ? 0 : Math.floor(t * .11 + i * .618) * 13)) * 7919) % cells.length]; f.fillStyle = `rgba(${c},${.75 * sin(u * PI)})`; f.fillRect(q[0] - 2, q[1] - 2, 4, 4); } if (calm || !nets.length) return; for (let i = 0; i < 16; i++) { const o = nets[(i * 5) % nets.length], s = (t * 15 + i * 137) % o.n; let k = 1; while (k < o.d.length - 1 && o.d[k] < s) k++; const u = (s - o.d[k - 1]) / (o.d[k] - o.d[k - 1] || 1), x = mix(o.l[k - 1][0], o.l[k][0], u), y = mix(o.l[k - 1][1], o.l[k][1], u); f.fillStyle = `rgba(${c},.18)`; f.fillRect(x - 5, y - 5, 10, 10); f.fillStyle = 'rgba(255,255,255,.7)'; f.fillRect(x - 1.5, y - 1.5, 3, 3); } }

 let raf=0; const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const paint=now=>{
   if(document.hidden)return;
   const d=Math.min(devicePixelRatio||1,1.5),w=innerWidth,h=innerHeight,k=Math.min(w/4400,h/2900);
   lens=D.documentElement.dataset.ronaRedesignSection||'home';ground();if(f){if(fx.width!==round(w*d)||fx.height!==round(h*d)){fx.width=round(w*d);fx.height=round(h*d)}f.setTransform(d,0,0,d,0,0);f.clearRect(0,0,w,h);live(now/1000)}
   if(c.width!==Math.round(w*d)||c.height!==Math.round(h*d)){c.width=Math.round(w*d);c.height=Math.round(h*d)}
   ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);
   if(lens==='home'){ctx.save();ctx.translate(w*.5,h*.47);ctx.scale(k,k);
   ctx.fillStyle='#111b2c';ctx.fill(path.shore,'evenodd');ctx.lineCap=ctx.lineJoin='round';
   for(const [p,col,sw] of [[path.edge,'rgba(150,178,216,.22)',.8],[path.shore,'rgba(168,196,232,.46)',1],[path.side,'rgba(172,196,230,.26)',.9],[path.main,'rgba(196,216,242,.46)',1.3]]){ctx.strokeStyle=col;ctx.lineWidth=sw/k;ctx.stroke(p)}
   ctx.restore();
   // Label only geography from the approved static map; never indicate a shipment position.
   if(w>=1024&&!phone()){ctx.save();ctx.font='500 12px Golos Text, sans-serif';ctx.fillStyle='rgba(200,218,241,.76)';ctx.strokeStyle='rgba(170,197,225,.52)';ctx.lineWidth=1;for(const [name,x,y,rank] of M.cities){if(rank>3)continue;const u=w*.5+x*k,v=h*.47+y*k;if(u<w*.29||u>w*.72||v<h*.16||v>h*.75)continue;ctx.beginPath();ctx.arc(u,v,rank===1?3:2,0,Math.PI*2);ctx.stroke();ctx.fillText(window._t?.(name)||name,u+7,v-4)}ctx.restore()}
   if(document.getElementById('page-home')?.classList.contains('active')){
     const x=w*.5,y=h*.47,r=Math.min(w*.27,h*.32),a=reduced?-.9:(now/8000)*Math.PI*2;
     ctx.lineWidth=1;ctx.strokeStyle='rgba(176,202,238,.18)';
     for(let j=1;j<=4;j++){ctx.beginPath();ctx.arc(x,y,r*j/4,0,2*Math.PI);ctx.stroke()}
     const sweep=ctx.createConicGradient?.(a,x,y);
     if(sweep){sweep.addColorStop(0,'rgba(240,34,18,0)');sweep.addColorStop(.82,'rgba(240,34,18,0)');sweep.addColorStop(1,'rgba(240,34,18,.24)');ctx.fillStyle=sweep;ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill()}
     ctx.strokeStyle='#ff9580';ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r);ctx.stroke();
   }
   }
   if(!reduced)raf=requestAnimationFrame(paint);
 };
 function start(){cancelAnimationFrame(raf);raf=requestAnimationFrame(paint)}
 addEventListener('resize',start,{passive:true});document.addEventListener('visibilitychange',start);start();
})();
