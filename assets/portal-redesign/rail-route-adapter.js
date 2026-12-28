(() => {
 'use strict';
 // The current rail renderer owns the selected deal and its server projection.
 // No network requests, no derived stations, no records retained across selections.
 const points = rows => (Array.isArray(rows) ? rows : []).flatMap(p => {
   const pair = Array.isArray(p) ? p : [p?.lng, p?.lat];
   return pair.length===2 && pair.every(v=>v!==null&&v!==''&&v!==undefined&&Number.isFinite(Number(v))) &&
     Math.abs(Number(pair[0]))<=180 && Math.abs(Number(pair[1]))<=85.0512 ? [[Number(pair[0]),Number(pair[1])]] : [];
 });
 const projection = state => {
   const c=state?.context, m=c?.mapData;
   if(!m || !c.dealKey) return null;
   // Do not collapse distinct cohorts or claim a determined position for an unresolved route.
   if(Array.isArray(m.routeCohorts)&&m.routeCohorts.length>1) return null;
   const plan=points(m.plannedRoute?.points), fact=points(m.actualRoute?.points);
   if(plan.length<2 && fact.length<2) return null;
   return {id:String(c.dealKey),plan,fact};
 };
 let route=null, lastKey='', host=null, view=null, control=null, G=null, busy=false, frameId=0,
     observer=null, chosen2d=false, generation=0, failed=false;
 function close(){
   generation++;cancelAnimationFrame(frameId);frameId=0;
   observer?.disconnect();observer=null;
   if(view){const old=view;view=null;old.remove();try{old.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext()}catch{}}
   if(control){control.remove();control=null}
   if(host){host.classList.remove('rona-rd-world-active');host=null}
   G=null;busy=false;
 }
 window.RONA_ROUTE=(id,r)=>{
   const next={id:String(id||''),plan:points(r?.plan),fact:points(r?.fact)};
   if(!next.id||(next.plan.length<2&&next.fact.length<2)){route=null;return false}
   route=next; return true;
 };
 function render(){
   if(!G||!view||!host?.isConnected||!route||chosen2d||document.hidden||!document.querySelector('#page-monitoring.active')) return;
   try{
     const rect=view.getBoundingClientRect();
     if(rect.width<10||rect.height<10)return;
     const w=Math.round(rect.width),h=Math.round(rect.height),d=Math.min(window.devicePixelRatio||1,1.5);
     if(view.width!==Math.round(w*d)||view.height!==Math.round(h*d))G.size(w,h,d);
     const t=performance.now()/1000, head=G.fact?.end||0;
     G.draw({t,ox:0,oy:0,at:G.fact?.length?G.place(head):undefined,wave:(t/6)%1,head,n:0,sel:-1});
     if(!matchMedia('(prefers-reduced-motion: reduce)').matches)frameId=requestAnimationFrame(render);
   }catch{failed=true;close()}
 }
 async function attach(el){
   if(busy||failed||typeof window.RONA_WORLD!=='function')return;
   busy=true;host=el;
   const token=++generation;
   const c=document.createElement('canvas');c.className='rona-rd-world';c.setAttribute('aria-label','Объёмная карта маршрута: план и фактический путь');c.setAttribute('role','img');
   c.addEventListener('webglcontextlost',e=>{e.preventDefault();if(c!==view)return;failed=true;close()});
   view=c;host.append(c);c.hidden=true;
   try{
     const engine=await window.RONA_WORLD(c);
     if(token!==generation||!host?.isConnected){try{c.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext()}catch{}return}
     if(!engine){failed=true;close();return}
     G=engine;
     const rect=host.getBoundingClientRect(),w=Math.max(300,Math.round(rect.width)),h=Math.max(220,Math.round(rect.height));
     G.size(w,h,Math.min(window.devicePixelRatio||1,1.5));
     G.route(route.plan,route.fact);
     Object.assign(G.cam,G.fit(w,h,G.cam.p)||{});
     let grab=null;
     c.addEventListener('pointerdown',e=>{if(c.hidden)return;grab={x:e.clientX,y:e.clientY,rotate:e.shiftKey||e.button===2};c.setPointerCapture?.(e.pointerId)});
     c.addEventListener('pointermove',e=>{if(!grab||!G)return;const dx=e.clientX-grab.x,dy=e.clientY-grab.y;grab.x=e.clientX;grab.y=e.clientY;const cam=G.cam;if(grab.rotate){cam.y=Math.max(-1.5,Math.min(1.5,cam.y-dx*.005));cam.p=Math.max(.28,Math.min(1.35,cam.p+dy*.004))}else{const k=cam.d/G.focal(),u=-dx*k,v=-dy*k/Math.sin(cam.p);cam.x=Math.max(-165,Math.min(188,cam.x+u*Math.cos(cam.y)+v*Math.sin(cam.y)));cam.z=Math.max(-112,Math.min(64,cam.z-u*Math.sin(cam.y)+v*Math.cos(cam.y)))}if(matchMedia('(prefers-reduced-motion: reduce)').matches)render()});
     for(const event of ['pointerup','pointercancel','lostpointercapture'])c.addEventListener(event,()=>{grab=null});
     c.addEventListener('contextmenu',e=>e.preventDefault());
     c.addEventListener('wheel',e=>{e.preventDefault();if(!G)return;G.cam.d=Math.max(4.5,Math.min(330,G.cam.d*Math.exp(Math.max(-120,Math.min(120,e.deltaY))*.0016)));if(matchMedia('(prefers-reduced-motion: reduce)').matches)render()},{passive:false});
     const btn=document.createElement('button');btn.type='button';btn.className='rona-rd-world-toggle';btn.textContent=window._t?.('Подробная карта 2D')||'Подробная карта 2D';
     btn.addEventListener('click',()=>{
       chosen2d=!chosen2d; c.hidden=chosen2d; host.classList.toggle('rona-rd-world-active',!chosen2d);
       btn.textContent=chosen2d?(window._t?.('Объёмная карта 3D')||'Объёмная карта 3D'):(window._t?.('Подробная карта 2D')||'Подробная карта 2D');
       cancelAnimationFrame(frameId);if(!chosen2d)render();
     });
     control=btn;host.append(btn);c.hidden=false;host.classList.add('rona-rd-world-active');
     observer=new ResizeObserver(()=>{if(!G||chosen2d)return;cancelAnimationFrame(frameId);render()});observer.observe(host);
     render();
   }catch{failed=true;close()}finally{if(token===generation)busy=false}
 }
 function refresh(){
   const page=document.querySelector('#page-monitoring.active');
   if(!page){if(host)close();lastKey='';route=null;return}
   const el=page.querySelector('.rona-rail-v4-map-canvas'), p=projection(el?.__ronaRailMapState);
   if(!el||!p){if(host)close();lastKey='';route=null;return}
   const key=JSON.stringify(p);
   if(el!==host||key!==lastKey){
     if(host)close();lastKey=key;chosen2d=false;
     if(window.RONA_ROUTE(p.id,p))attach(el);
   }else if(!G&&!busy&&!failed)attach(el);
 }
 // Existing module DOM is frequently rebuilt: no global snapshots or duplicated API calls.
 let timer=0;
 const schedule=()=>{clearTimeout(timer);timer=setTimeout(refresh,100)};
 new MutationObserver(schedule).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});
 document.addEventListener('visibilitychange',()=>{cancelAnimationFrame(frameId);if(!document.hidden){refresh();render()}});
 schedule();
})();
