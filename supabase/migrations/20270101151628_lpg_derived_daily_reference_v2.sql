begin;
-- Exact one-time daily analytical projection. It contains only calculated
-- delivered scenario cents, no source price, FX, freight, commission, markup,
-- supplier terms, forecast or other business record. A source price event
-- effective until superseded is used in private calculations; the 366
-- calendar points are not 366 independently published ORLEN quotes.
create function portal_private.lpg_derived_daily_payload_valid_v2(p jsonb)
returns boolean language plpgsql immutable security invoker set search_path=pg_catalog,portal_private as $f$
declare o jsonb;d date;prior date;n int:=0;
begin
 if portal_private.lpg_reference_exact_keys_v1(p,array['source','status','method','unit','basis','retrievedOn','asOf','observations']) is distinct from true
 or p->>'source' is distinct from 'RONA_LPG_MARKET_REFERENCE_V2'
 or p->>'status' is distinct from 'PUBLISHED_DERIVED_REFERENCE'
 or p->>'method' is distinct from 'PL_ORLEN_MIX_PLOCK_EXPERT_NETBACK_MOZYR_DAP_KIRGILI_V1'
 or p->>'unit' is distinct from 'USD/t' or p->>'basis' is distinct from 'DAP ст. Киргили'
 or p->>'retrievedOn' is distinct from '2027-01-01' or p->>'asOf' is distinct from '2027-01-01'
 or jsonb_typeof(p->'observations') is distinct from 'array' or jsonb_array_length(p->'observations')<>366 then return false;end if;
 for o in select value from jsonb_array_elements(p->'observations') loop
  if portal_private.lpg_reference_exact_keys_v1(o,array['date','valueUsdTCents','type']) is distinct from true
  or o->>'type' is distinct from 'DAILY_CALCULATED_REFERENCE'
  or portal_private.lpg_reference_int_v1(o->'valueUsdTCents',10000000) is distinct from true then return false;end if;
  d:=portal_private.lpg_reference_day_v1(o->>'date');
  if d is null or d<>date '2026-01-01'+n or (prior is not null and d<>prior+1) then return false;end if;
  prior:=d;n:=n+1;
 end loop;
 return n=366 and prior=date '2027-01-01';
exception when others then return false;
end $f$;
revoke all on function portal_private.lpg_derived_daily_payload_valid_v2(jsonb) from public,anon,authenticated,service_role;

create or replace function portal_private.lpg_reference_payload_valid_v1(p jsonb)
returns boolean language plpgsql immutable security invoker set search_path=pg_catalog,portal_private as $f$
declare o jsonb;f jsonb;d date;prior date;last_pln numeric;retrieved date;forecast_day date;as_of date;i integer:=0; margin numeric:=0;center numeric;pln numeric;
begin
 if p->>'source'='RONA_LPG_MARKET_REFERENCE_V2' then return portal_private.lpg_derived_daily_payload_valid_v2(p);end if;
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

create or replace function portal_private.lpg_reference_worker_approval_valid_v1(q jsonb,p_sha text)
returns boolean language plpgsql immutable security invoker set search_path=pg_catalog,portal_private as $f$
declare k text;v text;
begin
 if q->>'approvedScope'='ONE_DERIVED_ORLEN_MIX_PLOCK_MOZYR_DAP_KIRGILI_DAILY_2026_2027_01_01' then
  if portal_private.lpg_reference_exact_keys_v1(q,array['contract','ownerApprovalType','approvedScope','ownerScopeReference','ownerScopeProofSha256','operatorReviewType','operatorReviewReference','sourceReviewReference','sourceReviewSha256','payloadSha256','priorPayloadSha256']) is distinct from true
  or q->>'operatorReviewType' is distinct from 'EXACT_DERIVED_DTO_SOURCE_NETBACK_REVIEW' or coalesce(q->>'priorPayloadSha256','')!~'^[a-f0-9]{64}$' then return false;end if;
 else
  if portal_private.lpg_reference_exact_keys_v1(q,array['contract','ownerApprovalType','approvedScope','ownerScopeReference','ownerScopeProofSha256','operatorReviewType','operatorReviewReference','sourceReviewReference','sourceReviewSha256','payloadSha256']) is distinct from true
  or q->>'approvedScope' is distinct from 'ONE_PUBLIC_POLAND_KAS_NBP_2026_JAN_DEC_2027_JAN_SCENARIO'
  or q->>'operatorReviewType' is distinct from 'EXACT_PUBLIC_DTO_SOURCE_REVIEW' then return false;end if;
 end if;
 if q->>'contract' is distinct from 'RONA_LPG_WORKER_SCOPE_APPROVAL_V1' or q->>'ownerApprovalType' is distinct from 'VERIFIED_OWNER_VOICE_SOURCE_SCOPE'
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

