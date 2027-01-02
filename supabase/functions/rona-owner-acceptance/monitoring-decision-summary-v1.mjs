/* One set-based capability collection for existing Monitor overview tiles.
 * It does not grant, open, prefetch, or mutate any action. Selected-deal RPC
 * remains authoritative at click time. No document IDs, money or private proofs
 * are returned. Source unavailable / disabled means no badge, not a guessed one. */
const ids=/^DEAL-\d{4}-\d{3,}$/;
const supported={admin:new Set(['GU12','LOADING_DATE','DS_SEND','DS_UPLOAD_READY','DS_REVIEW']),client:new Set(['DS_DOWNLOAD','DS_UPLOAD'])};
export async function readMonitoringDecisionSummary({sql},ctx,{role,scope,admin,entity,dsEnabled,invoiceEnabled=false}){
 if(!supported[role]||(role==='admin')!==admin||role==='client'&&!scope)return {decisions:[],invoiceAvailability:[]};
 const direct=!ctx.impersonation&&ctx.actorUserId===ctx.userId;
 // Scope is derived by readMonitoringOperations from current auth bindings.
 // DS state follows existing non-impersonated source contract and exact
 // enabled flag. Source and stage object metadata must be current/verified.
 const rows=await sql`with scoped as materialized (
 select d.id,d.deal_id,d.client_key,d.contract_key,d.v,d.business_status,cl.client_id,ct.contract_id,
 cl.lifecycle_state::text client_life,cl.authority_state::text client_authority,ct.lifecycle_state::text contract_life,ct.authority_state::text contract_authority,ct.contract_status::text contract_status,ct.signed_contract_confirmed_at,ct.current_external_contract_number,ct.effective_from,ct.effective_to,
 portal_private.risk_monitor_company_suspended_v1(d.client_key) is false cooperation_ok
 from portal_private.deals d join portal_private.clients cl on cl.id=d.client_key join portal_private.contracts ct on ct.id=d.contract_key and ct.client_key=d.client_key
 where d.lifecycle_state::text='ACTIVE' and d.authority_state::text in ('CONFIRMED','VERIFIED') and d.closed_at is null and d.v in ('rail','road') and upper(d.business_status) not in ('CANCELLED','CANCELED','CLOSED','COMPLETED','RESOURCE_DENIED','REJECTED')
 and (${admin}::boolean or (d.client_key=${scope?.client_key??null}::uuid and d.contract_key=${scope?.contract_key??null}::uuid and cl.client_id=${scope?.client_id??null} and ct.contract_id=${scope?.contract_id??null}
 and cl.lifecycle_state::text='ACTIVE' and cl.authority_state::text not in ('REJECTED','SUPERSEDED') and ct.lifecycle_state::text not in ('ARCHIVED','SUPERSEDED') and ct.authority_state::text<>'REJECTED' and portal_private.risk_monitor_company_suspended_v1(d.client_key) is false
 and (${entity}::boolean or (portal_private.client_user_has_contract_access(${ctx.userId}::uuid,d.contract_key,now()) and portal_private.client_user_has_deal_access(${ctx.userId}::uuid,d.id,now())))))
 ), direct_scope as materialized (
 select d.* from scoped d where ${direct}::boolean and d.cooperation_ok and d.client_life='ACTIVE' and d.client_authority in ('CONFIRMED','VERIFIED') and d.contract_life='ACTIVE' and d.contract_authority in ('CONFIRMED','VERIFIED') and d.contract_status='ACTIVE'
 and 1=(select count(*) from portal_private.resolve_portal_auth(${ctx.actorAuthUserId}::uuid,${ctx.sessionId}::uuid) a join auth.sessions s on s.id=${ctx.sessionId}::uuid and s.user_id=${ctx.actorAuthUserId}::uuid where a.portal_user_id=${ctx.userId}::uuid and a.session_allowed and ${role.toUpperCase()}=any(a.roles::text[]) and (s.not_after is null or s.not_after>now()))
 ), registered_scope as materialized (
 select d.* from direct_scope d where d.signed_contract_confirmed_at is not null and nullif(btrim(d.current_external_contract_number),'') is not null and (d.effective_from is null or d.effective_from<=(now() at time zone 'Asia/Bishkek')::date) and (d.effective_to is null or d.effective_to>=(now() at time zone 'Asia/Bishkek')::date) and exists(select 1 from portal_private.monitoring_ds_activation_v1 x where x.singleton and x.enabled and nullif(btrim(x.approval_reference),'') is not null)
 and exists(select 1 from portal_private.monitoring_deal_registrations_v1 m where m.deal_key=d.id and m.client_key=d.client_key and m.contract_key=d.contract_key and m.deal_id=d.deal_id and m.contract_id=d.contract_id and portal_private.monitoring_registration_link_valid_v1(m.application_key,m.deal_key))
 ), ds_scope as materialized (
 select d.* from registered_scope d where ${dsEnabled===true}::boolean
 and not exists(select 1 from portal_private.owner_deal_documents od join portal_private.documents doc on doc.id=od.document_key where od.deal_key=d.id and od.document_kind='SIGNED_ADDENDUM' and doc.lifecycle_state::text='ACTIVE' and doc.authority_state::text in ('CONFIRMED','VERIFIED'))
 ), ds_source as materialized (
 select d.id deal_key,doc.id document_key,dv.id version_key,lower(dv.sha256) sha,
 count(*) over(partition by d.id) source_count
 from ds_scope d join portal_private.owner_deal_documents odd on odd.deal_key=d.id and odd.document_kind='ADDENDUM'
 join portal_private.documents doc on doc.id=odd.document_key and doc.deal_key=d.id and doc.client_key=d.client_key and doc.contract_key=d.contract_key
 join portal_private.document_versions dv on dv.id=doc.current_version_id and dv.document_key=doc.id
 join portal_private.storage_objects so on so.document_version_key=dv.id and so.client_key=d.client_key and so.contract_key=d.contract_key and so.deal_key=d.id and so.object_name=dv.storage_path and so.sha256=dv.sha256
 join storage.objects raw on raw.id=so.storage_object_id and raw.bucket_id=so.bucket_id and raw.name=so.object_name join storage.buckets b on b.id=raw.bucket_id and not b.public
 where upper(doc.document_type)='ADDENDUM' and doc.lifecycle_state::text='ACTIVE' and doc.authority_state::text in ('CONFIRMED','VERIFIED') and dv.is_current and dv.is_effective and dv.lifecycle_state::text='ACTIVE' and dv.authority_state::text in ('CONFIRMED','VERIFIED') and dv.authoritative_filename=doc.authoritative_filename and length(doc.authoritative_filename) between 5 and 240 and doc.authoritative_filename !~ '[[:cntrl:]]' and position(chr(92) in doc.authoritative_filename)=0 and position('/' in doc.authoritative_filename)=0 and lower(right(doc.authoritative_filename,4))='.pdf' and lower(dv.sha256)~'^[a-f0-9]{64}$' and so.bucket_id='rona-portal-private' and so.object_kind='DOCUMENT' and so.storage_state='VERIFIED' and so.content_type='application/pdf' and so.byte_size between 6 and 20971520
 ), ds_latest as materialized (
 select distinct on(e.deal_key) e.* from portal_private.monitoring_ds_exchange_events_v1 e join ds_scope d on d.id=e.deal_key order by e.deal_key,e.created_at desc,e.revision desc
 ), ds_action as materialized (
 select d.deal_key,case when ${admin}::boolean and e.event_id is null then 'DS_SEND'
 when ${admin}::boolean and e.action='SUBMIT' then 'DS_REVIEW'
 when not ${admin}::boolean and e.action='SEND' then 'DS_DOWNLOAD'
 when not ${admin}::boolean and e.action in ('DOWNLOAD','RETURN') then 'DS_UPLOAD' end decision
 from ds_source d left join ds_latest e on e.deal_key=d.deal_key where d.source_count=1 and (e.event_id is null or (e.source_document_key=d.document_key and e.source_version_key=d.version_key and e.source_sha256=d.sha))
 and (e.upload_object_id is null or exists(select 1 from storage.objects o join storage.buckets b on b.id=o.bucket_id and not b.public where o.id=e.upload_object_id and o.bucket_id='rona-portal-private' and o.metadata->>'size'=e.upload_size::text and o.metadata->>'mimetype'='application/pdf'))
 and (e.action is null or e.action in ('SEND','REGISTER') or exists(select 1 from portal_private.monitoring_ds_exchange_events_v1 received join portal_private.monitoring_ds_download_tickets_v1 ticket on ticket.deal_key=received.deal_key and ticket.source_document_key=received.source_document_key and ticket.source_version_key=received.source_version_key and ticket.source_sha256=received.source_sha256 and ticket.actor_user_id=received.actor_user_id and ticket.expected_event_id=received.previous_event_id and ticket.expected_revision+1=received.revision and received.idempotency_key='download:'||ticket.ticket_id::text and ticket.consumed_at is not null where received.deal_key=e.deal_key and received.source_version_key=e.source_version_key and received.source_sha256=e.source_sha256 and received.action='DOWNLOAD' and received.revision<=e.revision))
 ), ds_original as materialized (
 -- New external ready PDF upload: only explicitly activated, exactly linked
 -- Monitor registration, no prior exchange event or even invalid active DS.
 select d.id deal_key,'DS_UPLOAD_READY'::text decision from ds_scope d where ${admin}::boolean
 and not exists(select 1 from ds_latest e where e.deal_key=d.id)
 and not exists(select 1 from portal_private.owner_deal_documents od join portal_private.documents doc on doc.id=od.document_key where od.deal_key=d.id and od.document_kind='ADDENDUM' and doc.lifecycle_state::text='ACTIVE')
 ), invoice_scope as materialized (
 select d.id,d.deal_id,d.client_key,d.contract_key,cl.client_id,ct.contract_id,d.authority_state::text deal_authority
 from portal_private.deals d join portal_private.clients cl on cl.id=d.client_key join portal_private.contracts ct on ct.id=d.contract_key and ct.client_key=d.client_key
 where d.lifecycle_state::text='ACTIVE' and d.closed_at is null and d.v in ('rail','road') and portal_private.risk_monitor_company_suspended_v1(d.client_key) is false
 and (${admin&&invoiceEnabled===true&&direct}::boolean and portal_private.monitoring_invoice_registered_deal_v1(d.id)
 and 1=(select count(*) from portal_private.resolve_portal_auth(${ctx.actorAuthUserId}::uuid,${ctx.sessionId}::uuid) a join auth.sessions s on s.id=${ctx.sessionId}::uuid and s.user_id=${ctx.actorAuthUserId}::uuid where a.portal_user_id=${ctx.userId}::uuid and a.session_allowed and 'ADMIN'=any(a.roles::text[]) and (s.not_after is null or s.not_after>now()))
 or not ${admin}::boolean and (d.authority_state::text in ('CONFIRMED','VERIFIED') or d.authority_state::text='SOURCE_RECEIVED' and portal_private.monitoring_invoice_registered_deal_v1(d.id)) and d.client_key=${scope?.client_key??null}::uuid and d.contract_key=${scope?.contract_key??null}::uuid and cl.client_id=${scope?.client_id??null} and ct.contract_id=${scope?.contract_id??null}
 and cl.lifecycle_state::text='ACTIVE' and cl.authority_state::text not in ('REJECTED','SUPERSEDED') and ct.lifecycle_state::text not in ('ARCHIVED','SUPERSEDED') and ct.authority_state::text<>'REJECTED' and (${entity}::boolean or (portal_private.client_user_has_contract_access(${ctx.userId}::uuid,d.contract_key,now()) and portal_private.client_user_has_deal_access(${ctx.userId}::uuid,d.id,now()))))
 ), invoice_available as materialized (
 select d.id deal_key,'INVOICE_UPLOAD_READY'::text invoice_action from invoice_scope d where ${admin}::boolean
 union all
 select d.id deal_key,'INVOICE_DOWNLOAD'::text from invoice_scope d where not ${admin}::boolean and exists(
 select 1 from portal_private.monitoring_invoice_send_events_v1 e join portal_private.owner_deal_documents odd on odd.deal_key=d.id and odd.document_key=e.document_key and odd.document_kind='INVOICE'
 join portal_private.documents doc on doc.id=e.document_key and doc.deal_key=d.id and doc.client_key=d.client_key and doc.contract_key=d.contract_key and doc.current_version_id=e.version_key
 join portal_private.document_versions dv on dv.id=e.version_key and dv.document_key=doc.id
 join portal_private.storage_objects so on so.document_version_key=dv.id and so.client_key=d.client_key and so.contract_key=d.contract_key and so.deal_key=d.id and so.storage_object_id=e.object_id and so.object_name=dv.storage_path and so.sha256=e.sha256 and so.byte_size=e.byte_size
 join storage.objects raw on raw.id=so.storage_object_id and raw.bucket_id=so.bucket_id and raw.name=so.object_name join storage.buckets b on b.id=raw.bucket_id and not b.public
 where e.deal_key=d.id and e.client_key=d.client_key and e.contract_key=d.contract_key and upper(doc.document_type)='INVOICE' and doc.source_version='MONITORING_INVOICE_SEND_V1' and doc.lifecycle_state::text='ACTIVE' and doc.authority_state::text in ('CONFIRMED','VERIFIED') and dv.is_current and dv.is_effective and dv.lifecycle_state::text='ACTIVE' and dv.authority_state::text in ('CONFIRMED','VERIFIED') and doc.authoritative_filename=e.filename and dv.authoritative_filename=e.filename and lower(dv.sha256)=e.sha256 and e.sha256~'^[a-f0-9]{64}$' and so.bucket_id='rona-portal-private' and so.object_kind='DOCUMENT' and so.storage_state='VERIFIED' and so.content_type='application/pdf' and so.byte_size between 6 and 20971520
 )
 ), ops_action as materialized (
 select d.id deal_key,case when d.v='rail' and not exists(select 1 from portal_private.rail_documents r where r.deal_key=d.id and upper(r.document_type)='GU-12' and r.lifecycle_state::text='ACTIVE') and not exists(select 1 from portal_private.monitoring_operation_events_v1 e where e.deal_key=d.id and e.action='GU12') then 'GU12'
 when not exists(select 1 from portal_private.monitoring_operation_events_v1 e where e.deal_key=d.id and e.action='LOADING_DATE') then 'LOADING_DATE' end decision
 from scoped d where ${admin&&direct}::boolean and d.cooperation_ok and upper(d.business_status) in ('REGISTERED','APPROVED','EXECUTING') and upper(d.contract_status) in ('ACTIVE','SIGNED','EFFECTIVE') and (select count(*) from portal_private.deal_registrations r where r.deal_key=d.id)=1
 and not exists(select 1 from portal_private.shipments s where s.deal_key=d.id and (s.actual_departure_at is not null or s.actual_arrival_at is not null or s.closed_at is not null))
 and not exists(select 1 from portal_private.rail_xlsx_dislocation_current_position_v1 s where s.effective_deal_key=d.id and s.position_status='TRUSTED')
 and not exists(select 1 from portal_private.monitoring_operation_events_v1 e where e.deal_key=d.id and e.action='DISPATCH')
 and not exists(select 1 from portal_private.monitoring_operation_events_v1 e where e.deal_key=d.id and (e.client_key<>d.client_key or e.contract_key<>d.contract_key or not exists(select 1 from portal_private.deal_registrations r where r.id=e.registration_key and r.deal_key=d.id)))
 -- Urgency only after actual signed DS lineage is confirmed. Owner can use
 -- selected operational controls earlier, but this summary cannot call it due.
 and exists(select 1 from portal_private.owner_deal_workflow w join portal_private.owner_deal_documents odd on odd.deal_key=w.deal_key and odd.document_key=w.signed_supplement_document_key and odd.document_kind='SIGNED_ADDENDUM' and odd.checked_by_admin join portal_private.documents doc on doc.id=odd.document_key and doc.deal_key=d.id and doc.client_key=d.client_key and doc.contract_key=d.contract_key join portal_private.document_versions dv on dv.id=doc.current_version_id and dv.document_key=doc.id where w.deal_key=d.id and w.signed_supplement_checked_at is not null and doc.lifecycle_state::text='ACTIVE' and doc.authority_state::text in ('CONFIRMED','VERIFIED') and dv.is_current and dv.is_effective and dv.authority_state::text in ('CONFIRMED','VERIFIED') and dv.lifecycle_state::text='ACTIVE')
 ), all_scope as (select id,deal_id,client_id,contract_id from scoped union select id,deal_id,client_id,contract_id from invoice_scope) select d.deal_id,d.client_id,d.contract_id,coalesce(ds.decision,original.decision,ops.decision) decision,inv.invoice_action from all_scope d left join ds_action ds on ds.deal_key=d.id left join ds_original original on original.deal_key=d.id left join ops_action ops on ops.deal_key=d.id left join invoice_available inv on inv.deal_key=d.id where coalesce(ds.decision,original.decision,ops.decision,inv.invoice_action) is not null order by d.deal_id`;
 const decisions=[],invoiceAvailability=[],seen=new Set();for(const r of rows){if(!ids.test(r?.deal_id||'')||seen.has(r.deal_id)||r.decision!==null&&!supported[role].has(r.decision)||r.invoice_action!==null&&r.invoice_action!==(admin?'INVOICE_UPLOAD_READY':'INVOICE_DOWNLOAD')||!admin&&(r.client_id!==scope.client_id||r.contract_id!==scope.contract_id))throw Object.assign(Error('MONITORING_DECISION_SCOPE_CONFLICT'),{status:403});seen.add(r.deal_id);const row={dealId:r.deal_id,clientId:r.client_id,contractId:r.contract_id};if(r.decision!==null)decisions.push({...row,action:r.decision});if(r.invoice_action!==null)invoiceAvailability.push({...row,action:r.invoice_action});}return {decisions,invoiceAvailability};
}
