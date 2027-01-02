/* RONA Trade: the play of light on the navigation panel. One small WebGL2 picture under the signs: graphite satin of the brand (#333E50), slow soft reflections go over it, a light runs along its two hairlines; the window in the middle has its own reflection. No libraries, no network */
window.RONA_NAV = canvas => { 'use strict';
const gl = canvas.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true, depth: false }); if (!gl) return null;
const V = '#version 300 es\nvoid main(){gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.,0.,1.);}', F = `#version 300 es
precision highp float;uniform vec2 C,Z;uniform vec4 E;uniform vec3 X;uniform float t,dp,hw,bh;out vec4 O;
/* C: centre, Z: size; E: half width, half height, radius of the window, unit (rem/16); X: turn of the signs in px, place of the pointer, its strength */
float box(vec2 p,vec2 h,float r){vec2 q=abs(p)-h+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
/* satin: two broad folds that pass through one another */
float satin(vec2 q,float s){float u=(q.x+X.x*.35)/E.w*.0062*s,v=q.y/bh,w=.9*sin(u*.9-t*.31+v*.7)+.5*sin(u*2.3+t*.23-v*.9);float a=pow(.5+.5*sin(u*1.7+v*.85+w-t*.42),2.2),b=pow(.5+.5*sin(u*2.6-v*1.15-w*.8+t*.33+2.),3.);return a*.72+b*.5;}
vec3 graphite(float l){vec3 c=mix(vec3(.118,.141,.184),vec3(.222,.268,.345),smoothstep(0.,.75,l));return c+vec3(.36,.41,.48)*pow(clamp(l,0.,1.25),3.)*.34;}
void main(){vec2 p=vec2(gl_FragCoord.x/dp,Z.y-gl_FragCoord.y/dp),q=p-C;float k=E.w,s=abs(q.x)/hw,v=q.y/bh;
 float e9=box(q-vec2(0.,-8.*k),vec2(hw,bh+8.*k),16.*k),fade=clamp(.5-e9,0.,1.)*(1.-.30*smoothstep(.55,1.,s)),in_=clamp(bh-abs(q.y)+.5,0.,1.),hv=exp(-pow((p.x-X.y)/(46.*k),2.))*X.z;
 float l=satin(q,1.)*(1.-.28*v)+hv*.42;vec3 b=graphite(l)*(1.-.26*smoothstep(.1,1.,v));b+=vec3(.75,.82,.92)*smoothstep(-.55,-1.,v)*.07;
 /* a breath of the brand red in the depth of the folds, beside the window */
 b+=vec3(.55,.03,.02)*exp(-pow((abs(q.x)-E.x-10.*k)/(80.*k),2.))*(.10+.10*sin(t*.5))*smoothstep(-.4,1.,v);
 float a=in_*fade*.95;vec3 o=b*a;
 /* hairlines */
 float dT=abs(q.y+bh-.5),dB=abs(q.y-bh+.5),g1=pow(.5+.5*sin(q.x/k*.0060-t*.85),22.),g2=pow(.5+.5*sin(q.x/k*.0055+t*.75+2.),22.);
 o+=fade*vec3(.80,.87,.97)*(smoothstep(1.1,.2,dT)*(.42+.58*g1)+exp(-dT/(5.*k))*g1*.24+smoothstep(1.1,.2,dB)*(.26+.6*g2)+exp(-dB/(5.*k))*g2*.20);
 o+=vec3(.80,.87,.97)*smoothstep(1.1,.2,abs(e9+.5))*in_*.34;
 /* the window */
 float d=box(q,E.xy,E.z),ci=clamp(.5-d,0.,1.);o*=1.-.55*exp(-max(d,0.)/(9.*k))*(1.-ci);a=max(a,.5*exp(-max(d,0.)/(12.*k)));
 if(ci>0.){vec2 h=q/E.xy;float m=satin(q*.8+vec2(90.*k,0.),1.5),sw=exp(-pow((h.x+h.y*.5-mod(t*.34,4.6)+2.3)/.22,2.));vec3 c=graphite(.30+m*.55+sw*.42)*(1.-.34*smoothstep(-.3,1.,h.y));c+=vec3(.80,.87,.97)*smoothstep(-.35,-1.,h.y)*.13;c+=vec3(.60,.045,.03)*exp(-length((h-vec2(0.,1.06))*vec2(1.,1.5))*2.)*(.55+.12*sin(t*.8));o=mix(o,c,ci);a=max(a,ci);}
 o+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.99,78.23)))*43758.5)-.5)/255.;O=vec4(max(o,0.),min(1.,max(a,max(o.r,max(o.g,o.b)))));}`;
const p = gl.createProgram(); [[gl.VERTEX_SHADER, V], [gl.FRAGMENT_SHADER, F]].forEach(([T, s]) => { const o = gl.createShader(T); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); }); gl.linkProgram(p); const kh = gl.getExtension('KHR_parallel_shader_compile'), u = {}, at = n => u[n] ??= gl.getUniformLocation(p, n); let ok = 0;
/* draw({ w, h, dp, t, c: [x, y] centre, hw: half width, bh: half height of the panel, eye: [half width, half height, radius], k: rem / 16, turn, hot: [x, strength] }) -> false while the program is not ready, null when it failed */
return { draw(o) { if (!ok) { if (kh && !gl.getProgramParameter(p, kh.COMPLETION_STATUS_KHR)) return false; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.error('nav', gl.getProgramInfoLog(p), ...gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s))); return null; } ok = 1; }
  const W = Math.round(o.w * o.dp), H = Math.round(o.h * o.dp); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; } gl.viewport(0, 0, W, H); gl.useProgram(p); gl.uniform2f(at('C'), ...o.c); gl.uniform2f(at('Z'), o.w, o.h); gl.uniform4f(at('E'), ...o.eye, o.k); gl.uniform3f(at('X'), o.turn, ...o.hot); gl.uniform1f(at('t'), o.t); gl.uniform1f(at('dp'), o.dp); gl.uniform1f(at('hw'), o.hw); gl.uniform1f(at('bh'), o.bh); gl.drawArrays(gl.TRIANGLES, 0, 3); return true; } }; };
