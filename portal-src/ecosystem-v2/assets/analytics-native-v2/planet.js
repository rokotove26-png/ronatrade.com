/* RONA Trade: the digital planet of the section "Аналитика". It turns behind the glass board; where the glass is, the picture is matt: the board gives its places in "glass". WebGL2, no libraries, no network.
   RONA_PLANET(canvas) -> { ready(), draw({ w, h, q, c: [x, y], r, lo, la, t, beat, glass: [[x, y, w, h], ...], rr }) , at(lon, lat, lo, la) -> [x, y, z] on the unit ball } or null */
window.RONA_PLANET = cv => { 'use strict';
const at = (lon, lat, lo, la) => { const k = Math.PI / 180, a = lat * k, b = (lon - lo) * k, x = Math.cos(a) * Math.sin(b), y = Math.sin(a), z = Math.cos(a) * Math.cos(b), c = Math.cos(la * k), s = Math.sin(la * k); return [x, y * c - z * s, y * s + z * c]; };
const gl = cv.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' }); if (!gl || !window.RONA_EARTH) return { at, ready: () => true, draw() { }, flat: true };
const V = '#version 300 es\nvoid main(){gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.,0.,1.);}', F = `#version 300 es
precision highp float;uniform vec2 Z;uniform vec4 C;uniform vec2 A;uniform vec4 B[3];uniform float t,rr,q,beat,dim;uniform sampler2D LM,CM;out vec4 O;const float P=3.14159265;
float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float box(vec2 p,vec4 b,float r){vec2 s=b.zw*.5,d=abs(p-b.xy-s)-s+r;return length(max(d,0.))+min(max(d.x,d.y),0.)-r;}
void main(){vec2 f=vec2(gl_FragCoord.x,Z.y*q-gl_FragCoord.y)/q,p=(f-C.xy)/C.z;p.y=-p.y;float r=length(p),px=1./(C.z*q);
 /* deep blue of the cabinet: the light of the planet lies on it */
 vec2 u=f/Z;vec3 bg=mix(vec3(.016,.030,.066),vec3(.010,.018,.042),smoothstep(0.,1.,length((u-vec2(.5,.45))*vec2(1.1,1.))));bg+=vec3(.022,.060,.145)*exp(-max(r-.9,0.)*1.5);bg+=vec3(.030,.040,.100)*exp(-length((u-vec2(.98,.62))*vec2(1.5,1.2))*3.);
 float g=0.;for(int i=0;i<3;i++)g=max(g,smoothstep(.8,-.8,box(f,B[i],rr)));
 vec3 L=normalize(vec3(-.55,.55,.62)),c=bg;
 float wd=mix(px*1.4,.10,g),body=smoothstep(1.+wd,1.-wd,r),z=sqrt(max(0.,1.-min(r*r,1.)));vec3 n=vec3(p,z);
 /* the air round it */
 float a=max(r-1.,0.),lit=.55+.45*dot(normalize(p+1e-5),normalize(vec2(-.6,.6)));c+=(vec3(.20,.46,1.)*exp(-a*17.)*.62+vec3(.10,.24,.66)*exp(-a*4.2)*.30)*lit*(1.-body)*(1.+.5*beat);
 if(r<1.+wd){float ca=cos(A.y),sa=sin(A.y);vec3 l=vec3(n.x,n.y*ca+n.z*sa,-n.y*sa+n.z*ca);float lat=asin(clamp(l.y,-1.,1.)),lon=atan(l.x,l.z)+A.x;vec2 uv=vec2(fract(lon/(2.*P)+.5),.5-lat/P);
  float key=max(0.,dot(n,L)),rim=pow(1.-z,2.4);vec3 s=mix(vec3(.010,.024,.062),vec3(.030,.082,.190),key);
  if(g>.5){/* matt glass: only the large light and the shadow of the lands */
   float land=smoothstep(.12,.60,textureLod(LM,uv,5.2).r);s+=land*vec3(.170,.340,.640)*(.5+.9*key);s+=textureLod(CM,uv,4.6).r*vec3(1.,.66,.30)*.34;s+=vec3(.22,.48,1.)*rim*.62;s=mix(s,vec3(dot(s,vec3(.3,.5,.2))),.12)*1.06;}
  else{float la=textureLod(LM,uv,.6).r,e=smoothstep(.10,.5,textureLod(LM,uv,1.6).r)*(1.-smoothstep(.5,.9,textureLod(LM,uv,1.6).r)),ct=textureLod(CM,uv,1.2).r;la=smoothstep(.3,.6,la);
   s+=la*vec3(.030,.066,.150)*(.4+key);s+=e*vec3(.20,.42,.86)*(.16+.34*key);
   /* the lattice of points: the land is written with light */
   float st=1.16*P/180.,row=floor(lat/st),lr=(row+.5)*st,N=max(6.,floor(2.*P*cos(lr)/st)),k=fract(lon/(2.*P)+.5)*N,ci=floor(k);vec2 d=vec2(k-ci-.5,lat/st-row-.5);float ln=smoothstep(.35,.55,textureLod(LM,vec2((ci+.5)/N,.5-lr/P),0.).r),pp=px/st*.85/max(z,.25),z1=h(vec2(ci,row)),dt=smoothstep(.27+pp,.27-pp,length(d))*smoothstep(.10,.34,z);
   /* a meridian of light gathers the quotations: it goes round and the points under it answer */
   float w=fract((lon/(2.*P))-t*.055),sw=exp(-w*15.)+exp(-(1.-w)*190.);
   s+=dt*ln*mix(vec3(.30,.56,1.),vec3(.70,.86,1.),z1)*(.28+.86*key)*(.5+.5*z1)*(1.+sw*1.5+beat);s+=dt*(1.-ln)*vec3(.10,.20,.44)*(.10+.16*key+sw*.20);
   s+=vec3(.30,.60,1.)*exp(-(1.-w)*420.)*.16*smoothstep(.0,.4,z);
   vec2 gr=abs(fract(vec2(lon,lat)*180./P/15.)-.5),gw=fwidth(vec2(lon,lat))*180./P/15.;gw=min(gw,vec2(.06));float gd=max(smoothstep(.5-gw.x*1.3,.5,gr.x),smoothstep(.5-gw.y*1.3,.5,gr.y));s+=gd*vec3(.20,.40,.84)*.085*smoothstep(.1,.5,z);
   float ta=.72+.28*sin(t*(.5+z1)+z1*40.);s+=vec3(1.,.72,.36)*(ct*ct*1.9+ct*.34)*ta*(.34+.66*(1.-key))*smoothstep(.05,.4,z);
   s+=vec3(.26,.54,1.)*rim*(.40+.75*max(0.,dot(normalize(p+1e-5),normalize(vec2(-.55,.6)))))*(1.+.4*beat)+vec3(.66,.84,1.)*pow(1.-z,7.)*.34;
   vec3 H=normalize(L+vec3(0.,0.,1.));s+=vec3(.5,.72,1.)*pow(max(0.,dot(n,H)),34.)*.13;}
  c=mix(c,s,body);}
 if(g>.01){/* the body of the glass: a little milk, light comes from the upper left */c=mix(c,c*.92+vec3(.024,.034,.058),g);}
 c*=dim;O=vec4(c+(h(gl_FragCoord.xy)-.5)*(1.3+g*2.4)/255.,1.);}`;
const p = gl.createProgram(); [[gl.VERTEX_SHADER, V], [gl.FRAGMENT_SHADER, F]].forEach(([T, s]) => { const o = gl.createShader(T); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); }); gl.linkProgram(p);
const par = gl.getExtension('KHR_parallel_shader_compile'), U = {}, u = n => U[n] ??= gl.getUniformLocation(p, n); let maps = 0, ok = 0, bad = 0; cv.addEventListener('webglcontextlost', e => { e.preventDefault(); bad = 1; });
[window.RONA_EARTH.l, window.RONA_EARTH.c].forEach((src, i) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); const im = new Image(); im.onerror = () => { bad = 1; }; im.onload = () => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); maps++; }; im.src = src; });
const ready = () => { if (bad) return true; if (ok) return true; if (maps < 2 || par && !gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR)) return false; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.error('planet', gl.getProgramInfoLog(p), ...gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s))); bad = 1; return true; } ok = 1; gl.useProgram(p); gl.uniform1i(u('LM'), 0); gl.uniform1i(u('CM'), 1); return true; };
return { at, ready, get bad() { return bad; }, draw(s) { if (!ok || bad) return; const W = Math.round(s.w * s.q), H = Math.round(s.h * s.q); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } gl.viewport(0, 0, W, H); gl.uniform2f(u('Z'), s.w, s.h); gl.uniform4f(u('C'), s.c[0], s.c[1], s.r, 0); gl.uniform2f(u('A'), s.lo * Math.PI / 180, s.la * Math.PI / 180); const b = new Float32Array(12).fill(-9999); s.glass.forEach((g, i) => b.set(g, i * 4)); for (let i = s.glass.length; i < 3; i++) b.set([-9999, -9999, 1, 1], i * 4); gl.uniform4fv(u('B'), b); gl.uniform1f(u('t'), s.t); gl.uniform1f(u('rr'), s.rr); gl.uniform1f(u('q'), s.q); gl.uniform1f(u('beat'), s.beat || 0); gl.uniform1f(u('dim'), s.dim ?? 1); gl.drawArrays(gl.TRIANGLES, 0, 3); } }; };
