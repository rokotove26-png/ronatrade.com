begin;
-- Owner-approved quality passport binding and exact private cache. Existing
-- validated pricing payloads, price publication, contract cache and grants
-- remain unchanged. No seed, external Drive URL, or user-facing write method.
create table portal_private.formula_price_passport_v1(
 draft_id uuid primary key references portal_private.formula_price_drafts_v1(draft_id) on delete restrict,
 draft_revision smallint not null,
 draft_identity_hash text not null check(draft_identity_hash~'^[a-f0-9]{64}$'),
 registry_id uuid not null references portal_private.assistant_document_register_v1(id) on delete restrict,
 registry_version_id uuid not null references portal_private.assistant_document_versions_v1(id) on delete restrict,
 source_drive_file_id text not null,source_drive_revision_id text,
 sha256 text not null check(sha256~'^[a-f0-9]{64}$'),
 expected_bytes integer not null check(expected_bytes between 5 and 16777216),
 pdf bytea not null default ''::bytea check(octet_length(pdf)<=expected_bytes),
 ready boolean not null default false,
 approval_reference text not null check(length(approval_reference) between 1 and 500),
 actor_database_role text not null default current_user,staged_at timestamptz not null default clock_timestamp(),verified_at timestamptz,
 check(not ready or (verified_at is not null and octet_length(pdf)=expected_bytes and
 substring(pdf from 1 for 5)=convert_to('%PDF-','UTF8') and encode(sha256(pdf),'hex')=sha256))
);
alter table portal_private.formula_price_passport_v1 enable row level security;
revoke all on portal_private.formula_price_passport_v1 from public,anon,authenticated,service_role;

create function portal_private.formula_price_passport_identity_v1(p_id uuid,p_revision smallint,p_payload jsonb)
returns text language sql immutable security invoker set search_path=pg_catalog as $fn$
 select encode(sha256(convert_to(jsonb_build_array(p_id,p_revision,p_payload->>'product',p_payload->>'producer',p_payload->>'originCountryCode')::text,'UTF8')),'hex')
$fn$;
revoke all on function portal_private.formula_price_passport_identity_v1(uuid,smallint,jsonb) from public,anon,authenticated,service_role;

-- Source must be the current registered RONA branded quality passport, with
-- authoritative version, Drive file/revision and hash still matching.
create function portal_private.formula_price_passport_source_v1(p_registry uuid,p_version uuid,p_sha text)
returns table(filename text,drive_file_id text,drive_revision_id text)
language sql stable security definer set search_path=pg_catalog,portal_private as $fn$
 select r.authoritative_filename,r.drive_file_id,r.drive_revision_id
 from portal_private.assistant_document_register_v1 r
 join lateral(select vv.* from portal_private.assistant_document_versions_v1 vv where vv.document_registry_id=r.id order by vv.version_number desc,vv.id desc limit 1) v on true
 where r.id=p_registry and v.id=p_version and r.status='REGISTERED'
 and r.document_type='QUALITY_PASSPORT / RONA_TRADE' and r.mime_type='application/pdf'
 and r.authoritative_filename~*'[.]pdf$' and r.authoritative_filename=v.authoritative_filename
 and r.drive_file_id is not null and r.drive_file_id<>'' and r.drive_file_id=v.drive_file_id
 and r.drive_revision_id is not distinct from v.drive_revision_id
 and lower(r.sha256)=p_sha and lower(v.sha256)=p_sha
 and r.source_ref~*'(RONA|BRAND)' and r.source_ref~*'(PASSPORT|КАЧЕСТВ)'
 and v.source_ref~*'(RONA|BRAND)' and v.source_ref~*'(PASSPORT|КАЧЕСТВ)'
 and (r.source_ref~*'(ANNEX|ORIGINAL|ОРИГИНАЛ)' or v.source_ref~*'(ANNEX|ORIGINAL|ОРИГИНАЛ)')
$fn$;
revoke all on function portal_private.formula_price_passport_source_v1(uuid,uuid,text) from public,anon,authenticated,service_role;

create function portal_private.formula_price_passport_binding_current_v1(p_draft uuid)
returns boolean language sql stable security definer set search_path=pg_catalog,portal_private as $fn$
 select exists(select 1 from portal_private.formula_price_passport_v1 b join portal_private.formula_price_drafts_v1 d on d.draft_id=b.draft_id
 join lateral portal_private.formula_price_passport_source_v1(b.registry_id,b.registry_version_id,b.sha256) s on true
 where b.draft_id=p_draft and b.draft_revision=d.revision and b.draft_identity_hash=portal_private.formula_price_passport_identity_v1(d.draft_id,d.revision,d.payload)
 and b.source_drive_file_id=s.drive_file_id and b.source_drive_revision_id is not distinct from s.drive_revision_id)
