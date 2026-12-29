-- Private temporary intake for user-initiated AI document recognition only.
-- Neither ingestion nor AI output creates, activates or modifies a counterparty.
begin;
create table portal_private.document_ai_requests_v1 (
 id uuid primary key default gen_random_uuid(),
 requested_by uuid not null,
 kind text not null check(kind in ('client','agent')),
 status text not null default 'UPLOADING' check(status in ('UPLOADING','PENDING','PROCESSING','COMPLETE','FAILED','CANCELLED','EXPIRED')),
 requested_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '60 minutes',
 lease_token uuid,
 lease_until timestamptz,
 attempts integer not null default 0 check(attempts between 0 and 2),
 result jsonb not null default '{}'::jsonb check(jsonb_typeof(result)='object' and octet_length(result::text)<=48000),
 completed_at timestamptz,
 check((status='PROCESSING')=(lease_token is not null and lease_until is not null))
);
create table portal_private.document_ai_files_v1 (
 request_id uuid not null references portal_private.document_ai_requests_v1(id) on delete cascade,
 ordinal integer not null check(ordinal between 0 and 7),
 filename text not null check(char_length(filename) between 1 and 180),
 mime text not null check(mime in ('application/pdf','image/jpeg','image/png','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')),
 bytes integer not null check(bytes between 1 and 26214400),
 sha256 text not null check(sha256 ~ '^[0-9a-f]{64}$'),
 primary key(request_id,ordinal), unique(request_id,filename)
);
create table portal_private.document_ai_chunks_v1 (
 request_id uuid not null,
 ordinal integer not null,
 part integer not null check(part between 0 and 99),
 payload bytea not null check(octet_length(payload) between 1 and 262144),
 primary key(request_id,ordinal,part),
 foreign key(request_id,ordinal) references portal_private.document_ai_files_v1(request_id,ordinal) on delete cascade
);
alter table portal_private.document_ai_requests_v1 enable row level security;
alter table portal_private.document_ai_files_v1 enable row level security;
alter table portal_private.document_ai_chunks_v1 enable row level security;
revoke all on portal_private.document_ai_requests_v1,portal_private.document_ai_files_v1,portal_private.document_ai_chunks_v1 from public,anon,authenticated;
create index document_ai_pending_v1 on portal_private.document_ai_requests_v1(status,requested_at);
create index document_ai_owner_v1 on portal_private.document_ai_requests_v1(requested_by,requested_at);
create function portal_private.document_ai_delete_raw_v1() returns trigger
 language plpgsql security invoker set search_path=pg_catalog,portal_private as $$
begin
 if new.status in ('COMPLETE','FAILED','CANCELLED','EXPIRED') then
  delete from portal_private.document_ai_chunks_v1 where request_id=new.id;
 end if;
 return new;
end $$;
create trigger document_ai_delete_raw_v1 after update of status on portal_private.document_ai_requests_v1 for each row execute function portal_private.document_ai_delete_raw_v1();
create function portal_private.document_ai_cleanup_v1() returns void
 language plpgsql security invoker set search_path=pg_catalog,portal_private as $$
begin
 -- Expired upload/task/result removed completely; raw bytes never survive a
 -- terminal transition. Crashed leases may be retried once before expiry.
 delete from portal_private.document_ai_requests_v1 where expires_at<=now();
 update portal_private.document_ai_requests_v1 set status='FAILED',lease_token=null,lease_until=null,result='{"error":"AI_LEASE_EXPIRED"}',completed_at=now()
  where status='PROCESSING' and lease_until<=now() and attempts>=2;
 update portal_private.document_ai_requests_v1 set status='PENDING',lease_token=null,lease_until=null
  where status='PROCESSING' and lease_until<=now() and attempts<2;
end $$;
create function portal_private.document_ai_claim_v1()
 returns table(id uuid,kind text,lease_token uuid,expires_at timestamptz)
 language plpgsql security invoker set search_path=pg_catalog,portal_private as $$
begin
 perform portal_private.document_ai_cleanup_v1();
 return query with next_request as (
  select r.id from portal_private.document_ai_requests_v1 r
  where r.status='PENDING' and r.expires_at>now() and r.attempts<2
  order by r.requested_at limit 1 for update skip locked
 )
 update portal_private.document_ai_requests_v1 r set status='PROCESSING',attempts=r.attempts+1,lease_token=gen_random_uuid(),lease_until=least(now()+interval '12 minutes',r.expires_at)
 from next_request n where r.id=n.id returning r.id,r.kind,r.lease_token,r.expires_at;
