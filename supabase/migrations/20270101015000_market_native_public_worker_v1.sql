-- Optional strictly public-source worker authorization. No new role, token,
-- HTTP write endpoint, owner impersonation or business-table access.
-- The existing trusted postgres operator must independently verify the owner's
-- explicit public-source instruction and supply its exact private evidence SHA.
create table portal_private.market_native_worker_policies_v1(
 approval_sha text primary key check(approval_sha~'^[0-9a-f]{64}$'),
 scope_id text not null check(scope_id='RONA_PUBLIC_MARKET_EIA_CBU_XAUS_V1'),
 recorded_by name not null check(recorded_by='postgres'),
 recorded_at timestamptz not null default now(),
 revoked_at timestamptz
);
alter table portal_private.market_native_worker_policies_v1 enable row level security;
revoke all on portal_private.market_native_worker_policies_v1 from public,anon,authenticated,service_role;

alter table portal_private.market_native_publications_v1
 alter column actor_user drop not null,alter column actor_auth drop not null,alter column actor_session drop not null,
 add column publication_mode text not null default 'OWNER_SESSION',
 add column worker_approval_sha text references portal_private.market_native_worker_policies_v1(approval_sha),
 add column db_actor name,
 add constraint market_native_publication_real_actor_v1 check(
 (publication_mode='OWNER_SESSION' and actor_user is not null and actor_auth is not null and actor_session is not null and worker_approval_sha is null and db_actor is null)
 or (publication_mode='POSTGRES_PUBLIC_SOURCE_WORKER' and actor_user is null and actor_auth is null and actor_session is null and worker_approval_sha is not null and db_actor is not null and db_actor='postgres')
 );
-- The owner-bound existing function remains exactly unchanged. Worker audit
-- cannot pretend an authentic owner session was active.

create function portal_private.market_native_worker_authorize_v1(p_approval_sha text,p_scope text,p_confirmation text) returns boolean
language plpgsql security invoker set search_path=pg_catalog,portal_private as $$
begin
 if session_user<>'postgres' or current_user<>'postgres' then raise exception 'TRUSTED_POSTGRES_OPERATOR_REQUIRED';end if;
 if coalesce(p_approval_sha,'')!~'^[0-9a-f]{64}$' or p_scope is distinct from 'RONA_PUBLIC_MARKET_EIA_CBU_XAUS_V1' or p_confirmation is distinct from 'REGISTER_EXPLICIT_OWNER_PUBLIC_SOURCE_APPROVAL_ONLY' then raise exception 'WORKER_APPROVAL_INVALID';end if;
 perform pg_advisory_xact_lock(hashtext('market-native-worker-policy'));
 if exists(select 1 from portal_private.market_native_worker_policies_v1 where approval_sha=p_approval_sha and revoked_at is not null) then raise exception 'WORKER_APPROVAL_REVOKED';end if;
 insert into portal_private.market_native_worker_policies_v1(approval_sha,scope_id,recorded_by) values(p_approval_sha,p_scope,current_user) on conflict(approval_sha) do nothing;
 return true;
end $$;
revoke all on function portal_private.market_native_worker_authorize_v1(text,text,text) from public,anon,authenticated,service_role;

create function portal_private.market_native_worker_revoke_v1(p_approval_sha text,p_confirmation text) returns boolean
language plpgsql security invoker set search_path=pg_catalog,portal_private as $$
begin
 if session_user<>'postgres' or current_user<>'postgres' then raise exception 'TRUSTED_POSTGRES_OPERATOR_REQUIRED';end if;
 if p_confirmation is distinct from 'REVOKE_PUBLIC_SOURCE_WORKER_APPROVAL' then raise exception 'WORKER_APPROVAL_INVALID';end if;
 perform pg_advisory_xact_lock(hashtext('market-native-worker-policy'));
 update portal_private.market_native_worker_policies_v1 set revoked_at=coalesce(revoked_at,now()) where approval_sha=p_approval_sha;
 return found;
