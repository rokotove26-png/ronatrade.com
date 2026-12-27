/* RONA Trade — the ribbon film. Own WebGL2 renderer, no external libraries. */
(() => {
'use strict';
const D = document, W = window, film = D.querySelector('[data-film]'); if (!film) return;
const ONE = film.dataset.film || 'hero', HOME = ONE === 'hero'; // which scene this page shows
const FILE = location.protocol === 'file:', BASE = D.currentScript.src.replace(/[^/]*$/, '');
const RTL = D.documentElement.dir === 'rtl' ? 1 : 0, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, phone = matchMedia('(max-width: 820px)');
const cv = film.querySelector('canvas'), gl = cv.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
if (!gl) { D.documentElement.classList.remove('intro'); film.classList.add('flat'); film.dataset.tone = 'dark'; return; }
const { sin, cos, PI, min, max, abs, sqrt, hypot, floor } = Math;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const smr = t => t * t * t * (t * (t * 6 - 15) + 10), outc = t => 1 - Math.pow(1 - t, 4);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nrm = a => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
const look = (e, t) => { const z = nrm(sub(e, t)), x = nrm(cross([0, 1, 0], z)), y = cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]); };
const persp = (f, a, ox, oy) => { const k = 1 / Math.tan(f / 2), n = .08, r = 90; return new Float32Array([k / a, 0, 0, 0, 0, k, 0, 0, -ox, -oy, (r + n) / (n - r), -1, 0, 0, 2 * r * n / (n - r), 0]); };
const ortho = (s, n, r) => new Float32Array([1 / s, 0, 0, 0, 0, 1 / s, 0, 0, 0, 0, -2 / (r - n), 0, 0, 0, -(r + n) / (r - n), 1]);
const trs = (x, y, z, s, ry = 0, sy = s) => { const c = cos(ry), n = sin(ry); return new Float32Array([c * s, 0, -n * s, 0, 0, sy, 0, 0, n * s, 0, c * s, 0, x, y, z, 1]); };

/* ── shaders ─────────────────────────────────────────────────────────── */
const H = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2DShadow;\n';
const NOI = `float h1(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){return ns(p)*.6+ns(p*2.1+3.)*.28+ns(p*4.3+7.)*.12;}`;
const ROCK = `vec4 lump(vec3 d){float b=9.;vec3 m=d;float id=0.;for(int i=0;i<34;i++){float f=float(i),y=1.-2.*(f+.5)/34.,a=f*2.39996+1.7*fract(sin(f*7.13)*43.7);vec3 n=normalize(vec3(sqrt(1.-y*y)*cos(a),y+.5*(fract(sin(f*3.7)*91.7)-.5),sqrt(1.-y*y)*sin(a)));float h=.74+.30*fract(sin(f*12.98)*437.5),q=dot(d,n);if(q>.05){float r=h/q;if(r<b){b=r;m=n;id=f;}}}return vec4(m,b+floor(id)*10.);}`;
const SHD = `uniform sampler2DShadow SM;uniform mat4 LV;uniform float SR;
float shade(vec3 w,float soft,float bias){vec4 q=LV*vec4(w,1.);vec3 s=q.xyz*.5+.5;if(s.x<0.||s.x>1.||s.y<0.||s.y>1.||s.z>1.)return 1.;float a=0.;float r=6.283*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));
 float K=soft/SR;vec2 u=vec2(cos(r),sin(r))*K;a=texture(SM,vec3(s.xy+u,s.z-bias))+texture(SM,vec3(s.xy-u,s.z-bias))+texture(SM,vec3(s.xy+vec2(-u.y,u.x),s.z-bias))+texture(SM,vec3(s.xy+vec2(u.y,-u.x),s.z-bias));if(a<.004||a>3.996)return a*.25;
 for(int i=0;i<12;i++){float k=sqrt((float(i)+.5)/13.)*K,t=float(i)*2.39996+r+.8;a+=texture(SM,vec3(s.xy+vec2(cos(t),sin(t))*k,s.z-bias));}return a/16.;}`;
const ENV = `float bx(vec2 q,vec2 c,vec2 h,float e){vec2 d=abs(q-c)-h;return (1.-smoothstep(-e,e,d.x))*(1.-smoothstep(-e,e,d.y));}
vec3 env(vec3 d,float r){float e=.05+r*.9;vec3 c=mix(vec3(.030,.036,.047),vec3(.15,.175,.22),smoothstep(-.35,1.,d.y));
 if(d.y>.02){vec2 q=d.xz/d.y;c+=vec3(1.,1.02,1.06)*1.5*bx(vec2(q.x-q.y*.6,q.y),vec2(-.35,.5),vec2(1.5,.32),e);c+=vec3(.9,.95,1.)*.5*bx(vec2(q.x-q.y*.6,q.y),vec2(.4,-1.3),vec2(2.4,.18),e);}
 if(d.x<-.05){vec2 q=d.zy/-d.x;c+=vec3(1.,.98,.96)*1.15*bx(vec2(q.x+q.y*.6,q.y),vec2(.55,.35),vec2(.22,1.1),e);}
 if(d.x>.05){vec2 q=d.zy/d.x;c+=vec3(.8,.9,1.)*.8*bx(vec2(q.x-q.y*.6,q.y),vec2(-.3,.3),vec2(.13,1.2),e);}
 c+=vec3(.5,.03,.02)*smoothstep(.0,-.9,d.y)*.35;return c;}`;
const VS = H + `in vec3 p,n;in vec4 c;uniform mat4 VP,M;uniform float gap,mir,blob,rock,t;out vec3 w,N,o;out vec4 k;${NOI}${ROCK}
vec3 dsp(vec3 q){float a=ns(q*2.1+vec3(0.,-t*.55,t*.3))-.5,b=ns(q*4.6+vec3(t*.4,-t*.9,0.))-.5;vec3 d=normalize(q+vec3(0.,.0001,0.));vec3 z=q+d*(a*.42+b*.10)*blob;if(rock>.01)z=mix(z,d*mod(lump(d).w,10.)*vec3(.90,.98,.90),rock);return z;}
void main(){vec3 q=p,m=n;if(blob>.001){vec3 a=normalize(cross(n,abs(n.y)<.9?vec3(0,1,0):vec3(1,0,0))),b=cross(n,a);float e=.02;q=dsp(p);vec3 u=dsp(p+a*e)-q,v=dsp(p+b*e)-q;m=normalize(cross(u,v));if(dot(m,n)<0.)m=-m;}
 o=q;vec4 W=M*vec4(q,1.);W.x+=float(gl_InstanceID)*gap;w=W.xyz;N=normalize(mat3(M)*m);k=c;vec4 P=W;if(mir>.5)P.y=-P.y;gl_Position=VP*P;}`;
