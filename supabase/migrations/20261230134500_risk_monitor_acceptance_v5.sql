begin;
-- An explicit review acknowledgement is not a clearance, a KYC decision, or
-- a finding closure. Keep immutable review evidence independently of directory lifecycle.
create table portal_private.risk_monitor_acceptances_v5(
 kind text not null check(kind in ('client','agent')),card_id uuid not null,
 identity_hash text not null check(identity_hash~'^[0-9a-f]{64}$'),
 issue_fingerprint text not null check(issue_fingerprint~'^[0-9a-f]{64}$'),
 actor_portal_user_id uuid not null,actor_auth_user_id uuid not null,actor_session_id uuid not null,
 accepted_at timestamptz not null default now(),checked_at timestamptz not null,
 issue_snapshot jsonb not null check(jsonb_typeof(issue_snapshot)='object'),
 primary key(kind,card_id,identity_hash,issue_fingerprint)
);
alter table portal_private.risk_monitor_acceptances_v5 enable row level security;
revoke all on portal_private.risk_monitor_acceptances_v5 from public,anon,authenticated,service_role;

-- Optional controlled reason, keyed by the exact worker observation. Legacy
-- record_v1 still works, but never inherits a prior reason or invents details.
create table portal_private.risk_monitor_reasons_v5(
 kind text not null check(kind in ('client','agent')),card_id uuid not null,identity_hash text not null,
 checked_at timestamptz not null,reasons jsonb not null,recorded_at timestamptz not null default clock_timestamp(),record_source text not null default 'SCAN_WORKER' check(record_source in ('SCAN_WORKER','EXACT_OBSERVATION_TAG')),
 primary key(kind,card_id,identity_hash,checked_at)
);
alter table portal_private.risk_monitor_reasons_v5 enable row level security;
revoke all on portal_private.risk_monitor_reasons_v5 from public,anon,authenticated,service_role;

-- Preserve v1 status semantics and expose the exact checks only for the current
-- identity; no old check can be presented as evidence for a new identity.
-- Stable fact fingerprint has no check/observation timestamp. Epoch changes only
-- on a materially different observed issue, a resolved interval, or an identity edit.
create table portal_private.risk_monitor_review_epochs_v5(
 kind text not null,card_id uuid not null,fact_hash text,epoch uuid not null default gen_random_uuid(),primary key(kind,card_id)
);
alter table portal_private.risk_monitor_review_epochs_v5 enable row level security;
revoke all on portal_private.risk_monitor_review_epochs_v5 from public,anon,authenticated,service_role;

create table portal_private.risk_monitor_suspension_events_v5(
 event_id uuid primary key default gen_random_uuid(),kind text not null check(kind in ('client','agent')),card_id uuid not null,
 identity_hash text not null,decision text not null check(decision in ('SUSPENDED','RESUMED')),issue_fingerprint text not null,
 actor_portal_user_id uuid not null,actor_auth_user_id uuid not null,actor_session_id uuid not null,
 decided_at timestamptz not null default clock_timestamp(),checked_at timestamptz not null,issue_snapshot jsonb not null
);
alter table portal_private.risk_monitor_suspension_events_v5 enable row level security;
revoke all on portal_private.risk_monitor_suspension_events_v5 from public,anon,authenticated,service_role;

