CREATE OR REPLACE FUNCTION portal_private.client_user_has_document_access(p_user_id uuid, p_document_key uuid, p_at timestamp with time zone DEFAULT now())
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'portal_private'
AS $function$
  select exists (
    select 1
    from portal_private.documents d
    where d.id = p_document_key
      and d.authority_state = 'CONFIRMED'::portal_private.authority_state_enum
      and d.lifecycle_state = 'ACTIVE'::portal_private.lifecycle_state_enum
      and (
        (d.deal_key is not null and portal_private.client_user_has_deal_access(p_user_id,d.deal_key,p_at))
        or
        (d.deal_key is null and portal_private.client_user_has_contract_access(p_user_id,d.contract_key,p_at))
      )
  );
$function$;

