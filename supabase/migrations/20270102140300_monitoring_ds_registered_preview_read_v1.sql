-- A selected real Client's already registered signed DS can be READ by the
-- true Admin actor in the existing target-bound preview. Never create a
-- download receipt, advance state, submit or register anything in this path.
create function portal_private.monitoring_ds_registered_preview_read_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_effective uuid,p_imp uuid,p_client text,p_contract text,p_deal text)
returns jsonb language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $$
declare s record; d uuid; snapshot jsonb;
begin
 if p_imp is null or p_actor is null or p_auth is null or p_sid is null or p_effective is null or p_actor=p_effective then raise exception 'MONITOR_DS_SCOPE_DENIED';end if;
 -- Revalidate the active preview, actual actor, effective user's exact active
 -- contract binding and target company under the existing canonical authority.
 select * into strict s from portal_private.assert_admin_client_impersonation_business_v2(p_imp,p_actor,p_auth,p_sid,p_effective,p_client,p_contract)
  where exists(select 1 from portal_private.admin_impersonation_sessions i where i.id=p_imp and i.metadata->>'subjectMode'='PORTAL_USER' and coalesce(i.metadata->>'readOnly','false')<>'true' and i.target_agent_person_key is null);
 -- Apply the identical live Admin/session, registered-deal, cooperation and
 -- signed-current contract gates as the direct read. Also require exact
 -- effective Client deal access (not merely company or contract membership).
 d:=portal_private.monitoring_ds_scope_v1(p_actor,p_auth,p_sid,null,'ADMIN',p_client,p_contract,p_deal);
 if not exists(select 1 from portal_private.deals z where z.id=d and z.client_key=s.client_key and z.contract_key=s.contract_key) or not portal_private.client_user_has_deal_access(p_effective,d,now()) then raise exception 'MONITOR_DS_SCOPE_DENIED';end if;
 snapshot:=portal_private.monitoring_ds_snapshot_v1(d);
 if snapshot#>>'{review,state}' is distinct from 'REGISTERED' then raise exception 'MONITOR_DS_FILE_ACCESS_DENIED';end if;
 return snapshot;
exception when no_data_found or too_many_rows then raise exception 'MONITOR_DS_SCOPE_DENIED';when raise_exception then if sqlerrm='APPLICATION_IMPERSONATION_AUTHORITY_DENIED' then raise exception 'MONITOR_DS_SCOPE_DENIED';else raise;end if;
end $$;
revoke all on function portal_private.monitoring_ds_registered_preview_read_v1(uuid,uuid,uuid,uuid,uuid,text,text,text) from public,anon,authenticated,service_role;
