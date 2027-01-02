/* Ordinary SMGS is deliberately not an owner_deal_documents closeout kind.
 * Read only the new immutable upload lineage, never generic SMGS documents. */
export async function readMonitoringSmgsRows(sql,input={},bucket='rona-portal-private'){
 return sql`select d.id deal_key,cl.id client_key,ct.id contract_key,m.application_key,e.event_id,doc.id document_key,dv.id version_key,e.object_id,doc.source_version,dv.source_version version_source,d.deal_id,cl.client_id,ct.contract_id,doc.document_id,doc.authoritative_filename,'SMGS' document_kind,so.object_name,so.bucket_id,e.sha256,e.byte_size,so.verified_at
 from portal_private.monitoring_smgs_upload_events_v1 e
 join portal_private.deals d on d.id=e.deal_key and d.client_key=e.client_key and d.contract_key=e.contract_key
 join portal_private.clients cl on cl.id=d.client_key
 join portal_private.contracts ct on ct.id=d.contract_key and ct.client_key=d.client_key
 join portal_private.monitoring_deal_registrations_v1 m on m.deal_key=d.id
 join portal_private.documents doc on doc.id=e.document_key and doc.deal_key=d.id and doc.client_key=d.client_key and doc.contract_key=d.contract_key
 join portal_private.document_versions dv on dv.id=e.version_key and dv.id=doc.current_version_id and dv.document_key=doc.id
 join portal_private.storage_objects so on so.document_version_key=dv.id and so.storage_object_id=e.object_id and so.deal_key=d.id and so.client_key=d.client_key and so.contract_key=d.contract_key
 join storage.objects o on o.id=e.object_id and o.bucket_id=so.bucket_id and o.name=so.object_name
 join storage.buckets b on b.id=o.bucket_id and not b.public
 where (${input.clientId??null}::text is null or cl.client_id=${input.clientId??null})
 and (${input.contractId??null}::text is null or ct.contract_id=${input.contractId??null})
 and (${input.dealId??null}::text is null or d.deal_id=${input.dealId??null})
 and (${input.documentId??null}::text is null or doc.document_id=${input.documentId??null})
 and d.v='rail' and d.lifecycle_state::text='ACTIVE' and d.authority_state::text in ('CONFIRMED','VERIFIED') and d.closed_at is null
 and cl.lifecycle_state::text='ACTIVE' and cl.authority_state::text in ('CONFIRMED','VERIFIED') and ct.lifecycle_state::text='ACTIVE' and ct.authority_state::text in ('CONFIRMED','VERIFIED') and ct.contract_status::text='ACTIVE' and ct.signed_contract_confirmed_at is not null and nullif(btrim(ct.current_external_contract_number),'') is not null
 and (ct.effective_from is null or ct.effective_from<=(now() at time zone 'Asia/Bishkek')::date) and (ct.effective_to is null or ct.effective_to>=(now() at time zone 'Asia/Bishkek')::date)
 and portal_private.risk_monitor_company_suspended_v1(d.client_key) is false and portal_private.monitoring_registration_link_valid_v1(m.application_key,m.deal_key)
 and doc.document_type='SMGS' and doc.source_version='MONITORING_SMGS_UPLOAD_V1' and dv.source_version='MONITORING_SMGS_UPLOAD_V1' and doc.document_id=d.deal_id||'-SMGS-'||replace(doc.id::text,'-','') and doc.lifecycle_state::text='ACTIVE' and doc.authority_state::text in ('CONFIRMED','VERIFIED')
 and dv.is_current and dv.is_effective and dv.lifecycle_state::text='ACTIVE' and dv.authority_state::text in ('CONFIRMED','VERIFIED') and doc.authoritative_filename=e.filename and dv.authoritative_filename=e.filename
 and so.storage_state='VERIFIED' and so.object_kind='DOCUMENT' and so.content_type='application/pdf' and so.verified_at is not null and so.bucket_id=${bucket} and so.object_name=dv.storage_path and so.sha256=e.sha256 and dv.sha256=e.sha256 and so.byte_size=e.byte_size and o.metadata->>'size'=e.byte_size::text and o.metadata->>'mimetype'='application/pdf'
 order by d.deal_id,e.uploaded_at,doc.document_id`;
}
const safe=(v,n)=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=n&&!/[\x00-\x1f\x7f]/.test(v);
export function smgsProjection(rows){
 const seen=new Set(),out=[];
 for(const r of rows){const t=new Date(r.verified_at);if(!/^DEAL-\d{4}-\d{3,}$/.test(r.deal_id||'')||!safe(r.client_id,80)||!safe(r.contract_id,120)||!r.document_id?.startsWith(r.deal_id+'-SMGS-')||!/^[a-f0-9]{32}$/.test(r.document_id.slice(r.deal_id.length+6))||seen.has(r.document_id)||!safe(r.authoritative_filename,240)||!r.authoritative_filename.toLowerCase().endsWith('.pdf')||/[\\/]/.test(r.authoritative_filename)||!r.verified_at||!Number.isFinite(t.getTime()))throw Error('MONITORING_SMGS_SOURCE_CONFLICT');
 seen.add(r.document_id);out.push({dealId:r.deal_id,clientId:r.client_id,contractId:r.contract_id,id:r.document_id,name:r.authoritative_filename,verifiedAt:t.toISOString()});}
 return out;
}
