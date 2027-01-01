begin;
-- Empty additive source-only ledger. Not a RONA price draft, sale, raw
-- procurement reference, private DAP uplift or historical transaction.
create function portal_private.lpg_reference_exact_keys_v1(p jsonb,k text[])
returns boolean language sql immutable security invoker set search_path=pg_catalog as $f$
 select case when jsonb_typeof(p)='object' then (select array_agg(x order by x) from jsonb_object_keys(p) x)=(select array_agg(x order by x) from unnest(k) x) else false end
$f$;
revoke all on function portal_private.lpg_reference_exact_keys_v1(jsonb,text[]) from public,anon,authenticated,service_role;
create function portal_private.lpg_reference_day_v1(v text)
returns date language plpgsql immutable security invoker set search_path=pg_catalog as $f$
begin if v is null or v!~'^\d{4}-\d{2}-\d{2}$' or to_char(v::date,'YYYY-MM-DD')<>v then return null;end if;return v::date;exception when others then return null;end
$f$;
revoke all on function portal_private.lpg_reference_day_v1(text) from public,anon,authenticated,service_role;
create function portal_private.lpg_reference_int_v1(v jsonb,p_max numeric)
returns boolean language plpgsql immutable security invoker set search_path=pg_catalog as $f$
declare n numeric;begin if jsonb_typeof(v) is distinct from 'number' then return false;end if;n:=(v::text)::numeric;return n>0 and n<p_max and n=trunc(n);exception when others then return false;end
$f$;
revoke all on function portal_private.lpg_reference_int_v1(jsonb,numeric) from public,anon,authenticated,service_role;

-- Source conversion uses integer PLN cents/m³ and integer NBP PLN/USD *
-- 10,000; M.P. 2026 item 242 §2(a) density is 541 kg/m³. Exact positive
-- numeric rounding, identical to JS integer arithmetic. A weekday within
-- the preceding seven days is only a structural guard: the supervised source
-- review must verify actual official NBP date/table, KAS month and quote.
create function portal_private.lpg_reference_source_valid_v1(o jsonb,d date)
returns boolean language plpgsql immutable security invoker set search_path=pg_catalog,portal_private as $f$
declare fxday date;
begin
 if d is null or d<date '2026-01-01' or d>date '2027-06-29'
 or portal_private.lpg_reference_int_v1(o->'plnCentsPerM3',100000000) is distinct from true
 or portal_private.lpg_reference_int_v1(o->'fxPlnPerUsdX10000',1000000) is distinct from true
 or portal_private.lpg_reference_int_v1(o->'valueUsdT',100000) is distinct from true then return false;end if;
 fxday:=portal_private.lpg_reference_day_v1(o->>'fxDate');
 return fxday is not null and fxday<d and fxday>=d-7 and extract(isodow from fxday)<6
 and (o->>'valueUsdT')::numeric=round((o->>'plnCentsPerM3')::numeric*100000/((o->>'fxPlnPerUsdX10000')::numeric*541));
exception when others then return false;
end $f$;
revoke all on function portal_private.lpg_reference_source_valid_v1(jsonb,date) from public,anon,authenticated,service_role;

