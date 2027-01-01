begin;
-- One-time owner-reviewed replacement. Only the derived cents projection and
-- the confirmed source date enter the ledger; no raw provider price or freight.
create function portal_private.lpg_derived_platts_payload_valid_v3(p jsonb)
returns boolean language plpgsql immutable security invoker set search_path=pg_catalog,portal_private as $f$
declare o jsonb;d date;s date;last_source date;last_value jsonb;n int:=0;actual int:=0;
begin
 if portal_private.lpg_reference_exact_keys_v1(p,array['source','status','method','unit','basis','retrievedOn','asOf','observations']) is distinct from true
 or p->>'source' is distinct from 'RONA_LPG_MARKET_REFERENCE_V3'
 or p->>'status' is distinct from 'PUBLISHED_DERIVED_REFERENCE'
 or p->>'method' is distinct from 'PLATTS_PROPANE_CIF_NWE_M1_EXPERT_NETBACK_MOZYR_DAP_KIRGILI_V1'
 or p->>'unit' is distinct from 'USD/t' or p->>'basis' is distinct from 'DAP ст. Киргили'
 or p->>'retrievedOn' is distinct from '2027-01-01' or p->>'asOf' is distinct from '2026-12-30'
 or jsonb_typeof(p->'observations') is distinct from 'array'
 or jsonb_array_length(p->'observations')<>(date '2027-01-01'-date '2026-01-28'+1) then return false;end if;
 for o in select value from jsonb_array_elements(p->'observations') loop
  if portal_private.lpg_reference_exact_keys_v1(o,array['date','sourceDate','valueUsdTCents','type']) is distinct from true
  or portal_private.lpg_reference_int_v1(o->'valueUsdTCents',10000000) is distinct from true then return false;end if;
  d:=portal_private.lpg_reference_day_v1(o->>'date');s:=portal_private.lpg_reference_day_v1(o->>'sourceDate');
  if d is null or s is null or d<>date '2026-01-28'+n then return false;end if;
  if o->>'type'='DAILY_CALCULATED_REFERENCE' then
   if s<>d or s>date '2026-12-30' then return false;end if;
   last_source:=s;last_value:=o->'valueUsdTCents';actual:=actual+1;
  elsif o->>'type'='LAST_CONFIRMED_REFERENCE_CARRY' then
   if last_source is null or s<>last_source or s>=d or o->'valueUsdTCents' is distinct from last_value then return false;end if;
  else return false;end if;
  n:=n+1;
 end loop;
 return actual=168 and last_source=date '2026-12-30' and d=date '2027-01-01';
exception when others then return false;
end $f$;
revoke all on function portal_private.lpg_derived_platts_payload_valid_v3(jsonb) from public,anon,authenticated,service_role;

create or replace function portal_private.lpg_reference_payload_valid_v1(p jsonb)
returns boolean language plpgsql immutable security invoker set search_path=pg_catalog,portal_private as $f$
declare o jsonb;f jsonb;d date;prior date;last_pln numeric;retrieved date;forecast_day date;as_of date;i integer:=0; margin numeric:=0;center numeric;pln numeric;
begin
 if p->>'source'='RONA_LPG_MARKET_REFERENCE_V3' then return portal_private.lpg_derived_platts_payload_valid_v3(p);end if;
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
 if q->>'approvedScope'='ONE_DERIVED_PLATTS_PROPANE_CIF_NWE_M1_MOZYR_DAP_KIRGILI_DAILY_2026_2027_01_01' then
  if portal_private.lpg_reference_exact_keys_v1(q,array['contract','ownerApprovalType','approvedScope','ownerScopeReference','ownerScopeProofSha256','operatorReviewType','operatorReviewReference','sourceReviewReference','sourceReviewSha256','payloadSha256','priorPayloadSha256','priorPublicationRevision']) is distinct from true
  or q->>'operatorReviewType' is distinct from 'EXACT_PLATTS_DERIVED_DTO_SOURCE_NETBACK_REVIEW'
  or coalesce(q->>'priorPayloadSha256','')!~'^[a-f0-9]{64}$'
  or jsonb_typeof(q->'priorPublicationRevision') is distinct from 'string' or coalesce(q->>'priorPublicationRevision','')!~'^[1-9][0-9]{0,18}$' then return false;end if;
 elsif q->>'approvedScope'='ONE_DERIVED_ORLEN_MIX_PLOCK_MOZYR_DAP_KIRGILI_DAILY_2026_2027_01_01' then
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
 if prior.payload->>'source' in ('RONA_LPG_MARKET_REFERENCE_V2','RONA_LPG_MARKET_REFERENCE_V3') then raise exception 'LPG_DERIVED_REFERENCE_DOWNGRADE_NOT_ALLOWED';end if;
 if prior.payload_sha256=p_sha then return prior.publication_revision;end if;
 if exists(select 1 from portal_private.lpg_market_reference_publications_v1 where payload_sha256=p_sha) then raise exception 'SUPERSEDED_LPG_REFERENCE';end if;
 if prior.publication_revision is not null and (p_payload->'forecast'->>'date')<(prior.payload->'forecast'->>'date') then raise exception 'STALE_LPG_REFERENCE';end if;
 insert into portal_private.lpg_market_reference_publications_v1(payload,payload_sha256,owner_approval_reference,source_review_reference,actor_portal_user_id,actor_auth_user_id,actor_session_id) values(p_payload,p_sha,p_owner_approval,p_source_review,p_user,p_auth,p_sid) returning publication_revision into revision;return revision;