const FS = H + `in vec3 w,N,o;in vec4 k;uniform vec3 E,L,A,B;uniform float kind,rock,t,mir,fade,logo,wide;uniform sampler2D DEC;uniform mat4 M;out vec4 O;${NOI}${ROCK}${SHD}${ENV}
void main(){vec3 n=normalize(N),v=normalize(E-w);if(mir>.5)v=normalize(vec3(E.x,-E.y,E.z)-w);if(kind>2.5&&rock>.01){vec4 z=lump(normalize(o/vec3(.90,.98,.90)));vec3 g=vec3(ns(o*9.),ns(o*9.+5.),ns(o*9.+9.))-.5+.7*(vec3(ns(o*26.),ns(o*26.+5.),ns(o*26.+9.))-.5);n=normalize(mix(n,normalize(mat3(M)*z.xyz)+g*.34,rock));}
 if(dot(n,v)<0.)n=-n;float nv=clamp(dot(n,v),0.,1.),nl=dot(n,L),fr=pow(1.-nv,5.);vec3 r=reflect(-v,n);vec3 col;
 float sh=mir>.5?1.:shade(w+n*(kind<1.5?.030:.018),kind<1.5?.050:.03,.0032);
 if(kind<1.5){ /* ribbon */
  float d=clamp(nl,0.,1.)*sh;vec3 base=vec3(1.,.004,.0);
  col=base*(.34+.30*nv+.52*d);col=mix(col,vec3(.36,0.,.0),(1.-sh)*.50*smoothstep(-.1,.4,nl));vec3 e=env(r,.16);col+=e*(.030+.75*fr)*mix(.35,1.,sh);col+=vec3(1.,.72,.66)*pow(clamp(dot(n,normalize(L+v)),0.,1.),46.)*.26*sh;
 }else if(kind<2.5){ /* rolling stock: k.rgb paint, k.a: 0 metal, 1 tank */
  vec3 base=k.rgb;float ro=.34,sp=.20;
  if(k.a>.5){ro=.10;sp=.17;float x=o.x,y=o.y;float s=x-.6*(y-2.95);base=vec3(.085,.105,.135);float aa=fwidth(s);float R1=smoothstep(-aa,aa,s-6.55)*smoothstep(-aa,aa,8.55-s);float R2=smoothstep(-aa,aa,s-8.95)*smoothstep(-aa,aa,9.25-s);base=mix(base,vec3(.86,.004,0.),R1);base=mix(base,vec3(.80,.83,.87),R2);
   if(logo>.5&&abs(n.z)>.05){float X=n.z>0.?x:12.02-x;vec2 u=vec2((X-1.42)/3.62,1.-(y-2.08)/1.75);if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.){vec4 T=texture(DEC,u);base=mix(base,T.rgb/max(T.a,.001),T.a);}}
   float st=min(abs(fract((x-.45)/2.42)-.5),1.);base*=1.-.35*(1.-smoothstep(.0,.012,abs(abs(fract((x-.45)/2.42)-.5)-.49)));}
  float d=clamp(nl,0.,1.)*sh;col=base*(.36+.95*d);vec3 e=env(r,ro);col+=e*(sp+.7*fr)*mix(.45,1.,sh);col*=mix(.42,1.,smoothstep(-.02,.16,w.y-wide));
 }else{ /* drop and products */
  vec3 q=o*1.7+vec3(0.,-t*.22,t*.1);float f=fb(q+fb(q*1.3+2.)*1.6);vec3 a=A,b=B;float g=smoothstep(.30,.72,f);
  if(rock>.01){float id=floor(lump(normalize(o/vec3(.90,.98,.90))).w/10.);float c=fract(sin(id*5.77)*71.3);g=mix(g,smoothstep(.55,.62,c+(ns(o*5.)-.5)*.34)*(.72+.38*ns(o*18.)),rock);}
  col=mix(a,b,g)*(.42+.70*clamp(nl*.6+.4,0.,1.)*mix(.6,1.,sh));col+=b*pow(1.-nv,2.2)*.55*(1.-rock);vec3 e=env(r,mix(.03,.4,rock));col+=e*mix(.20+.95*fr,.10+.3*fr,rock);col+=vec3(1.)*pow(clamp(dot(n,normalize(L+v)),0.,1.),mix(160.,18.,rock))*mix(.9,.15,rock);
 }
 if(mir>.5){float h=clamp(w.y,0.,4.);col*=exp(-h*1.5);}
 O=vec4(min(col,vec3(1.)),fade);}`;
/* background: graphite planes cut on the slant of the R, white facet with the logo, white sill, floor */
const BV = H + 'in vec2 a;out vec2 s;void main(){s=a;gl_Position=vec4(a,.99999,1.);}';
const BF = H + `in vec2 s;out vec4 O;uniform mat4 IV;uniform vec3 E;uniform vec2 R;uniform float rtl,t,fac,sill,sillY,facW,facH,flr,wall,glow,px,part;${NOI}${SHD}
vec3 dir(){vec4 a=IV*vec4(s,-1.,1.),b=IV*vec4(s,1.,1.);return normalize(b.xyz/b.w-a.xyz/a.w);}
float edge(float x,float w){return smoothstep(-w,w,x);}
void main(){vec2 f=vec2((rtl>.5?-s.x:s.x)*.5+.5,.5-s.y*.5)*R;float H=R.y;vec3 d=dir();
 float y=f.y/H;vec3 g=mix(vec3(.200,.243,.314),vec3(.105,.132,.176),smoothstep(.05,1.,y*.55+f.x/R.x*.5));
 float c1=f.x-(.24*R.x-px*26.)-.6*(f.y),c2=f.x-(.55*R.x-px*60.)-.6*(f.y);float q1=c1/H,q2=c2/H;
 g*=1.-.40*exp(-max(q1,0.)*4.6)*step(0.,q1)*wall;g+=.012*step(0.,q1)*wall;g*=1.-.46*exp(-max(q2,0.)*4.)*step(0.,q2)*wall;g+=.016*step(0.,q2)*wall;
 vec3 deep=mix(vec3(.040,.050,.068),vec3(.135,.168,.222),exp(-pow(abs(s.y-.02)*1.5,1.4))*.85);deep+=vec3(.5,.015,.0)*glow*exp(-length(vec2((s.x-.45)*.8,s.y+.25))*2.4)*.30;
 float sl=fract((f.x-.6*f.y)/H*.55+px*.05);deep*=mix(.80,1.16,1.-pow(1.-sl,2.2));
 vec3 col=mix(deep,g,wall);
 if(wall>.01){float k=(-.55-E.z)/d.z;if(k>0.)col*=mix(1.,.42,(1.-shade(E+d*k,.20,.0))*wall);}
 if(part>.5){ /* floor */
  float k=(0.-E.y)/d.y;if(d.y>=0.||k<0.||flr<.01)discard;vec3 w=E+d*k;float fw=length(w.xz);float a=exp(-fw*.16);float sh=shade(w,.09,.001);vec3 fl=vec3(.060,.072,.094)*mix(.30,1.,sh)*(.5+a);
  vec2 T=vec2(w.x-.6*w.z,w.z);float ln=abs(fract(T.x*.35)-.5);fl+=vec3(.020,.024,.031)*smoothstep(.02,.0,abs(ln-.25)-.24)*a;
  float fre=pow(1.-clamp(-d.y,0.,1.),3.);O=vec4(mix(deep,fl,exp(-k*.055)),flr*mix(.88,.50,fre)*1.);return;}
 float aa=1.2;
 if(sill>.001){float Y=mix(H*1.02,H*sillY,sill);float m=edge(f.y-Y,aa);col*=1.-.34*exp(-max(Y-f.y,0.)/H*26.)*(1.-m);
  float k=(-.30-E.z)/d.z;float sh=shade(E+d*k,.16,.0);vec3 wh=vec3(.985,.988,.992)*mix(.60,1.,sh);wh*=1.-.10*exp(-(f.y-Y)/H*30.);col=mix(col,wh,m);}
 if(fac>.001){float h=H*facH,X=mix(-h*1.2,facW,fac),e=f.x-X-.6*f.y,st=h*.17;float in1=(1.-edge(e-st,aa))*(1.-edge(f.y-h,aa));float dx=max(e-st,0.),dy=max(f.y-h,0.);float out1=exp(-length(vec2(dx*.86,dy*1.1))/h*7.);col*=1.-.52*out1*(1.-in1)*step(f.y,H*mix(1.02,sillY,sill));
  col=mix(col,vec3(.98,.0,.0)*(.92+.08*f.y/h),in1);col=mix(col,vec3(.99),(1.-edge(e,aa))*(1.-edge(f.y-h,aa)));}
 col+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5)-.5)*.010;O=vec4(col,1.);}`;