create function portal_private.lpg_reference_payload_valid_v1(p jsonb)
returns boolean language plpgsql immutable security invoker set search_path=pg_catalog,portal_private as $f$
declare o jsonb;f jsonb;d date;prior date;last_pln numeric;retrieved date;forecast_day date;as_of date;i integer:=0; margin numeric:=0;center numeric;pln numeric;
begin
 if portal_private.lpg_reference_exact_keys_v1(p,array['source','status','method','unit','retrievedOn','densityKgM3','observations','forecast']) is distinct from true
 or p->>'source' is distinct from 'RONA_LPG_MARKET_REFERENCE_V1' or p->>'status' is distinct from 'PUBLISHED_EXTERNAL_REFERENCE'
 or p->>'method' is distinct from 'PL_KAS_VAT_MONTHLY_USD_T_V1' or p->>'unit' is distinct from 'USD/t' or p->'densityKgM3' is distinct from '541'::jsonb
 or jsonb_typeof(p->'observations') is distinct from 'array' or jsonb_array_length(p->'observations')<>12 then return false;end if;
 retrieved:=portal_private.lpg_reference_day_v1(p->>'retrievedOn');if retrieved is null then return false;end if;
 for o in select value from jsonb_array_elements(p->'observations') loop
  if portal_private.lpg_reference_exact_keys_v1(o,array['date','period','valueUsdT','type','plnCentsPerM3','fxPlnPerUsdX10000','fxDate']) is distinct from true or o->>'type' is distinct from 'HISTORICAL_CONVERTED_PUBLIC_REFERENCE' then return false;end if;
  d:=portal_private.lpg_reference_day_v1(o->>'date');
  if d is null or extract(day from d)<>1 or o->>'period' is distinct from to_char(d,'YYYY-MM') or (prior is not null and d<>(prior+interval '1 month')::date) or portal_private.lpg_reference_source_valid_v1(o,d) is distinct from true then return false;end if;
  pln:=(o->>'plnCentsPerM3')::numeric;
  if i>=3 then margin:=greatest(margin,ceil(abs(pln-last_pln)*100000/((o->>'fxPlnPerUsdX10000')::numeric*541)));end if;
  prior:=d;last_pln:=pln;i:=i+1;
 end loop;
 f:=p->'forecast';
 if portal_private.lpg_reference_exact_keys_v1(f,array['date','asOf','valueUsdT','lowUsdT','highUsdT','type','method','intervalKind','plnCentsPerM3','fxPlnPerUsdX10000','fxDate']) is distinct from true
 or f->>'type' is distinct from 'FORECAST_SCENARIO' or f->>'method' is distinct from 'LAST_PLN_M3_CARRY_FORWARD_REVALUE_NBP' or f->>'intervalKind' is distinct from 'SCENARIO_SENSITIVITY_NOT_CONFIDENCE_INTERVAL'
 or portal_private.lpg_reference_int_v1(f->'lowUsdT',100000) is distinct from true or portal_private.lpg_reference_int_v1(f->'highUsdT',100000) is distinct from true then return false;end if;
 forecast_day:=portal_private.lpg_reference_day_v1(f->>'date');as_of:=portal_private.lpg_reference_day_v1(f->>'asOf');
 if forecast_day is null or forecast_day<>(prior+interval '1 month')::date or as_of is null or as_of is distinct from portal_private.lpg_reference_day_v1(f->>'fxDate') or retrieved<as_of or portal_private.lpg_reference_source_valid_v1(f,forecast_day) is distinct from true or (f->>'plnCentsPerM3')::numeric<>last_pln or margin<=0 then return false;end if;
 center:=(f->>'valueUsdT')::numeric;
 return (f->>'lowUsdT')::numeric=center-margin and (f->>'highUsdT')::numeric=center+margin;
 exception when others then return false;
end $f$;
revoke all on function portal_private.lpg_reference_payload_valid_v1(jsonb) from public,anon,authenticated,service_role;
-- Voice source-scope approval is not a portal session or approval of numeric
-- payload SHA by the owner. The trusted operator separately verifies the exact
-- external sources/payload and supplies a durable private approval/review proof.
-- SQL validates the exact attestation and digest; it cannot authenticate voice
-- records or external official sources itself. It never accepts a guessed ref.
create function portal_private.lpg_reference_worker_approval_valid_v1(q jsonb,p_sha text)
returns boolean language plpgsql immutable security invoker set search_path=pg_catalog,portal_private as $f$
declare k text;v text;
begin
 if portal_private.lpg_reference_exact_keys_v1(q,array['contract','ownerApprovalType','approvedScope','ownerScopeReference','ownerScopeProofSha256','operatorReviewType','operatorReviewReference','sourceReviewReference','sourceReviewSha256','payloadSha256']) is distinct from true
 or q->>'contract' is distinct from 'RONA_LPG_WORKER_SCOPE_APPROVAL_V1'
 or q->>'ownerApprovalType' is distinct from 'VERIFIED_OWNER_VOICE_SOURCE_SCOPE'
 or q->>'approvedScope' is distinct from 'ONE_PUBLIC_POLAND_KAS_NBP_2026_JAN_DEC_2027_JAN_SCENARIO'
 or q->>'operatorReviewType' is distinct from 'EXACT_PUBLIC_DTO_SOURCE_REVIEW'
 or coalesce(p_sha,'')!~'^[a-f0-9]{64}$' or q->>'payloadSha256' is distinct from p_sha then return false;end if;
 foreach k in array array['ownerScopeProofSha256','sourceReviewSha256'] loop
  if jsonb_typeof(q->k) is distinct from 'string' or coalesce(q->>k,'')!~'^[a-f0-9]{64}$' then return false;end if;
 end loop;
 foreach k in array array['ownerScopeReference','operatorReviewReference','sourceReviewReference'] loop
  v:=q->>k;if jsonb_typeof(q->k) is distinct from 'string' or v is null or v<>btrim(v) or length(v) not between 1 and 500 or v~'[[:cntrl:]]' then return false;end if;
 end loop;
 return true;
