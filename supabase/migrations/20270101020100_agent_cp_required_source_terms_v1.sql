begin;
-- New preparation only. No historic CP, published terms, registry, grants or
-- snapshots are changed by this migration. All evidence is private and append-only.
create table portal_private.agent_cp_source_holds_v1(
 hold_id uuid primary key default gen_random_uuid(),job_key text not null references portal_private.agent_cp_jobs_v1(job_key) on delete restrict,
 sale_sha256 text not null check(sale_sha256~'^[a-f0-9]{64}$'),reason text not null check(reason~'^[A-Z0-9_]{3,88}$'),
 missing_fields jsonb not null check(jsonb_typeof(missing_fields)='array' and jsonb_array_length(missing_fields)>0),
 issue_sha256 text not null check(issue_sha256~'^[a-f0-9]{64}$'),created_at timestamptz not null default clock_timestamp(),actor_database_role text not null default current_user
);
create table portal_private.agent_cp_source_resolutions_v1(
 hold_id uuid primary key references portal_private.agent_cp_source_holds_v1(hold_id) on delete restrict,
 source_context jsonb not null,approval_reference text not null check(length(btrim(approval_reference)) between 1 and 500),
 resolved_at timestamptz not null default clock_timestamp(),actor_database_role text not null default current_user
);
-- Delivery acknowledgement is separate from the hold and from resolution.
-- The trusted owner worker records it ONLY after verified private chat send.
create table portal_private.agent_cp_source_hold_notices_v1(
 hold_id uuid primary key references portal_private.agent_cp_source_holds_v1(hold_id) on delete restrict,
 message_reference text not null check(length(btrim(message_reference)) between 1 and 500),
 sent_at timestamptz not null default clock_timestamp(),actor_database_role text not null default current_user
);
create table portal_private.agent_cp_source_reviews_v1(
 job_key text primary key references portal_private.agent_cp_jobs_v1(job_key) on delete restrict,
 unsigned_sha256 text not null check(unsigned_sha256~'^[a-f0-9]{64}$'),source_context jsonb not null,mandatory_terms jsonb not null,terms_sha256 text not null check(terms_sha256~'^[a-f0-9]{64}$'),
 native_review jsonb not null,barcode_proof jsonb not null,reviewed_at timestamptz not null default clock_timestamp(),actor_database_role text not null default current_user
);
create table portal_private.agent_cp_source_signed_proofs_v1(
 job_key text primary key references portal_private.agent_cp_source_reviews_v1(job_key) on delete restrict,
 signed_sha256 text not null check(signed_sha256~'^[a-f0-9]{64}$'),proof jsonb not null,
 verified_at timestamptz not null default clock_timestamp(),actor_database_role text not null default current_user
);
alter table portal_private.agent_cp_source_holds_v1 enable row level security;
alter table portal_private.agent_cp_source_resolutions_v1 enable row level security;
alter table portal_private.agent_cp_source_hold_notices_v1 enable row level security;
alter table portal_private.agent_cp_source_reviews_v1 enable row level security;
alter table portal_private.agent_cp_source_signed_proofs_v1 enable row level security;
revoke all on portal_private.agent_cp_source_holds_v1,portal_private.agent_cp_source_resolutions_v1,portal_private.agent_cp_source_hold_notices_v1,portal_private.agent_cp_source_reviews_v1,portal_private.agent_cp_source_signed_proofs_v1 from public,anon,authenticated,service_role;
create trigger agent_cp_source_hold_immutable_v1 before update or delete on portal_private.agent_cp_source_holds_v1 for each row execute function portal_private.agent_cp_immutable_v1();
create trigger agent_cp_source_resolution_immutable_v1 before update or delete on portal_private.agent_cp_source_resolutions_v1 for each row execute function portal_private.agent_cp_immutable_v1();
create trigger agent_cp_source_notice_immutable_v1 before update or delete on portal_private.agent_cp_source_hold_notices_v1 for each row execute function portal_private.agent_cp_immutable_v1();
create trigger agent_cp_source_review_immutable_v1 before update or delete on portal_private.agent_cp_source_reviews_v1 for each row execute function portal_private.agent_cp_immutable_v1();
create trigger agent_cp_source_signed_proof_immutable_v1 before update or delete on portal_private.agent_cp_source_signed_proofs_v1 for each row execute function portal_private.agent_cp_immutable_v1();

-- The exact current immutable publication and approved matching sale row
-- resolve the quality passport. The worker can't pick a supplier/draft/file.
-- No Drive IDs or procurement fields enter the generator input.
create function portal_private.agent_cp_source_candidate_v1(p_job text) returns table(context jsonb,pdf bytea) language sql stable security definer set search_path=pg_catalog,portal_private as $f$
 select jsonb_build_object('saleSha256',j.sale_sha256,'registryId',b.registry_id,'registryVersionId',b.registry_version_id,'registryNumber',r.registry_number,'sha256',b.sha256,'filename',s.filename,'product',j.offers->0->>'product','producer',j.offers->0->>'producer','originCountryCode',j.offers->0->>'originCountryCode'),b.pdf
 from portal_private.agent_cp_jobs_v1 j
 join portal_private.formula_price_publications_v1 pub on pub.publication_revision=j.publication_revision and pub.fingerprint=j.source_fingerprint
 cross join lateral portal_private.formula_price_role_passport_candidate_v1(j.offers->0) c
 join portal_private.formula_price_passport_v1 b on b.draft_id=c.draft_id and b.sha256=c.sha
 join portal_private.assistant_document_register_v1 r on r.id=b.registry_id
 cross join lateral portal_private.formula_price_passport_source_v1(b.registry_id,b.registry_version_id,b.sha256) s
 where j.job_key=p_job and j.state<>'READY_REGISTERED' and j.sale_sha256=portal_private.agent_cp_sha_v1(j.offers)
 and pub.publication_revision=(select max(publication_revision) from portal_private.formula_price_publications_v1)
 and 'AGENT'=any(pub.audience) and exists(select 1 from jsonb_array_elements(pub.items) x where portal_private.formula_price_sale_projection_v1(x)=j.offers->0 and (x->>'qualityPassportRegistryId' is null or x->>'qualityPassportRegistryId'=b.registry_id::text))
 and b.ready and b.source_drive_file_id=s.drive_file_id and b.source_drive_revision_id is not distinct from s.drive_revision_id
 and octet_length(b.pdf)=b.expected_bytes and substring(b.pdf from 1 for 5)=convert_to('%PDF-','UTF8') and encode(sha256(b.pdf),'hex')=b.sha256
 and r.registry_number~'^RONA-DOC-[0-9]{4}-[0-9]{6}$'