$fn$;
revoke all on function portal_private.formula_price_passport_binding_current_v1(uuid) from public,anon,authenticated,service_role;

-- Supervised DB-owner-only stage. Product/producer/origin must match the
-- exact selected draft; operator confirms document contents/identity against
-- the owner-approved source. Do not invent Portal user/session credentials.
-- Replacement requires the exact prior bound version and separate approval.
create function portal_private.formula_price_passport_begin_v1(p_draft uuid,p_product text,p_producer text,p_origin text,p_registry uuid,p_version uuid,p_sha text,p_expected_bytes integer,p_approval_reference text,p_prior_version uuid default null)
returns jsonb language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $fn$
declare d portal_private.formula_price_drafts_v1%rowtype; b portal_private.formula_price_passport_v1%rowtype;s record;identity_hash text;
begin
 if p_draft is null or p_registry is null or p_version is null or p_sha is null or p_sha!~'^[a-f0-9]{64}$' or p_expected_bytes not between 5 and 16777216 or p_expected_bytes is null
 or p_approval_reference is null or p_approval_reference<>btrim(p_approval_reference) or length(p_approval_reference) not between 1 and 500 or p_approval_reference~'[[:cntrl:]]'
 then raise exception 'INVALID_QUALITY_PASSPORT_STAGE';end if;
 perform pg_advisory_xact_lock(hashtextextended('FORMULA_PRICE_PASSPORT_V1:'||p_draft::text,0));
 select * into d from portal_private.formula_price_drafts_v1 where draft_id=p_draft for share;
 if not found or d.payload->>'product' is distinct from p_product or d.payload->>'producer' is distinct from p_producer or d.payload->>'originCountryCode' is distinct from p_origin then raise exception 'QUALITY_PASSPORT_DRAFT_CHANGED';end if;
 select * into s from portal_private.formula_price_passport_source_v1(p_registry,p_version,p_sha);
 if not found then raise exception 'QUALITY_PASSPORT_SOURCE_CHANGED';end if;
 identity_hash:=portal_private.formula_price_passport_identity_v1(d.draft_id,d.revision,d.payload);
 select * into b from portal_private.formula_price_passport_v1 where draft_id=p_draft for update;
 if found then
  if b.registry_id=p_registry and b.registry_version_id=p_version and b.sha256=p_sha and b.expected_bytes=p_expected_bytes and b.draft_identity_hash=identity_hash and b.source_drive_file_id=s.drive_file_id and b.source_drive_revision_id is not distinct from s.drive_revision_id
  then return jsonb_build_object('ready',b.ready,'offset',octet_length(b.pdf));end if;
  if p_prior_version is null or b.registry_version_id is distinct from p_prior_version then raise exception 'QUALITY_PASSPORT_BINDING_EXISTS';end if;
  update portal_private.formula_price_passport_v1 set draft_revision=d.revision,draft_identity_hash=identity_hash,registry_id=p_registry,registry_version_id=p_version,
   source_drive_file_id=s.drive_file_id,source_drive_revision_id=s.drive_revision_id,sha256=p_sha,expected_bytes=p_expected_bytes,pdf=''::bytea,
   ready=false,approval_reference=p_approval_reference,actor_database_role=current_user,staged_at=clock_timestamp(),verified_at=null where draft_id=p_draft;
 else
  if p_prior_version is not null then raise exception 'QUALITY_PASSPORT_BINDING_CHANGED';end if;
  insert into portal_private.formula_price_passport_v1(draft_id,draft_revision,draft_identity_hash,registry_id,registry_version_id,source_drive_file_id,source_drive_revision_id,sha256,expected_bytes,approval_reference)
   values(p_draft,d.revision,identity_hash,p_registry,p_version,s.drive_file_id,s.drive_revision_id,p_sha,p_expected_bytes,p_approval_reference);
 end if;
 return jsonb_build_object('ready',false,'offset',0);
end $fn$;
revoke all on function portal_private.formula_price_passport_begin_v1(uuid,text,text,text,uuid,uuid,text,integer,text,uuid) from public,anon,authenticated,service_role;

