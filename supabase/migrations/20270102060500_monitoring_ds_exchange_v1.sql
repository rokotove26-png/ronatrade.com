-- Monitoring-specific bilateral exchange. Old owner/client upload paths remain untouched.
-- Transport is separately feature-gated. No automatic financial handoff or payment creation.
create table portal_private.monitoring_ds_exchange_events_v1 (
 event_id uuid primary key default gen_random_uuid(), deal_key uuid not null references portal_private.deals(id),
 source_document_key uuid not null references portal_private.documents(id), source_version_key uuid not null references portal_private.document_versions(id),
 source_sha256 text not null check(source_sha256 ~ '^[0-9a-f]{64}$'), revision integer not null check(revision>0), previous_event_id uuid references portal_private.monitoring_ds_exchange_events_v1(event_id),
 action text not null check(action in ('SEND','DOWNLOAD','SUBMIT','RETURN','REGISTER')), actor_user_id uuid not null references portal_private.portal_users(id), actor_role text not null check(actor_role in ('ADMIN','CLIENT')),
 idempotency_key text not null check(idempotency_key ~ '^[A-Za-z0-9._:-]{1,150}$'),
 upload_object_id uuid, upload_sha256 text, upload_filename text, upload_size integer, return_reason text,
 registered_document_key uuid references portal_private.documents(id), created_at timestamptz not null default now(),
 unique(deal_key,source_version_key,revision),unique(actor_user_id,idempotency_key),
 check ((action in ('SEND','DOWNLOAD') and upload_object_id is null and upload_sha256 is null and upload_filename is null and upload_size is null) or (action in ('SUBMIT','RETURN','REGISTER') and upload_object_id is not null and upload_sha256 ~ '^[0-9a-f]{64}$' and length(upload_filename) between 5 and 240 and upload_size between 6 and 20971520)),
 check ((action='RETURN' and return_reason is not null and length(btrim(return_reason)) between 1 and 2000) or (action<>'RETURN' and return_reason is null)),
 check ((action='REGISTER')=(registered_document_key is not null)),
 check ((action in ('DOWNLOAD','SUBMIT') and actor_role='CLIENT') or (action in ('SEND','RETURN','REGISTER') and actor_role='ADMIN'))
);
revoke all on portal_private.monitoring_ds_exchange_events_v1 from public,anon,authenticated,service_role;
alter table portal_private.monitoring_ds_exchange_events_v1 enable row level security;
create unique index monitoring_ds_submission_object_v1 on portal_private.monitoring_ds_exchange_events_v1(upload_object_id) where action='SUBMIT';
create function portal_private.monitoring_ds_scope_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_imp uuid,p_role text,p_client text,p_contract text,p_deal text)
returns uuid language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $$
declare d record;
begin
 if p_imp is not null or p_role not in ('CLIENT','ADMIN') or 1<>(select count(*) from portal_private.resolve_portal_auth(p_auth,p_sid) a join auth.sessions s on s.id=p_sid and s.user_id=p_auth where a.portal_user_id=p_actor and a.session_allowed and p_role=any(a.roles::text[]) and (s.not_after is null or s.not_after>now())) then raise exception 'MONITOR_DS_SCOPE_DENIED';end if;
 select z.id,z.client_key into strict d from portal_private.deals z join portal_private.clients c on c.id=z.client_key join portal_private.contracts t on t.id=z.contract_key and t.client_key=c.id where z.deal_id=p_deal and c.client_id=p_client and t.contract_id=p_contract and z.lifecycle_state='ACTIVE' and z.authority_state in ('CONFIRMED','VERIFIED') and z.closed_at is null and upper(z.business_status) not in ('CANCELLED','CANCELED','CLOSED','COMPLETED','RESOURCE_DENIED','REJECTED') and c.lifecycle_state='ACTIVE' and c.authority_state in ('CONFIRMED','VERIFIED') and t.lifecycle_state='ACTIVE' and t.authority_state in ('CONFIRMED','VERIFIED') and t.contract_status='ACTIVE' and (p_role='ADMIN' or portal_private.client_user_has_deal_access(p_actor,z.id,now())) for update of z;
 perform portal_private.assert_new_business_cooperation_v1(d.client_key); return d.id;
