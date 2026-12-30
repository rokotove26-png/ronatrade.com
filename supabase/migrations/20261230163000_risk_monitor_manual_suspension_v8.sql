begin;
-- Owner may suspend a current saved client/agent independently of monitoring
-- and KYC, even before a first observation. Never fabricate a risk/check.
alter table portal_private.risk_monitor_suspension_events_v5
 drop constraint risk_monitor_suspension_observation_required_v6;
alter table portal_private.risk_monitor_suspension_events_v5
 add constraint risk_monitor_suspension_observation_required_v8
 check(decision='RESUMED' or checked_at is not null or
       coalesce(issue_snapshot->>'decisionSource'='MANUAL_OWNER_DECISION',false));

-- The card row versions also protect never-checked/new cards without an epoch.
-- An update may conservatively invalidate a click even if its identity is unchanged.
create function portal_private.risk_monitor_manual_tokens_v8()
returns table(kind text,card_id uuid,display_id text,identity_hash text,manual_fingerprint text)
language sql stable security definer set search_path=pg_catalog,portal_private as $fn$
 select r.kind,r.card_id,r.display_id,r.identity_hash,
 encode(sha256(convert_to(jsonb_build_array('MANUAL_OWNER_DECISION_V8',
 r.kind,r.card_id,r.display_id,r.identity_hash,e.epoch,
 c.xmin::text,ac.xmin::text,ap.xmin::text,le.xmin::text,
 prior.event_id,r.issue_snapshot,r.acceptance)::text,'UTF8')),'hex')
 from portal_private.risk_monitor_review_items_v5() r
 left join portal_private.risk_monitor_review_epochs_v5 e using(kind,card_id)
 left join portal_private.clients c on r.kind='client' and c.id=r.card_id
 left join portal_private.agent_card_profiles_v1 ac on r.kind='agent' and ac.id=r.card_id
 left join portal_private.agent_persons ap on ap.id=ac.agent_person_key
 left join portal_private.agent_legal_entities le on le.id=ac.agent_legal_entity_key
 left join lateral(select s.event_id from portal_private.risk_monitor_suspension_events_v5 s
 where s.kind=r.kind and s.card_id=r.card_id order by s.decided_at desc,s.event_id desc limit 1) prior on true
 where r.suspension is null
$fn$;
revoke all on function portal_private.risk_monitor_manual_tokens_v8() from public,anon,authenticated,service_role;

