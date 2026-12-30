begin;
-- New owner-only, unpublished registry. No seed, legacy import, market lookup,
-- access change or publication path. Formula premiums remain exact decimal text.
create function portal_private.formula_price_draft_valid_v1(p jsonb)
returns boolean language plpgsql immutable security invoker set search_path=pg_catalog as $fn$
declare f jsonb; s jsonb; opt jsonb; k text; v text;
begin
 if p is null or jsonb_typeof(p)<>'object' or octet_length(p::text)>8192 then return false;end if;
 if not(p ?& array['product','producer','supplier','currency','unit','transport','minimumWagons',
 'originCountryCode','destinationCountryCode','destination','border','basis','formula','fixedPrice','paymentDeadlineBankingDays',
 'validFrom','validTo','buyerPayments','supplierPayment','qualityPassportRegistryId','sourceReference','sourceDate'])
 or (select count(*) from jsonb_object_keys(p))<>22 then return false;end if;
 foreach k in array array['product','producer','supplier','destination','border'] loop
  if k in ('supplier','border') and p->k='null'::jsonb then continue;end if;
  v:=p->>k;
  if jsonb_typeof(p->k) is distinct from 'string' or v is null or v<>btrim(v) or length(v) not between 1 and 240 or v~'[[:cntrl:]]' then return false;end if;
 end loop;
 foreach k in array array['originCountryCode','destinationCountryCode'] loop
  if jsonb_typeof(p->k) is distinct from 'string' or (p->>k)!~'^[A-Z]{2}$' then return false;end if;
 end loop;
 if p->'currency' is distinct from '"USD"'::jsonb or p->'unit' is distinct from '"TONNE"'::jsonb
 or jsonb_typeof(p->'transport') is distinct from 'string' or (p->>'transport') not in ('RAIL','ROAD')
 or jsonb_typeof(p->'basis') is distinct from 'string' or (p->>'basis') not in ('EXW','FCA','CPT','CIP','DAP','DPU','DDP') then return false;end if;
 if p->>'transport'='RAIL' and (jsonb_typeof(p->'minimumWagons') is distinct from 'number' or (p->>'minimumWagons')!~'^[1-9][0-9]{0,3}$') then return false;end if;
 if p->>'transport'='ROAD' and p->'minimumWagons' is distinct from 'null'::jsonb then return false;end if;
 if p->'paymentDeadlineBankingDays'<>'null'::jsonb and (jsonb_typeof(p->'paymentDeadlineBankingDays')<>'number' or (p->>'paymentDeadlineBankingDays')!~'^[1-9][0-9]?$') then return false;end if;
 f:=p->'formula';
 if f='null'::jsonb then
  if jsonb_typeof(p->'fixedPrice') is distinct from 'string' or (p->>'fixedPrice')!~'^(0|[1-9][0-9]{0,8})([.][0-9]{1,6})?$' or (p->>'fixedPrice')::numeric<=0 then return false;end if;
 else
 if p->'fixedPrice' is distinct from 'null'::jsonb then return false;end if;
 if jsonb_typeof(f) is distinct from 'object' or not(f ?& array['indexCode','purchasePremium','salePremium','pricingDateBasis'])
 or (select count(*) from jsonb_object_keys(f))<>4 then return false;end if;
 if jsonb_typeof(f->'indexCode') is distinct from 'string' or (f->>'indexCode')!~'^[A-Za-z0-9][A-Za-z0-9_.-]{0,39}$'
 or f->'pricingDateBasis' is distinct from '"SHIPMENT_DATE"'::jsonb then return false;end if;
 foreach k in array array['purchasePremium','salePremium'] loop
  if jsonb_typeof(f->k) is distinct from 'string' or (f->>k)!~'^-?(0|[1-9][0-9]{0,8})([.][0-9]{1,6})?$' then return false;end if;
 end loop;
 end if;
 foreach k in array array['validFrom','validTo','sourceDate'] loop
  if k='sourceDate' and p->k='null'::jsonb then continue;end if;
  v:=p->>k;
  if jsonb_typeof(p->k) is distinct from 'string' or v!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or to_char(v::date,'YYYY-MM-DD')<>v then return false;end if;
 end loop;
 if (p->>'validFrom')::date>(p->>'validTo')::date then return false;end if;
 if jsonb_typeof(p->'buyerPayments') is distinct from 'array' or jsonb_array_length(p->'buyerPayments') not between 1 and 5 then return false;end if;
 if (select count(distinct value) from jsonb_array_elements(p->'buyerPayments'))<>jsonb_array_length(p->'buyerPayments') then return false;end if;
 for opt in select value from jsonb_array_elements(p->'buyerPayments') loop
  if jsonb_typeof(opt) is distinct from 'object' or not(opt ?& array['advancePercent','balancePercent','balanceTrigger'])
  or (select count(*) from jsonb_object_keys(opt))<>3 then return false;end if;
  foreach k in array array['advancePercent','balancePercent'] loop
   if jsonb_typeof(opt->k) is distinct from 'number' or (opt->>k)!~'^(0|[1-9][0-9]?|100)$' then return false;end if;
  end loop;
  if (opt->>'advancePercent')::int+(opt->>'balancePercent')::int<>100 or jsonb_typeof(opt->'balanceTrigger') is distinct from 'string'
  or (opt->>'balanceTrigger') not in ('SHIPMENT_DATE','BORDER_CROSSING','DAP_DELIVERY','DELIVERY','DOCUMENTS_RECEIVED','PREPAYMENT')
  or ((opt->>'balanceTrigger')='DAP_DELIVERY' and p->>'basis'<>'DAP') then return false;end if;
 end loop;
 s:=p->'supplierPayment';
 if s<>'null'::jsonb then
 if jsonb_typeof(s) is distinct from 'object' or not(s ?& array['advancePercent','balancePercent','balanceTrigger'])
 or (select count(*) from jsonb_object_keys(s))<>3 then return false;end if;
 foreach k in array array['advancePercent','balancePercent'] loop
  if jsonb_typeof(s->k) is distinct from 'number' or (s->>k)!~'^(0|[1-9][0-9]?|100)$' then return false;end if;
 end loop;
 if (s->>'advancePercent')::int+(s->>'balancePercent')::int<>100 then return false;end if;
 if s->'balanceTrigger'<>'null'::jsonb and (jsonb_typeof(s->'balanceTrigger') is distinct from 'string'
 or (s->>'balanceTrigger') not in ('SHIPMENT_DATE','BORDER_CROSSING','DAP_DELIVERY','DELIVERY','DOCUMENTS_RECEIVED','PREPAYMENT')) then return false;end if;
 end if;
 -- Registry linking is separately owned by a later quality-passport stage.
 if p->'qualityPassportRegistryId' is distinct from 'null'::jsonb then return false;end if;
 if p->'sourceReference'<>'null'::jsonb then
  v:=p->>'sourceReference';
  if jsonb_typeof(p->'sourceReference') is distinct from 'string' or v<>btrim(v) or length(v) not between 1 and 500 or v~'[[:cntrl:]]' then return false;end if;
 end if;
 return true;
