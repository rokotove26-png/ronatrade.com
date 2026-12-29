begin;
-- Explicit lightweight public search screening; no claim of exhaustive official clearance.
create or replace function portal_private.risk_monitor_record_v1(p_kind text,p_card_id uuid,p_identity_hash text,p_checked_at timestamptz,p_checks jsonb,p_findings jsonb)
returns jsonb language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $fn$
declare t record;old_result record; category text; detail jsonb; e jsonb; case_id text; s text; observed timestamptz; prior record; existing_count int;
begin
 if p_kind not in ('client','agent') or p_card_id is null or p_identity_hash is null or p_identity_hash !~ '^[0-9a-f]{64}$' or p_checked_at is null or p_checked_at<now()-interval '36 hours' or p_checked_at>now()+interval '5 minutes' then raise exception 'INVALID_RISK_MONITOR_TARGET_OR_TIME' using errcode='22023';end if;
 -- A single worker may write only saved current-directory card UUIDs with the current exact fingerprint.
 perform pg_advisory_xact_lock(hashtextextended('RISK_MONITOR:'||p_kind||':'||p_card_id::text,0));
 select * into t from portal_private.risk_monitor_targets_v1() x where x.kind=p_kind and x.card_id=p_card_id;
 if not found or t.identity_hash is distinct from p_identity_hash then raise exception 'RISK_MONITOR_IDENTITY_CHANGED_OR_INACTIVE' using errcode='22023';end if;
 select * into old_result from portal_private.risk_monitor_results_v1 r where r.kind=p_kind and r.card_id=p_card_id for update;
 if found and old_result.checked_at>=p_checked_at then raise exception 'RISK_MONITOR_CHECK_NOT_NEWER' using errcode='22023';end if;
 if p_checks is null or jsonb_typeof(p_checks)<>'object' or octet_length(p_checks::text)>6000 or not(p_checks?'ENFORCEMENT' and p_checks?'DEFENDANT_CASE') or (select count(*) from jsonb_object_keys(p_checks))<>2 then raise exception 'INVALID_RISK_MONITOR_CHECKS' using errcode='22023';end if;
 if p_findings is null or jsonb_typeof(p_findings)<>'array' or jsonb_array_length(p_findings)>50 or octet_length(p_findings::text)>40000 then raise exception 'INVALID_RISK_MONITOR_FINDINGS' using errcode='22023';end if;
 foreach category in array array['ENFORCEMENT','DEFENDANT_CASE'] loop
  detail:=p_checks->category;s:=detail->>'status';
  if jsonb_typeof(detail)<>'object' or not(detail ?& array['status','sourceUrl','observedAt','coverage','identityMatch']) or (select count(*) from jsonb_object_keys(detail))<>5 or jsonb_typeof(detail->'status')<>'string' or jsonb_typeof(detail->'coverage')<>'string' or jsonb_typeof(detail->'identityMatch')<>'string' or jsonb_typeof(detail->'observedAt')<>'string' or jsonb_typeof(detail->'sourceUrl') not in ('string','null') or s not in ('CONFIRMED_NEGATIVE','CONFIRMED_ACTIVE','UNAVAILABLE','UNSUPPORTED','IDENTITY_NOT_CONFIRMED','NOT_AUTHORIZED','NOT_CHECKED','SCREENED_NO_SIGNAL') or detail->>'coverage' not in ('FULL','PARTIAL','NONE') or detail->>'identityMatch' not in ('EXACT','UNCERTAIN','NONE') then raise exception 'INVALID_RISK_MONITOR_CHECK_DETAIL' using errcode='22023';end if;
  if detail->>'observedAt' !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$' then raise exception 'INVALID_RISK_MONITOR_OBSERVED_AT' using errcode='22023';end if;
  begin observed:=(detail->>'observedAt')::timestamptz; exception when others then raise exception 'INVALID_RISK_MONITOR_OBSERVED_AT' using errcode='22023';end;
  if observed>p_checked_at+interval '5 minutes' or observed<p_checked_at-interval '24 hours' then raise exception 'INVALID_RISK_MONITOR_OBSERVED_AT' using errcode='22023';end if;
  if detail->>'sourceUrl' is not null and not portal_private.risk_monitor_source_url_v1(t.country,category,detail->>'sourceUrl') then raise exception 'RISK_MONITOR_SOURCE_NOT_OFFICIAL' using errcode='22023';end if;
  if s in ('CONFIRMED_NEGATIVE','CONFIRMED_ACTIVE') and (nullif(btrim(t.legal_name),'') is null or nullif(btrim(t.country),'') is null or (t.party_kind='LEGAL_ENTITY' and nullif(btrim(t.tax_identifier),'') is null and nullif(btrim(t.registration_identifier),'') is null)) then raise exception 'RISK_MONITOR_MINIMUM_IDENTITY_REQUIRED' using errcode='22023';end if;
  if s='SCREENED_NO_SIGNAL' and (detail->>'coverage'<>'PARTIAL' or detail->>'identityMatch'<>'NONE' or detail->>'sourceUrl' is not null or nullif(btrim(t.legal_name),'') is null or nullif(btrim(t.country),'') is null or (t.party_kind='LEGAL_ENTITY' and nullif(btrim(t.tax_identifier),'') is null and nullif(btrim(t.registration_identifier),'') is null)) then raise exception 'RISK_MONITOR_SCREENING_REQUIRES_SEARCH_SCOPE' using errcode='22023';end if;
  if s='CONFIRMED_NEGATIVE' and (detail->>'coverage'<>'FULL' or detail->>'identityMatch'<>'EXACT' or detail->>'sourceUrl' is null) then raise exception 'RISK_MONITOR_NEGATIVE_REQUIRES_FULL_EXACT_OFFICIAL_CHECK' using errcode='22023';end if;
  if s='CONFIRMED_ACTIVE' and (detail->>'coverage' not in ('FULL','PARTIAL') or detail->>'identityMatch'<>'EXACT' or detail->>'sourceUrl' is null) then raise exception 'RISK_MONITOR_POSITIVE_REQUIRES_EXACT_OFFICIAL_CHECK' using errcode='22023';end if;
 end loop;
 for e in select value from jsonb_array_elements(p_findings) loop
  category:=e->>'kind';case_id:=upper(e->>'caseKey');s:=e->>'state';
  if jsonb_typeof(e)<>'object' or not(e ?& array['kind','caseKey','sourceUrl','observedAt','state','identityMatch']) or (select count(*) from jsonb_object_keys(e))<>6 or jsonb_typeof(e->'kind')<>'string' or jsonb_typeof(e->'caseKey')<>'string' or jsonb_typeof(e->'sourceUrl')<>'string' or jsonb_typeof(e->'observedAt')<>'string' or jsonb_typeof(e->'state')<>'string' or jsonb_typeof(e->'identityMatch')<>'string' or category not in ('ENFORCEMENT','DEFENDANT_CASE') or s not in ('ACTIVE','CLOSED') or e->>'identityMatch' is distinct from 'EXACT' or case_id !~ '^[[:alnum:]][[:alnum:]./_()-]{0,119}$' or case_id !~ '[0-9]' or case_id ~ '^[0-9]{10,}$' then raise exception 'INVALID_RISK_MONITOR_FINDING' using errcode='22023';end if;
  if not portal_private.risk_monitor_source_url_v1(t.country,category,e->>'sourceUrl') then raise exception 'RISK_MONITOR_SOURCE_NOT_OFFICIAL' using errcode='22023';end if;
  if e->>'observedAt' !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$' then raise exception 'INVALID_RISK_MONITOR_OBSERVED_AT' using errcode='22023';end if;
  begin observed:=(e->>'observedAt')::timestamptz;exception when others then raise exception 'INVALID_RISK_MONITOR_OBSERVED_AT' using errcode='22023';end;
  if observed>p_checked_at+interval '5 minutes' or observed<p_checked_at-interval '24 hours' then raise exception 'INVALID_RISK_MONITOR_OBSERVED_AT' using errcode='22023';end if;
  if s='ACTIVE' and p_checks#>>array[category,'status'] is distinct from 'CONFIRMED_ACTIVE' then raise exception 'RISK_MONITOR_ACTIVE_FINDING_REQUIRES_CONFIRMED_ACTIVE_CHECK' using errcode='22023';end if;
  select count(*) into existing_count from jsonb_array_elements(p_findings) z where z->>'kind'=category and upper(z->>'caseKey')=case_id;
  if existing_count<>1 then raise exception 'DUPLICATE_RISK_MONITOR_CASE' using errcode='22023';end if;
  -- The check time may be new even when an official source hands back cached observations.
  -- Compare the observation chronology of this exact identity/case before any writes.
  select * into prior from portal_private.risk_monitor_findings_v1 f where f.kind=p_kind and f.card_id=p_card_id and f.finding_kind=category and f.case_key=case_id and f.identity_hash=p_identity_hash;
  if s='ACTIVE' then
   if found and (observed<prior.observed_at or (prior.state='CLOSED' and observed<=prior.closed_observed_at)) then raise exception 'RISK_MONITOR_ACTIVE_OBSERVATION_OUT_OF_ORDER' using errcode='22023';end if;
  else
   if not found or prior.state<>'ACTIVE' or observed<prior.observed_at then raise exception 'RISK_MONITOR_CLOSURE_REQUIRES_EXACT_PRIOR_ACTIVE_CASE' using errcode='22023';end if;
  end if;
 end loop;
 foreach category in array array['ENFORCEMENT','DEFENDANT_CASE'] loop
  if p_checks#>>array[category,'status']='CONFIRMED_ACTIVE' and not exists(select 1 from jsonb_array_elements(p_findings) z where z->>'kind'=category and z->>'state'='ACTIVE') then raise exception 'RISK_MONITOR_POSITIVE_WITHOUT_FINDING' using errcode='22023';end if;
 end loop;
 insert into portal_private.risk_monitor_results_v1(kind,card_id,client_key,agent_card_key,identity_hash,checked_at,checks)
 values(p_kind,p_card_id,case when p_kind='client' then p_card_id end,case when p_kind='agent' then p_card_id end,p_identity_hash,p_checked_at,p_checks)
 on conflict(kind,card_id) do update set identity_hash=excluded.identity_hash,checked_at=excluded.checked_at,checks=excluded.checks;
 for e in select value from jsonb_array_elements(p_findings) loop
  category:=e->>'kind';case_id:=upper(e->>'caseKey');observed:=(e->>'observedAt')::timestamptz;
  if e->>'state'='ACTIVE' then
   insert into portal_private.risk_monitor_findings_v1 as stored(kind,card_id,finding_kind,case_key,identity_hash,state,source_url,first_observed_at,observed_at)
   values(p_kind,p_card_id,category,case_id,p_identity_hash,'ACTIVE',e->>'sourceUrl',observed,observed)
   on conflict(kind,card_id,identity_hash,finding_kind,case_key) do update set state='ACTIVE',source_url=excluded.source_url,observed_at=excluded.observed_at,closure_url=null,closed_observed_at=null
   where excluded.observed_at>stored.observed_at and (stored.closed_observed_at is null or excluded.observed_at>stored.closed_observed_at);
  else
   update portal_private.risk_monitor_findings_v1 f set state='CLOSED',closure_url=e->>'sourceUrl',closed_observed_at=observed
   where f.kind=p_kind and f.card_id=p_card_id and f.finding_kind=category and f.case_key=case_id and f.state='ACTIVE' and f.identity_hash=p_identity_hash;
  end if;
 end loop;
 return jsonb_build_object('ok',true,'kind',p_kind,'cardId',p_card_id,'checkedAt',p_checked_at,'activeFindings',(select count(*) from portal_private.risk_monitor_findings_v1 f where f.kind=p_kind and f.card_id=p_card_id and f.identity_hash=p_identity_hash and f.state='ACTIVE'));
