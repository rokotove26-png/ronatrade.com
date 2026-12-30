begin;
-- Same owner-managed card authority as risk_monitor_targets and agent directory.
-- Do not infer identity from a person's name, caller-supplied card ID, legacy
-- assignments, or a stale binding. An ambiguous card is no authorized scope.
create function portal_private.risk_monitor_agent_card_scope_v7(p_user uuid,p_bound_person uuid,p_admin_entity boolean)
returns table(agent_person_id text,agent_card_id uuid)
language sql stable security definer set search_path=pg_catalog,portal_private as $fn$
 with bindings as materialized(
  select ub.agent_person_key,ub.agent_legal_entity_key
  from portal_private.agent_user_bindings ub
  where not p_admin_entity and ub.user_id=p_user
   and ub.status='ACTIVE' and ub.revoked_at is null and ub.valid_from<=now() and (ub.valid_to is null or ub.valid_to>now())
   and ub.lifecycle_state='ACTIVE' and ub.authority_state in ('CONFIRMED','VERIFIED')
  limit 2
 ), chosen as(
  select b.agent_person_key,b.agent_legal_entity_key from bindings b where (select count(*) from bindings)=1 and (p_bound_person is null or b.agent_person_key=p_bound_person)
  union all select p_bound_person,null::uuid where p_admin_entity and p_bound_person is not null
 ), eligible as materialized(
  select ap.agent_person_id,ac.id
  from chosen b join portal_private.agent_persons ap on ap.id=b.agent_person_key
  join portal_private.agent_card_profiles_v1 ac on ac.agent_person_key=ap.id
   and (p_admin_entity or ac.agent_legal_entity_key is not distinct from b.agent_legal_entity_key)
  left join portal_private.agent_legal_entities le on le.id=ac.agent_legal_entity_key
  where ap.lifecycle_state='ACTIVE' and ap.authority_state not in ('REJECTED','SUPERSEDED')
   and ((ac.agent_kind='INDIVIDUAL' and ac.agent_legal_entity_key is null) or (ac.agent_kind='LEGAL_ENTITY' and le.id is not null and le.lifecycle_state='ACTIVE' and le.authority_state not in ('REJECTED','SUPERSEDED')))
  limit 2
 )
 select e.agent_person_id,e.id from eligible e where (select count(*) from eligible)=1
$fn$;
revoke all on function portal_private.risk_monitor_agent_card_scope_v7(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function portal_private.risk_monitor_agent_card_scope_v7(uuid,uuid,boolean) to service_role;

-- Same durable, latest owner decision as the existing client-card reader.
create function portal_private.risk_monitor_agent_suspended_v1(p_agent_card_id uuid)
returns boolean language sql stable security definer set search_path=pg_catalog,portal_private as $fn$
 select coalesce((select decision='SUSPENDED' from portal_private.risk_monitor_suspension_events_v5 where kind='agent' and card_id=p_agent_card_id order by decided_at desc,event_id desc limit 1),false)
$fn$;
revoke all on function portal_private.risk_monitor_agent_suspended_v1(uuid) from public,anon,authenticated;
grant execute on function portal_private.risk_monitor_agent_suspended_v1(uuid) to service_role;

-- The authoritative reverse-event writer assigns actor_role and resolved
-- client/agent identity. Untrusted browser roles cannot insert table rows.
-- Only interactive new general communication is governed; existing contracts,
-- claims, payment evidence, document ACK, admin and automation remain intact.
create function portal_private.guard_interactive_partner_message_v7()
returns trigger language plpgsql security definer set search_path=pg_catalog,portal_private as $fn$
declare scope_card uuid; current_card uuid;
begin
 if new.actor_role::text='CLIENT' and new.event_type='CLIENT_MESSAGE_SUBMIT' then
  -- Preserve an existing application's structured detail event, only after
  -- exact application, client, contract and target cross-check. A caller
  -- cannot bypass the general-message gate with an arbitrary message_type.
  if new.payload->>'message_type' in ('APPLICATION_DETAILS_V5','APPLICATION_DETAILS_V4','APPLICATION_DETAILS_V3')
   and new.authority_domain='APPLICATION' and new.authority_target_type='APPLICATION'
   and new.payload->>'application_id'=new.authority_target_id
   and exists(select 1 from portal_private.client_applications a
      where a.application_id=new.authority_target_id and a.client_key=new.client_key and a.contract_key=new.contract_key)
   then return new;end if;
  perform portal_private.assert_new_business_cooperation_v1(new.client_key);
 elsif new.actor_role::text='AGENT' and new.event_type in ('AGENT_MESSAGE_SUBMIT','AGENT_NOTE_SUBMIT') then
  select s.agent_card_id into scope_card from portal_private.risk_monitor_agent_card_scope_v7(new.actor_user_id,new.agent_person_key,false) s;
  if scope_card is null then raise exception using errcode='23514',message='COOPERATION_SCOPE_UNAVAILABLE';end if;
  -- Same per-card lock acquired by the owner suspension/resumption writer.
  perform pg_advisory_xact_lock(hashtextextended('RISK_MONITOR:agent:'||scope_card::text,0));
  -- Preserve the current authorization rows against concurrent revocation
  -- or identity reassignment until this single interactive insert finishes.
  perform 1 from portal_private.agent_user_bindings b where b.user_id=new.actor_user_id and b.status='ACTIVE' for share;
  perform 1 from portal_private.agent_card_profiles_v1 ac where ac.id=scope_card for share;
  -- Never accept a stale binding/card after waiting for the decision lock.
  select s.agent_card_id into current_card from portal_private.risk_monitor_agent_card_scope_v7(new.actor_user_id,new.agent_person_key,false) s;
  if current_card is distinct from scope_card then raise exception using errcode='23514',message='COOPERATION_SCOPE_UNAVAILABLE';end if;
  if portal_private.risk_monitor_agent_suspended_v1(current_card) then raise exception using errcode='23514',message='COOPERATION_SUSPENDED';end if;
 end if;
 return new;
end $fn$;
revoke all on function portal_private.guard_interactive_partner_message_v7() from public,anon,authenticated,service_role;
create trigger zz_interactive_partner_message_cooperation_v7 before insert on portal_private.portal_reverse_events
for each row execute function portal_private.guard_interactive_partner_message_v7();
commit;