create function portal_private.risk_monitor_review_facts_v5()
returns table(kind text,card_id uuid,display_id text,identity_hash text,status text,checked_at timestamptz,fact_hash text,issue_snapshot jsonb)
language sql stable security definer set search_path=pg_catalog,portal_private as $fn$
 with base as(select value item from jsonb_array_elements(portal_private.risk_monitor_projection_v1()->'items')),
 facts as(
 select t.kind,t.card_id,t.display_id,t.identity_hash,b.item->>'status' status,r.checked_at,
 jsonb_build_object('status',b.item->>'status','checkedAt',r.checked_at,'checks',r.checks,'reasonCodes',rr.reasons,
 'findings',coalesce(b.item->'findings','[]'::jsonb),'identityState',case when r.card_id is null then 'NO_CURRENT_OBSERVATION' else 'CURRENT' end,
 'fresh',coalesce(r.checked_at>=now()-interval '36 hours' and (r.checks#>>'{ENFORCEMENT,observedAt}')::timestamptz>=now()-interval '36 hours' and (r.checks#>>'{DEFENDANT_CASE,observedAt}')::timestamptz>=now()-interval '36 hours',false)) snapshot,
 jsonb_build_object('status',b.item->>'status','checks',(select jsonb_object_agg(key,value-'observedAt') from jsonb_each(coalesce(r.checks,'{}'::jsonb))),
 'reasons',rr.reasons,'activeFindings',(select coalesce(jsonb_agg(value-'observedAt' order by value->>'kind',value->>'label',value->>'sourceUrl'),'[]'::jsonb) from jsonb_array_elements(coalesce(b.item->'findings','[]'::jsonb)))) stable_facts
 from portal_private.risk_monitor_targets_v1() t join base b on b.item->>'kind'=t.kind and b.item->>'id'=t.display_id
 left join portal_private.risk_monitor_results_v1 r on r.kind=t.kind and r.card_id=t.card_id and r.identity_hash=t.identity_hash
 left join portal_private.risk_monitor_reasons_v5 rr on rr.kind=t.kind and rr.card_id=t.card_id and rr.identity_hash=t.identity_hash and rr.checked_at=r.checked_at
 )
 select kind,card_id,display_id,identity_hash,status,checked_at,
 case when status in ('INCOMPLETE','RISK') and checked_at is not null and (snapshot->>'fresh')::boolean then encode(sha256(convert_to(jsonb_build_array(kind,card_id,identity_hash,stable_facts)::text,'UTF8')),'hex') end,snapshot from facts
$fn$;
revoke all on function portal_private.risk_monitor_review_facts_v5() from public,anon,authenticated,service_role;
create function portal_private.risk_monitor_refresh_epoch_v5(p_kind text,p_card_id uuid)
returns void language sql volatile security definer set search_path=pg_catalog,portal_private as $fn$
 insert into portal_private.risk_monitor_review_epochs_v5(kind,card_id,fact_hash)
 values(p_kind,p_card_id,(select fact_hash from portal_private.risk_monitor_review_facts_v5() f where f.kind=p_kind and f.card_id=p_card_id))
 on conflict(kind,card_id) do update set fact_hash=excluded.fact_hash,epoch=gen_random_uuid()
 where risk_monitor_review_epochs_v5.fact_hash is distinct from excluded.fact_hash
$fn$;
revoke all on function portal_private.risk_monitor_refresh_epoch_v5(text,uuid) from public,anon,authenticated,service_role;
insert into portal_private.risk_monitor_review_epochs_v5(kind,card_id,fact_hash)
select kind,card_id,fact_hash from portal_private.risk_monitor_review_facts_v5();

-- Preserve existing worker signature; epoch refresh occurs after its complete
-- transaction data (including findings and optional reasons) is recorded.
alter function portal_private.risk_monitor_record_v1(text,uuid,text,timestamptz,jsonb,jsonb) rename to risk_monitor_record_core_v5;
revoke all on function portal_private.risk_monitor_record_core_v5(text,uuid,text,timestamptz,jsonb,jsonb) from public,anon,authenticated,service_role;
create function portal_private.risk_monitor_record_v1(p_kind text,p_card_id uuid,p_identity_hash text,p_checked_at timestamptz,p_checks jsonb,p_findings jsonb)
returns jsonb language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $fn$
declare receipt jsonb;
begin
 receipt:=portal_private.risk_monitor_record_core_v5(p_kind,p_card_id,p_identity_hash,p_checked_at,p_checks,p_findings);
 perform portal_private.risk_monitor_refresh_epoch_v5(p_kind,p_card_id);
 return receipt;
end $fn$;
revoke all on function portal_private.risk_monitor_record_v1(text,uuid,text,timestamptz,jsonb,jsonb) from public,anon,authenticated;
grant execute on function portal_private.risk_monitor_record_v1(text,uuid,text,timestamptz,jsonb,jsonb) to service_role;
create function portal_private.risk_monitor_record_v5(p_kind text,p_card_id uuid,p_identity_hash text,p_checked_at timestamptz,p_checks jsonb,p_findings jsonb,p_reasons jsonb)
returns jsonb language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $fn$
declare category text; reason text; s text; receipt jsonb;
begin
 if p_reasons is null or jsonb_typeof(p_reasons)<>'object' or not(p_reasons ?& array['ENFORCEMENT','DEFENDANT_CASE']) or (select count(*) from jsonb_object_keys(p_reasons))<>2 then raise exception 'INVALID_RISK_REASON_CODES';end if;
 foreach category in array array['ENFORCEMENT','DEFENDANT_CASE'] loop
  reason:=p_reasons->>category;s:=p_checks#>>array[category,'status'];
  if jsonb_typeof(p_reasons->category)<>'string' or not coalesce(case s
    when 'UNAVAILABLE' then reason in ('OFFICIAL_SOURCE_UNAVAILABLE','CONFLICTING_OPEN_SIGNALS','SEARCH_FAILED')
    when 'UNSUPPORTED' then reason='UNSUPPORTED_JURISDICTION'
    when 'IDENTITY_NOT_CONFIRMED' then reason='IDENTITY_UNCERTAIN'
    when 'NOT_AUTHORIZED' then reason='ACCESS_REQUIRED'
    when 'NOT_CHECKED' then reason='NOT_RUN'
    when 'SCREENED_NO_SIGNAL' then reason='OPEN_SEARCH_NO_SIGNAL'
    when 'CONFIRMED_ACTIVE' then reason='EXACT_OFFICIAL_MATCH'
    when 'CONFIRMED_NEGATIVE' then reason='OFFICIAL_EXACT_NEGATIVE' else false end,false) then raise exception 'INVALID_RISK_REASON_CODE';end if;
 end loop;
 receipt:=portal_private.risk_monitor_record_core_v5(p_kind,p_card_id,p_identity_hash,p_checked_at,p_checks,p_findings);
 insert into portal_private.risk_monitor_reasons_v5(kind,card_id,identity_hash,checked_at,reasons) values(p_kind,p_card_id,p_identity_hash,p_checked_at,p_reasons);
 perform portal_private.risk_monitor_refresh_epoch_v5(p_kind,p_card_id);
 return receipt;
end $fn$;
revoke all on function portal_private.risk_monitor_record_v5(text,uuid,text,timestamptz,jsonb,jsonb,jsonb) from public,anon,authenticated;
grant execute on function portal_private.risk_monitor_record_v5(text,uuid,text,timestamptz,jsonb,jsonb,jsonb) to service_role;


-- Record a reason for an already genuinely observed result, never invent a
-- new checkedAt or change the original checks. Only the exact current worker
-- observation may be tagged, and an existing reason cannot be overwritten.
create function portal_private.risk_monitor_attach_reason_v5(p_kind text,p_card_id uuid,p_identity_hash text,p_checked_at timestamptz,p_reasons jsonb)
returns jsonb language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $fn$
declare category text; reason text; s text; p_checks jsonb; old_reasons jsonb;
begin
 perform pg_advisory_xact_lock(hashtextextended('RISK_MONITOR:'||p_kind||':'||p_card_id::text,0));
 select r.checks into p_checks from portal_private.risk_monitor_results_v1 r join portal_private.risk_monitor_targets_v1() t using(kind,card_id)
 where r.kind=p_kind and r.card_id=p_card_id and r.checked_at=p_checked_at and r.identity_hash=p_identity_hash and t.identity_hash=p_identity_hash;
 if not found then raise exception 'RISK_ACCEPTANCE_CHANGED';end if;
 if p_reasons is null or jsonb_typeof(p_reasons)<>'object' or not(p_reasons ?& array['ENFORCEMENT','DEFENDANT_CASE']) or (select count(*) from jsonb_object_keys(p_reasons))<>2 then raise exception 'INVALID_RISK_REASON_CODES';end if;
 foreach category in array array['ENFORCEMENT','DEFENDANT_CASE'] loop
  reason:=p_reasons->>category;s:=p_checks#>>array[category,'status'];
  if jsonb_typeof(p_reasons->category)<>'string' or not coalesce(case s
    when 'UNAVAILABLE' then reason in ('OFFICIAL_SOURCE_UNAVAILABLE','CONFLICTING_OPEN_SIGNALS','SEARCH_FAILED')
    when 'UNSUPPORTED' then reason='UNSUPPORTED_JURISDICTION'
    when 'IDENTITY_NOT_CONFIRMED' then reason='IDENTITY_UNCERTAIN'
    when 'NOT_AUTHORIZED' then reason='ACCESS_REQUIRED'
    when 'NOT_CHECKED' then reason='NOT_RUN'
    when 'SCREENED_NO_SIGNAL' then reason='OPEN_SEARCH_NO_SIGNAL'
    when 'CONFIRMED_ACTIVE' then reason='EXACT_OFFICIAL_MATCH'
    when 'CONFIRMED_NEGATIVE' then reason='OFFICIAL_EXACT_NEGATIVE' else false end,false) then raise exception 'INVALID_RISK_REASON_CODE';end if;
 end loop;
 select reasons into old_reasons from portal_private.risk_monitor_reasons_v5 where kind=p_kind and card_id=p_card_id and identity_hash=p_identity_hash and checked_at=p_checked_at;
 if found and old_reasons is distinct from p_reasons then raise exception 'RISK_REASON_ALREADY_SET';end if;
 insert into portal_private.risk_monitor_reasons_v5(kind,card_id,identity_hash,checked_at,reasons,record_source) values(p_kind,p_card_id,p_identity_hash,p_checked_at,p_reasons,'EXACT_OBSERVATION_TAG') on conflict do nothing;
 perform portal_private.risk_monitor_refresh_epoch_v5(p_kind,p_card_id);
 return jsonb_build_object('ok',true,'checkedAt',p_checked_at);
end $fn$;
revoke all on function portal_private.risk_monitor_attach_reason_v5(text,uuid,text,timestamptz,jsonb) from public,anon,authenticated;
grant execute on function portal_private.risk_monitor_attach_reason_v5(text,uuid,text,timestamptz,jsonb) to service_role;
create trigger risk_monitor_reason_signal_v5 after insert on portal_private.risk_monitor_reasons_v5 for each row execute function portal_private.rona_admin_operations_touch_v1('REGISTRY');

-- Invalidate without changing any identity or commercial record. A restored
-- historical identity must be freshly reviewed, not reuse its old acceptance.
create function portal_private.risk_monitor_invalidate_identity_v5() returns trigger
language plpgsql security definer set search_path=pg_catalog,portal_private as $fn$
begin
 if tg_table_name='clients' then update portal_private.risk_monitor_review_epochs_v5 set fact_hash=null,epoch=gen_random_uuid() where kind='client' and card_id=old.id;
 elsif tg_table_name='agent_card_profiles_v1' then update portal_private.risk_monitor_review_epochs_v5 set fact_hash=null,epoch=gen_random_uuid() where kind='agent' and card_id=old.id;
 elsif tg_table_name='agent_persons' then update portal_private.risk_monitor_review_epochs_v5 set fact_hash=null,epoch=gen_random_uuid() where kind='agent' and card_id in(select id from portal_private.agent_card_profiles_v1 where agent_person_key=old.id);
 elsif tg_table_name='agent_legal_entities' then update portal_private.risk_monitor_review_epochs_v5 set fact_hash=null,epoch=gen_random_uuid() where kind='agent' and card_id in(select id from portal_private.agent_card_profiles_v1 where agent_legal_entity_key=old.id);end if;
 return new;
end $fn$;
revoke all on function portal_private.risk_monitor_invalidate_identity_v5() from public,anon,authenticated,service_role;
create trigger risk_review_client_identity_v5 after update of legal_name,registration_country,tax_identifier,registration_identifier,lifecycle_state,authority_state on portal_private.clients
for each row when ((old.legal_name,old.registration_country,old.tax_identifier,old.registration_identifier,old.lifecycle_state,old.authority_state) is distinct from (new.legal_name,new.registration_country,new.tax_identifier,new.registration_identifier,new.lifecycle_state,new.authority_state)) execute function portal_private.risk_monitor_invalidate_identity_v5();
create trigger risk_review_agent_card_identity_v5 after update of agent_kind,country,agent_person_key,agent_legal_entity_key on portal_private.agent_card_profiles_v1
for each row when ((old.agent_kind,old.country,old.agent_person_key,old.agent_legal_entity_key) is distinct from (new.agent_kind,new.country,new.agent_person_key,new.agent_legal_entity_key)) execute function portal_private.risk_monitor_invalidate_identity_v5();
create trigger risk_review_agent_person_identity_v5 after update of full_name,lifecycle_state,authority_state on portal_private.agent_persons
for each row when ((old.full_name,old.lifecycle_state,old.authority_state) is distinct from (new.full_name,new.lifecycle_state,new.authority_state)) execute function portal_private.risk_monitor_invalidate_identity_v5();
create trigger risk_review_agent_legal_identity_v5 after update of legal_name,tax_identifier,registration_identifier,lifecycle_state,authority_state on portal_private.agent_legal_entities
for each row when ((old.legal_name,old.tax_identifier,old.registration_identifier,old.lifecycle_state,old.authority_state) is distinct from (new.legal_name,new.tax_identifier,new.registration_identifier,new.lifecycle_state,new.authority_state)) execute function portal_private.risk_monitor_invalidate_identity_v5();

create function portal_private.risk_monitor_review_items_v5()
returns table(kind text,card_id uuid,display_id text,identity_hash text,status text,checked_at timestamptz,issue_fingerprint text,issue_snapshot jsonb,acceptance jsonb,suspension jsonb,resume_fingerprint text)
language sql stable security definer set search_path=pg_catalog,portal_private as $fn$
 with items as(
 select f.*,case when f.fact_hash is not null and f.fact_hash=e.fact_hash then encode(sha256(convert_to(jsonb_build_array(f.fact_hash,e.epoch)::text,'UTF8')),'hex') end fp,
 s.event_id,s.decision,s.decided_at
 from portal_private.risk_monitor_review_facts_v5() f left join portal_private.risk_monitor_review_epochs_v5 e using(kind,card_id)
 left join lateral(select event_id,decision,decided_at from portal_private.risk_monitor_suspension_events_v5 d where d.kind=f.kind and d.card_id=f.card_id order by decided_at desc,event_id desc limit 1) s on true
 )
 select f.kind,f.card_id,f.display_id,f.identity_hash,f.status,f.checked_at,f.fp,f.issue_snapshot,
 case when a.issue_fingerprint is not null and f.decision is distinct from 'SUSPENDED' then jsonb_build_object('acceptedAt',a.accepted_at,'issueFingerprint',a.issue_fingerprint) end,
 case when f.decision='SUSPENDED' then jsonb_build_object('state','SUSPENDED','decidedAt',f.decided_at) end,
 case when f.decision='SUSPENDED' and f.status='CLEAR' and (f.issue_snapshot->>'fresh')::boolean then encode(sha256(convert_to(jsonb_build_array(f.identity_hash,f.event_id,f.issue_snapshot)::text,'UTF8')),'hex') end
 from items f left join portal_private.risk_monitor_acceptances_v5 a on (a.kind,a.card_id,a.identity_hash,a.issue_fingerprint)=(f.kind,f.card_id,f.identity_hash,f.fp)
$fn$;
revoke all on function portal_private.risk_monitor_review_items_v5() from public,anon,authenticated,service_role;

create function portal_private.risk_monitor_projection_v5()
returns jsonb language sql stable security definer set search_path=pg_catalog,portal_private as $fn$
 with base as(select portal_private.risk_monitor_projection_v1() j), items as(
 select coalesce(jsonb_agg(b.item||jsonb_build_object('review',r.issue_snapshot,'issueFingerprint',r.issue_fingerprint,'acceptance',r.acceptance,'suspension',r.suspension,'resumeFingerprint',r.resume_fingerprint)
 order by r.kind,r.display_id),'[]'::jsonb) i
 from base cross join lateral jsonb_array_elements(j->'items') b(item)
 join portal_private.risk_monitor_review_items_v5() r on r.kind=b.item->>'kind' and r.display_id=b.item->>'id'
 ) select (j-'items')||jsonb_build_object('items',i) from base,items
$fn$;
revoke all on function portal_private.risk_monitor_projection_v5() from public,anon,authenticated;
grant execute on function portal_private.risk_monitor_projection_v5() to service_role;

-- No client-supplied actor/time, no acceptance by bot, no future acceptance:
-- one exact observed issue; repeat request is idempotent and audit is retained.
create function portal_private.risk_monitor_owner_v5(p_actor_portal_user_id uuid,p_actor_auth_user_id uuid,p_actor_session_id uuid)
returns boolean language sql stable security definer set search_path=pg_catalog,portal_private as $fn$
 select exists(select 1 from portal_private.resolve_portal_auth(p_actor_auth_user_id,p_actor_session_id::text) a
 join auth.sessions s on s.id=p_actor_session_id and s.user_id=p_actor_auth_user_id
 join auth.users u on u.id=p_actor_auth_user_id
 where a.portal_user_id=p_actor_portal_user_id and a.session_allowed and 'ADMIN'=any(a.roles::text[]) and (s.not_after is null or s.not_after>now())
 and lower(u.email)='office_kg@ronaoil.com' and u.raw_app_meta_data->>'portal_identity'='OWNER_ADMIN')
$fn$;
revoke all on function portal_private.risk_monitor_owner_v5(uuid,uuid,uuid) from public,anon,authenticated,service_role;
create function portal_private.risk_monitor_accept_v5(p_kind text,p_display_id text,p_issue_fingerprint text,p_actor_portal_user_id uuid,p_actor_auth_user_id uuid,p_actor_session_id uuid)
returns jsonb language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $fn$
declare t record; current_issue record; accepted timestamptz;
begin
 if p_kind not in ('client','agent') or p_display_id is null or length(p_display_id)>200 or p_issue_fingerprint is null or p_issue_fingerprint !~ '^[0-9a-f]{64}$' then raise exception 'INVALID_RISK_ACCEPTANCE';end if;
 if not portal_private.risk_monitor_owner_v5(p_actor_portal_user_id,p_actor_auth_user_id,p_actor_session_id) then raise exception 'OWNER_REQUIRED';end if;
 select * into t from portal_private.risk_monitor_targets_v1() x where x.kind=p_kind and x.display_id=p_display_id;
 if not found then raise exception 'RISK_ACCEPTANCE_CHANGED';end if;
 perform pg_advisory_xact_lock(hashtextextended('RISK_MONITOR:'||p_kind||':'||t.card_id::text,0));
 select * into current_issue from portal_private.risk_monitor_review_items_v5() x where x.kind=p_kind and x.card_id=t.card_id;
 if not found or current_issue.status not in ('INCOMPLETE','RISK') or current_issue.suspension is not null or current_issue.identity_hash<>t.identity_hash or current_issue.issue_fingerprint is distinct from p_issue_fingerprint then raise exception 'RISK_ACCEPTANCE_CHANGED';end if;
 insert into portal_private.risk_monitor_acceptances_v5(kind,card_id,identity_hash,issue_fingerprint,actor_portal_user_id,actor_auth_user_id,actor_session_id,checked_at,issue_snapshot)
 values(p_kind,t.card_id,t.identity_hash,p_issue_fingerprint,p_actor_portal_user_id,p_actor_auth_user_id,p_actor_session_id,current_issue.checked_at,current_issue.issue_snapshot) on conflict do nothing;
 select accepted_at into accepted from portal_private.risk_monitor_acceptances_v5 where kind=p_kind and card_id=t.card_id and identity_hash=t.identity_hash and issue_fingerprint=p_issue_fingerprint;
 return jsonb_build_object('ok',true,'acceptedAt',accepted,'issueFingerprint',p_issue_fingerprint);
end $fn$;
revoke all on function portal_private.risk_monitor_accept_v5(text,text,text,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function portal_private.risk_monitor_accept_v5(text,text,text,uuid,uuid,uuid) to service_role;
create trigger risk_monitor_acceptance_signal_v5 after insert on portal_private.risk_monitor_acceptances_v5 for each row execute function portal_private.rona_admin_operations_touch_v1('REGISTRY');
create function portal_private.risk_monitor_suspend_v5(p_kind text,p_display_id text,p_fingerprint text,p_decision text,p_actor_portal_user_id uuid,p_actor_auth_user_id uuid,p_actor_session_id uuid)
returns jsonb language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $fn$
declare t record; current_issue record; prior record; decided timestamptz;
begin
 if p_kind not in ('client','agent') or p_decision not in ('SUSPENDED','RESUMED') or p_display_id is null or length(p_display_id)>200 or p_fingerprint is null or p_fingerprint!~'^[0-9a-f]{64}$' then raise exception 'INVALID_RISK_ACCEPTANCE';end if;
 if not portal_private.risk_monitor_owner_v5(p_actor_portal_user_id,p_actor_auth_user_id,p_actor_session_id) then raise exception 'OWNER_REQUIRED';end if;
 select * into t from portal_private.risk_monitor_targets_v1() x where x.kind=p_kind and x.display_id=p_display_id;
 if not found then raise exception 'RISK_ACCEPTANCE_CHANGED';end if;
 perform pg_advisory_xact_lock(hashtextextended('RISK_MONITOR:'||p_kind||':'||t.card_id::text,0));
 if p_kind='client' then perform pg_advisory_xact_lock(hashtextextended('RONA_CLIENT_RISK_SUSPENSION:'||t.card_id::text,0));end if;
 select * into current_issue from portal_private.risk_monitor_review_items_v5() x where x.kind=p_kind and x.card_id=t.card_id;
 if not found or current_issue.identity_hash<>t.identity_hash then raise exception 'RISK_ACCEPTANCE_CHANGED';end if;
 select * into prior from portal_private.risk_monitor_suspension_events_v5 where kind=p_kind and card_id=t.card_id order by decided_at desc,event_id desc limit 1;
 if found and prior.decision=p_decision and prior.issue_fingerprint=p_fingerprint then return jsonb_build_object('ok',true,'decision',prior.decision,'decidedAt',prior.decided_at);end if;
 if p_decision='SUSPENDED' and (current_issue.suspension is not null or current_issue.status not in ('INCOMPLETE','RISK') or current_issue.issue_fingerprint is distinct from p_fingerprint) then raise exception 'RISK_ACCEPTANCE_CHANGED';end if;
 if p_decision='RESUMED' and (current_issue.suspension is null or current_issue.status<>'CLEAR' or current_issue.resume_fingerprint is distinct from p_fingerprint) then raise exception 'RISK_ACCEPTANCE_CHANGED';end if;
 insert into portal_private.risk_monitor_suspension_events_v5(kind,card_id,identity_hash,decision,issue_fingerprint,actor_portal_user_id,actor_auth_user_id,actor_session_id,checked_at,issue_snapshot)
 values(p_kind,t.card_id,t.identity_hash,p_decision,p_fingerprint,p_actor_portal_user_id,p_actor_auth_user_id,p_actor_session_id,current_issue.checked_at,current_issue.issue_snapshot) returning decided_at into decided;
 return jsonb_build_object('ok',true,'decision',p_decision,'decidedAt',decided);
end $fn$;
revoke all on function portal_private.risk_monitor_suspend_v5(text,text,text,text,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function portal_private.risk_monitor_suspend_v5(text,text,text,text,uuid,uuid,uuid) to service_role;
create trigger risk_monitor_suspension_signal_v5 after insert on portal_private.risk_monitor_suspension_events_v5 for each row execute function portal_private.rona_admin_operations_touch_v1('REGISTRY');
-- Read-only dedicated authority for new-company application/deal gates.
create function portal_private.risk_monitor_company_suspended_v1(p_client_id uuid)
returns boolean language sql stable security definer set search_path=pg_catalog,portal_private as $fn$
 select coalesce((select decision='SUSPENDED' from portal_private.risk_monitor_suspension_events_v5 where kind='client' and card_id=p_client_id order by decided_at desc,event_id desc limit 1),false)
$fn$;
revoke all on function portal_private.risk_monitor_company_suspended_v1(uuid) from public,anon,authenticated;
grant execute on function portal_private.risk_monitor_company_suspended_v1(uuid) to service_role;
commit;