const DV = H + 'in vec3 p;in vec4 c;uniform mat4 VP,M,LVP;uniform float gap;void main(){vec4 W=M*vec4(p,1.);W.x+=float(gl_InstanceID)*gap;gl_Position=VP*W;}', DF = H + 'out vec4 O;void main(){O=vec4(1.);}';
const PV = H + `in vec4 g;uniform mat4 VP,G;uniform vec3 E;uniform float sz,vis;out vec4 v;void main(){vec4 W=G*vec4(g.xyz,1.);vec3 n=normalize(mat3(G)*g.xyz);float q=dot(n,normalize(E-W.xyz));gl_Position=VP*W;float on=step(.5,g.w);v=vec4(mix(vec3(.55,.62,.73),vec3(1.,.20,.13),on),(.10+max(q,0.)*.9)*mix(.65,1.15,on)*vis);if(q<.0)v.a=0.;gl_PointSize=max(1.4,sz*(on>.5?1.5:1.05)*(.45+q*.65)/gl_Position.w);}`;
const PF = H + 'in vec4 v;out vec4 O;void main(){float d=length(gl_PointCoord-.5);float a=v.a*(1.-smoothstep(.34,.5,d));if(a<.01)discard;O=vec4(v.rgb,a);}';
const AV = H + `in vec4 g;in float s;uniform mat4 VP,G;uniform vec3 E;out vec2 u;out float q;void main(){vec4 W=G*vec4(g.xyz,1.);q=dot(normalize(W.xyz-G[3].xyz),normalize(E-W.xyz));u=vec2(s,g.w);gl_Position=VP*W;}`;
const AF = H + 'in vec2 u;in float q;uniform float t,vis;out vec4 O;void main(){float h=fract(t*.28+u.y*.37)*1.35-.1,k=exp(-abs(u.x-h)*16.)*step(u.x,h+.02);float a=vis*smoothstep(-.12,.12,q)*(.55+k);O=vec4(mix(vec3(1.,.10,.05),vec3(1.,.92,.88),k),a*step(u.x,vis*1.05));}';
const SV = H + 'in vec3 p;uniform mat4 VP,G;out vec3 n,w;void main(){vec4 W=G*vec4(p,1.);n=normalize(mat3(G)*p);w=W.xyz;gl_Position=VP*W;}';
const SF = H + `in vec3 n,w;uniform vec3 E,L;uniform float vis;out vec4 O;${ENV}void main(){vec3 v=normalize(E-w),N=normalize(n);float f=pow(1.-clamp(dot(N,v),0.,1.),3.);vec3 c=vec3(.050,.062,.084)*(.6+.9*clamp(dot(N,L),0.,1.));c+=env(reflect(-v,N),.35)*(.06+.35*f);c+=vec3(1.,.10,.05)*pow(f,1.5)*.9;O=vec4(c,vis);}`;
const HV = H + 'in vec2 a;uniform mat4 VP;uniform vec3 C,X,Y;uniform float r;out vec2 u;void main(){u=a;gl_Position=VP*vec4(C+(X*a.x+Y*a.y)*r,1.);}', HF = H + 'in vec2 u;uniform float vis;out vec4 O;void main(){float d=length(u)*1.5;float a=smoothstep(1.32,1.,d)*smoothstep(.97,1.,d);O=vec4(1.,.10,.05,a*a*a*.42*vis);}';
const LK = [], par = gl.getExtension('KHR_parallel_shader_compile'); // the driver prepares all shaders at once, the page stays responsive
const ready = () => { if (!LK.length) return true; if (par && !LK.every(p => gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR))) return false; for (const p of LK.splice(0)) if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.error('link', gl.getProgramInfoLog(p)); for (const o of gl.getAttachedShaders(p)) if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error('shader', gl.getShaderInfoLog(o)); } return true; };
const prog = (v, f, at) => { const p = gl.createProgram(); for (const [T, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(T); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); } at.forEach((a, i) => gl.bindAttribLocation(p, i, a)); gl.linkProgram(p); LK.push(p); const c = {}, u = n => n in c ? c[n] : (c[n] = gl.getUniformLocation(p, n));
  return { on() { gl.useProgram(p); return this; }, f(n, ...v) { gl['uniform' + v.length + 'f'](u(n), ...v); return this; }, i(n, v) { gl.uniform1i(u(n), v); return this; }, m(n, v) { gl.uniformMatrix4fv(u(n), false, v); return this; } }; };
const PM = prog(VS, FS, ['p', 'n', 'c']), PB = prog(BV, BF, ['a']), PD = prog(DV, DF, ['p', 'n', 'c']), GEO = ONE === 'geo', PP = GEO && prog(PV, PF, ['g']), PA = GEO && prog(AV, AF, ['g', 's']), PS = GEO && prog(SV, SF, ['p']), PH = GEO && prog(HV, HF, ['a']);
const mesh = (parts, idx, dyn) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); const bs = parts.map(([d, n], i) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, dyn ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 0, 0); return b; }); if (idx) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW); } gl.bindVertexArray(null); const n = idx ? idx.length : parts[0][0].length / parts[0][1];
  return { bs, draw(c = 1, mode = gl.TRIANGLES) { gl.bindVertexArray(v); if (idx) gl.drawElementsInstanced(mode, n, gl.UNSIGNED_INT, 0, c); else gl.drawArrays(mode, 0, n); }, set(i, d) { gl.bindBuffer(gl.ARRAY_BUFFER, bs[i]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d); } }; };

/* ── the mark: five folds of the ribbon, traced from the RONA logo ────── */
const LX = 475, LY = 1184, LS = 1 / 512, px2 = ([x, y]) => [(x - LX) * LS, (LY - y) * LS];
const curve = (pts, n) => { const P = pts.map(px2), q = []; for (let i = 0; i < P.length - 1; i++) { const a = P[max(0, i - 1)], b = P[i], c = P[i + 1], d = P[min(P.length - 1, i + 2)]; for (let k = 0; k < 14; k++) { const t = k / 14, t2 = t * t, t3 = t2 * t; q.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3))); } } q.push(P[P.length - 1]);
  const L = [0]; for (let i = 1; i < q.length; i++) L.push(L[i - 1] + hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1])); const o = []; let j = 0; for (let i = 0; i <= n; i++) { const s = L[L.length - 1] * i / n; while (j < L.length - 2 && L[j + 1] < s) j++; const k = (s - L[j]) / (L[j + 1] - L[j] || 1); o.push([mix(q[j][0], q[j + 1][0], k), mix(q[j][1], q[j + 1][1], k)]); } return o; };
const NU = 40, NV = 10;
const FOLDS = [ // inner edge, outer edge, start seam, end seam, z at start / end, share of the length
  [[[118, 488], [150, 435], [200, 380], [270, 335], [350, 318], [383, 320]], [[116, 482], [135, 405], [180, 300], [240, 235], [330, 182], [470, 160], [590, 181], [650, 207]], [[118, 488], [116, 482]], [[383, 320], [500, 248], [580, 218], [650, 207]], .03, .16, .24],
  [[[345, 318], [383, 320], [450, 338], [508, 377]], [[592, 182], [650, 207], [740, 285], [800, 380], [828, 470], [832, 535]], [[345, 318], [460, 235], [592, 182]], [[508, 377], [610, 390], [735, 450], [832, 535]], .03, .16, .17],
  [[[474, 352], [508, 377], [550, 440], [569, 505], [570, 530], [566, 570]], [[822, 440], [832, 505], [828, 560], [800, 650], [740, 748], [677, 800], [640, 822]], [[474, 352], [650, 370], [822, 440]], [[566, 570], [630, 690], [640, 822]], .03, .03, .17],
  [[[570, 522], [566, 570], [540, 622], [495, 660], [430, 683], [350, 692], [310, 694], [294, 712], [310, 750], [383, 870]], [[677, 800], [645, 820], [610, 836]], [[570, 522], [625, 610], [663, 705], [677, 800]], [[383, 870], [500, 862], [610, 836]], .17, .17, .19],
  [[[335, 792], [383, 870], [480, 1030], [578, 1184]], [[566, 772], [610, 836], [700, 970], [790, 1102], [835, 1183]], [[335, 792], [450, 790], [566, 772]], [[578, 1184], [700, 1184], [835, 1183]], .04, .13, .23],
];
const TUCK = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 0]], GRID = []; { let s0 = 0; for (const [fi, [a, b, c, d, z0, z1, len]] of FOLDS.entries()) { const A = curve(a, NU), B = curve(b, NU), C = curve(c, NV), E = curve(d, NV); for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) { const u = i / NU, hid = max(TUCK[fi][0] ? 1 - u / .16 : 0, TUCK[fi][1] ? 1 - (1 - u) / .16 : 0, 0), v = mix(j / NV, .5, .13 * hid), p = [0, 1].map(k => (1 - v) * A[i][k] + v * B[i][k] + (1 - u) * C[j][k] + u * E[j][k] - ((1 - u) * (1 - v) * A[0][k] + (1 - u) * v * B[0][k] + u * (1 - v) * A[NU][k] + u * v * B[NU][k])); const z = mix(z0, z1, u * u * (3 - 2 * u)) - .045 * (2 * v - 1) ** 2 * (.3 + .7 * sin(u * PI)); GRID.push(p[0], p[1], z - .012 * hid, s0 + u * len, j / NV); } s0 += len; } }
const GN = GRID.length / 5, SH = {
  logo: (s, v, g) => { const x = g[0], z = g[2] * ST.deep, c = cos(ST.yaw), n = sin(ST.yaw); return [x * c + z * n, g[1], -x * n + z * c]; },
  fly: (s, v) => { const a = s * 9 - 1.5, r = 1.1 + s * 2.2; return [-3.2 + cos(a) * r * .6 + s * 2.4, 1.2 + sin(a) * r * .55 + (v - .5) * .5 * cos(a * .7), 1.4 - s * 3.4 + (v - .5) * .6 * sin(a * .7)]; },
  far: (s, v) => [-7 - s * 7, 2.6 + sin(s * 5) * .8 + (v - .5) * .5, -1.5 - s * 4],
  track: (s, v) => [(s - .5) * 34, .012, (.5 - v) * .50],
  swirl: (s, v) => { const a = .58 + s * 8.27 + .16 * sin(ST.t * .35), r = 1.02 + .34 * sin(s * PI), y = 1.02 + (s - .5) * 2.75 + .05 * sin(a + ST.t * .6), w = .46 * sin(PI * clamp(s * .97 + .015)) + .02, tl = .55 + .3 * sin(a * .5 + ST.t * .3); return [cos(a) * (r + (v - .5) * w * sin(tl)), y + (v - .5) * w * cos(tl), sin(a) * (r + (v - .5) * w * sin(tl))]; },
  orbit: (s, v) => { const a = s * PI * 2.0 * 1.12 - 2.6 + ST.t * .10, r = 1.50 + .06 * sin(a * 2), w = .30 * sin(PI * clamp(s * .98 + .01)) + .01, k = a * .5 + .4, x = cos(a) * (r + (v - .5) * w * cos(k)), z = sin(a) * (r + (v - .5) * w * cos(k)), y = (v - .5) * w * sin(k), q = .30, X = x * cos(q) - y * sin(q), Y = x * sin(q) + y * cos(q), e = .46; return [X, 1.08 + Y * cos(e) - z * sin(e), Y * sin(e) + z * cos(e)]; },
};
const TH = .013, PN = (NU + 1) * (NV + 1), PV_ = PN * 2 + (NU + 1) * 4 + (NV + 1) * 4, rp = new Float32Array(PV_ * 5 * 3), rn = new Float32Array(PV_ * 5 * 3), rc = new Float32Array(PV_ * 5 * 4).fill(1), ri = [];
for (let f = 0; f < 5; f++) { const o = f * PV_, q = (a, b, c, d) => ri.push(a, b, c, c, b, d), id = (i, j) => i * (NV + 1) + j; for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { q(o + id(i, j), o + id(i + 1, j), o + id(i, j + 1), o + id(i + 1, j + 1)); q(o + PN + id(i, j), o + PN + id(i, j + 1), o + PN + id(i + 1, j), o + PN + id(i + 1, j + 1)); }
  const e = o + PN * 2; for (let i = 0; i < NU; i++) for (const k of [0, 2]) q(e + i * 4 + k, e + i * 4 + 4 + k, e + i * 4 + 1 + k, e + i * 4 + 5 + k); const c = e + (NU + 1) * 4; for (let j = 0; j < NV; j++) for (const k of [0, 2]) q(c + j * 4 + k, c + j * 4 + 4 + k, c + j * 4 + 1 + k, c + j * 4 + 5 + k); }