create function portal_private.formula_price_passport_append_v1(p_draft uuid,p_sha text,p_offset integer,p_chunk_base64 text)
returns jsonb language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $fn$
declare b portal_private.formula_price_passport_v1%rowtype;chunk bytea;bytes integer;offset_now integer;
begin
 if p_draft is null or p_sha is null or p_sha!~'^[a-f0-9]{64}$' or p_offset is null or p_offset<0 or p_chunk_base64 is null or length(p_chunk_base64) not between 4 and 699052 or p_chunk_base64!~'^[A-Za-z0-9+/]+={0,2}$'
 then raise exception 'INVALID_QUALITY_PASSPORT_CHUNK';end if;
 chunk:=decode(p_chunk_base64,'base64');bytes:=octet_length(chunk);
 if bytes not between 1 and 524288 then raise exception 'INVALID_QUALITY_PASSPORT_CHUNK';end if;
 perform pg_advisory_xact_lock(hashtextextended('FORMULA_PRICE_PASSPORT_V1:'||p_draft::text,0));
 select * into b from portal_private.formula_price_passport_v1 where draft_id=p_draft for update;
 if not found or b.sha256 is distinct from p_sha or not portal_private.formula_price_passport_binding_current_v1(p_draft) then raise exception 'QUALITY_PASSPORT_BINDING_CHANGED';end if;
 offset_now:=octet_length(b.pdf);
 -- Exact retry of a prior chunk never duplicates data.
 if p_offset+bytes<=offset_now and substring(b.pdf from p_offset+1 for bytes)=chunk then return jsonb_build_object('offset',offset_now,'ready',b.ready);end if;
 if b.ready or p_offset<>offset_now or p_offset+bytes>b.expected_bytes then raise exception 'QUALITY_PASSPORT_CHUNK_ORDER';end if;
 update portal_private.formula_price_passport_v1 set pdf=pdf||chunk where draft_id=p_draft;
 return jsonb_build_object('offset',offset_now+bytes,'ready',false);
end $fn$;
revoke all on function portal_private.formula_price_passport_append_v1(uuid,text,integer,text) from public,anon,authenticated,service_role;

create function portal_private.formula_price_passport_finalize_v1(p_draft uuid,p_sha text)
returns jsonb language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $fn$
declare b portal_private.formula_price_passport_v1%rowtype;
begin
 perform pg_advisory_xact_lock(hashtextextended('FORMULA_PRICE_PASSPORT_V1:'||p_draft::text,0));
 select * into b from portal_private.formula_price_passport_v1 where draft_id=p_draft for update;
 if not found or b.sha256 is distinct from p_sha or not portal_private.formula_price_passport_binding_current_v1(p_draft) then raise exception 'QUALITY_PASSPORT_BINDING_CHANGED';end if;
 if octet_length(b.pdf)<>b.expected_bytes or substring(b.pdf from 1 for 5)<>convert_to('%PDF-','UTF8') or encode(sha256(b.pdf),'hex')<>b.sha256 then raise exception 'QUALITY_PASSPORT_CHECKSUM_MISMATCH';end if;
 if not b.ready then update portal_private.formula_price_passport_v1 set ready=true,verified_at=clock_timestamp() where draft_id=p_draft;end if;
 return jsonb_build_object('ready',true,'bytes',b.expected_bytes,'sha256',b.sha256);
end $fn$;
revoke all on function portal_private.formula_price_passport_finalize_v1(uuid,text) from public,anon,authenticated,service_role;

create function portal_private.formula_price_passport_read_v1(p_draft uuid,p_actor_portal_user_id uuid,p_actor_auth_user_id uuid,p_actor_session_id uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,portal_private as $fn$
declare result jsonb;
begin
 if not portal_private.formula_price_draft_owner_v1(p_actor_portal_user_id,p_actor_auth_user_id,p_actor_session_id) then raise exception 'OWNER_REQUIRED';end if;
 if not portal_private.formula_price_passport_binding_current_v1(p_draft) then raise exception 'QUALITY_PASSPORT_NOT_CURRENT';end if;
 select jsonb_build_object('filename',s.filename,'bytes64',encode(b.pdf,'base64'),'sha256',b.sha256,'expectedBytes',b.expected_bytes)
 into result from portal_private.formula_price_passport_v1 b join lateral portal_private.formula_price_passport_source_v1(b.registry_id,b.registry_version_id,b.sha256) s on true
 where b.draft_id=p_draft and b.ready and b.source_drive_file_id=s.drive_file_id and b.source_drive_revision_id is not distinct from s.drive_revision_id
 and octet_length(b.pdf)=b.expected_bytes and encode(sha256(b.pdf),'hex')=b.sha256;
 if result is null then raise exception 'QUALITY_PASSPORT_NOT_READY';end if;
 return result;
end $fn$;
revoke all on function portal_private.formula_price_passport_read_v1(uuid,uuid,uuid,uuid) from public,anon,authenticated,service_role;
commit;