exception when others then return false;
end $f$;
revoke all on function portal_private.lpg_reference_worker_approval_valid_v1(jsonb,text) from public,anon,authenticated,service_role;
create table portal_private.lpg_market_reference_publications_v1(
 publication_revision bigint generated always as identity primary key,
 payload jsonb not null check(portal_private.lpg_reference_payload_valid_v1(payload)),
 payload_sha256 text not null unique check(payload_sha256~'^[a-f0-9]{64}$'),
 owner_approval_reference text not null check(length(owner_approval_reference) between 1 and 500),
 source_review_reference text not null check(length(source_review_reference) between 1 and 500),
 actor_portal_user_id uuid,actor_auth_user_id uuid,actor_session_id uuid,
 publication_authority text not null default 'OWNER_PORTAL_SESSION',
 actor_database_role text not null default current_user,actor_database_session_role text not null default session_user,
 worker_approval_proof jsonb,worker_approval_sha256 text,
 published_at timestamptz not null default clock_timestamp(),
 check(payload_sha256=encode(sha256(convert_to(payload::text,'UTF8')),'hex')),
 check((publication_authority='OWNER_PORTAL_SESSION' and actor_portal_user_id is not null and actor_auth_user_id is not null and actor_session_id is not null and worker_approval_proof is null and worker_approval_sha256 is null)
    or (publication_authority='TRUSTED_POSTGRES_VOICE_SCOPE' and actor_portal_user_id is null and actor_auth_user_id is null and actor_session_id is null and actor_database_role='postgres' and actor_database_session_role='postgres'
       and worker_approval_proof is not null and worker_approval_sha256 is not null and worker_approval_sha256=encode(sha256(convert_to(worker_approval_proof::text,'UTF8')),'hex')
       and portal_private.lpg_reference_worker_approval_valid_v1(worker_approval_proof,payload_sha256)
       and owner_approval_reference=worker_approval_proof->>'ownerScopeReference' and source_review_reference=worker_approval_proof->>'sourceReviewReference'))
);
alter table portal_private.lpg_market_reference_publications_v1 enable row level security;
revoke all on table portal_private.lpg_market_reference_publications_v1 from public,anon,authenticated,service_role;
create function portal_private.lpg_reference_immutable_v1() returns trigger language plpgsql security invoker set search_path=pg_catalog as $f$ begin raise exception 'LPG_REFERENCE_IMMUTABLE';end $f$;
revoke all on function portal_private.lpg_reference_immutable_v1() from public,anon,authenticated,service_role;
create trigger lpg_reference_immutable_v1 before update or delete on portal_private.lpg_market_reference_publications_v1 for each row execute function portal_private.lpg_reference_immutable_v1();
-- Supervised owner-bound operator only. No Edge/browser mutation or automatic
-- import. Approval must bind exact canonical PG JSON digest and source review.
create function portal_private.lpg_market_reference_publish_v1(p_payload jsonb,p_sha text,p_owner_approval text,p_source_review text,p_confirm boolean,p_user uuid,p_auth uuid,p_sid uuid)
returns bigint language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare prior portal_private.lpg_market_reference_publications_v1%rowtype; revision bigint;
begin
 if portal_private.formula_price_draft_owner_v1(p_user,p_auth,p_sid) is distinct from true then raise exception 'OWNER_REQUIRED';end if;
 if p_confirm is distinct from true or portal_private.lpg_reference_payload_valid_v1(p_payload) is distinct from true or p_sha is distinct from encode(sha256(convert_to(p_payload::text,'UTF8')),'hex') or p_owner_approval is null or p_owner_approval<>btrim(p_owner_approval) or length(p_owner_approval) not between 1 and 500 or p_owner_approval~'[[:cntrl:]]' or p_source_review is null or p_source_review<>btrim(p_source_review) or length(p_source_review) not between 1 and 500 or p_source_review~'[[:cntrl:]]' then raise exception 'INVALID_LPG_PUBLIC_REFERENCE_APPROVAL';end if;
 perform pg_advisory_xact_lock(hashtextextended('RONA_LPG_PUBLIC_REFERENCE_V1',0));
 if portal_private.formula_price_draft_owner_v1(p_user,p_auth,p_sid) is distinct from true then raise exception 'OWNER_REQUIRED';end if;
 select * into prior from portal_private.lpg_market_reference_publications_v1 order by publication_revision desc limit 1;
 if prior.payload_sha256=p_sha then return prior.publication_revision;end if;
 if exists(select 1 from portal_private.lpg_market_reference_publications_v1 where payload_sha256=p_sha) then raise exception 'SUPERSEDED_LPG_REFERENCE';end if;
 if prior.publication_revision is not null and (p_payload->'forecast'->>'date')<(prior.payload->'forecast'->>'date') then raise exception 'STALE_LPG_REFERENCE';end if;
 insert into portal_private.lpg_market_reference_publications_v1(payload,payload_sha256,owner_approval_reference,source_review_reference,actor_portal_user_id,actor_auth_user_id,actor_session_id) values(p_payload,p_sha,p_owner_approval,p_source_review,p_user,p_auth,p_sid) returning publication_revision into revision;return revision;