create or replace function portal_private.lpg_market_reference_publish_v1(p_payload jsonb,p_sha text,p_owner_approval text,p_source_review text,p_confirm boolean,p_user uuid,p_auth uuid,p_sid uuid)
returns bigint language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare prior portal_private.lpg_market_reference_publications_v1%rowtype; revision bigint;
begin
 if portal_private.formula_price_draft_owner_v1(p_user,p_auth,p_sid) is distinct from true then raise exception 'OWNER_REQUIRED';end if;
 if p_confirm is distinct from true or p_payload->>'source' is distinct from 'RONA_LPG_MARKET_REFERENCE_V1' or portal_private.lpg_reference_payload_valid_v1(p_payload) is distinct from true or p_sha is distinct from encode(sha256(convert_to(p_payload::text,'UTF8')),'hex') or p_owner_approval is null or p_owner_approval<>btrim(p_owner_approval) or length(p_owner_approval) not between 1 and 500 or p_owner_approval~'[[:cntrl:]]' or p_source_review is null or p_source_review<>btrim(p_source_review) or length(p_source_review) not between 1 and 500 or p_source_review~'[[:cntrl:]]' then raise exception 'INVALID_LPG_PUBLIC_REFERENCE_APPROVAL';end if;
 perform pg_advisory_xact_lock(hashtextextended('RONA_LPG_PUBLIC_REFERENCE_V1',0));
 if portal_private.formula_price_draft_owner_v1(p_user,p_auth,p_sid) is distinct from true then raise exception 'OWNER_REQUIRED';end if;
 select * into prior from portal_private.lpg_market_reference_publications_v1 order by publication_revision desc limit 1;
 if prior.payload->>'source'='RONA_LPG_MARKET_REFERENCE_V2' then raise exception 'LPG_DERIVED_REFERENCE_DOWNGRADE_NOT_ALLOWED';end if;
 if prior.payload_sha256=p_sha then return prior.publication_revision;end if;
 if exists(select 1 from portal_private.lpg_market_reference_publications_v1 where payload_sha256=p_sha) then raise exception 'SUPERSEDED_LPG_REFERENCE';end if;
 if prior.publication_revision is not null and (p_payload->'forecast'->>'date')<(prior.payload->'forecast'->>'date') then raise exception 'STALE_LPG_REFERENCE';end if;
 insert into portal_private.lpg_market_reference_publications_v1(payload,payload_sha256,owner_approval_reference,source_review_reference,actor_portal_user_id,actor_auth_user_id,actor_session_id) values(p_payload,p_sha,p_owner_approval,p_source_review,p_user,p_auth,p_sid) returning publication_revision into revision;return revision;
end $f$;

create or replace function portal_private.lpg_market_reference_publish_worker_v1(p_payload jsonb,p_sha text,p_proof jsonb,p_proof_sha text,p_confirm boolean)
returns bigint language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare prior portal_private.lpg_market_reference_publications_v1%rowtype; revision bigint;event_before bigint;event_after bigint;
begin
 if current_user<>'postgres' or session_user<>'postgres' then raise exception 'TRUSTED_POSTGRES_WORKER_REQUIRED';end if;
 if p_confirm is distinct from true or p_payload->>'source' is distinct from 'RONA_LPG_MARKET_REFERENCE_V1' or p_proof->>'approvedScope' is distinct from 'ONE_PUBLIC_POLAND_KAS_NBP_2026_JAN_DEC_2027_JAN_SCENARIO' or portal_private.lpg_reference_payload_valid_v1(p_payload) is distinct from true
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

