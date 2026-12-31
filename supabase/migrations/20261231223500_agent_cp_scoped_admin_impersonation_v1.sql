begin;
-- Narrow owner-approved extension of existing target-bound impersonation for
-- personalized CP only. No changes to grants, price data or other routes.
alter table portal_private.agent_cp_jobs_v1 add column request_impersonation_id uuid references portal_private.admin_impersonation_sessions(id) on delete restrict,
 add column request_subject_mode text,
 add column request_effective_user_key uuid references portal_private.portal_users(id) on delete restrict,
 add constraint agent_cp_request_actor_provenance_v2 check(
  (request_impersonation_id is null and request_subject_mode is null and request_effective_user_key is null)
  or (request_impersonation_id is not null and request_subject_mode in ('ADMIN_ENTITY','PORTAL_USER') and request_effective_user_key is not null and (request_subject_mode<>'ADMIN_ENTITY' or request_effective_user_key=actor_user_key))
 );
-- Called only by the trusted authenticated Portal Edge DB user. The existing
-- opaque token/tab authentication is still mandatory there; this independently
-- rechecks the exact stored actor/session/effective subject/target, not inputs
-- supplied by the browser or a generic admin role alone.
create function portal_private.agent_cp_impersonation_scope_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_imp uuid,p_target uuid,p_effective uuid)
returns table(agent_person_key uuid,subject_mode text,correlation_id uuid) language sql stable security definer set search_path=pg_catalog,portal_private as $f$
 select ac.agent_person_key,m.subject_mode,ais.correlation_id
 from portal_private.admin_impersonation_sessions ais
 join portal_private.portal_users effective on effective.id=ais.effective_portal_user_id
 cross join lateral (select coalesce(ais.metadata->>'subjectMode','PORTAL_USER') subject_mode) m
 cross join lateral portal_private.resolve_portal_auth(p_auth,p_sid) z
 join auth.sessions auth_session on auth_session.id=p_sid and auth_session.user_id=p_auth and (auth_session.not_after is null or auth_session.not_after>clock_timestamp())
 cross join lateral portal_private.risk_monitor_agent_card_scope_v7(p_effective,p_target,m.subject_mode='ADMIN_ENTITY') sc
 join portal_private.agent_card_profiles_v1 ac on ac.id=sc.agent_card_id and ac.agent_person_key=p_target
 where ais.id=p_imp and ais.actor_admin_portal_user_id=p_actor and ais.actor_admin_auth_user_id=p_auth and ais.actor_admin_session_id=p_sid
 and ais.effective_portal_user_id=p_effective and ais.effective_role::text='AGENT' and ais.target_agent_person_key=p_target and ais.target_client_key is null
 and ais.status='ACTIVE' and ais.ended_at is null and ais.expires_at>clock_timestamp() and ais.started_at<=clock_timestamp()
 and z.portal_user_id=p_actor and z.session_allowed and 'ADMIN'=any(z.roles::text[])
 and effective.status='ACTIVE' and effective.authority_state='CONFIRMED' and effective.lifecycle_state='ACTIVE'
 and ((m.subject_mode='ADMIN_ENTITY' and p_effective=p_actor)
  or (m.subject_mode='PORTAL_USER' and exists(select 1 from portal_private.portal_user_roles er where er.user_id=p_effective and er.role::text='AGENT' and er.status='ACTIVE' and er.revoked_at is null)))
 and not portal_private.risk_monitor_agent_suspended_v1(sc.agent_card_id)
