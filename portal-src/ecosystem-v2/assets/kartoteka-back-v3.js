/* ══ RONA Trade, section "Картотека": the background. Silk of light: every fibre is a stream of records, lights run along the fibres.
   Clients' side is turquoise, agents' side is blue, golden fibres join them. WebGL2, no libraries.
   RONA_SILK(canvas) -> { size(), frame(ms) } or null when the browser cannot draw it: then the picture field.webp stays ══ */
(() => {
const HEAD = '#version 300 es\nprecision highp float;\n';
const BV = HEAD + 'void main(){gl_Position=vec4(vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.),0.,1.);}';
const BF = HEAD + `uniform vec2 R;uniform float T;out vec4 o;
float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float g(vec2 p,vec2 c,vec2 s){p=(p-c)/s;return exp(-dot(p,p));}
void main(){vec2 p=gl_FragCoord.xy/R*2.-1.;float b=.5+.5*sin(T*.11);
vec3 c=mix(vec3(.022,.046,.105),vec3(.032,.064,.138),smoothstep(-1.1,.9,p.y));
c+=vec3(.010,.120,.135)*g(p,vec2(-.72,-.18+.05*b),vec2(.62,.72));
c+=vec3(.030,.075,.215)*g(p,vec2(.72,.10-.05*b),vec2(.66,.78));
c+=vec3(.040,.085,.170)*g(p,vec2(0.,-.05),vec2(.34,1.05));
c*=1.-.24*smoothstep(.6,1.55,length(p*vec2(.86,1.)));
o=vec4(c+(h(gl_FragCoord.xy)-.5)/170.,1.);}`;
const FV = HEAD + `layout(location=0) in vec2 q;layout(location=1) in vec4 f;uniform vec2 R;uniform float T;
out vec3 C;out float S,Q,W;flat out float H,L,N;
/* a wide ribbon of fibres, it turns slowly: where it turns the fibres gather into a bright edge */
vec3 P(float X,float v,float s,float d){float a=max(R.x/R.y,.9),x=X*a,t=T*.06,y,z,w,k;
if(s<.5){y=.30+.24*sin(x*1.02+.5+t)+.05*sin(x*2.7-t*1.7);w=.50;k=x*.95+.7+.34*sin(t*1.3);}
else if(s<1.5){y=-.34+.26*sin(x*.92+2.5-t*.8)+.05*sin(x*2.3+1.+t*1.4);w=.56;k=-x*.86+2.1+.36*sin(t+1.);}
else{y=-.02+.34*sin(x*.66+4.3+t*.6);w=.72;k=x*.52+.9+.3*sin(t*.8+2.);}
k+=v*.55;y+=v*w*cos(k);z=v*w*sin(k);
y+=.020*sin(x*5.1+v*9.+t*4.+s*2.)*(1.-.5*abs(v));
if(s>1.5)z+=.55;
return vec3(vec2(x,y)/(1.+z*.42)/vec2(a,1.)*1.06,z);}
void main(){float X=q.x*2.5-1.25;vec3 a=P(X,f.x,f.y,f.z),b=P(X+.012,f.x,f.y,f.z);vec2 d=normalize((b.xy-a.xy)*R),n=vec2(-d.y,d.x);
float e=abs(a.z-(f.y>1.5?.55:0.)+.06),u=R.y/1080.,wd=(f.w>.95?1.1:.72)+e*2.6;
W=wd*u+1.;S=q.y*W;H=wd*u;L=f.z;N=f.w;Q=q.x;
float m=smoothstep(-.42,.42,a.x+f.x*.16);C=mix(vec3(.34,.93,.88),vec3(.42,.62,1.),m);
if(f.w>.95)C=vec3(1.,.70,.30);
C*=(f.y>1.5?.13:.24)/(1.+e*3.4)*(.55+.9*f.z*f.z)*(1.-.30*abs(f.x));if(f.w>.95)C*=2.5;C*=1.-.45*smoothstep(.62,.86,a.y);
gl_Position=vec4(a.xy+n*S*2./R,0.,1.);}`;
const FF = HEAD + `in vec3 C;in float S,Q,W;flat in float H,L,N;uniform float T;out vec4 o;
void main(){float a=clamp(H*.5+.5-abs(S)+.25,0.,1.)*min(1.,H),p=0.,w=0.;
/* the running lights */
if(fract(L*57.3)<.30){float v=.016+.030*fract(L*91.7),x=fract(L*13.1+T*v)*1.3-.1,r=fract(L*29.)>.5?Q:1.-Q,d=x-r;if(d>0.){p=exp(-d*26.);w=exp(-d*190.);}}
vec3 c=C*(1.+p*5.)+(C*2.2+.16)*w*2.+vec3(.9,.95,1.)*w*.5*(C.g+C.r);o=vec4(c*a,0.);}`;
window.RONA_SILK = cv => {
  let g, BP, FP, va, ve, u = {}, W = 0, H = 0, dead = false; const NS = 150, FN = [150, 160, 110], N = FN[0] + FN[1] + FN[2], rnd = i => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
  const make = () => {
    g = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' }); if (!g) return false;
    const prog = (v, f) => { const p = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]]) { const h = g.createShader(t); g.shaderSource(h, s); g.compileShader(h); g.attachShader(p, h); } g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) { if (!g.isContextLost()) console.warn('silk', g.getProgramInfoLog(p), g.getAttachedShaders(p).map(s => g.getShaderInfoLog(s)).join()); return null; } u[p === 0 ? '' : (v === BV ? 'b' : 'f')] = { R: g.getUniformLocation(p, 'R'), T: g.getUniformLocation(p, 'T') }; return p; };
    BP = prog(BV, BF); FP = prog(FV, FF); if (!BP || !FP) return false; ve = g.createVertexArray(); va = g.createVertexArray(); g.bindVertexArray(va);
    const q = new Float32Array((NS + 1) * 4), f = new Float32Array(N * 4); for (let i = 0; i <= NS; i++) q.set([i / NS, -1, i / NS, 1], i * 4);
    let k = 0; FN.forEach((n, s) => { for (let i = 0; i < n; i++, k++) f.set([(i + .7 * rnd(k * 3)) / n * 2 - 1, s, rnd(k * 7 + 1), rnd(k * 5 + 2)], k * 4); });
    const buf = (d, l, n, v) => { g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, d, g.STATIC_DRAW); g.enableVertexAttribArray(l); g.vertexAttribPointer(l, n, g.FLOAT, false, 0, 0); g.vertexAttribDivisor(l, v); }; buf(q, 0, 2, 0); buf(f, 1, 4, 1); g.blendFunc(g.ONE, g.ONE); return true; };
  const size = () => { const r = Math.min(devicePixelRatio || 1, 2560 / Math.max(innerWidth, 1), 1.5); W = cv.width = Math.max(2, Math.round(innerWidth * r)); H = cv.height = Math.max(2, Math.round(innerHeight * r)); };
  const frame = t => { if (dead || g.isContextLost()) return; const T = 40 + t / 1000; g.viewport(0, 0, W, H); g.disable(g.BLEND); g.useProgram(BP); g.uniform2f(u.b.R, W, H); g.uniform1f(u.b.T, T); g.bindVertexArray(ve); g.drawArrays(g.TRIANGLES, 0, 3); g.enable(g.BLEND); g.useProgram(FP); g.uniform2f(u.f.R, W, H); g.uniform1f(u.f.T, T); g.bindVertexArray(va); g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, (NS + 1) * 2, N); if (!cv.classList.contains('on')) cv.classList.add('on'); };
  if (!make()) return null; size();
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); dead = true; cv.classList.remove('on'); }); cv.addEventListener('webglcontextrestored', () => { u = {}; dead = !make(); if (!dead) { size(); frame(performance.now()); } });
  return { size, frame };
};
})();
