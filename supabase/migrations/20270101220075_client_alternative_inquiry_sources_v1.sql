begin;
-- All reference/configuration data is owner-controlled private storage. This
-- candidate neither seeds actual policy/rail data nor grants any public role.
create table portal_private.client_request_rail_source_v1(
 version_id uuid primary key default gen_random_uuid(),effective_at timestamptz not null unique,
 source_sha256 text not null check(source_sha256~'^[a-f0-9]{64}$'),source_reference text not null check(length(btrim(source_reference)) between 1 and 500),
 approved_at timestamptz not null check(approved_at<=effective_at)
);
create table portal_private.client_request_rail_station_v1(
 version_id uuid not null references portal_private.client_request_rail_source_v1(version_id),country_code text not null check(country_code~'^[A-Z]{2}$'),
 station_code text not null check(station_code~'^[0-9]{6}$'),station_name text not null check(length(btrim(station_name)) between 1 and 320),
 primary key(version_id,country_code,station_code)
);
create table portal_private.client_request_deferral_policy_v1(
 version_id uuid primary key default gen_random_uuid(),effective_at timestamptz not null unique,approved_at timestamptz not null check(approved_at<=effective_at),
 approval_reference text not null check(length(btrim(approval_reference)) between 1 and 500),annual_rate_percent numeric not null check(annual_rate_percent>=0),
 day_count_basis integer check(day_count_basis in (360,365,366))
);
create table portal_private.client_publication_deferral_rate_v1(
 publication_revision bigint not null references portal_private.formula_price_publications_v1(publication_revision),
 publication_fingerprint text not null check(publication_fingerprint~'^[a-f0-9]{64}$'),sale_sha256 text not null check(sale_sha256~'^[a-f0-9]{64}$'),
 approval_reference text not null check(length(btrim(approval_reference)) between 1 and 500),approved_at timestamptz not null,
 annual_rate_percent numeric not null check(annual_rate_percent>=0),day_count_basis integer check(day_count_basis in (360,365,366)),
 primary key(publication_revision,sale_sha256)
);
do $f$ declare t text;begin foreach t in array array['client_request_rail_source_v1','client_request_rail_station_v1','client_request_deferral_policy_v1','client_publication_deferral_rate_v1'] loop
 execute format('alter table portal_private.%I enable row level security',t);
 execute format('revoke all on portal_private.%I from public,anon,authenticated,service_role',t);
 execute format('create trigger immutable_source_v1 before update or delete on portal_private.%I for each row execute function portal_private.guard_application_append_only_v2()',t);
end loop;end $f$;
-- Publish-side rate must refer to the exact already formed sale and may never
-- be approved later than the price snapshot. No retroactive default for Option.
create function portal_private.client_publication_deferral_rate_guard_v1() returns trigger language plpgsql set search_path=pg_catalog,portal_private as $f$
begin
 if not exists(select 1 from portal_private.formula_price_publications_v1 p where p.publication_revision=new.publication_revision and p.fingerprint=new.publication_fingerprint and new.approved_at<=p.published_at and p.xmin=pg_current_xact_id()::text::xid and 1=(select count(*) from jsonb_array_elements(p.items) e where portal_private.client_published_offer_sha_v1(portal_private.formula_price_sale_projection_v1(e))=new.sale_sha256)) then raise exception 'PUBLICATION_DEFERRAL_RATE_SOURCE_CONFLICT';end if;
 return new;
end $f$;
revoke all on function portal_private.client_publication_deferral_rate_guard_v1() from public,anon,authenticated,service_role;
create trigger publication_deferral_rate_source_v1 before insert on portal_private.client_publication_deferral_rate_v1 for each row execute function portal_private.client_publication_deferral_rate_guard_v1();