end $$;
create function portal_private.document_ai_manifest_v1(p_id uuid,p_token uuid)
 returns table(ordinal integer,filename text,mime text,bytes integer,sha256 text,parts integer)
 language sql stable security invoker set search_path=pg_catalog,portal_private as $$
 select f.ordinal,f.filename,f.mime,f.bytes,f.sha256,(f.bytes+262143)/262144
 from portal_private.document_ai_files_v1 f join portal_private.document_ai_requests_v1 r on r.id=f.request_id
 where r.id=p_id and r.lease_token=p_token and r.status='PROCESSING' and r.expires_at>now() and r.lease_until>now()
 order by f.ordinal
$$;
create function portal_private.document_ai_chunk_v1(p_id uuid,p_token uuid,p_ordinal integer,p_part integer)
 returns text language sql stable security invoker set search_path=pg_catalog,portal_private as $$
 select encode(c.payload,'base64')
 from portal_private.document_ai_chunks_v1 c join portal_private.document_ai_requests_v1 r on r.id=c.request_id
 where r.id=p_id and r.lease_token=p_token and r.status='PROCESSING' and r.expires_at>now() and r.lease_until>now()
 and c.ordinal=p_ordinal and c.part=p_part
$$;
-- Bounded consecutive chunk batch, using the exact same active lease.
create function portal_private.document_ai_chunk_batch_v1(p_id uuid,p_token uuid,p_ordinal integer,p_first_part integer,p_count integer)
 returns table(b64 text,parts integer)
 language sql stable security invoker set search_path=pg_catalog,portal_private as $$
 select encode(string_agg(c.payload,''::bytea order by c.part),'base64'),count(*)::int
 from portal_private.document_ai_chunks_v1 c join portal_private.document_ai_requests_v1 r on r.id=c.request_id
 where r.id=p_id and r.lease_token=p_token and r.status='PROCESSING' and r.expires_at>now() and r.lease_until>now()
 and p_count between 1 and 4 and p_first_part between 0 and 99
 and c.ordinal=p_ordinal and c.part>=p_first_part and c.part<p_first_part+case when p_count between 1 and 4 then p_count else 0 end
 having count(*)>0
$$;
create function portal_private.document_ai_candidate_valid_v1(p_id uuid,c jsonb,maxlen integer,pdf_only boolean default false)
 returns boolean language plpgsql stable security invoker set search_path=pg_catalog,portal_private as $$
begin
 if c is null or jsonb_typeof(c)<>'object' then return false; end if;
 if exists(select 1 from jsonb_object_keys(c) k(key) where key not in ('v','from','locator','sure','method')) then return false; end if;
 return coalesce(
  jsonb_typeof(c->'v')='string' and char_length(btrim(c->>'v')) between 1 and maxlen
  and jsonb_typeof(c->'from')='string'
  and jsonb_typeof(c->'locator')='string' and char_length(btrim(c->>'locator')) between 1 and 160
  and jsonb_typeof(c->'sure')='boolean'
  and (not (c?'method') or c->>'method'='ai')
  and exists(select 1 from portal_private.document_ai_files_v1 f where f.request_id=p_id and f.filename=c->>'from' and (not pdf_only or f.mime='application/pdf')),false);
end $$;
create function portal_private.document_ai_finish_v1(p_id uuid,p_token uuid,p_status text,p_result jsonb)
 returns boolean language plpgsql security invoker set search_path=pg_catalog,portal_private as $$
declare r portal_private.document_ai_requests_v1%rowtype;
 k text; v jsonb; candidate jsonb; allowed text[]; maxlen integer;