$f$;
revoke all on function portal_private.agent_cp_impersonation_scope_v1(uuid,uuid,uuid,uuid,uuid,uuid) from public,anon,authenticated,service_role;
create function portal_private.agent_cp_impersonated_request_v1(p_user uuid,p_auth uuid,p_sid uuid,p_imp uuid,p_target uuid,p_effective uuid,p_request uuid,p_published timestamptz,p_selector jsonb,p_company text,p_title text,p_name text) returns jsonb language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare agent uuid;pub portal_private.formula_price_publications_v1%rowtype;pol portal_private.agent_cp_policy_v1%rowtype;offer jsonb;k text;old_key text;ev uuid;event_name text;tid text;sc record;created boolean:=false;
begin
 select * into sc from portal_private.agent_cp_impersonation_scope_v1(p_user,p_auth,p_sid,p_imp,p_target,p_effective);agent:=sc.agent_person_key;if agent is null then raise exception 'AGENT_CP_SCOPE_DENIED';end if;
 if p_request is null or p_company is null or p_title is null or p_name is null or p_company<>btrim(p_company) or p_title<>btrim(p_title) or p_name<>btrim(p_name) or length(p_company) not between 2 and 180 or length(p_title) not between 2 and 100 or length(p_name) not between 2 and 140 or p_company~'[[:cntrl:]<>]' or p_title~'[[:cntrl:]<>]' or p_name~'[[:cntrl:]<>]' then raise exception 'AGENT_CP_INVALID_INPUT';end if;
 perform pg_advisory_xact_lock(hashtextextended('RONA_FORMULA_PRICE_PUBLICATION_V1',0));
 -- Hold the verified session row through the atomic request commit. A
 -- concurrent end/revoke cannot slip between the final check and insert.
 perform 1 from portal_private.admin_impersonation_sessions where id=p_imp for share;
 perform 1 from auth.sessions where id=p_sid and user_id=p_auth for share;
 select * into sc from portal_private.agent_cp_impersonation_scope_v1(p_user,p_auth,p_sid,p_imp,p_target,p_effective);if not found or agent is distinct from sc.agent_person_key then raise exception 'AGENT_CP_SCOPE_DENIED';end if;
 select * into pub from portal_private.formula_price_publications_v1 order by publication_revision desc limit 1;
 if not found or p_published is distinct from pub.published_at or not('AGENT'=any(pub.audience)) then raise exception 'AGENT_CP_STALE_PUBLICATION';end if;
 select portal_private.formula_price_sale_projection_v1(x) into offer from jsonb_array_elements(pub.items) x where portal_private.formula_price_sale_projection_v1(x)=p_selector and (x->>'validFrom')::date<=(now() at time zone 'Asia/Bishkek')::date and (x->>'validTo')::date>=(now() at time zone 'Asia/Bishkek')::date;
 if offer is null then raise exception 'AGENT_CP_OFFER_UNAVAILABLE';end if;
 select * into pol from portal_private.agent_cp_policy_v1 where active for share;if not found or not portal_private.agent_cp_policy_valid_v1(pol.policy,pol.standard_version) then raise exception 'AGENT_CP_CANONICAL_POLICY_REQUIRED';end if;
 k:=portal_private.agent_cp_sha_v1(jsonb_build_object('kind','AGENT_CP_PERSONAL_REQUEST_V1','agent',agent,'publication',pub.publication_revision,'offer',offer,'company',p_company,'title',p_title,'name',p_name));
 select job_key into old_key from portal_private.agent_cp_request_replays_v1 r where r.agent_person_key=agent and r.request_id=p_request;
 if old_key is not null and old_key<>k then raise exception 'AGENT_CP_IDEMPOTENCY_CONFLICT';end if;
 -- A later policy change must not silently reuse the same request with
 -- different master/unsigned bytes or allocate a duplicate registry number.
 if exists(select 1 from portal_private.agent_cp_jobs_v1 where job_key=k and policy_id is distinct from pol.policy_id) then raise exception 'AGENT_CP_CANONICAL_POLICY_REQUIRED';end if;
 if not exists(select 1 from portal_private.agent_cp_jobs_v1 where job_key=k) then
 created:=true;
 insert into portal_private.agent_cp_jobs_v1(job_key,source_fingerprint,agent_person_key,actor_user_key,publication_revision,company,recipient_title,recipient_name,product,sale_sha256,offers,valid_until,policy_id,approval_reference,request_impersonation_id,request_subject_mode,request_effective_user_key)
 values(k,pub.fingerprint,agent,p_user,pub.publication_revision,p_company,p_title,p_name,offer->>'product',portal_private.agent_cp_sha_v1(jsonb_build_array(offer)),jsonb_build_array(offer),(offer->>'validTo')::date,pol.policy_id,'EXPLICIT_ADMIN_IMPERSONATION_CP_REQUEST',p_imp,sc.subject_mode,p_effective);
 -- Existing event outbox carries an opaque request reference only. Existing
 -- staff routing is explicitly specialized below; no external dispatch.
 event_name:='PORTAL-EVT-'||replace(gen_random_uuid()::text,'-','');
 insert into portal_private.portal_reverse_events(event_id,idempotency_key,actor_user_id,actor_auth_user_id,actor_role,agent_person_key,event_type,authority_domain,authority_target_type,authority_target_id,payload,processing_state,acknowledgement_state,request_id,correlation_id,source_version,source_timestamp,authority_state,lifecycle_state)
 values(event_name,'AGENT-CP-'||k,p_user,p_auth,'ADMIN',agent,'AGENT_PERSONAL_CP_REQUEST','AGENT_COMMERCIAL_PROPOSAL','COMMERCIAL_PROPOSAL',k,jsonb_build_object('requestKey',k,'impersonationSessionId',p_imp,'effectiveRole','AGENT'),'RECEIVED','PENDING',p_request,sc.correlation_id,'AGENT_PERSONAL_CP_REQUEST_V1',now(),'SOURCE_RECEIVED','ACTIVE') returning id into ev;
 -- Assistant's established staff-task inbox (not a fabricated model identity).
 -- Both tasks refer to ONE job; only trusted worker lease can issue the file.
 tid:='TASK-AGENT-CP-ASST-'||k;
 insert into portal_private.staff_tasks(task_id,title,description,status,priority,authority_domain,assigned_functional_role,source_type,source_object_id,source_version,qa_only,created_by)
 values(tid,'Подготовка адресного коммерческого предложения','Единая задача КП: '||k,'NEW','NORMAL','AGENT_COMMERCIAL_PROPOSAL','ASSISTANT','AGENT_PERSONAL_CP_REQUEST',k,'AGENT_PERSONAL_CP_REQUEST_V1',false,p_user);
 end if;
 insert into portal_private.agent_cp_request_replays_v1 values(agent,p_request,k) on conflict do nothing;
 -- Exact committed action audit preserves the actual administrator even
 -- on idempotent replay of a request first created by the target Agent.
 insert into portal_private.admin_impersonation_events(impersonation_session_id,actor_admin_portal_user_id,actor_admin_auth_user_id,actor_admin_session_id,effective_portal_user_id,effective_role,target_agent_person_key,request_id,correlation_id,method,route,action,result,metadata)
 values(p_imp,p_user,p_auth,p_sid,p_effective,'AGENT',agent,p_request,sc.correlation_id,'POST','/v1/agent/commercial-proposal-request','AGENT_CP_REQUEST',case when created then 'COMMITTED' else 'IDEMPOTENT_REPLAY' end,jsonb_build_object('requestKey',k,'subject_mode',sc.subject_mode,'effective_role','AGENT'));
 return jsonb_build_object('source','AGENT_CP_REQUEST_V1','key',k,'state','ACCEPTED');
