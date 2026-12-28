import {readTraccarReport} from './traccar.mjs';
const headers={'cache-control':'no-store','content-type':'text/plain; charset=utf-8','x-content-type-options':'nosniff'};
const reply=(body,status)=>new Response(body,{status,headers});
// No raw tokens, position payloads or personal information written to logs or returned to the device.
export function createRoadGpsIngress({record,enabled=false,clock=Date.now}){return async req=>{
 if(!enabled)return reply('Not available',503);
 if(req.method!=='POST')return reply('Method not allowed',405);
 let data;try{data=await readTraccarReport(req,clock())}catch{return reply('Invalid report',400)}
 try{return await record(data)?reply('',200):reply('Not accepted',403)}catch{return reply('Not available',503)}
};}
