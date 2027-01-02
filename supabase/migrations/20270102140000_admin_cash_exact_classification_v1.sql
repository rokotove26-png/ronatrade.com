begin;
-- Add two existing source-owned classification facts to the existing private Finance projection.
-- The public RPC invokes this function only after owner_r1_actor('ADMIN'); no grants or roles
-- are added, no source/cache rows or timestamps are modified, and all old DTO keys are preserved.
create or replace function portal_private.finance_cash_source_projection_payload_v2_identity(
  p_from date default null::date,
  p_to date default null::date
) returns jsonb language sql stable set search_path to 'pg_catalog','portal_private' as $$
  with base as materialized (
    select portal_private.finance_cash_source_projection_payload_cached_v1(p_from,p_to)
      || jsonb_build_object(
        'projectionCacheVersion','FINANCE_CASH_PROJECTION_CACHE_V1',
        'sourceSignature',(select source_signature from portal_private.finance_cash_projection_cache_meta_v1 where singleton=true),
        'sourceAsOf',(select source_as_of from portal_private.finance_cash_projection_cache_meta_v1 where singleton=true),
        'cacheRefreshedAt',(select refreshed_at from portal_private.finance_cash_projection_cache_meta_v1 where singleton=true)
      ) as dto
  ), ops as (
    select coalesce(jsonb_agg(o.value || jsonb_build_object(
      'cashClassificationSource',case when proof.n=1 then 'FINANCE_CASH_OPERATIONS_EFFECTIVE_CACHE_V1_EXACT' end,
      'finance_payment_kind',case when proof.n=1 then proof.kind end,
      'bank_fee',case when proof.n=1 then proof.fee end
    ) order by o.ordinality),'[]'::jsonb) as enriched
    from base cross join lateral jsonb_array_elements(base.dto->'operations') with ordinality as o(value,ordinality)
    cross join lateral (
      select count(*) n,max(c.finance_payment_kind) kind,bool_or(c.bank_fee) fee
      from portal_private.finance_cash_operations_effective_cache_v1 c
      where c.source_locked is true
        and c.source_ref=o.value->>'source_ref'
        and c.source_set_identity=o.value->>'source_set_identity'
        and c.source_checksum_sha256=o.value->>'source_checksum_sha256'
        and c.account_identity=o.value->>'account_identity'
        and c.currency=o.value->>'currency'
        and c.direction=o.value->>'direction'
        and to_jsonb(c.amount)=o.value->'amount'
        and to_jsonb(c.executed_at_local)=o.value->'executed_at_local'
        and to_jsonb(c.operation_date)=o.value->'operation_date'
        and c.bank_document_number=o.value->>'bank_document_number'
        and c.operation_type=o.value->>'operation_type'
    ) as proof
  )
  select jsonb_set(base.dto,'{operations}',ops.enriched,false) from base cross join ops;
$$;
-- CREATE OR REPLACE preserves existing ACL; explicitly preserve original private revocation.
revoke all on function portal_private.finance_cash_source_projection_payload_v2_identity(date,date) from public, anon, authenticated;
commit;
