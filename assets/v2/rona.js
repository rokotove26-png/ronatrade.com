/* RONA — site runtime. No external libraries. */
(() => {
'use strict';
const D = document, W = window, R = D.documentElement;
const $ = (s, r = D) => r.querySelector(s), $$ = (s, r = D) => [...r.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const phone = matchMedia('(max-width: 820px)');
const EN = R.lang !== 'ru', X = {"zh":{"Copied: ":"已复制：","Please provide a phone number or email address.":"请填写电话号码或电子邮箱。","Please complete the required fields.":"请检查必填项。","Sending…":"正在发送…","The request could not be sent. Please try again or email office_kg@ronaoil.com.":"申请发送失败。请重试，或发送邮件至 office_kg@ronaoil.com。","The request could not be sent. Check your connection and try again.":"申请发送失败。请检查网络连接后重试。"},"ar":{"Copied: ":"تم النسخ: ","Please provide a phone number or email address.":"يرجى إدخال رقم هاتف أو بريد إلكتروني للتواصل.","Please complete the required fields.":"يرجى استكمال الحقول الإلزامية.","Sending…":"جارٍ الإرسال…","The request could not be sent. Please try again or email office_kg@ronaoil.com.":"تعذر إرسال الطلب. يرجى المحاولة مرة أخرى أو مراسلتنا على office_kg@ronaoil.com.","The request could not be sent. Check your connection and try again.":"تعذر إرسال الطلب. يرجى التحقق من الاتصال والمحاولة مرة أخرى."}}, TR = X[R.lang.slice(0, 2)] || {}, RTL = R.dir === 'rtl';
const T = (ru, en) => EN ? TR[en] || en : ru, LG = R.lang.slice(0, 2).toUpperCase(), LOC = { RU: 'ru-RU', ZH: 'zh-CN', AR: 'en-GB' }[LG] || 'en-GB';
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
/* A copy opened from disk or a local server never talks to the live forms. */
const PREVIEW = location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const FILE = location.protocol === 'file:';
const BASE = (D.currentScript && D.currentScript.src || '').replace(/[^/]*$/, '');

/* password-recovery links that land on the public site keep working */
if (!PREVIEW && location.hash.length > 1) {
  const p = new URLSearchParams(location.hash.slice(1));
  if (p.get('type') === 'recovery' || p.has('error') || p.has('error_code')) { location.replace('/portal/recovery' + location.hash); return; }
}
/* Public account links are wired to the inline modal below. */

{ const l = $('.lang'); if (l) { D.addEventListener('click', e => { if (!l.contains(e.target)) l.open = false; }); D.addEventListener('keydown', e => { if (e.key === 'Escape') l.open = false; }); } }

/* ── visible-only animation loop ─────────────────────────────────────── */
const loops = new Set(); let raf = 0, Q = 1, qn = 0, qs = 0, qt = 0;
const tick = t => { raf = 0; let any = false; const dt = t - qt; qt = t; if (dt > 4 && dt < 200) { qs += dt; if (++qn === 45) { if (qs / qn > 21 && Q > .62) Q = Math.max(.62, Q * .85); qn = qs = 0; } } else qn = qs = 0; for (const l of loops) if (l.on) { any = true; l.draw(t / 1000); } if (any && !D.hidden) raf = requestAnimationFrame(tick); };
const wake = () => { if (!raf) raf = requestAnimationFrame(tick); };
D.addEventListener('visibilitychange', wake);
const animate = (el, draw) => {
  const l = { on: false, draw }; loops.add(l);
  if (calm) { const once = () => draw(8); once(); W.addEventListener('resize', () => setTimeout(once, 60)); return { redraw: once }; }
  new IntersectionObserver(e => { l.on = e[e.length - 1].isIntersecting; wake(); }, { rootMargin: '80px' }).observe(el);
  return { redraw: wake };
};
const fit = (cv, max = 2, k = 1) => { const r = cv.getBoundingClientRect(), d = Math.min(W.devicePixelRatio || 1, max) * k * Q; const w = Math.max(2, Math.round(r.width * d)), h = Math.max(2, Math.round(r.height * d)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; return true; } return false; };
const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
W.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mouse.tx = e.clientX / innerWidth * 2 - 1; mouse.ty = e.clientY / innerHeight * 2 - 1; } }, { passive: true });

/* ── WebGL helper ────────────────────────────────────────────────────── */
const gl2d = (cv, frag) => {
  const gl = cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' }); if (!gl) return null; gl.getExtension('OES_standard_derivatives');
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(o)); return null; } return o; };
  const v = sh(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'), f = sh(gl.FRAGMENT_SHADER, frag); if (!v || !f) return null;
  const p = gl.createProgram(); gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
  gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, 'a'); const al = gl.getAttribLocation(p, 'a'); gl.enableVertexAttribArray(al); gl.vertexAttribPointer(al, 2, gl.FLOAT, false, 0, 0);
  const c = {}; return { gl, u: n => n in c ? c[n] : (c[n] = gl.getUniformLocation(p, n)) };
};
/* thousands of dots drawn by the graphics card, under the 2D canvas with routes */
const dots = (cv, vs, fs, data, size, at) => {
  const k = D.createElement('canvas'); k.className = 'dots'; k.setAttribute('aria-hidden', 'true'); const gl = k.getContext('webgl', { antialias: false }); if (!gl) return null;
  const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(o)); return null; } gl.attachShader(p, o); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null; gl.useProgram(p); cv.before(k);
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); let n = 0, o = 0; const load = d => { gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW); n = d.length / size; }; load(data);
  for (const [name, len] of at) { const l = gl.getAttribLocation(p, name); if (l >= 0) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, len, gl.FLOAT, false, size * 4, o * 4); } o += len; }
  gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); const c = {}, u = x => x in c ? c[x] : (c[x] = gl.getUniformLocation(p, x));
  return { gl, u, load, size: () => { if (k.width !== cv.width || k.height !== cv.height) { k.width = cv.width; k.height = cv.height; } gl.viewport(0, 0, k.width, k.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }, draw: () => gl.drawArrays(gl.POINTS, 0, n) };
};
const NOISE = `float pm(float x){return floor(mod((34.*x+1.)*x,289.)+.5);}
float h1(vec2 p){p=mod(floor(p+.5),289.);return fract(pm(pm(p.x)+p.y)/289.);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<3;i++){s+=a*ns(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s*1.07;}`;

