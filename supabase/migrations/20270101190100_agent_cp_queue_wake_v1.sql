begin;
-- One generic non-authoritative queue signal per newly accepted CP job.
-- The UUID is generated inside the database and is not the caller's requestId.
-- No recipient, party/price, document bytes or external payload in this table.
create table portal_private.agent_cp_wake_signals_v1(
 request_id uuid primary key default gen_random_uuid(),
 job_key text not null unique references portal_private.agent_cp_jobs_v1(job_key) on delete cascade,
 state text not null default 'QUEUED' check(state in ('QUEUED','CLAIMED','SENT','FAILED','SKIPPED')),
 created_at timestamptz not null default now(),dispatched_at timestamptz,claimed_at timestamptz,finished_at timestamptz
);
alter table portal_private.agent_cp_wake_signals_v1 enable row level security;
revoke all on portal_private.agent_cp_wake_signals_v1 from public,anon,authenticated,service_role;
comment on table portal_private.agent_cp_wake_signals_v1 is 'One opaque wake UUID per accepted CP job; no business content or recipient.';
-- This is only an intake notification, never a CP worker lease or issue
-- authorization. Match the existing authoritative validity/cooperation/policy
-- conditions without changing the existing worker or requiring source terms
-- to be ready (the worker must discover and report an unresolved hold).
create function portal_private.agent_cp_wake_live_v1(p_job text) returns boolean
language sql stable security invoker set search_path=pg_catalog,portal_private as $$
 select exists(
  select 1 from portal_private.agent_cp_jobs_v1 j
  join portal_private.formula_price_publications_v1 pub on pub.publication_revision=j.publication_revision
  join portal_private.agent_cp_policy_v1 p on p.policy_id=j.policy_id
  where j.job_key=p_job and j.state='PENDING' and j.valid_until>=(now() at time zone 'Asia/Bishkek')::date
  and j.publication_revision=(select max(publication_revision) from portal_private.formula_price_publications_v1)
  and pub.fingerprint=j.source_fingerprint and 'AGENT'=any(pub.audience)
  and portal_private.agent_cp_job_cooperation_v1(j.job_key)
  and p.active and portal_private.agent_cp_policy_valid_v1(p.policy,p.standard_version)
 )
$$;
revoke all on function portal_private.agent_cp_wake_live_v1(text) from public,anon,authenticated,service_role;
create function portal_private.agent_cp_wake_offer_v1() returns trigger
language plpgsql security invoker set search_path=pg_catalog,portal_private,private as $$
begin
 if new.state='PENDING' and new.valid_until>=(now() at time zone 'Asia/Bishkek')::date
 and exists(select 1 from private.document_ai_wake_config_v1 c where c.singleton and c.enabled) then
  insert into portal_private.agent_cp_wake_signals_v1(job_key) values(new.job_key) on conflict(job_key) do nothing;
 end if;
 return new;
exception when others then return new; -- intake and periodic discovery must survive wake failure
end $$;
revoke all on function portal_private.agent_cp_wake_offer_v1() from public,anon,authenticated,service_role;
create trigger agent_cp_wake_offer_v1 after insert on portal_private.agent_cp_jobs_v1
 for each row when(new.state='PENDING') execute function portal_private.agent_cp_wake_offer_v1();
-- Edge calls this only after the actual authorized request transaction
-- returns ACCEPTED. Replay is harmless: prepare/claim enforce one dispatch.
create function portal_private.agent_cp_wake_id_v1(p_job text) returns uuid
language sql stable security invoker set search_path=pg_catalog,portal_private as $$
 select s.request_id from portal_private.agent_cp_wake_signals_v1 s
 where s.job_key=p_job and s.state='QUEUED' and s.dispatched_at is null
 and portal_private.agent_cp_wake_live_v1(s.job_key)
$$;
revoke all on function portal_private.agent_cp_wake_id_v1(text) from public,anon,authenticated,service_role;

-- Resolve every actual source UUID, including a CP signal's independent ID.
-- An ambiguous UUID cannot select, claim or finish any source.
create or replace function portal_private.document_ai_wake_source_v2(p_id uuid) returns text
language sql stable security invoker set search_path=pg_catalog,portal_private as $$
 select case when d::int+e::int+c::int<>1 then null when d then 'DOCUMENT' when e then 'EXTERNAL' else 'AGENT_CP' end
 from (select exists(select 1 from portal_private.document_ai_requests_v1 where id=p_id) d,
 exists(select 1 from portal_private.client_external_check_requests_v1 where id=p_id) e,
 exists(select 1 from portal_private.agent_cp_wake_signals_v1 where request_id=p_id) c) x