const ribbon = mesh([[rp, 3], [rn, 3], [rc, 4]], ri, true), tmp = new Float32Array(GN * 3);
const bend = (a, b, k) => { // shapes a → b, the fold runs along the ribbon
  const A = SH[a], B = SH[b], g = [0, 0, 0], lag = a === 'fly' ? .55 : .9; for (let i = 0; i < GN; i++) { const s = GRID[i * 5 + 3], v = GRID[i * 5 + 4]; g[0] = GRID[i * 5]; g[1] = GRID[i * 5 + 1]; g[2] = GRID[i * 5 + 2]; const h = b === 'logo' ? s : 1 - s, m = smr(clamp(k * (1 + lag) - h * lag)); let x, y, z; if (m <= 0) [x, y, z] = A(s, v, g); else if (m >= 1) [x, y, z] = B(s, v, g); else { const p = A(s, v, g), q = B(s, v, g), r = sin(m * PI); x = mix(p[0], q[0], m); y = mix(p[1], q[1], m) + r * .22 * sin(s * 9); z = mix(p[2], q[2], m) + r * (.55 + .35 * cos(s * 7)); } tmp[i * 3] = x; tmp[i * 3 + 1] = y; tmp[i * 3 + 2] = z; }
  const P = (f, i, j) => { const o = (f * PN + i * (NV + 1) + j) * 3; return [tmp[o], tmp[o + 1], tmp[o + 2]]; }, put = (k, p, n, d, m = n) => { k *= 3; rp[k] = p[0] + n[0] * d; rp[k + 1] = p[1] + n[1] * d; rp[k + 2] = p[2] + n[2] * d; rn[k] = m[0]; rn[k + 1] = m[1]; rn[k + 2] = m[2]; };
  for (let f = 0; f < 5; f++) { const o = f * PV_, e = o + PN * 2, c = e + (NU + 1) * 4; for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) { const p = P(f, i, j), i0 = max(0, i - 1), i1 = min(NU, i + 1), j0 = max(0, j - 1), j1 = min(NV, j + 1); let du = sub(P(f, i1, j), P(f, i0, j)), dv = sub(P(f, i, j1), P(f, i, j0)); if (hypot(...dv) < 1e-4) dv = sub(P(f, min(NU, i + 3), j1), P(f, min(NU, i + 3), j0)); const n = nrm(cross(du, dv)), id = i * (NV + 1) + j; put(o + id, p, n, TH); put(o + PN + id, p, n, -TH, [-n[0], -n[1], -n[2]]);
      if (j === 0 || j === NV) { const m = nrm(j ? dv : [-dv[0], -dv[1], -dv[2]]), k = e + i * 4 + (j ? 2 : 0); put(k, p, n, TH, m); put(k + 1, p, n, -TH, m); } if (i === 0 || i === NU) { const m = nrm(i ? du : [-du[0], -du[1], -du[2]]), k = c + j * 4 + (i ? 2 : 0); put(k, p, n, TH, m); put(k + 1, p, n, -TH, m); } } }
  ribbon.set(0, rp); ribbon.set(1, rn); };

/* ── tank wagon, metres ──────────────────────────────────────────────── */
const wagon = (() => { const p = [], n = [], c = [], x = []; const V = (a, b, k) => { p.push(...a); n.push(...b); c.push(...k); return p.length / 3 - 1; };
  const lathe = (prof, seg, k, ax = 'x', o = [0, 0, 0]) => { const st = p.length / 3; prof.forEach(([a, r], i) => { const q = prof[max(0, i - 1)], w = prof[min(prof.length - 1, i + 1)], tx = w[0] - q[0], tr = w[1] - q[1], l = hypot(tx, tr) || 1; for (let j = 0; j <= seg; j++) { const t = j / seg * 2 * PI, s = sin(t), e = cos(t), na = -tr / l, nr = tx / l; V(ax === 'x' ? [o[0] + a, o[1] + r * e, o[2] + r * s] : ax === 'z' ? [o[0] + r * e, o[1] + r * s, o[2] + a] : [o[0] + r * s, o[1] + a, o[2] + r * e], ax === 'x' ? [na, nr * e, nr * s] : ax === 'z' ? [nr * e, nr * s, na] : [nr * s, na, nr * e], k); } }); for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < seg; j++) { const a = st + i * (seg + 1) + j, b = a + seg + 1; x.push(a, b, a + 1, a + 1, b, b + 1); } };
  const box = (x0, x1, y0, y1, z0, z1, k) => { for (const [ax, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) { const lo = [x0, y0, z0], hi = [x1, y1, z1], b = (ax + 1) % 3, d = (ax + 2) % 3, q = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([e, f]) => { const r = [0, 0, 0]; r[ax] = s > 0 ? hi[ax] : lo[ax]; r[b] = e ? hi[b] : lo[b]; r[d] = f ? hi[d] : lo[d]; const m = [0, 0, 0]; m[ax] = s; return V(r, m, k); }); x.push(q[0], q[1], q[2], q[2], q[1], q[3]); } };
  const DK = [.10, .118, .145, 0], ST_ = [.36, .40, .46, 0], RD = [.86, .01, 0, 0], T = [0, 0, 0, 1], CY = 2.95, R = 1.5;
  const prof = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * PI / 2; prof.push([.62 + .62 * (1 - cos(a)), R * sin(a)]); } for (const q of [3.6, 6.01, 8.42]) prof.push([q, R]); for (let i = 12; i >= 0; i--) { const a = i / 12 * PI / 2; prof.push([11.40 - .62 * (1 - cos(a)), R * sin(a)]); } lathe(prof, 44, T, 'x', [0, CY, 0]);
  for (const q of [2.35, 4.2, 7.82, 9.67]) lathe([[-.05, R + .001], [-.05, R + .035], [.05, R + .035], [.05, R + .001]], 36, ST_, 'x', [q, CY, 0]);
  lathe([[0, .52], [.34, .52], [.34, .58], [.42, .58], [.46, .0]], 28, ST_, 'y', [6.01, CY + R - .04, 0]);
  box(4.5, 5.35, CY + R + .02, CY + R + .06, -.62, .62, ST_); box(6.67, 7.52, CY + R + .02, CY + R + .06, -.62, .62, ST_);
  for (const z of [-.6, .6]) { for (const a of [4.5, 5.33, 6.69, 7.5]) box(a - .02, a + .02, CY + R + .02, CY + R + .82, z - .02, z + .02, ST_); for (const h of [.42, .80]) { box(4.5, 5.35, CY + R + h - .018, CY + R + h + .018, z - .018, z + .018, ST_); box(6.67, 7.52, CY + R + h - .018, CY + R + h + .018, z - .018, z + .018, ST_); } }
  for (const z of [-1, 1]) { for (const a of [5.83, 6.19]) box(a - .025, a + .025, 1.2, CY + R + .02, z * 1.58 - .025, z * 1.58 + .025, ST_); for (let y = 1.4; y < CY + R; y += .3) box(5.83, 6.19, y - .018, y + .018, z * 1.58 - .018, z * 1.58 + .018, ST_); box(5.83, 6.19, CY + R - .02, CY + R + .02, min(z * .5, z * 1.6), max(z * .5, z * 1.6), ST_); }
  box(.42, 11.6, .98, 1.26, -.42, .42, DK); for (const z of [-1.32, 1.20]) box(.42, 11.6, 1.06, 1.22, z, z + .12, RD); for (const a of [.42, 11.44]) box(a, a + .16, .94, 1.3, -1.45, 1.45, DK);
  for (const a of [1.9, 9.3]) box(a, a + .8, 1.2, 1.75, -1.05, 1.05, DK); box(-.05, .45, .96, 1.18, -.13, .13, DK); box(11.6, 12.1, .96, 1.18, -.13, .13, DK);
  for (const b of [2.11, 9.91]) { for (const z of [-1.02, .88]) { box(b - 1.25, b + 1.25, .50, .72, z, z + .14, DK); box(b - .42, b + .42, .28, .84, z, z + .14, DK); for (const q of [-.22, 0, .22]) lathe([[0, .075], [.34, .075]], 10, ST_, 'y', [b + q, .36, z + (z > 0 ? .19 : -.05)]); } for (const w of [-.925, .925]) { lathe([[-.95, .09], [.95, .09]], 10, ST_, 'z', [b + w, .475, 0]); for (const z of [-.80, .80]) { const s = z > 0 ? 1 : -1; lathe([[-.07, .0], [-.07, .42], [-.065, .475], [.065, .475], [.07, .42], [.07, .0]], 20, [.24, .265, .30, 0], 'z', [b + w, .475, z]); lathe([[-.02, .0], [-.02, .16], [.10, .15], [.11, 0]], 14, DK, 'z', [b + w, .475, z + s * .06]); } } }
  return mesh([[new Float32Array(p), 3], [new Float32Array(n), 3], [new Float32Array(c), 4]], x); })();
