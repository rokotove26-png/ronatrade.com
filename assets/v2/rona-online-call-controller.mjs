export const allowedOrigin = origin => ['https://ronaoil.com','https://www.ronaoil.com'].includes(origin);
export function classify(e,stage='unknown'){
 const inner=e?.error&&typeof e.error==='object'?e.error:e;
 const name=String(inner?.name||'');
 const type=String(e?.type||'');
 const hint=String(typeof e?.error==='string'?e.error:inner?.message||'').slice(0,512);
 const status=[inner?.status,inner?.statusCode,inner?.response?.status,e?.status,e?.statusCode].find(x=>Number.isInteger(x)&&x>=400&&x<=599);
 if(status)return 'HTTP_'+status;
 if(name==='NotAllowedError'||/notallowed|permission denied|permission dismissed/i.test(type+' '+hint))return 'MIC_DENIED';
 if(name==='NotFoundError'||/notfound|no live microphone|no microphone/i.test(type+' '+hint))return 'MIC_NOT_FOUND';
 if(name==='NotReadableError'||/notreadable|device in use/i.test(type+' '+hint))return 'MIC_BUSY';
 if(name==='SecurityError'||/securityerror/i.test(type))return 'BROWSER_SECURITY';
 if(stage==='microphone-preflight'||e?.stage==='microphone-preflight'||type.startsWith('microphone-preflight'))return 'MIC_PREFLIGHT';
 if(/failed to fetch|network|load failed|connection/i.test(hint))return 'NETWORK';
 return 'SDK_START_FAILED';
}
export function createController({origin,loadConfig,loadSDK,onState,onDiagnostic=()=>{},checkBrowser=()=>null,setTimer=setTimeout,clearTimer=clearTimeout,maxMs=180000}){
 let sdk=null,used=false,cancelled=false,deadline=null,active=false;
 const report=s=>onState(s);
 const diag=code=>onDiagnostic(code);
 const stopSDK=async()=>{if(sdk)try{await sdk.stop()}catch{/* local stop is best effort; server-side duration required */}};
 const stop=async(reason='ended')=>{cancelled=true;active=false;clearTimer(deadline);report(reason);await stopSDK()};
 const fail=async code=>{diag(code);await stop('error');return false};
 const start=async(consent)=>{
  if(!allowedOrigin(origin)||consent!==true||used)return false;
  used=true;report('connecting');if(maxMs!==null)deadline=setTimer(()=>void stop('timeout'),maxMs);
  const browserIssue=checkBrowser();if(browserIssue)return fail(browserIssue);
  diag('SDK_LOADING');let SDK;
  try{SDK=await loadSDK()}catch{return cancelled?false:fail('SDK_LOAD_FAILED')}
  if(cancelled)return false;
  if(typeof SDK!=='function')return fail('SDK_EXPORT_INVALID');
  diag('CONFIG_LOADING');let cfg;
  try{cfg=await loadConfig()}catch(e){return cancelled?false:fail(e?.safeCode&&/^CONFIG_(?:HTTP_[45][0-9]{2}|NETWORK|INVALID|UNARMED|CONSUMED)$/.test(e.safeCode)?e.safeCode:'CONFIG_INVALID')}
  if(cancelled)return false;
  if(!cfg||typeof cfg.publicKey!=='string'||!cfg.publicKey||! /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(cfg.assistantId))return fail('CONFIG_INVALID');
  try{
   sdk=new SDK(cfg.publicKey);
   sdk.on('call-start',()=>{if(cancelled){void stopSDK();return;}active=true;diag('CONNECTED');report('active')});
   sdk.on('call-end',()=>{if(cancelled)return;cancelled=true;active=false;clearTimer(deadline);report('ended')});
   sdk.on('error',e=>{if(!cancelled)void fail(classify(e))});
   sdk.on('call-start-failed',e=>{if(!cancelled)void fail(classify(e,e?.stage))});
   sdk.on('call-start-progress',e=>{if(cancelled||active)return;const stages={'microphone-preflight':'MIC_CHECK','web-call-creation':'PROVIDER_REQUEST','call-join':'VOICE_CONNECT','daily-join':'VOICE_CONNECT','initialization':'MIC_CHECK'};if(stages[e?.stage])diag(stages[e.stage])});
   diag('MIC_CHECK');
   await sdk.start(cfg.assistantId); // fixed saved assistant only; no overrides
   if(cancelled){await stopSDK();return false}
   // SDK call-start event is the only success indication.
   return true;
  }catch(e){return cancelled?false:fail(classify(e))}
 };
 return {start,stop,get used(){return used},get active(){return active}};
}