exception when no_data_found or too_many_rows then raise exception 'MONITOR_DS_SCOPE_DENIED';end $$;
revoke all on function portal_private.monitoring_ds_scope_v1(uuid,uuid,uuid,uuid,text,text,text,text) from public,anon,authenticated,service_role;
-- Exact current legal source and canonical verified PDF storage, same client/contract/deal.
create function portal_private.monitoring_ds_source_v1(p_deal uuid,p_kind text,p_document uuid default null)
returns table(document_key uuid,version_key uuid,sha text,public_id text,filename text,object_name text,byte_size bigint) language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $$
begin
 return query select d.id,v.id,lower(v.sha256),d.document_id::text,d.authoritative_filename::text,s.object_name::text,s.byte_size::bigint from portal_private.deals deal join portal_private.owner_deal_documents od on od.deal_key=deal.id join portal_private.documents d on d.id=od.document_key and d.deal_key=deal.id and d.client_key=deal.client_key and d.contract_key=deal.contract_key join portal_private.document_versions v on v.id=d.current_version_id and v.document_key=d.id join portal_private.storage_objects s on s.document_version_key=v.id and s.client_key=deal.client_key and s.contract_key=deal.contract_key and s.deal_key=deal.id and s.object_name=v.storage_path and s.sha256=v.sha256 join storage.objects raw on raw.id=s.storage_object_id and raw.bucket_id=s.bucket_id and raw.name=s.object_name join storage.buckets b on b.id=raw.bucket_id and not b.public where deal.id=p_deal and od.document_kind=p_kind and upper(d.document_type)=p_kind and (p_document is null or d.id=p_document) and d.lifecycle_state='ACTIVE' and d.authority_state in ('CONFIRMED','VERIFIED') and v.is_current and v.is_effective and v.lifecycle_state='ACTIVE' and v.authority_state in ('CONFIRMED','VERIFIED') and v.authoritative_filename=d.authoritative_filename and lower(v.sha256) ~ '^[0-9a-f]{64}$' and s.bucket_id='rona-portal-private' and s.object_kind='DOCUMENT' and s.storage_state='VERIFIED' and s.content_type='application/pdf' and s.byte_size between 6 and 20971520 for update of d,v;
 if not found then raise exception 'MONITOR_DS_SOURCE_UNAVAILABLE';end if;
end $$;
revoke all on function portal_private.monitoring_ds_source_v1(uuid,text,uuid) from public,anon,authenticated,service_role;
create function portal_private.monitoring_ds_snapshot_v1(p_deal uuid)
returns jsonb language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $$
declare src record; ev portal_private.monitoring_ds_exchange_events_v1%rowtype; sent timestamptz; downloaded timestamptz; submitted timestamptz; returned timestamptz; registered timestamptz; stagepath text;
begin
 select * into ev from portal_private.monitoring_ds_exchange_events_v1 where deal_key=p_deal order by created_at desc,revision desc limit 1;
 if ev.action='REGISTER' then select * into strict src from portal_private.monitoring_ds_source_v1(p_deal,'SIGNED_ADDENDUM',ev.registered_document_key);if src.sha is distinct from ev.upload_sha256 then raise exception 'MONITOR_DS_SOURCE_CHANGED';end if;registered:=ev.created_at;
 else
  if exists(select 1 from portal_private.owner_deal_documents od join portal_private.documents d on d.id=od.document_key where od.deal_key=p_deal and od.document_kind='SIGNED_ADDENDUM' and d.lifecycle_state='ACTIVE' and d.authority_state in ('CONFIRMED','VERIFIED')) then raise exception 'MONITOR_DS_LEGACY_SIGNED';end if;
  if ev.event_id is null and not exists(select 1 from portal_private.owner_deal_documents od join portal_private.documents doc on doc.id=od.document_key where od.deal_key=p_deal and od.document_kind='ADDENDUM' and doc.lifecycle_state='ACTIVE') then
   return jsonb_build_object('dealKey',p_deal,'sourceDocumentKey',null,'sourceVersionKey',null,'sourceSha256',null,'source',null,'review',jsonb_build_object('eventId',null,'revision',0,'state','AWAITING_ORIGINAL','sentAt',null,'downloadedAt',null,'submittedAt',null,'returnedAt',null,'registeredAt',null,'filename',null,'reason',null),'upload',null);
  end if;
  select * into strict src from portal_private.monitoring_ds_source_v1(p_deal,'ADDENDUM');
  if ev.event_id is not null and ev.source_version_key is distinct from src.version_key then raise exception 'MONITOR_DS_SOURCE_CHANGED';end if;
 end if;
 if ev.event_id is not null then
  select max(created_at) filter(where action='SEND'),max(created_at) filter(where action='DOWNLOAD'),max(created_at) filter(where action='SUBMIT'),max(created_at) filter(where action='RETURN') into sent,downloaded,submitted,returned from portal_private.monitoring_ds_exchange_events_v1 where deal_key=p_deal and source_version_key=ev.source_version_key;
  if ev.upload_object_id is not null then select o.name into stagepath from storage.objects o join storage.buckets b on b.id=o.bucket_id and not b.public where o.id=ev.upload_object_id and o.bucket_id='rona-portal-private' and o.metadata->>'size'=ev.upload_size::text and o.metadata->>'mimetype'='application/pdf';if stagepath is null then raise exception 'MONITOR_DS_STORAGE_UNVERIFIED';end if;end if;
 end if;
 return jsonb_build_object('dealKey',p_deal,'sourceDocumentKey',coalesce(ev.source_document_key,src.document_key),'sourceVersionKey',coalesce(ev.source_version_key,src.version_key),'sourceSha256',coalesce(ev.source_sha256,src.sha),
 'source',jsonb_build_object('id',src.public_id,'filename',src.filename,'objectName',src.object_name,'sha256',src.sha,'size',src.byte_size),
 'review',jsonb_build_object('eventId',ev.event_id,'revision',coalesce(ev.revision,0),'state',case ev.action when 'SEND' then 'SENT' when 'DOWNLOAD' then 'DOWNLOADED' when 'SUBMIT' then 'PENDING_REVIEW' when 'RETURN' then 'RETURNED' when 'REGISTER' then 'REGISTERED' else 'READY_TO_SEND' end,'sentAt',sent,'downloadedAt',downloaded,'submittedAt',case when ev.action in ('SUBMIT','REGISTER') then submitted else null end,'returnedAt',case when ev.action='RETURN' then returned else null end,'registeredAt',registered,'filename',ev.upload_filename,'reason',ev.return_reason),
 'upload',case when ev.upload_object_id is null then null else jsonb_build_object('objectId',ev.upload_object_id,'objectName',stagepath,'sha256',ev.upload_sha256,'size',ev.upload_size,'filename',ev.upload_filename) end);
