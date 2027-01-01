/* Claude Kartoteka v2 source background and header lifecycle. No demo data. */
(()=>{'use strict';
const D=document,$=s=>D.querySelector(s),mq=matchMedia('(prefers-reduced-motion: reduce)'),rnd=i=>{i=Math.imul(i^i>>>15,0x2c1b3c6d);i=Math.imul(i^i>>>12,0x297a2d39);return ((i^i>>>15)>>>0)/4294967296};
let calm=mq.matches;
const air = $('#kartoteka-source-air'), ax = air?.getContext('2d'), RUN = Array.from({ length: 46 }, (_, i) => ({ c: Math.round((rnd(i * 5 + 1) - .5) * 26), z: rnd(i * 9 + 2) * 40, v: 3.2 + rnd(i * 3 + 4) * 6, l: .8 + rnd(i * 7) * 2.4, k: rnd(i * 11) })); let aw = 0, ah = 0;
function sky() { if (!air) return; const r = innerWidth > 2000 ? .75 : 1; aw = innerWidth; ah = innerHeight; air.width = aw * r; air.height = ah * r; ax.setTransform(r, 0, 0, r, 0, 0); flow(performance.now()); }
function flow(t) { if (!ax) return; ax.clearRect(0, 0, aw, ah); const q = Math.max(aw / 2560, ah / 1440), HW = 1280 * q, HH = 720 * q; ax.lineCap = 'round'; for (const p of RUN) { const z = 40 - (p.z + (calm ? 0 : t / 1000 * p.v)) % 39.2, z2 = z + p.l, X9 = (p.c + .5) * 1.72, P = d => [aw / 2 + X9 / d * HW, ah / 2 + (1.40 / d - .085) * HW], a = P(z), b = P(z2), o = Math.min(1, (40 - z) / 9) * Math.min(1, (z - .8) / 1.4); if (o <= 0) continue; const c = p.k > .86 ? '255,196,112' : p.c < 0 ? '120,240,232' : '140,180,255', g = ax.createLinearGradient(a[0], a[1], b[0], b[1]); g.addColorStop(0, `rgba(255,255,255,${.9 * o})`); g.addColorStop(.15, `rgba(${c},${.7 * o})`); g.addColorStop(1, `rgba(${c},0)`); ax.strokeStyle = g; ax.lineWidth = Math.min(2.6, .7 + 3 / z); ax.beginPath(); ax.moveTo(...a); ax.lineTo(...b); ax.stroke(); } }

let frame=0,last=0,odd=0,active=false;
const inLens=()=>D.body.dataset.role==='admin'&&D.body.dataset.lens==='people';
function tick(t){frame=0;if(!inLens()||calm)return;if(!D.hidden&&t-last>30){last=t;if(odd++%2===0)flow(t);}frame=requestAnimationFrame(tick);}
function sync(){const current=inLens(),top=$('.top'),nav=$('#N'),main=$('main');if(!top||!nav||!main)return;
 if(current!==active){active=current;if(current){top.insertBefore(nav,top.querySelector('.who'));sky();}else{D.body.insertBefore(nav,main);cancelAnimationFrame(frame);frame=0;ax?.clearRect(0,0,aw,ah);}}
 if(current&&!calm&&!frame)frame=requestAnimationFrame(tick);
}
function resize(){if(inLens())sky()}
function motion(){calm=mq.matches;if(calm){cancelAnimationFrame(frame);frame=0}if(inLens())sky();sync()}
let rs;addEventListener('resize',()=>{clearTimeout(rs);rs=setTimeout(resize,120)});mq.addEventListener('change',motion);
new MutationObserver(sync).observe(D.body,{attributes:true,attributeFilter:['data-lens']});D.fonts?.ready.then(()=>{sync();resize()});
D.addEventListener('visibilitychange',()=>{if(!D.hidden){sync();resize()}});
window.RONA_KARTOTEKA_SHELL={sync,state:()=>({active,calm,frame:!!frame})};sync();
})();