const rails = (() => { const p = [], n = [], c = [], x = []; const q = (P, N, C) => { const o = p.length / 3; P.forEach(a => { p.push(...a); n.push(...N); c.push(...C); }); x.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }; for (const z of [-.8, .8]) { const a = -400, b = 400, h = .0, w = .055, l = -.20; q([[a, h, z - w], [b, h, z - w], [a, h, z + w], [b, h, z + w]], [0, 1, 0], [.62, .66, .72, 0]); for (const s of [-1, 1]) q([[a, l, z + s * w], [b, l, z + s * w], [a, h, z + s * w], [b, h, z + s * w]], [0, 0, s], [.30, .33, .38, 0]); } for (let i = -330; i < 330; i++) { const a = i * 1.2; q([[a, -.17, -1.35], [a + .34, -.17, -1.35], [a, -.17, 1.35], [a + .34, -.17, 1.35]], [0, 1, 0], [.045, .05, .06, 0]); q([[a, -.30, 1.35], [a + .34, -.30, 1.35], [a, -.17, 1.35], [a + .34, -.17, 1.35]], [0, 0, 1], [.05, .055, .065, 0]); } return mesh([[new Float32Array(p), 3], [new Float32Array(n), 3], [new Float32Array(c), 4]], x); })();
/* drop from the logo, unit height about its middle */
const dropM = (() => { const p = [], n = [], c = [], x = [], N = 72, S = 96, prof = []; for (let i = 0; i <= N; i++) { const a = i / N * PI, y = -cos(a), r = sin(a) * Math.pow((1 - y * .92) / 1.92 + .0, .62) * 1.02; prof.push([r * .80, y]); } prof.forEach(([r, y], i) => { const a = prof[max(0, i - 1)], b = prof[min(N, i + 1)], tr = b[0] - a[0], ty = b[1] - a[1], l = hypot(tr, ty) || 1; for (let j = 0; j <= S; j++) { const t = j / S * 2 * PI; p.push(r * sin(t), y, r * cos(t)); n.push(ty / l * sin(t), -tr / l, ty / l * cos(t)); c.push(1, 1, 1, 1); } }); for (let i = 0; i < N; i++) for (let j = 0; j < S; j++) { const a = i * (S + 1) + j, b = a + S + 1; x.push(a, a + 1, b, b, a + 1, b + 1); } return mesh([[new Float32Array(p), 3], [new Float32Array(n), 3], [new Float32Array(c), 4]], x); })();
const quad = mesh([[new Float32Array([-1, -1, 3, -1, -1, 3]), 2]]), halo = mesh([[new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]).map(v => v * 1), 2]], [0, 1, 2, 2, 1, 3]);
/* globe */
const rad = PI / 180, vec = (lo, la) => [cos(la * rad) * sin(lo * rad), sin(la * rad), cos(la * rad) * cos(lo * rad)];
const GL = ONE !== 'geo' ? null : (() => { const b = atob(W.RONA_GEO.globe), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); const r = new Int16Array(u.buffer), P = []; for (let i = 0; i < r.length; i += 3) P.push(...vec(r[i] / 100, r[i + 1] / 100).map(v => v * 1.004), r[i + 2] ? 1 : 0); const PL = { yeysk: [38.27, 46.71], rostov: [39.72, 47.23], by: [28, 53.5], md: [28.6, 47.1], ge: [43.6, 42.1], am: [44.9, 40.2], az: [48, 40.4], kz: [67, 48.4], uz: [63.6, 41.9], kg: [74.6, 41.5], tj: [71, 38.7], tm: [59.2, 39.3] };
  const A = [], S = [], I = []; [['yeysk', 'by'], ['rostov', 'md'], ['rostov', 'ge'], ['ge', 'am'], ['rostov', 'az'], ['rostov', 'kz'], ['kz', 'kg'], ['rostov', 'uz'], ['uz', 'tj'], ['rostov', 'tm']].forEach(([a, b], q) => { const X = vec(...PL[a]), Y = vec(...PL[b]), w = Math.acos(clamp(dot(X, Y), -1, 1)), at = s => { const p = sin((1 - s) * w) / sin(w), r = sin(s * w) / sin(w), h = 1.004 + sin(s * PI) * (.02 + w * .32); return [0, 1, 2].map(j => (X[j] * p + Y[j] * r) * h); }; const side = nrm(cross(X, Y)); for (let k = 0; k <= 40; k++) { const s = k / 40, c = at(s), up = nrm(c), o = A.length / 4; for (let j = 0; j < 5; j++) { const t = j / 5 * 2 * PI; A.push(...[0, 1, 2].map(i => c[i] + (side[i] * cos(t) + up[i] * sin(t)) * .0048), q); S.push(s); } if (k < 40) for (let j = 0; j < 5; j++) { const e = o + j, f = o + (j + 1) % 5; I.push(e, f, e + 5, e + 5, f, f + 5); } } });
  const p = [], x = []; for (let i = 0; i <= 48; i++) for (let j = 0; j <= 72; j++) p.push(...vec(j * 5, i * 3.75 - 90)); for (let i = 0; i < 48; i++) for (let j = 0; j < 72; j++) { const a = i * 73 + j; x.push(a, a + 1, a + 73, a + 73, a + 1, a + 74); }
  return { pts: mesh([[new Float32Array(P), 4]]), arcs: mesh([[new Float32Array(A), 4], [new Float32Array(S), 1]], I), ball: mesh([[new Float32Array(p), 3]], x) }; })();

/* ── shadow map, logo decal ──────────────────────────────────────────── */
const SR = 1024, st = gl.createTexture(), fb = gl.createFramebuffer(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, st); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SR, SR); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, st, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
let decal = 0; const dt_ = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, dt_); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
{ const im = new Image(), up = () => { im.onload = () => { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, dt_); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const e = gl.getExtension('EXT_texture_filter_anisotropic'); if (e) gl.texParameterf(gl.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, 8); decal = 1; if (calm) once(); }; im.src = FILE ? W.RONA_IMG['logo-w'] : BASE + 'img/logo-w.webp'; }; W.RONA_IMG = W.RONA_IMG || {}; if (FILE) { const s = D.createElement('script'); s.src = BASE + 'preview/logo-w.js'; s.onload = up; D.head.append(s); } else up(); }

