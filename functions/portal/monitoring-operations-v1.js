/* Exact, admin-only owner RPC mapping. Existing owner-api supplies cookie,
 * same-origin, authenticated PostgREST and server-side owner_r1_actor gate. */
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const fields={GU12:['number','date'],LOADING_DATE:['date'],WAYBILL:['number','date','documentId','sha256'],DISPATCH:['loadingDate','date'],ARRIVAL:['date'],UNLOAD:['date']};
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...k].sort().join('|');
const text=(x,n)=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=n&&!/[\x00-\x1f\x7f]/.test(x);
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
export const monitoringOperationRoute=path=>/^\/admin\/monitoring\/deals\/DEAL-\d{4}-\d{3,}\/operations(?:\/attest|\/waybill-lookup)?$/.test(path);
export function monitoringOperationSpec(path,method,body){
 const match=/^\/admin\/monitoring\/deals\/(DEAL-\d{4}-\d{3,})\/operations(\/attest|\/waybill-lookup)?$/.exec(path);
 if(!match)return null;
 if(!match[2]&&method==='GET')return ['owner_monitoring_operation_state_v1',{p_deal_id:match[1]}];
 if(match[2]==='/waybill-lookup'&&method==='POST'&&exact(body,['sha256'])&&typeof body.sha256==='string'&&/^[a-f0-9]{64}$/.test(body.sha256))return ['owner_monitoring_waybill_lookup_v1',{p_deal_id:match[1],p_sha256:body.sha256}];
 if(match[2]!=='/attest'||method!=='POST'||!exact(body,['expectedRevision','expectedEventId','idempotencyKey','action','payload','confirm'])||!Number.isSafeInteger(body.expectedRevision)||body.expectedRevision<0||body.expectedRevision>2147483646||!(body.expectedRevision===0?body.expectedEventId===null:uuid.test(body.expectedEventId||''))||!uuid.test(body.idempotencyKey||'')||body.confirm!==true||!Object.hasOwn(fields,body.action)||!exact(body.payload,fields[body.action])||!date(body.payload.date))return null;
 const p=body.payload;
 if((body.action==='GU12'||body.action==='WAYBILL')&&!text(p.number,120)||body.action==='DISPATCH'&&(!date(p.loadingDate)||p.loadingDate>p.date)||body.action==='WAYBILL'&&(!text(p.documentId,160)||typeof p.sha256!=='string'||!/^[a-f0-9]{64}$/.test(p.sha256)))return null;
 return ['owner_monitoring_operation_attest_v1',{p_deal_id:match[1],p_expected_revision:body.expectedRevision,p_expected_event_id:body.expectedEventId,p_idempotency_key:body.idempotencyKey,p_action:body.action,p_payload:p,p_confirm:true}];
}
