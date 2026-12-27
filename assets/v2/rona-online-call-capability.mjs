import config from './rona-online-call-config.mjs';
import {allowedOrigin,createController} from './rona-online-call-controller.mjs';
const approved=config.assistantId;
function exact(arr,values){return Array.isArray(arr)&&arr.length===values.length&&values.every(x=>arr.includes(x))}
function jsonPart(x){return JSON.parse(atob(x.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(x.length/4)*4,'=')))}
export function checkTestBearer(token,origin,now=Math.floor(Date.now()/1000)){
 // Client-side JWT sanity filter only: Vapi validates the HS256 signature, origin and assistant.
 // Bearer is replayable until its expiry and is NOT owner authentication or a hard one-use server grant.
 try{
  if(!allowedOrigin(origin)||typeof token!=='string'||token.length>4096)return false;
  const parts=token.split('.');if(parts.length!==3||!parts.every(p=>/^[A-Za-z0-9_-]+$/.test(p)))return false;
  const h=jsonPart(parts[0]),p=jsonPart(parts[1]),r=p.token?.restrictions;
  return h.alg==='HS256'&&p.token?.tag==='public'&&Number.isInteger(p.exp)&&p.exp>now&&p.exp<=now+180&&(!p.nbf||p.nbf<=now)&&exact(r?.allowedOrigins,[origin])&&exact(r?.allowedAssistantIds,[approved])&&r?.allowTransientAssistant===false&&r?.enabled!==false;
 }catch{return false}
}
export function createCapability({origin,bearer=null,now=()=>Math.floor(Date.now()/1000),settings=config}={}){
 if(!allowedOrigin(origin))return {mode:'gated',take:()=>null};
 // Public activation after approval only; no client quotas or artificial duration limit.
 if(settings.mode==='public'&&typeof settings.publicKey==='string'&&settings.publicKey.length>=8&&settings.assistantId===approved)return {mode:'public',take:()=>settings.publicKey};
 // Dedicated PUBLIC test keys may be supplied by the owner after provider-side scope was verified.
 // Client cannot prove their scope or expiry. They are extractable/replayable until revoked.
 const publicShape=t=>typeof t==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(t);
 const valid=t=>publicShape(t)||checkTestBearer(t,origin,now());
 if(!valid(bearer))return {mode:'gated',take:()=>null};
 let value=bearer;
 return {mode:'closed-test',take:()=>{const token=value;value=null;return valid(token)?token:null}};
}
export function makeCallController(capability,{origin,onState,onDiagnostic,checkBrowser}){
 return createController({origin,onState,onDiagnostic,checkBrowser,maxMs:capability.mode==='public'?null:180000,
  loadSDK:async()=> (await import('./rona-online-call-sdk.mjs')).default,
  loadConfig:async()=>{const key=capability.take();if(!key)throw {safeCode:'CONFIG_CONSUMED'};return {publicKey:key,assistantId:approved}}
 });
}
