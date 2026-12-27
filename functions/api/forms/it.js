import { handleConsultationForm } from './investments.js';
export function onRequest(context) {
  if (context.request.method === 'POST') return handleConsultationForm(context,'it');
  return new Response(JSON.stringify({success:false,code:'METHOD_NOT_ALLOWED'}),{status:405,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
}
