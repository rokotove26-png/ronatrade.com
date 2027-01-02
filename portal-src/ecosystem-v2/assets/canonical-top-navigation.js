(()=>{
'use strict';
const D=document,$=s=>D.querySelector(s);
/* Visual-only header measurement: the original logo and controls determine its size. */
const portalHeader=$('.top'),portalNav=$('#N'),portalLogo=portalHeader?.querySelector('.logo'),portalWho=portalHeader?.querySelector('.who'),portalIdentity=$('body>.firm'),portalMain=$('main');let portalLayoutKey='';
const set=(name,value)=>{const s=D.body.style;if(s.getPropertyValue(name)!==value)s.setProperty(name,value)};
function syncPortalHeader(){
 if(window.RONA_MONITOR_NAV_V1?.active){window.RONA_MONITOR_NAV_V1.measure();return;}
 if(!portalHeader||!portalNav||!portalLogo||!portalWho||D.body.dataset.clientRequestsNative==='true')return;
 const h=portalHeader.getBoundingClientRect(),n=portalNav.getBoundingClientRect(),l=portalLogo.getBoundingClientRect(),w=portalWho.getBoundingClientRect();
 const headerBottom=Math.ceil(h.bottom),navHeight=Math.ceil(n.height),centeredLeft=(D.documentElement.clientWidth-n.width)/2,centeredRight=centeredLeft+n.width;
 // The approved dock is centered where possible and clamped within the
 // actual safe gap, exactly as the administrator header. Never hide a label
 // to pretend a clipped desktop dock fits; stack when the measured gap is smaller.
 const leftEdge=l.right+10,rightEdge=w.left-10;
 const navLeft=Math.max(leftEdge,Math.min(centeredLeft,rightEdge-n.width));
 const inline=innerWidth>900&&l.width>0&&w.width>0&&rightEdge-leftEdge>=n.width&&portalNav.scrollWidth<=portalNav.clientWidth+1;
 const actualNavLeft=inline?navLeft:centeredLeft,actualNavRight=actualNavLeft+n.width;
 const next=inline?Math.max(0,Math.round((l.top+l.bottom-n.height)*50)/100):headerBottom+6;
 // Reserve an identity row only when the authentic existing control is visible.
 // Its upper boundary is the right action row, or the dock/brand when their
 // horizontal footprint crosses the pill. No overlap, even with a long name.
 const i=portalIdentity?.getBoundingClientRect(),visible=!!(i?.width&&i.height);
 const edge=visible?Math.max(w.bottom,i.left<actualNavRight&&i.right>actualNavLeft?next+navHeight:0,i.left<l.right&&i.right>l.left?l.bottom:0):0;
 const minimum=visible?Math.ceil(edge+i.height+16):0;
 const key=[next,headerBottom,navHeight,inline,inline?navLeft:0,edge,i?.height||0,minimum].join('/');
 if(key!==portalLayoutKey){
  portalLayoutKey=key;D.body.dataset.topNavLayout=inline?'inline':'stacked';
  set('--portal-nav-top',next+'px');set('--portal-header-bottom',headerBottom+'px');set('--portal-nav-height',navHeight+'px');set('--portal-nav-left',navLeft+'px');
  if(portalIdentity){set('--portal-identity-edge',edge+'px');set('--portal-identity-height',(i?.height||0)+'px');set('--portal-identity-min-top',minimum+'px');}
  window.dispatchEvent(new Event('resize'));
 }
 // Desktop real section border: respect native section margin or fixed height.
 // On a scrolling page the first section stays anchored to its document start.
 // Mobile visual sections may reserve a tall canvas afterwards: the CSS midpoint
 // uses the logical start of that section, directly below the stacked controls.
 if(portalMain&&visible&&innerWidth>900){
  const style=getComputedStyle(portalMain),scroll=style.position==='fixed'?0:scrollY;
  const logical=portalMain.getBoundingClientRect().top+scroll+parseFloat(style.paddingTop);
  const borders=[...portalMain.children].filter(x=>x.firstElementChild&&x.getClientRects().length).map(x=>x.getBoundingClientRect().top+scroll);
  const lower=Math.max(minimum,logical,borders.length?Math.min(...borders):logical);
  set('--portal-identity-top',((edge+lower-i.height)/2)+'px');
 }else if(portalIdentity&&D.body.style.getPropertyValue('--portal-identity-top'))D.body.style.removeProperty('--portal-identity-top');
}
syncPortalHeader();if(typeof ResizeObserver==='function'&&portalHeader&&portalNav){const observer=new ResizeObserver(syncPortalHeader);for(const element of [portalHeader,portalNav,portalLogo,portalWho,portalIdentity,portalMain,...(portalMain?.children||[])])if(element)observer.observe(element);}
if(portalIdentity&&typeof MutationObserver==='function')new MutationObserver(syncPortalHeader).observe(D.body,{attributes:true,attributeFilter:['data-lens','data-state']});
D.fonts.ready.then(syncPortalHeader);window.addEventListener('resize',syncPortalHeader);
})();