end $$;
revoke all on function portal_private.market_native_worker_revoke_v1(text,text) from public,anon,authenticated,service_role;

create function portal_private.market_native_worker_publish_v1(p_payload jsonb,p_sha text,p_review_sha text,p_approval_sha text,p_confirmation text) returns bigint
language plpgsql security invoker set search_path=pg_catalog,portal_private as $$
declare old portal_private.market_native_publications_v1; proof portal_private.market_native_publications_v1; x jsonb; i int:=0; d text; n bigint;
begin
 if session_user<>'postgres' or current_user<>'postgres' then raise exception 'TRUSTED_POSTGRES_OPERATOR_REQUIRED';end if;
 if p_confirmation is distinct from 'PUBLISH_VALIDATED_OFFICIAL_PUBLIC_MARKET_REFERENCE_ONLY' or not portal_private.market_native_group_valid_v1(p_payload)
 or p_sha is distinct from encode(sha256(convert_to(p_payload::text,'UTF8')),'hex') or coalesce(p_review_sha,'')!~'^[0-9a-f]{64}$'
 or (p_payload->>'retrievedAt')::timestamptz>now()+interval '15 seconds' then raise exception 'REFERENCE_APPROVAL_INVALID';end if;
 -- Lock policy before domain. Revocation and publication serialize; the owner
 -- path uses the same domain lock and its real owner-session check unchanged.
 perform pg_advisory_xact_lock(hashtext('market-native-worker-policy'));
 if not exists(select 1 from portal_private.market_native_worker_policies_v1 where approval_sha=p_approval_sha and scope_id='RONA_PUBLIC_MARKET_EIA_CBU_XAUS_V1' and revoked_at is null) then raise exception 'WORKER_APPROVAL_REQUIRED';end if;
 d:=p_payload->>'domain';perform pg_advisory_xact_lock(hashtext('market-native:'||d));
 select * into old from portal_private.market_native_publications_v1 where domain=d order by revision desc limit 1;
 if found then
  -- Same proof can never create a new revision merely because artifact
  -- verification time changed. Deny digest reuse with different points.
  select * into proof from portal_private.market_native_publications_v1 where domain=d and source_review_sha=p_review_sha order by revision desc limit 1;
  if found then
   if proof.payload->'instruments' is distinct from p_payload->'instruments' then raise exception 'REFERENCE_PROOF_REUSE';end if;
   if proof.revision<>old.revision then raise exception 'REFERENCE_SUPERSEDED';end if;
   return proof.revision;
  end if;
  -- A new fetch or proof timestamp alone is not a new official reference.
  if old.payload_sha=p_sha or old.payload->'instruments'=p_payload->'instruments' then return old.revision;end if;
  if (p_payload->>'retrievedAt')::timestamptz<(old.payload->>'retrievedAt')::timestamptz then raise exception 'REFERENCE_STALE';end if;
  for x in select value from jsonb_array_elements(p_payload->'instruments') loop
   if (x->>'asOf')::timestamptz < (old.payload->'instruments'->i->>'asOf')::timestamptz then raise exception 'REFERENCE_STALE';end if;i:=i+1;
  end loop;
 end if;
 if exists(select 1 from portal_private.market_native_publications_v1 where payload_sha=p_sha) then raise exception 'REFERENCE_SUPERSEDED';end if;
 insert into portal_private.market_native_publications_v1(domain,payload,payload_sha,source_review_sha,publication_mode,worker_approval_sha,db_actor)
 values(d,p_payload,p_sha,p_review_sha,'POSTGRES_PUBLIC_SOURCE_WORKER',p_approval_sha,current_user) returning revision into n;
 return n;
end $$;
revoke all on function portal_private.market_native_worker_publish_v1(jsonb,text,text,text,text) from public,anon,authenticated,service_role;