end
$fn$;
revoke all on function portal_private.risk_monitor_record_v1(text,uuid,text,timestamptz,jsonb,jsonb) from public,anon,authenticated;
grant execute on function portal_private.risk_monitor_record_v1(text,uuid,text,timestamptz,jsonb,jsonb) to service_role;
create or replace function portal_private.risk_monitor_projection_v1()
returns jsonb language sql stable security definer set search_path=pg_catalog,portal_private as $fn$
 with entries as (
  select t.kind,t.display_id id,r.checked_at,case when jsonb_array_length(coalesce(f.findings,'[]'::jsonb))>0 then 'RISK'
  when nullif(btrim(t.legal_name),'') is null or nullif(btrim(t.country),'') is null or (t.party_kind='LEGAL_ENTITY' and nullif(btrim(t.tax_identifier),'') is null and nullif(btrim(t.registration_identifier),'') is null) then 'INCOMPLETE'
  when r.checked_at is null then 'PENDING'
  when r.identity_hash is distinct from t.identity_hash or r.checked_at<now()-interval '36 hours'
   or (r.checks#>>'{ENFORCEMENT,observedAt}')::timestamptz<now()-interval '36 hours' or (r.checks#>>'{DEFENDANT_CASE,observedAt}')::timestamptz<now()-interval '36 hours' then 'INCOMPLETE'
  when ((r.checks#>>'{ENFORCEMENT,status}'='CONFIRMED_NEGATIVE' and r.checks#>>'{ENFORCEMENT,coverage}'='FULL' and r.checks#>>'{ENFORCEMENT,identityMatch}'='EXACT') or (r.checks#>>'{ENFORCEMENT,status}'='SCREENED_NO_SIGNAL' and r.checks#>>'{ENFORCEMENT,coverage}'='PARTIAL' and r.checks#>>'{ENFORCEMENT,identityMatch}'='NONE'))
   and ((r.checks#>>'{DEFENDANT_CASE,status}'='CONFIRMED_NEGATIVE' and r.checks#>>'{DEFENDANT_CASE,coverage}'='FULL' and r.checks#>>'{DEFENDANT_CASE,identityMatch}'='EXACT') or (r.checks#>>'{DEFENDANT_CASE,status}'='SCREENED_NO_SIGNAL' and r.checks#>>'{DEFENDANT_CASE,coverage}'='PARTIAL' and r.checks#>>'{DEFENDANT_CASE,identityMatch}'='NONE')) then 'CLEAR'
  else 'INCOMPLETE' end status,coalesce(f.findings,'[]'::jsonb) findings
  from portal_private.risk_monitor_targets_v1() t left join portal_private.risk_monitor_results_v1 r on r.kind=t.kind and r.card_id=t.card_id
  left join lateral (select jsonb_agg(jsonb_build_object('kind',ff.finding_kind,'label',case when ff.finding_kind='ENFORCEMENT' then 'Исполнительное производство № ' else 'Судебное дело № ' end||ff.case_key||case when ff.finding_kind='DEFENDANT_CASE' then ' (ответчик)' else '' end,'sourceUrl',ff.source_url,'observedAt',ff.observed_at) order by ff.observed_at desc,ff.finding_kind,ff.case_key) findings
   from portal_private.risk_monitor_findings_v1 ff where ff.kind=t.kind and ff.card_id=t.card_id and ff.identity_hash=t.identity_hash and ff.state='ACTIVE') f on true
 ), group_summary as (
  select k.kind,case when count(e.kind)=0 or bool_and(e.status='PENDING') then 'PENDING'
   when bool_or(e.status='RISK') then 'RISK' when bool_and(e.status='CLEAR') then 'CLEAR' else 'INCOMPLETE' end status,
   case when count(e.kind)>0 and count(e.checked_at)=count(e.kind) then min(e.checked_at) end checked_at
  from (values('client'::text),('agent'::text)) k(kind) left join entries e on e.kind=k.kind group by k.kind
 )
 select jsonb_build_object('checkedAt',case when count(*)>0 and count(checked_at)=count(*) then min(checked_at) end,
 'companies',(select jsonb_build_object('status',status,'checkedAt',checked_at) from group_summary where kind='client'),
 'agents',(select jsonb_build_object('status',status,'checkedAt',checked_at) from group_summary where kind='agent'),
 'items',coalesce(jsonb_agg(jsonb_build_object('kind',kind,'id',id,'status',status,'checkedAt',checked_at,'findings',findings) order by kind,id),'[]'::jsonb)) from entries
$fn$;
revoke all on function portal_private.risk_monitor_projection_v1() from public,anon,authenticated;
grant execute on function portal_private.risk_monitor_projection_v1() to service_role;
commit;