/* ── the opening: the drop, the ribbon round it, the train, the sign of the three directions, the home page ── */
const TI = 4.7, OUT = 1.1, ini = D.querySelector('.ini'); let it = HOME && ini && !calm && D.documentElement.classList.contains('intro') ? 0 : 99, wall0 = 0;
const IK = m => ({
  a: { e: [0, 1.5, m ? 9.6 : 5.9], g: [0, 1.08, 0], f: 33, ox: 0, oy: m ? .06 : .02, yaw: 0, wall: 0, sill: 0, fac: 0, flr: 1, gw: .6, d: [0, 1.06, 0, .82, .24], gb: 0, tr: 0 },
  b: { e: [m ? 2.5 : 2.9, .40, m ? 2.6 : 1.75], g: [-1.2, .36, 0], f: m ? 46 : 42, ox: 0, oy: m ? .02 : -.04, yaw: -1.5, wall: 0, sill: 0, fac: 0, flr: 1, gw: .8, d: [0, 3.6, 0, .3, .3], gb: 0, tr: 2 },
  c: { e: [0, 1.0, m ? 9.2 : 6.0], g: [0, 1.0, 0], f: 33, ox: 0, oy: m ? .12 : .17, yaw: 0, wall: 0, sill: 0, fac: 0, flr: 1, gw: 1, d: [-.684, .652, .07, .262, 0], gb: 0, tr: 0 } });
const opening = t => { const K = IK(phone.matches), go = (a, z) => clamp((t - a) / (z - a)); let q; K.a.e[2] *= 1.3 - .3 * outc(go(0, 1.9));
  if (t < 1.7) return [K.a, 'far', 'swirl', go(-.25, 1.6)];
  if (t < 2.6) return [lerp(K.a, K.b, smr(q = go(1.7, 2.6))), 'swirl', 'track', q];
  if (t < 3.15) return [K.b, 'track', 'track', 1];
  if (t < 4.1) return [lerp(K.b, K.c, smr(q = go(3.15, 4.1))), 'track', 'logo', q];
  const h = lerp(K.c, KEY(phone.matches).hero, smr(go(TI, TI + OUT))); h.flr = 1 - smr(go(TI, TI + .4)); return [h, 'logo', 'logo', 1, 'hero', 'hero', 1]; };
const enter = () => { D.documentElement.classList.remove('intro'); ini.dataset.s = 9; film.classList.add('quick'); setTimeout(() => ini.remove(), 900); W.dispatchEvent(new Event('scroll')); };
const skip = () => { if (it >= TI || cv.dataset.cut) return; cv.dataset.cut = 1; cv.classList.remove('in'); setTimeout(() => { it = TI; delete cv.dataset.cut; }, 260); };
if (it < 9) { ini.querySelector('button').addEventListener('click', skip); W.addEventListener('keydown', e => { if (it < TI && /^(Escape|Enter| )$/.test(e.key)) { e.preventDefault(); skip(); } }); } else if (ini) { D.documentElement.classList.remove('intro'); ini.remove(); }

