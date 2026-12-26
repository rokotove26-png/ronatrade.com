-- DRAFT ONLY: existing owner operations RPC. Apply only after staged authorization,
-- release review, serialized migration lock and independent rollback test.
-- No data mutation, no new grants/tables/functions. Preserve all prior fields.
begin;
do $cockpit_migration$
declare
  v_old constant text := $anchor$'actions',ap.actions,$anchor$;
  v_new constant text := $projection$'actions',ap.actions,
  'ownerTaskCockpit',(
    with owner_gate as materialized (
      select portal_private.owner_r1_actor('ADMIN') as actor_id
    ), task_rows as materialized (
      select st.task_id,st.title,st.status::text as status,st.priority::text as priority,
             st.authority_domain,st.assigned_functional_role::text as assigned_functional_role,
             st.due_at,st.source_type,st.source_object_id,st.updated_at,
             d.deal_id,a.application_id,rr.organizational_title as role_title
      from portal_private.staff_tasks st
      cross join owner_gate og
      left join portal_private.deals d on d.id=st.deal_key
      left join portal_private.client_applications a on a.id=st.application_key
      left join portal_private.ai_role_authority_registry_v2 rr
        on rr.role_key=st.assigned_functional_role::text
      where og.actor_id is not null and st.qa_only=false
        and st.status::text not in ('COMPLETED','CLOSED','REJECTED')
      order by case st.priority::text when 'CRITICAL' then 0 when 'HIGH' then 1 else 2 end,
               st.due_at nulls last,st.updated_at desc,st.task_id
      limit 200
    ), dependency_rows as materialized (
      select dep.task_id,dep.dependency_type,dep.depends_on_task_id,dep.depends_on_role,
             dep.depends_on_entity_type,dep.required_state,dep.status,dep.source_ref
      from portal_private.ai_task_dependencies_v1 dep
      join task_rows t on t.task_id=dep.task_id
      where dep.status='OPEN'
      order by dep.updated_at desc,dep.dependency_id
      limit 200
    ), role_cockpits as materialized (
      select r.role_key,portal_private.ai_role_exception_cockpit_v1(r.role_key::portal_private.ai_business_role_enum) as cockpit
      from portal_private.ai_role_authority_registry_v2 r
      cross join owner_gate og
      where og.actor_id is not null and r.actor_kind='AI'
        and r.lifecycle_state='ACTIVE' and r.ai_materialized=true
        and r.role_key in ('ASSISTANT','COMMERCIAL_DIRECTOR','FINANCE','LEGAL','OPERATIONS_DIRECTOR','RAIL_LOGISTICS','SYSTEM_ADMIN')
    ), projected_cockpits as (
      select c.role_key,jsonb_build_object(
        'BLOCKED',coalesce((select jsonb_agg(jsonb_build_object('task_id',x->>'task_id','progress_record_id',x->>'progress_record_id'))
          from jsonb_array_elements(c.cockpit->'BLOCKED') x join task_rows t on t.task_id=x->>'task_id'),'[]'::jsonb),
        'STATE_CONFLICTS',coalesce((select jsonb_agg(jsonb_build_object('task_id',x->>'task_id'))
          from jsonb_array_elements(c.cockpit->'STATE_CONFLICTS') x join task_rows t on t.task_id=x->>'task_id'),'[]'::jsonb),
        'ACTION_NOW',coalesce((select jsonb_agg(jsonb_build_object('task_id',x->>'task_id','next_required_action',x->>'next_required_action','recommended_action',x->>'recommended_action'))
          from jsonb_array_elements(c.cockpit->'ACTION_NOW') x join task_rows t on t.task_id=x->>'task_id'),'[]'::jsonb),
        'RECONCILIATION_CANDIDATES',coalesce((select jsonb_agg(jsonb_build_object('task_id',x->>'task_id','event_id',x->>'event_id',
          'entity_ref',x->>'entity_ref','event_type',x->>'event_type','source_ref',x->>'source_ref','recommended_action',x->>'recommended_action'))
          from jsonb_array_elements(c.cockpit->'RECONCILIATION_CANDIDATES') x join task_rows t on t.task_id=x->>'task_id'),'[]'::jsonb)
      ) as cockpit from role_cockpits c
    )
    select jsonb_build_object(
      'generated_at',statement_timestamp(),
      'tasks',coalesce((select jsonb_agg(to_jsonb(t) order by case t.priority when 'CRITICAL' then 0 when 'HIGH' then 1 else 2 end,
             t.due_at nulls last,t.updated_at desc,t.task_id) from task_rows t),'[]'::jsonb),
      'aiOffice',jsonb_build_object(
        'contract','RONA_OWNER_AI_OFFICE_V1',
        'dependencies',coalesce((select jsonb_agg(to_jsonb(d)) from dependency_rows d),'[]'::jsonb),
        'exceptionCockpits',coalesce((select jsonb_agg(to_jsonb(c) order by c.role_key) from projected_cockpits c),'[]'::jsonb)
      )
    ) from owner_gate where actor_id is not null
  ),$projection$;
  v_proc constant regprocedure := 'public.rona_admin_operations_current_v2()'::regprocedure;
  v_current text;
  v_next text;
  v_security jsonb;
  v_security_after jsonb;
begin
  -- Serializes this release family; release controller must also exclude concurrent DDL.
  perform pg_advisory_xact_lock(hashtextextended('RONA_OWNER_OPERATIONS_RPC_RELEASE',0));
  select pg_get_functiondef(v_proc),jsonb_build_object('owner',p.proowner,'acl',p.proacl,
    'security_definer',p.prosecdef,'config',p.proconfig,'volatile',p.provolatile)
    into v_current,v_security from pg_proc p where p.oid=v_proc;
  if md5(v_current) is distinct from 'ca24003dcda3cd41853411061c55d441' then
    raise exception 'OWNER_COCKPIT_SOURCE_LOCK_MISMATCH';
  end if;
  if v_security->>'security_definer' is distinct from 'true'
    or strpos(v_current,'portal_private.owner_r1_actor(''ADMIN'')')=0 then
    raise exception 'OWNER_COCKPIT_AUTHORITY_GUARD_MISMATCH';
  end if;
  if (length(v_current)-length(replace(v_current,v_new,'')))/length(v_new) <> 1 then
    raise exception 'OWNER_COCKPIT_ANCHOR_NOT_UNIQUE';
  end if;
  v_next := replace(v_current,v_new,v_old);
  if md5(v_next) <> 'b2a6177565ae2eb272d8874595ec0074' then
    raise exception 'OWNER_COCKPIT_TARGET_HASH_MISMATCH';
  end if;
  execute v_next;
  select jsonb_build_object('owner',p.proowner,'acl',p.proacl,
    'security_definer',p.prosecdef,'config',p.proconfig,'volatile',p.provolatile)
    into v_security_after from pg_proc p where p.oid=v_proc;
  if v_security_after is distinct from v_security
    or md5(pg_get_functiondef(v_proc)) is distinct from 'b2a6177565ae2eb272d8874595ec0074' then
    raise exception 'OWNER_COCKPIT_POSTCONDITION_MISMATCH';
  end if;
end
$cockpit_migration$;
commit;
