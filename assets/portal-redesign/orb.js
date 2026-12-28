/* RONA: the loading of the digital world, 7.6 s, shown when the login window is opened from the site. The night Earth, the red ribbon with the train of tank wagons, below them the loading and the checks.
   It is a picture only: the real protection is the work of the server. No key to skip it, by the wish of the owner.
   Not shown: after a refusal or an expired session (<body data-why>), after a change of language, with the address #login, with <body data-orb="off">, with reduced motion the same approved poster is displayed without movement.
   login.js calls RONA_ORB(begin); begin() opens the login window. Whatever happens here, begin() is called. */
(() => {
'use strict';
const D = document, W = window, { sin, cos, PI, min, max, abs, sqrt, hypot, round } = Math, clamp = (v, a = 0, b = 1) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t, smr = t => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); }, outc = t => 1 - Math.pow(1 - clamp(t), 3), SM = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, rad = PI / 180;
/* the words: what is loaded and what is checked, each with the second when it is done */
const LOAD = [[_t("Карта мира"), 1.15], [_t("Железные дороги"), 1.9], [_t("Автомобильные трассы"), 2.6], [_t("Вагоны и автоцистерны"), 3.35], [_t("Котировки рынка"), 4.1], [_t("Сделки и документы"), 4.85], [_t("Связь с RONA Trade"), 5.6], [_t("Переход в эко-систему"), 6.3]], SAFE = [[_t("Канал связи"), 1.5], [_t("Шифрование"), 2.6], [_t("Права доступа"), 3.8], [_t("Сеанс"), 4.9], [_t("Журнал входов"), 6.0]], DONE = 6.35, DIVE = 6.75, OPEN = 7.2, END = 7.85;
W.RONA_ORB = begin => {
  const box = D.querySelector('.orb'); if (!box) return begin(); let off = null; try { off = sessionStorage.getItem('rona-orb'); sessionStorage.removeItem('rona-orb'); } catch { }
  if (D.body.dataset.entry!=='true'&&(off || D.body.dataset.why || D.body.dataset.orb === 'off' || location.hash === '#login')) { box.remove(); return begin(); }
  let opened = false, over = false, gone = false, drop = () => { }; const open = () => { if (!opened) { opened = true; begin(); } }, end = () => { if (over) return; over = true; D.body.classList.remove('orb-on'); box.remove(); try { drop(); } catch { } open(); };
  D.body.classList.add('orb-on'); const inert = [...D.body.children].filter(n => n !== box && !/SCRIPT|STYLE/.test(n.tagName)).map(n=>[n,n.inert]); const release=()=>inert.forEach(([n,prior])=>{n.inert=prior;}); inert.forEach(([n])=>{n.inert=true;}); setTimeout(()=>{release();end();},13000);
  try { const $ = s => box.querySelector(s), what = $('.orb-what'), pc = $('.orb-pc'), bar = $('.orb-bar i'), safe = $('.orb-safe'); safe.innerHTML = SAFE.map(s => `<li><i></i><span>${s[0]}</span></li>`).join(''); const li = [...safe.children]; { const n = $('.lv i'); if (W.RONA_LOGO && n) { n.style.webkitMaskImage = n.style.maskImage = `url(${W.RONA_LOGO})`; $('.lv').classList.add('on'); } }
  let was = -1, shown = -1; const KEY = [[0, 0], [.35, 0], ...LOAD.map((l, i) => [l[1], (i + 1) / LOAD.length])], progress = t => { for (let i = 1; i < KEY.length; i++) if (t < KEY[i][0]) { const [a, u] = KEY[i - 1], [b, v] = KEY[i], q = (t - a) / (b - a); return mix(u, v, q * q * (3 - 2 * q) * .8 + q * .2); } return 1; };
  const panel = t => { const p = progress(t), n = LOAD.findIndex(l => t < l[1]), k = t >= DONE ? 99 : n < 0 ? LOAD.length - 1 : n; if (k !== was) { was = k; what.innerHTML = k === 99 ? `<small>${_t("Проверка завершена")}</small><b>${_t("Открываем вход")}</b>` : `<small>${_t("Загружаем цифровой мир")}</small><b>${LOAD[k][0]}</b>`; box.classList.toggle('done', k === 99); } const v = round(p * 100); if (v !== shown) { shown = v; pc.firstChild.data = v; box.querySelector('[role=progressbar]').setAttribute('aria-valuenow', v); } bar.style.transform = `scaleX(${p})`; bar.parentNode.style.setProperty('--p', p); li.forEach((n, i) => { const from = i ? SAFE[i - 1][1] : .5, c = t >= SAFE[i][1] ? 'is-ok' : t >= from ? 'is-go' : ''; if (n.className !== c) n.className = c; }); };
  /* one clock for everything; the planet may come a little later than the words, or not at all */
  let t0 = 0, paint = null; const born = performance.now(), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fallback = () => { try { drop(); } catch {} paint = movie(box, calm); drop = () => paint?.dispose?.(); };
  if (!calm) try { paint = planet($('canvas'), f => { drop = f; }); } catch (e) { console.warn(e.message); }
  if (!paint) fallback();
  const tick = now => { if (over) return; if (!t0) { if (paint && !paint.ready() && now - born < 2500) { requestAnimationFrame(tick); return; } if (paint && !paint.ready() && !box.classList.contains('movie')) fallback(); t0 = now; box.classList.add('on'); } const t = (now - t0) / 1000; panel(t); if (t >= DIVE + .15 && !gone) { gone = true; box.classList.add('orb-dive'); } if (t >= OPEN && !opened && D.body.dataset.entry!=='true') { release(); open(); box.classList.add('orb-out'); } if (t >= END) return end(); if (paint) try { if (paint.ready() || box.classList.contains('movie')) paint(t); } catch (e) { console.warn(e.message); if (!box.classList.contains('movie')) fallback(); } requestAnimationFrame(tick); };
  requestAnimationFrame(tick); } catch { release(); end(); }
};
/* Exact prerender of the approved planet shader and train geometry. This is
   used only when 3D cannot be drawn (or motion is explicitly reduced). */