-- Bound to the explicitly authorized replacement of the initial monthly
-- reference. One later revision only; exact prior digest, exact operator
-- review proof and existing single event trigger. No HTTP entry point, user
-- or service role grant, and no authority over price/sale tables.
create function portal_private.lpg_market_reference_publish_derived_worker_v2(p_payload jsonb,p_sha text,p_proof jsonb,p_proof_sha text,p_confirm boolean)
returns bigint language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare prior portal_private.lpg_market_reference_publications_v1%rowtype; revision bigint;event_before bigint;event_after bigint;
begin
 if current_user<>'postgres' or session_user<>'postgres' then raise exception 'TRUSTED_POSTGRES_WORKER_REQUIRED';end if;
 if p_confirm is distinct from true or portal_private.lpg_derived_daily_payload_valid_v2(p_payload) is distinct from true
 or p_sha is distinct from encode(sha256(convert_to(p_payload::text,'UTF8')),'hex')
 or p_proof->>'approvedScope' is distinct from 'ONE_DERIVED_ORLEN_MIX_PLOCK_MOZYR_DAP_KIRGILI_DAILY_2026_2027_01_01'
 or portal_private.lpg_reference_worker_approval_valid_v1(p_proof,p_sha) is distinct from true
 or p_proof_sha is distinct from encode(sha256(convert_to(p_proof::text,'UTF8')),'hex') then raise exception 'INVALID_LPG_DERIVED_WORKER_SCOPE_APPROVAL';end if;
 perform pg_advisory_xact_lock(hashtextextended('RONA_LPG_PUBLIC_REFERENCE_V1',0));
 select * into prior from portal_private.lpg_market_reference_publications_v1 order by publication_revision desc limit 1;
 if not found then raise exception 'LPG_DERIVED_REQUIRES_INITIAL_REFERENCE';end if;
 if prior.payload->>'source'='RONA_LPG_MARKET_REFERENCE_V2' then
  if prior.publication_authority='TRUSTED_POSTGRES_VOICE_SCOPE' and prior.payload_sha256=p_sha and prior.worker_approval_sha256=p_proof_sha and prior.worker_approval_proof=p_proof then return prior.publication_revision;end if;
  raise exception 'LPG_DERIVED_WORKER_SCOPE_ALREADY_USED';
 end if;
 if prior.publication_revision<>1 or prior.payload->>'source' is distinct from 'RONA_LPG_MARKET_REFERENCE_V1' or prior.payload_sha256 is distinct from p_proof->>'priorPayloadSha256' then raise exception 'LPG_DERIVED_PRIOR_REFERENCE_MISMATCH';end if;
 select version into event_before from public.rona_admin_operations_invalidation_v1 where domain='LPG_REFERENCE_PUBLICATIONS' for update;
 if not found then raise exception 'LPG_REFERENCE_EVENT_NOT_READY';end if;
 insert into portal_private.lpg_market_reference_publications_v1(payload,payload_sha256,owner_approval_reference,source_review_reference,publication_authority,actor_database_role,actor_database_session_role,worker_approval_proof,worker_approval_sha256)
 values(p_payload,p_sha,p_proof->>'ownerScopeReference',p_proof->>'sourceReviewReference','TRUSTED_POSTGRES_VOICE_SCOPE',current_user,session_user,p_proof,p_proof_sha) returning publication_revision into revision;
 select version into event_after from public.rona_admin_operations_invalidation_v1 where domain='LPG_REFERENCE_PUBLICATIONS';
 if event_after is distinct from event_before+1 then raise exception 'LPG_REFERENCE_EVENT_NOT_READY';end if;
 return revision;
end $f$;
revoke all on function portal_private.lpg_market_reference_publish_derived_worker_v2(jsonb,text,jsonb,text,boolean) from public,anon,authenticated,service_role;

commit;
