-- Read-only additive current CP notice identity; one job/row/registry/file route unchanged.
-- Do not expose the selected PDF hash or registry identity in the list.
-- Existing authorization, exact selected artifact and publication guards are retained.
begin;
CREATE OR REPLACE FUNCTION portal_private.agent_cp_list_v1(p_user uuid, p_auth uuid, p_sid uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'portal_private'
AS $function$
 select case when a.agent is null then null else jsonb_build_object('source','AGENT_CP_LIST_V1','publishedAt',p.published_at,'items',coalesce((select jsonb_agg(jsonb_build_object('key',j.job_key,'offer',j.offers->0,'filename',f.filename,'noticeRevision',case when exists(select 1 from portal_private.agent_cp_corrective_revisions_v1 c where c.job_key=j.job_key and c.pdf_sha256=f.pdf_sha256) then portal_private.agent_cp_sha_v1(jsonb_build_array('AGENT_CP_NOTICE_REVISION_V1',j.job_key,f.pdf_sha256)) else 'original' end,'company',j.company,'title',j.recipient_title,'name',j.recipient_name) order by j.prepared_at desc) from portal_private.agent_cp_jobs_v1 j join lateral portal_private.agent_cp_selected_artifact_v1(j.job_key) f on true where j.agent_person_key=a.agent and j.publication_revision=p.publication_revision),'[]'::jsonb)) end
 from (select portal_private.agent_cp_direct_scope_v1(p_user,p_auth,p_sid) agent) a left join lateral(select publication_revision,published_at from portal_private.formula_price_publications_v1 order by publication_revision desc limit 1) p on true
$function$;
CREATE OR REPLACE FUNCTION portal_private.agent_cp_impersonated_list_v1(p_user uuid, p_auth uuid, p_sid uuid, p_imp uuid, p_target uuid, p_effective uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'portal_private'
AS $function$
 select case when a.agent is null then null else jsonb_build_object('source','AGENT_CP_LIST_V1','publishedAt',p.published_at,'items',coalesce((select jsonb_agg(jsonb_build_object('key',j.job_key,'offer',j.offers->0,'filename',f.filename,'noticeRevision',case when exists(select 1 from portal_private.agent_cp_corrective_revisions_v1 c where c.job_key=j.job_key and c.pdf_sha256=f.pdf_sha256) then portal_private.agent_cp_sha_v1(jsonb_build_array('AGENT_CP_NOTICE_REVISION_V1',j.job_key,f.pdf_sha256)) else 'original' end,'company',j.company,'title',j.recipient_title,'name',j.recipient_name) order by j.prepared_at desc) from portal_private.agent_cp_jobs_v1 j join lateral portal_private.agent_cp_selected_artifact_v1(j.job_key) f on true where j.agent_person_key=a.agent and j.publication_revision=p.publication_revision),'[]'::jsonb)) end
 from (select (select agent_person_key from portal_private.agent_cp_impersonation_scope_v1(p_user,p_auth,p_sid,p_imp,p_target,p_effective)) agent) a left join lateral(select publication_revision,published_at from portal_private.formula_price_publications_v1 order by publication_revision desc limit 1) p on true
$function$;
commit;