end $f$;
revoke all on function portal_private.lpg_market_reference_publish_v1(jsonb,text,text,text,boolean,uuid,uuid,uuid) from public,anon,authenticated,service_role;
-- Narrow initial-publication authority for the already established trusted
-- postgres worker, not a bypass of the owner portal/session function above.
-- Only this reviewed period/model/public reference is authorized. A second
-- publication requires the regular owner-session flow. No role grants, tokens,
-- or HTTP endpoint. Actual source-scope proof and exact operator review are
-- independently verified outside SQL and recorded by digest/reference.
create function portal_private.lpg_market_reference_publish_worker_v1(p_payload jsonb,p_sha text,p_proof jsonb,p_proof_sha text,p_confirm boolean)
returns bigint language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare prior portal_private.lpg_market_reference_publications_v1%rowtype; revision bigint;event_before bigint;event_after bigint;
begin
 if current_user<>'postgres' or session_user<>'postgres' then raise exception 'TRUSTED_POSTGRES_WORKER_REQUIRED';end if;
 if p_confirm is distinct from true or portal_private.lpg_reference_payload_valid_v1(p_payload) is distinct from true
 or p_sha is distinct from encode(sha256(convert_to(p_payload::text,'UTF8')),'hex')
 or portal_private.lpg_reference_worker_approval_valid_v1(p_proof,p_sha) is distinct from true
 or p_proof_sha is distinct from encode(sha256(convert_to(p_proof::text,'UTF8')),'hex')
 or p_payload->'observations'->0->>'date' is distinct from '2026-01-01'
 or p_payload->'observations'->11->>'date' is distinct from '2026-12-01'
 or p_payload->'forecast'->>'date' is distinct from '2027-01-01'
 or p_payload->'forecast'->>'asOf' is distinct from '2026-12-31'
 or p_payload->>'retrievedOn' is distinct from '2027-01-01' then raise exception 'INVALID_LPG_WORKER_SCOPE_APPROVAL';end if;
 perform pg_advisory_xact_lock(hashtextextended('RONA_LPG_PUBLIC_REFERENCE_V1',0));
 select * into prior from portal_private.lpg_market_reference_publications_v1 order by publication_revision desc limit 1;
 if found then
  if prior.publication_authority='TRUSTED_POSTGRES_VOICE_SCOPE' and prior.payload_sha256=p_sha and prior.worker_approval_sha256=p_proof_sha and prior.worker_approval_proof=p_proof then return prior.publication_revision;end if;
  raise exception 'LPG_WORKER_INITIAL_SCOPE_ALREADY_USED';
 end if;
 -- Native authoritative event/catch-up integration must exist before actual
 -- activation. Missing marker fails closed, not a silent publish/poll loop.
 select version into event_before from public.rona_admin_operations_invalidation_v1 where domain='LPG_REFERENCE_PUBLICATIONS' for update;
 if not found then raise exception 'LPG_REFERENCE_EVENT_NOT_READY';end if;
 insert into portal_private.lpg_market_reference_publications_v1(payload,payload_sha256,owner_approval_reference,source_review_reference,publication_authority,actor_database_role,actor_database_session_role,worker_approval_proof,worker_approval_sha256)
 values(p_payload,p_sha,p_proof->>'ownerScopeReference',p_proof->>'sourceReviewReference','TRUSTED_POSTGRES_VOICE_SCOPE',current_user,session_user,p_proof,p_proof_sha) returning publication_revision into revision;
 -- Composite release attaches one AFTER INSERT ledger trigger for both
 -- publication authorities. Verify it fired exactly once; never bump here.
 select version into event_after from public.rona_admin_operations_invalidation_v1 where domain='LPG_REFERENCE_PUBLICATIONS';
 if event_after is distinct from event_before+1 then raise exception 'LPG_REFERENCE_EVENT_NOT_READY';end if;
 return revision;
end $f$;
revoke all on function portal_private.lpg_market_reference_publish_worker_v1(jsonb,text,jsonb,text,boolean) from public,anon,authenticated,service_role;
create function portal_private.lpg_market_reference_current_v1()
returns jsonb language sql stable security definer set search_path=pg_catalog,portal_private as $f$
 select case when portal_private.lpg_reference_payload_valid_v1(p.payload) and p.payload_sha256=encode(sha256(convert_to(p.payload::text,'UTF8')),'hex') then p.payload else null end from (select payload,payload_sha256 from portal_private.lpg_market_reference_publications_v1 order by publication_revision desc limit 1) p
$f$;
revoke all on function portal_private.lpg_market_reference_current_v1() from public,anon,authenticated,service_role;
commit;