/* ── living pictures: slow camera move, light running along the rails, water, liquid ── */
const SCENES = {
  home:      { vp: [.452, .752], fx: [.5, .845],  fy: [.62, 1],  water: [.12, .37, .745, .96], mode: 0, k: 1 },
  about:     { vp: [.555, .800], fx: [.62, .80],  fy: [.6, 1],   water: [0, .40, .81, 1],      mode: 0, k: 1, tw: 1 },
  products:  { vp: [.900, .400], fx: [.7, .74],   fy: [.7, 1],   water: [0, .28, .66, .84],    mode: 1, k: 1, tw: 1 },
  logistics: { vp: [.490, .850], fx: [.5, .30],   fy: [1, 1],    water: [.5, 1, .885, 1],      mode: 0, k: .8 },
  contacts:  { vp: [.60, .62],   fx: [.75, .80],  fy: [.7, 1],   water: [0, 0, 1, 1],          mode: 0, k: .5 },
  'inv-city':{ vp: [.62, .765],  fx: [.72, .84],  fy: [.6, 1],   water: [0, 0, 1, 1],          mode: 2, k: 1, tw: 1 },
  'inv-port':{ vp: [.35, .55],   fx: [.4, .4],    fy: [.5, .6],  water: [.0, .7, .62, .78],    mode: 2, k: .6, tw: 1 },
};
const CINE = `precision highp float;uniform sampler2D T;uniform vec2 R,F,V,M;uniform vec4 Q;uniform float t,A,S,K,I,W;
${NOISE}
void main(){
 vec2 s=gl_FragCoord.xy/R;s.y=1.-s.y;float ra=R.x/R.y;vec2 c=ra>A?vec2(1.,A/ra):vec2(ra/A,1.);c*=.975;
 vec2 uv=F*(1.-c)+s*c;vec2 as=vec2(A,1.);
 float d=smoothstep(.02,.85,length((uv-V)*as));
 float z=.030*(.5-.5*cos(t*.16))+S*.16;uv=V+(uv-V)/(1.+z*d);uv+=M*vec2(.0065,.0035)*(d-.25);
 vec2 q=uv;
 float wa=smoothstep(Q.x-.02,Q.x+.05,uv.x)*(1.-smoothstep(Q.y-.05,Q.y+.03,uv.x))*smoothstep(Q.z,Q.z+.03,uv.y)*(1.-smoothstep(Q.w-.03,Q.w+.01,uv.y));
 if(wa>.004&&Q.y>Q.x){float dy=(uv.y-Q.z)+.02;float rp=ns(vec2(uv.x*26.,uv.y*170./(1.+dy*4.)-t*1.3))-.5;q+=wa*vec2(rp*.0055,rp*.0035)*(1.+dy*6.);}
 vec3 o=texture2D(T,q).rgb;float lum=dot(o,vec3(.3,.59,.11));
 vec2 v=(uv-V)*as;float r=length(v),an=atan(v.y,v.x);
 if(I<.5){
  float m=smoothstep(.10,.40,o.r-o.g)*smoothstep(.42,.85,o.r)*smoothstep(V.y-.012,V.y+.02,uv.y);
  if(m>.004){float sp=log(r+.015);float n=ns(vec2(an*34.,sp*2.6-t*1.9));float n2=ns(vec2(an*90.,sp*5.-t*3.4));
  float pl=pow(n,5.)*3.2+pow(n2,7.)*3.;
  o+=m*pl*vec3(1.,.36,.28)*K*1.1;o*=1.-m*.10*K;}
 }else if(I<1.5){
  float sa=max(o.r,max(o.g,o.b))-min(o.r,min(o.g,o.b));
  float lq=smoothstep(.40,.50,uv.y)*smoothstep(-.02,.10,uv.y-.92+uv.x*.62);
  if(lq>.004){vec2 dir=normalize(vec2(-.86,.50)+vec2(.55*(uv.x-.6),.4*(1.-uv.y)));
  vec2 wv=vec2(fb(uv*vec2(9.,13.)-dir*t*.34),fb(uv*vec2(9.,13.)+7.3-dir*t*.34))-.47;
  vec3 a=texture2D(T,q+lq*wv*.030).rgb;o=mix(o,a,lq);
  float g=ns((uv-dir*t*.055)*vec2(30.,44.)+wv*3.);float L=dot(o,vec3(.3,.59,.11));
  o+=lq*pow(g,5.)*(o*1.7+vec3(.05))*smoothstep(.05,.5,L+sa*.4);}
 }else{
  float m=smoothstep(.10,.42,o.r-o.b)*smoothstep(.25,.8,o.r);
  if(m>.004){float n=ns(vec2(uv.x*5.-t*.55,uv.y*22.));float n2=ns(vec2(uv.x*17.-t*1.1,uv.y*60.));
  o+=m*(pow(n,4.)*1.1+pow(n2,6.)*1.6)*vec3(1.,.78,.42)*K;}
 }
 float br=smoothstep(.72,.98,lum)*W;
 if(br>.004)o*=1.+br*.34*(ns(uv*vec2(38.,22.)+vec2(t*.9,-t*.7))*2.-1.)*K;
 o+=(h1(gl_FragCoord.xy+fract(t)*61.)-.5)*.018;
 gl_FragColor=vec4(o,1.);}`;
W.RONA_IMG = W.RONA_IMG || {};
const texture = name => new Promise((ok, no) => {
  const im = new Image(); im.onload = () => ok(im); im.onerror = no;
  if (!FILE) { im.src = BASE + 'img/' + name + '.webp'; return; }
  const s = D.createElement('script'); s.src = BASE + 'preview/' + name + '.js'; s.onload = () => { im.src = W.RONA_IMG[name]; }; s.onerror = no; D.head.append(s);
});
$$('[data-cine]').forEach(async box => {
  const name = box.dataset.cine, sc = SCENES[name]; if (!sc) return;
  const img = $('img', box); const place = () => { const i = phone.matches ? 1 : 0; img.style.objectPosition = sc.fx[i] * 100 + '% ' + sc.fy[i] * 100 + '%'; }; place(); phone.addEventListener('change', place);
  if (calm) return;
  let im; try { im = await texture(name); } catch { return; }
  const cv = D.createElement('canvas'); const g = gl2d(cv, CINE); if (!g) return; const { gl, u } = g;
  try {
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [a, b] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
  } catch { return; }
  box.append(cv); let sm = 0, first = true;
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); cv.remove(); });
  animate(box, t => {
    if (fit(cv, 1.25)) gl.viewport(0, 0, cv.width, cv.height);
    const i = phone.matches ? 1 : 0, r = box.getBoundingClientRect(); sm = mix(sm, clamp(-r.top / Math.max(1, r.height)), .12);
    mouse.x = mix(mouse.x, mouse.tx, .035); mouse.y = mix(mouse.y, mouse.ty, .035);
    gl.uniform2f(u('R'), cv.width, cv.height); gl.uniform2f(u('F'), sc.fx[i], sc.fy[i]); gl.uniform2f(u('V'), ...sc.vp); gl.uniform2f(u('M'), mouse.x, mouse.y);
    gl.uniform4f(u('Q'), ...sc.water); gl.uniform1f(u('t'), t % 1000); gl.uniform1f(u('A'), im.width / im.height); gl.uniform1f(u('S'), sm); gl.uniform1f(u('K'), sc.k); gl.uniform1f(u('I'), sc.mode); gl.uniform1f(u('W'), sc.tw || 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3); if (first) { first = false; cv.classList.add('in'); }
  });
});

