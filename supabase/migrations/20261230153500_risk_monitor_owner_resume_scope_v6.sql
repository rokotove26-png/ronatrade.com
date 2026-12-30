begin;
-- Explicit owner instruction: manually removing cooperation sanctions is
-- independent of risk clearance and acceptance. No existing risk, finding,
-- commercial obligation, grant, lifecycle or payment is changed.
-- A current observation may not exist after an identity edit. Never copy an
-- old observation time into the new decision; the original suspension time
-- remains separately in the audited priorSuspension object.
alter table portal_private.risk_monitor_suspension_events_v5 alter column checked_at drop not null;
alter table portal_private.risk_monitor_suspension_events_v5 add constraint risk_monitor_suspension_observation_required_v6 check(decision='RESUMED' or checked_at is not null);

-- Same private projection/API shape and exact owner/role/session gate.
-- The token is specific to the current identity (including its epoch), exact
-- latest suspension event and its original identity, and current review data.
create or replace function portal_private.risk_monitor_review_items_v5()
returns table(kind text,card_id uuid,display_id text,identity_hash text,status text,checked_at timestamptz,issue_fingerprint text,issue_snapshot jsonb,acceptance jsonb,suspension jsonb,resume_fingerprint text)
language sql stable security definer set search_path=pg_catalog,portal_private as $fn$
 with items as(
 select f.*,case when f.fact_hash is not null and f.fact_hash=e.fact_hash then encode(sha256(convert_to(jsonb_build_array(f.fact_hash,e.epoch)::text,'UTF8')),'hex') end fp,
 s.event_id,s.decision,s.decided_at,s.identity_hash suspension_identity_hash,s.issue_fingerprint suspension_issue_fingerprint,e.epoch current_epoch
 from portal_private.risk_monitor_review_facts_v5() f left join portal_private.risk_monitor_review_epochs_v5 e using(kind,card_id)
 left join lateral(select event_id,decision,decided_at,identity_hash,issue_fingerprint from portal_private.risk_monitor_suspension_events_v5 d where d.kind=f.kind and d.card_id=f.card_id order by decided_at desc,event_id desc limit 1) s on true
 )
 select f.kind,f.card_id,f.display_id,f.identity_hash,f.status,f.checked_at,f.fp,f.issue_snapshot,
 case when a.issue_fingerprint is not null and f.decision is distinct from 'SUSPENDED' then jsonb_build_object('acceptedAt',a.accepted_at,'issueFingerprint',a.issue_fingerprint) end,
 case when f.decision='SUSPENDED' then jsonb_build_object('state','SUSPENDED','decidedAt',f.decided_at) end,
 case when f.decision='SUSPENDED' then encode(sha256(convert_to(jsonb_build_array(
 'OWNER_RESUME_V6',f.kind,f.card_id,f.identity_hash,f.current_epoch,f.event_id,f.suspension_identity_hash,f.suspension_issue_fingerprint,f.issue_snapshot)::text,'UTF8')),'hex') end
 from items f left join portal_private.risk_monitor_acceptances_v5 a on (a.kind,a.card_id,a.identity_hash,a.issue_fingerprint)=(f.kind,f.card_id,f.identity_hash,f.fp)
$fn$;
revoke all on function portal_private.risk_monitor_review_items_v5() from public,anon,authenticated,service_role;