/* ── screenplay: each page has one scene; on inner pages the ribbon R turns into it ── */
const FOOT = 20;
const ST = { t: 0, yaw: 0, deep: 1.25 }, hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), PR = [...film.querySelectorAll('[data-a]')], COL = PR.map(e => [hex(e.dataset.a), hex(e.dataset.b), e.dataset.rock ? 1 : 0]);
const KEY = (m) => ({ // eye, target, fov, ox, oy, yaw, wall, sill, facet, floor, glow, drop [x y z scale blob], globe
  hero: { e: [0, 1.0, m ? 7.2 : 4.55], g: [0, 1.0, 0], f: 33, ox: m ? (RTL ? .62 : .30) : RTL ? .60 : .47, oy: m ? -.09 : .015, yaw: 0, wall: 1, sill: 1, fac: 1, flr: 0, gw: 0, d: [-.684, .652, .07, .262, 0], gb: 0, tr: 1 },
  text: { e: [-.55, .92, m ? 8.0 : 3.75], g: [0, 1.02, 0], f: 33, ox: m ? .16 : .46, oy: m ? .47 : 0, yaw: -.40, wall: 0, sill: 0, fac: 0, flr: 1, gw: 1, d: [-.684, .652, .07, .262, 0], gb: 0, tr: 0 },
  rail: { e: [m ? 2.7 : 3.1, .60, m ? 3.3 : 2.35], g: [-.4, .30, 0], f: m ? 40 : 34, ox: m ? 0 : .10, oy: m ? -.16 : -.24, yaw: 0, wall: 0, sill: 0, fac: 0, flr: 1, gw: .8, d: [0, 3.6, 0, .3, .3], gb: 0, tr: 2 },
  oil: { e: [0, 1.25, m ? 9.2 : 4.9], g: [0, 1.08, 0], f: 33, ox: m ? .12 : .42, oy: m ? .50 : .0, yaw: 0, wall: 0, sill: 0, fac: 0, flr: 1, gw: .5, d: [0, 1.08, 0, .80, .62], gb: 0, tr: 3 },
  geo: { e: [0, 1.35, m ? 9.0 : 4.9], g: [0, 1.08, 0], f: 33, ox: m ? 0 : .42, oy: m ? .46 : .0, yaw: 0, wall: 0, sill: 0, fac: 0, flr: 1, gw: 1, d: [0, 1.08, 0, .0, .4], gb: 1, tr: 3 },
  foot: { e: [.5, .95, m ? 9.4 : 6.0], g: [0, 1.0, 0], f: 33, ox: m ? .30 : .46, oy: m ? .52 : .27, yaw: .34, wall: 0, sill: 0, fac: 0, flr: 1, gw: 1, d: [-.684, .652, .07, .262, 0], gb: 0, tr: 0 },
});
const lerp = (a, b, k) => { const o = {}; for (const q in a) o[q] = Array.isArray(a[q]) ? a[q].map((v, i) => mix(v, b[q][i], k)) : mix(a[q], b[q], k); return o; };
const SHAPE = { hero: 'logo', text: 'logo', rail: 'track', oil: 'swirl', geo: 'orbit', foot: 'logo' };
const state = s => { const K = KEY(phone.matches), sh = SHAPE[ONE]; if (s >= FOOT) return [K.foot, 'logo', 'logo', 1]; if (HOME || ONE === 'text' || s >= 1) return [K[ONE], sh, sh, 1, ONE, ONE, 1]; return [lerp(K.text, K[ONE], smr(s)), 'logo', sh, s, 'text', ONE, s]; };
let Q = phone.matches ? .9 : .86, qs = 0, qn = 0, up = 5, last = 0, t0 = 0, cur = 0, mx = 0, my = 0, tx = 0, ty = 0, prod = 0, pc = COL[0] ? [COL[0][0].slice(), COL[0][1].slice(), 0] : [[.1, .1, .1], [.3, .3, .3], 0], raf = 0, foot = false, vis = true, pick = 0, turn = 0, hold = false;
const DROP = [[.14, .15, .165], [.36, .38, .41]];
W.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { tx = e.clientX / innerWidth * 2 - 1; ty = e.clientY / innerHeight * 2 - 1; } }, { passive: true });
const steps = [...film.querySelectorAll('.fs')], next = film.nextElementSibling;
const ui = () => { if (it >= TI + .35) for (const e of steps) e.classList.add('on'); const i = pick; if (PR.length && (i !== prod || !PR[i].classList.contains('on'))) { prod = i; PR.forEach((e, k) => { e.classList.toggle('on', k === i); const b = e.querySelector('button'); if (b) b.setAttribute('aria-expanded', k === i); }); } };
const jumpTo = y => W.scrollTo({ top: y, behavior: 'instant' });
/* the home page moves in steps: one notch of the wheel, one section */
let slide = 0, busy = 0, lastW = 0, lastD = 0;
const stops = () => { const H = innerHeight, end = D.documentElement.scrollHeight - H, o = [0], tops = [...D.querySelectorAll('[data-stop]')].map(e => Math.round(e.getBoundingClientRect().top + scrollY - (e.classList.contains('dirs') ? 0 : 58))); let y = Math.round(next.getBoundingClientRect().top + scrollY); o.push(min(y, end)); while (y < end - 4) { const n = tops.filter(t => t > y + 40 && t <= y + H * 1.02).pop(); y = min(end, n || y + H * .86); o.push(y); } return o; };
const step = d => { const S = stops(), y = scrollY, i = d > 0 ? S.findIndex(v => v > y + 8) : S.length - 1 - [...S].reverse().findIndex(v => v < y - 8); if (i < 0 || i >= S.length) return false; busy = performance.now() + 780; if (calm) { jumpTo(S[i]); return true; } const a = y, b = S[i], t0 = performance.now(), me = slide = t0; const go = t => { if (slide !== me) return; const k = clamp((t - t0) / 850); jumpTo(a + (b - a) * (k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2)); if (k < 1) requestAnimationFrame(go); else slide = 0; }; requestAnimationFrame(go); return true; };
const free = () => it < TI + OUT || D.documentElement.classList.contains('menu') || D.querySelector('dialog[open]');
if (HOME) W.addEventListener('wheel', e => { if (e.ctrlKey || e.shiftKey || free() || abs(e.deltaY) < abs(e.deltaX) || film.classList.contains('flat')) return; e.preventDefault(); const now = performance.now(), v = abs(e.deltaY) * (e.deltaMode ? 40 : 1), fresh = now - lastW > 140 || v >= 95 || v > lastD * 1.4 + 4; lastW = now; lastD = v; if (now < busy || !fresh || v < 3) return; step(e.deltaY > 0 ? 1 : -1); }, { passive: false });
if (HOME) W.addEventListener('keydown', e => { if (e.altKey || e.ctrlKey || e.metaKey || free() || film.classList.contains('flat') || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; const d = e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ' && !e.shiftKey && !/^(BUTTON|A)$/.test(e.target.tagName) ? 1 : e.key === 'ArrowUp' || e.key === 'PageUp' || e.key === ' ' && e.shiftKey ? -1 : 0; if (!d) return; e.preventDefault(); if (performance.now() >= busy) step(d); });
PR.forEach((e, i) => { const b = e.querySelector('button'); if (b) b.addEventListener('click', () => { pick = i; turn = -9; once(); }); });
{ const o = film.querySelector('.oil'); if (o) { o.addEventListener('pointerenter', e => { hold = e.pointerType === 'mouse'; }); o.addEventListener('pointerleave', () => { hold = false; }); } }

/* the home train rolls past, gathers speed and leaves the picture; empty rails remain */
let roll = 0, tail = -1; const GO = phone.matches ? 4 : 3.4, ACC = 1.5;
const frame = now => {
  raf = 0; if (!vis || D.hidden) return; if (!ready()) { raf = requestAnimationFrame(frame); return; } now /= 1000; if (!t0) t0 = now; const dt = min(.05, now - last || .016), raw = (now - last) * 1000; last = now; ST.t = calm ? 8 : now - t0;
  if (raw > 4 && raw < 900 && ST.t > 1) { qs += raw; qn++; if (qn >= 40 || (qn >= 8 && qs > 40 * qn)) { const a = qs / qn; if (a > 21) { if (up < 5) up = 0; Q = max(.58, Q * (a > 40 ? .78 : .9)); } else if (a < 17.6 && Q < .86 && up > 0) { up--; Q = min(.86, Q * 1.07); } qn = qs = 0; } }
  cur = foot ? FOOT : HOME ? 0 : calm ? 1 : clamp((ST.t - .4) / 2.3);
  if (!calm && ONE === 'oil') { if (!hold && cur >= 1) turn += dt; if (turn > 3) { turn = 0; pick = (pick + 1) % PR.length; } } // products take turns by themselves
  const op = it < TI + OUT; if (op) { if (!wall0) wall0 = now; it = now - wall0 > 11 ? 90 : it + (it ? clamp(raw / 910, 0, .15) : .001); ini.style.setProperty('--p', clamp(it / TI).toFixed(4)); ini.querySelector('b').textContent = Math.round(clamp(it / TI) * 100); const st = it < .4 ? 0 : it < 1.75 ? 1 : it < 1.95 ? 0 : it < 3.2 ? 2 : it < 3.65 ? 0 : it < TI - .05 ? 3 : 4; if (ini.dataset.s !== String(st)) ini.dataset.s = st; if (it >= TI + .3) { if (D.documentElement.classList.contains('intro')) enter(); } }
  mx = mix(mx, calm ? 0 : tx, .05); my = mix(my, calm ? 0 : ty, .05);
  const r = cv.getBoundingClientRect(), dp = min(W.devicePixelRatio || 1, phone.matches ? 2 : 1.5) * Q, w = max(2, Math.round(r.width * dp)), h = max(2, Math.round(r.height * dp)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const opened = ini !== null && it < 90 && it !== 99, intro = calm || opened ? 1 : clamp((ST.t - .15) / 2.5), [k, a, b, m, na, nb, seg] = op ? opening(it) : state(cur), hero = HOME && cur < 1 || ONE === 'text';
  /* ribbon */
  ST.yaw = k.yaw + (a === 'logo' && b === 'logo' ? (sin(ST.t * .5) * .05 * (calm ? 0 : 1) + mx * .16) * (opened ? sm(4.1, 5, it) : 1) : 0); ST.deep = 1.25;
  if (hero && intro < 1) bend('fly', 'logo', intro); else bend(a, b, m);
  const ex = (k.e[0]) + mx * .16, ey = k.e[1] - my * .06, E = [ex, ey, k.e[2]], fo = k.f * rad, as = w / h;
  const wd = as < 1.45 && !phone.matches ? 1.45 / as : 1; E[2] *= wd; const V = look(E, k.g), P = persp(fo, as, RTL ? -k.ox : k.ox, k.oy), VP = mul(P, V);
  /* inverse of VP through camera basis */
  const f = 1 / Math.tan(fo / 2), iv = inv(VP);
  const L = nrm([-.42, .74, .72]), sr = k.tr > 1.2 && k.tr < 2.8 ? 3.2 : hero && intro < .97 ? 3.4 : 1.85, C = [k.tr > 1.2 && k.tr < 2.8 ? .4 : 0, 1, 0], LV = mul(ortho(sr, .1, 14), look([C[0] + L[0] * 7, C[1] + L[1] * 7, C[2] + L[2] * 7], C));
  /* train */
  const sc = .12, gap = 12.02 * sc, spd = 1.15; let tr = null; if (HOME && !calm && (!op || it >= TI)) roll += min(raw / 1000, .2); const lv = HOME && !calm ? max(0, roll - GO) : 0, off = HOME ? ((lv ? GO : calm ? 0 : roll) * spd + .55) % gap + lv * spd + ACC * lv * lv / 2 : (ST.t * spd) % gap;
  if (k.tr > .02 && k.tr < 1 || k.tr === 1 || na === 'hero') { const z = -1.25, hh = (E[2] - z) * Math.tan(fo / 2), y = E[1] + ((1 - 2 * sill()) - k.oy) * hh + (k.g[1] - k.e[1]); const e = hero && !opened ? outc(clamp((ST.t - .7) / 2.6)) : 1, vis = clamp(1 - (1 - k.sill) * 1.0); if (vis > .02) tr = { x: -gap * 9 + off - (calm ? 0 : (1 - e) * 9) + (1 - vis) * 9 + (phone.matches ? 2 : 0), y: y - (1 - vis) * 1.2, z, n: phone.matches ? 11 : 12 }; if (tr && lv) { if (tail < 0) { const lf = E[0] + (-1 - (RTL ? -k.ox : k.ox)) * hh * as - gap * 1.2; tail = max(0, Math.ceil((lf - tr.x) / gap)); } tr.x += tail * gap; tr.n = tr.x - gap > E[0] + (1 - (RTL ? -k.ox : k.ox)) * hh * as ? 0 : max(1, tr.n - tail); } }
  const onTrack = sm(1.35, 2, k.tr) * (1 - sm(2.05, 2.75, k.tr)); if (na && (na === 'text' && nb === 'rail' && seg > .45 || na === 'rail' || nb === 'rail' && na === 'rail')) { const inn = na === 'text' ? smr(clamp((seg - .45) / .55)) : 1, out = na === 'rail' && nb === 'oil' ? smr(clamp(seg / .55)) : 0; if (out < 1) tr = { x: -gap * 9 + off - (1 - inn) * 14 + out * 26, y: .046, z: 0, n: 14, track: inn * (1 - out) }; }
  if (op && it > 1.75 && it < 4.1) { const inn = outc(clamp((it - 1.85) / 1)), out = smr(clamp((it - 3.1) / .8)); if (out < 1) tr = { x: -gap * 9 + ((ST.t * 5) % gap) - (1 - inn) * 16 + out * 26, y: .046, z: 0, n: 14, track: clamp(inn * 1.2) * (1 - out) }; }
  const drop = (() => { let [x, y, z, s, bl] = k.d; if ((a === 'logo' && b === 'logo') || (na === 'text' && nb === 'rail') || (op && b === 'logo')) { const c = cos(ST.yaw), n = sin(ST.yaw), X = x * c + z * n; z = -x * n + z * c; x = X; } if (hero && intro < 1) { const q = clamp((ST.t - 1.75) / .75), g = q * q; y += (1 - g) * 2.6; s *= .001 + clamp(q * 5); if (ST.t > 2.5 && ST.t < 3.3) { } } if (op && it < .7) { const q = clamp(it / .55); y += (1 - q * q) * 1.9; } const bo = opened ? Math.exp(-max(0, it - .55) * 4) * sin(max(0, it - .55) * 20) * .16 : hero && !calm ? Math.exp(-max(0, ST.t - 2.5) * 5) * sin(max(0, ST.t - 2.5) * 22) * .14 : 0; return { x, y, z, s, sy: s * (1 + (ST.t > 2.5 || opened ? -bo : .22 * (intro < 1 && hero ? 1 : 0))), bl }; })();
  const oil = op && it < 3 ? 1 : k.d[4] > .1 ? sm(.1, .5, k.d[4]) : 0, want_ = COL[prod] || (op && it < 3 ? [[.64, .35, .01], [1, .82, .35], 0] : [DROP[0], DROP[1], 0]), e = calm ? 1 : 1 - Math.exp(-dt * 5); for (let i = 0; i < 3; i++) { pc[0][i] = mix(pc[0][i], want_[0][i], e); pc[1][i] = mix(pc[1][i], want_[1][i], e); } pc[2] = mix(pc[2], want_[2], e);
  const cA = DROP[0].map((v, i) => mix(v, pc[0][i], oil)), cB = DROP[1].map((v, i) => mix(v, pc[1][i], oil)), rk = pc[2] * oil, MD = trs(drop.x, drop.y, drop.z, drop.s, ST.t * .15 * oil, drop.sy), MT = tr && trs(tr.x, tr.y, tr.z, sc), ID = trs(0, 0, 0, 1);
  /* shadow pass */
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, SR, SR); gl.clearDepth(1); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
  PD.on().m('VP', LV).m('M', ID).f('gap', 0); ribbon.draw(); if (drop.s > .02) { PD.m('M', MD); dropM.draw(); } if (tr && tr.track > .01) { PD.m('M', MT).f('gap', gap); wagon.draw(tr.n); }
  gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, st); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, dt_);
  gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
  const lo = facet(), inF = calm || opened ? 1 : outc(clamp((ST.t - .05) / 1.1)), inS = calm || opened ? 1 : outc(clamp((ST.t - .3) / 1.3));
  const back = part => { PB.on().i('SM', 0).m('IV', iv).m('LV', LV).f('SR', sr * 2).f('E', ...E).f('R', w, h).f('t', ST.t).f('rtl', RTL).f('fac', k.fac * inF).f('facW', lo[0] * dp).f('facH', lo[1] / r.height).f('sill', k.sill * inS).f('sillY', sill()).f('flr', k.flr).f('wall', k.wall).f('glow', k.gw).f('px', mx + cur * 3).f('part', part); quad.draw(); };
  const flat = k.flr <= .02; if (!flat) back(0);
  const body = mir => { PM.on().i('SM', 0).i('DEC', 1).m('VP', VP).m('LV', LV).f('SR', sr * 2).f('E', ...E).f('L', ...L).f('A', ...cA).f('B', ...cB).f('t', ST.t).f('mir', mir).f('fade', 1).f('logo', decal).f('wide', tr ? tr.y : 0);
    PM.f('kind', 1).m('M', ID).f('gap', 0).f('blob', 0).f('rock', 0); ribbon.draw(); if (tr && (!mir || tr.track)) { PM.f('kind', 2).m('M', MT); if (!mir) { const f = tr.track ?? 1; PM.m('M', trs(0, tr.y, tr.z, sc)); if (f < .99) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); PM.f('fade', f * f); } rails.draw(); gl.disable(gl.BLEND); PM.f('fade', 1).m('M', MT); } PM.f('gap', gap); wagon.draw(tr.n); PM.f('gap', 0); } if (drop.s > .02) { PM.f('kind', 3).m('M', MD).f('blob', drop.bl).f('rock', rk); dropM.draw(); } };
  gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
  if (k.flr > .02) { body(1); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST); back(1); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); }
  body(0); if (flat) { gl.depthFunc(gl.LEQUAL); gl.depthMask(false); back(0); gl.depthMask(true); gl.depthFunc(gl.LESS); }
  if (GL && k.gb > .01) { const g = smr(clamp(k.gb * 1.15 - .15)), yaw = -(46 + sin(ST.t * .2) * 14 + (1 - g) * 160 + mx * 10) * rad, pt = 32 * rad, c = cos(yaw), n = sin(yaw), cp = cos(pt), sp = sin(pt), R = 1.06 * max(.001, g), G = new Float32Array([c * R, n * sp * R, -n * cp * R, 0, 0, cp * R, sp * R, 0, n * R, -c * sp * R, c * cp * R, 0, 0, 1.08, 0, 1]);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); PS.on().m('VP', VP).m('G', G).f('E', ...E).f('L', ...L).f('vis', 1); GL.ball.draw(); gl.depthMask(false); PP.on().m('VP', VP).m('G', G).f('E', ...E).f('sz', h * .0185).f('vis', g); GL.pts.draw(1, gl.POINTS); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); PA.on().m('VP', VP).m('G', G).f('E', ...E).f('t', ST.t).f('vis', g); GL.arcs.draw();
    PH.on().m('VP', VP).f('C', 0, 1.08, 0).f('X', V[0], V[4], V[8]).f('Y', V[1], V[5], V[9]).f('r', R * 1.5).f('vis', g); halo.draw(); gl.depthMask(true); gl.disable(gl.BLEND); }
  const was = prod; ui(); if (calm && prod !== was) raf = requestAnimationFrame(frame); if (!cv.dataset.cut && !cv.classList.contains('in')) cv.classList.add('in');
  if (!calm) raf = requestAnimationFrame(frame);
};
const inv = m => { const o = new Float32Array(16), [a, b, c, d, e, f, g, h, i, j, k, l, n, p, q, r] = m, A = a * f - b * e, B = a * g - c * e, C = a * h - d * e, F = b * g - c * f, G = b * h - d * f, H_ = c * h - d * g, I = i * p - j * n, J = i * q - k * n, K = i * r - l * n, M = j * q - k * p, N = j * r - l * p, O = k * r - l * q, t = 1 / (A * O - B * N + C * M + F * K - G * J + H_ * I); o[0] = (f * O - g * N + h * M) * t; o[1] = (c * N - b * O - d * M) * t; o[2] = (p * H_ - q * G + r * F) * t; o[3] = (k * G - j * H_ - l * F) * t; o[4] = (g * K - e * O - h * J) * t; o[5] = (a * O - c * K + d * J) * t; o[6] = (q * C - n * H_ - r * B) * t; o[7] = (i * H_ - k * C + l * B) * t; o[8] = (e * N - f * K + h * I) * t; o[9] = (b * K - a * N - d * I) * t; o[10] = (n * G - p * C + r * A) * t; o[11] = (j * C - i * G - l * A) * t; o[12] = (f * J - e * M - g * I) * t; o[13] = (a * M - b * J + c * I) * t; o[14] = (p * B - n * F - q * A) * t; o[15] = (i * F - j * B + k * A) * t; return o; };
const sill = () => phone.matches ? .62 : .79; // the white sill starts here, share of the height
const facet = () => { const l = D.querySelector('.hd .lo'); if (!l) return [260, 110]; const b = l.getBoundingClientRect(), hh = max(84, b.bottom + (phone.matches ? 12 : 16)); return [(RTL ? innerWidth - b.left : b.right) + 6 - hh * .25, hh]; };
const once = () => { if (!raf) raf = requestAnimationFrame(frame); };
const ft = D.querySelector('.ft'), seen = () => { const b = film.getBoundingClientRect(), top = next ? next.getBoundingClientRect().top : 9e9, g = ft && ft.getBoundingClientRect(); // home: the next section slides over the still picture
  foot = HOME && top <= 0 && !!g && g.top < innerHeight + 200; D.documentElement.classList.toggle('in-film', HOME && top > 50); const v = HOME ? top > 0 || foot : b.bottom > 0 && b.top < innerHeight; if (v !== vis) { vis = v; last = 0; } if (v) once(); };
W.addEventListener('scroll', seen, { passive: true }); W.addEventListener('resize', () => { seen(); once(); }); D.addEventListener('visibilitychange', () => { last = 0; once(); });
cv.addEventListener('webglcontextlost', e => { e.preventDefault(); D.documentElement.classList.remove('intro'); if (ini) ini.remove(); film.classList.add('flat'); film.dataset.tone = 'dark'; W.dispatchEvent(new Event('scroll')); vis = false; });
seen(); once();
})();