$f$;
revoke all on function portal_private.agent_cp_source_candidate_v1(text) from public,anon,authenticated,service_role;
create function portal_private.agent_cp_pending_source_hold_v1(p_job text) returns jsonb language sql stable security invoker set search_path=pg_catalog,portal_private as $f$
 select jsonb_build_object('code','CP_SOURCE_HOLD','holdId',h.hold_id,'jobKey',h.job_key,'saleSha256',h.sale_sha256,'reason',h.reason,'missingFields',h.missing_fields,'retryable',true,'createdAt',h.created_at)
 from portal_private.agent_cp_source_holds_v1 h left join portal_private.agent_cp_source_resolutions_v1 r using(hold_id)
 where h.job_key=p_job and r.hold_id is null order by h.created_at,h.hold_id limit 1
$f$;
revoke all on function portal_private.agent_cp_pending_source_hold_v1(text) from public,anon,authenticated,service_role;
-- The job row serializes all hold/resume transitions. Duplicate observations
-- return the same hold ID; no new registration, lease or terminal failure.
create function portal_private.agent_cp_create_source_hold_v1(p_job text,p_reason text,p_fields jsonb) returns jsonb language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare j portal_private.agent_cp_jobs_v1%rowtype;h jsonb;fields jsonb;
begin
 if coalesce(p_reason,'') not in ('QUALITY_PASSPORT_SOURCE_REQUIRED','QUALITY_PASSPORT_SCOPE_MISMATCH','QUALITY_PASSPORT_IDENTITY_INVALID','QUALITY_PASSPORT_FILENAME_MISMATCH','QUALITY_PASSPORT_FILE_MISSING','QUALITY_PASSPORT_BYTES_MISMATCH','QUALITY_PASSPORT_EMPTY','QUALITY_PASSPORT_REGISTRY_NOT_PRINTED','QUALITY_PASSPORT_UNREADABLE','PUBLISHED_VALIDITY_INVALID','PUBLISHED_DELIVERY_TERMS_INVALID','MULTIPLE_MANDATORY_SOURCE_FAILURES','SOURCE_CHANGED_AFTER_UNSIGNED','MANDATORY_TERMS_LAYOUT_UNSUPPORTED','CP_MASTER_BARCODE_ADDRESS_ANCHOR','CP_MASTER_BARCODE_UPPER_ZONE','CP_MASTER_BARCODE_SPACE','CP_MASTER_BARCODE_ARTWORK_COLLISION','CP_MASTER_SIGNATURE_ANCHORS','CP_MASTER_SIGNATURE_LINE','CP_MASTER_OVERLAY_SPACE','CP_MASTER_OVERLAY_TEXT_COLLISION') or jsonb_typeof(p_fields) is distinct from 'array' or jsonb_array_length(p_fields) not between 1 and 5 then raise exception 'INVALID_AGENT_CP_SOURCE_HOLD';end if;
 if exists(select 1 from jsonb_array_elements(p_fields) x where jsonb_typeof(x) is distinct from 'string' or x#>>'{}' not in ('quality','documents','shipmentWindow','priceIncludes','barcodeUpperSpace','signatureLayout')) then raise exception 'INVALID_AGENT_CP_SOURCE_HOLD';end if;
 select jsonb_agg(x order by x) into fields from (select distinct x from jsonb_array_elements(p_fields) x) d;
 perform pg_advisory_xact_lock(hashtextextended('RONA_FORMULA_PRICE_PUBLICATION_V1',0));
 select * into j from portal_private.agent_cp_jobs_v1 where job_key=p_job for update;
 if not found or j.state='READY_REGISTERED' then raise exception 'AGENT_CP_JOB_NOT_CLAIMABLE';end if;
 h:=portal_private.agent_cp_pending_source_hold_v1(p_job);if h is not null then return h;end if;
 insert into portal_private.agent_cp_source_holds_v1(job_key,sale_sha256,reason,missing_fields,issue_sha256) values(p_job,j.sale_sha256,p_reason,fields,portal_private.agent_cp_sha_v1(jsonb_build_object('saleSha256',j.sale_sha256,'reason',p_reason,'missingFields',fields)));
 return portal_private.agent_cp_pending_source_hold_v1(p_job);
end $f$;
revoke all on function portal_private.agent_cp_create_source_hold_v1(text,text,jsonb) from public,anon,authenticated,service_role;
create function portal_private.agent_cp_report_source_hold_v1(p_job text,p_lease uuid,p_reason text,p_fields jsonb) returns jsonb language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
begin perform portal_private.agent_cp_live_lease_v1(p_job,p_lease);return portal_private.agent_cp_create_source_hold_v1(p_job,p_reason,p_fields);end $f$;
revoke all on function portal_private.agent_cp_report_source_hold_v1(text,uuid,text,jsonb) from public,anon,authenticated,service_role;
-- Owner worker uses this narrow private list to alert on unresolved holds.
-- Holds are not exposed in Agent/Client views and do not consume new leases.
create function portal_private.agent_cp_source_hold_queue_v1() returns table(hold jsonb,recipient jsonb,product text) language sql stable security invoker set search_path=pg_catalog,portal_private as $f$
 select h.h||jsonb_build_object('noticeSent',n.hold_id is not null,'noticeReference',n.message_reference),jsonb_build_object('company',j.company,'title',j.recipient_title,'name',j.recipient_name),j.product
 from portal_private.agent_cp_jobs_v1 j cross join lateral (select portal_private.agent_cp_pending_source_hold_v1(j.job_key) h) h left join portal_private.agent_cp_source_hold_notices_v1 n on n.hold_id=(h.h->>'holdId')::uuid where j.state<>'READY_REGISTERED' and h.h is not null
$f$;
revoke all on function portal_private.agent_cp_source_hold_queue_v1() from public,anon,authenticated,service_role;
create function portal_private.agent_cp_ack_source_hold_notice_v1(p_hold uuid,p_message_reference text) returns boolean language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare h portal_private.agent_cp_source_holds_v1%rowtype;n portal_private.agent_cp_source_hold_notices_v1%rowtype;
begin
 if p_message_reference is null or p_message_reference<>btrim(p_message_reference) or length(p_message_reference) not between 1 and 500 or p_message_reference~'[[:cntrl:]]' then raise exception 'INVALID_AGENT_CP_SOURCE_NOTICE';end if;
 select * into h from portal_private.agent_cp_source_holds_v1 where hold_id=p_hold;if not found then raise exception 'AGENT_CP_SOURCE_HOLD_NOT_FOUND';end if;
 perform 1 from portal_private.agent_cp_jobs_v1 where job_key=h.job_key for update;
 select * into n from portal_private.agent_cp_source_hold_notices_v1 where hold_id=p_hold;
 if found then if n.message_reference<>p_message_reference then raise exception 'AGENT_CP_SOURCE_NOTICE_CONFLICT';end if;return true;end if;
 if exists(select 1 from portal_private.agent_cp_source_resolutions_v1 where hold_id=p_hold) then raise exception 'AGENT_CP_SOURCE_HOLD_ALREADY_RESOLVED';end if;
 insert into portal_private.agent_cp_source_hold_notices_v1(hold_id,message_reference) values(p_hold,p_message_reference);return true;
end $f$;
revoke all on function portal_private.agent_cp_ack_source_hold_notice_v1(uuid,text) from public,anon,authenticated,service_role;
-- Owner approval is recorded against the same immutable job and exact
-- current source. No exception permits replacing the commercial price.
create function portal_private.agent_cp_resolve_source_hold_v1(p_hold uuid,p_context jsonb,p_confirm boolean,p_approval text) returns jsonb language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare h portal_private.agent_cp_source_holds_v1%rowtype;j portal_private.agent_cp_jobs_v1%rowtype;c jsonb;prior portal_private.agent_cp_source_resolutions_v1%rowtype;
begin
 if p_confirm is distinct from true or p_approval is null or p_approval<>btrim(p_approval) or length(p_approval) not between 1 and 500 or p_approval~'[[:cntrl:]]' then raise exception 'AGENT_CP_SOURCE_OWNER_APPROVAL_REQUIRED';end if;
 perform pg_advisory_xact_lock(hashtextextended('RONA_FORMULA_PRICE_PUBLICATION_V1',0));
 select * into h from portal_private.agent_cp_source_holds_v1 where hold_id=p_hold;if not found then raise exception 'AGENT_CP_SOURCE_HOLD_NOT_FOUND';end if;
 select * into j from portal_private.agent_cp_jobs_v1 where job_key=h.job_key for update;if j.state='READY_REGISTERED' or j.sale_sha256<>h.sale_sha256 then raise exception 'AGENT_CP_SOURCE_HOLD_STALE';end if;
 select * into prior from portal_private.agent_cp_source_resolutions_v1 where hold_id=p_hold;
 if found then if prior.source_context is distinct from p_context or prior.approval_reference<>p_approval then raise exception 'AGENT_CP_SOURCE_RESOLUTION_CONFLICT';end if;return jsonb_build_object('resolved',true,'jobKey',j.job_key,'holdId',p_hold,'replayed',true,'resumeMode',case when j.state='PROCESSING' and j.lease_until>clock_timestamp() then 'EXISTING_LEASE' else 'CLAIM' end,'leaseToken',case when j.state='PROCESSING' and j.lease_until>clock_timestamp() then j.lease_token end);end if;
 select context into c from portal_private.agent_cp_source_candidate_v1(j.job_key);
 if c is null or c is distinct from p_context or j.valid_until<(now() at time zone 'Asia/Bishkek')::date or not portal_private.agent_cp_job_cooperation_v1(j.job_key) then raise exception 'AGENT_CP_SOURCE_STILL_UNRESOLVED';end if;
 -- A cached immutable unsigned file cannot be silently re-rendered with a
 -- different passport. Escalate that specific conflict to the owner.
 if exists(select 1 from portal_private.agent_cp_unsigned_artifacts_v1 u left join portal_private.agent_cp_source_reviews_v1 v using(job_key) where u.job_key=j.job_key and (v.job_key is null or v.source_context is distinct from c)) then raise exception 'AGENT_CP_SOURCE_CHANGED_AFTER_UNSIGNED';end if;
 insert into portal_private.agent_cp_source_resolutions_v1(hold_id,source_context,approval_reference) values(p_hold,c,p_approval);
 return jsonb_build_object('resolved',true,'jobKey',j.job_key,'holdId',p_hold,'replayed',false,'resumeMode',case when j.state='PROCESSING' and j.lease_until>clock_timestamp() then 'EXISTING_LEASE' else 'CLAIM' end,'leaseToken',case when j.state='PROCESSING' and j.lease_until>clock_timestamp() then j.lease_token end);
end $f$;
revoke all on function portal_private.agent_cp_resolve_source_hold_v1(uuid,jsonb,boolean,text) from public,anon,authenticated,service_role;

create or replace function portal_private.agent_cp_claim_v1(p_key text,p_worker text) returns jsonb language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare j portal_private.agent_cp_jobs_v1%rowtype;p portal_private.agent_cp_policy_v1%rowtype;s record;c jsonb;h jsonb;
begin
 if coalesce(p_key,'')!~'^[a-f0-9]{64}$' or p_worker is null or length(btrim(p_worker)) not between 1 and 200 then raise exception 'INVALID_AGENT_CP_CLAIM';end if;
 perform pg_advisory_xact_lock(hashtextextended('RONA_FORMULA_PRICE_PUBLICATION_V1',0));
 select * into j from portal_private.agent_cp_jobs_v1 where job_key=p_key for update;if not found or j.state='READY_REGISTERED' then raise exception 'AGENT_CP_JOB_NOT_CLAIMABLE';end if;
 h:=portal_private.agent_cp_pending_source_hold_v1(p_key);if h is not null then return h;end if;
 if j.state='PROCESSING' and j.lease_until>clock_timestamp() then raise exception 'AGENT_CP_JOB_NOT_CLAIMABLE';end if;
 select fingerprint into s from portal_private.formula_price_publications_v1 order by publication_revision desc limit 1;if s.fingerprint is distinct from j.source_fingerprint or j.valid_until<(now() at time zone 'Asia/Bishkek')::date then raise exception 'AGENT_CP_STALE_PREPARATION';end if;
 if not portal_private.agent_cp_job_cooperation_v1(p_key) then raise exception 'AGENT_CP_SCOPE_DENIED';end if;
 select * into p from portal_private.agent_cp_policy_v1 where policy_id=j.policy_id and active for share;if not found or not portal_private.agent_cp_policy_valid_v1(p.policy,p.standard_version) then raise exception 'AGENT_CP_CANONICAL_POLICY_REQUIRED';end if;
 select context into c from portal_private.agent_cp_source_candidate_v1(p_key);
 if c is null then return portal_private.agent_cp_create_source_hold_v1(p_key,'QUALITY_PASSPORT_SOURCE_REQUIRED','["quality","documents"]'::jsonb);end if;
 if exists(select 1 from portal_private.agent_cp_unsigned_artifacts_v1 u left join portal_private.agent_cp_source_reviews_v1 v using(job_key) where u.job_key=p_key and (v.job_key is null or v.source_context is distinct from c)) then return portal_private.agent_cp_create_source_hold_v1(p_key,'SOURCE_CHANGED_AFTER_UNSIGNED','["quality","documents"]'::jsonb);end if;
 update portal_private.agent_cp_jobs_v1 set state='PROCESSING',lease_token=gen_random_uuid(),lease_until=clock_timestamp()+interval '20 minutes',worker_ref=p_worker,attempt_count=attempt_count+1 where job_key=p_key returning * into j;
 return jsonb_build_object('jobKey',j.job_key,'sourceFingerprint',j.source_fingerprint,'product',j.product,'saleSha256',j.sale_sha256,'offers',j.offers,'validUntil',j.valid_until,'masterId',p.policy#>>'{approvedAssets,masterId}','recipient',jsonb_build_object('company',j.company,'title',j.recipient_title,'name',j.recipient_name),'policy',p.policy,'leaseToken',j.lease_token,'qualityPassport',c);
end $f$;
revoke all on function portal_private.agent_cp_claim_v1(text,text) from public,anon,authenticated,service_role;
create function portal_private.agent_cp_source_context_v1(p_job text,p_lease uuid) returns jsonb language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare c record;h jsonb;
begin
 perform portal_private.agent_cp_live_lease_v1(p_job,p_lease);
 h:=portal_private.agent_cp_pending_source_hold_v1(p_job);if h is not null then return h;end if;
 select * into c from portal_private.agent_cp_source_candidate_v1(p_job);
 if not found then return portal_private.agent_cp_create_source_hold_v1(p_job,'QUALITY_PASSPORT_SOURCE_REQUIRED','["quality","documents"]'::jsonb);end if;
 return jsonb_build_object('qualityPassport',c.context,'bytes64',encode(c.pdf,'base64'),'expectedBytes',octet_length(c.pdf));
end $f$;
revoke all on function portal_private.agent_cp_source_context_v1(text,uuid) from public,anon,authenticated,service_role;
-- Bounded transport for a large approved passport. Exact hash is mandatory
-- for each chunk; a source change mid-read creates a hold, never mixed bytes.
create function portal_private.agent_cp_source_context_chunk_v1(p_job text,p_lease uuid,p_sha text,p_offset integer,p_limit integer) returns jsonb language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare c record;h jsonb;part bytea;n integer;
begin
 if coalesce(p_sha,'')!~'^[a-f0-9]{64}$' or p_offset is null or p_offset<0 or p_limit is null or p_limit not between 1 and 524288 then raise exception 'INVALID_AGENT_CP_SOURCE_CHUNK';end if;
 perform portal_private.agent_cp_live_lease_v1(p_job,p_lease);
 h:=portal_private.agent_cp_pending_source_hold_v1(p_job);if h is not null then return h;end if;
 select * into c from portal_private.agent_cp_source_candidate_v1(p_job);
 if not found or c.context->>'sha256' is distinct from p_sha then return portal_private.agent_cp_create_source_hold_v1(p_job,'QUALITY_PASSPORT_SCOPE_MISMATCH','["quality","documents"]'::jsonb);end if;
 n:=octet_length(c.pdf);if p_offset>n then raise exception 'INVALID_AGENT_CP_SOURCE_CHUNK';end if;
 part:=substring(c.pdf from p_offset+1 for p_limit);
 return jsonb_build_object('qualityPassport',c.context,'bytes64',encode(part,'base64'),'expectedBytes',n,'offset',p_offset,'nextOffset',p_offset+octet_length(part),'complete',p_offset+octet_length(part)=n);
end $f$;
revoke all on function portal_private.agent_cp_source_context_chunk_v1(text,uuid,text,integer,integer) from public,anon,authenticated,service_role;
-- Validate mandatory values against the immutable offer, never against a
-- submitted/recomputed purchase price. Quality text is verified natively
-- against the exact approved cached PDF, and documents binds its number.
create function portal_private.agent_cp_terms_valid_v1(p_job text,p_context jsonb,p_terms jsonb,p_digest text) returns boolean language plpgsql stable security invoker set search_path=pg_catalog,portal_private as $f$
declare j portal_private.agent_cp_jobs_v1%rowtype;c jsonb;k text;offer jsonb;begin_d date;end_d date;shipment text;includes text;
begin
 select * into j from portal_private.agent_cp_jobs_v1 where job_key=p_job;if not found then return false;end if;
 select context into c from portal_private.agent_cp_source_candidate_v1(p_job);if c is null or c is distinct from p_context then return false;end if;
 if jsonb_typeof(p_terms) is distinct from 'object' or (select count(*) from jsonb_object_keys(p_terms))<>4 or not(p_terms ?& array['quality','documents','shipment','priceIncludes']) or portal_private.agent_cp_sha_v1(p_terms) is distinct from p_digest then return false;end if;
 foreach k in array array['quality','documents','shipment','priceIncludes'] loop
  if jsonb_typeof(p_terms->k) is distinct from 'string' or length(btrim(p_terms->>k)) not between 2 and 240 or btrim(p_terms->>k) in ('—','–','-','N/A') or p_terms->>k~'[[:cntrl:]]' then return false;end if;
 end loop;
 offer:=j.offers->0;begin_d:=(offer->>'validFrom')::date;end_d:=(offer->>'validTo')::date;
 if begin_d>end_d then return false;end if;
 shipment:=case when extract(year from begin_d)=extract(year from end_d) and extract(month from begin_d)=extract(month from end_d) then to_char(begin_d,'DD')||'–'||to_char(end_d,'DD.MM.YYYY') else to_char(begin_d,'DD.MM.YYYY')||'–'||to_char(end_d,'DD.MM.YYYY') end;
 if offer->>'basis'='DAP' and offer->>'transport' in ('RAIL','ROAD') then includes:='Товар и '||case offer->>'transport' when 'RAIL' then 'ж/д доставка' else 'автодоставка' end||' до '||(offer->>'destination')||' (DAP)';
 elsif offer->>'basis' in ('FCA','CPT','CIP','FOB','CFR','CIF','EXW','DPU','DDP') and offer->>'transport' in ('RAIL','ROAD') then includes:='Товар на условиях '||(offer->>'basis')||' '||(offer->>'destination');else return false;end if;
 if p_terms->>'documents' is distinct from ('Паспорт качества '||(c->>'registryNumber')) or p_terms->>'shipment' is distinct from shipment or p_terms->>'priceIncludes' is distinct from includes then return false;end if;
 return true;
exception when invalid_text_representation or datetime_field_overflow or invalid_datetime_format then return false;
end $f$;
revoke all on function portal_private.agent_cp_terms_valid_v1(text,jsonb,jsonb,text) from public,anon,authenticated,service_role;
-- The source review is required BEFORE an unsigned artifact can be cached.
-- Exact legacy 17-key proof remains independent and checked as before.
create function portal_private.agent_cp_bind_source_review_v1(p_job text,p_lease uuid,p_unsigned text,p_context jsonb,p_terms jsonb,p_native jsonb,p_barcode jsonb) returns boolean language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare j portal_private.agent_cp_jobs_v1%rowtype;r portal_private.agent_cp_reservations_v1%rowtype;p portal_private.agent_cp_policy_v1%rowtype;v portal_private.agent_cp_source_reviews_v1%rowtype;d text;k text;
begin
 j:=portal_private.agent_cp_live_lease_v1(p_job,p_lease);
 if portal_private.agent_cp_pending_source_hold_v1(p_job) is not null then raise exception 'CP_SOURCE_HOLD';end if;
 select * into r from portal_private.agent_cp_reservations_v1 where job_key=p_job;select * into p from portal_private.agent_cp_policy_v1 where policy_id=j.policy_id;
 d:=portal_private.agent_cp_sha_v1(p_terms);
 if r.job_key is null or coalesce(p_unsigned,'')!~'^[a-f0-9]{64}$' or p_native->>'masterId' is distinct from p.policy#>>'{approvedAssets,masterId}' or p_native->>'sourceMasterSha256' is distinct from p.policy#>>'{approvedAssets,masterSha256}' or p_native->>'saleSha256' is distinct from j.sale_sha256 or p_native->>'recipientSha256' is distinct from portal_private.agent_cp_sha_v1(jsonb_build_object('company',j.company,'title',j.recipient_title,'name',j.recipient_name)) or p_native->>'registryNumber' is distinct from r.registry_number or coalesce(p_native->>'sourcePdfSha256','')!~'^[a-f0-9]{64}$' or coalesce(p_native->>'filledDocxSha256','')!~'^[a-f0-9]{64}$' or p_native->>'result' is distinct from 'PASS' or p_native->>'renderer' is distinct from 'NATIVE_WORD' or p_native->'pageCount' is distinct from '1'::jsonb or p_native->'synthetic' is distinct from 'false'::jsonb or p_native->'mandatoryTerms' is distinct from p_terms or p_native->>'mandatoryTermsSha256' is distinct from d or p_native->>'qualityPassportSha256' is distinct from p_context->>'sha256' or p_native->>'qualityPassportRegistryVersionId' is distinct from p_context->>'registryVersionId' then raise exception 'AGENT_CP_SOURCE_REVIEW_REQUIRED';end if;
 foreach k in array array['allPagesReviewed','saleFieldsVerified','recipientVerified','noPrivateFields','fontLayoutVerified','masterLayoutVerified','noSignatureOrSeal','mandatoryTermsVerified','barcodeUpperSpaceVerified','optionalContactSuppressed'] loop if p_native->k is distinct from 'true'::jsonb then raise exception 'AGENT_CP_SOURCE_REVIEW_REQUIRED';end if;end loop;
 if p_barcode->>'unsignedSha256' is distinct from p_unsigned or p_barcode->>'registryNumber' is distinct from r.registry_number or p_barcode->'barcodeVerified' is distinct from 'true'::jsonb or p_barcode->'synthetic' is distinct from 'false'::jsonb or jsonb_typeof(p_barcode->'barcodeRect') is distinct from 'array' or jsonb_array_length(p_barcode->'barcodeRect')<>4 or not portal_private.agent_cp_terms_valid_v1(p_job,p_context,p_terms,d) then raise exception 'AGENT_CP_SOURCE_REVIEW_REQUIRED';end if;
 -- Renderer must have measured canonical A4 upper recipient area (pt), not
 -- a footer location or a generic claim. Legacy Code128 proof also required.
 if exists(select 1 from jsonb_array_elements(p_barcode->'barcodeRect') x where jsonb_typeof(x) is distinct from 'number') or (p_barcode->'barcodeRect'->>0)::numeric<0 or (p_barcode->'barcodeRect'->>2)::numeric>447 or (p_barcode->'barcodeRect'->>1)::numeric not between 168 and 337 or (p_barcode->'barcodeRect'->>3)::numeric>361 or abs((p_barcode->'barcodeRect'->>2)::numeric-(p_barcode->'barcodeRect'->>0)::numeric-65*72/25.4)>.1 or abs((p_barcode->'barcodeRect'->>3)::numeric-(p_barcode->'barcodeRect'->>1)::numeric-8.5*72/25.4)>.1 then raise exception 'AGENT_CP_BARCODE_UPPER_REQUIRED';end if;
 select * into v from portal_private.agent_cp_source_reviews_v1 where job_key=p_job;
 if found then if v.unsigned_sha256 is distinct from p_unsigned or v.source_context is distinct from p_context or v.mandatory_terms is distinct from p_terms or v.native_review is distinct from p_native or v.barcode_proof is distinct from p_barcode then raise exception 'AGENT_CP_SOURCE_REVIEW_CONFLICT';end if;return true;end if;
 insert into portal_private.agent_cp_source_reviews_v1(job_key,unsigned_sha256,source_context,mandatory_terms,terms_sha256,native_review,barcode_proof) values(p_job,p_unsigned,p_context,p_terms,d,p_native,p_barcode);
 return true;
end $f$;
revoke all on function portal_private.agent_cp_bind_source_review_v1(text,uuid,text,jsonb,jsonb,jsonb,jsonb) from public,anon,authenticated,service_role;
create function portal_private.agent_cp_source_review_current_v1(p_job text,p_unsigned text) returns boolean language sql stable security definer set search_path=pg_catalog,portal_private as $f$
 select exists(select 1 from portal_private.agent_cp_source_reviews_v1 v where v.job_key=p_job and v.unsigned_sha256=p_unsigned and portal_private.agent_cp_pending_source_hold_v1(p_job) is null and portal_private.agent_cp_terms_valid_v1(p_job,v.source_context,v.mandatory_terms,v.terms_sha256))
$f$;
revoke all on function portal_private.agent_cp_source_review_current_v1(text,text) from public,anon,authenticated,service_role;
-- A distinct signed source envelope binds the actual final signed bytes to
-- the same reviewed mandatory terms. No historic 19-key QA widening.
create function portal_private.agent_cp_bind_source_signed_proof_v1(p_job text,p_lease uuid,p_signed text,p_proof jsonb) returns boolean language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare j portal_private.agent_cp_jobs_v1%rowtype;v portal_private.agent_cp_source_reviews_v1%rowtype;a portal_private.agent_cp_sign_authorizations_v1%rowtype;x portal_private.agent_cp_source_signed_proofs_v1%rowtype;k text;
begin
 j:=portal_private.agent_cp_live_lease_v1(p_job,p_lease);select * into v from portal_private.agent_cp_source_reviews_v1 where job_key=p_job;select * into a from portal_private.agent_cp_sign_authorizations_v1 where job_key=p_job;
 if v.job_key is null or a.job_key is null or a.unsigned_sha256 is distinct from v.unsigned_sha256 or not portal_private.agent_cp_source_review_current_v1(p_job,v.unsigned_sha256) or coalesce(p_signed,'')!~'^[a-f0-9]{64}$' or p_signed=v.unsigned_sha256 or jsonb_typeof(p_proof) is distinct from 'object' or (select count(*) from jsonb_object_keys(p_proof))<>14 or p_proof->>'contract' is distinct from 'AGENT_CP_SOURCE_TERMS_V1' or p_proof->>'saleSha256' is distinct from j.sale_sha256 or p_proof->>'recipientSha256' is distinct from v.native_review->>'recipientSha256' or p_proof->>'registryNumber' is distinct from v.native_review->>'registryNumber' or p_proof->>'sourcePdfSha256' is distinct from v.native_review->>'sourcePdfSha256' or p_proof->>'unsignedSha256' is distinct from v.unsigned_sha256 or p_proof->>'signedSha256' is distinct from p_signed or p_proof->>'mandatoryTermsSha256' is distinct from v.terms_sha256 or p_proof->>'qualityPassportSha256' is distinct from v.source_context->>'sha256' or p_proof->>'qualityPassportRegistryVersionId' is distinct from v.source_context->>'registryVersionId' or p_proof->>'result' is distinct from 'PASS' then raise exception 'AGENT_CP_SIGNED_SOURCE_PROOF_REQUIRED';end if;
 foreach k in array array['mandatoryTermsVerified','barcodeUpperSpaceVerified','optionalContactSuppressed'] loop if p_proof->k is distinct from 'true'::jsonb then raise exception 'AGENT_CP_SIGNED_SOURCE_PROOF_REQUIRED';end if;end loop;
 select * into x from portal_private.agent_cp_source_signed_proofs_v1 where job_key=p_job;
 if found then if x.signed_sha256 is distinct from p_signed or x.proof is distinct from p_proof then raise exception 'AGENT_CP_SIGNED_SOURCE_PROOF_CONFLICT';end if;return true;end if;
 insert into portal_private.agent_cp_source_signed_proofs_v1(job_key,signed_sha256,proof) values(p_job,p_signed,p_proof);return true;
end $f$;
revoke all on function portal_private.agent_cp_bind_source_signed_proof_v1(text,uuid,text,jsonb) from public,anon,authenticated,service_role;
-- Existing privileged entrypoints retain their exact validations. Their
-- INSERTs additionally require the new source proof, so calling the legacy
-- procedure directly cannot bypass the source lock for any new artifact.
create function portal_private.agent_cp_source_insert_gate_v1() returns trigger language plpgsql security invoker set search_path=pg_catalog,portal_private as $f$
begin
 if not portal_private.agent_cp_source_review_current_v1(new.job_key,new.unsigned_sha256) then raise exception 'AGENT_CP_REQUIRED_SOURCE_REVIEW';end if;
 if tg_table_name in ('agent_cp_signed_stages_v1','agent_cp_artifacts_v1') and not exists(select 1 from portal_private.agent_cp_source_signed_proofs_v1 v where v.job_key=new.job_key and v.signed_sha256=coalesce(to_jsonb(new)->>'signed_sha256',to_jsonb(new)->>'pdf_sha256')) then raise exception 'AGENT_CP_SIGNED_SOURCE_PROOF_REQUIRED';end if;
 return new;
end $f$;
revoke all on function portal_private.agent_cp_source_insert_gate_v1() from public,anon,authenticated,service_role;
create trigger agent_cp_unsigned_source_gate_v1 before insert on portal_private.agent_cp_unsigned_artifacts_v1 for each row execute function portal_private.agent_cp_source_insert_gate_v1();
create trigger agent_cp_sign_source_gate_v1 before insert on portal_private.agent_cp_sign_authorizations_v1 for each row execute function portal_private.agent_cp_source_insert_gate_v1();
create trigger agent_cp_signed_source_gate_v1 before insert on portal_private.agent_cp_signed_stages_v1 for each row execute function portal_private.agent_cp_source_insert_gate_v1();
create trigger agent_cp_artifact_source_gate_v1 before insert on portal_private.agent_cp_artifacts_v1 for each row execute function portal_private.agent_cp_source_insert_gate_v1();
create function portal_private.agent_cp_source_reservation_gate_v1() returns trigger language plpgsql security invoker set search_path=pg_catalog,portal_private as $f$
begin
 if portal_private.agent_cp_pending_source_hold_v1(new.job_key) is not null or not exists(select 1 from portal_private.agent_cp_source_candidate_v1(new.job_key)) then raise exception 'CP_SOURCE_HOLD';end if;
 return new;
end $f$;
revoke all on function portal_private.agent_cp_source_reservation_gate_v1() from public,anon,authenticated,service_role;
create trigger agent_cp_reservation_source_gate_v1 before insert on portal_private.agent_cp_reservations_v1 for each row execute function portal_private.agent_cp_source_reservation_gate_v1();
create or replace function portal_private.agent_cp_authorize_sign_v1(p_key text,p_lease uuid,p_unsigned text,p_confirm boolean,p_approval text) returns boolean language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare j portal_private.agent_cp_jobs_v1%rowtype;a portal_private.agent_cp_sign_authorizations_v1%rowtype;u portal_private.agent_cp_unsigned_artifacts_v1%rowtype;r portal_private.agent_cp_reservations_v1%rowtype;v record;
begin
 if p_confirm is distinct from true or coalesce(p_unsigned,'')!~'^[a-f0-9]{64}$' or p_approval is null or p_approval<>btrim(p_approval) or length(p_approval) not between 1 and 500 then raise exception 'INVALID_AGENT_CP_SIGN_AUTHORITY';end if;
 j:=portal_private.agent_cp_live_lease_v1(p_key,p_lease);
 if not portal_private.agent_cp_source_review_current_v1(p_key,p_unsigned) then raise exception 'AGENT_CP_REQUIRED_SOURCE_REVIEW';end if;
 lock table portal_private.assistant_document_register_v1,portal_private.assistant_document_versions_v1 in share mode;
 select * into u from portal_private.agent_cp_unsigned_artifacts_v1 where job_key=p_key;if not found or u.unsigned_sha256 is distinct from p_unsigned or u.policy_id is distinct from j.policy_id then raise exception 'AGENT_CP_CACHED_UNSIGNED_REQUIRED';end if;
 select * into r from portal_private.agent_cp_reservations_v1 where job_key=p_key;if not found or r.registry_id is distinct from u.registry_id or r.policy_id is distinct from j.policy_id then raise exception 'AGENT_CP_RESERVATION_REQUIRED';end if;
 select * into a from portal_private.agent_cp_sign_authorizations_v1 where job_key=p_key;
 if found then
  if a.unsigned_sha256<>p_unsigned or a.approval_reference<>p_approval then raise exception 'AGENT_CP_SIGN_AUTHORITY_CONFLICT';end if;
  select * into v from portal_private.agent_cp_reservation_source_v1(p_key,r.registry_id,false);
 else
  select * into v from portal_private.agent_cp_reservation_source_v1(p_key,r.registry_id,true);
 end if;
 if not found or v.reserved_version_id is distinct from r.reserved_version_id or v.registry_number is distinct from r.registry_number then raise exception 'AGENT_CP_RESERVATION_SOURCE_CHANGED';end if;
 if a.job_key is null then insert into portal_private.agent_cp_sign_authorizations_v1(job_key,unsigned_sha256,approval_reference) values(p_key,p_unsigned,p_approval);end if;
 return true;
end $f$;
revoke all on function portal_private.agent_cp_authorize_sign_v1(text,uuid,text,boolean,text) from public,anon,authenticated,service_role;

-- Replay of immutable artifacts is not authority to bypass an unresolved
-- source hold or a changed source. Re-check the same current source and
-- signed envelope before the original idempotent success path, on both
-- first insertion and exact replay; historical READY records stay untouched.
create or replace function portal_private.agent_cp_cache_unsigned_v1(p_key text,p_lease uuid,p_registry uuid,p_sha text,p_pdf bytea,p_proof jsonb) returns boolean language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare j portal_private.agent_cp_jobs_v1%rowtype;r portal_private.agent_cp_reservations_v1%rowtype;p portal_private.agent_cp_policy_v1%rowtype;u portal_private.agent_cp_unsigned_artifacts_v1%rowtype;v record;recipient_sha text;
begin
 j:=portal_private.agent_cp_live_lease_v1(p_key,p_lease);
 if coalesce(p_sha,'')!~'^[a-f0-9]{64}$' or p_pdf is null or octet_length(p_pdf) not between 5 and 16777216 or substring(p_pdf from 1 for 5)<>convert_to('%PDF-','UTF8') or encode(sha256(p_pdf),'hex')<>p_sha then raise exception 'AGENT_CP_UNSIGNED_BYTES_INVALID';end if;
 lock table portal_private.assistant_document_register_v1,portal_private.assistant_document_versions_v1 in share mode;
 select * into r from portal_private.agent_cp_reservations_v1 where job_key=p_key;if not found or r.registry_id is distinct from p_registry or r.policy_id is distinct from j.policy_id then raise exception 'AGENT_CP_RESERVATION_REQUIRED';end if;
 select * into p from portal_private.agent_cp_policy_v1 where policy_id=j.policy_id;
 recipient_sha:=portal_private.agent_cp_sha_v1(jsonb_build_object('company',j.company,'title',j.recipient_title,'name',j.recipient_name));
 if not portal_private.agent_cp_unsigned_qa_valid_v1(p_proof,p.policy#>>'{approvedAssets,masterId}',p.policy#>>'{approvedAssets,masterSha256}',p_sha,j.sale_sha256,recipient_sha,r.registry_number) then raise exception 'AGENT_CP_UNSIGNED_QA_REQUIRED';end if;
 if not portal_private.agent_cp_source_review_current_v1(p_key,p_sha) then raise exception 'AGENT_CP_REQUIRED_SOURCE_REVIEW';end if;
 select * into u from portal_private.agent_cp_unsigned_artifacts_v1 where job_key=p_key;
 if found then
  if u.registry_id is distinct from p_registry or u.policy_id is distinct from j.policy_id or u.source_master_sha is distinct from p.policy#>>'{approvedAssets,masterSha256}' or u.unsigned_sha256 is distinct from p_sha or u.pdf is distinct from p_pdf or u.proof is distinct from p_proof then raise exception 'AGENT_CP_IMMUTABLE_UNSIGNED_CONFLICT';end if;
  select * into v from portal_private.agent_cp_reservation_source_v1(p_key,p_registry,false);
 else
  select * into v from portal_private.agent_cp_reservation_source_v1(p_key,p_registry,true);
 end if;
 if not found or v.reserved_version_id is distinct from r.reserved_version_id or v.registry_number is distinct from r.registry_number then raise exception 'AGENT_CP_RESERVATION_SOURCE_CHANGED';end if;
 if u.job_key is null then insert into portal_private.agent_cp_unsigned_artifacts_v1(job_key,policy_id,registry_id,source_master_sha,unsigned_sha256,expected_bytes,pdf,proof) values(p_key,j.policy_id,p_registry,p.policy#>>'{approvedAssets,masterSha256}',p_sha,octet_length(p_pdf),p_pdf,p_proof);end if;
 return true;
end $f$;
revoke all on function portal_private.agent_cp_cache_unsigned_v1(text,uuid,uuid,text,bytea,jsonb) from public,anon,authenticated,service_role;
create or replace function portal_private.agent_cp_stage_signed_v1(p_key text,p_lease uuid,p_registry uuid,p_sha text,p_pdf bytea,p_qa jsonb) returns boolean language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $f$
declare j portal_private.agent_cp_jobs_v1%rowtype;r portal_private.agent_cp_reservations_v1%rowtype;u portal_private.agent_cp_unsigned_artifacts_v1%rowtype;a portal_private.agent_cp_sign_authorizations_v1%rowtype;st portal_private.agent_cp_signed_stages_v1%rowtype;v record;
begin
 j:=portal_private.agent_cp_live_lease_v1(p_key,p_lease);
 if coalesce(p_sha,'')!~'^[a-f0-9]{64}$' or p_pdf is null or octet_length(p_pdf) not between 5 and 16777216 or substring(p_pdf from 1 for 5)<>convert_to('%PDF-','UTF8') or encode(sha256(p_pdf),'hex')<>p_sha then raise exception 'AGENT_CP_SIGNED_BYTES_INVALID';end if;
 lock table portal_private.assistant_document_register_v1,portal_private.assistant_document_versions_v1 in share mode;
 select * into r from portal_private.agent_cp_reservations_v1 where job_key=p_key;
 select * into u from portal_private.agent_cp_unsigned_artifacts_v1 where job_key=p_key;
 select * into a from portal_private.agent_cp_sign_authorizations_v1 where job_key=p_key;
 if r.job_key is null or u.job_key is null or a.job_key is null or r.registry_id is distinct from p_registry or u.registry_id is distinct from p_registry or r.policy_id is distinct from j.policy_id or u.policy_id is distinct from j.policy_id or a.unsigned_sha256 is distinct from u.unsigned_sha256 or not portal_private.agent_cp_qa_valid_v1(p_qa,u.unsigned_sha256,p_sha) or p_qa->>'registryNumber' is distinct from r.registry_number then raise exception 'AGENT_CP_SIGNING_OR_QA_REQUIRED';end if;
 if not portal_private.agent_cp_source_review_current_v1(p_key,u.unsigned_sha256) then raise exception 'AGENT_CP_REQUIRED_SOURCE_REVIEW';end if;
 if not exists(select 1 from portal_private.agent_cp_source_signed_proofs_v1 src_signed where src_signed.job_key=p_key and src_signed.signed_sha256=p_sha) then raise exception 'AGENT_CP_SIGNED_SOURCE_PROOF_REQUIRED';end if;
 select * into st from portal_private.agent_cp_signed_stages_v1 where job_key=p_key;
 if found then
  if st.registry_id is distinct from p_registry or st.policy_id is distinct from j.policy_id or st.unsigned_sha256 is distinct from u.unsigned_sha256 or st.signed_sha256 is distinct from p_sha or st.pdf is distinct from p_pdf or st.qa is distinct from p_qa then raise exception 'AGENT_CP_IMMUTABLE_SIGNED_CONFLICT';end if;
  select * into v from portal_private.agent_cp_reservation_source_v1(p_key,p_registry,false);
 else
  select * into v from portal_private.agent_cp_reservation_source_v1(p_key,p_registry,true);
 end if;
 if not found or v.reserved_version_id is distinct from r.reserved_version_id or v.registry_number is distinct from r.registry_number then raise exception 'AGENT_CP_RESERVATION_SOURCE_CHANGED';end if;
 if st.job_key is null then insert into portal_private.agent_cp_signed_stages_v1(job_key,policy_id,registry_id,unsigned_sha256,signed_sha256,expected_bytes,pdf,qa) values(p_key,j.policy_id,p_registry,u.unsigned_sha256,p_sha,octet_length(p_pdf),p_pdf,p_qa);end if;
 return true;
end $f$;
revoke all on function portal_private.agent_cp_stage_signed_v1(text,uuid,uuid,text,bytea,jsonb) from public,anon,authenticated,service_role;

commit;