/* ── gold relief in the headers of RONA Investments ───────────────────── */
const RELIEF = `#extension GL_OES_standard_derivatives : enable
precision highp float;uniform vec2 R,M;uniform float t,s,Z;
${NOISE}
void main(){vec2 u=gl_FragCoord.xy/R;vec2 p=gl_FragCoord.xy/R.y*1.25+vec2(s*7.3,s*3.1)+M*.05;
 vec2 q=vec2(fb(p*.9+t*.022),fb(p*.9+4.1-t*.017));float f=fb(p*.85+q*1.15),h=f*20.;float w=max(fwidth(h),1e-4);
 float i=floor(h),l=1.-smoothstep(Z*.45,Z*.45+1.1,abs(fract(h)-.5)/w);float mj=step(mod(i,4.),.5);
 float g=pow(ns(vec2(p.x*1.7+p.y*.8+i*3.7-t*.32,i*1.3)),4.)*2.6;
 vec3 gold=mix(vec3(.66,.49,.22),vec3(.96,.78,.45),clamp(g,0.,1.));
 float k=mix(.10,1.,smoothstep(.30,.72,u.x));vec3 o=mix(vec3(.031,.078,.141),vec3(.085,.175,.30),smoothstep(.25,.75,f)*smoothstep(.2,1.,u.x));
 o+=gold*l*min(1.,.20+.30*mj+g*.8)*k;o*=mix(.72,1.,smoothstep(0.,.22,u.y));
 o+=(h1(gl_FragCoord.xy)-.5)*.012;gl_FragColor=vec4(o,1.);}`;
$$('.waves').forEach(box => {
  const cv = D.createElement('canvas'), g = gl2d(cv, RELIEF); if (!g) return; const { gl, u } = g, seed = [...location.pathname].reduce((a, x) => (a * 31 + x.charCodeAt(0)) % 97, 7) / 9;
  box.append(cv); box.classList.add('live');
  animate(box, t => {
    if (fit(cv, 1.5)) gl.viewport(0, 0, cv.width, cv.height); mouse.x = mix(mouse.x, mouse.tx, .035); mouse.y = mix(mouse.y, mouse.ty, .035);
    gl.uniform2f(u('R'), cv.width, cv.height); gl.uniform2f(u('M'), mouse.x, -mouse.y); gl.uniform1f(u('t'), t % 5000); gl.uniform1f(u('s'), seed); gl.uniform1f(u('Z'), cv.width / box.clientWidth); gl.drawArrays(gl.TRIANGLES, 0, 3);
  });
});

/* ── seven liquids ───────────────────────────────────────────────────── */
const LIQ = `precision highp float;uniform vec2 R;uniform float t,B[8],Z,X,H[7];uniform vec3 C[7],E[7];
${NOISE}
vec2 vo(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.,id=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y);vec2 o=vec2(h1(i+g),h1(i+g+31.7));float d=length(g+o-f);if(d<a){b=a;a=d;id=h1(i+g+7.7);}else if(d<b)b=d;}return vec2(b-a,id);}
float hf(vec2 p,float k){vec2 q=vec2(fb(p+vec2(0.,t*.11)),fb(p+vec2(5.2,1.3-t*.09)));return fb(p*vec2(1.,.62)+q*k+vec2(t*.05,t*.07));}
void main(){vec2 s=gl_FragCoord.xy/R;s.y=1.-s.y;float a=X>.5?s.x:s.y;int k=0;float lo=0.,hi=1.;vec3 c0=C[0],c1=E[0];float hv=H[0];
 for(int i=0;i<7;i++){if(a>=B[i]&&a<B[i+1]){k=i;lo=B[i];hi=B[i+1];c0=C[i];c1=E[i];hv=H[i];}}
 float m=X>.5?R.y:R.x;vec2 p=gl_FragCoord.xy/m*(X>.5?3.1:2.2);p+=float(k)*13.7;vec3 o;
 if(k==5){vec2 v=vo(p*7.5+vec2(0.,t*.05));float e=smoothstep(.0,.16,v.x);float su=smoothstep(.50,.56,fb(p*.9+3.)+ (v.y-.5)*.22);vec3 b=mix(vec3(.055,.055,.062),vec3(.94,.74,.10),su);o=b*(.35+.65*v.y)*(.25+.75*e)+pow(v.y,9.)*.35*e;}
 else{float w=k==0||k==6?2.6:1.7;float e=.012;float f=hf(p,w);vec2 n=vec2(hf(p+vec2(e,0.),w)-f,hf(p+vec2(0.,e),w)-f)/e;vec3 N=normalize(vec3(-n*.62,1.));
  vec3 L=normalize(vec3(-.5,.75,.62));float df=clamp(dot(N,L),0.,1.);float sp=pow(clamp(dot(reflect(-L,N),vec3(0.,0.,1.)),0.,1.),k==2?8.:26.);float fr=pow(1.-N.z,1.6);
  o=mix(c0,c1,smoothstep(.22,.78,f)*.75+df*.25);o*=.55+.65*df;o+=sp*(k==0||k==6?.55:.75)*mix(vec3(1.),c1,.35);o+=fr*c1*.35;
  if(k==2){o=mix(o,vec3(.80,.90,.97),.18*fb(p*2.+t*.1));}}
 float ed=min(a-lo,hi-a)*(X>.5?R.x:R.y)/Z;o*=.72+.28*smoothstep(0.,26.,ed);
 float gr=X>.5?s.y:clamp((s.y-lo)/(hi-lo),0.,1.);o*=mix(.98,.44,smoothstep(.30,1.,gr));o*=mix(.62,1.,hv);
 gl_FragColor=vec4(o,1.);}`;
$$('[data-liquid]').forEach(box => {
  const items = $$('.liq-i', box), cv = $('canvas', box); let cur = -1;
  const set = i => { if (i === cur) return; cur = i; items.forEach((x, k) => { x.classList.toggle('on', k === i); $('button', x).setAttribute('aria-expanded', k === i); }); box.classList.toggle('has', i >= 0); };
  items.forEach((x, i) => { const b = $('button', x); b.addEventListener('click', () => set(phone.matches && cur === i ? -1 : i)); x.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && !phone.matches) set(i); }); b.addEventListener('focus', () => { if (!phone.matches && b.matches(':focus-visible')) set(i); }); });
  set(+box.dataset.liquid || 0);
  const g = gl2d(cv, LIQ); if (!g) return; const { gl, u } = g, hv = items.map((_, i) => i === cur ? 1 : 0);
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  gl.uniform3fv(u('C[0]'), items.flatMap(x => hex(x.dataset.a))); gl.uniform3fv(u('E[0]'), items.flatMap(x => hex(x.dataset.b)));
  let first = true;
  animate(box, t => {
    if (fit(cv, 1.4, .5)) gl.viewport(0, 0, cv.width, cv.height);
    const r = cv.getBoundingClientRect(), X = !phone.matches, b = items.map(x => { const q = x.getBoundingClientRect(); return X ? (q.left - r.left) / r.width : (q.top - r.top) / r.height; }); b[0] = -.01; b.push(1.01);
    hv.forEach((v, i) => { hv[i] = calm ? 1 : mix(v, i === cur || cur < 0 ? 1 : 0, .08); });
    gl.uniform1fv(u('B[0]'), b); gl.uniform1fv(u('H[0]'), hv); gl.uniform1f(u('X'), X ? 1 : 0); gl.uniform1f(u('Z'), cv.width / r.width); gl.uniform2f(u('R'), cv.width, cv.height); gl.uniform1f(u('t'), t % 2000);
    gl.drawArrays(gl.TRIANGLES, 0, 3); if (first) { first = false; cv.classList.add('in'); }
  });
});