create function portal_private.client_inquiry_destination_v1(p_transport text,p_destination jsonb) returns jsonb language plpgsql stable security definer set search_path=pg_catalog,portal_private as $f$
declare s portal_private.client_request_rail_source_v1%rowtype; r portal_private.client_request_rail_station_v1%rowtype; k text;n text;c text;code text;
begin
 if jsonb_typeof(p_destination) is distinct from 'object' or (select count(*) from jsonb_object_keys(p_destination))<>4 or not(p_destination ?& array['kind','countryCode','name','stationCode'])
 or exists(select 1 from jsonb_each(p_destination)e where e.key in ('kind','countryCode','name') and jsonb_typeof(e.value)<>'string') then raise exception 'ALTERNATIVE_DESTINATION_INVALID';end if;
 k:=p_destination->>'kind';c:=p_destination->>'countryCode';n:=p_destination->>'name';code:=p_destination->>'stationCode';
 if c!~'^[A-Z]{2}$' or n<>btrim(n) or length(n) not between 1 and 500 or n~'[[:cntrl:]]' or (code is not null and (jsonb_typeof(p_destination->'stationCode')<>'string' or code!~'^[0-9]{6}$')) then raise exception 'ALTERNATIVE_DESTINATION_INVALID';end if;
 if p_transport='ROAD' and k='ROAD_ADDRESS' and code is null then return p_destination||jsonb_build_object('authority','CUSTOM_UNVERIFIED');end if;
 if p_transport='RAIL' and k='CUSTOM_RAIL' then return p_destination||jsonb_build_object('authority','CUSTOM_UNVERIFIED');end if;
 if p_transport='RAIL' and k='OFFICIAL_RAIL' and code is not null then
  select * into s from portal_private.client_request_rail_source_v1 where effective_at<=now() and approved_at<=now() order by effective_at desc limit 1;
  if not found then raise exception 'ALTERNATIVE_OFFICIAL_RAIL_SOURCE_MISSING';end if;
  select * into r from portal_private.client_request_rail_station_v1 where version_id=s.version_id and country_code=c and station_code=code and station_name=n;
  if not found then raise exception 'ALTERNATIVE_OFFICIAL_RAIL_MISMATCH';end if;
  return p_destination||jsonb_build_object('authority','SOURCE_VERIFIED','versionId',s.version_id,'sourceSha256',s.source_sha256);
 end if;
 raise exception 'ALTERNATIVE_DESTINATION_INVALID';
end $f$;
revoke all on function portal_private.client_inquiry_destination_v1(text,jsonb) from public,anon,authenticated,service_role;

-- Optional onward consignee place is informational metadata only. It never
-- changes the published destination, assumes a delivery leg or routing, or
-- applies a published price to that place. Its transport kind is independent
-- of the published leg and is used only to validate the supplied place.
create function portal_private.client_published_consignee_destination_v1(p jsonb) returns jsonb language plpgsql stable security definer set search_path=pg_catalog,portal_private as $f$
begin
 if p is null or p='null'::jsonb then return null;end if;
 return portal_private.client_inquiry_destination_v1(case when p->>'kind'='ROAD_ADDRESS' then 'ROAD' else 'RAIL' end,p);
end $f$;
revoke all on function portal_private.client_published_consignee_destination_v1(jsonb) from public,anon,authenticated,service_role;

-- Estimate only: canonical Option predicate matches published-price-view.js.
-- No numeric inherited price when commercial scope differs or own price is
-- proposed. No day basis, formula index or reference means no amount invented.
create function portal_private.client_inquiry_deferral_v1(p_reference_revision bigint,p_reference_fingerprint text,p_sale jsonb,p_same_scope boolean,p_requested_payment jsonb,p_quantity numeric) returns jsonb language plpgsql stable security definer set search_path=pg_catalog,portal_private as $f$
declare o boolean;rate numeric;days integer;prepay integer;basis integer;rate_source text;rate_hash text;factor numeric;price numeric;
 d portal_private.client_request_deferral_policy_v1%rowtype;f portal_private.client_publication_deferral_rate_v1%rowtype;
