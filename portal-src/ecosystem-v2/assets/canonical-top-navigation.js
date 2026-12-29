(()=>{
'use strict';
const D=document,$=s=>D.querySelector(s);
/* Visual-only header measurement: the original logo and controls determine its size. */
const portalHeader=$('.top'),portalNav=$('#N'),portalLogo=portalHeader?.querySelector('.logo'),portalWho=portalHeader?.querySelector('.who');let portalLayoutKey='';
function syncPortalHeader(){
 if(!portalHeader||!portalNav||!portalLogo||!portalWho)return;
 const h=portalHeader.getBoundingClientRect(),n=portalNav.getBoundingClientRect(),l=portalLogo.getBoundingClientRect(),w=portalWho.getBoundingClientRect();
 const headerBottom=Math.ceil(h.bottom),navHeight=Math.ceil(n.height),centeredLeft=(D.documentElement.clientWidth-n.width)/2,centeredRight=centeredLeft+n.width;
 // A native-sized centered dock shares the original logo/control row only if
 // its actual bounds fit both sides. Otherwise keep a safe second row.
 const inline=innerWidth>900&&l.width>0&&w.width>0&&centeredLeft>=l.right+12&&centeredRight<=w.left-12;
 const next=inline?Math.max(0,Math.round((l.top+l.bottom-n.height)*50)/100):headerBottom+6;
 const key=[next,headerBottom,navHeight,inline].join('/');if(key===portalLayoutKey)return;portalLayoutKey=key;
 D.body.dataset.topNavLayout=inline?'inline':'stacked';D.body.style.setProperty('--portal-nav-top',next+'px');D.body.style.setProperty('--portal-header-bottom',headerBottom+'px');D.body.style.setProperty('--portal-nav-height',navHeight+'px');window.dispatchEvent(new Event('resize'));
}
syncPortalHeader();if(typeof ResizeObserver==='function'&&portalHeader&&portalNav){const observer=new ResizeObserver(syncPortalHeader);for(const element of [portalHeader,portalNav,portalLogo,portalWho])if(element)observer.observe(element);}D.fonts.ready.then(syncPortalHeader);window.addEventListener('resize',syncPortalHeader);
})();