/* ── geography data ──────────────────────────────────────────────────── */
const unpack = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Int16Array(u.buffer); };
const PL = { yeysk: [38.27, 46.71], rostov: [39.72, 47.23], kavkaz: [36.67, 45.34], by: [28, 53.5], ru: [52, 57.6], md: [28.6, 47.1], ge: [43.6, 42.1], am: [44.9, 40.2], az: [48.0, 40.4], kz: [67, 48.4], uz: [63.6, 41.9], kg: [74.6, 41.5], tj: [71, 38.7], tm: [59.2, 39.3], black: [34.2, 43.2], azov: [36.7, 46.25], caspian: [50.6, 42.2] };
const ID = { by: 1, ru: 2, md: 3, ge: 4, am: 5, az: 6, kz: 7, uz: 8, kg: 9, tj: 10, tm: 11 };
const ROUTES = [['yeysk', 'by'], ['rostov', 'md'], ['rostov', 'ge'], ['ge', 'am'], ['rostov', 'az'], ['rostov', 'kz'], ['kz', 'kg'], ['rostov', 'uz'], ['uz', 'tj'], ['rostov', 'tm']];
const SEA = [['yeysk', 'azov'], ['kavkaz', 'black'], ['rostov', 'azov'], ['azov', 'kavkaz'], ['az', 'caspian'], ['tm', 'caspian'], ['kz', 'caspian']];

