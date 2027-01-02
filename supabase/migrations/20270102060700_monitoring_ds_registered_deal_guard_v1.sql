-- Feature gate and concurrency guard only for exact new Monitoring-registered deals.
-- Default OFF; no legacy deal is altered. Enable independently only after native/full worker QA.
create table portal_private.monitoring_ds_activation_v1(singleton boolean primary key default true check(singleton),enabled boolean not null default false,approval_reference text,check(not enabled or nullif(btrim(approval_reference),'') is not null));
insert into portal_private.monitoring_ds_activation_v1 values(true,false,null);
alter table portal_private.monitoring_ds_activation_v1 enable row level security;
revoke all on portal_private.monitoring_ds_activation_v1 from public,anon,authenticated,service_role;
create function portal_private.monitoring_ds_active_registered_deal_v1(p_deal uuid) returns boolean language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $$declare m record;begin
 perform 1 from portal_private.monitoring_ds_activation_v1 where singleton and enabled and nullif(btrim(approval_reference),'') is not null for share;if not found then return false;end if;
 select application_key,deal_key into m from portal_private.monitoring_deal_registrations_v1 where deal_key=p_deal;
 if not found then return false;end if;if not portal_private.monitoring_registration_link_valid_v1(m.application_key,m.deal_key) then raise exception 'MONITOR_DS_REGISTRATION_SOURCE_CONFLICT';end if;return true;
end $$;
revoke all on function portal_private.monitoring_ds_active_registered_deal_v1(uuid) from public,anon,authenticated,service_role;
create or replace function portal_private.monitoring_ds_scope_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_imp uuid,p_role text,p_client text,p_contract text,p_deal text)
returns uuid language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $$
declare d record;
begin
 if p_imp is not null or p_role not in ('CLIENT','ADMIN') or 1<>(select count(*) from portal_private.resolve_portal_auth(p_auth,p_sid) a join auth.sessions s on s.id=p_sid and s.user_id=p_auth where a.portal_user_id=p_actor and a.session_allowed and p_role=any(a.roles::text[]) and (s.not_after is null or s.not_after>now())) then raise exception 'MONITOR_DS_SCOPE_DENIED';end if;
 select z.id,z.client_key into strict d from portal_private.deals z join portal_private.clients c on c.id=z.client_key join portal_private.contracts t on t.id=z.contract_key and t.client_key=c.id where z.deal_id=p_deal and c.client_id=p_client and t.contract_id=p_contract and z.lifecycle_state='ACTIVE' and z.authority_state in ('CONFIRMED','VERIFIED') and z.closed_at is null and upper(z.business_status) not in ('CANCELLED','CANCELED','CLOSED','COMPLETED','RESOURCE_DENIED','REJECTED') and c.lifecycle_state='ACTIVE' and c.authority_state in ('CONFIRMED','VERIFIED') and t.lifecycle_state='ACTIVE' and t.authority_state in ('CONFIRMED','VERIFIED') and t.contract_status='ACTIVE' and t.signed_contract_confirmed_at is not null and nullif(btrim(t.current_external_contract_number),'') is not null and (t.effective_from is null or t.effective_from<=(now() at time zone 'Asia/Bishkek')::date) and (t.effective_to is null or t.effective_to>=(now() at time zone 'Asia/Bishkek')::date) and (p_role='ADMIN' or portal_private.client_user_has_deal_access(p_actor,z.id,now())) for update of z;
 perform portal_private.assert_new_business_cooperation_v1(d.client_key);if not portal_private.monitoring_ds_active_registered_deal_v1(d.id) then raise exception 'MONITOR_DS_NOT_ENABLED_FOR_DEAL';end if;return d.id;
exception when no_data_found or too_many_rows then raise exception 'MONITOR_DS_SCOPE_DENIED';end $$;
revoke all on function portal_private.monitoring_ds_scope_v1(uuid,uuid,uuid,uuid,text,text,text,text) from public,anon,authenticated,service_role;

