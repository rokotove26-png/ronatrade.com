// Pure projection functions: never infer a transport type or a location from UI text.
export const mode=v=>v===undefined||v===null?'rail':v==='rail'||v==='road'?v:null;
const validPoint=p=>Array.isArray(p)&&p.length===2&&typeof p[0]==='number'&&typeof p[1]==='number'&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[0]>=-180&&p[0]<=180&&p[1]>=-90&&p[1]<=90;
const pathPoints=a=>Array.isArray(a)&&a.every(validPoint)?a:[];
const text=x=>typeof x==='string'?x:'';
export const planningTonnes=kind=>kind==='LPG'?20:kind==='GASOLINE'||kind==='DIESEL'?25:null;
export function roadProjection(deals,assignments,positions,plans,{clientId,contractId,now=Date.now(),staleAfterMs=15*60e3}={}){
 const authorized=new Map(deals.filter(d=>d.v==='road'&&d.deal_id&&d.id).map(d=>[String(d.id),d]));
 const result=[],plannedRouteByDeal={},actualRouteByDeal={},actualRouteByVehicle={};
 for(const [key,d] of authorized){
  const rows=assignments.filter(a=>String(a.deal_key)===key&&text(a.vehicle_number));const seen=new Set(),vehicles=[];actualRouteByVehicle[d.deal_id]={};
  for(const a of rows){const number=text(a.vehicle_number);if(seen.has(number))throw new Error('DUPLICATE_VEHICLE');seen.add(number);const points=positions.filter(p=>String(p.assignment_key)===String(a.id)&&['TRACCAR','CARRIER_CONFIRMED'].includes(p.source_kind)&&validPoint([p.longitude,p.latitude])&&Number.isFinite(Date.parse(p.observed_at))&&Date.parse(p.observed_at)<=now+300e3).sort((a,b)=>Date.parse(a.observed_at)-Date.parse(b.observed_at));
   const last=points.at(-1),assignmentOpen=!a.revoked_at&&(!a.active_until||Date.parse(a.active_until)>=now)&&(!a.active_from||Date.parse(a.active_from)<=now),fresh=last&&assignmentOpen&&now-Date.parse(last.observed_at)<=staleAfterMs;
   if(points.length)actualRouteByVehicle[d.deal_id][number]=points.map(p=>[p.longitude,p.latitude]);
   vehicles.push({vehicleNumber:number,vehicle_number:number,actual_load_tonnes:a.actual_load_tonnes===null||a.actual_load_tonnes===undefined?null:Number(a.actual_load_tonnes),cmr_number:a.cmr_number||null,location:last?`${last.latitude.toFixed(5)}, ${last.longitude.toFixed(5)}`:null,operation:last?(fresh?'POSITION_CONFIRMED':'POSITION_STALE'):null,operationAt:last?.observed_at??null,position_source:last?.source_kind??null,position_status:last?(fresh?'CONFIRMED':'STALE'):null,longitude:last?.longitude??null,latitude:last?.latitude??null,coordinates:last?[last.longitude,last.latitude]:null});
  }
  const plan=plans.find(p=>String(p.deal_key)===key),pp=pathPoints(plan?.plan_geojson?.type==='LineString'?plan.plan_geojson.coordinates:[]);if(pp.length>=2)plannedRouteByDeal[d.deal_id]=pp;
  // Never connect points of different vehicles. A deal-level actual path exists only for a single actual vehicle.
  if(vehicles.length===1){const trail=actualRouteByVehicle[d.deal_id][vehicles[0].vehicleNumber];if(trail?.length)actualRouteByDeal[d.deal_id]=trail;}
  const cmr=[...new Set(vehicles.map(x=>x.cmr_number).filter(Boolean))];result.push({deal_id:d.deal_id,v:'road',destination_address:d.road_destination_address??null,wag:vehicles.length||null,gu:cmr.length===1?cmr[0]:null,cmr_numbers:cmr,monitoring_state:vehicles.some(x=>x.position_status==='CONFIRMED')?'ready':vehicles.some(x=>x.position_status==='STALE')?'stale':'empty',vehicles});
 }
 return {clientRoadAuthority:{scope:'AUTHENTICATED_CLIENT_CONTRACT',clientId,contractId},deals:result,plannedRouteByDeal,actualRouteByDeal,actualRouteByVehicle};
}
