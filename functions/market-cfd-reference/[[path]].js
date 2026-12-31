/* Public technical preview only; fixed reference instruments, no portal API or
 * tenant data. The TradingView script runs in a distinct sandboxed document.
 * The privileged portal and its existing CSP are not modified. */
const MODULE='https://widgets.tradingview-widget.com/w/en/tv-single-ticker.js';
const SYMBOLS=Object.freeze({
 brent:'OANDA:BCOUSD',
 wti:'OANDA:WTICOUSD',
 gas:'OANDA:NATGASUSD',
});
const LABELS=Object.freeze({brent:'Brent CFD · OANDA',wti:'WTI CFD · OANDA',gas:'Natural gas CFD · OANDA'});
const ROOT='/market-cfd-reference/';
const CHILD_CSP=[
 "default-src 'none'",
 "script-src https://widgets.tradingview-widget.com",
 "style-src 'unsafe-inline' https://widgets.tradingview-widget.com",
 "img-src data: https://s3-symbol-logo.tradingview.com https://widgets.tradingview-widget.com",
 "font-src https://widgets.tradingview-widget.com",
 "frame-src https://widgets.tradingview-widget.com",
 "connect-src https://widgets.tradingview-widget.com https://widget-sheriff.tradingview-widget.com https://widgetdata.tradingview.com wss://widgetdata.tradingview.com",
 "base-uri 'none'","object-src 'none'","form-action 'none'","frame-ancestors 'self'","sandbox allow-scripts",
].join('; ');
const PREVIEW_CSP="default-src 'none'; style-src 'unsafe-inline'; frame-src 'self'; base-uri 'none'; object-src 'none'; form-action 'none'; frame-ancestors 'none'";
const HEAD='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="referrer" content="no-referrer">';
const child=(id)=> HEAD+`<title>${LABELS[id]}</title><style>html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:transparent;color:#e8c98c;color-scheme:dark;font:11px system-ui}tv-single-ticker{display:block;width:100%;height:auto;--tv-color-text-primary:#e8c98c}tv-single-ticker span{display:block;text-align:center;padding:12px 0;color:#beccdf}</style></head><body><script type="module" src="${MODULE}"></script><tv-single-ticker symbol="${SYMBOLS[id]}" theme="dark" transparent><span>TradingView · quote unavailable until loaded</span></tv-single-ticker></body></html>`;
function sample(id,w,h){
 return `<section class="rm" style="--width:${w}px;--height:${h}px"><header><b>Биржевой монитор</b><span>CFD · OANDA</span></header><main><div class="label">${LABELS[id]}</div><iframe title="${LABELS[id]} — TradingView" src="${ROOT+id}" sandbox="allow-scripts" referrerpolicy="no-referrer" loading="eager"></iframe></main><footer>Индикативная котировка · не цена RONA</footer><nav><b>Сырьё</b><span>Валюты 1/2</span><span>Валюты 2/2</span></nav></section>`;
}
const preview=HEAD+`<title>RONA · isolated CFD reference preview</title><style>*{box-sizing:border-box}body{margin:0;padding:16px;background:#0b0c19;color:#c5d0e1;font:14px system-ui}h1{font-size:17px;font-weight:400;margin:0 0 8px}p{margin:0 0 14px;font-size:12px}.samples{display:flex;flex-wrap:wrap;gap:14px}.rm{box-sizing:border-box;flex:0 0 auto;width:min(var(--width),100%);height:var(--height);padding:7px 12px;display:grid;grid-template-rows:22px minmax(0,1fr) 13px 15px;gap:3px;overflow:hidden;background:radial-gradient(ellipse at 68% 0,#25375775,transparent 65%),linear-gradient(125deg,#101827,#080b17);color:#e8c98c}.rm header{display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #a4b8de40;font-size:15px}.rm header b{font-weight:400}.rm header span{font-size:10px;color:#b8c5d9}.rm main{min-height:0;display:grid;grid-template-rows:14px minmax(0,1fr);gap:4px;overflow:hidden}.rm .label{font-size:10px;color:#b8c5d9}.rm iframe{display:block;border:0;width:100%;height:100%;overflow:hidden}.rm footer{font-size:9px;color:#abbbd1;white-space:nowrap}.rm nav{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;font-size:9px;text-align:center;align-items:center}.rm nav>*{border-bottom:1px solid #91acd43b;color:#adbed4;font-weight:400}.rm nav b{border-color:#e8c98c;color:#f5dcaa}</style></head><body><h1>RONA · технический просмотр изолированных виджетов</h1><p>Официальный TradingView Single Ticker. Публичные цены CFD OANDA, не физические spot и не цены RONA. Размеры 420×220, 340×200, 360×240.</p><div class="samples">${sample('brent',420,220)+sample('wti',340,200)+sample('gas',360,240)}</div></body></html>`;
function response(text,status,csp,frame){
 return new Response(text,{status,headers:{'content-type':status===200?'text/html; charset=utf-8':'text/plain; charset=utf-8','cache-control':'no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff','content-security-policy':csp,'x-frame-options':frame?'SAMEORIGIN':'DENY','permissions-policy':'camera=(), microphone=(), geolocation=(), payment=(), usb=()','x-robots-tag':'noindex, nofollow','x-rona-market-cfd-reference':'isolated-preview-v1'}});
}
export const onRequest=({request})=>{
 const u=new URL(request.url);
 if(request.method!=='GET')return response('Method not allowed',405,PREVIEW_CSP,false);
 if(u.search)return response('Query not allowed',400,PREVIEW_CSP,false);
 if(u.pathname===ROOT+'preview')return response(preview,200,PREVIEW_CSP,false);
 const id=u.pathname.slice(ROOT.length);
 if(!u.pathname.startsWith(ROOT)||!Object.hasOwn(SYMBOLS,id))return response('Not found',404,PREVIEW_CSP,false);
 return response(child(id),200,CHILD_CSP,true);
};
