/* Owner-approved technical PRICES version marker only; no business data.
 * Active view only. WebSocket heartbeats/reconnect are transport, not API polling. */
export function makePriceMonitorEvents({socketFactory,isVisible,joined,changed,disconnected=()=>{},lpgReference=false,later=setTimeout,cancel=clearTimeout,interval=setInterval,clearEvery=clearInterval}){
 const topic='realtime:rona-price-monitor-updates',path='wss://sxawrwzeobaqwwmlkzws.supabase.co/realtime/v1/websocket?apikey=sb_publishable_W2MxTx00ILiugSyZKp8uyQ_zBzcyorL&vsn=1.0.0';
 let socket=null,joinRef='',seq=0,active=false,versions={PRICES:0,PRICE_PUBLICATIONS:0,...(lpgReference?{LPG_REFERENCE_PUBLICATIONS:0}:{})},heartbeat=0,reconnect=0,joinTimeout=0,failures=0;
 function stop(){cancel(reconnect);reconnect=0;cancel(joinTimeout);joinTimeout=0;clearEvery(heartbeat);heartbeat=0;active=false;const old=socket;socket=null;if(old)try{old.close();}catch{};}
 function retry(){if(!isVisible()||reconnect)return;const delays=[5000,15000,60000,300000];reconnect=later(()=>{reconnect=0;connect();},delays[Math.min(failures++,delays.length-1)]);}
 function connect(){
  if(!isVisible()||socket||reconnect)return;
  let ws;try{ws=socketFactory(path);}catch{retry();return;}
  socket=ws;active=false;joinRef=String(++seq);
  joinTimeout=later(()=>{if(socket===ws){try{ws.close();}catch{};if(socket===ws){stop();retry();}}},15000);
  ws.onopen=()=>{if(socket!==ws)return;try{ws.send(JSON.stringify({topic,event:'phx_join',payload:{config:{broadcast:{ack:false,self:false},presence:{enabled:false},postgres_changes:[{event:'UPDATE',schema:'public',table:'rona_admin_operations_invalidation_v1',filter:'domain=eq.PRICES'},{event:'UPDATE',schema:'public',table:'rona_admin_operations_invalidation_v1',filter:'domain=eq.PRICE_PUBLICATIONS'},...(lpgReference?[{event:'UPDATE',schema:'public',table:'rona_admin_operations_invalidation_v1',filter:'domain=eq.LPG_REFERENCE_PUBLICATIONS'}]:[])],private:false}},ref:joinRef,join_ref:joinRef}));}catch{try{ws.close();}catch{};return;}
   heartbeat=interval(()=>{if(socket===ws&&ws.readyState===1)try{ws.send(JSON.stringify({topic:'phoenix',event:'heartbeat',payload:{},ref:String(++seq),join_ref:null}));}catch{try{ws.close();}catch{}}},25000);
  };
  ws.onmessage=e=>{if(socket!==ws||!isVisible())return;let m;try{m=JSON.parse(String(e.data||''));}catch{return;}
   if(m.topic===topic&&m.event==='phx_reply'&&String(m.ref||'')===joinRef){if(m.payload?.status!=='ok'){try{ws.close();}catch{};return;}if(active)return;active=true;failures=0;cancel(joinTimeout);joinTimeout=0;joined();return;}
   if(m.topic!==topic)return;
   if(m.event==='phx_error'||m.event==='phx_close'){try{ws.close();}catch{};return;}
   if(!active||m.event!=='postgres_changes')return;const r=m.payload?.data?.record||m.payload?.record||{},v=Number(r.version);
   if(!Object.hasOwn(versions,r.domain)||!Number.isSafeInteger(v)||v<=versions[r.domain])return;versions[r.domain]=v;changed(r.domain,v);
  };
  ws.onerror=()=>{if(socket===ws)try{ws.close();}catch{};};
  ws.onclose=()=>{if(socket!==ws)return;socket=null;active=false;cancel(joinTimeout);joinTimeout=0;clearEvery(heartbeat);heartbeat=0;disconnected();retry();};
 }
 return {connect,stop};
}