begin
 if p_requested_payment is null or p_requested_payment='null'::jsonb then return null;end if;
 if jsonb_typeof(p_requested_payment) is distinct from 'object' or (select count(*) from jsonb_object_keys(p_requested_payment))<>3 or not(p_requested_payment ?& array['prepaymentPercent','deferralDays','alternateRateRequested']) or jsonb_typeof(p_requested_payment->'alternateRateRequested')<>'boolean' or jsonb_typeof(p_requested_payment->'prepaymentPercent')<>'number' or jsonb_typeof(p_requested_payment->'deferralDays')<>'number' or coalesce(p_requested_payment->>'prepaymentPercent','')!~'^[0-9]{1,3}$' or coalesce(p_requested_payment->>'deferralDays','')!~'^[0-9]{1,9}$' then raise exception 'ALTERNATIVE_PAYMENT_INVALID';end if;
 prepay:=(p_requested_payment->>'prepaymentPercent')::integer;days:=(p_requested_payment->>'deferralDays')::integer;
 if prepay not between 0 and 100 or (prepay=100 and days<>0) then raise exception 'ALTERNATIVE_PAYMENT_INVALID';end if;
 if days=0 then return jsonb_build_object('status','REQUEST_ONLY','nonbinding',true,'approvalRequired',true,'requestedPayment',p_requested_payment);end if;
 if p_sale is null then return jsonb_build_object('status','MANUAL_PENDING','nonbinding',true,'approvalRequired',true,'requestedPayment',p_requested_payment,'reason','NO_PUBLISHED_PAYMENT_CONTEXT');end if;
 select exists(select 1 from jsonb_array_elements(p_sale->'buyerPayments') t where not(t->>'advancePercent'='100' and t->>'balancePercent'='0' and t->>'balanceTrigger'='PREPAYMENT')) into o;
 if o then
  select * into f from portal_private.client_publication_deferral_rate_v1 where publication_revision=p_reference_revision and publication_fingerprint=p_reference_fingerprint and sale_sha256=portal_private.client_published_offer_sha_v1(p_sale);
  if not found then return jsonb_build_object('status','MANUAL_PENDING','nonbinding',true,'approvalRequired',true,'requestedPayment',p_requested_payment,'reason','OPTION_RATE_NOT_PUBLISHED');end if;
  rate:=f.annual_rate_percent;basis:=f.day_count_basis;rate_source:='PUBLISHED_OPTION_RATE';rate_hash:=portal_private.client_published_offer_sha_v1(to_jsonb(f));
 else
  select * into d from portal_private.client_request_deferral_policy_v1 where effective_at<=now() and approved_at<=now() order by effective_at desc limit 1;
  if not found then return jsonb_build_object('status','MANUAL_PENDING','nonbinding',true,'approvalRequired',true,'requestedPayment',p_requested_payment,'reason','NO_OPTION_POLICY_MISSING','warningCode','BASE_100_PREPAYMENT_AGREEMENT_REQUIRED');end if;
  rate:=d.annual_rate_percent;basis:=d.day_count_basis;rate_source:='OWNER_NO_OPTION_POLICY';rate_hash:=portal_private.client_published_offer_sha_v1(to_jsonb(d));
 end if;
 if basis is not null then factor:=(rate/100)*(100-prepay)/100*days/basis;end if;
 if p_same_scope and p_sale->'formula'='null'::jsonb and coalesce(p_sale->>'fixedPrice','')~'^[0-9]+(\.[0-9]+)?$' then price:=(p_sale->>'fixedPrice')::numeric;end if;
 return jsonb_build_object('status','INDICATIVE_ONLY','nonbinding',true,'approvalRequired',true,'requestedPayment',p_requested_payment,'annualRatePercent',rate::text,'unpaidPercent',100-prepay,'dayCountBasis',basis,'rateSource',rate_source,'rateSourceSha256',rate_hash,'warningCode',case when not o then 'BASE_100_PREPAYMENT_AGREEMENT_REQUIRED' end,'indicativeSurchargeFraction',factor::text,'basePricePerTonne',price::text,'indicativeSurchargePerTonne',round(price*factor,2)::text,'indicativeSurchargeTotal',(round(price*factor,2)*p_quantity)::text,'currency',case when price is not null then p_sale->>'currency' end,'amountConfirmed',false);
end $f$;
revoke all on function portal_private.client_inquiry_deferral_v1(bigint,text,jsonb,boolean,jsonb,numeric) from public,anon,authenticated,service_role;
commit;
