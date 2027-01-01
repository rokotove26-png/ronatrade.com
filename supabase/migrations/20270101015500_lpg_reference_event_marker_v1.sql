-- Technical marker only; no public quote, counterparty or commercial data.
-- One authoritative trigger for both existing owner and trusted worker
-- publication paths. A failed/missing marker aborts the same transaction.
begin;
alter table public.rona_admin_operations_invalidation_v1 drop constraint rona_admin_operations_invalidation_v1_domain_check;
alter table public.rona_admin_operations_invalidation_v1 add constraint rona_admin_operations_invalidation_v1_domain_check
 check(domain in ('OPERATIONS','DEALS','DOCUMENTS','FINANCE','RAIL','REGISTRY','PRICES','PRICE_PUBLICATIONS','PRICE_PUBLICATION_ASSETS','AGENT_CP','LPG_REFERENCE_PUBLICATIONS'));
insert into public.rona_admin_operations_invalidation_v1(domain,version,updated_at)
 values('LPG_REFERENCE_PUBLICATIONS',1,clock_timestamp()) on conflict(domain) do nothing;
create function portal_private.lpg_reference_publication_signal_v1() returns trigger
language plpgsql security invoker set search_path=pg_catalog,portal_private as $$
begin
 update public.rona_admin_operations_invalidation_v1 set version=version+1,updated_at=clock_timestamp()
 where domain='LPG_REFERENCE_PUBLICATIONS';
 if not found then raise exception 'LPG_REFERENCE_EVENT_NOT_READY';end if;
 return new;
end $$;
revoke all on function portal_private.lpg_reference_publication_signal_v1() from public,anon,authenticated,service_role;
create trigger lpg_reference_publication_signal_v1 after insert on portal_private.lpg_market_reference_publications_v1 for each row execute function portal_private.lpg_reference_publication_signal_v1();
commit;