end $f$;

create function portal_private.lpg_market_reference_publish_platts_worker_v3(p_payload jsonb,p_sha text,p_proof jsonb,p_proof_sha text,p_confirm boolean)
returns bigint language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare prior portal_private.lpg_market_reference_publications_v1%rowtype; revision bigint;event_before bigint;event_after bigint;
begin
 if current_user<>'postgres' or session_user<>'postgres' then raise exception 'TRUSTED_POSTGRES_WORKER_REQUIRED';end if;
 if p_confirm is distinct from true or portal_private.lpg_derived_platts_payload_valid_v3(p_payload) is distinct from true
 or p_sha is distinct from encode(sha256(convert_to(p_payload::text,'UTF8')),'hex')
 or p_proof->>'approvedScope' is distinct from 'ONE_DERIVED_PLATTS_PROPANE_CIF_NWE_M1_MOZYR_DAP_KIRGILI_DAILY_2026_2027_01_01'
 or portal_private.lpg_reference_worker_approval_valid_v1(p_proof,p_sha) is distinct from true
 or p_proof_sha is distinct from encode(sha256(convert_to(p_proof::text,'UTF8')),'hex') then raise exception 'INVALID_LPG_PLATTS_WORKER_SCOPE_APPROVAL';end if;
 perform pg_advisory_xact_lock(hashtextextended('RONA_LPG_PUBLIC_REFERENCE_V1',0));
 select * into prior from portal_private.lpg_market_reference_publications_v1 order by publication_revision desc limit 1;
 if not found then raise exception 'LPG_PLATTS_REQUIRES_INITIAL_REFERENCE';end if;
 if prior.payload->>'source'='RONA_LPG_MARKET_REFERENCE_V3' then
  if prior.publication_authority='TRUSTED_POSTGRES_VOICE_SCOPE' and prior.payload_sha256=p_sha and prior.worker_approval_sha256=p_proof_sha and prior.worker_approval_proof=p_proof then return prior.publication_revision;end if;
  raise exception 'LPG_PLATTS_WORKER_SCOPE_ALREADY_USED';
 end if;
 if prior.publication_revision::text is distinct from p_proof->>'priorPublicationRevision' or prior.payload->>'source' is distinct from 'RONA_LPG_MARKET_REFERENCE_V2' or prior.payload_sha256 is distinct from p_proof->>'priorPayloadSha256' then raise exception 'LPG_PLATTS_PRIOR_REFERENCE_MISMATCH';end if;
 select version into event_before from public.rona_admin_operations_invalidation_v1 where domain='LPG_REFERENCE_PUBLICATIONS' for update;
 if not found then raise exception 'LPG_REFERENCE_EVENT_NOT_READY';end if;
 insert into portal_private.lpg_market_reference_publications_v1(payload,payload_sha256,owner_approval_reference,source_review_reference,publication_authority,actor_database_role,actor_database_session_role,worker_approval_proof,worker_approval_sha256)
 values(p_payload,p_sha,p_proof->>'ownerScopeReference',p_proof->>'sourceReviewReference','TRUSTED_POSTGRES_VOICE_SCOPE',current_user,session_user,p_proof,p_proof_sha) returning publication_revision into revision;
 select version into event_after from public.rona_admin_operations_invalidation_v1 where domain='LPG_REFERENCE_PUBLICATIONS';
 if event_after is distinct from event_before+1 then raise exception 'LPG_REFERENCE_EVENT_NOT_READY';end if;
 return revision;
end $f$;
revoke all on function portal_private.lpg_market_reference_publish_platts_worker_v3(jsonb,text,jsonb,text,boolean) from public,anon,authenticated,service_role;

commit;