create or replace function portal_private.risk_monitor_suspend_v5(p_kind text,p_display_id text,p_fingerprint text,p_decision text,p_actor_portal_user_id uuid,p_actor_auth_user_id uuid,p_actor_session_id uuid)
returns jsonb language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $fn$
declare t record; current_issue record; prior record; decided timestamptz;
begin
 if p_kind not in ('client','agent') or p_decision not in ('SUSPENDED','RESUMED') or p_display_id is null or length(p_display_id)>200 or p_fingerprint is null or p_fingerprint!~'^[0-9a-f]{64}$' then raise exception 'INVALID_RISK_ACCEPTANCE';end if;
 if not portal_private.risk_monitor_owner_v5(p_actor_portal_user_id,p_actor_auth_user_id,p_actor_session_id) then raise exception 'OWNER_REQUIRED';end if;
 select * into t from portal_private.risk_monitor_targets_v1() x where x.kind=p_kind and x.display_id=p_display_id;
 if not found then raise exception 'RISK_ACCEPTANCE_CHANGED';end if;
 perform pg_advisory_xact_lock(hashtextextended('RISK_MONITOR:'||p_kind||':'||t.card_id::text,0));
 if p_kind='client' then perform pg_advisory_xact_lock(hashtextextended('RONA_CLIENT_RISK_SUSPENSION:'||t.card_id::text,0));end if;
 -- Serialize with identity invalidation triggers: edits already committed are
 -- visible to the following exact projection, while later edits cannot
 -- invalidate the decision epoch until the transaction has finished.
 perform 1 from portal_private.risk_monitor_review_epochs_v5 e where e.kind=p_kind and e.card_id=t.card_id for update;
 select * into current_issue from portal_private.risk_monitor_review_items_v5() x where x.kind=p_kind and x.card_id=t.card_id;
 if not found or current_issue.identity_hash<>t.identity_hash then raise exception 'RISK_ACCEPTANCE_CHANGED';end if;
 select * into prior from portal_private.risk_monitor_suspension_events_v5 where kind=p_kind and card_id=t.card_id order by decided_at desc,event_id desc limit 1;
 if found and prior.decision=p_decision and prior.issue_fingerprint=p_fingerprint and prior.identity_hash=t.identity_hash then return jsonb_build_object('ok',true,'decision',prior.decision,'decidedAt',prior.decided_at);end if;
 if p_decision='SUSPENDED' and (current_issue.suspension is not null or current_issue.status not in ('INCOMPLETE','RISK') or current_issue.issue_fingerprint is distinct from p_fingerprint) then raise exception 'RISK_ACCEPTANCE_CHANGED';end if;
 if p_decision='RESUMED' and (current_issue.suspension is null or prior.decision is distinct from 'SUSPENDED' or current_issue.resume_fingerprint is distinct from p_fingerprint) then raise exception 'RISK_ACCEPTANCE_CHANGED';end if;
 insert into portal_private.risk_monitor_suspension_events_v5(kind,card_id,identity_hash,decision,issue_fingerprint,actor_portal_user_id,actor_auth_user_id,actor_session_id,checked_at,issue_snapshot)
 values(p_kind,t.card_id,t.identity_hash,p_decision,p_fingerprint,p_actor_portal_user_id,p_actor_auth_user_id,p_actor_session_id,current_issue.checked_at,
 case when p_decision='RESUMED' then current_issue.issue_snapshot||jsonb_build_object('decisionPolicy','OWNER_MANUAL_SANCTIONS_REMOVAL_V6',
 'priorSuspension',jsonb_build_object('eventId',prior.event_id,'identityHash',prior.identity_hash,'issueFingerprint',prior.issue_fingerprint,'decidedAt',prior.decided_at,'checkedAt',prior.checked_at))
 else current_issue.issue_snapshot end) returning decided_at into decided;
 -- Acceptance before suspension is historical. Removing sanctions does not
 -- revive it or accept the underlying current issue. New acceptance requires
 -- its own owner click against the new issue epoch.
 if p_decision='RESUMED' then
  update portal_private.risk_monitor_review_epochs_v5 set epoch=gen_random_uuid()
  where kind=p_kind and card_id=t.card_id;
 end if;
 return jsonb_build_object('ok',true,'decision',p_decision,'decidedAt',decided);
end $fn$;
revoke all on function portal_private.risk_monitor_suspend_v5(text,text,text,text,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function portal_private.risk_monitor_suspend_v5(text,text,text,text,uuid,uuid,uuid) to service_role;

-- Group indication describes only the currently collaborating cards. The
-- daily target set and exact per-card status, judgment findings, review and
-- check time are unchanged, including suspended cards.
create or replace function portal_private.risk_monitor_projection_v5()
returns jsonb language sql stable security definer set search_path=pg_catalog,portal_private as $fn$
 with base as(select portal_private.risk_monitor_projection_v1() j), reviewed as(
  select r.kind,r.display_id,r.status,(b.item->>'checkedAt')::timestamptz checked_at,r.suspension is not null suspended,
   b.item||jsonb_build_object('review',r.issue_snapshot,'issueFingerprint',r.issue_fingerprint,'acceptance',r.acceptance,'suspension',r.suspension,'resumeFingerprint',r.resume_fingerprint) item
  from base cross join lateral jsonb_array_elements(j->'items') b(item)
  join portal_private.risk_monitor_review_items_v5() r on r.kind=b.item->>'kind' and r.display_id=b.item->>'id'
 ), items as(select coalesce(jsonb_agg(item order by kind,display_id),'[]'::jsonb) i from reviewed),
 groups as(
  select k.kind,count(e.kind) filter(where not e.suspended) active_total,count(e.kind) filter(where e.suspended) suspended_total,
   case when count(e.kind)=0 then 'PENDING'
    when count(e.kind) filter(where not e.suspended)=0 then 'NO_ACTIVE'
    when bool_or(e.status='RISK') filter(where not e.suspended) then 'RISK'
    when bool_and(e.status='CLEAR') filter(where not e.suspended) then 'CLEAR'
    when bool_and(e.status='PENDING') filter(where not e.suspended) then 'PENDING' else 'INCOMPLETE' end status,
   case when count(e.kind) filter(where not e.suspended)>0 and count(e.checked_at) filter(where not e.suspended)=count(e.kind) filter(where not e.suspended) then min(e.checked_at) filter(where not e.suspended) end checked_at
  from (values('client'::text),('agent'::text)) k(kind) left join reviewed e on e.kind=k.kind group by k.kind
 )
 select (j-'items'-'companies'-'agents')||jsonb_build_object(
 'items',i,
 'companies',(select jsonb_build_object('status',status,'checkedAt',checked_at,'activeTotal',active_total,'suspendedTotal',suspended_total) from groups where kind='client'),
 'agents',(select jsonb_build_object('status',status,'checkedAt',checked_at,'activeTotal',active_total,'suspendedTotal',suspended_total) from groups where kind='agent'))
 from base,items
$fn$;
revoke all on function portal_private.risk_monitor_projection_v5() from public,anon,authenticated;
grant execute on function portal_private.risk_monitor_projection_v5() to service_role;
commit;
