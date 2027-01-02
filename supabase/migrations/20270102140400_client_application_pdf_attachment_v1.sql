begin;
-- One original optional PDF per structured application; bytes and provenance
-- commit together with the existing canonical request. No detached stage,
-- public object, signed URL, or update/replacement path.
create table portal_private.client_application_pdf_attachments_v1(
 application_key uuid primary key references portal_private.client_application_registry_v2(application_key) deferrable initially deferred,
 application_id text not null unique,client_key uuid not null,contract_key uuid not null,
 idempotency_key text not null,version integer not null default 1 check(version=1),
 filename text not null check(octet_length(filename) between 5 and 255 and filename=btrim(filename) and filename ~* '\.pdf$' and filename !~ '[[:cntrl:]/\\<>:"|?*]'),
 sha256 text not null check(sha256~'^[a-f0-9]{64}$'),byte_size integer not null check(byte_size between 12 and 16777216),
 pdf_bytes bytea not null check(octet_length(pdf_bytes)=byte_size and substring(pdf_bytes from 1 for 5)=convert_to('%PDF-','UTF8') and encode(sha256(pdf_bytes),'hex')=sha256),
 actor_user_id uuid not null,actor_auth_id uuid not null,actor_session_id uuid not null,effective_user_id uuid not null,impersonation_id uuid,
 request_id uuid not null,correlation_id uuid not null,created_at timestamptz not null default clock_timestamp(),
 unique(client_key,contract_key,idempotency_key)
);
alter table portal_private.client_application_pdf_attachments_v1 enable row level security;
revoke all on portal_private.client_application_pdf_attachments_v1 from public,anon,authenticated,service_role;
create trigger client_application_pdf_attachment_immutable_v1 before update or delete on portal_private.client_application_pdf_attachments_v1 for each row execute function portal_private.guard_application_append_only_v2();
create function portal_private.client_application_pdf_descriptor_v1(a portal_private.client_application_pdf_attachments_v1) returns jsonb
language sql stable set search_path=pg_catalog,portal_private as $f$
 select jsonb_build_object('filename',a.filename,'sha256',a.sha256,'size',a.byte_size,'version',a.version)
