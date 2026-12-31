/* RONA Trade: the resting screen of the cabinets, "Black gold".
   Nobody touches the cabinet for 5 minutes -> dark oil quietly fills the screen like a tank and the sign comes up from under it.
   Any movement -> the oil drains, the cabinet is exactly as it was left. No sound, no network, no libraries.
   Connect last:  <script src="assets/rona-idle-logo.js"></script><script src="assets/rona-idle.js" data-minutes="5"></script>
   RONA_IDLE.show()  RONA_IDLE.hide()  RONA_IDLE.hold(true|false): do not start while a file is being sent */
(() => {
  const D = document, WAIT = 300000; // Production: no URL or debug override.
  const lang = window.RONA_LANG?.lang || 'ru', loc = { ru: 'ru-RU', en: 'en-GB', zh: 'zh-CN' }[lang] || 'ru-RU', HINT = { ru: 'Кабинет ждёт вас', en: 'Your cabinet is waiting for you', zh: '系统正在等候您' }[lang], calm = matchMedia('(prefers-reduced-motion:reduce)');
  const FILL = 4.2, DRAIN = .85, sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  let last = performance.now(), held = 0, on = 0 /* 0 off, 1 on, 2 leaving */, box, cv, gl, P, U = {}, T0 = 0, Tout = 0, lvl0 = 1, raf0 = window.requestAnimationFrame.bind(window), scale = 1, slow = 0, seen = 0, prev = 0, mx = null, my = 0, clock, broken = false, id = 0, mind = null, generation = 0, wakeTimer = 0, buildFlight = null;

  const FS = `#version 300 es
precision highp float;
uniform vec2 R; uniform float T, LV, UP, DIM; uniform vec4 BOX; uniform vec2 TX; uniform sampler2D C, H, M; out vec4 O;
float hash(vec2 p){ vec3 a = fract(vec3(p.xyx) * .1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
vec2 luv(vec2 p){ return (p - BOX.xy) / BOX.zw + .5; }
float inside(vec2 u){ vec2 e = smoothstep(vec2(0.), vec2(.04), u) * smoothstep(vec2(0.), vec2(.04), 1. - u); return e.x * e.y; }
/* long silky folds of a heavy liquid */
float silk(vec2 p){ float t = T * .16, s = 0., a = 1.; vec2 z = mat2(.88, -.47, .47, .88) * p * vec2(1.15, 2.1) + vec2(3.1, 1.7); for (int i = 0; i < 6; i++){ z += .70 * sin(z.yx * 1.20 + vec2(t * .9, -t * .7) + float(i) * 1.9); s += a * sin(z.x * .95 + z.y * .75 + t * .5 + float(i)); z = mat2(.86, .51, -.51, .86) * z * 1.30; a *= .52; } return s * .5; }
float rise(float m){ return smoothstep(0., .16, UP * 1.18 - m); }
float hgt(vec2 p){ float h = silk(p) * .40; vec2 dp = BOX.xy + (vec2(.1667, .6300) - .5) * BOX.zw; float r = length(p - dp);
  for (int i = 0; i < 2; i++){ float a = mod(T + float(i) * 6.5, 13.), w = r - a * .17; h += .0125 * sin(w * 62.) * exp(-w * w * 160.) * exp(-a * .42) * smoothstep(0., .5, a) * smoothstep(.10, .5, UP); }
  return h; }
float relief(vec2 p){ vec2 u = luv(p); return texture(H, u).r * rise(texture(M, u).r) * .0115 * inside(u); }
vec3 env(vec3 r){ vec2 d = r.xy / (.42 + max(r.z, 0.)); float t = T * .05; vec3 c = vec3(.0045, .0055, .0085) + vec3(.010, .013, .022) * smoothstep(-.6, 1.2, d.y);
  vec2 a = vec2(cos(.62 + .22 * sin(t)), sin(.62 + .22 * sin(t))), b = vec2(-sin(.35 + .2 * cos(t * .8)), cos(.35 + .2 * cos(t * .8)));
  float s1 = dot(d, a) - .62 - .10 * sin(t * 1.3), s2 = dot(d, b) - .74, s3 = dot(d, a) + .80;
  c += vec3(1., .50, .15) * .86 * exp(-s1 * s1 * 105.) * smoothstep(1.3, .1, abs(dot(d, vec2(-a.y, a.x)))); c += vec3(1., .78, .46) * .62 * exp(-pow(s1 - .15, 2.) * 700.);
  c += vec3(.50, .62, .95) * .13 * exp(-s2 * s2 * 130.); c += vec3(1., .06, .025) * .20 * exp(-s3 * s3 * 46.); return c; }
void main(){
  vec2 f = gl_FragCoord.xy; vec2 p = (f - .5 * R) / R.y; p.y = -p.y; float y = f.y / R.y, x = f.x / R.y;
  /* the level of the tank */
  float lv = LV * 1.16 - .08, wv = (.016 * sin(x * 5.2 + T * 1.7) + .009 * sin(x * 11.3 - T * 2.3) + .005 * sin(x * 23. + T * 3.1)) * smoothstep(0., .1, LV) * smoothstep(1.02, .8, LV); float e = lv + wv - y;
  if (e < 0. && LV < 1.){ float g = exp(e * 46.) * .20; O = vec4(vec3(1., .62, .26) * g * .55, clamp(DIM + g * .4, 0., 1.)); return; }
  float px = 1.6 / R.y; float h0 = hgt(p); vec2 g = vec2(hgt(p + vec2(px, 0.)) - h0, hgt(p + vec2(0., px)) - h0) / px; vec2 raw = g; { vec2 u0 = luv(p); float k0 = inside(u0); if (k0 > 0. && UP > 0.){ g *= 1. - .84 * smoothstep(.0, .42, texture(H, u0).g) * smoothstep(0., .7, UP) * k0; float r0 = relief(p); g += vec2(relief(p + vec2(px, 0.)) - r0, relief(p + vec2(0., px)) - r0) / px; } }
  /* quiet dark oil under the clock */ vec2 qt = (p - TX) / vec2(.30, .115); float hush = exp(-dot(qt, qt)) * smoothstep(.1, .7, UP); g *= 1. - .80 * hush;
  float lip = LV < 1. ? exp(-e * 34.) : 0.; g.y -= lip * 1.6;
  vec3 n = normalize(vec3(-g * .92, 1.)), v = normalize(vec3(-p * .34, 1.)), r = reflect(-v, n); float fr = .10 + .90 * pow(1. - max(dot(n, v), 0.), 3.2);
  vec3 c = env(r) * (.34 + fr * 1.5); c += vec3(.0022, .0024, .0034);
  /* petrol film: a breath of rainbow on the bright folds */ vec3 film = .5 + .5 * cos(6.283 * (h0 * 2.1 + dot(n, v) * 1.6 + vec3(0., .33, .67))); c *= mix(vec3(1.), .55 + .95 * film, .20);
  vec2 u = luv(p); float k = inside(u);
  if (k > 0. && UP > 0.){ vec4 L = texture(C, u); float m = texture(M, u).r, a = rise(m) * L.a * k; vec3 al = L.a > .01 ? pow(L.rgb / L.a, vec3(2.2)) : vec3(0.); float df = max(dot(n, normalize(vec3(-.45, -.62, .85))), 0.);
    float dr = step(u.x, .245) * step(.50, u.y); vec3 body = al * (.16 + .62 * df) + al * dr * (.55 + .10 * sin(T * .9)); vec3 sp = env(r) * (.10 + fr * .9) * .75 + vec3(1., .93, .84) * .55 * pow(max(dot(r, normalize(vec3(-.40, -.66, .72))), 0.), 46.);
    { vec3 nl = normalize(vec3(-g - raw * .85, 1.)), rl = reflect(-v, nl); sp += env(rl) * .62 + vec3(1., .90, .80) * .16 * pow(max(dot(rl, normalize(vec3(.30, -.55, .80))), 0.), 14.); } /* a slow band of light goes over the sign */ float bw = u.x + u.y * .35 - mod(T * .085, 2.6) + .5; sp += (al * 1.1 + .10) * .55 * exp(-bw * bw * 130.);
    c = mix(c, body + sp, a); float ed = UP * 1.18 - m; c += vec3(1., .55, .20) * .85 * exp(-abs(ed - .05) * 34.) * L.a * k * step(UP, .999) * step(0., ed);
    /* the sign lights the oil around it */ vec2 b = texture(H, u).rg; c += (mix(vec3(1., .09, .04), vec3(1., .55, .18), smoothstep(.30, .16, u.x)) * .055) * b.g * smoothstep(.2, 1., UP) * (1. - a) * k * (.5 + 1.4 * max(-n.x * .5 - n.y * .5 + .2, 0.)); }
  c += vec3(1., .66, .30) * lip * .22 + vec3(1., .86, .60) * .5 * exp(-pow(e * R.y / 1.6 - 1.2, 2.)) * step(LV, .9999);
  c *= 1. - .72 * hush; c *= 1. - .42 * smoothstep(.35, 1.15, length(p * vec2(R.y / R.x * 1.5, 1.))); c = c * 1.35; c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); c = pow(clamp(c, 0., 1.), vec3(1. / 2.2)); c += (hash(f + fract(T) * 91.) - .5) / 170.;
  O = vec4(c, 1.); }`;

  const css = `.rona-idle{position:fixed;inset:0;z-index:2147483000;cursor:none;touch-action:none;outline:0}.rona-idle.ri-lit:not(.ri-out):not(.ri-flat){background:#05070b}.rona-idle canvas{position:absolute;inset:0;width:100%;height:100%;display:block}.rona-idle .ri-t{position:absolute;left:50%;bottom:7vh;transform:translate(-50%,8px);text-align:center;color:#f3e6cd;opacity:0;transition:opacity 2.6s ease,transform 2.6s cubic-bezier(.16,1,.3,1);font-family:var(--d,Geologica,"Segoe UI",sans-serif);white-space:nowrap;pointer-events:none}.rona-idle.ri-lit .ri-t{opacity:.88;transform:translate(calc(-50% + var(--rx,0px)),var(--ry,0px))}.rona-idle.ri-out .ri-t{opacity:0;transition-duration:.18s}.ri-t b{display:block;font-weight:200;font-size:clamp(34px,4.4vmin,58px);letter-spacing:.08em;line-height:1.1;font-variant-numeric:tabular-nums;margin-right:-.08em}.ri-t span{display:block;margin-top:10px;font-weight:300;font-size:14px;letter-spacing:.06em;opacity:.82}.ri-t i{display:block;margin-top:6px;font-style:normal;font-weight:300;font-size:13px;letter-spacing:.04em;opacity:.7}.rona-idle.ri-flat{background:radial-gradient(120% 90% at 50% 40%,#141821,#05070b 70%);opacity:0;transition:opacity 1.6s}.rona-idle.ri-flat.ri-lit{opacity:1}.rona-idle.ri-flat.ri-out{opacity:0;transition-duration:.35s}.rona-idle.ri-flat canvas{display:none}.ri-flat .ri-l{position:absolute;left:50%;top:43%;width:min(56vw,860px);transform:translate(-50%,-50%)}`;

  const tex = (unit, src, f) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); f(); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b); return t; };
  const blur = (a, w, h, r) => { for (let pass = 0; pass < 3; pass++) for (const dir of [0, 1]) { const b = new Float32Array(a.length), n = dir ? h : w, m = dir ? w : h, st = dir ? w : 1, ln = dir ? 1 : w; for (let j = 0; j < m; j++) { let s = 0; const o = j * ln; for (let i = -r; i <= r; i++) s += i < 0 || i >= n ? 0 : a[o + i * st]; for (let i = 0; i < n; i++) { b[o + i * st] = s / (2 * r + 1); const x = i + r + 1, y = i - r; if (x < n) s += a[o + x * st]; if (y >= 0) s -= a[o + y * st]; } } a = b; } return a; };
  async function build() {
    gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' }); if (!gl) throw Error('no webgl2');
    const p = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}'], [gl.FRAGMENT_SHADER, FS]]) { const x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p) || gl.getShaderInfoLog(gl.getAttachedShaders(p)[1]));
    const [A, B] = await Promise.all(window.RONA_IDLE_LOGO.map(async s => { const i = new Image(); i.src = s; await i.decode(); return i; })), w = A.width, h = A.height, c = D.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(A, 0, 0); const d = x.getImageData(0, 0, w, h).data, a = new Float32Array(w * h); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] / 255;
    const b1 = blur(a, w, h, 2), b2 = blur(a, w, h, 34), hh = new Float32Array(w * h * 2); for (let i = 0; i < a.length; i++) { hh[i * 2] = b1[i]; hh[i * 2 + 1] = b2[i] / (.35 + b2[i]); }
    gl.useProgram(p); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); tex(0, A, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c)); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); tex(1, hh, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, w, h, 0, gl.RG, gl.FLOAT, hh)); tex(2, B, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, B));
    for (const u of ['R', 'T', 'LV', 'UP', 'DIM', 'BOX', 'TX', 'C', 'H', 'M']) U[u] = gl.getUniformLocation(p, u); gl.uniform1i(U.C, 0); gl.uniform1i(U.H, 1); gl.uniform1i(U.M, 2); gl.disable(gl.BLEND); P = p; cv.addEventListener('webglcontextlost', e => { e.preventDefault(); P = null; gl = null; broken = true; if (on === 1) flat(); });
  }
  const flat = () => { box.classList.add('ri-flat'); if (!box.querySelector('.ri-l')) { const i = new Image(); i.className = 'ri-l'; i.alt = ''; i.src = window.RONA_IDLE_LOGO?.[0] || ''; box.prepend(i); } box.classList.add('ri-lit'); };
  const size = () => { const k = Math.min(devicePixelRatio || 1, 1.5) * scale, w = Math.max(2, Math.round(innerWidth * k)), h = Math.max(2, Math.round(innerHeight * k)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); return true; } return false; };
  /* the sign comes up, stays, goes down, comes up in a slightly different place: nothing burns into the screen */
  const LOOP = 64, place = t => { const n = Math.floor(t / LOOP), s = t % LOOP, a = innerWidth / innerHeight, w = Math.min(a * .78, .98) * 1.3645, j = n ? [[-.045, .012], [.05, -.02], [-.02, -.03], [.035, .02]][(n - 1) % 4] : [0, 0], free = Math.max(0, a - w / 1.3645) / 2; return { up: sm(0, 1, Math.min(s / 7.5, (LOOP - 2 - s) / 6)) , box: [Math.max(-free, Math.min(free, j[0])) + .006 * Math.sin(t * .11), -.055 + j[1] + .005 * Math.cos(t * .09), w, w * 652 / 1200], j }; };
  function draw(t, lv) { const p = place(Math.max(0, t - FILL * .72)); gl.uniform2f(U.R, cv.width, cv.height); gl.uniform1f(U.T, (t + 40) % 3600); gl.uniform1f(U.LV, lv); gl.uniform1f(U.UP, p.up); gl.uniform1f(U.DIM, .55 * sm(0, .9, lv)); gl.uniform4f(U.BOX, ...p.box); gl.uniform2f(U.TX, p.j[0] * .8, .5 - .07 - 62 / innerHeight - p.j[1] * .8); gl.drawArrays(gl.TRIANGLES, 0, 3); box.style.setProperty('--rx', (p.j[0] * innerHeight * .8).toFixed(0) + 'px'); box.style.setProperty('--ry', (-p.j[1] * innerHeight * .8).toFixed(0) + 'px'); }
  // Pause only the explicit cabinet visual loops. Never replace global RAF:
  // notification rendering, authorization and business requests must continue.
  const freeze = v => {
    if (v) D.body.dataset.ronaIdle = 'on';
    else if (D.body.dataset.ronaIdle === 'on') { delete D.body.dataset.ronaIdle; window.dispatchEvent(new Event('rona-idle-resume')); }
  };
  function tick(now) { if (!on) return; if (!P) return; id = raf0(tick); if (now - prev < 30 && on === 1 && seen > FILL) return; const dt = now - prev; prev = now; const t = (now - T0) / 1000; seen = t;
    if (on === 2) { const k = (now - Tout) / 1000 / DRAIN; if (k >= 1) return gone(); size(); return draw(t, lvl0 * (1 - k * k * (3 - 2 * k))); }
    const lv = calm.matches ? 1 : Math.min(1, t / FILL), l = lv < 1 ? lv * lv * (3 - 2 * lv) * .55 + lv * .45 : 1; const resized=size(); if (calm.matches) { if (resized || now - (tick.s || 0) > 60000 || t < 8) { tick.s = now; draw(FILL + 20, 1); } } else draw(t, l); if (lv >= 1) { if (t > (calm.matches ? 1 : FILL + 4.2)) box.classList.add('ri-lit'); if (t > FILL + 1 && dt < 400) { slow = slow * .95 + dt * .05; if (slow > 52 && scale > .5) { scale = Math.max(.5, scale - .125); slow = 33; } } } }
  const watch = () => { const d = new Date(); clock.children[0].textContent = d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' }); const s = d.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' }); clock.children[1].textContent = s[0].toUpperCase() + s.slice(1); };
  const permitted = () => !D.hidden && !D.body.classList.contains('off') &&
    (D.body.dataset.role === 'admin' || ['active','selection'].includes(D.body.dataset.cooperation));
  const blocking = () => !!D.querySelector('dialog[open], [data-risk-busy]');
  const alertMarks=()=>new Set([...D.querySelectorAll('[role=alert]')].filter(n=>n.getClientRects().length&&!n.hidden).map(n=>n.textContent.trim()).filter(Boolean));
  let observedAlerts=new Set();
  async function show() {
    if (on || held || !permitted() || blocking()) return false;
    const run = ++generation; on = 1; slow = 33; mind = D.activeElement; observedAlerts=alertMarks();
    if (!box) {
      const st = D.createElement('style'); st.textContent = css; D.head.append(st);
      box = D.createElement('div'); box.className = 'rona-idle'; box.tabIndex = -1;
      box.setAttribute('role','img'); box.setAttribute('aria-label','RONA Trade. ' + HINT);
      box.innerHTML = '<canvas aria-hidden="true"></canvas><div class="ri-t" aria-hidden="true"><b></b><span></span><i></i></div>';
      cv = box.firstChild; clock = box.lastChild; clock.children[2].textContent = HINT;
    }
    box.classList.remove('ri-lit','ri-out'); watch(); D.body.append(box); freeze(true);
    // Pause just the visuals, including while the shader decodes. Avoid concurrent builds on quick wake/re-entry.
    if (!P && !broken) {
      if (!buildFlight) buildFlight = build().catch(e => { broken = true; console.warn('RONA_IDLE: simple picture,',e.message); }).finally(() => {buildFlight=null;});
      await buildFlight;
    }
    if (on !== 1 || generation !== run) return false;
    if (!permitted() || blocking()) { attention(); return false; }
    T0 = prev = performance.now(); seen = 0; tick.s = 0;
    if (broken || calm.matches && !P) { box.offsetWidth; flat(); return true; }
    cancelAnimationFrame(id); id = raf0(tick); return true;
  }
  function gone(restore = true) {
    ++generation; clearTimeout(wakeTimer); cancelAnimationFrame(id); freeze(false);
    on=0; box?.remove(); last=performance.now();
    const focus=mind; mind=null;
    if (restore && focus?.isConnected && !focus.closest('[inert]') && permitted() &&
        !D.querySelector('dialog[open]') && D.activeElement !== focus) focus.focus?.({preventScroll:true});
  }
  function hide() {
    if (on !== 1) return; on = 2; last = performance.now(); freeze(false);
    box.classList.add('ri-out'); Tout=performance.now();
    const t=Math.max(0,(Tout-T0)/1000),v=Math.min(1,t/FILL);
    lvl0=calm.matches?1:v<1?v*v*(3-2*v)*.55+v*.45:1;
    wakeTimer=setTimeout(()=>{if(on===2)gone();},broken||calm.matches||!P?360:DRAIN*1000+700);
  }
  // Existing authenticated UI events can wake immediately. No artificial business event or
  // request is created, and no focus is restored across a cooperation/auth lock.
  function attention() { last=performance.now(); if(on)gone(false); }
  let blockedKey = null, blockedPointer = false, blockedClick = false;
  function consume(e) { if(e.cancelable)e.preventDefault(); e.stopImmediatePropagation(); }
  function act(e) {
    if (!e.isTrusted) return;
    if(e.type==='keyup' && blockedKey===e.code){blockedKey=null;consume(e);return;}
    if(e.type==='keydown' && blockedKey===e.code){consume(e);return;}
    if(e.type==='pointerup' && blockedPointer){blockedPointer=false;blockedClick=true;consume(e);return;}
    if(e.type==='click' && blockedClick){blockedClick=false;consume(e);return;}
    if(e.type==='pointerdown' && !on){blockedPointer=false;blockedClick=false;}
    if(e.type==='pointermove'){
      const x=e.screenX,y=e.screenY;
      if(mx===null){mx=x;my=y;return;}
      if(Math.hypot(x-mx,y-my)<6)return;
      mx=x;my=y;
    }
    last=performance.now(); if(!on)return;
    if(e.type==='keydown')blockedKey=e.code;
    if(e.type==='pointerdown')blockedPointer=true;
    if(e.type==='touchstart')blockedClick=true;
    consume(e); if(on===1)hide();
  }
  for(const n of ['pointermove','pointerdown','pointerup','click','keydown','keyup','wheel','touchstart'])
    addEventListener(n,act,{capture:true,passive:false});
  // A native dialog must never be hidden below the idle overlay; a real
  // cooperation lock/error always wins. Normal polling does not reset idle.
  new MutationObserver(()=>{if(!on)return;const next=alertMarks();if(!permitted()||blocking()||[...next].some(x=>!observedAlerts.has(x)))attention();else observedAlerts=next;})
    .observe(D.body,{subtree:true,childList:true,attributes:true,attributeFilter:['data-cooperation','open','hidden','data-risk-busy']});
  D.addEventListener('visibilitychange',()=>{if(D.hidden){if(on)gone(false);}else{last=performance.now();prev=performance.now();}});
  addEventListener('pagehide',()=>{if(on)gone(false);});
  setInterval(()=>{if(on===1)return watch();if(!on&&!held&&permitted()&&!blocking()&&performance.now()-last>=WAIT)void show();},1000);
  window.RONA_IDLE=Object.freeze({show,hide,attention,hold(v){held=v?1:0;last=performance.now();if(v)attention();},get state(){return {on,broken,scale,wait:WAIT};}});
})();