function movie(box, calm) {
  const size=innerWidth<901?'mobile':'desktop', base='/assets/portal-redesign/orb-'+size+'-v1';
  const video=D.createElement('video');video.className='orb-movie'; video.poster=base+'.jpg';video.setAttribute('aria-hidden','true'); video.muted=true;video.defaultMuted=true;video.playsInline=true;video.preload='auto';
  const poster=D.createElement('img');poster.className='orb-poster';poster.src=base+'.jpg';poster.alt='';poster.setAttribute('aria-hidden','true'); box.prepend(poster,video);box.classList.add('movie');
  if(!calm)video.src=base+'.mp4';
  let started=false,manual=false;
  const paint=t=>{if(calm||video.error)return;if(!started&&video.readyState>=2){started=true;video.currentTime=min(t,7.7);video.play().catch(()=>{manual=true;});}
    if(manual&&video.readyState>=2&&abs(video.currentTime-t)>.09)try{video.currentTime=min(t,7.7);}catch{} };
  paint.ready=()=>calm?poster.complete:video.readyState>=2||!!video.error||!video.canPlayType('video/mp4');
  paint.dispose=()=>{video.pause();video.removeAttribute('src');video.load();};
  video.addEventListener('playing',()=>{box.classList.add('movie-playing');});video.addEventListener('seeked',()=>{if(manual)box.classList.add('movie-playing');});
  video.addEventListener('error',()=>box.classList.remove('movie-playing'));
  return paint;
}
function planet(cv, bye) {
const gl = cv.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' }); if (!gl || !W.RONA_EARTH) return null; let lost = false; cv.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; });
bye(() => { gl.getExtension('WEBGL_lose_context')?.loseContext(); });
/* ── maths ────────────────────────────────────────────────────────── */
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
const rotX = a => new Float32Array([1, 0, 0, 0, 0, cos(a), sin(a), 0, 0, -sin(a), cos(a), 0, 0, 0, 0, 1]);
const rotY = a => new Float32Array([cos(a), 0, -sin(a), 0, 0, 1, 0, 0, sin(a), 0, cos(a), 0, 0, 0, 0, 1]);
const rotZ = a => new Float32Array([cos(a), sin(a), 0, 0, -sin(a), cos(a), 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const nrm = a => { const l = hypot(...a) || 1; return a.map(v => v / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/* ── shaders ──────────────────────────────────────────────────────── */
const X = '#version 300 es\nprecision highp float;\n';
const NS = `float h1(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
/* how much of the point w is hidden by the planet (unit sphere in the origin), eye E */
const OC = `float seen(vec3 w,vec3 E){vec3 d=w-E;float L=length(d);d/=L;float b=dot(-E,d);if(b<0.||b>L)return 1.;float m=length(E+d*b);return smoothstep(.996,1.004,m);}
float sun(vec3 w,vec3 S){float b=dot(w,S);if(b>0.)return 1.;float m=length(w-S*b);return smoothstep(.94,1.06,m);}`;
/* sky: deep graphite blue, faint red haze of the brand */
const SKV = X + 'in vec2 a;out vec2 s;void main(){s=a;gl_Position=vec4(a,0.,1.);}';
const SKF = X + `in vec2 s;out vec4 O;uniform vec2 R,C;uniform float rp,t,warp,dim;uniform vec3 T;${NS}
void main(){vec2 f=(s*.5+.5)*R;vec2 q=(f-C)/R.y;float d=length(q);vec3 c=mix(vec3(.030,.042,.066),vec3(.011,.015,.025),smoothstep(0.,1.05,d));
 vec3 p=vec3(f/R.y*1.7,t*.006);float n=ns(p*1.3+2.)*.6+ns(p*3.1)*.3+ns(p*6.7)*.1;float sl=q.x*.86-q.y*.5;c+=vec3(.050,.062,.090)*smoothstep(.42,.92,n)*exp(-sl*sl*7.);c+=vec3(.105,.008,.006)*smoothstep(.45,.95,ns(p*1.1+9.))*exp(-(sl+.35)*(sl+.35)*9.);
 c+=T*.020*exp(-d*3.);c+=vec3(.10,.13,.18)*warp*exp(-d*2.2);c*=dim;c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5)-.5)*.007;O=vec4(c,1.);}`;
/* stars: a line per star, a dot at rest and a streak in the jump */
const STV = X + `in vec4 g;in float e;uniform vec2 R;uniform float t,go,warp,par,sz;uniform vec2 M;out float a;void main(){vec3 p=g.xyz;p.z=-mod(-p.z-go,30.)-.4;float z=p.z-e*(warp*7.);z=min(z,-.25);vec2 q=(p.xy+M*.35)/-z;q.x*=R.y/R.x;gl_Position=vec4(q*1.5,0.,1.);float f=smoothstep(30.,18.,-p.z)*smoothstep(.4,2.5,-p.z);a=f*(.25+.75*g.w)*mix(.72+.28*sin(t*(.6+g.w*2.)+g.x*20.),1.-e*.9,step(.02,warp));gl_PointSize=sz*(.8+g.w*1.5);}`;
const STF = X + 'in float a;uniform float pt,k;out vec4 O;void main(){float m=1.;if(pt>.5){float d=length(gl_PointCoord-.5);m=smoothstep(.5,.1,d);}O=vec4(vec3(.84,.91,1.)*a*m*k*1.35,1.);}';
/* planet: drawn on a flat sheet, the sphere itself is computed in every pixel */
const PLV = X + 'in vec2 a;uniform mat4 VP;uniform float r;out vec3 w;void main(){w=vec3(a*r,0.);gl_Position=VP*vec4(w,1.);}';
const PLF = X + `in vec3 w;out vec4 O;uniform vec3 E,S,T;uniform mat4 G;uniform sampler2D LM,CM;uniform float t,vis,tq,fin,lt,sc,sa;${NS}
void main(){vec3 d=normalize(w-E);float b=dot(-E,d);vec3 c0=E+d*b;float m=length(c0);float px=fwidth(m);
 float sd=dot(nrm3(c0),S);float edge=smoothstep(px,-px,m-1.);vec3 col=vec3(0.);float al=0.;
 /* air outside the disc */
 float h=max(m-1.,0.);float day=smoothstep(-.55,.75,sd);float gw=exp(-h*13.)*.62+exp(-h*46.)*.7;vec3 air=mix(vec3(.10,.20,.36),vec3(.46,.66,.92),day)*gw*(.13+1.05*day);air+=T*tq*exp(-h*9.)*.55;
 if(edge>.001){float q=sqrt(max(1.-m*m,0.));vec3 n=c0-d*q;n=normalize(n);vec3 g=transpose(mat3(G))*n;float nv=clamp(dot(n,-d),0.,1.),nl=dot(n,S);
  vec2 uv=vec2(atan(g.x,g.z)/6.2831853+.5,.5-asin(clamp(g.y,-1.,1.))/3.14159265);vec2 ux=dFdx(uv),uy=dFdy(uv);float lod=clamp(log2(max(length(ux*vec2(2048.,1024.)),length(uy*vec2(2048.,1024.)))),0.,4.);if(abs(ux.x)>.5||abs(uy.x)>.5)lod=2.;
  float L=smoothstep(.26,.36,textureLod(LM,uv,lod*.85).r);float shore=smoothstep(.05,.30,textureLod(LM,uv,lod+2.2).r)*(1.-L);float C=textureLod(CM,uv,lod*.7).r,Cg=textureLod(CM,uv,lod+2.6).r;
  float n1=ns(g*7.),n2=ns(g*19.+3.),n3=ns(g*46.+7.);float rel=n1*.5+n2*.32+n3*.18;
  float dl=smoothstep(-.10,.55,nl);float tw=exp(-pow((nl-.02)*7.,2.));
  vec3 sea=mix(vec3(.0085,.0145,.027),vec3(.030,.072,.130),dl);sea+=shore*mix(vec3(.010,.020,.034),vec3(.020,.060,.085),dl);
  vec3 lan=mix(vec3(.036,.046,.064),mix(vec3(.105,.125,.150),vec3(.245,.250,.240),rel),dl);lan*=.72+.56*rel;
  col=mix(sea,lan,L);vec3 r=reflect(d,n);col+=vec3(.75,.86,1.)*pow(clamp(dot(r,S),0.,1.),26.)*.42*(1.-L)*dl;
  float nt=1.-smoothstep(-.12,.34,nl);col+=vec3(1.,.74,.43)*(C*C*1.7+C*.55+Cg*.40)*lt*mix(.16,1.35,nt)*(.7+.3*nv);
  vec3 k=g*3.1+vec3(t*.006,0.,t*.004);float f=ns(k+ns(k*1.9)*1.1)*.56+ns(k*2.7+4.)*.28+ns(k*6.1+8.)*.16*fin+.08*(1.-fin);float cl=smoothstep(.53,.80,f);
  col=mix(col,mix(vec3(.030,.038,.052),vec3(.66,.72,.80),dl)*(.72+.4*f),cl*mix(.34,.60,dl));col+=vec3(.55,.18,.07)*tw*.13*(.4+cl);
  vec2 q9=uv*vec2(72.,36.),f9=max(fwidth(q9),1e-4),a9=abs(fract(q9-.5)-.5)/f9;float l9=max(f9.x,f9.y)>.6?0.:1.-min(min(a9.x,a9.y),1.),b9=sc-n.y,w9=step(0.,b9)*exp(-b9*2.6);col+=vec3(.34,.66,1.)*(l9*w9*.42+w9*.045+exp(-pow(b9*60.,2.))*.85)*sa*(.35+.65*nv);float rim=pow(1.-nv,2.6);col=mix(col,mix(vec3(.045,.085,.15),vec3(.42,.62,.90),day),rim*mix(.35,.88,day));col+=T*tq*pow(1.-nv,2.)*.62;al=edge;}
 vec3 o=mix(air,col,al);O=vec4(o*vis,max(al,0.)*vis);}`.replace('void main(){vec3 d', 'vec3 nrm3(vec3 v){return v/max(length(v),1e-5);}\nvoid main(){vec3 d');
/* fire streams: routes lie on the surface along real corridors, glowing matter flows in them without heads, tails or flight arcs */
const ARV = X + `in vec4 g;in vec4 s;in vec3 e;uniform mat4 VP,G;out vec4 u;out vec2 q;out vec3 w;void main(){vec4 p=G*vec4(g.xyz+s.xyz*s.w*.0125,1.);w=p.xyz;u=vec4(g.w,s.w,e.x,e.y);q=vec2(e.z,0.);gl_Position=VP*p;}`;
const ARF = X + `in vec4 u;in vec2 q;in vec3 w;uniform float t,vis;uniform vec3 E;out vec4 O;${OC}float h(float x){return fract(sin(x*127.1)*43758.5);}float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h(i),h(i+1.),f);}
void main(){float s=u.x,v=abs(u.y),z=t*(.055+.02*h(u.w));float a=n1((s-z)*9.+u.w*17.),b=n1((s-z*1.35)*23.+u.w*31.),c=n1((s-z*1.7)*70.+u.w*7.);float heat=a*.58+b*.30+c*.12;heat=smoothstep(.22,.86,heat);
 float core=exp(-v*v*(95.-55.*heat)),halo=exp(-v*v*7.);float ends=smoothstep(0.,.10,u.z)*smoothstep(1.,.90,u.z);vec3 k=mix(vec3(.62,.035,.012),vec3(1.,.30,.045),smoothstep(0.,.55,heat));k=mix(k,vec3(1.,.74,.32),smoothstep(.55,1.,heat));
 vec3 n=normalize(w);float fc=smoothstep(.02,.35,dot(n,normalize(E-w)));float al=ends*vis*seen(w,E)*fc*q.x;O=vec4((k*core*(.42+.95*heat)+vec3(1.,.16,.03)*halo*(.05+.26*heat))*al,0.);}`;
/* the ribbon: flat ring of the brand red with two rails; it is laid in front of the train and fades behind it */
const RIV = X + `in vec2 g;uniform mat4 VP,Q;uniform float r0,wd;out vec3 w,l,n;out vec2 u;void main(){float a=g.x*6.2831853;vec3 p=vec3(cos(a)*(r0+g.y*wd),0.,sin(a)*(r0+g.y*wd));l=p;u=g;vec4 q=Q*vec4(p,1.);w=q.xyz;n=mat3(Q)*vec3(0,1,0);gl_Position=VP*q;}`;
const RIF = X + `in vec3 w,l,n;in vec2 u;uniform vec3 E,S;uniform float hd,ln,vis,r0,wd,t;out vec4 O;${OC}
void main(){float a=fract(u.x-hd);float k=a;/* 0 at the head, grows forward */float bk=fract(hd-u.x);
 float ahead=exp(-k*5.5),behind=smoothstep(ln+.30,ln+.02,bk);float body=max(ahead,behind);float v=abs(u.y);float px=fwidth(u.y);
 float e=smoothstep(1.,1.-px*2.,v);vec3 N=normalize(n);vec3 V=normalize(E-w);if(dot(N,V)<0.)N=-N;float su=sun(w,S);float nl=clamp(dot(N,S)*.5+.5,0.,1.);
 vec3 c=vec3(.80,.012,.008)*(.34+.80*nl*su);float gl=pow(clamp(dot(N,normalize(S+V)),0.,1.),22.);c+=vec3(1.,.60,.52)*gl*.55*su;
 float hw=.030/wd;float rl=smoothstep(px*1.6,0.,abs(v-hw/1.9)-.022);float sl=step(.5,fract(u.x*620.))*smoothstep(hw*.92,hw*.86,v);c=mix(c,vec3(.10,.012,.016),sl*.55*smoothstep(.02,.004,fwidth(u.x*620.)*.02));c=mix(c,vec3(.95,.97,1.)*(.45+.6*su),rl*.92);
 float tr=smoothstep(0.,.012,bk)*smoothstep(ln+.004,ln,bk);c*=1.-.62*tr*smoothstep(hw*1.9,hw*.6,v);
 c+=vec3(1.,.34,.22)*exp(-min(k*26.,bk*150.))*.62;c+=vec3(1.,.10,.06)*smoothstep(.82,1.,v)*.40;
 float ed=smoothstep(.90,1.,v);float al=max(body*.96,ed*.30+.045)*e*vis*seen(w,E);O=vec4(c*al,al);}`;
/* wagon */
const WGV = X + `in vec3 p,n;in vec4 c;uniform mat4 VP,M;out vec3 w,N,o;out vec4 k;void main(){vec4 q=M*vec4(p,1.);w=q.xyz;o=p;k=c;N=mat3(M)*n;gl_Position=VP*q;}`;
const WGF = X + `in vec3 w,N,o;in vec4 k;uniform vec3 E,S,F;uniform sampler2D DEC;uniform float logo,vis;out vec4 O;${OC}
vec3 env(vec3 d){vec3 c=mix(vec3(.020,.026,.038),vec3(.15,.19,.26),smoothstep(-.3,1.,d.y));c+=vec3(1.15,1.18,1.25)*smoothstep(.10,.0,abs(d.y-.42))*smoothstep(.0,.5,dot(d,F)+.55);c+=vec3(.9,.95,1.)*smoothstep(.05,.0,abs(d.y-.78))*.6;c+=vec3(.55,.03,.02)*smoothstep(-.15,-.8,d.y);return c;}
void main(){float se=seen(w,E);if(se<.01)discard;vec3 n=normalize(N),v=normalize(E-w);if(dot(n,v)<0.)n=-n;float fr=pow(1.-clamp(dot(n,v),0.,1.),4.);vec3 b=k.rgb;float ro=.16;
 if(k.a>.5){ro=.26;float X=12.02-o.x,s=X-.6*(o.y-2.95);b=vec3(.090,.112,.145);float aa=fwidth(s);float R1=smoothstep(-aa,aa,s-6.55)*smoothstep(-aa,aa,8.55-s),R2=smoothstep(-aa,aa,s-8.95)*smoothstep(-aa,aa,9.25-s);b=mix(b,vec3(.88,.006,0.),R1);b=mix(b,vec3(.82,.85,.89),R2);
  if(logo>.5&&abs(o.z)>.3){float x=o.z<0.?X:o.x-5.56;vec2 u=vec2((x-1.42)/3.62,1.-(o.y-2.08)/1.75);if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.){vec4 T=texture(DEC,u);b=mix(b,T.rgb/max(T.a,.001),T.a);}}}
 float su=mix(.16,1.,sun(w,S));float nl=clamp(dot(n,S),0.,1.)*su,nf=clamp(dot(n,F),0.,1.);vec3 c=b*(.20+1.15*nl+.62*nf);c+=env(reflect(-v,n))*(ro+.75*fr)*mix(.7,1.,su);c+=vec3(1.)*pow(clamp(dot(n,normalize(S+v)),0.,1.),60.)*.55*su;O=vec4(min(c,vec3(1.2))*vis*se,vis*se);}`;
/* light sprites */
const SPV = X + 'in vec2 a;uniform mat4 VP;uniform vec3 C;uniform vec2 z;out vec2 u;void main(){u=a;vec4 p=VP*vec4(C,1.);p.xy+=a*z*p.w;gl_Position=p;}';
const SPF = X + 'in vec2 u;uniform vec3 c;uniform float k;out vec4 O;void main(){float d=length(u);float a=pow(max(1.-d,0.),2.6)+.55*pow(max(1.-abs(u.x),0.),3.)*pow(max(1.-abs(u.y)*26.,0.),2.);O=vec4(c*a*k,0.);}';

const LK = [], par = gl.getExtension('KHR_parallel_shader_compile');
const prog = (v, f, at) => { const p = gl.createProgram(); for (const [T, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(T); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); } at.forEach((a, i) => gl.bindAttribLocation(p, i, a)); gl.linkProgram(p); LK.push(p); const c = {}, u = n => n in c ? c[n] : (c[n] = gl.getUniformLocation(p, n));
  return { on() { gl.useProgram(p); return this; }, f(n, ...v) { gl['uniform' + v.length + 'f'](u(n), ...v); return this; }, i(n, v) { gl.uniform1i(u(n), v); return this; }, m(n, v) { gl.uniformMatrix4fv(u(n), false, v); return this; } }; };
const ready = () => { if (!LK.length) return true; if (par && !LK.every(p => gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR))) return false; for (const p of LK.splice(0)) if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.error('planet link', gl.getProgramInfoLog(p)); for (const o of gl.getAttachedShaders(p)) if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error('planet shader', gl.getShaderInfoLog(o)); } return true; };
const pSky = prog(SKV, SKF, ['a']), pStar = prog(STV, STF, ['g', 'e']), pPl = prog(PLV, PLF, ['a']), pAr = prog(ARV, ARF, ['g', 's', 'e']), pRi = prog(RIV, RIF, ['g']), pWg = prog(WGV, WGF, ['p', 'n', 'c']), pSp = prog(SPV, SPF, ['a']);
const mesh = (parts, idx) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); parts.forEach(([d, n], i) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 0, 0); }); if (idx) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW); } gl.bindVertexArray(null); const n = idx ? idx.length : parts[0][0].length / parts[0][1]; return { draw(mode = gl.TRIANGLES) { gl.bindVertexArray(v); if (idx) gl.drawElements(mode, n, gl.UNSIGNED_INT, 0); else gl.drawArrays(mode, 0, n); } }; };
const full = mesh([[new Float32Array([-1, -1, 3, -1, -1, 3]), 2]]), quad = mesh([[new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 2]], [0, 1, 2, 2, 1, 3]);
let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const stars = (() => { const g = [], e = []; for (let i = 0; i < 1500; i++) { const a = rnd() * 2 * PI, r = 1.1 + sqrt(rnd()) * 15, z = -rnd() * 30, m = Math.pow(rnd(), 3.2); for (const q of [0, 1]) { g.push(cos(a) * r, sin(a) * r, z, m); e.push(q); } } return mesh([[new Float32Array(g), 4], [new Float32Array(e), 1]]); })();
const dots = (() => { const g = [], e = []; for (let i = 0; i < 1500; i++) { const a = rnd() * 2 * PI, r = sqrt(rnd()) * 16, m = Math.pow(rnd(), 4); g.push(cos(a) * r, sin(a) * r, -rnd() * 30, m); e.push(0); } return mesh([[new Float32Array(g), 4], [new Float32Array(e), 1]]); })();
const ring = (() => { const N = 480, g = [], x = []; for (let i = 0; i <= N; i++) g.push(i / N, -1, i / N, 1); for (let i = 0; i < N; i++) { const o = i * 2; x.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } return mesh([[new Float32Array(g), 2]], x); })();
const vec = (lo, la) => [cos(la * rad) * sin(lo * rad), sin(la * rad), cos(la * rad) * cos(lo * rad)];
/* trade and rail corridors: points of longitude and latitude, the third number is brightness */
const WAYS = [[1, 4.5, 51.9, 13.4, 52.5, 21, 52.2, 27.6, 53.9, 37.6, 55.8, 49.1, 55.8, 60.6, 56.8, 73.4, 55, 82.9, 55, 92.9, 56, 104.3, 52.3, 113.5, 52, 126.6, 50.3, 135.1, 48.5, 131.9, 43.1], [1, 30.3, 59.9, 37.6, 55.8, 39.2, 51.7, 39.7, 47.2, 47.5, 43, 49.9, 40.4, 51.4, 35.7, 56.3, 27.2, 65, 23, 72.9, 19.1],
  [1, 39.7, 47.2, 46, 48.3, 52, 47.1, 59.6, 44.8, 65.5, 44.8, 69.2, 41.3, 74.6, 42.9, 80.2, 44.2, 87.6, 43.8, 95, 40.5, 103.8, 36, 109, 34.3, 117, 34.3, 121.5, 31.2], [1, 28.9, 41, 32.9, 39.9, 39.7, 41, 44.8, 41.7, 49.9, 40.4, 53, 40, 58.4, 37.9, 64.4, 39.8, 69.2, 41.3], [.9, 60.6, 56.8, 71.4, 51.2, 76.9, 43.2, 74.6, 42.9, 70, 40.5, 68.8, 38.6], [.9, 27.6, 53.9, 30.5, 50.4, 28.9, 47, 26.1, 44.4, 28.9, 41],
  [.9, 32.5, 30, 38, 21, 43.3, 12.6, 52, 13.5, 63, 16, 72.9, 19.1, 76, 9, 80, 5.6, 92, 6, 98, 5.5, 103.8, 1.4, 109, 10, 114.2, 22.3, 121.5, 31.2, 129, 35.1, 139.7, 35.7], [.9, 32.5, 30, 25, 34, 15, 36.5, 5, 38, -5.6, 36, -9.8, 38.7, -8, 44, -4, 48.8, 4.5, 51.9], [.8, 56.3, 27.2, 60, 22, 58, 12, 52, 2, 42, -4, 39.7, -7, 36, -20, 32, -29, 18.4, -33.9, 9, -20, 4, 3, -8, 4, -17.5, 14.7, -13, 28, -9.8, 38.7],
  [.8, 31.2, 30, 32.5, 15.6, 38.7, 9, 36.8, -1.3, 28.3, -15.4, 28, -26.2, 18.4, -33.9], [.8, 77.2, 28.6, 80.9, 26.8, 88.4, 22.6, 96.2, 16.9, 100.5, 13.8, 103.8, 1.4, 106.8, -6.2, 115.9, -20, 115.9, -32], [.8, 72.9, 19.1, 75.8, 26.9, 77.2, 28.6, 74.3, 31.5, 71.5, 34, 69.2, 34.5, 67.1, 36.7, 69.2, 41.3], [.8, 116.4, 39.9, 107, 47.9, 104.3, 52.3], [.8, 39.2, 21.5, 46.7, 24.7, 51.5, 25.3, 55.3, 25.3], [.8, 33, 69, 34, 61.8, 30.3, 59.9, 25, 60.2, 18, 59.3, 12.6, 55.7, 10, 53.6],
  [.8, 4.5, 51.9, -6, 49.5, -30, 48, -55, 44, -74, 40.7, -87.6, 41.9, -104, 41, -122.4, 37.8, -118.2, 34], [.8, -95.4, 29.8, -84, 24, -60, 30, -30, 42, -6, 49.5], [.8, -74, 40.7, -80, 26, -75, 14, -60, 9, -36, -5, -38, -14, -46.3, -23.9, -56, -35, -70, -33.4], [.8, -46.3, -23.9, -10, -32, 18.4, -33.9], [.8, 151.2, -33.9, 153, -27, 146, -17, 135, -11, 118, -8, 106.8, -6.2]].map(a => { const b = a[0], P = []; for (let i = 1; i < a.length; i += 2) P.push(vec(a[i], a[i + 1])); return [b, P]; });
const arcs = (() => { const A = [], S = [], F = [], I = []; WAYS.forEach(([br, P], q) => { const pts = []; for (let i = 0; i < P.length - 1; i++) { const p0 = P[max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[min(P.length - 1, i + 2)], n = max(5, round(Math.acos(clamp(dot(p1, p2), -1, 1)) / .012)); for (let k = 0; k < n + (i === P.length - 2); k++) { const s = k / n; pts.push(nrm([0, 1, 2].map(j => .5 * (2 * p1[j] + (p2[j] - p0[j]) * s + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * s * s + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * s * s * s)))); } }
    const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + hypot(...pts[i].map((v, j) => v - pts[i - 1][j]))); pts.forEach((c, i) => { const a = pts[max(0, i - 1)], b = pts[min(pts.length - 1, i + 1)], sd = nrm(cross(b.map((v, j) => v - a[j]), c)), o = A.length / 4; for (const v of [-1, 1]) { A.push(...c.map(x => x * 1.0045), L[i]); S.push(...sd, v); F.push(L[i] / L[L.length - 1], q * .37, br); } if (i < pts.length - 1) I.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }); });
  return mesh([[new Float32Array(A), 4], [new Float32Array(S), 4], [new Float32Array(F), 3]], I); })();
/* tank wagon in metres, the same model as on ronaoil.com */
const wagon = (() => { const p = [], n = [], c = [], x = []; const V = (a, b, k) => { p.push(...a); n.push(...b); c.push(...k); return p.length / 3 - 1; };
  const lathe = (prof, seg, k, ax = 'x', o = [0, 0, 0]) => { const st = p.length / 3; prof.forEach(([a, r], i) => { const q = prof[max(0, i - 1)], w = prof[min(prof.length - 1, i + 1)], tx = w[0] - q[0], tr = w[1] - q[1], l = hypot(tx, tr) || 1; for (let j = 0; j <= seg; j++) { const t = j / seg * 2 * PI, s = sin(t), e = cos(t), na = -tr / l, nr = tx / l; V(ax === 'x' ? [o[0] + a, o[1] + r * e, o[2] + r * s] : ax === 'z' ? [o[0] + r * e, o[1] + r * s, o[2] + a] : [o[0] + r * s, o[1] + a, o[2] + r * e], ax === 'x' ? [na, nr * e, nr * s] : ax === 'z' ? [nr * e, nr * s, na] : [nr * s, na, nr * e], k); } }); for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < seg; j++) { const a = st + i * (seg + 1) + j, b = a + seg + 1; x.push(a, b, a + 1, a + 1, b, b + 1); } };
  const box = (x0, x1, y0, y1, z0, z1, k) => { for (const [ax, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) { const lo = [x0, y0, z0], hi = [x1, y1, z1], b = (ax + 1) % 3, d = (ax + 2) % 3, q = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([e, f]) => { const r = [0, 0, 0]; r[ax] = s > 0 ? hi[ax] : lo[ax]; r[b] = e ? hi[b] : lo[b]; r[d] = f ? hi[d] : lo[d]; const m = [0, 0, 0]; m[ax] = s; return V(r, m, k); }); x.push(q[0], q[1], q[2], q[2], q[1], q[3]); } };
  const DK = [.10, .118, .145, 0], ST = [.40, .44, .50, 0], RD = [.88, .012, .004, 0], T = [0, 0, 0, 1], CY = 2.95, R = 1.5, prof = [];
  for (let i = 0; i <= 9; i++) { const a = i / 9 * PI / 2; prof.push([.62 + .62 * (1 - cos(a)), R * sin(a)]); } for (const q of [3.6, 6.01, 8.42]) prof.push([q, R]); for (let i = 9; i >= 0; i--) { const a = i / 9 * PI / 2; prof.push([11.40 - .62 * (1 - cos(a)), R * sin(a)]); } lathe(prof, 32, T, 'x', [0, CY, 0]);
  for (const q of [2.35, 4.2, 7.82, 9.67]) lathe([[-.05, R + .001], [-.05, R + .035], [.05, R + .035], [.05, R + .001]], 28, ST, 'x', [q, CY, 0]);
  lathe([[0, .52], [.34, .52], [.34, .58], [.42, .58], [.46, .0]], 18, ST, 'y', [6.01, CY + R - .04, 0]);
  for (const z of [-.6, .6]) for (const [a, b] of [[4.5, 5.35], [6.67, 7.52]]) { box(a, b, CY + R + .02, CY + R + .06, z - .1, z + .1, ST); for (const e of [a, b]) box(e - .02, e + .02, CY + R + .02, CY + R + .82, z - .02, z + .02, ST); box(a, b, CY + R + .78, CY + R + .82, z - .018, z + .018, ST); }
  for (const z of [-1, 1]) { for (const a of [5.83, 6.19]) box(a - .025, a + .025, 1.2, CY + R + .02, z * 1.58 - .025, z * 1.58 + .025, ST); for (let y = 1.4; y < CY + R; y += .42) box(5.83, 6.19, y - .018, y + .018, z * 1.58 - .018, z * 1.58 + .018, ST); }
  box(.42, 11.6, .98, 1.26, -.42, .42, DK); for (const z of [-1.32, 1.20]) box(.42, 11.6, 1.06, 1.24, z, z + .12, RD); for (const a of [.42, 11.44]) box(a, a + .16, .94, 1.3, -1.45, 1.45, DK); for (const a of [1.9, 9.3]) box(a, a + .8, 1.2, 1.75, -1.05, 1.05, DK); box(-.05, .45, .96, 1.18, -.13, .13, DK); box(11.6, 12.1, .96, 1.18, -.13, .13, DK);
  for (const b of [2.11, 9.91]) { for (const z of [-1.02, .88]) { box(b - 1.25, b + 1.25, .50, .72, z, z + .14, DK); box(b - .42, b + .42, .28, .84, z, z + .14, DK); } for (const w of [-.925, .925]) { lathe([[-.95, .09], [.95, .09]], 8, ST, 'z', [b + w, .475, 0]); for (const z of [-.80, .80]) lathe([[-.07, .0], [-.07, .42], [-.065, .475], [.065, .475], [.07, .42], [.07, .0]], 16, [.24, .265, .30, 0], 'z', [b + w, .475, z]); } }
  return mesh([[new Float32Array(p), 3], [new Float32Array(n), 3], [new Float32Array(c), 4]], x); })();

/* ── textures ─────────────────────────────────────────────────────── */
let maps = 0, decal = 0;
const tex = (unit, src, rgba, done) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); if (!src) return; const im = new Image(); im.onload = () => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!rgba); if (rgba) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, rgba ? gl.CLAMP_TO_EDGE : gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const e = gl.getExtension('EXT_texture_filter_anisotropic'); if (e) gl.texParameterf(gl.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, 8); done(); }; im.src = src; };
tex(0, W.RONA_EARTH.l, 0, () => maps++); tex(1, W.RONA_EARTH.c, 0, () => maps++); tex(2, W.RONA_LOGO, 1, () => { decal = 1; });

/* ── the picture ── */
const scene = (w, h) => w < 901 ? { cx: w * .5, cy: h * .37, rp: min(w * .33, h * .22), d: 2.75, yaw: 52, tilt: 30, el: 19, ro: -14, sx: -.62, sy: .50, sz: -.25, rr: 1.46, wg: .0262 } : { cx: w * .5, cy: h * .425, rp: min(h * .335, w * .24), d: 2.55, yaw: 54, tilt: 29, el: 15.5, ro: -13, sx: -.66, sy: .52, sz: -.22, rr: 1.47, wg: .0236 };
const NW = 19; let tx = 0, ty = 0, mx = 0, my = 0, last = 0, Q = 1, qs = 0, qn = 0, go = 0, warp = 0; const move = e => { if (e.pointerType === 'mouse') { tx = e.clientX / innerWidth * 2 - 1; ty = e.clientY / innerHeight * 2 - 1; } }; W.addEventListener('pointermove', move, { passive: true });
const paint = t => { if (lost) throw Error('no graphics'); const dt = clamp(t - last, .001, .05), raw = (t - last) * 1000; last = t; if (t > .6 && raw > 4 && raw < 900) { qs += raw; if (++qn >= 24) { const a = qs / qn; if (a > 21) Q = max(.5, Q * (a > 40 ? .72 : .86)); qs = qn = 0; } }
  const b = cv.getBoundingClientRect(), w = b.width, h = b.height, dp = min(W.devicePixelRatio || 1, 1.75) * Q, pw = max(2, round(w * dp)), ph = max(2, round(h * dp)); if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
  const k = scene(w, h), inv = 1 - outc(t / 2), dive = clamp((t - DIVE) / (END - DIVE)), dv = dive * dive * dive; warp = mix(warp, max(dive, inv * .30), 1 - Math.exp(-dt * 9)); go += dt * (.16 + warp * 26); mx = mix(mx, tx, 1 - Math.exp(-dt * 2.6)); my = mix(my, ty, 1 - Math.exp(-dt * 2.6));
  const rp = k.rp * (1 - inv * .34) * (1 + dv * 3.4), dd = max(1.75, k.d - dv * .6), cx = k.cx + mx * -7, cy = mix(k.cy, h * .5, smr(dive)) + my * -5 + inv * h * .06;
  const f = 2 * rp * sqrt(dd * dd - 1) / h, asp = w / h, ox = cx / w * 2 - 1, oy = 1 - cy / h * 2, n0 = .05, f0 = 40, E = [mx * .10, -my * .07, dd];
  const V = (() => { const z = nrm(E), x = nrm(cross([0, 1, 0], z)), y = cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, 0, 0, -hypot(...E), 1]); })();
  const P = new Float32Array([f / asp, 0, 0, 0, 0, f, 0, 0, -ox, -oy, (f0 + n0) / (n0 - f0), -1, 0, 0, 2 * f0 * n0 / (n0 - f0), 0]), VP = mul(P, V);
  const S = nrm([k.sx, k.sy, k.sz]), F = nrm([.10, .55, 1]), G = mul(rotX((k.tilt + my * 3) * rad), rotY((-k.yaw + 16 - t * 4.2 - mx * 5 - inv * 40) * rad)), QM = mul(rotZ((k.ro + sin(t * .4) * 1.1) * rad), rotX((k.el + sin(t * .33) * 1.0 - my * 1.5) * rad));
  /* everything is in order: one bright breath of the air round the planet */
  const ok = SM(DONE - .1, DONE + .25, t) * (1 - SM(DONE + .3, DONE + 1.1, t)), T = [.30, .52, .95];
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, pw, ph); gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.BLEND);
  pSky.on().f('R', pw, ph).f('C', cx * dp, ph - cy * dp).f('rp', rp * dp).f('t', t).f('warp', warp).f('dim', 1).f('T', ...T.map(v => v * ok)); full.draw();
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); pStar.on().f('R', pw, ph).f('t', t).f('go', go).f('warp', warp).f('sz', dp * 1.15).f('M', -mx, my).f('k', 1 - warp * .4).f('pt', 1); if (warp < .5) dots.draw(gl.POINTS); if (warp > .015) { pStar.f('pt', 0).f('k', clamp(warp * 1.6)); stars.draw(gl.LINES); }
  /* the beam goes over the Earth twice; behind it the grid of coordinates shows for a moment */
  const pass = t < 3.7 ? (t - 1.1) / 2.3 : (t - 3.9) / 2.2, sc = mix(-1.15, 1.35, clamp(pass)), sa = SM(0, .10, pass) * (1 - SM(.86, 1, pass));
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); pPl.on().i('LM', 0).i('CM', 1).m('VP', VP).m('G', G).f('r', 1.95).f('E', ...E).f('S', ...S).f('T', ...T).f('tq', ok).f('t', t).f('vis', 1).f('fin', Q > .62 ? 1 : 0).f('lt', mix(.10, 1.12, SM(.7, 2.6, t))).f('sc', sc).f('sa', sa); quad.draw();
  const sp = (C, z, c, q) => pSp.on().m('VP', VP).f('C', ...C).f('z', z * h / w, z).f('c', ...c).f('k', q); gl.blendFunc(gl.ONE, gl.ONE); { const u = nrm([k.sx, k.sy, 0]); sp([u[0] * 1.012, u[1] * 1.012, 0], rp / h * 1.5, [.80, .90, 1.], .62 * (1 - dive)); quad.draw(); }
  pAr.on().m('VP', VP).m('G', G).f('E', ...E).f('t', t).f('vis', SM(1.2, 3.0, t)); arcs.draw();
  /* the ribbon and the train */
  const s = k.wg, lw = 12.35 * s / k.rr / (2 * PI), ln = lw * NW, head = (((.385 - t * .036 + inv * .20) % 1) + 1) % 1, wd = 3.1 * s, rv = SM(.25, 1.5, t) * (1 - dive); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  pRi.on().m('VP', VP).m('Q', mul(QM, new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1]))).f('E', ...E).f('S', ...S).f('hd', (1 - head) % 1).f('ln', ln).f('vis', rv).f('r0', k.rr).f('wd', wd).f('t', t); ring.draw();
  gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); pWg.on().i('DEC', 2).m('VP', VP).f('E', ...E).f('S', ...S).f('F', ...F).f('logo', decal).f('vis', rv);
  if (rv > .01) for (let i = 0; i < NW; i++) { const a = (head + lw * (i + .5)) * 2 * PI, c = cos(a), z = sin(a), T = [-z, 0, c], O = [-c, 0, -z], M = new Float32Array([T[0] * s, 0, T[2] * s, 0, 0, s, 0, 0, O[0] * s, 0, O[2] * s, 0, c * k.rr - T[0] * 6.01 * s, .02 * s, z * k.rr - T[2] * 6.01 * s, 1]); pWg.m('M', mul(QM, M)); wagon.draw(); }
  gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
  { const a = head * 2 * PI - .02, p = mul(QM, new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, cos(a) * k.rr, 1.3 * s, sin(a) * k.rr, 1])), C = [p[12], p[13], p[14]], e = [C[0] - E[0], C[1] - E[1], C[2] - E[2]], L = hypot(...e), u = e.map(v => v / L), bb = -dot(E, u), m = hypot(E[0] + u[0] * bb, E[1] + u[1] * bb, E[2] + u[2] * bb), hid = bb > 0 && bb < L && m < 1.01 ? 0 : 1; gl.blendFunc(gl.ONE, gl.ONE); sp(C, .16 * rp / h * 1.4, [1., .42, .30], .85 * rv * hid); quad.draw(); } };
let set = false; paint.ready = () => { if (!set) set = ready() && maps >= 2; return set; }; return paint;
}
})();