$f$;
revoke all on function portal_private.client_application_pdf_descriptor_v1(portal_private.client_application_pdf_attachments_v1) from public,anon,authenticated,service_role;
create function portal_private.client_submit_application_with_pdf_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_effective uuid,p_imp uuid,p_body jsonb,p_request uuid,p_correlation uuid,p_alternative boolean,p_name text,p_sha text,p_pdf bytea)
returns jsonb language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $f$
declare s record; rechecked record; a record; prior record; f portal_private.client_application_pdf_attachments_v1%rowtype; r jsonb; k text; had_prior boolean;
begin
 k:=p_body->>'idempotencyKey';
 if not exists(select 1 from auth.sessions where id=p_sid and user_id=p_auth and (not_after is null or not_after>now())) then raise exception 'APPLICATION_PDF_SESSION_DENIED';end if;
 if p_alternative is null or coalesce(k,'')!~'^[A-Za-z0-9._:-]{1,150}$' or p_request is null or p_correlation is null then raise exception 'APPLICATION_PDF_CONFLICT';end if;
 if num_nonnulls(p_name,p_sha,p_pdf) not in (0,3) or p_pdf is not null and (octet_length(p_pdf) not between 12 and 16777216 or substring(p_pdf from 1 for 5)<>convert_to('%PDF-','UTF8') or p_sha is distinct from encode(sha256(p_pdf),'hex') or p_name<>btrim(p_name) or octet_length(p_name) not between 5 and 255 or p_name !~* '\.pdf$' or p_name ~ '[[:cntrl:]/\\<>:"|?*]' or p_name~* '^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(\.|$)') then raise exception 'APPLICATION_PDF_CONFLICT';end if;
 -- Preserve canonical lock order, including entity-only authority lock when
 -- its prior migration is installed. Both normal submits take these locks.
 perform 1 from portal_private.client_published_offer_request_policy_v1 where singleton and enabled and nullif(btrim(approval_reference),'') is not null for share;
 if not found then raise exception 'PUBLISHED_OFFER_REQUEST_NOT_ENABLED';end if;
 perform portal_private.application_operations_authority_v2();
 select * into strict s from portal_private.client_published_offer_scope_v1(p_actor,p_auth,p_sid,p_effective,p_imp,p_body->>'clientId',p_body->>'contractId');
 perform portal_private.client_request_admin_entity_lock_v1(p_actor,p_auth,p_sid,p_effective,p_imp,p_body->>'clientId',p_body->>'contractId');
 perform pg_advisory_xact_lock(hashtextextended('RONA_FORMULA_PRICE_PUBLICATION_V1',0));
 perform portal_private.assert_new_business_cooperation_v1(s.client_key);
 select * into strict rechecked from portal_private.client_published_offer_scope_v1(p_actor,p_auth,p_sid,p_effective,p_imp,p_body->>'clientId',p_body->>'contractId');
 if (s.client_key,s.contract_key,s.correlation_id) is distinct from (rechecked.client_key,rechecked.contract_key,rechecked.correlation_id) then raise exception 'PUBLISHED_OFFER_SCOPE_DENIED';end if;
 perform pg_advisory_xact_lock(hashtextextended('APPLICATION_BUNDLE:'||s.client_key::text||':'||s.contract_key::text||':'||k,0));
 select q.* into prior from (
  select application_key,application_id,actor_user_id,actor_auth_id,actor_session_id,effective_user_id,impersonation_id from portal_private.client_published_offer_requests_v1 where not p_alternative and client_key=s.client_key and contract_key=s.contract_key and idempotency_key=k
  union all
  select application_key,application_id,actor_user_id,actor_auth_id,actor_session_id,effective_user_id,impersonation_id from portal_private.client_alternative_inquiries_v1 where p_alternative and client_key=s.client_key and contract_key=s.contract_key and idempotency_key=k
 ) q;
 had_prior:=found;
 if had_prior then
  select * into f from portal_private.client_application_pdf_attachments_v1 where application_key=prior.application_key;
  if (f.filename,f.sha256,f.byte_size) is distinct from (p_name,p_sha,octet_length(p_pdf)) then raise exception 'APPLICATION_PDF_IDEMPOTENCY_CONFLICT';end if;
  if p_pdf is not null and (f.actor_user_id,f.actor_auth_id,f.effective_user_id,f.impersonation_id) is distinct from (p_actor,p_auth,p_effective,p_imp) then raise exception 'APPLICATION_PDF_SCOPE_DENIED';end if;
 end if;
 if p_alternative then r:=portal_private.client_submit_alternative_inquiry_v1(p_actor,p_auth,p_sid,p_effective,p_imp,p_body,p_request,p_correlation);
 else r:=portal_private.client_submit_published_offer_request_v1(p_actor,p_auth,p_sid,p_effective,p_imp,p_body,p_request,p_correlation);end if;
 if r->>'application_id' is null or r->'bundle_complete' is distinct from 'true'::jsonb then raise exception 'APPLICATION_PDF_CONFLICT';end if;
 if p_pdf is not null and not had_prior then
  select q.* into strict a from (
   select application_key,application_id,actor_user_id,actor_auth_id,actor_session_id,effective_user_id,impersonation_id,request_id,correlation_id from portal_private.client_published_offer_requests_v1 where not p_alternative and client_key=s.client_key and contract_key=s.contract_key and idempotency_key=k
   union all
   select application_key,application_id,actor_user_id,actor_auth_id,actor_session_id,effective_user_id,impersonation_id,request_id,correlation_id from portal_private.client_alternative_inquiries_v1 where p_alternative and client_key=s.client_key and contract_key=s.contract_key and idempotency_key=k
  ) q where q.application_id=r->>'application_id';
  if (a.actor_user_id,a.actor_auth_id,a.actor_session_id,a.effective_user_id,a.impersonation_id,a.request_id) is distinct from (p_actor,p_auth,p_sid,p_effective,p_imp,p_request) then raise exception 'APPLICATION_PDF_SCOPE_DENIED';end if;
  insert into portal_private.client_application_pdf_attachments_v1(application_key,application_id,client_key,contract_key,idempotency_key,filename,sha256,byte_size,pdf_bytes,actor_user_id,actor_auth_id,actor_session_id,effective_user_id,impersonation_id,request_id,correlation_id)
  values(a.application_key,a.application_id,s.client_key,s.contract_key,k,p_name,p_sha,octet_length(p_pdf),p_pdf,a.actor_user_id,a.actor_auth_id,a.actor_session_id,a.effective_user_id,a.impersonation_id,a.request_id,a.correlation_id) returning * into f;
 end if;
 return r||jsonb_build_object('application_attachment',case when p_pdf is null then null else portal_private.client_application_pdf_descriptor_v1(f) end);