exception when data_exception then return false;
end $fn$;
revoke all on function portal_private.formula_price_draft_valid_v1(jsonb) from public,anon,authenticated,service_role;

create table portal_private.formula_price_drafts_v1(
 draft_id uuid primary key default gen_random_uuid(),
 request_id uuid not null unique,
 revision smallint not null default 1 check(revision=1),
 payload jsonb not null check(portal_private.formula_price_draft_valid_v1(payload)),
 created_at timestamptz not null default clock_timestamp(),
 actor_source text not null check(actor_source in ('PORTAL_OWNER_SESSION','OWNER_INSTRUCTION_DOT')),
 actor_portal_user_id uuid,actor_auth_user_id uuid,actor_session_id uuid,
 approval_reference text,actor_database_role text not null default current_user,
 check((actor_source='PORTAL_OWNER_SESSION' and actor_portal_user_id is not null and actor_auth_user_id is not null
   and actor_session_id is not null and approval_reference is null)
 or (actor_source='OWNER_INSTRUCTION_DOT' and actor_portal_user_id is null and actor_auth_user_id is null
   and actor_session_id is null and approval_reference is not null and length(approval_reference) between 1 and 500))
);
alter table portal_private.formula_price_drafts_v1 enable row level security;
revoke all on portal_private.formula_price_drafts_v1 from public,anon,authenticated,service_role;

-- Independently verify the same pinned owner, actual active session and portal
-- role used by the Admin control plane. No role, actor or session from a browser body.
create function portal_private.formula_price_draft_owner_v1(p_actor_portal_user_id uuid,p_actor_auth_user_id uuid,p_actor_session_id uuid)
returns boolean language sql stable security definer set search_path=pg_catalog,portal_private as $fn$
 select exists(select 1 from portal_private.resolve_portal_auth(p_actor_auth_user_id,p_actor_session_id::text) a
 join auth.sessions s on s.id=p_actor_session_id and s.user_id=p_actor_auth_user_id
 join auth.users u on u.id=p_actor_auth_user_id
 where a.portal_user_id=p_actor_portal_user_id and a.session_allowed and 'ADMIN'=any(a.roles::text[])
 and (s.not_after is null or s.not_after>now()) and lower(u.email)='office_kg@ronaoil.com'
 and u.raw_app_meta_data->>'portal_identity'='OWNER_ADMIN')
$fn$;
revoke all on function portal_private.formula_price_draft_owner_v1(uuid,uuid,uuid) from public,anon,authenticated,service_role;

