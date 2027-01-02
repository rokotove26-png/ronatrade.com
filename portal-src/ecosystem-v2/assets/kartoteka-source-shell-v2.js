/* Original Claude v3 background renderer; source shell/header lifecycle stays intact. No demo data. */
(()=>{'use strict';
const D=document,$=s=>D.querySelector(s),mq=matchMedia('(prefers-reduced-motion: reduce)'),air=$('#kartoteka-source-air');
let calm=mq.matches,silk=null,attempted=false,lost=false,frame=0,last=0,active=false;
const inLens=()=>D.body.dataset.role==='admin'&&D.body.dataset.lens==='people';
const visible=()=>inLens()&&!D.hidden;
function stop(){if(frame)cancelAnimationFrame(frame);frame=0;}
function initialize(){if(attempted||!air)return;attempted=true;try{silk=window.RONA_SILK?.(air)||null;}catch{silk=null;}if(!silk){air.classList.remove('on');return;}air.addEventListener('webglcontextlost',()=>{lost=true;stop();air.classList.remove('on');});air.addEventListener('webglcontextrestored',()=>{lost=false;if(visible()){resize();sync();}else air.classList.remove('on');});}
function resize(){if(!visible()||!silk||lost)return;silk.size();silk.frame(calm?0:performance.now());}
function tick(t){frame=0;if(!visible()||calm||!silk||lost)return;if(t-last>30){last=t;silk.frame(t);}frame=requestAnimationFrame(tick);}
function sync(){const current=inLens(),top=$('.top'),nav=$('#N'),main=$('main');if(!top||!nav||!main)return;
 if(current!==active){active=current;if(current){if(!window.RONA_MONITOR_NAV_V1?.owns(nav))top.insertBefore(nav,top.querySelector('.who'));initialize();resize();}else{if(!window.RONA_MONITOR_NAV_V1?.owns(nav))D.body.insertBefore(nav,main);stop();air?.classList.remove('on');}}
 if(visible()&&!calm&&silk&&!lost&&!frame)frame=requestAnimationFrame(tick);else if(!visible()||calm||lost)stop();
}
function motion(){calm=mq.matches;if(calm)stop();resize();sync();}
let rs;addEventListener('resize',()=>{clearTimeout(rs);rs=setTimeout(resize,120)});mq.addEventListener('change',motion);
new MutationObserver(sync).observe(D.body,{attributes:true,attributeFilter:['data-lens']});D.fonts?.ready.then(()=>{sync();resize()});
D.addEventListener('visibilitychange',()=>{if(D.hidden)stop();else{sync();resize()}});
window.RONA_KARTOTEKA_SHELL={sync,state:()=>({active,calm,frame:!!frame,available:!!silk,lost})};sync();
})();
