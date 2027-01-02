\set ON_ERROR_STOP on
-- Run after all preceding real PG17 candidate response fixture checks.
-- No live connection, no real records, no enabling old Deal registration.
do $$begin if to_regclass('test_requests_v1.f') is null or to_regclass('portal_private.qa_session_roles') is null or current_database()<>'qa_candidate' then raise exception 'DISPOSABLE_DATABASE_REQUIRED';end if;end$$;
select set_config('request.jwt.claims',jsonb_build_object('sub',test_application_v2.get('auth3'),'session_id',test_application_v2.get('session3'),'role','authenticated')::text,false);
do $$
declare a record; act text; beforev jsonb; afterv jsonb; message text; owner_n int:=0; direct_n int:=0; dk uuid; before_app jsonb; before_workflow jsonb; before_count bigint; before_mode text; before_marker bigint;
begin
 select id into dk from portal_private.deals limit 1;
 select count(*) into before_count from portal_private.deals;
 select version into before_marker from public.rona_admin_operations_invalidation_v1 where domain='OPERATIONS';
 for a in select id,application_id,price_mode from portal_private.client_applications where price_mode::text in ('REQUEST_PUBLISHED_OFFER','REQUEST_ALTERNATIVE_INQUIRY') loop
  beforev:=test_requests_v1.response_view(a.application_id); before_mode:=a.price_mode::text;
  select to_jsonb(x) into before_app from portal_private.client_applications x where id=a.id;
  select to_jsonb(w) into before_workflow from portal_private.owner_application_workflow w where application_key=a.id;
  foreach act in array array['ACCEPT','RESOURCE_APPROVED','DEAL_HANDOFF','REJECT','RESOURCE_DENIED','COUNTER_OFFER'] loop
   message:=null; begin perform public.owner_r1_application_business_action_v2(a.application_id,act,'{"price":123,"currency":"USD"}'); exception when others then get stacked diagnostics message=MESSAGE_TEXT; end;
   if message is null or message not in ('PUBLISHED_OFFER_REQUEST_NOT_AGREEMENT','APPLICATION_DEAL_HANDOFF_RESOURCE_APPROVAL_REQUIRED','REQUEST_RESPONSE_TERMINAL_LEDGER_REQUIRED') then raise exception 'Unexpected legacy owner response %/%/%/%',before_mode,beforev->>'state',act,message;end if;
   owner_n:=owner_n+1;
  end loop;
  foreach act in array array['DELETE','STATUS','LINK','RESOURCE','REGISTER'] loop
   message:=null; begin
    case act when 'DELETE' then delete from portal_private.client_applications where id=a.id;
    when 'STATUS' then update portal_private.client_applications set status='ACCEPTED_AWAITING_DEAL_REGISTRATION' where id=a.id;
    when 'LINK' then update portal_private.client_applications set linked_deal_key=coalesce(dk,gen_random_uuid()) where id=a.id;
    when 'RESOURCE' then insert into portal_private.owner_application_workflow(application_key,business_status,supplier_approved_at) values(a.id,'SUPPLIER_APPROVED',now()) on conflict(application_key) do update set business_status=excluded.business_status,supplier_approved_at=excluded.supplier_approved_at;
    when 'REGISTER' then insert into portal_private.deal_registrations(id,application_key,deal_key) values(gen_random_uuid(),a.id,coalesce(dk,gen_random_uuid()));
    end case; exception when others then get stacked diagnostics message=MESSAGE_TEXT; end;
   if message is null or message not in ('PUBLISHED_OFFER_REQUEST_NOT_AGREEMENT','APPLICATION_OWNER_ADMIN_ACTION_REQUIRED','REQUEST_RESPONSE_TERMINAL_LEDGER_REQUIRED','APPLICATION_DELETE_REQUIRES_AUDITED_TOMBSTONE') then raise exception 'Unexpected legacy direct attempt %/%/%/%',before_mode,beforev->>'state',act,message;end if;
   direct_n:=direct_n+1;
  end loop;
  afterv:=test_requests_v1.response_view(a.application_id);
  if beforev is distinct from afterv or before_app is distinct from (select to_jsonb(x) from portal_private.client_applications x where id=a.id) or before_workflow is distinct from (select to_jsonb(w) from portal_private.owner_application_workflow w where application_key=a.id) or exists(select 1 from portal_private.deal_registrations where application_key=a.id) then raise exception 'Legacy attempted action changed canonical request/workflow/ledger';end if;
 end loop;
 if owner_n<36 or direct_n<80 or before_count<>(select count(*) from portal_private.deals) or before_marker<>(select version from public.rona_admin_operations_invalidation_v1 where domain='OPERATIONS') then raise exception 'Legacy negative matrix coverage or side effect unexpected';end if;
 raise notice 'REAL_POSTGRES_LEGACY_DEAL_BOUNDARY_COMPLETE owner=% direct=%',owner_n,direct_n;
end $$;