-- Lock this exact deal for all old/new canonical ADDENDUM inserts. A concurrent
-- legacy upload rolls back its own existing transaction (no changes to other deals).
create function portal_private.monitoring_ds_canonical_link_guard_v1() returns trigger language plpgsql security definer set search_path=pg_catalog,portal_private as $$declare doc record;begin
 if new.document_kind not in ('ADDENDUM','SIGNED_ADDENDUM') or (tg_op='UPDATE' and new.deal_key=old.deal_key and new.document_key=old.document_key and new.document_kind=old.document_kind) then return new;end if;
 if not portal_private.monitoring_ds_active_registered_deal_v1(new.deal_key) then return new;end if;
 perform 1 from portal_private.deals where id=new.deal_key for update;
 select d.id,d.source_version,d.current_version_id,dv.sha256 into strict doc from portal_private.documents d join portal_private.document_versions dv on dv.id=d.current_version_id and dv.document_key=d.id where d.id=new.document_key and d.deal_key=new.deal_key and upper(d.document_type)=new.document_kind and d.lifecycle_state='ACTIVE' and d.authority_state in ('CONFIRMED','VERIFIED') and dv.is_current and dv.is_effective;
 if new.document_kind='ADDENDUM' and (doc.source_version is distinct from 'MONITORING_DS_EXTERNAL_ORIGINAL_V1' or exists(select 1 from portal_private.owner_deal_documents od join portal_private.documents d on d.id=od.document_key where od.deal_key=new.deal_key and od.document_kind in ('ADDENDUM','SIGNED_ADDENDUM') and d.lifecycle_state='ACTIVE')) then raise exception 'MONITOR_DS_USE_BILATERAL_WORKFLOW';end if;
 if new.document_kind='SIGNED_ADDENDUM' and (doc.source_version is distinct from 'MONITORING_DS_EXCHANGE_V1' or not exists(select 1 from portal_private.monitoring_ds_exchange_events_v1 e join portal_private.storage_objects so on so.document_version_key=doc.current_version_id and so.storage_object_id=e.upload_object_id and so.sha256=e.upload_sha256 where e.deal_key=new.deal_key and e.action='SUBMIT' and e.upload_sha256=doc.sha256 and e.revision=(select max(x.revision) from portal_private.monitoring_ds_exchange_events_v1 x where x.deal_key=new.deal_key)) or exists(select 1 from portal_private.owner_deal_documents od join portal_private.documents d on d.id=od.document_key where od.deal_key=new.deal_key and od.document_kind='SIGNED_ADDENDUM' and d.lifecycle_state='ACTIVE')) then raise exception 'MONITOR_DS_USE_BILATERAL_WORKFLOW';end if;
 return new;
exception when no_data_found or too_many_rows then raise exception 'MONITOR_DS_USE_BILATERAL_WORKFLOW';end $$;
revoke all on function portal_private.monitoring_ds_canonical_link_guard_v1() from public,anon,authenticated,service_role;
create trigger monitoring_ds_canonical_link_guard_v1 before insert or update of deal_key,document_key,document_kind on portal_private.owner_deal_documents for each row execute function portal_private.monitoring_ds_canonical_link_guard_v1();
-- Positive gate from exact role scope + registered deal + current verified source.
-- Existing older deals retain legacy behavior and previous read-only document route.
create function portal_private.monitoring_ds_guard_scope_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_imp uuid,p_role text,p_client text,p_contract text,p_deal text) returns uuid language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $$declare d uuid;begin
 d:=portal_private.monitoring_ds_scope_v1(p_actor,p_auth,p_sid,p_imp,p_role,p_client,p_contract,p_deal);if not portal_private.monitoring_ds_active_registered_deal_v1(d) then raise exception 'MONITOR_DS_NOT_ENABLED_FOR_DEAL';end if;return d;
end $$;
revoke all on function portal_private.monitoring_ds_guard_scope_v1(uuid,uuid,uuid,uuid,text,text,text,text) from public,anon,authenticated,service_role;