-- This helper is for a supervised owner-controlled SQL transaction ONLY.
-- No RPC/API grant or browser POST exists. Caller must independently authorize
-- the specific real draft; confirm and idempotency prevent accidental repeats.
create function portal_private.formula_price_draft_create_v1(p_request_id uuid,p_confirm boolean,p_payload jsonb,p_actor_portal_user_id uuid,p_actor_auth_user_id uuid,p_actor_session_id uuid)
returns jsonb language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $fn$
declare prior portal_private.formula_price_drafts_v1%rowtype;
begin
 if not portal_private.formula_price_draft_owner_v1(p_actor_portal_user_id,p_actor_auth_user_id,p_actor_session_id) then raise exception 'OWNER_REQUIRED';end if;
 if p_request_id is null or p_confirm is distinct from true or not portal_private.formula_price_draft_valid_v1(p_payload) then raise exception 'INVALID_FORMULA_DRAFT';end if;
 perform pg_advisory_xact_lock(hashtextextended('FORMULA_PRICE_DRAFT_V1:'||p_request_id::text,0));
 select * into prior from portal_private.formula_price_drafts_v1 where request_id=p_request_id;
 if found then
  if prior.actor_source<>'PORTAL_OWNER_SESSION' or prior.payload is distinct from p_payload or prior.actor_portal_user_id is distinct from p_actor_portal_user_id
  or prior.actor_auth_user_id is distinct from p_actor_auth_user_id or prior.actor_session_id is distinct from p_actor_session_id then raise exception 'FORMULA_DRAFT_REQUEST_CONFLICT';end if;
 else
  insert into portal_private.formula_price_drafts_v1(request_id,payload,actor_source,actor_portal_user_id,actor_auth_user_id,actor_session_id)
  values(p_request_id,p_payload,'PORTAL_OWNER_SESSION',p_actor_portal_user_id,p_actor_auth_user_id,p_actor_session_id) returning * into prior;
 end if;
 return jsonb_build_object('id',prior.draft_id,'revision',prior.revision,'status','DRAFT','createdAt',prior.created_at);
end $fn$;
revoke all on function portal_private.formula_price_draft_create_v1(uuid,boolean,jsonb,uuid,uuid,uuid) from public,anon,authenticated,service_role;

-- Supervised DB-owner entry from an independently verified explicit instruction
-- outside the Portal. The reference is an audit locator, not an auth token.
-- No Portal actor/session is invented. No role is granted execute. The trusted
-- DB owner must verify the exact approval and payload before invoking this.
create function portal_private.formula_price_draft_create_owner_instruction_v1(p_request_id uuid,p_confirm boolean,p_payload jsonb,p_approval_reference text)
returns jsonb language plpgsql volatile security invoker set search_path=pg_catalog,portal_private as $fn$
declare prior portal_private.formula_price_drafts_v1%rowtype;
begin
 if p_request_id is null or p_confirm is distinct from true or not portal_private.formula_price_draft_valid_v1(p_payload)
  or p_approval_reference is null or p_approval_reference<>btrim(p_approval_reference)
  or length(p_approval_reference) not between 1 and 500 or p_approval_reference~'[[:cntrl:]]'
 then raise exception 'INVALID_FORMULA_DRAFT';end if;
 perform pg_advisory_xact_lock(hashtextextended('FORMULA_PRICE_DRAFT_V1:'||p_request_id::text,0));
 select * into prior from portal_private.formula_price_drafts_v1 where request_id=p_request_id;
 if found then
  if prior.actor_source<>'OWNER_INSTRUCTION_DOT' or prior.payload is distinct from p_payload
  or prior.approval_reference is distinct from p_approval_reference or prior.actor_database_role<>current_user
  then raise exception 'FORMULA_DRAFT_REQUEST_CONFLICT';end if;
 else
  insert into portal_private.formula_price_drafts_v1(request_id,payload,actor_source,approval_reference)
  values(p_request_id,p_payload,'OWNER_INSTRUCTION_DOT',p_approval_reference) returning * into prior;
 end if;
 return jsonb_build_object('id',prior.draft_id,'revision',prior.revision,'status','DRAFT','createdAt',prior.created_at);
end $fn$;
revoke all on function portal_private.formula_price_draft_create_owner_instruction_v1(uuid,boolean,jsonb,text) from public,anon,authenticated,service_role;

create function portal_private.formula_price_draft_list_v1(p_actor_portal_user_id uuid,p_actor_auth_user_id uuid,p_actor_session_id uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,portal_private as $fn$
declare items jsonb;
begin
 if not portal_private.formula_price_draft_owner_v1(p_actor_portal_user_id,p_actor_auth_user_id,p_actor_session_id) then raise exception 'OWNER_REQUIRED';end if;
 select coalesce(jsonb_agg(payload||jsonb_build_object('id',draft_id,'revision',revision,'status','DRAFT','createdAt',created_at)
 order by created_at desc,draft_id),'[]'::jsonb) into items from portal_private.formula_price_drafts_v1;
 return jsonb_build_object('source','FORMULA_DRAFT_V1','items',items);
end $fn$;
revoke all on function portal_private.formula_price_draft_list_v1(uuid,uuid,uuid) from public,anon,authenticated,service_role;
-- Existing Admin Edge direct database connection is the only web reader.
commit;