end $f$;
revoke all on function portal_private.agent_cp_impersonated_request_v1(uuid,uuid,uuid,uuid,uuid,uuid,uuid,timestamptz,jsonb,text,text,text) from public,anon,authenticated,service_role;
create function portal_private.agent_cp_impersonated_list_v1(p_user uuid,p_auth uuid,p_sid uuid,p_imp uuid,p_target uuid,p_effective uuid) returns jsonb language sql stable security definer set search_path=pg_catalog,portal_private as $f$
 select case when a.agent is null then null else jsonb_build_object('source','AGENT_CP_LIST_V1','publishedAt',p.published_at,'items',coalesce((select jsonb_agg(jsonb_build_object('key',j.job_key,'offer',j.offers->0,'filename',f.filename,'company',j.company,'title',j.recipient_title,'name',j.recipient_name) order by j.prepared_at desc) from portal_private.agent_cp_jobs_v1 j join portal_private.agent_cp_artifacts_v1 f using(job_key) where j.agent_person_key=a.agent and j.publication_revision=p.publication_revision and portal_private.agent_cp_artifact_current_v1(j.job_key)),'[]'::jsonb)) end
 from (select (select agent_person_key from portal_private.agent_cp_impersonation_scope_v1(p_user,p_auth,p_sid,p_imp,p_target,p_effective)) agent) a left join lateral(select publication_revision,published_at from portal_private.formula_price_publications_v1 order by publication_revision desc limit 1) p on true
$f$;
revoke all on function portal_private.agent_cp_impersonated_list_v1(uuid,uuid,uuid,uuid,uuid,uuid) from public,anon,authenticated,service_role;
create function portal_private.agent_cp_impersonated_file_v1(p_user uuid,p_auth uuid,p_sid uuid,p_imp uuid,p_target uuid,p_effective uuid,p_key text) returns jsonb language sql stable security definer set search_path=pg_catalog,portal_private as $f$
 select jsonb_build_object('source','FORMULA_PRICE_PUBLISHED_PASSPORT_V1','filename',f.filename,'sha256',f.pdf_sha256,'expectedBytes',f.expected_bytes,'bytes64',encode(f.pdf,'base64')) from portal_private.agent_cp_jobs_v1 j join portal_private.agent_cp_artifacts_v1 f using(job_key) where j.job_key=p_key and j.agent_person_key=(select agent_person_key from portal_private.agent_cp_impersonation_scope_v1(p_user,p_auth,p_sid,p_imp,p_target,p_effective)) and j.publication_revision=(select max(publication_revision) from portal_private.formula_price_publications_v1) and portal_private.agent_cp_artifact_current_v1(j.job_key)
$f$;
revoke all on function portal_private.agent_cp_impersonated_file_v1(uuid,uuid,uuid,uuid,uuid,uuid,text) from public,anon,authenticated,service_role;
-- An explicitly approved durable request remains target-bound when the
-- administrator later exits the preview. Revalidate current target cooperation
-- and card on every worker operation; no later session is substituted.
create or replace function portal_private.agent_cp_job_cooperation_v1(p_job text) returns boolean language sql stable security definer set search_path=pg_catalog,portal_private as $f$
 select exists(select 1 from portal_private.agent_cp_jobs_v1 j
 cross join lateral portal_private.risk_monitor_agent_card_scope_v7(coalesce(j.request_effective_user_key,j.actor_user_key),j.agent_person_key,coalesce(j.request_subject_mode='ADMIN_ENTITY',false)) sc
 join portal_private.agent_card_profiles_v1 ac on ac.id=sc.agent_card_id and ac.agent_person_key=j.agent_person_key
 where j.job_key=p_job and not portal_private.risk_monitor_agent_suspended_v1(sc.agent_card_id))
$f$;
revoke all on function portal_private.agent_cp_job_cooperation_v1(text) from public,anon,authenticated,service_role;
commit;
