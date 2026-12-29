-- Event signal only; no document bytes, field values, or recipient in public source.
-- The recipient is installed separately by the owner in the private config.
begin;
create table private.document_ai_wake_config_v1 (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 recipient text,
 check(not enabled or (recipient is not null and length(recipient)<=254 and recipient ~ '^[A-Za-z0-9._%+!-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'))
);
insert into private.document_ai_wake_config_v1(singleton,enabled,recipient) values(true,false,null);
alter table private.document_ai_wake_config_v1 enable row level security;
revoke all on private.document_ai_wake_config_v1 from public,anon,authenticated;
create table portal_private.document_ai_wake_signals_v1 (
 request_id uuid primary key references portal_private.document_ai_requests_v1(id) on delete cascade,
 state text not null default 'QUEUED' check(state in ('QUEUED','CLAIMED','SENT','FAILED','SKIPPED')),
 created_at timestamptz not null default now(),
 dispatched_at timestamptz,
 claimed_at timestamptz,
 finished_at timestamptz
);
alter table portal_private.document_ai_wake_signals_v1 enable row level security;
revoke all on portal_private.document_ai_wake_signals_v1 from public,anon,authenticated;
comment on table portal_private.document_ai_wake_signals_v1 is 'Ephemeral one-time wake signals; cascade-purged with original request TTL. Never stores file contents or recipient.';

-- The transaction queues a signal exactly once, but a signal failure never
-- prevents the actual document from reaching its ordinary PENDING queue.
create function portal_private.document_ai_wake_offer_v1() returns trigger
 language plpgsql security invoker set search_path=pg_catalog,portal_private,private as $$
begin
 if old.status='UPLOADING' and new.status='PENDING' and new.expires_at>now() and
  exists(select 1 from private.document_ai_wake_config_v1 c where c.singleton and c.enabled)
 then
  insert into portal_private.document_ai_wake_signals_v1(request_id) values(new.id)
  on conflict(request_id) do nothing;
 end if;
 return new;
exception when others then
 -- It is a non-authoritative wake hint. The ten-minute worker fallback remains.
 return new;
end $$;
create trigger document_ai_wake_offer_v1 after update of status on portal_private.document_ai_requests_v1
 for each row when(old.status='UPLOADING' and new.status='PENDING')
 execute function portal_private.document_ai_wake_offer_v1();

-- Edge dispatch may be attempted only once, after the source transaction
-- committed. No pg_net request or token is ever stored in the network queue.
create function portal_private.document_ai_wake_prepare_v1(p_id uuid) returns boolean
 language plpgsql security invoker set search_path=pg_catalog,portal_private,private as $$
declare matched boolean;
begin
 update portal_private.document_ai_wake_signals_v1 s set dispatched_at=now()
 where s.request_id=p_id and s.state='QUEUED' and s.dispatched_at is null
 and exists(select 1 from private.document_ai_wake_config_v1 c where c.singleton and c.enabled)
 and exists(select 1 from portal_private.document_ai_requests_v1 r where r.id=p_id and r.status='PENDING' and r.expires_at>now())
 returning true into matched;
 return coalesce(matched,false);
end $$;
-- Claim particular internal signal, NOT the business/document request.
-- Recipient is server-only and returned exclusively to the mail bridge.
create function portal_private.document_ai_wake_claim_v1(p_id uuid)
 returns table(recipient text) language plpgsql security invoker
 set search_path=pg_catalog,portal_private,private as $$
declare v_recipient text; matched boolean;
begin
 select c.recipient into v_recipient from private.document_ai_wake_config_v1 c where c.singleton and c.enabled;
 if v_recipient is null then return; end if;
 update portal_private.document_ai_wake_signals_v1 s set state='CLAIMED',claimed_at=now()
 where s.request_id=p_id and s.state='QUEUED' and s.dispatched_at is not null
 and exists(select 1 from portal_private.document_ai_requests_v1 r where r.id=p_id and r.status='PENDING' and r.expires_at>now())
 returning true into matched;
 if matched then return query select v_recipient; end if;
end $$;
-- A failure after the SMTP transaction might be ambiguous; never resend.
create function portal_private.document_ai_wake_finish_v1(p_id uuid,p_ok boolean) returns boolean
 language plpgsql security invoker set search_path=pg_catalog,portal_private as $$
declare matched boolean;
begin
 update portal_private.document_ai_wake_signals_v1 s
 set state=case when p_ok then 'SENT' else 'FAILED' end,finished_at=now()
 where s.request_id=p_id and s.state='CLAIMED'
 returning true into matched;
 return coalesce(matched,false);
end $$;
-- Dispatch failure can settle only an unclaimed signal. An in-flight SMTP
-- action remains one-time; neither a retry nor another recipient is allowed.
create function portal_private.document_ai_wake_dispatch_failed_v1(p_id uuid) returns boolean
 language plpgsql security invoker set search_path=pg_catalog,portal_private as $$
declare matched boolean;
begin
 update portal_private.document_ai_wake_signals_v1 s set state='FAILED',finished_at=now()
 where s.request_id=p_id and s.state='QUEUED' and s.dispatched_at is not null
 returning true into matched;
 return coalesce(matched,false);
end $$;
revoke all on function portal_private.document_ai_wake_offer_v1(), portal_private.document_ai_wake_prepare_v1(uuid), portal_private.document_ai_wake_claim_v1(uuid), portal_private.document_ai_wake_finish_v1(uuid,boolean),portal_private.document_ai_wake_dispatch_failed_v1(uuid) from public,anon,authenticated;
commit;
