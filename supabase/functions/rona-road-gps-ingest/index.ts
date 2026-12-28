import postgres from 'postgres';
import {createRoadGpsIngress} from '../_shared/road-transport-v1/ingest.mjs';
const db=Deno.env.get('SUPABASE_DB_URL');
if(!db)throw new Error('Database connection unavailable');
const sql=postgres(db,{max:1,prepare:false,idle_timeout:15,connect_timeout:5});
const record=async(p:{tokenSha256:string,longitude:number,latitude:number,observedAt:string})=>{
 const rows=await sql`select portal_private.road_record_traccar_v1(${p.tokenSha256},${p.longitude}::double precision,${p.latitude}::double precision,${p.observedAt}::timestamptz) as accepted`;
 return rows.length===1&&rows[0].accepted===true;
};
Deno.serve(createRoadGpsIngress({record,enabled:Deno.env.get('RONA_ROAD_GPS_INGEST_ENABLED')==='true'}));
