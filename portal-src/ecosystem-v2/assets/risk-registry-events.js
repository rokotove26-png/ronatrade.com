// Subscribe only to the existing public generic registry revision while the
// owning cabinet is visible. The signal never contains a risk, name, or card data.
// All results still come from the owner-only same-origin read endpoint.
export function makeRiskLiveRefresh({socketFactory,isVisible,refresh,now=()=>Date.now(),later=setTimeout,cancel=clearTimeout,interval=setInterval,clearEvery=clearInterval}){
 const topic='realtime:rona-risk-registry-updates',path='wss://sxawrwzeobaqwwmlkzws.supabase.co/realtime/v1/websocket?apikey=sb_publishable_W2MxTx00ILiugSyZKp8uyQ_zBzcyorL&vsn=1.0.0';
 let socket=null,joinRef='',seq=0,joined=false,version=0,heartbeat=0,reconnect=0,debounce=0,joinTimeout=0,failures=0,lastRefresh=-Infinity,everStarted=false,dirty=false;
 const visible=()=>isVisible();
 const stopTimer=(name)=>{if(name==='reconnect'){cancel(reconnect);reconnect=0;}else if(name==='debounce'){cancel(debounce);debounce=0;}else if(name==='join'){cancel(joinTimeout);joinTimeout=0;}else{clearEvery(heartbeat);heartbeat=0;}};
 function schedule(force=false){dirty=true;if(!visible())return;if(debounce)cancel(debounce);debounce=later(()=>{debounce=0;if(!visible()||!dirty)return;dirty=false;lastRefresh=now();refresh();},force?0:300);}
 function stop(){stopTimer('reconnect');stopTimer('join');stopTimer('debounce');stopTimer('heartbeat');joined=false;const old=socket;socket=null;if(old)try{old.close();}catch{};}
 function retry(){if(!visible()||reconnect)return;const delays=[5000,15000,60000,300000];reconnect=later(()=>{reconnect=0;connect();},delays[Math.min(failures++,delays.length-1)]);}
 function connect(){
  if(!visible()||socket||reconnect)return;
  let ws;try{ws=socketFactory(path);}catch{retry();return;}
  socket=ws;joined=false;joinRef=String(++seq);
  joinTimeout=later(()=>{if(socket===ws){try{ws.close();}catch{};if(socket===ws){stop();retry();}}},15000);
  ws.onopen=()=>{if(socket!==ws)return;try{ws.send(JSON.stringify({topic,event:'phx_join',payload:{config:{broadcast:{ack:false,self:false},presence:{enabled:false},postgres_changes:[{event:'UPDATE',schema:'public',table:'rona_admin_operations_invalidation_v1',filter:'domain=eq.REGISTRY'}],private:false}},ref:joinRef,join_ref:joinRef}));}catch{try{ws.close();}catch{};return;}
   heartbeat=interval(()=>{if(socket===ws&&ws.readyState===1)try{ws.send(JSON.stringify({topic:'phoenix',event:'heartbeat',payload:{},ref:String(++seq),join_ref:null}));}catch{try{ws.close();}catch{}}},25000);
  };
  ws.onmessage=e=>{if(socket!==ws)return;let m;try{m=JSON.parse(String(e.data||''));}catch{return;}
   if(m.topic===topic&&m.event==='phx_reply'&&String(m.ref||'')===joinRef){if(m.payload?.status!=='ok'){try{ws.close();}catch{};return;}joined=true;failures=0;stopTimer('join');schedule();return;}
   if(m.topic!==topic)return;
   if(m.event==='phx_error'||m.event==='phx_close'){try{ws.close();}catch{};return;}
   if(!joined||m.event!=='postgres_changes')return;const r=m.payload?.data?.record||m.payload?.record||{},v=Number(r.version);
   if(r.domain!=='REGISTRY'||!Number.isSafeInteger(v)||v<=version)return;version=v;schedule();
  };
  ws.onerror=()=>{if(socket===ws)try{ws.close();}catch{};};
  ws.onclose=()=>{if(socket!==ws)return;socket=null;joined=false;stopTimer('join');stopTimer('heartbeat');dirty=true;retry();};
 }
 function viewChanged(){if(!visible()){dirty=true;stop();return;}if(!everStarted){everStarted=true;connect();return;}if(now()-lastRefresh>1000&&(!socket||dirty))schedule();connect();}
 function focus(){if(!visible())return;if(!joined&&now()-lastRefresh>=60000)schedule();connect();}
 return {viewChanged,focus,stop,connected:()=>joined};
}