exception when no_data_found or too_many_rows then raise exception 'MONITOR_DS_SOURCE_UNAVAILABLE';end $$;
revoke all on function portal_private.monitoring_ds_snapshot_v1(uuid) from public,anon,authenticated,service_role;
create function portal_private.monitoring_ds_read_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_imp uuid,p_role text,p_client text,p_contract text,p_deal text)
returns jsonb language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $$begin return portal_private.monitoring_ds_snapshot_v1(portal_private.monitoring_ds_scope_v1(p_actor,p_auth,p_sid,p_imp,p_role,p_client,p_contract,p_deal));end $$;
revoke all on function portal_private.monitoring_ds_read_v1(uuid,uuid,uuid,uuid,text,text,text,text) from public,anon,authenticated,service_role;
-- Internal SQL transport only. The caller must compute SHA and read it back from private storage.
-- REGISTER writes the same canonical portal document lineage, but only on the explicit Admin action.
create function portal_private.monitoring_ds_append_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_imp uuid,p_role text,p_client text,p_contract text,p_deal text,p_action text,p_source_document uuid,p_source_version uuid,p_source_sha text,p_expected_revision integer,p_expected_event uuid,p_key text,p_upload uuid,p_sha text,p_name text,p_size integer,p_reason text,p_verified_bytes bytea)
returns jsonb language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $$
declare d uuid; snap jsonb; old portal_private.monitoring_ds_exchange_events_v1%rowtype; prior portal_private.monitoring_ds_exchange_events_v1%rowtype; ev portal_private.monitoring_ds_exchange_events_v1%rowtype; raw_path text; doc_key uuid; ver_key uuid; cl uuid; ct uuid;
begin
 d:=portal_private.monitoring_ds_scope_v1(p_actor,p_auth,p_sid,p_imp,p_role,p_client,p_contract,p_deal);
 snap:=portal_private.monitoring_ds_snapshot_v1(d);
 if (snap->>'sourceDocumentKey')::uuid is distinct from p_source_document or (snap->>'sourceVersionKey')::uuid is distinct from p_source_version or snap->>'sourceSha256' is distinct from p_source_sha then raise exception 'MONITOR_DS_SOURCE_CHANGED';end if;
 if p_action not in ('SEND','DOWNLOAD','SUBMIT','RETURN','REGISTER') or p_expected_revision is null or p_expected_revision<0 or p_key is null or p_key !~ '^[A-Za-z0-9._:-]{1,150}$' or (p_action in ('DOWNLOAD','SUBMIT')) is distinct from (p_role='CLIENT') or (p_action='RETURN' and (p_reason is null or length(btrim(p_reason)) not between 1 and 2000)) or (p_action<>'RETURN' and p_reason is not null) then raise exception 'MONITOR_DS_INVALID';end if;
 if p_verified_bytes is null or octet_length(p_verified_bytes) not between 6 and 20971520 or substring(p_verified_bytes from 1 for 5)<>convert_to('%PDF-','UTF8') then raise exception 'MONITOR_DS_FILE_HASH_MISMATCH';end if;
 if p_action in ('SUBMIT','RETURN','REGISTER') then
  if octet_length(p_verified_bytes) is distinct from p_size or encode(sha256(p_verified_bytes),'hex') is distinct from p_sha then raise exception 'MONITOR_DS_FILE_HASH_MISMATCH';end if;
  if p_upload is null or p_sha is null or p_sha !~ '^[0-9a-f]{64}$' or p_name is null or length(p_name) not between 5 and 240 or p_name ~ '[[:cntrl:]/\\]' or lower(right(p_name,4))<>'.pdf' or p_size is null or p_size not between 6 and 20971520 then raise exception 'MONITOR_DS_INVALID';end if;
 elsif p_upload is not null or p_sha is not null or p_name is not null or p_size is not null then raise exception 'MONITOR_DS_INVALID';
 elsif octet_length(p_verified_bytes) is distinct from (snap#>>'{source,size}')::int or encode(sha256(p_verified_bytes),'hex') is distinct from p_source_sha then raise exception 'MONITOR_DS_FILE_HASH_MISMATCH';end if;
 select * into old from portal_private.monitoring_ds_exchange_events_v1 where actor_user_id=p_actor and idempotency_key=p_key;
 if found then
  if old.deal_key<>d or old.source_version_key<>p_source_version or old.action<>p_action or old.revision<>p_expected_revision+1 or old.previous_event_id is distinct from p_expected_event or old.upload_object_id is distinct from p_upload or old.upload_sha256 is distinct from p_sha or old.upload_filename is distinct from p_name or old.upload_size is distinct from p_size or old.return_reason is distinct from p_reason then raise exception 'MONITOR_DS_IDEMPOTENCY_CONFLICT';end if;
  return snap;
 end if;
 select * into prior from portal_private.monitoring_ds_exchange_events_v1 where deal_key=d and source_version_key=p_source_version order by revision desc limit 1;
 if coalesce(prior.revision,0)<>p_expected_revision or prior.event_id is distinct from p_expected_event then raise exception 'MONITOR_DS_STALE';end if;
 if (p_action='SEND' and prior.event_id is not null) or (p_action='DOWNLOAD' and prior.action is distinct from 'SEND') or (p_action='SUBMIT' and coalesce(prior.action,'') not in ('DOWNLOAD','RETURN')) or (p_action in ('RETURN','REGISTER') and prior.action is distinct from 'SUBMIT') then raise exception 'MONITOR_DS_TRANSITION_DENIED';end if;
 if p_action='SUBMIT' and (prior.upload_sha256=p_sha or p_sha=p_source_sha) then raise exception 'MONITOR_DS_UNCHANGED_FILE';end if;
 if p_action in ('RETURN','REGISTER') and (prior.upload_object_id is distinct from p_upload or prior.upload_sha256 is distinct from p_sha or prior.upload_filename is distinct from p_name or prior.upload_size is distinct from p_size) then raise exception 'MONITOR_DS_TRANSITION_DENIED';end if;
 if p_upload is not null then
  select o.name into strict raw_path from storage.objects o join storage.buckets b on b.id=o.bucket_id where o.id=p_upload and o.bucket_id='rona-portal-private' and not b.public and o.name='monitoring-review/'||d::text||'/'||p_source_version::text||'/'||split_part(o.name,'/',4) and split_part(o.name,'/',4) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf$' and o.metadata->>'size'=p_size::text and o.metadata->>'mimetype'='application/pdf';
  if p_action='REGISTER' then
   -- Canonical portal registration after explicit review only, no signature generation.
   select client_key,contract_key into strict cl,ct from portal_private.deals where id=d;
   doc_key:=gen_random_uuid();ver_key:=gen_random_uuid();
   insert into portal_private.documents(id,document_id,document_type,client_key,contract_key,deal_key,authoritative_filename,source_system,source_version,source_timestamp,authority_state,lifecycle_state) values(doc_key,p_deal||'-SIGNED-ADDENDUM-'||upper(left(doc_key::text,8)),'SIGNED_ADDENDUM',cl,ct,d,p_name,'ADMIN_PORTAL','MONITORING_DS_EXCHANGE_V1',now(),'CONFIRMED','ACTIVE');
   insert into portal_private.document_versions(id,document_key,version_number,authoritative_filename,sha256,storage_path,uploaded_by,is_current,is_effective,source_system,source_version,source_timestamp,authority_state,lifecycle_state) values(ver_key,doc_key,1,p_name,p_sha,raw_path,p_actor,true,true,'ADMIN_PORTAL','MONITORING_DS_EXCHANGE_V1',now(),'CONFIRMED','ACTIVE');
   insert into portal_private.storage_objects(bucket_id,object_name,storage_object_id,object_kind,client_key,contract_key,deal_key,document_version_key,content_type,byte_size,sha256,storage_state,created_by,verified_by,verified_at) values('rona-portal-private',raw_path,p_upload,'DOCUMENT',cl,ct,d,ver_key,'application/pdf',p_size,p_sha,'VERIFIED',prior.actor_user_id,p_actor,now());
   update portal_private.documents set current_version_id=ver_key,updated_at=now() where id=doc_key;
   insert into portal_private.owner_deal_documents(deal_key,document_key,document_kind,checked_by_admin,checked_at,checked_by) values(d,doc_key,'SIGNED_ADDENDUM',true,now(),p_actor);
   update portal_private.document_versions set is_current=false,is_effective=false,superseded_by=ver_key,lifecycle_state='SUPERSEDED' where id=p_source_version;
   update portal_private.documents set lifecycle_state='SUPERSEDED',updated_at=now() where id=p_source_document;
   insert into portal_private.owner_deal_workflow(deal_key,signed_supplement_document_key,signed_supplement_checked_at,signed_supplement_checked_by,updated_at) values(d,doc_key,now(),p_actor,now()) on conflict(deal_key) do update set signed_supplement_document_key=excluded.signed_supplement_document_key,signed_supplement_checked_at=excluded.signed_supplement_checked_at,signed_supplement_checked_by=excluded.signed_supplement_checked_by,updated_at=now();
  end if;
 end if;
 insert into portal_private.monitoring_ds_exchange_events_v1(deal_key,source_document_key,source_version_key,source_sha256,revision,previous_event_id,action,actor_user_id,actor_role,idempotency_key,upload_object_id,upload_sha256,upload_filename,upload_size,return_reason,registered_document_key) values(d,p_source_document,p_source_version,p_source_sha,p_expected_revision+1,p_expected_event,p_action,p_actor,p_role,p_key,p_upload,p_sha,p_name,p_size,p_reason,doc_key) returning * into ev;
 return portal_private.monitoring_ds_snapshot_v1(d);
exception when no_data_found or too_many_rows then raise exception 'MONITOR_DS_SOURCE_OR_STORAGE_UNAVAILABLE';end $$;
revoke all on function portal_private.monitoring_ds_append_v1(uuid,uuid,uuid,uuid,text,text,text,text,text,uuid,uuid,text,integer,uuid,text,uuid,text,text,integer,text,bytea) from public,anon,authenticated,service_role;
create trigger monitoring_ds_exchange_signal_v1 after insert on portal_private.monitoring_ds_exchange_events_v1 for each row execute function portal_private.rona_admin_operations_touch_v1('DOCUMENTS');
create function portal_private.monitoring_ds_immutable_v1() returns trigger language plpgsql set search_path=pg_catalog as $$begin raise exception 'MONITOR_DS_EVENT_IMMUTABLE';end $$;
revoke all on function portal_private.monitoring_ds_immutable_v1() from public,anon,authenticated,service_role;
create trigger monitoring_ds_exchange_immutable_v1 before update or delete on portal_private.monitoring_ds_exchange_events_v1 for each row execute function portal_private.monitoring_ds_immutable_v1();
