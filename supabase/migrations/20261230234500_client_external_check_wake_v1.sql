begin;
-- One generic queue wake per accepted external check; no business data or
-- recipient on the signal, no new outbound transport or access privileges.
create table portal_private.client_external_check_wake_signals_v1(
 request_id uuid primary key references portal_private.client_external_check_requests_v1(id) on delete cascade,
 state text not null default 'QUEUED' check(state in ('QUEUED','CLAIMED','SENT','FAILED','SKIPPED')),
 created_at timestamptz not null default now(),dispatched_at timestamptz,claimed_at timestamptz,finished_at timestamptz
);
alter table portal_private.client_external_check_wake_signals_v1 enable row level security;
revoke all on portal_private.client_external_check_wake_signals_v1 from public,anon,authenticated,service_role;
comment on table portal_private.client_external_check_wake_signals_v1 is 'Ephemeral one-time queue wake; no registration identity or recipient; cascade with original request.';
create function portal_private.client_external_check_wake_offer_v1() returns trigger
language plpgsql security invoker set search_path=pg_catalog,portal_private,private as $$
begin
 if new.status='PENDING' and new.expires_at>now() and exists(select 1 from private.document_ai_wake_config_v1 c where c.singleton and c.enabled) then
  insert into portal_private.client_external_check_wake_signals_v1(request_id) values(new.id) on conflict(request_id) do nothing;
 end if;
 return new;
exception when others then return new; -- existing periodic fallback remains
end $$;
revoke all on function portal_private.client_external_check_wake_offer_v1() from public,anon,authenticated,service_role;
create trigger client_external_check_wake_offer_v1 after insert on portal_private.client_external_check_requests_v1 for each row when(new.status='PENDING') execute function portal_private.client_external_check_wake_offer_v1();
-- Resolve across both original source queues (even where one lacks a signal).
-- An ambiguous UUID or signal/source mismatch cannot dispatch or complete.
create function portal_private.document_ai_wake_source_v2(p_id uuid) returns text
language sql stable security invoker set search_path=pg_catalog,portal_private as $$
 select case when d and not e then 'DOCUMENT' when e and not d then 'EXTERNAL' else null end
 from (select exists(select 1 from portal_private.document_ai_requests_v1 where id=p_id) d,
 exists(select 1 from portal_private.client_external_check_requests_v1 where id=p_id) e) x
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
 end if;
 return coalesce(matched,false);
end $$;
revoke all on function portal_private.document_ai_wake_prepare_v1(uuid),portal_private.document_ai_wake_claim_v1(uuid),portal_private.document_ai_wake_finish_v1(uuid,boolean),portal_private.document_ai_wake_dispatch_failed_v1(uuid) from public,anon,authenticated;
commit;
