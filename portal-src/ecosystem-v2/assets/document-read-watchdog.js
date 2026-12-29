// Read-only local OCR guard. Never turn timeout/abort into extracted facts.
export const READ_TIMEOUTS=Object.freeze({module:45000,fileBytes:45000,pdf:90000,ocrInit:150000,ocrPage:120000,cleanup:5000});
export function boundedOperation(start,{signal,timeoutMs=READ_TIMEOUTS.pdf,code='READ_TIMEOUT',onStop,onLateValue}={}){
 return new Promise((resolve,reject)=>{
  let finished=false,timer;
  const cleanup=()=>{clearTimeout(timer);signal?.removeEventListener('abort',cancel);};
  const quiet=fn=>{try{Promise.resolve(fn?.()).catch(()=>{});}catch{}};
  const fail=(reason,stopped=false)=>{if(finished)return;finished=true;cleanup();if(stopped)quiet(onStop);reject(reason);};
  const cancel=()=>fail(Error('CANCELLED'),true);
  if(signal?.aborted){cancel();return;}
  signal?.addEventListener('abort',cancel,{once:true});
  timer=setTimeout(()=>fail(Error(code),true),timeoutMs);
  let operation;try{operation=start();}catch(e){fail(e);return;}
  Promise.resolve(operation).then(value=>{if(finished){quiet(()=>onLateValue?.(value));return;}finished=true;cleanup();resolve(value);},e=>fail(e));
 });
}
export async function boundedCleanup(start){try{await boundedOperation(start,{timeoutMs:READ_TIMEOUTS.cleanup,code:'READ_TIMEOUT_CLEANUP'});}catch{}}