create function portal_private.risk_monitor_manual_suspend_v8(p_kind text,p_display_id text,p_fingerprint text,p_actor_portal_user_id uuid,p_actor_auth_user_id uuid,p_actor_session_id uuid)
returns jsonb language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $fn$
declare t record; current_issue record; prior record; token text; decided timestamptz;
begin
 if p_kind is null or p_kind not in ('client','agent') or p_display_id is null or btrim(p_display_id)='' or length(p_display_id)>200 or p_fingerprint is null or p_fingerprint!~'^[0-9a-f]{64}$' then raise exception 'INVALID_RISK_ACCEPTANCE';end if;
 if not portal_private.risk_monitor_owner_v5(p_actor_portal_user_id,p_actor_auth_user_id,p_actor_session_id) then raise exception 'OWNER_REQUIRED';end if;
 select * into t from portal_private.risk_monitor_targets_v1() x where x.kind=p_kind and x.display_id=p_display_id;
 if not found then raise exception 'RISK_ACCEPTANCE_CHANGED';end if;
 perform pg_advisory_xact_lock(hashtextextended('RISK_MONITOR:'||p_kind||':'||t.card_id::text,0));
 if p_kind='client' then
  perform pg_advisory_xact_lock(hashtextextended('RONA_CLIENT_RISK_SUSPENSION:'||t.card_id::text,0));
  perform 1 from portal_private.clients c where c.id=t.card_id for share;
  perform 1 from portal_private.client_card_profiles cp where cp.client_key=t.card_id for share;
 else
  perform 1 from portal_private.agent_card_profiles_v1 ac where ac.id=t.card_id for share;
  perform 1 from portal_private.agent_persons ap join portal_private.agent_card_profiles_v1 ac on ap.id=ac.agent_person_key where ac.id=t.card_id for share of ap;
  perform 1 from portal_private.agent_legal_entities le join portal_private.agent_card_profiles_v1 ac on le.id=ac.agent_legal_entity_key where ac.id=t.card_id for share of le;
 end if;
 perform 1 from portal_private.risk_monitor_review_epochs_v5 e where e.kind=p_kind and e.card_id=t.card_id for update;
 if not portal_private.risk_monitor_owner_v5(p_actor_portal_user_id,p_actor_auth_user_id,p_actor_session_id) then raise exception 'OWNER_REQUIRED';end if;
 select * into current_issue from portal_private.risk_monitor_review_items_v5() x where x.kind=p_kind and x.card_id=t.card_id;
 if not found or current_issue.identity_hash<>t.identity_hash or current_issue.display_id<>p_display_id then raise exception 'RISK_ACCEPTANCE_CHANGED';end if;
 select * into prior from portal_private.risk_monitor_suspension_events_v5 s where s.kind=p_kind and s.card_id=t.card_id order by s.decided_at desc,s.event_id desc limit 1;
 -- A retry can only acknowledge the same already-recorded action, not create another.
 if found and prior.decision='SUSPENDED' and prior.issue_fingerprint=p_fingerprint and prior.identity_hash=t.identity_hash and
 prior.issue_snapshot->>'decisionSource'='MANUAL_OWNER_DECISION' and prior.actor_portal_user_id=p_actor_portal_user_id and prior.actor_auth_user_id=p_actor_auth_user_id and prior.actor_session_id=p_actor_session_id
 then return jsonb_build_object('ok',true,'decision',prior.decision,'decidedAt',prior.decided_at);end if;
 select manual_fingerprint into token from portal_private.risk_monitor_manual_tokens_v8() x where x.kind=p_kind and x.card_id=t.card_id and x.identity_hash=t.identity_hash;
 if current_issue.suspension is not null or token is distinct from p_fingerprint then raise exception 'RISK_ACCEPTANCE_CHANGED';end if;
 insert into portal_private.risk_monitor_suspension_events_v5(kind,card_id,identity_hash,decision,issue_fingerprint,actor_portal_user_id,actor_auth_user_id,actor_session_id,checked_at,issue_snapshot)
 values(p_kind,t.card_id,t.identity_hash,'SUSPENDED',p_fingerprint,p_actor_portal_user_id,p_actor_auth_user_id,p_actor_session_id,current_issue.checked_at,
 current_issue.issue_snapshot||jsonb_build_object('decisionSource','MANUAL_OWNER_DECISION','decisionPolicy','OWNER_MANUAL_SUSPENSION_V8'))
 returning decided_at into decided;
 return jsonb_build_object('ok',true,'decision','SUSPENDED','decidedAt',decided);
end $fn$;
revoke all on function portal_private.risk_monitor_manual_suspend_v8(text,text,text,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function portal_private.risk_monitor_manual_suspend_v8(text,text,text,uuid,uuid,uuid) to service_role;

-- Add a dedicated admin-only decision token without changing V6 aggregate,
-- existing risk acceptance/resume, or the daily target set.
alter function portal_private.risk_monitor_projection_v5() rename to risk_monitor_projection_core_v8;
revoke all on function portal_private.risk_monitor_projection_core_v8() from public,anon,authenticated,service_role;
create function portal_private.risk_monitor_projection_v5()
returns jsonb language sql stable security definer set search_path=pg_catalog,portal_private as $fn$
 with base as(select portal_private.risk_monitor_projection_core_v8() j),
 items as(select coalesce(jsonb_agg(b.item||jsonb_build_object('manualSuspendFingerprint',t.manual_fingerprint)
 order by b.item->>'kind',b.item->>'id'),'[]'::jsonb) i
 from base cross join lateral jsonb_array_elements(j->'items') b(item)
 left join portal_private.risk_monitor_manual_tokens_v8() t on t.kind=b.item->>'kind' and t.display_id=b.item->>'id')
 select (j-'items')||jsonb_build_object('items',i) from base,items
$fn$;
revoke all on function portal_private.risk_monitor_projection_v5() from public,anon,authenticated;
grant execute on function portal_private.risk_monitor_projection_v5() to service_role;
commit;