end $f$;
revoke all on function portal_private.client_submit_application_with_pdf_v1(uuid,uuid,uuid,uuid,uuid,jsonb,uuid,uuid,boolean,text,text,bytea) from public,anon,authenticated,service_role;
grant execute on function portal_private.client_submit_application_with_pdf_v1(uuid,uuid,uuid,uuid,uuid,jsonb,uuid,uuid,boolean,text,text,bytea) to service_role;

create function portal_private.client_application_pdf_read_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_effective uuid,p_imp uuid,p_role text,p_client text,p_contract text,p_application text,p_sha text,p_bytes boolean)
returns table(descriptor jsonb,pdf_bytes bytea) language plpgsql stable security definer set search_path=pg_catalog,portal_private as $f$
declare s record; a record;
begin
 if p_bytes is null or not exists(select 1 from auth.sessions where id=p_sid and user_id=p_auth and (not_after is null or not_after>now())) then raise exception 'APPLICATION_PDF_SESSION_DENIED';end if;
 if p_role='ADMIN' then
  if p_imp is not null or p_actor is distinct from p_effective or 1<>(select count(*) from portal_private.resolve_portal_auth(p_auth,p_sid) u join auth.sessions x on x.id=p_sid and x.user_id=p_auth where u.portal_user_id=p_actor and u.session_allowed and 'ADMIN'=any(u.roles::text[]) and (x.not_after is null or x.not_after>now())) then raise exception 'APPLICATION_PDF_SCOPE_DENIED';end if;
 elsif p_role='CLIENT' then
  select * into strict s from portal_private.client_published_offer_scope_v1(p_actor,p_auth,p_sid,p_effective,p_imp,p_client,p_contract);
 else raise exception 'APPLICATION_PDF_SCOPE_DENIED';end if;
 select app.id,app.client_key,app.contract_key,app.linked_deal_key into a from portal_private.client_applications app join portal_private.clients c on c.id=app.client_key join portal_private.contracts t on t.id=app.contract_key and t.client_key=c.id where app.application_id=p_application and c.client_id=p_client and t.contract_id=p_contract and app.lifecycle_state::text in ('ACTIVE','ARCHIVED') and app.price_mode::text in ('REQUEST_PUBLISHED_OFFER','REQUEST_ALTERNATIVE_INQUIRY') and coalesce(portal_private.application_business_row_v2(app.id)#>>'{request_response,state}','')<>'CLOSED';
 if not found then return;end if;
 if p_role='CLIENT' then
  if (a.client_key,a.contract_key) is distinct from (s.client_key,s.contract_key) or (a.linked_deal_key is not null and portal_private.client_request_admin_entity_mode_v1(p_imp) is null and not portal_private.client_user_has_deal_access(p_effective,a.linked_deal_key,now())) then raise exception 'APPLICATION_PDF_SCOPE_DENIED';end if;
 end if;
 return query select portal_private.client_application_pdf_descriptor_v1(f),case when p_bytes then f.pdf_bytes else null::bytea end from portal_private.client_application_pdf_attachments_v1 f where f.application_key=a.id and f.client_key=a.client_key and f.contract_key=a.contract_key and f.application_id=p_application and (not p_bytes or f.sha256=p_sha);
end $f$;
revoke all on function portal_private.client_application_pdf_read_v1(uuid,uuid,uuid,uuid,uuid,text,text,text,text,text,boolean) from public,anon,authenticated,service_role;
grant execute on function portal_private.client_application_pdf_read_v1(uuid,uuid,uuid,uuid,uuid,text,text,text,text,text,boolean) to service_role;
commit;