begin
 select * into r from portal_private.document_ai_requests_v1 where id=p_id and lease_token=p_token and status='PROCESSING' and expires_at>now() and lease_until>now() for update;
 if not found then return false; end if;
 if p_status not in ('COMPLETE','FAILED') or p_result is null or jsonb_typeof(p_result)<>'object' or octet_length(p_result::text)>48000 then raise exception 'INVALID_AI_RESULT'; end if;
 if p_status='FAILED' then
   if p_result->>'error' not in ('AI_UNREADABLE','AI_UNAVAILABLE','AI_INVALID_SOURCE','AI_TIMEOUT','AI_UNSUPPORTED') or p_result->>'error' is null or exists(select 1 from jsonb_object_keys(p_result) k(key) where key<>'error') then raise exception 'INVALID_AI_RESULT'; end if;
 else
  if exists(select 1 from jsonb_object_keys(p_result) k(key) where key not in ('fields','conflicts','contractNumber','contractNumberConflict','kit','failures','partyKind')) then raise exception 'INVALID_AI_RESULT'; end if;
  if coalesce(jsonb_typeof(p_result->'fields'),'')<>'object' or coalesce(jsonb_typeof(p_result->'conflicts'),'')<>'object' or coalesce(jsonb_typeof(p_result->'contractNumberConflict'),'')<>'boolean' or coalesce(jsonb_typeof(p_result->'contractNumber'),'') not in ('null','object') then raise exception 'INVALID_AI_RESULT'; end if;
  if coalesce(p_result->'kit','[]'::jsonb)<>'[]'::jsonb or coalesce(p_result->'failures','[]'::jsonb)<>'[]'::jsonb then raise exception 'INVALID_AI_RESULT'; end if;
  if p_result?'partyKind' and (r.kind<>'agent' or coalesce(p_result->>'partyKind','') not in ('LEGAL_ENTITY','INDIVIDUAL')) then raise exception 'INVALID_AI_RESULT'; end if;
  allowed=case when r.kind='agent' then array['name','country','registration','tax','address','representative','phone','email','bank','account','bic'] else array['legalName','shortName','registrationCountry','registrationIdentifier','taxIdentifier','registeredAddress','director','phone','email','bank','account','bik','website'] end;
  for k,v in select key,value from jsonb_each(p_result->'fields') loop
   maxlen=case when k in ('country','registrationCountry','tax','taxIdentifier') then 80 when k='registrationIdentifier' then 100 when k in ('registration','account','phone','bic','bik') then 120 when k in ('address','registeredAddress','website') then 500 else 320 end;
   if not k=any(allowed) or (p_result->'conflicts')?k or not portal_private.document_ai_candidate_valid_v1(p_id,v,maxlen) then raise exception 'INVALID_AI_RESULT'; end if;
  end loop;
  for k,v in select key,value from jsonb_each(p_result->'conflicts') loop
   maxlen=case when k in ('country','registrationCountry','tax','taxIdentifier') then 80 when k='registrationIdentifier' then 100 when k in ('registration','account','phone','bic','bik') then 120 when k in ('address','registeredAddress','website') then 500 else 320 end;
   if not k=any(allowed) or jsonb_typeof(v)<>'array' then raise exception 'INVALID_AI_RESULT'; end if;
   if jsonb_array_length(v) not between 2 and 5 then raise exception 'INVALID_AI_RESULT'; end if;
   for candidate in select value from jsonb_array_elements(v) loop
    if not portal_private.document_ai_candidate_valid_v1(p_id,candidate,maxlen) then raise exception 'INVALID_AI_RESULT'; end if;
   end loop;
  end loop;
  if p_result->'contractNumber'<>'null'::jsonb and ((p_result->>'contractNumberConflict')::boolean or not portal_private.document_ai_candidate_valid_v1(p_id,p_result->'contractNumber',180,true)) then raise exception 'INVALID_AI_RESULT'; end if;
 end if;
 update portal_private.document_ai_requests_v1 set status=p_status,result=p_result,completed_at=now(),lease_token=null,lease_until=null where id=p_id;
 return true;
end $$;
revoke all on function portal_private.document_ai_delete_raw_v1(), portal_private.document_ai_cleanup_v1(),portal_private.document_ai_claim_v1(),portal_private.document_ai_manifest_v1(uuid,uuid),portal_private.document_ai_chunk_v1(uuid,uuid,integer,integer),portal_private.document_ai_chunk_batch_v1(uuid,uuid,integer,integer,integer),portal_private.document_ai_candidate_valid_v1(uuid,jsonb,integer,boolean),portal_private.document_ai_finish_v1(uuid,uuid,text,jsonb) from public,anon,authenticated;
-- Established project pg_cron; server cleanup independent of browser or Dot.
select cron.schedule('document-ai-intake-cleanup-v1','*/5 * * * *','select portal_private.document_ai_cleanup_v1();');
comment on table portal_private.document_ai_requests_v1 is 'Transient admin-initiated document recognition; no business writes, no external model. Hard 60-minute expiry, immediate payload deletion at terminal state.';
commit;
