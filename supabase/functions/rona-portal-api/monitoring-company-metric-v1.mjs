// Display-only scoped Companies count for valid immutable new Monitor registrations.
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const text=(v,n)=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=n&&!/[\x00-\x1f\x7f]/.test(v);
export async function monitoringCompanyCounts(sql,c,contexts){
 if(!Array.isArray(contexts)||contexts.some(x=>!text(x?.client_id,80)||!text(x?.contract_id,120)))return null;
 const input=contexts.map((x,ord)=>({client_id:x.client_id,contract_id:x.contract_id,ord}));
 if(!input.length)return [];
 if(new Set(input.map(x=>JSON.stringify([x.client_id,x.contract_id]))).size!==input.length||!c?.roles?.includes('CLIENT')||!uuid.test(c.user||'')||!uuid.test(c.actorUser||''))return null;
 const imp=c.impersonation,entity=imp?.subjectMode==='ADMIN_ENTITY';
 if(imp&&(imp.effectiveRole!=='CLIENT'||!['ADMIN_ENTITY','PORTAL_USER'].includes(imp.subjectMode)||!uuid.test(imp.targetClientKey||'')||!c.actorRoles?.includes('ADMIN'))||!imp&&c.user!==c.actorUser)return null;
 try{
 // Force the driver to infer TEXT, not JSONB. postgres.js JSONB serializer would
 // encode JSON.stringify(input) as a JSON string rather than an array.
 const rows=await sql`
 with requested as (
   select x.client_id,x.contract_id,x.ord from jsonb_to_recordset(${JSON.stringify(input)}::text::jsonb) as x(client_id text,contract_id text,ord int)
 ), scoped as (
   select x.ord,cl.id client_key,ct.id contract_key,ct.contract_id
   from requested x join portal_private.clients cl on cl.client_id=x.client_id
   join portal_private.contracts ct on ct.client_key=cl.id and ct.contract_id=x.contract_id
   where (${imp?.targetClientKey??null}::uuid is null or cl.id=${imp?.targetClientKey??null}::uuid)
    and cl.lifecycle_state::text='ACTIVE' and cl.authority_state::text in ('CONFIRMED','VERIFIED')
    and ct.lifecycle_state::text='ACTIVE' and ct.authority_state::text in ('CONFIRMED','VERIFIED') and ct.contract_status::text='ACTIVE'
    and ct.signed_contract_confirmed_at is not null and nullif(btrim(ct.current_external_contract_number),'') is not null
    and (ct.effective_from is null or ct.effective_from<=(now() at time zone 'Asia/Bishkek')::date)
    and (ct.effective_to is null or ct.effective_to>=(now() at time zone 'Asia/Bishkek')::date)
    and portal_private.risk_monitor_company_suspended_v1(cl.id) is false
    and (${entity}::boolean or portal_private.client_user_has_contract_access(${c.user}::uuid,ct.id,now()))
 )
 select x.ord,case when s.ord is null then null else (
  select count(*)::int from portal_private.monitoring_deal_registrations_v1 m
  join portal_private.deals d on d.id=m.deal_key and d.deal_id=m.deal_id and d.client_key=m.client_key and d.contract_key=m.contract_key
  join portal_private.client_applications a on a.id=m.application_key and a.application_id=m.application_id and a.linked_deal_key=d.id and a.client_key=d.client_key and a.contract_key=d.contract_key and a.status::text='DEAL_REGISTERED' and a.lifecycle_state::text in ('ACTIVE','ARCHIVED') and a.price_mode::text in ('REQUEST_PUBLISHED_OFFER','REQUEST_ALTERNATIVE_INQUIRY')
  join portal_private.deal_registrations reg on reg.deal_key=d.id and reg.application_key=a.id and reg.registration_id=m.registration_id and reg.registration_mode='OPERATIONS_REGISTRATION' and reg.source_version='MONITORING_REGISTRATION_V1' and reg.registered_at is not null
  where m.client_key=s.client_key and m.contract_key=s.contract_key and m.contract_id=s.contract_id
   and d.lifecycle_state::text='ACTIVE' and d.authority_state::text in ('CONFIRMED','VERIFIED') and d.closed_at is null
   and upper(d.business_status::text) not in ('CANCELLED','CANCELED','CLOSED','COMPLETED','SETTLED','ANNULLED','VOID','TERMINATED','ARCHIVED','RESOURCE_DENIED','REJECTED')
   and portal_private.monitoring_registration_link_valid_v1(m.application_key,m.deal_key)
   and (${entity}::boolean or portal_private.client_user_has_deal_access(${c.user}::uuid,d.id,now()))
 ) end monitoring_deals_total from requested x left join scoped s on s.ord=x.ord order by x.ord`;
 if(rows.length!==input.length||rows.some((r,i)=>r.ord!==i||r.monitoring_deals_total!==null&&(!Number.isSafeInteger(r.monitoring_deals_total)||r.monitoring_deals_total<0)))return null;
 return rows.map(r=>r.monitoring_deals_total);
 }catch{return null;}
}