/* ── globe ───────────────────────────────────────────────────────────── */
$$('[data-globe]').forEach(cv => {
  const c = cv.getContext('2d'), raw = unpack(W.RONA_GEO.globe), rad = Math.PI / 180, P = [];
  const vec = (lo, la) => [Math.cos(la * rad) * Math.sin(lo * rad), Math.sin(la * rad), Math.cos(la * rad) * Math.cos(lo * rad)];
  for (let i = 0; i < raw.length; i += 3) P.push([...vec(raw[i] / 100, raw[i + 1] / 100), raw[i + 2]]);
  const G = dots(cv, 'attribute vec4 a;uniform vec4 Y;uniform vec3 C;uniform vec2 R;varying vec4 v;void main(){float x=a.x*Y.y-a.z*Y.x,z=a.x*Y.x+a.z*Y.y;float q=a.y*Y.z+z*Y.w;vec2 p=vec2(C.x+x*C.z,C.y-(a.y*Y.w-z*Y.z)*C.z);float s=C.z/330.;float r=(a.w>.5?1.95:1.35)*s*(.55+q*.6);float al=.16+q*.62;v=a.w>.5?vec4(1.,(120.-q*40.)/255.,(100.-q*40.)/255.,al+.15):vec4(.70,.745,.815,al*.72);gl_Position=vec4(p.x/R.x*2.-1.,1.-p.y/R.y*2.,q<.02?3.:0.,1.);gl_PointSize=r*2.2;}', 'precision mediump float;varying vec4 v;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(v.rgb,v.a*(1.-smoothstep(.36,.5,d)));}', P.flat(), 4, [['a', 4]]);
  const arcs = ROUTES.map(([a, b], i) => { const A = vec(...PL[a]), B = vec(...PL[b]), w = Math.acos(clamp(A[0] * B[0] + A[1] * B[1] + A[2] * B[2], -1, 1)), pts = []; for (let k = 0; k <= 40; k++) { const s = k / 40, p = Math.sin((1 - s) * w) / Math.sin(w), q = Math.sin(s * w) / Math.sin(w), h = 1 + Math.sin(s * Math.PI) * w * .28; pts.push([0, 1, 2].map(j => (A[j] * p + B[j] * q) * h)); } return { pts, o: i * .37 }; });
  let yaw = -40, vy = 0, drag = null, seen = 0; const target = 52, pitch = 30 * rad;
  cv.addEventListener('pointerdown', e => { drag = e.clientX; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (drag !== null) { const dx = e.clientX - drag; drag = e.clientX; vy = -dx * .28; yaw += vy; } });
  const up = () => { drag = null; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  let last = 0;
  animate(cv, t => {
    fit(cv, 1.5); const w = cv.width, h = cv.height, cx = w / 2, cy = h / 2, S = Math.min(w, h) * .455, dt = Math.min(.05, t - last || .016); last = t;
    seen += dt; if (drag === null) { vy *= .95; yaw += vy; const goal = target + Math.sin(t * .22) * 13; yaw += (((goal - yaw + 540) % 360) - 180) * (calm ? 1 : Math.min(1, dt * 1.15)); }
    const sy = Math.sin(yaw * rad), cyw = Math.cos(yaw * rad), sp = Math.sin(pitch), cp = Math.cos(pitch);
    const pr = v => { const x = v[0] * cyw - v[2] * sy, z = v[0] * sy + v[2] * cyw; return [cx + x * S, cy - (v[1] * cp - z * sp) * S, v[1] * sp + z * cp]; };
    c.clearRect(0, 0, w, h);
    let g; if (!G) { g = c.createRadialGradient(cx - S * .3, cy - S * .35, S * .1, cx, cy, S * 1.02); g.addColorStop(0, '#2a313c'); g.addColorStop(.6, '#161b22'); g.addColorStop(1, '#0c0f14'); c.fillStyle = g; c.beginPath(); c.arc(cx, cy, S, 0, 7); c.fill(); }
    g = c.createRadialGradient(cx, cy, S * .985, cx, cy, S * 1.10); g.addColorStop(0, 'rgba(255,70,50,.42)'); g.addColorStop(.3, 'rgba(225,6,0,.13)'); g.addColorStop(1, 'rgba(225,6,0,0)'); c.fillStyle = g; c.beginPath(); c.arc(cx, cy, S * 1.1, 0, 7); c.arc(cx, cy, S * .985, 0, 7, true); c.fill();
    const sz = S / 330;
    if (G) { G.size(); G.gl.uniform4f(G.u('Y'), sy, cyw, sp, cp); G.gl.uniform3f(G.u('C'), cx, cy, S); G.gl.uniform2f(G.u('R'), w, h); G.draw(); }
    else for (const v of P) { const q = pr(v); if (q[2] < .02) continue; const a = .16 + q[2] * .62, r = (v[3] ? 1.75 : 1.2) * sz * (.55 + q[2] * .6); c.fillStyle = v[3] ? `rgba(255,${120 - q[2] * 40 | 0},${100 - q[2] * 40 | 0},${a + .15})` : `rgba(178,190,208,${a * .72})`; c.fillRect(q[0] - r, q[1] - r, r * 2, r * 2); }
    c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    const grow = calm ? 1 : clamp((seen - 1) / 2.2);
    for (const a of arcs) { const n = Math.floor(40 * ease(grow)); let prev = null; const head = ((t * .32 + a.o) % 1.35) * 40;
      for (let k = 0; k <= n; k++) { const q = pr(a.pts[k]); if (prev && q[2] > -.05) { const gl = Math.max(0, 1 - Math.abs(k - head) / 6); c.strokeStyle = `rgba(255,${60 + gl * 150 | 0},${44 + gl * 130 | 0},${.5 + gl * .5})`; c.lineWidth = (1.3 + gl * 2.3) * sz; c.beginPath(); c.moveTo(prev[0], prev[1]); c.lineTo(q[0], q[1]); c.stroke(); } prev = q; } }
    for (const k of ['yeysk', 'rostov', 'kavkaz']) { const q = pr(vec(...PL[k])); if (q[2] < 0) continue; const f = (t * .6 + PL[k][0]) % 1; c.strokeStyle = `rgba(255,90,70,${(1 - f) * .8})`; c.lineWidth = 1.4 * sz; c.beginPath(); c.arc(q[0], q[1], (3 + f * 20) * sz, 0, 7); c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.arc(q[0], q[1], 2.5 * sz, 0, 7); c.fill(); }
    c.globalCompositeOperation = 'source-over';
  });
});

/* ── relief map ──────────────────────────────────────────────────────── */
$$('[data-map]').forEach(box => {
  const cv = $('canvas', box), c = cv.getContext('2d'), raw = unpack(W.RONA_GEO.map), gold = box.dataset.map === 'gold', rad = Math.PI / 180;
  const f1 = 41 * rad, f2 = 59 * rad, l0 = (gold ? 60 : 51) * rad, tn = x => Math.tan(Math.PI / 4 + x / 2), n = Math.log(Math.cos(f1) / Math.cos(f2)) / Math.log(tn(f2) / tn(f1)), Fc = Math.cos(f1) * Math.pow(tn(f1), n) / n, r0 = Fc / Math.pow(tn(48 * rad), n);
  const lcc = (lo, la) => { const r = Fc / Math.pow(tn(la * rad), n), a = n * (lo * rad - l0); return [r * Math.sin(a), r0 - r * Math.cos(a)]; };
  let S = 1, cx = 0, cy = 0, w = 0, h = 0, dp = 1, pts = null; const lift = new Float32Array(12); let hot = 0, auto = 0, pin = 0, sea = false;
  const pj = (lo, la, up = 0) => { const [x, y] = lcc(lo, la), p = 1 / (1 + y * .62); return [cx + x * S * p, cy - y * S * .80 * p - up * S * p, p]; };
  const labels = $$('[data-at]', box);
  const lay = () => {
    dp = cv.width / cv.getBoundingClientRect().width; w = cv.width; h = cv.height; const mob = phone.matches;
    if (gold) { S = mob ? h * 1.15 : Math.max(w * .9, h * 1.35); cx = w * (mob ? .60 : .5); cy = h * (mob ? .60 : .70); }
    else { S = mob ? w * 1.42 : Math.min(w * .92, h * 1.66); cx = w * (mob ? .45 : +box.dataset.x || .52); cy = h * (mob ? .52 : .53); }
    pts = []; for (let i = 0; i < raw.length; i += 3) { const id = raw[i + 2], q = pj(raw[i] / 100, raw[i + 1] / 100); if (q[0] > -20 && q[0] < w + 20 && q[1] > -20 && q[1] < h + 60) pts.push([q[0], q[1], q[2], id, (raw[i] * 7 + raw[i + 1] * 13) % 628 / 100]); }
    pts.sort((a, b) => a[1] - b[1]);
    labels.forEach(l => { const k = l.dataset.at, q = pj(...(gold && k === 'ru' ? [98, 57] : PL[k])), o = gold ? [0, k === 'kz' ? 30 : 0] : { am: [-24, 12], az: [38, -2], kg: [-12, 0] }[k] || [0, 0], m = phone.matches ? .7 : 1; l.style.left = q[0] / dp + o[0] * m + 'px'; l.style.top = cv.offsetTop + q[1] / dp + o[1] * m + 'px'; });
  };
  const G = dots(cv, 'attribute vec4 a;attribute vec2 b;uniform float L[12],t,U,S,I,Z,K;uniform vec2 R;uniform vec3 D,E,H;varying vec4 v;varying vec2 g;void main(){float id=b.x,l=0.;for(int i=0;i<12;i++)if(abs(float(i)-id)<.5)l=L[i];float e=clamp(I*1.5-a.x/R.x*1.6,0.,1.),on=step(.5,id);if(on<.5)l=0.;float w=sin(t*1.3+a.x/S*22.+a.y/S*14.)*.5+.5;float up=(on*(5.+w*2.)+l*(15.+sin(b.y+t*2.2)*5.))*U*a.z*e,r=(on>.5?1.55:1.15)*U*a.z;vec2 p=a.xy;if(K>.5){p.y-=up*.5;gl_PointSize=max(up,1.);g=vec2(r*.5/max(up,1.),1.);v=l>.05?vec4(H,.10+l*.30):vec4(E,.10*on);v.a*=e;}else{p.y-=up;gl_PointSize=r*2.3;g=vec2(0.);v=l>.05?vec4(H,(.5+l*.5)*e):on>.5?vec4(E,(Z>.5?.26:.38+w*.34)*e):vec4(D,.24*e);}gl_Position=vec4(p.x/R.x*2.-1.,1.-p.y/R.y*2.,v.a<.004?3.:0.,1.);}', 'precision mediump float;varying vec4 v;varying vec2 g;void main(){vec2 p=gl_PointCoord-.5;float a=g.y>.5?1.-step(max(g.x,.02),abs(p.x)):1.-smoothstep(.36,.5,length(p));if(a<.01)discard;gl_FragColor=vec4(v.rgb,v.a*a);}', [], 6, [['a', 4], ['b', 2]]);
  const arc = (a, b, s) => { const A = pj(...PL[a]), B = pj(...PL[b]), L = Math.hypot(A[0] - B[0], A[1] - B[1]); return [mix(A[0], B[0], s), mix(A[1], B[1], s) - Math.sin(s * Math.PI) * L * .26]; };
  labels.forEach(l => { const k = ID[l.dataset.at]; if (!k) return; l.addEventListener('pointerenter', () => { pin = k; }); l.addEventListener('pointerleave', () => { pin = 0; }); l.addEventListener('focus', () => { pin = k; }); l.addEventListener('blur', () => { pin = 0; }); });
  $$('[data-hot]').forEach(l => { const k = ID[l.dataset.hot]; l.addEventListener('pointerenter', () => { pin = k; }); l.addEventListener('pointerleave', () => { pin = 0; }); });
  $$('[data-mode]').forEach(b => b.addEventListener('click', () => { sea = b.dataset.mode === 'sea'; const host = b.closest('[data-modes]'); host.dataset.modes = b.dataset.mode; $$('[data-mode]', host).forEach(x => x.setAttribute('aria-pressed', x === b)); }));
  const order = gold ? [2, 7, 8, 10, 6, 1] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const col = gold ? { d: '196,164,104', s: '236,204,138', h: '255,232,180', l: [255, 206, 120] } : { d: '128,142,164', s: '196,206,221', h: '255,64,44', l: [255, 70, 48] };
  let seen = 0, last = 0;
  animate(box, t => {
    if (fit(cv, 1.5) || !pts) { lay(); if (G) G.load(pts.flatMap(p => [p[0], p[1], p[2], 0, p[3], p[4]])); } const dt = Math.min(.05, t - last || .016); last = t; seen += dt;
    auto = order[Math.floor(t / 2.4) % order.length]; hot = pin || (sea ? 0 : auto);
    for (let i = 1; i < 12; i++) lift[i] = mix(lift[i], i === hot ? 1 : 0, calm ? 1 : .09);
    labels.forEach(l => l.classList.toggle('hot', ID[l.dataset.at] === hot && !!hot));
    c.clearRect(0, 0, w, h); const intro = calm ? 9 : seen, u = dp * (phone.matches ? .72 : Math.max(.85, S / dp / 1500));
    if (G) { const { gl, u: q } = G, v3 = (k, s) => gl.uniform3f(q(k), ...s.split(',').map(x => x / 255)); G.size(); gl.uniform1fv(q('L[0]'), lift); gl.uniform1f(q('t'), t % 1000); gl.uniform1f(q('U'), u); gl.uniform1f(q('S'), S); gl.uniform1f(q('I'), intro); gl.uniform1f(q('Z'), sea ? 1 : 0); gl.uniform2f(q('R'), w, h); v3('D', col.d); v3('E', col.s); v3('H', col.h); gl.uniform1f(q('K'), 1); G.draw(); gl.uniform1f(q('K'), 0); G.draw(); }
    else for (const p of pts) {
      const id = p[3], e = clamp(intro * 1.5 - p[0] / w * 1.6); if (e <= 0) continue; const L = id ? lift[id] : 0, wv = Math.sin(t * 1.3 + p[0] / S * 22 + p[1] / S * 14) * .5 + .5;
      const up = ((id ? 5 + wv * 2 : 0) + L * (15 + Math.sin(p[4] + t * 2.2) * 5)) * u * p[2] * e, r = (id ? 1.45 : 1.05) * u * p[2];
      if (id) { c.fillStyle = L > .05 ? `rgba(${col.h},${.10 + L * .30})` : `rgba(${col.s},.10)`; c.fillRect(p[0] - r * .5, p[1] - up, r, up); }
      c.fillStyle = L > .05 ? `rgba(${col.h},${(.5 + L * .5) * e})` : id ? `rgba(${col.s},${(sea ? .26 : .38 + wv * .34) * e})` : `rgba(${col.d},${.24 * e})`; c.fillRect(p[0] - r, p[1] - up - r, r * 2, r * 2);
    }
    c.globalCompositeOperation = 'lighter'; c.lineCap = 'round'; const g = ease(clamp((intro - .9) / 2)), set = sea ? SEA : gold ? [['ru', 'by'], ['ru', 'kz'], ['kz', 'uz'], ['uz', 'tj'], ['ru', 'az'], ['by', 'az'], ['az', 'uz']] : ROUTES, [lr, lg, lb] = sea ? [120, 196, 255] : col.l;
    set.forEach(([a, b], i) => { let pv = null; const N = 46, head = ((t * .3 + i * .29) % 1.4) * N, on = hot && (ID[a] === hot || ID[b] === hot);
      for (let k = 0; k <= N * g; k++) { const q = arc(a, b, k / N); if (pv) { const s = Math.max(0, 1 - Math.abs(k - head) / 8); c.strokeStyle = `rgba(${lr},${lg + s * (240 - lg) | 0},${lb + s * (225 - lb) | 0},${(on ? .85 : .42) + s * .55})`; c.lineWidth = ((on ? 2.2 : 1.35) + s * 2.4) * u; c.beginPath(); c.moveTo(pv[0], pv[1]); c.lineTo(q[0], q[1]); c.stroke(); } pv = q; } });
    const nodes = gold ? ['ru', 'by', 'kz', 'uz', 'tj', 'az'] : sea ? ['black', 'azov', 'caspian', 'yeysk', 'rostov', 'kavkaz'] : ['yeysk', 'rostov', 'kavkaz'];
    nodes.forEach((k, i) => { const q = pj(...PL[k]), big = sea && i < 3, f = (t * .5 + i * .3) % 1; c.strokeStyle = `rgba(${lr},${lg + 40},${lb + 40},${(1 - f) * .75 * g})`; c.lineWidth = 1.4 * u; c.beginPath(); c.ellipse(q[0], q[1], (4 + f * (big ? 60 : 24)) * u, (4 + f * (big ? 60 : 24)) * .62 * u, 0, 0, 7); c.stroke(); if (!big) { c.fillStyle = `rgba(255,255,255,${g})`; c.beginPath(); c.arc(q[0], q[1], 2.6 * u, 0, 7); c.fill(); } });
    c.globalCompositeOperation = 'source-over';
  });
});

/* ── the red line: one route through the whole page ──────────────────── */
const route = $('[data-route]');
if (route) {
  const NS = 'http://www.w3.org/2000/svg', mk = c => { const p = D.createElementNS(NS, 'path'); p.setAttribute('class', c); route.append(p); return p; };
  const base = mk('r-base'), glow = mk('r-glow'), line = mk('r-line'), head = D.createElementNS(NS, 'circle'); head.setAttribute('r', 5); head.setAttribute('class', 'r-head'); route.append(head);
  let len = 0, ys = [], cur = 0; const nodes = $$('[data-node]');
  const lay = () => {
    const host = route.parentElement, H = host.offsetHeight, w = host.clientWidth, o = host.getBoundingClientRect().top; route.setAttribute('viewBox', `0 0 ${w} ${H}`); route.style.height = H + 'px';
    const mob = phone.matches, gx = mob ? 8 : Math.max(18, parseFloat(getComputedStyle(D.body).getPropertyValue('--gx')) || w * .025), Lx = gx, Rx = w - gx, r = mob ? 0 : 26; let x = Lx, y = 0, d = '';
    nodes.forEach((nd, i) => { const top = nd.getBoundingClientRect().top - o, side = mob ? Lx : nd.dataset.node === 'r' ? Rx : Lx; if (!i) { x = side; y = top; d = `M${x} ${y}`; return; } if (side === x) { d += `V${top}`; } else { const s = Math.sign(side - x); d += `V${top - r}Q${x} ${top} ${x + s * r} ${top}H${side - s * r}Q${side} ${top} ${side} ${top + r}`; } x = side; y = top; });
    const end = $('[data-route-end]'); if (end) { const e = end.getBoundingClientRect(), ey = e.top - o + e.height / 2, ex = mob ? e.left - 2 : (x === Lx ? e.left : e.right); d += mob ? `V${ey}H${ex}` : `V${ey - r}Q${x} ${ey} ${x + Math.sign(ex - x) * r} ${ey}H${ex}`; }
    base.setAttribute('d', d); line.setAttribute('d', d); glow.setAttribute('d', d); len = line.getTotalLength(); line.style.strokeDasharray = glow.style.strokeDasharray = len; ys = []; for (let i = 0; i <= 400; i++) ys.push(line.getPointAtLength(len * i / 400).y); go(true);
  };
  const want = () => { const o = route.parentElement.getBoundingClientRect().top, y = -o + innerHeight * .62, end = D.documentElement.scrollHeight - innerHeight - W.scrollY < 4; if (end) return len; let i = 0; while (i < 400 && ys[i + 1] <= y) i++; const a = ys[i], b = ys[i + 1] ?? a; return len * (i + (b > a ? clamp((y - a) / (b - a)) : 0)) / 400; };
  const paint = () => { line.style.strokeDashoffset = glow.style.strokeDashoffset = len - cur; const p = line.getPointAtLength(cur); head.setAttribute('cx', p.x); head.setAttribute('cy', p.y); const e = $('[data-route-end]'); if (e) e.classList.toggle('lit', cur > len - 3); };
  let run = 0; const go = now => { if (!len) return; const w = want(); if (now || calm) { cur = w; paint(); return; } if (run) return; const st = () => { const k = want(); cur = mix(cur, k, .12); if (Math.abs(k - cur) < .6) { cur = k; run = 0; paint(); return; } paint(); run = requestAnimationFrame(st); }; run = requestAnimationFrame(st); };
  W.addEventListener('scroll', () => go(), { passive: true }); new ResizeObserver(lay).observe(route.parentElement); lay();
}

/* ── scroll-driven pieces ────────────────────────────────────────────── */
R.classList.add('js');
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -10% 0px', threshold: .06 });
$$('.rv,.ln').forEach(e => io.observe(e));
$$('[data-words]').forEach(p => { p.setAttribute('aria-label', p.textContent.trim()); const words = p.textContent.trim().split(' '); p.innerHTML = words.map(x => `<span aria-hidden="true">${x}</span>`).join(' '); });
const words = $$('[data-words]'), pins = $$('[data-pin]'), par = $$('[data-par]'), hdr = $('.hd');
const onScroll = () => {
  const vh = innerHeight;
  words.forEach(p => { const r = p.getBoundingClientRect(), k = clamp((vh * .86 - r.top) / (r.height + vh * .42)), s = p.children; for (let i = 0; i < s.length; i++) s[i].style.opacity = calm ? 1 : mix(.16, 1, clamp(k * (s.length + 6) - i, 0, 6) / 6); });
  pins.forEach(p => { const r = p.getBoundingClientRect(), k = clamp(-r.top / Math.max(1, r.height - vh)); p.style.setProperty('--p', k.toFixed(4)); const it = $$('[data-step]', p), a = Math.min(it.length - 1, Math.floor(k * it.length * .999)); it.forEach((x, i) => { x.classList.toggle('on', calm || i <= a); x.classList.toggle('cur', i === a); }); });
  if (!calm) par.forEach(p => { const r = p.parentElement.getBoundingClientRect(); p.style.transform = `translate3d(0,${((r.top + r.height / 2 - vh / 2) * +p.dataset.par).toFixed(1)}px,0)`; });
  if (hdr) { hdr.classList.toggle('sm', W.scrollY > 30); let tone = 'light'; const y = hdr.offsetTop + 44; for (const s of $$('[data-tone]')) { const r = s.getBoundingClientRect(); if (r.top <= y && r.bottom > y) tone = s.dataset.tone; } hdr.dataset.on = tone; }
};
W.addEventListener('scroll', onScroll, { passive: true }); W.addEventListener('resize', onScroll); onScroll();
$$('[data-count]').forEach(e => { const n = +e.dataset.count, from = n > 1000 ? n - 25 : 0; if (calm) return; const o = new IntersectionObserver(x => { if (!x[0].isIntersecting) return; o.disconnect(); const t0 = performance.now(); const f = t => { const k = clamp((t - t0) / 1300); e.firstChild.data = Math.round(mix(from, n, 1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); }, { threshold: .4 }); o.observe(e); });

/* ── menu, tabs, copy, dialogs ───────────────────────────────────────── */
const mb = $('.mb'); if (mb) { const set = o => { R.classList.toggle('menu', o); mb.setAttribute('aria-expanded', o); }; mb.addEventListener('click', () => set(!R.classList.contains('menu'))); $$('.nav a').forEach(a => a.addEventListener('click', () => set(false))); D.addEventListener('keydown', e => { if (e.key === 'Escape') set(false); }); }
$$('[data-tabs]').forEach(b => { const t = $$('[role=tab]', b), pn = $$('[role=tabpanel]', b); const set = i => { t.forEach((x, k) => { x.setAttribute('aria-selected', k === i); x.tabIndex = k === i ? 0 : -1; }); pn.forEach((x, k) => { x.hidden = k !== i; }); }; t.forEach((x, i) => { x.addEventListener('click', () => set(i)); x.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); const k = (i + d + t.length) % t.length; set(k); t[k].focus(); } }); if (b.dataset.tabs === 'hover') x.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') set(i); }); }); set(0); });
const toast = m => { let e = $('.toast'); if (!e) { e = D.createElement('div'); e.className = 'toast'; e.setAttribute('role', 'status'); D.body.append(e); } e.textContent = m; e.classList.add('in'); clearTimeout(e.t); e.t = setTimeout(() => e.classList.remove('in'), 2000); };
$$('[data-copy]').forEach(b => b.addEventListener('click', async () => { const v = b.dataset.copy; try { await navigator.clipboard.writeText(v); } catch { const a = D.createElement('textarea'); a.value = v; D.body.append(a); a.select(); D.execCommand('copy'); a.remove(); } toast(T('Скопировано: ', 'Copied: ') + v); }));
$$('[data-mail]').forEach(a => { const m = a.dataset.mail.split('|').join('@'); a.href = 'mailto:' + m; const s = $('[data-mail-text]', a); (s || a).textContent = m; });
const open = id => { const d = D.getElementById(id); if (d && !d.open) { d.showModal(); R.classList.add('lock'); } };
$$('[data-open]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); R.classList.remove('menu'); open(b.dataset.open); }));
$$('dialog').forEach(d => { d.addEventListener('close', () => { R.classList.remove('lock'); const f = $('form', d); if (f && d.classList.contains('done')) { f.reset(); d.classList.remove('done'); $('.st', d).textContent = ''; } }); d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); }); });
if (location.hash === '#request') open('request');

/* Public-only login window. Reuse the pre-v2 canonical authentication runtime
   unchanged; no client-side role selection or credential storage. */
{
  const links = $$('a[href="/portal/login"]');
  if (links.length) {
    const labels = {
      ru: ['Личный кабинет','Логин','Пароль','Войти','Закрыть','Сервис входа временно недоступен. Повторите попытку.','Вход недоступен в предварительном просмотре.'],
      en: ['Personal account','Username','Password','Sign in','Close','Sign-in is temporarily unavailable. Please try again.','Sign-in is disabled in this preview.'],
      zh: ['个人账户','用户名','密码','登录','关闭','登录服务暂不可用，请重试。','预览模式下无法登录。'],
      ar: ['الحساب الشخصي','اسم المستخدم','كلمة المرور','تسجيل الدخول','إغلاق','خدمة تسجيل الدخول غير متاحة مؤقتًا. يرجى المحاولة مرة أخرى.','تسجيل الدخول غير متاح في المعاينة.']
    }[R.lang.slice(0, 2)] || ['Personal account','Username','Password','Sign in','Close','Sign-in is temporarily unavailable. Please try again.','Sign-in is disabled in this preview.'];
    const [title, userLabel, passwordLabel, submitLabel, closeLabel, unavailable, preview] = labels;
    const modal = D.createElement('dialog');
    modal.id = 'rona-v2-portal-login';
    modal.className = 'rona-v2-portal-login';
    modal.setAttribute('aria-labelledby', 'rona-v2-portal-title');
    modal.innerHTML = `<button class="x" type="button" aria-label="${closeLabel}"></button><h2 id="rona-v2-portal-title">${title}</h2><form method="post" action="/portal/auth/login"><div class="fg"><label class="fu" for="rona-v2-login-user">${userLabel}<input id="rona-v2-login-user" name="login" type="text" autocomplete="username" required></label><label class="fu" for="rona-v2-login-password">${passwordLabel}<input id="rona-v2-login-password" name="password" type="password" autocomplete="current-password" required></label></div><button class="btn" type="submit" disabled>${submitLabel}</button><p class="rona-v2-login-unavailable" role="status" hidden></p></form>`;
    D.body.append(modal);
    const form = $('form', modal), user = $('input[name="login"]', modal), password = $('input[name="password"]', modal), submit = $('button[type="submit"]', modal), error = $('.rona-v2-login-unavailable', modal);
    let opener, authReady = false;
    const fail = message => { error.textContent = message; error.hidden = false; submit.disabled = true; };
    // Default navigation is never allowed to submit credentials; the unchanged
    // canonical runtime handles submit in capture phase once loaded.
    form.addEventListener('submit', e => { e.preventDefault(); if (!authReady) fail(PREVIEW ? preview : unavailable); });
    links.forEach(a => { a.setAttribute('aria-haspopup', 'dialog'); a.addEventListener('click', e => {
      e.preventDefault(); opener = a; R.classList.remove('menu'); mb?.setAttribute('aria-expanded', 'false');
      if (!modal.open) { modal.showModal(); R.classList.add('lock'); user.focus(); }
    }); });
    modal.addEventListener('click', e => { if (e.target === modal || e.target.closest('.x')) modal.close(); });
    modal.addEventListener('close', () => { password.value = ''; R.classList.remove('lock'); opener?.focus(); });
    if (PREVIEW) fail(preview);
    else {
      const auth = D.createElement('script');
      auth.src = '/assets/g82/portal-home-inline-auth-v2.js?v=20260920-security-no-auto-resume-v1';
      auth.addEventListener('load', () => {
        authReady = W.__RONA_G82_HOME_INLINE_AUTH_V2__ === true && (modal.dataset.ronaInlineAuth === 'g82-v2' || form.dataset.ronaInlineAuth === 'g82-v2');
        if (authReady) { error.hidden = true; submit.disabled = false; } else fail(unavailable);
      });
      auth.addEventListener('error', () => fail(unavailable));
      D.head.append(auth);
    }
  }
}


/* ── forms: same fields and same endpoints as the current site ───────── */
const wire = (id, check, send, msg) => {
  const d = D.getElementById(id); if (!d) return; const f = $('form', d), st = $('.st', d), b = $('[type=submit]', f), label = b.textContent;
  f.addEventListener('submit', async e => {
    e.preventDefault(); if (b.disabled) return; st.className = 'st'; st.textContent = '';
    if (!f.checkValidity()) { f.reportValidity(); st.textContent = msg.req; st.classList.add('er'); return; }
    const bad = check(f); if (bad) { st.textContent = bad; st.classList.add('er'); return; }
    b.disabled = true; b.textContent = msg.go;
    try {
      if (PREVIEW) await new Promise(r => setTimeout(r, 700));
      else { const r = await send(f); if (!r.ok) throw new Error('HTTP ' + r.status); const j = await r.json().catch(() => ({})); if (!j || j.success !== true || (j.duplicate !== true && !j.submission_id)) throw new Error('delivery-not-confirmed'); }
      d.classList.add('done'); const n = $('.demo', d); if (n) n.hidden = !PREVIEW; $('.ok button', d)?.focus();
    } catch { st.textContent = msg.fail; st.classList.add('er'); }
    finally { b.disabled = false; b.textContent = label; }
  });
};
wire('request', f => { const p = f.elements[T('Телефон', 'Phone')].value.trim(), m = f.elements['E-mail'].value.trim(); return p || m ? '' : T('Укажите телефон или e-mail для связи.', 'Please provide a phone number or email address.'); }, f => {
  const p = Object.fromEntries(new FormData(f).entries()), mail = (p['E-mail'] || '').trim();
  p._subject = T(`Новая заявка с сайта RONA Trade — ${p['Компания'] || 'новый клиент'}`, `New request from the RONA Trade website — ${p.Company || 'new client'}`);
  p._template = 'table'; p._captcha = 'false'; p._replyto = mail || ['office_kg', 'ronaoil.com'].join('@');
  p[T('Источник', 'Source')] = T('Главная страница RONA Trade / кнопка «Оставить заявку»', 'RONA Trade Home / Submit a Request button');
  p[T('Дата отправки', 'Submitted At')] = new Date().toLocaleString(T('ru-RU', 'en-GB')); p.Language = LG; p[T('URL страницы / источник', 'Page URL / Source')] = location.href;
  return fetch('/api/forms/trade', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(p) });
}, { req: T('Проверьте обязательные поля.', 'Please complete the required fields.'), go: T('Отправляем…', 'Sending…'), fail: T('Не удалось отправить заявку. Попробуйте ещё раз или напишите на office_kg@ronaoil.com.', 'The request could not be sent. Please try again or email office_kg@ronaoil.com.') });
const inv = { req: T('Проверьте обязательные поля формы.', 'Please complete the required fields.'), go: T('Отправляем…', 'Sending…'), fail: T('Не удалось отправить заявку. Проверьте соединение и попробуйте ещё раз.', 'The request could not be sent. Check your connection and try again.') };
wire('consult', f => f.elements._honey.value ? inv.fail : '', f => {
  const p = new FormData(f); p.delete('consent'); p.set('_subject', T('RONA Investments — новая заявка на консультацию', 'RONA Investments — new consultation request')); p.set('_template', 'table'); p.set('_captcha', 'false');
  p.set(T('Дата / время отправки', 'Submission date / time'), new Date().toLocaleString(T('ru-RU', 'en-GB'))); p.set(T('URL страницы / источник', 'Page URL / Source'), location.href + ' / RONA Investments Home'); p.set('Language', LG);
  return fetch('/api/forms/investments', { method: 'POST', body: p, headers: { Accept: 'application/json' } });
}, inv);
wire('it', f => f.elements._honey.value ? inv.fail : '', f => {
  const p = new FormData(f); p.delete('consent'); p.set('_subject', T('RONA IT — новая заявка', 'RONA IT — new request')); p.set('_template', 'table'); p.set('_captcha', 'false');
  p.set(T('Дата / время отправки', 'Submission date / time'), new Date().toLocaleString(T('ru-RU', 'en-GB'))); p.set(T('URL страницы / источник', 'Page URL / Source'), location.href + ' / RONA IT'); p.set('Language', LG);
  return fetch('/api/forms/it', { method: 'POST', body: p, headers: { Accept: 'application/json' } }); // the address has to be added on the server before publication
}, inv);
$$('textarea[maxlength]').forEach(a => { const c = a.parentElement.querySelector('.cn'); if (c) a.addEventListener('input', () => { c.textContent = a.value.length + ' / ' + a.maxLength; }); });
})();