$$;
revoke all on function portal_private.document_ai_wake_source_v2(uuid) from public,anon,authenticated,service_role;
-- Same RPC signatures and existing bridge. The source is never transmitted.
create or replace function portal_private.document_ai_wake_prepare_v1(p_id uuid) returns boolean
language plpgsql security invoker set search_path=pg_catalog,portal_private,private as $$
declare matched boolean;source text;
begin
 if p_id is null then return false;end if;
 perform pg_advisory_xact_lock(hashtextextended('RONA_QUEUE_WAKE:'||p_id::text,0));
 source:=portal_private.document_ai_wake_source_v2(p_id);
 if not exists(select 1 from private.document_ai_wake_config_v1 c where c.singleton and c.enabled) then return false;end if;
 if source='DOCUMENT' then
  update portal_private.document_ai_wake_signals_v1 s set dispatched_at=now() where s.request_id=p_id and s.state='QUEUED' and s.dispatched_at is null and exists(select 1 from portal_private.document_ai_requests_v1 r where r.id=p_id and r.status='PENDING' and r.expires_at>now()) returning true into matched;
 elsif source='EXTERNAL' then
  update portal_private.client_external_check_wake_signals_v1 s set dispatched_at=now() where s.request_id=p_id and s.state='QUEUED' and s.dispatched_at is null and exists(select 1 from portal_private.client_external_check_requests_v1 r where r.id=p_id and r.status='PENDING' and r.expires_at>now()) returning true into matched;
 elsif source='AGENT_CP' then
  update portal_private.agent_cp_wake_signals_v1 s set dispatched_at=now() where s.request_id=p_id and s.state='QUEUED' and s.dispatched_at is null and portal_private.agent_cp_wake_live_v1(s.job_key) returning true into matched;
 end if;
 return coalesce(matched,false);
end $$;
create or replace function portal_private.document_ai_wake_claim_v1(p_id uuid) returns table(recipient text)
language plpgsql security invoker set search_path=pg_catalog,portal_private,private as $$
declare v_recipient text;matched boolean;source text;
begin
 if p_id is null then return;end if;
 perform pg_advisory_xact_lock(hashtextextended('RONA_QUEUE_WAKE:'||p_id::text,0));
 source:=portal_private.document_ai_wake_source_v2(p_id);
 select c.recipient into v_recipient from private.document_ai_wake_config_v1 c where c.singleton and c.enabled;
 if v_recipient is null then return;end if;
 if source='DOCUMENT' then
  update portal_private.document_ai_wake_signals_v1 s set state='CLAIMED',claimed_at=now() where s.request_id=p_id and s.state='QUEUED' and s.dispatched_at is not null and exists(select 1 from portal_private.document_ai_requests_v1 r where r.id=p_id and r.status='PENDING' and r.expires_at>now()) returning true into matched;
 elsif source='EXTERNAL' then
  update portal_private.client_external_check_wake_signals_v1 s set state='CLAIMED',claimed_at=now() where s.request_id=p_id and s.state='QUEUED' and s.dispatched_at is not null and exists(select 1 from portal_private.client_external_check_requests_v1 r where r.id=p_id and r.status='PENDING' and r.expires_at>now()) returning true into matched;
 elsif source='AGENT_CP' then
  update portal_private.agent_cp_wake_signals_v1 s set state='CLAIMED',claimed_at=now() where s.request_id=p_id and s.state='QUEUED' and s.dispatched_at is not null and portal_private.agent_cp_wake_live_v1(s.job_key) returning true into matched;
 end if;
 if matched then return query select v_recipient;end if;
end $$;
create or replace function portal_private.document_ai_wake_finish_v1(p_id uuid,p_ok boolean) returns boolean
language plpgsql security invoker set search_path=pg_catalog,portal_private as $$
declare matched boolean;source text;
begin
 if p_id is null then return false;end if;
 perform pg_advisory_xact_lock(hashtextextended('RONA_QUEUE_WAKE:'||p_id::text,0));
 source:=portal_private.document_ai_wake_source_v2(p_id);
 if source='DOCUMENT' then
  update portal_private.document_ai_wake_signals_v1 s set state=case when p_ok then 'SENT' else 'FAILED' end,finished_at=now() where s.request_id=p_id and s.state='CLAIMED' returning true into matched;
 elsif source='EXTERNAL' then
  update portal_private.client_external_check_wake_signals_v1 s set state=case when p_ok then 'SENT' else 'FAILED' end,finished_at=now() where s.request_id=p_id and s.state='CLAIMED' returning true into matched;
 elsif source='AGENT_CP' then
  update portal_private.agent_cp_wake_signals_v1 s set state=case when p_ok then 'SENT' else 'FAILED' end,finished_at=now() where s.request_id=p_id and s.state='CLAIMED' returning true into matched;
 end if;
 return coalesce(matched,false);
end $$;
create or replace function portal_private.document_ai_wake_dispatch_failed_v1(p_id uuid) returns boolean
language plpgsql security invoker set search_path=pg_catalog,portal_private as $$
declare matched boolean;source text;
begin
 if p_id is null then return false;end if;
 perform pg_advisory_xact_lock(hashtextextended('RONA_QUEUE_WAKE:'||p_id::text,0));
 source:=portal_private.document_ai_wake_source_v2(p_id);
 if source='DOCUMENT' then
  update portal_private.document_ai_wake_signals_v1 s set state='FAILED',finished_at=now() where s.request_id=p_id and s.state='QUEUED' and s.dispatched_at is not null returning true into matched;
 elsif source='EXTERNAL' then
  update portal_private.client_external_check_wake_signals_v1 s set state='FAILED',finished_at=now() where s.request_id=p_id and s.state='QUEUED' and s.dispatched_at is not null returning true into matched;
 elsif source='AGENT_CP' then
  update portal_private.agent_cp_wake_signals_v1 s set state='FAILED',finished_at=now() where s.request_id=p_id and s.state='QUEUED' and s.dispatched_at is not null returning true into matched;
 end if;
 return coalesce(matched,false);
end $$;
revoke all on function portal_private.document_ai_wake_prepare_v1(uuid),portal_private.document_ai_wake_claim_v1(uuid),portal_private.document_ai_wake_finish_v1(uuid,boolean),portal_private.document_ai_wake_dispatch_failed_v1(uuid) from public,anon,authenticated;
commit;
