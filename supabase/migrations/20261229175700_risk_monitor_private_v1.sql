begin;
-- Owner-requested daily public legal-risk monitoring, existing current directory cards, including saved drafts.
-- No mutation to commercial, access, KYC, contractual, or financial authority.
create table if not exists portal_private.risk_monitor_results_v1 (
 kind text not null check(kind in ('client','agent')),
 card_id uuid not null,
 client_key uuid references portal_private.clients(id) on delete cascade,
 agent_card_key uuid references portal_private.agent_card_profiles_v1(id) on delete cascade,
 identity_hash text not null check(identity_hash ~ '^[0-9a-f]{64}$'),
 checked_at timestamptz not null,
 checks jsonb not null check(jsonb_typeof(checks)='object' and octet_length(checks::text)<=6000),
 primary key(kind,card_id),
 check((kind='client' and client_key is not null and client_key=card_id and agent_card_key is null) or
       (kind='agent' and agent_card_key is not null and agent_card_key=card_id and client_key is null))
);
create table if not exists portal_private.risk_monitor_findings_v1 (
 kind text not null,
 card_id uuid not null,
 finding_kind text not null check(finding_kind in ('ENFORCEMENT','DEFENDANT_CASE')),
 case_key text not null check(length(case_key) between 1 and 120),
 identity_hash text not null check(identity_hash ~ '^[0-9a-f]{64}$'),
 state text not null check(state in ('ACTIVE','CLOSED')),
 source_url text not null check(length(source_url) between 1 and 500),
 first_observed_at timestamptz not null,
 observed_at timestamptz not null,
 closure_url text check(length(closure_url)<=500),
 closed_observed_at timestamptz,
 primary key(kind,card_id,identity_hash,finding_kind,case_key),
 foreign key(kind,card_id) references portal_private.risk_monitor_results_v1(kind,card_id) on delete cascade,
 check((state='ACTIVE' and closure_url is null and closed_observed_at is null) or (state='CLOSED' and closure_url is not null and closed_observed_at is not null))
);
alter table portal_private.risk_monitor_results_v1 enable row level security;
alter table portal_private.risk_monitor_findings_v1 enable row level security;
revoke all on portal_private.risk_monitor_results_v1,portal_private.risk_monitor_findings_v1 from public,anon,authenticated,service_role;
comment on table portal_private.risk_monitor_results_v1 is 'Private identity-bound public-source checks; no credentials, personal IDs or commercial facts.';
comment on table portal_private.risk_monitor_findings_v1 is 'Verified exact active court/enforcement case keys; closure only via explicit official evidence.';

create or replace function portal_private.risk_monitor_targets_v1()
returns table(kind text,card_id uuid,display_id text,identity_hash text,party_kind text,country text,legal_name text,tax_identifier text,registration_identifier text)
language sql stable security definer set search_path=pg_catalog,portal_private as $fn$
 with targets as (
  select 'client'::text kind,c.id card_id,c.client_id display_id,'LEGAL_ENTITY'::text party_kind,c.registration_country country,c.legal_name,c.tax_identifier,c.registration_identifier
  from portal_private.clients c join portal_private.client_card_profiles cp on cp.client_key=c.id
  where c.lifecycle_state::text in ('ACTIVE','DRAFT') and c.authority_state::text not in ('REJECTED','SUPERSEDED')
  union all
  select 'agent',ac.id,ac.id::text,ac.agent_kind,ac.country,case when ac.agent_kind='LEGAL_ENTITY' then le.legal_name else ap.full_name end,
   case when ac.agent_kind='LEGAL_ENTITY' then le.tax_identifier else null end,case when ac.agent_kind='LEGAL_ENTITY' then le.registration_identifier else null end
  from portal_private.agent_card_profiles_v1 ac join portal_private.agent_persons ap on ap.id=ac.agent_person_key
  left join portal_private.agent_legal_entities le on le.id=ac.agent_legal_entity_key
  where ap.lifecycle_state::text in ('ACTIVE','DRAFT') and ap.authority_state::text not in ('REJECTED','SUPERSEDED')
   and (ac.agent_kind='INDIVIDUAL' or (le.id is not null and le.lifecycle_state::text in ('ACTIVE','DRAFT') and le.authority_state::text not in ('REJECTED','SUPERSEDED')))
 )
 select t.kind,t.card_id,t.display_id,encode(sha256(convert_to(jsonb_build_array(t.kind,t.card_id,t.party_kind,t.country,t.legal_name,t.tax_identifier,t.registration_identifier)::text,'UTF8')),'hex'),
  t.party_kind,t.country,t.legal_name,t.tax_identifier,t.registration_identifier from targets t order by t.kind,t.display_id
$fn$;
revoke all on function portal_private.risk_monitor_targets_v1() from public,anon,authenticated;
grant execute on function portal_private.risk_monitor_targets_v1() to service_role;

