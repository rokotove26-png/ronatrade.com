begin;
-- Admin collection only: expose a positive persisted-plan marker, never dates,
-- actors, private plan content, or a new operation/action permission.
create function portal_private.monitoring_saved_draft_indicators_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_imp uuid,b jsonb) returns jsonb
language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $f$
declare x record;d jsonb;out jsonb:='{}'::jsonb;
begin
 perform portal_private.client_request_admin_actor_v1(p_actor,p_auth,p_sid,p_imp);
 if jsonb_typeof(b) is distinct from 'array' then raise exception 'MONITORING_DRAFT_INDICATOR_INVALID';end if;
 -- Only candidates from the current authorized collection with an existing
 -- latest saved event matching its exact source and contract. The exact
 -- existing preview then rechecks all current gates, including cooperation.
 for x in select a.application_id,p.revision,p.event_id,p.contract_id,p.source_response_revision,p.source_response_event_id,p.source_terms_sha256,j.v
 from jsonb_array_elements(b) j(v)
 join portal_private.client_applications a on a.application_id=j.v->>'applicationId'
 join lateral(select e.* from portal_private.monitoring_deal_draft_plan_events_v1 e where e.application_key=a.id order by e.revision desc limit 1)p on true
 where p.application_id=a.application_id and p.contract_key=a.contract_key and p.contract_id=j.v->>'contractId'
 and p.source_response_revision::text=j.v->>'expectedRevision' and p.source_response_event_id::text=j.v->>'expectedEventId' and p.source_terms_sha256=j.v->>'expectedTermsSha256'
 loop
  begin
   d:=portal_private.client_request_deal_draft_preview_v1(p_actor,p_auth,p_sid,p_imp,x.v-'contractId');
  exception when others then
   if sqlerrm in ('REQUEST_DEAL_DRAFT_SCOPE_DENIED','REQUEST_DEAL_DRAFT_RESOURCE_REQUIRED','REQUEST_DEAL_DRAFT_STALE_CAS','REQUEST_DEAL_DRAFT_SOURCE_CONFLICT','REQUEST_DEAL_DRAFT_LEGACY_CONFLICT','COOPERATION_SUSPENDED','PUBLISHED_OFFER_REQUEST_NOT_ENABLED','APPLICATION_OPERATIONS_AUTHORITY_UNAVAILABLE','APPLICATION_BUSINESS_POLICY_NOT_ACTIVE') then continue;else raise;end if;
  end;
  if d#>>'{contract,contractId}' is distinct from x.contract_id then continue;end if;
  out:=out||jsonb_build_object(x.application_id,jsonb_build_object('revision',x.revision,'eventId',x.event_id,'contractId',x.contract_id,'responseRevision',x.source_response_revision,'responseEventId',x.source_response_event_id,'termsSha256',x.source_terms_sha256));
 end loop;
 return out;
end $f$;
revoke all on function portal_private.monitoring_saved_draft_indicators_v1(uuid,uuid,uuid,uuid,jsonb) from public,anon,authenticated,service_role;
commit;
