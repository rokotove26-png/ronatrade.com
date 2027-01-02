/* RONA Trade: the backing of the right panel. One small WebGL2 picture under the text: a soft play of colour (payments: gold, documents: sapphire, conditions: violet) and the gauges of payments:
   gold that fills its glass up to the executed share. No patterns, no waves. No libraries, no network */
window.RONA_PANEL = canvas => { 'use strict';
const gl = canvas.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true, depth: false }); if (!gl) return null;
const V = '#version 300 es\nvoid main(){gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.,0.,1.);}', F = `#version 300 es
precision highp float;precision highp int;uniform vec2 Z,C;uniform float t,dp;uniform vec3 M;uniform vec4 R[8],L[8];uniform int N;out vec4 O;
const vec3 GO=vec3(1.,.80,.46),IC=vec3(.66,.80,1.);
float per(float v,float w){float f=max(fwidth(v),1e-5),d=.5-abs(fract(v)-.5);return clamp(w*.5+.5-d/f,0.,1.)*(1.-smoothstep(.22,.60,f));}
float box(vec2 p,vec2 h,float r){vec2 q=abs(p)-h+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
/* a soft play of colour, no drawing: broad spots of light that slowly change places. The colour tells which subsection is open */
vec3 glow(vec2 p,vec3 a,vec3 b){vec2 q=p/Z;float u=.5+.5*sin(q.x*2.1+q.y*1.5+t*.26),v=.5+.5*sin(q.y*2.9-q.x*1.3-t*.19+2.),w=.5+.5*sin(q.x*1.2-q.y*3.4+t*.15+4.);return a*(.035+.150*u*u*v)+b*(.120*w*w*(1.-.6*v));}void main(){vec2 p=vec2(gl_FragCoord.x/dp,Z.y-gl_FragCoord.y/dp);vec3 o=vec3(0.);float a=0.;if(M.x>.003)o+=glow(p,vec3(1.,.70,.34),vec3(.62,.40,.52))*M.x;if(M.y>.003)o+=glow(p,vec3(.30,.60,1.),vec3(.16,.72,.86))*M.y;if(M.z>.003)o+=glow(p,vec3(.60,.48,1.),vec3(.30,.50,.95))*M.z;
 o+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.99,78.23)))*43758.5)-.5)/255.;
 float cl=step(C.x,p.y)*step(p.y,C.y);if(cl>0.)for(int i=0;i<N;i++){vec4 r=R[i],l=L[i];vec2 q=p-r.xy;if(q.x<-1.||q.y<-1.||q.x>r.z+1.||q.y>r.w+1.)continue;bool hz=r.w<r.z*.24;float m=clamp(.5-box(q-r.zw*.5,r.zw*.5,hz?r.w*.24:18.),0.,1.);
  float n=hz?r.z:r.w,g=hz?q.x:r.w-q.y,w=hz?q.y:q.x,lv=l.x*n,d=lv-g,d2=d;
  vec3 c=vec3(.020,.036,.074);float k=.62;/* empty glass */float ln=hz?1.:smoothstep(.50,.78,q.x/r.z);
  float e1=(l.x+l.y)*n,e2=(l.x+l.y+l.z)*n;if(g>lv&&g<e1){c=mix(c,vec3(.93,.20,.13),.32);k=.80;}else if(g>=e1&&g<e2){c=mix(c,vec3(.98,.60,.20),.18);k=.74;}
  if(l.y>0.)c+=vec3(1.,.42,.32)*exp(-pow((g-e1)/.9,2.))*.75*ln;if(l.z>0.)c+=vec3(1.,.74,.36)*exp(-pow((g-e2)/.9,2.))*.62*ln;
  float b=clamp(d2+.5,0.,1.)*step(.002,l.x);c=mix(c,vec3(.50,.33,.12),b*.80);k=max(k,b*.9);
  float f=clamp(d+.5,0.,1.)*step(.002,l.x);vec3 G=mix(vec3(.53,.345,.125),vec3(.185,.108,.034),smoothstep(0.,hz?150.:88.,d));float z=sin(d*.050+t*.42)*1.7+w*.034+t*.16,ca=pow(.5+.5*sin(z),5.)+.6*pow(.5+.5*sin(z*1.7-t*.3+2.),9.);G+=GO*ca*.125*smoothstep(2.,26.,d);
  G+=GO*exp(-max(d,0.)/10.)*.30;G+=vec3(1.,.93,.74)*exp(-pow((d-.6)/1.0,2.))*.95*step(l.x,.998);c=mix(c,G,f);k=max(k,f*.97);
  c+=GO*exp(-abs(d)/16.)*.11*(1.-f)*step(.002,l.x);/* light of the surface on the glass */
  if(!hz){float u=g/n*10.,fu=10./n,ti=floor(u+.5),dt=abs(u-ti)/fu,bg=mod(ti,5.)<.5?1.:0.;float tk=clamp(1.1-dt,0.,1.)*step(r.z-(bg>.5?22.:13.),q.x)*step(q.x,r.z-5.)*step(.5,ti)*step(ti,9.5);c=mix(c,vec3(.90,.94,1.),tk*(bg>.5?.92:.62));
   c+=vec3(.75,.86,1.)*.085*exp(-pow((q.x-r.z*.045)/5.,2.))*smoothstep(0.,20.,q.y)*smoothstep(0.,20.,r.w-q.y);}
  m*=cl;o=mix(o,c,m*k);a=mix(a,1.,m*k);}
 O=vec4(o,max(a,min(1.,max(o.r,max(o.g,o.b))*.5)));}`;
const p = gl.createProgram(); [[gl.VERTEX_SHADER, V], [gl.FRAGMENT_SHADER, F]].forEach(([T, s]) => { const o = gl.createShader(T); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); }); gl.linkProgram(p); const kh = gl.getExtension('KHR_parallel_shader_compile'); let ok = 0; const u = {}, at = n => u[n] ??= gl.getUniformLocation(p, n), R = new Float32Array(32), L = new Float32Array(32);
/* draw({ w, h, dp, t, m: [payments, documents, conditions], clip: [top, bottom], a: [[x, y, width, height, executed, overdue, due, movement] ...] }) -> false while the program is not ready */
return { draw(o) { if (!ok) { if (kh && !gl.getProgramParameter(p, kh.COMPLETION_STATUS_KHR)) return false; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.error('panel', gl.getProgramInfoLog(p), ...gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s))); return null; } ok = 1; }
  const W = Math.round(o.w * o.dp), H = Math.round(o.h * o.dp); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; } gl.viewport(0, 0, W, H); gl.useProgram(p); const n = Math.min(8, o.a.length); for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { R[i * 4 + j] = o.a[i][j]; L[i * 4 + j] = o.a[i][4 + j]; } gl.uniform2f(at('Z'), o.w, o.h); gl.uniform2f(at('C'), ...o.clip); gl.uniform1f(at('t'), o.t); gl.uniform1f(at('dp'), o.dp); gl.uniform3f(at('M'), ...o.m); gl.uniform1i(at('N'), n); gl.uniform4fv(at('R'), R); gl.uniform4fv(at('L'), L); gl.drawArrays(gl.TRIANGLES, 0, 3); return true; } }; };