-- Official service allowlist by jurisdiction/category. No request URLs containing private query/search parameters.
create or replace function portal_private.risk_monitor_source_url_v1(p_country text,p_kind text,p_url text)
returns boolean language sql immutable security invoker set search_path=pg_catalog as $fn$
 with x as(select lower(btrim(coalesce(p_country,''))) country,lower(substring(p_url from '^https://([A-Za-z0-9.-]+)(?:/|$)')) host),y as (
 select host,case when country in ('ru','rus','russia','россия','российская федерация','рф') then 'RU'
 when country in ('kg','kgz','kyrgyzstan','kyrgyz republic','кыргызстан','киргизия','кыргызская республика','кр') then 'KG'
 when country in ('uz','uzb','uzbekistan','republic of uzbekistan','узбекистан','республика узбекистан') then 'UZ'
 when country in ('ae','are','uae','united arab emirates','объединённые арабские эмираты','объединенные арабские эмираты','оаэ') then 'AE' else '' end jurisdiction from x)
 select coalesce(length(p_url) between 9 and 500 and p_url ~ '^https://[A-Za-z0-9.-]+(/[A-Za-z0-9._~/-]*)?$' and host !~ '(^[.]|[.]$|[.][.])' and (
   (jurisdiction='RU' and ((p_kind='ENFORCEMENT' and (host='fssp.gov.ru' or host like '%.fssp.gov.ru')) or (p_kind='DEFENDANT_CASE' and (host='arbitr.ru' or host like '%.arbitr.ru' or host='sudrf.ru' or host like '%.sudrf.ru' or host='vsrf.ru' or host like '%.vsrf.ru' or host='mos-gorsud.ru' or host like '%.mos-gorsud.ru')))) or
   (jurisdiction='KG' and ((p_kind='ENFORCEMENT' and host in ('suddep.sot.kg','portal.tunduk.kg')) or (p_kind='DEFENDANT_CASE' and (host='sot.kg' or host like '%.sot.kg')))) or
   (jurisdiction='UZ' and ((p_kind='ENFORCEMENT' and (host='mib.uz' or host like '%.mib.uz' or host='my.gov.uz')) or (p_kind='DEFENDANT_CASE' and (host='sud.uz' or host like '%.sud.uz')))) or
   (jurisdiction='AE' and p_kind in ('ENFORCEMENT','DEFENDANT_CASE') and (host='moj.gov.ae' or host like '%.moj.gov.ae' or host='dc.gov.ae' or host like '%.dc.gov.ae' or host='adjd.gov.ae' or host like '%.adjd.gov.ae'))
 ),false) from y
$fn$;
revoke all on function portal_private.risk_monitor_source_url_v1(text,text,text) from public,anon,authenticated,service_role;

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
  if jsonb_typeof(detail)<>'object' or not(detail ?& array['status','sourceUrl','observedAt','coverage','identityMatch']) or (select count(*) from jsonb_object_keys(detail))<>5 or jsonb_typeof(detail->'status')<>'string' or jsonb_typeof(detail->'coverage')<>'string' or jsonb_typeof(detail->'identityMatch')<>'string' or jsonb_typeof(detail->'observedAt')<>'string' or jsonb_typeof(detail->'sourceUrl') not in ('string','null') or s not in ('CONFIRMED_NEGATIVE','CONFIRMED_ACTIVE','UNAVAILABLE','UNSUPPORTED','IDENTITY_NOT_CONFIRMED','NOT_AUTHORIZED','NOT_CHECKED') or detail->>'coverage' not in ('FULL','PARTIAL','NONE') or detail->>'identityMatch' not in ('EXACT','UNCERTAIN','NONE') then raise exception 'INVALID_RISK_MONITOR_CHECK_DETAIL' using errcode='22023';end if;
  if detail->>'observedAt' !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$' then raise exception 'INVALID_RISK_MONITOR_OBSERVED_AT' using errcode='22023';end if;
  begin observed:=(detail->>'observedAt')::timestamptz; exception when others then raise exception 'INVALID_RISK_MONITOR_OBSERVED_AT' using errcode='22023';end;
  if observed>p_checked_at+interval '5 minutes' or observed<p_checked_at-interval '24 hours' then raise exception 'INVALID_RISK_MONITOR_OBSERVED_AT' using errcode='22023';end if;
  if detail->>'sourceUrl' is not null and not portal_private.risk_monitor_source_url_v1(t.country,category,detail->>'sourceUrl') then raise exception 'RISK_MONITOR_SOURCE_NOT_OFFICIAL' using errcode='22023';end if;
  if s in ('CONFIRMED_NEGATIVE','CONFIRMED_ACTIVE') and (nullif(btrim(t.legal_name),'') is null or nullif(btrim(t.country),'') is null or (t.party_kind='LEGAL_ENTITY' and nullif(btrim(t.tax_identifier),'') is null and nullif(btrim(t.registration_identifier),'') is null)) then raise exception 'RISK_MONITOR_MINIMUM_IDENTITY_REQUIRED' using errcode='22023';end if;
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
  if s='CLOSED' then
   select * into prior from portal_private.risk_monitor_findings_v1 f where f.kind=p_kind and f.card_id=p_card_id and f.finding_kind=category and f.case_key=case_id and f.state='ACTIVE' and f.identity_hash=p_identity_hash;
   if not found or observed<prior.observed_at then raise exception 'RISK_MONITOR_CLOSURE_REQUIRES_EXACT_PRIOR_ACTIVE_CASE' using errcode='22023';end if;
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
   insert into portal_private.risk_monitor_findings_v1(kind,card_id,finding_kind,case_key,identity_hash,state,source_url,first_observed_at,observed_at)
   values(p_kind,p_card_id,category,case_id,p_identity_hash,'ACTIVE',e->>'sourceUrl',observed,observed)
   on conflict(kind,card_id,identity_hash,finding_kind,case_key) do update set state='ACTIVE',source_url=excluded.source_url,observed_at=excluded.observed_at,closure_url=null,closed_observed_at=null;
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
  when r.checks#>>'{ENFORCEMENT,status}'='CONFIRMED_NEGATIVE' and r.checks#>>'{DEFENDANT_CASE,status}'='CONFIRMED_NEGATIVE'
   and r.checks#>>'{ENFORCEMENT,coverage}'='FULL' and r.checks#>>'{DEFENDANT_CASE,coverage}'='FULL'
   and r.checks#>>'{ENFORCEMENT,identityMatch}'='EXACT' and r.checks#>>'{DEFENDANT_CASE,identityMatch}'='EXACT' then 'CLEAR'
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
