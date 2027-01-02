begin;
-- Local disabled additive workflow for the two new nonbinding request modes.
-- No legacy price agreement, counter, resource, deal rows or grant are changed.
create table portal_private.client_request_response_events_v1(
 event_id uuid primary key default gen_random_uuid(),application_key uuid not null references portal_private.client_application_registry_v2(application_key),
 application_id text not null,revision integer not null check(revision>0),prior_event_id uuid references portal_private.client_request_response_events_v1(event_id),
 source_sha256 text not null check(source_sha256~'^[a-f0-9]{64}$'),action text not null check(action in ('DECIDE','CLIENT_ACCEPT','CLIENT_DECLINE','REJECT','CONFIRM_RESOURCE','REFUSE_RESOURCE')),
 state_after text not null check(state_after in ('COUNTER_PENDING','RESOURCE_PENDING','RESOURCE_CONFIRMED','CLOSED')),
 terms jsonb not null,terms_sha256 text not null check(terms_sha256~'^[a-f0-9]{64}$'),decision_evidence jsonb not null,
 actor_role portal_private.portal_role_enum not null check(actor_role in ('ADMIN','CLIENT')),
 actor_user_id uuid not null,actor_auth_id uuid not null,actor_session_id uuid not null,
 idempotency_key text not null,request_sha256 text not null check(request_sha256~'^[a-f0-9]{64}$'),request_id uuid not null,correlation_id uuid not null,
 created_at timestamptz not null default clock_timestamp(),unique(application_key,revision),unique(application_key,actor_role,idempotency_key)
);
alter table portal_private.client_request_response_events_v1 enable row level security;
revoke all on portal_private.client_request_response_events_v1 from public,anon,authenticated,service_role;
create trigger immutable_request_response_event_v1 before update or delete on portal_private.client_request_response_events_v1 for each row execute function portal_private.guard_application_append_only_v2();

-- Existing generic signal only, no payload, no new grant/publication. One
-- committed insert triggers the existing transaction-coalesced invalidation;
-- exact retries do not insert and rejected transactions roll it back.
create trigger request_response_operations_signal_v1 after insert on portal_private.client_request_response_events_v1 for each row execute function portal_private.rona_admin_operations_touch_v1('OPERATIONS');

create function portal_private.client_request_price_normalize_v1(p jsonb) returns jsonb language plpgsql immutable set search_path=pg_catalog as $f$
declare k text;c text;v text;idx text;
begin
 if p is null or p='null'::jsonb then return null;end if;
 if jsonb_typeof(p) is distinct from 'object' or jsonb_typeof(p->'kind')<>'string' or jsonb_typeof(p->'currency')<>'string' or coalesce(p->>'currency','')!~'^[A-Z]{3}$' then raise exception 'REQUEST_RESPONSE_PRICE_INVALID';end if;
 k:=p->>'kind';c:=p->>'currency';
 if k='FIXED' and (select count(*) from jsonb_object_keys(p))=3 and p ?& array['kind','currency','unitPrice'] and jsonb_typeof(p->'unitPrice')='string' and coalesce(p->>'unitPrice','')~'^[0-9]{1,12}(\.[0-9]{1,6})?$' and (p->>'unitPrice')::numeric>0 then
  return jsonb_build_object('kind',k,'currency',c,'unitPrice',trim_scale((p->>'unitPrice')::numeric)::text);
 end if;
 if k='FORMULA' and (select count(*) from jsonb_object_keys(p))=5 and p ?& array['kind','currency','indexCode','salePremium','pricingDateBasis'] and jsonb_typeof(p->'indexCode')='string' and coalesce(p->>'indexCode','')~'^[A-Za-z0-9][A-Za-z0-9_.-]{0,39}$' and p->>'pricingDateBasis'='SHIPMENT_DATE' and jsonb_typeof(p->'salePremium')='string' and coalesce(p->>'salePremium','')~'^-?[0-9]{1,12}(\.[0-9]{1,6})?$' then
  return jsonb_build_object('kind',k,'currency',c,'indexCode',p->>'indexCode','salePremium',trim_scale((p->>'salePremium')::numeric)::text,'pricingDateBasis','SHIPMENT_DATE');
 end if;
 raise exception 'REQUEST_RESPONSE_PRICE_INVALID';
end $f$;
revoke all on function portal_private.client_request_price_normalize_v1(jsonb) from public,anon,authenticated,service_role;
create function portal_private.client_request_sale_price_v1(s jsonb) returns jsonb language plpgsql immutable set search_path=pg_catalog,portal_private as $f$
begin
 if s is null or s='null'::jsonb then return null;end if;
 if s->'formula'='null'::jsonb then return portal_private.client_request_price_normalize_v1(jsonb_build_object('kind','FIXED','currency',s->>'currency','unitPrice',s->>'fixedPrice'));end if;
 return portal_private.client_request_price_normalize_v1(jsonb_build_object('kind','FORMULA','currency',s->>'currency','indexCode',s#>>'{formula,indexCode}','salePremium',s#>>'{formula,salePremium}','pricingDateBasis',s#>>'{formula,pricingDateBasis}'));
end $f$;
revoke all on function portal_private.client_request_sale_price_v1(jsonb) from public,anon,authenticated,service_role;

-- Private original source. Reference fingerprint/revision stay private. All
-- commercial identity fields are fixed to the immutable originally submitted
-- scope. The native Admin form only changes price and calendar deferral rate.
create function portal_private.client_request_original_terms_v1(p_application_key uuid) returns jsonb language plpgsql stable security definer set search_path=pg_catalog,portal_private as $f$
declare x portal_private.client_published_offer_requests_v1%rowtype;y portal_private.client_alternative_inquiries_v1%rowtype;v jsonb;s jsonb;ref jsonb;terms jsonb;pay jsonb;price jsonb;rate text;daybasis integer;ratehash text;src_hash text;same_scope boolean;revision bigint;fingerprint text;published_at timestamptz;complete boolean;
begin
 select * into x from portal_private.client_published_offer_requests_v1 where application_key=p_application_key;
 if found then
  s:=x.sale;revision:=x.publication_revision;fingerprint:=x.publication_fingerprint;published_at:=x.published_at;
  pay:=jsonb_build_object('kind','PUBLISHED','option',x.payment_option,'bankingDays',s->'paymentDeadlineBankingDays','prepaymentPercent',x.payment_option->'advancePercent','deferralDays',null);
  price:=portal_private.client_request_sale_price_v1(s);
  terms:=jsonb_build_object('product',s->'product','transport',s->'transport','originCountryCode',s->'originCountryCode','basis',s->'basis','destination',jsonb_build_object('kind','PUBLISHED','countryCode',s->'destinationCountryCode','name',s->'destination','stationCode',null),'quantityTonnes',x.requested_tonnes::text,'vehicleCount',x.requested_wagons,'deliveryPeriod',jsonb_build_object('from',s->'validFrom','to',s->'validTo'),'consignee',x.consignee,'consigneeDestination',x.consignee_destination,'payment',pay,'price',price,'annualRatePercent',null,'dayCountBasis',null);
  src_hash:=portal_private.client_published_offer_sha_v1(jsonb_build_object('source','PUBLISHED','requestSha256',x.request_sha256,'publicationRevision',revision,'publicationFingerprint',fingerprint,'saleSha256',x.sale_sha256,'originalTerms',terms));
  return jsonb_build_object('terms',terms,'sourceSha256',src_hash,'publicationRevision',revision,'publicationFingerprint',fingerprint,'publishedAt',published_at,'saleSha256',x.sale_sha256,'applicableReference',true,'rateBase',null,'rateSourceSha256',null,'complete',true,'formulaReference',case when s->'formula'<>'null'::jsonb then portal_private.client_request_sale_price_v1(s) end);
 end if;
 select * into y from portal_private.client_alternative_inquiries_v1 where application_key=p_application_key;
 if not found then return null;end if;
 v:=y.source_snapshot;ref:=nullif(v->'reference','null'::jsonb);s:=ref->'sale';
 same_scope:=coalesce(ref is not null and v->>'product'=s->>'product' and v->>'transport'=s->>'transport' and v->>'originCountryCode'=s->>'originCountryCode' and v->>'basis'=s->>'basis' and v#>>'{destination,kind}'='PUBLISHED' and v#>>'{destination,countryCode}'=s->>'destinationCountryCode' and v#>>'{destination,name}'=s->>'destination' and (v->'deliveryPeriod'='null'::jsonb or ((v#>>'{deliveryPeriod,from}')::date>=(s->>'validFrom')::date and (v#>>'{deliveryPeriod,to}')::date<=(s->>'validTo')::date)),false);
 if same_scope then revision:=(ref->>'revision')::bigint;fingerprint:=ref->>'fingerprint';published_at:=(ref->>'publishedAt')::timestamptz;end if;
 if v->'clientProposedPrice'<>'null'::jsonb then price:=portal_private.client_request_price_normalize_v1(jsonb_build_object('kind','FIXED','currency',v#>>'{clientProposedPrice,currency}','unitPrice',v#>>'{clientProposedPrice,value}'));
 elsif same_scope then price:=portal_private.client_request_sale_price_v1(s);end if;
 if v->'requestedPayment'<>'null'::jsonb then pay:=jsonb_build_object('kind','REQUESTED','prepaymentPercent',v#>'{requestedPayment,prepaymentPercent}','deferralDays',v#>'{requestedPayment,deferralDays}','alternateRateRequested',v#>'{requestedPayment,alternateRateRequested}');
 elsif same_scope then pay:=jsonb_build_object('kind','PUBLISHED','option',ref->'paymentOption','bankingDays',s->'paymentDeadlineBankingDays','prepaymentPercent',ref#>'{paymentOption,advancePercent}','deferralDays',null);end if;
 if v#>>'{deferralEstimate,status}'='INDICATIVE_ONLY' then rate:=trim_scale((v#>>'{deferralEstimate,annualRatePercent}')::numeric)::text;daybasis:=(v#>>'{deferralEstimate,dayCountBasis}')::integer;ratehash:=v#>>'{deferralEstimate,rateSourceSha256}';end if;
 terms:=jsonb_build_object('product',v->'product','transport',v->'transport','originCountryCode',v->'originCountryCode','basis',v->'basis','destination',v->'destination','quantityTonnes',(v->>'quantityTonnes')::numeric::text,'vehicleCount',v->'vehicleCount','deliveryPeriod',v->'deliveryPeriod','consignee',v->'consignee','consigneeDestination',v->'consigneeDestination','payment',pay,'price',price,'annualRatePercent',rate,'dayCountBasis',daybasis);
 src_hash:=portal_private.client_published_offer_sha_v1(jsonb_build_object('source','ALTERNATIVE','requestSha256',y.request_sha256,'requestSnapshotSha256',portal_private.client_published_offer_sha_v1(v),'originalTerms',terms));
 complete:=price is not null and pay is not null and (not(coalesce((pay->>'prepaymentPercent')::integer,100)<100 and coalesce((pay->>'deferralDays')::integer,0)>0) or (rate is not null and daybasis is not null));
 return jsonb_build_object('terms',terms,'sourceSha256',src_hash,'publicationRevision',revision,'publicationFingerprint',fingerprint,'publishedAt',published_at,'saleSha256',case when same_scope then ref->>'saleSha256' end,'applicableReference',same_scope,'rateBase',rate,'rateSourceSha256',ratehash,'complete',complete,'formulaReference',case when same_scope and s->'formula'<>'null'::jsonb then portal_private.client_request_sale_price_v1(s) end);
end $f$;
revoke all on function portal_private.client_request_original_terms_v1(uuid) from public,anon,authenticated,service_role;

create function portal_private.client_request_original_current_v1(o jsonb) returns boolean language plpgsql stable set search_path=pg_catalog,portal_private as $f$
begin
 if o->>'applicableReference'<>'true' then return true;end if;
 return exists(select 1 from portal_private.formula_price_publications_v1 p where p.publication_revision=(o->>'publicationRevision')::bigint and p.publication_revision=(select max(publication_revision) from portal_private.formula_price_publications_v1) and p.fingerprint=o->>'publicationFingerprint' and p.published_at=(o->>'publishedAt')::timestamptz and 'CLIENT'=any(p.audience) and exists(select 1 from jsonb_array_elements(p.items)e where (e->>'validFrom')::date<=(now() at time zone 'Asia/Bishkek')::date and (e->>'validTo')::date>=(now() at time zone 'Asia/Bishkek')::date and portal_private.client_published_offer_sha_v1(portal_private.formula_price_sale_projection_v1(e))=o->>'saleSha256'));
end $f$;
revoke all on function portal_private.client_request_original_current_v1(jsonb) from public,anon,authenticated,service_role;

-- Display-only arithmetic, never an accounting amount or a future formula fix.
create function portal_private.client_request_response_amount_v1(t jsonb) returns jsonb language plpgsql immutable set search_path=pg_catalog as $f$
declare days integer;pre integer;basis integer;rate numeric;factor numeric;price numeric;
begin
 days:=(t#>>'{payment,deferralDays}')::integer;pre:=(t#>>'{payment,prepaymentPercent}')::integer;
 if coalesce(days,0)<=0 or coalesce(pre,100)>=100 then return null;end if;
 basis:=(t->>'dayCountBasis')::integer;rate:=(t->>'annualRatePercent')::numeric;
 if basis is null or rate is null then return jsonb_build_object('status','MANUAL_PENDING','amountConfirmed',false);end if;
 factor:=rate/100*(100-pre)/100*days/basis;
 if t#>>'{price,kind}'='FIXED' then price:=(t#>>'{price,unitPrice}')::numeric;end if;
 return jsonb_build_object('status','INDICATIVE_ONLY','fraction',factor::text,'surchargePerTonne',round(price*factor,2)::text,'priceWithDeferralPerTonne',(price+round(price*factor,2))::text,'currency',case when price is not null then t#>>'{price,currency}' end,'amountConfirmed',false);
end $f$;
revoke all on function portal_private.client_request_response_amount_v1(jsonb) from public,anon,authenticated,service_role;

-- Proposal validation. Known base 0..base; missing base is individually entered
-- nonnegative rate and cannot be auto-approved, even zero. 100% advance/no
-- calendar deferral is rate-null. Day count uses exact private approved policy
-- source, never an invented rate. Fixed/Formula price is explicit and exact.
create function portal_private.client_request_proposed_terms_v1(o jsonb,p_price jsonb,p_rate jsonb) returns jsonb language plpgsql stable security definer set search_path=pg_catalog,portal_private as $f$
declare t jsonb:=o->'terms';p jsonb;r text;rate numeric;base numeric;basis integer;pay jsonb;d portal_private.client_request_deferral_policy_v1%rowtype;dayhash text;
begin
 if t->'payment'='null'::jsonb then raise exception 'REQUEST_RESPONSE_PAYMENT_SOURCE_MISSING';end if;
 p:=portal_private.client_request_price_normalize_v1(p_price);if p is null then raise exception 'REQUEST_RESPONSE_PRICE_REQUIRED';end if;
 if p->>'currency'<>'USD' or coalesce(t#>>'{price,currency}','USD')<>'USD' then raise exception 'REQUEST_RESPONSE_CURRENCY_UNSUPPORTED';end if;
 if p->>'kind'='FORMULA' and (o->'formulaReference'='null'::jsonb or p->>'indexCode' is distinct from o#>>'{formulaReference,indexCode}' or p->>'currency' is distinct from o#>>'{formulaReference,currency}') then raise exception 'REQUEST_RESPONSE_FORMULA_SOURCE_REQUIRED';end if;
 if t#>>'{price,kind}'='FORMULA' and (t#>>'{price,salePremium}')::numeric<0 then raise exception 'REQUEST_RESPONSE_FORMULA_NEGATIVE_SOURCE_MANUAL';end if;
 if p->>'kind'='FORMULA' and (p->>'salePremium')::numeric<0 then raise exception 'REQUEST_RESPONSE_FORMULA_PREMIUM_NEGATIVE';end if;
 if t#>>'{price,kind}'='FORMULA' and p->>'kind'<>'FORMULA' or p->>'kind'='FORMULA' and coalesce(t#>>'{price,kind}','')<>'FORMULA' then raise exception 'REQUEST_RESPONSE_PRICE_MODE_CHANGE_DENIED';end if;
 pay:=t->'payment';
 if coalesce((pay->>'prepaymentPercent')::integer,100)<100 and coalesce((pay->>'deferralDays')::integer,0)>0 then
  if jsonb_typeof(p_rate) is distinct from 'string' or coalesce(p_rate#>>'{}','')!~'^[0-9]{1,12}(\.[0-9]{1,6})?$' then raise exception 'REQUEST_RESPONSE_RATE_REQUIRED';end if;
  rate:=(p_rate#>>'{}')::numeric;base:=(o->>'rateBase')::numeric;if base is not null and rate>base then raise exception 'REQUEST_RESPONSE_RATE_ABOVE_BASE';end if;
  basis:=(t->>'dayCountBasis')::integer;
  if basis is null then select * into d from portal_private.client_request_deferral_policy_v1 where effective_at<=now() and approved_at<=now() order by effective_at desc limit 1;if not found or d.day_count_basis is null then raise exception 'REQUEST_RESPONSE_DAY_COUNT_SOURCE_MISSING';end if;basis:=d.day_count_basis;dayhash:=portal_private.client_published_offer_sha_v1(jsonb_build_object('versionId',d.version_id,'dayCountBasis',basis,'approvedAt',d.approved_at,'approval',d.approval_reference));end if;
  r:=trim_scale(rate)::text;
 else if p_rate is distinct from 'null'::jsonb then raise exception 'REQUEST_RESPONSE_RATE_NOT_APPLICABLE';end if;end if;
 t:=t||jsonb_build_object('price',p,'annualRatePercent',r,'dayCountBasis',basis);
 return jsonb_build_object('terms',t,'dayCountSourceSha256',dayhash);
end $f$;
revoke all on function portal_private.client_request_proposed_terms_v1(jsonb,jsonb,jsonb) from public,anon,authenticated,service_role;
-- Private original source remains intact; working projection includes only
-- sanitized authoritative response terms, exact revision/CAS and state.
create function portal_private.client_request_response_view_v1(p_application_key uuid) returns jsonb language plpgsql stable security definer set search_path=pg_catalog,portal_private as $f$
declare o jsonb; e portal_private.client_request_response_events_v1%rowtype;t jsonb;initial jsonb;consent jsonb;resource jsonb;
begin
 o:=portal_private.client_request_original_terms_v1(p_application_key);if o is null then return null;end if;
 initial:=o->'terms';
 select * into e from portal_private.client_request_response_events_v1 where application_key=p_application_key order by revision desc limit 1;
 if not found then return jsonb_build_object('state','REVIEW','revision',0,'eventId',null,'terms',initial,'termsSha256',portal_private.client_published_offer_sha_v1(initial),'originalTerms',initial,'originalTermsSha256',portal_private.client_published_offer_sha_v1(initial),'originalSourceCurrent',portal_private.client_request_original_current_v1(o),'rateBase',o->'rateBase','clientConsent',null,'resource',null,'termsAgreed',false,'amountPreview',portal_private.client_request_response_amount_v1(initial),'dealAuthorized',false,'closed',false);end if;
 t:=e.terms;
 select jsonb_build_object('kind',case when action='CLIENT_ACCEPT' then 'AUTHENTIC_CLIENT_ACCEPTANCE' else 'ORIGINAL_TERMS_ALREADY_REQUESTED' end,'revision',revision,'eventId',event_id,'termsSha256',terms_sha256,'at',created_at) into consent from portal_private.client_request_response_events_v1 where application_key=p_application_key and (action='CLIENT_ACCEPT' or action='DECIDE' and state_after='RESOURCE_PENDING') order by revision desc limit 1;
 select jsonb_build_object('kind','OWNER_ATTESTATION','revision',revision,'eventId',event_id,'at',created_at) into resource from portal_private.client_request_response_events_v1 where application_key=p_application_key and action='CONFIRM_RESOURCE' order by revision desc limit 1;
 return jsonb_build_object('state',e.state_after,'revision',e.revision,'eventId',e.event_id,'terms',t,'termsSha256',e.terms_sha256,'originalTerms',initial,'originalTermsSha256',portal_private.client_published_offer_sha_v1(initial),'originalSourceCurrent',portal_private.client_request_original_current_v1(o),'rateBase',o->'rateBase','clientConsent',consent,'resource',resource,'termsAgreed',e.state_after in ('RESOURCE_PENDING','RESOURCE_CONFIRMED'),'amountPreview',portal_private.client_request_response_amount_v1(t),'dealAuthorized',false,'closed',e.state_after='CLOSED');
end $f$;
revoke all on function portal_private.client_request_response_view_v1(uuid) from public,anon,authenticated,service_role;

create function portal_private.client_request_admin_actor_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_imp uuid) returns void language plpgsql stable security definer set search_path=pg_catalog,portal_private as $f$
begin
 if p_imp is not null or p_actor is null or p_auth is null or p_sid is null or 1<>(select count(*) from portal_private.resolve_portal_auth(p_auth,p_sid) a join auth.sessions s on s.id=p_sid and s.user_id=p_auth where a.portal_user_id=p_actor and a.session_allowed and 'ADMIN'=any(a.roles::text[]) and (s.not_after is null or s.not_after>now())) then raise exception 'REQUEST_RESPONSE_ADMIN_SCOPE_DENIED';end if;
end $f$;
revoke all on function portal_private.client_request_admin_actor_v1(uuid,uuid,uuid,uuid) from public,anon,authenticated,service_role;

-- Append-only admin response, no synthetic agreement or old owner-action token.
-- Calls existing authority as authenticated Admin, never an effective Client.
-- CAS exact revision/event/terms; exact retry returns original event receipt.
create function portal_private.client_request_admin_response_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_imp uuid,b jsonb,p_request uuid,p_correlation uuid) returns jsonb language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $f$
declare a portal_private.client_applications%rowtype;o jsonb;v jsonb;prior portal_private.client_request_response_events_v1%rowtype;e portal_private.client_request_response_events_v1%rowtype;proposal jsonb;t jsonb;evidence jsonb;k text;action text;state_after text;fp text;rev integer;same boolean;
begin
 if jsonb_typeof(b) is distinct from 'object' or (select count(*) from jsonb_object_keys(b))<>9 or not(b ?& array['applicationId','expectedRevision','expectedEventId','expectedTermsSha256','action','price','annualRatePercent','resourceReference','idempotencyKey']) or length(b::text)>16000 or p_request is null or p_correlation is null or jsonb_typeof(b->'applicationId')<>'string' or coalesce(b->>'applicationId','')!~'^.+-IN-[0-9]{4}-[0-9]{3,}$' or coalesce(b->>'idempotencyKey','')!~'^[A-Za-z0-9._:-]{1,150}$' or jsonb_typeof(b->'expectedRevision')<>'number' or coalesce(b->>'expectedRevision','')!~'^[0-9]{1,9}$' or coalesce(b->>'expectedTermsSha256','')!~'^[a-f0-9]{64}$' or (b->'expectedEventId'<>'null'::jsonb and (jsonb_typeof(b->'expectedEventId')<>'string' or coalesce(b->>'expectedEventId','')!~'^[a-f0-9-]{36}$')) or jsonb_typeof(b->'resourceReference') not in ('null','string') or length(coalesce(b->>'resourceReference',''))>500 or b->>'action' not in ('DECIDE','REJECT','CONFIRM_RESOURCE','REFUSE_RESOURCE') then raise exception 'REQUEST_RESPONSE_INVALID';end if;
 k:=b->>'idempotencyKey';action:=b->>'action';fp:=portal_private.client_published_offer_sha_v1(b);
 perform 1 from portal_private.client_published_offer_request_policy_v1 where singleton and enabled and nullif(btrim(approval_reference),'') is not null for share;if not found then raise exception 'PUBLISHED_OFFER_REQUEST_NOT_ENABLED';end if;
 perform portal_private.application_operations_authority_v2();
 perform portal_private.client_request_admin_actor_v1(p_actor,p_auth,p_sid,p_imp);
 select * into a from portal_private.client_applications where application_id=b->>'applicationId' and price_mode::text in ('REQUEST_PUBLISHED_OFFER','REQUEST_ALTERNATIVE_INQUIRY') and lifecycle_state::text='ACTIVE';if not found then raise exception 'REQUEST_RESPONSE_SCOPE_DENIED';end if;
 perform pg_advisory_xact_lock(hashtextextended('RONA_REQUEST_RESPONSE:'||a.id::text,0));
 perform pg_advisory_xact_lock(hashtextextended('RONA_FORMULA_PRICE_PUBLICATION_V1',0));
 lock table portal_private.client_request_deferral_policy_v1 in share mode;
 perform portal_private.client_request_admin_actor_v1(p_actor,p_auth,p_sid,p_imp);
 select * into a from portal_private.client_applications where id=a.id and lifecycle_state::text='ACTIVE' for update;if not found then raise exception 'REQUEST_RESPONSE_SCOPE_DENIED';end if;
 o:=portal_private.client_request_original_terms_v1(a.id);if o is null then raise exception 'REQUEST_RESPONSE_SOURCE_MISSING';end if;
 select * into e from portal_private.client_request_response_events_v1 x where x.application_key=a.id and x.actor_role='ADMIN' and x.idempotency_key=k;
 if found then if e.request_sha256<>fp or e.actor_user_id<>p_actor then raise exception 'REQUEST_RESPONSE_IDEMPOTENCY_CONFLICT';end if;return jsonb_build_object('eventId',e.event_id,'revision',e.revision,'state',e.state_after,'termsSha256',e.terms_sha256,'nonbindingWorkflow',true,'dealAuthorized',false);end if;
 select * into prior from portal_private.client_request_response_events_v1 where application_key=a.id order by revision desc limit 1;
 v:=portal_private.client_request_response_view_v1(a.id);rev:=(v->>'revision')::integer;
 if rev<> (b->>'expectedRevision')::integer or v->>'eventId' is distinct from b->>'expectedEventId' or v->>'termsSha256' is distinct from b->>'expectedTermsSha256' then raise exception 'REQUEST_RESPONSE_STALE_CAS';end if;
 if v->>'state'='CLOSED' or v->>'state'='RESOURCE_CONFIRMED' then raise exception 'REQUEST_RESPONSE_TERMINAL';end if;
 if a.proposed_price is not null or a.proposed_currency is not null or a.linked_deal_key is not null or exists(select 1 from portal_private.application_lines l where l.application_key=a.id) or exists(select 1 from portal_private.deal_registrations l where l.application_key=a.id) then raise exception 'REQUEST_RESPONSE_LEGACY_AGREEMENT_CONFLICT';end if;
 t:=v->'terms';
 if action='DECIDE' and v->>'state'='REVIEW' then
  perform portal_private.assert_new_business_cooperation_v1(a.client_key);
  if b->'resourceReference'<>'null'::jsonb then raise exception 'REQUEST_RESPONSE_INVALID';end if;
  proposal:=portal_private.client_request_proposed_terms_v1(o,b->'price',b->'annualRatePercent');t:=proposal->'terms';
  same:=coalesce((o->>'complete')::boolean,false) and t=o->'terms' and portal_private.client_request_original_current_v1(o);
  state_after:=case when same then 'RESOURCE_PENDING' else 'COUNTER_PENDING' end;
  evidence:=jsonb_build_object('kind',case when same then 'APPROVED_EXACT_ORIGINALLY_REQUESTED_TERMS' else 'EXACT_COUNTEROFFER_REQUIRES_CLIENT_CONSENT' end,'originalTermsSha256',v->>'originalTermsSha256','originalSourceCurrent',portal_private.client_request_original_current_v1(o),'baseRate',o->'rateBase','rateSourceSha256',o->'rateSourceSha256','individualDayCountSourceSha256',proposal->'dayCountSourceSha256');
 elsif action='REJECT' and v->>'state' in ('REVIEW','COUNTER_PENDING') then state_after:='CLOSED';evidence:=jsonb_build_object('kind','OWNER_REJECTED');
 elsif action='CONFIRM_RESOURCE' and v->>'state'='RESOURCE_PENDING' then
  perform portal_private.assert_new_business_cooperation_v1(a.client_key);
  if v->'clientConsent'='null'::jsonb or v#>>'{clientConsent,termsSha256}' is distinct from v->>'termsSha256' then raise exception 'REQUEST_RESPONSE_CLIENT_CONSENT_REQUIRED';end if;
  state_after:='RESOURCE_CONFIRMED';evidence:=jsonb_build_object('kind','OWNER_ATTESTATION','sourceReference',b->'resourceReference','externalProofVerified',false,'acceptedTermsSha256',v->>'termsSha256');
 elsif action='REFUSE_RESOURCE' and v->>'state'='RESOURCE_PENDING' then state_after:='CLOSED';evidence:=jsonb_build_object('kind','OWNER_RESOURCE_REFUSAL');
 else raise exception 'REQUEST_RESPONSE_INVALID_TRANSITION';end if;
 if action<>'DECIDE' and (b->'price'<>'null'::jsonb or b->'annualRatePercent'<>'null'::jsonb or (action<>'CONFIRM_RESOURCE' and b->'resourceReference'<>'null'::jsonb)) then raise exception 'REQUEST_RESPONSE_INVALID';end if;
 insert into portal_private.client_request_response_events_v1(application_key,application_id,revision,prior_event_id,source_sha256,action,state_after,terms,terms_sha256,decision_evidence,actor_role,actor_user_id,actor_auth_id,actor_session_id,idempotency_key,request_sha256,request_id,correlation_id)
 values(a.id,a.application_id,rev+1,prior.event_id,o->>'sourceSha256',action,state_after,t,portal_private.client_published_offer_sha_v1(t),evidence,'ADMIN',p_actor,p_auth,p_sid,k,fp,p_request,p_correlation) returning * into e;
 return jsonb_build_object('eventId',e.event_id,'revision',e.revision,'state',e.state_after,'termsSha256',e.terms_sha256,'nonbindingWorkflow',true,'dealAuthorized',false);
end $f$;
revoke all on function portal_private.client_request_admin_response_v1(uuid,uuid,uuid,uuid,jsonb,uuid,uuid) from public,anon,authenticated,service_role;

-- Actual direct Client only. The Admin's real-client preview does not grant
-- authority to accept/decline on the customer's behalf. CAS is exact original
-- counter event, revision and complete commercial terms digest.
create function portal_private.client_request_client_response_v1(p_actor uuid,p_auth uuid,p_sid uuid,p_imp uuid,b jsonb,p_request uuid,p_correlation uuid) returns jsonb language plpgsql volatile security definer set search_path=pg_catalog,portal_private as $f$
declare a portal_private.client_applications%rowtype;s record;rechecked record;o jsonb;v jsonb;prior portal_private.client_request_response_events_v1%rowtype;e portal_private.client_request_response_events_v1%rowtype;k text;action text;next_state text;fp text;
begin
 if p_imp is not null or p_actor is null then raise exception 'REQUEST_RESPONSE_CLIENT_SCOPE_DENIED';end if;
 if jsonb_typeof(b) is distinct from 'object' or (select count(*) from jsonb_object_keys(b))<>8 or not(b ?& array['applicationId','clientId','contractId','expectedRevision','expectedEventId','expectedTermsSha256','action','idempotencyKey']) or p_request is null or p_correlation is null or length(b::text)>8000 or coalesce(b->>'applicationId','')!~'^.+-IN-[0-9]{4}-[0-9]{3,}$' or coalesce(b->>'idempotencyKey','')!~'^[A-Za-z0-9._:-]{1,150}$' or coalesce(b->>'expectedRevision','')!~'^[1-9][0-9]{0,8}$' or jsonb_typeof(b->'expectedRevision')<>'number' or coalesce(b->>'expectedEventId','')!~'^[a-f0-9-]{36}$' or coalesce(b->>'expectedTermsSha256','')!~'^[a-f0-9]{64}$' or b->>'action' not in ('CLIENT_ACCEPT','CLIENT_DECLINE') then raise exception 'REQUEST_RESPONSE_INVALID';end if;
 k:=b->>'idempotencyKey';action:=b->>'action';fp:=portal_private.client_published_offer_sha_v1(b);
 perform 1 from portal_private.client_published_offer_request_policy_v1 where singleton and enabled and nullif(btrim(approval_reference),'') is not null for share;if not found then raise exception 'PUBLISHED_OFFER_REQUEST_NOT_ENABLED';end if;
 perform portal_private.application_operations_authority_v2();
 select * into strict s from portal_private.client_published_offer_scope_v1(p_actor,p_auth,p_sid,p_actor,null,b->>'clientId',b->>'contractId');
 select * into a from portal_private.client_applications where application_id=b->>'applicationId' and client_key=s.client_key and contract_key=s.contract_key and price_mode::text in ('REQUEST_PUBLISHED_OFFER','REQUEST_ALTERNATIVE_INQUIRY') and lifecycle_state::text='ACTIVE';if not found then raise exception 'REQUEST_RESPONSE_CLIENT_SCOPE_DENIED';end if;
 perform pg_advisory_xact_lock(hashtextextended('RONA_REQUEST_RESPONSE:'||a.id::text,0));
 select * into strict rechecked from portal_private.client_published_offer_scope_v1(p_actor,p_auth,p_sid,p_actor,null,b->>'clientId',b->>'contractId');if (s.client_key,s.contract_key) is distinct from (rechecked.client_key,rechecked.contract_key) then raise exception 'REQUEST_RESPONSE_CLIENT_SCOPE_DENIED';end if;
 select * into a from portal_private.client_applications where id=a.id and client_key=s.client_key and contract_key=s.contract_key and lifecycle_state::text='ACTIVE' for update;if not found then raise exception 'REQUEST_RESPONSE_CLIENT_SCOPE_DENIED';end if;
 o:=portal_private.client_request_original_terms_v1(a.id);if o is null then raise exception 'REQUEST_RESPONSE_SOURCE_MISSING';end if;
 perform portal_private.assert_new_business_cooperation_v1(a.client_key);
 select * into e from portal_private.client_request_response_events_v1 x where x.application_key=a.id and x.actor_role='CLIENT' and x.idempotency_key=k;
 if found then if e.request_sha256<>fp or e.actor_user_id<>p_actor then raise exception 'REQUEST_RESPONSE_IDEMPOTENCY_CONFLICT';end if;return jsonb_build_object('eventId',e.event_id,'revision',e.revision,'state',e.state_after,'termsSha256',e.terms_sha256,'nonbindingWorkflow',true,'dealAuthorized',false);end if;
 select * into prior from portal_private.client_request_response_events_v1 where application_key=a.id order by revision desc limit 1;
 if not found or prior.revision<>(b->>'expectedRevision')::integer or prior.event_id::text is distinct from b->>'expectedEventId' or prior.terms_sha256 is distinct from b->>'expectedTermsSha256' then raise exception 'REQUEST_RESPONSE_STALE_CAS';end if;
 if prior.state_after<>'COUNTER_PENDING' or prior.action<>'DECIDE' or prior.actor_role<>'ADMIN' or prior.source_sha256<>o->>'sourceSha256' then raise exception 'REQUEST_RESPONSE_INVALID_TRANSITION';end if;
 if a.proposed_price is not null or a.proposed_currency is not null or a.linked_deal_key is not null or exists(select 1 from portal_private.application_lines l where l.application_key=a.id) or exists(select 1 from portal_private.deal_registrations l where l.application_key=a.id) then raise exception 'REQUEST_RESPONSE_LEGACY_AGREEMENT_CONFLICT';end if;
 if action='CLIENT_ACCEPT' then next_state:='RESOURCE_PENDING';else next_state:='CLOSED';end if;
 insert into portal_private.client_request_response_events_v1(application_key,application_id,revision,prior_event_id,source_sha256,action,state_after,terms,terms_sha256,decision_evidence,actor_role,actor_user_id,actor_auth_id,actor_session_id,idempotency_key,request_sha256,request_id,correlation_id)
 values(a.id,a.application_id,prior.revision+1,prior.event_id,o->>'sourceSha256',action,next_state,prior.terms,prior.terms_sha256,jsonb_build_object('kind',case when action='CLIENT_ACCEPT' then 'AUTHENTIC_CLIENT_ACCEPTANCE' else 'AUTHENTIC_CLIENT_DECLINED_TERMINAL' end,'counterEventId',prior.event_id,'counterRevision',prior.revision,'counterTermsSha256',prior.terms_sha256),'CLIENT',p_actor,p_auth,p_sid,k,fp,p_request,p_correlation) returning * into e;
 return jsonb_build_object('eventId',e.event_id,'revision',e.revision,'state',e.state_after,'termsSha256',e.terms_sha256,'nonbindingWorkflow',true,'dealAuthorized',false);
exception when no_data_found or too_many_rows then raise exception 'REQUEST_RESPONSE_CLIENT_SCOPE_DENIED';
end $f$;
revoke all on function portal_private.client_request_client_response_v1(uuid,uuid,uuid,uuid,jsonb,uuid,uuid) from public,anon,authenticated,service_role;

-- Existing canonical intake route is APPLIED and has exactly one durable
-- responsible-role task. Close only that linked task using the existing
-- lifecycle terminal status (also settles the existing AI runtime trigger),
-- preserving all task/intake identities, source and routing evidence. If the
-- existing scope or stage is ambiguous, roll the whole terminal event back.
create function portal_private.client_request_terminal_task_close_v1() returns trigger language plpgsql security definer set search_path=pg_catalog,portal_private as $f$
declare a portal_private.client_applications%rowtype;i portal_private.client_intake_v1%rowtype;t portal_private.staff_tasks%rowtype;old_status text;n integer;
begin
 if new.state_after<>'CLOSED' then return new;end if;
 select * into strict a from portal_private.client_applications where id=new.application_key and application_id=new.application_id and price_mode::text in ('REQUEST_PUBLISHED_OFFER','REQUEST_ALTERNATIVE_INQUIRY');
 select i0.* into strict i from portal_private.client_application_registry_v2 r join portal_private.client_intake_v1 i0 on i0.intake_id=r.primary_intake_id where r.application_key=a.id and r.retired_at is null and i0.application_key=a.id and i0.source_internal_key=a.id and i0.source_record_id=a.application_id and i0.source_kind='CLIENT_APPLICATION' and i0.actionable_type in ('PUBLISHED_OFFER_REQUEST','ALTERNATIVE_INQUIRY_REQUEST') and i0.client_key=a.client_key and i0.contract_key=a.contract_key and i0.responsible_role::text='OPERATIONS_DIRECTOR' and i0.routing_state='APPLIED' for update of i0;
 perform 1 from portal_private.client_intake_routing_outbox_v1 q where q.intake_id=i.intake_id and q.stage_key='RESPONSIBLE_ROLE_ROUTING' and q.state='APPLIED' for update;if not found then raise exception 'REQUEST_RESPONSE_TERMINAL_ROUTING_CONFLICT';end if;
 if (select count(*) from portal_private.client_intake_task_links_v1 l where l.intake_id=i.intake_id)<>1 then raise exception 'REQUEST_RESPONSE_TERMINAL_ROUTING_CONFLICT';end if;
 select st.* into strict t from portal_private.client_intake_task_links_v1 l join portal_private.staff_tasks st on st.id=l.staff_task_id where l.intake_id=i.intake_id and l.stage_key='RESPONSIBLE_ROLE_ROUTING' and st.application_key=a.id and st.client_key=a.client_key and st.contract_key=a.contract_key and st.assigned_functional_role::text='OPERATIONS_DIRECTOR' and st.source_type='CLIENT_INTAKE' and st.source_object_id=i.intake_id::text and not coalesce(st.qa_only,false) for update of st;
 old_status:=t.status::text;
 if old_status in ('NEW','ACKNOWLEDGED','IN_PROGRESS','WAITING') then
  update portal_private.staff_tasks set status='CLOSED'::portal_private.staff_task_status_enum,updated_at=now() where id=t.id and status::text=old_status;get diagnostics n=row_count;if n<>1 then raise exception 'REQUEST_RESPONSE_TERMINAL_ROUTING_CONFLICT';end if;
 elsif old_status not in ('DECIDED','COMPLETED','REJECTED','CLOSED') then raise exception 'REQUEST_RESPONSE_TERMINAL_ROUTING_CONFLICT';end if;
 update portal_private.client_intake_v1 set task_required=false,updated_at=now() where intake_id=i.intake_id;
 insert into portal_private.client_intake_audit_v1(intake_id,event_type,stage_key,details) values(i.intake_id,'REQUEST_RESPONSE_CLOSED','RESPONSIBLE_ROLE_ROUTING',jsonb_build_object('responseEventId',new.event_id,'applicationId',new.application_id,'taskId',t.task_id,'oldTaskStatus',old_status,'finalTaskStatus',case when old_status in ('NEW','ACKNOWLEDGED','IN_PROGRESS','WAITING') then 'CLOSED' else old_status end,'source','AUTHENTIC_REQUEST_RESPONSE_TERMINAL'));
 return new;
exception when no_data_found or too_many_rows then raise exception 'REQUEST_RESPONSE_TERMINAL_ROUTING_CONFLICT';
end $f$;
revoke all on function portal_private.client_request_terminal_task_close_v1() from public,anon,authenticated,service_role;
create trigger request_response_close_task_v1 after insert on portal_private.client_request_response_events_v1 for each row when (new.state_after='CLOSED') execute function portal_private.client_request_terminal_task_close_v1();
-- Extend only the existing task-required decision for immutable closed new
-- requests. All historical modes/conditions otherwise keep the exact source.
do $f$
declare d text;anchor text:='if p_application_key is null then return true; end if;';addition text:='if exists(select 1 from portal_private.client_request_response_events_v1 e where e.application_key=p_application_key and e.state_after=''CLOSED'') then return false; end if;';
begin
 select pg_get_functiondef('portal_private.client_intake_application_requires_task_v1(uuid)'::regprocedure) into d;
 if position(addition in d)>0 then return;end if;
 if position(anchor in d)=0 or (length(d)-length(replace(d,anchor,'')))/length(anchor)<>1 then raise exception 'REQUEST_RESPONSE_TASK_POLICY_SOURCE_CONFLICT';end if;
 execute replace(d,anchor,anchor||E'\n  '||addition);
end $f$;

-- Legacy rejection physically retires its own older request types. New
-- modes close only by an immutable response event, never through that old
-- terminal/delete path. No new delete privilege or historical data rewrite.
create function portal_private.client_request_response_legacy_terminal_guard_v1() returns trigger language plpgsql security definer set search_path=pg_catalog,portal_private as $f$
begin
 if old.price_mode::text in ('REQUEST_PUBLISHED_OFFER','REQUEST_ALTERNATIVE_INQUIRY') then
  if tg_op='DELETE' then raise exception 'REQUEST_RESPONSE_TERMINAL_LEDGER_REQUIRED';end if;
  if new.status::text in ('REJECTED','CANCELLED','CLOSED') or exists(select 1 from portal_private.client_request_response_events_v1 e where e.application_key=old.id and e.state_after='CLOSED') then raise exception 'REQUEST_RESPONSE_TERMINAL_LEDGER_REQUIRED';end if;
 end if;
 if tg_op='DELETE' then return old;end if;return new;
end $f$;
revoke all on function portal_private.client_request_response_legacy_terminal_guard_v1() from public,anon,authenticated,service_role;
create trigger z_client_request_response_legacy_terminal_guard_v1 before update or delete on portal_private.client_applications for each row execute function portal_private.client_request_response_legacy_terminal_guard_v1();

-- New workflow projection only. Closed requests are removed from the working
-- collection, without deleting their canonical register or immutable evidence.
-- The old business row and projection remain unchanged for all legacy modes.
alter function portal_private.application_business_row_v2(uuid) rename to application_business_row_request_response_base_v1;
create function portal_private.application_business_row_v2(p_application_key uuid) returns jsonb language plpgsql stable security definer set search_path=pg_catalog,portal_private as $f$
declare b jsonb;v jsonb;
begin
 b:=portal_private.application_business_row_request_response_base_v1(p_application_key);v:=portal_private.client_request_response_view_v1(p_application_key);
 if v is null then return b;end if;
 if b is null or b->'application_price'<>'null'::jsonb or b->'price_is_agreed'<>'false'::jsonb then raise exception 'REQUEST_RESPONSE_PROJECTION_CONFLICT';end if;
 return b||jsonb_build_object('request_response',v,'business_bucket',case v->>'state' when 'REVIEW' then 'NEW' when 'COUNTER_PENDING' then 'WORK' when 'RESOURCE_PENDING' then 'DECISION' when 'RESOURCE_CONFIRMED' then 'DECISION' else 'COMPLETED' end);
end $f$;
revoke all on function portal_private.application_business_row_v2(uuid),portal_private.application_business_row_request_response_base_v1(uuid) from public,anon,authenticated,service_role;
alter function portal_private.application_business_projection_v2(text,text,text) rename to application_business_projection_request_response_base_v1;
create function portal_private.application_business_projection_v2(p_audience text,p_client_id text default null,p_contract_id text default null) returns jsonb language plpgsql stable security definer set search_path=pg_catalog,portal_private as $f$
declare b jsonb;rows jsonb;
begin
 b:=portal_private.application_business_projection_request_response_base_v1(p_audience,p_client_id,p_contract_id);
 select coalesce(jsonb_agg(a order by ordinal),'[]'::jsonb) into rows from jsonb_array_elements(b->'applications') with ordinality r(a,ordinal) where coalesce(a#>>'{request_response,state}','')<>'CLOSED';
 return b||jsonb_build_object('applications',rows,'application_kpi',portal_private.application_business_kpi_v2(rows));
end $f$;
revoke all on function portal_private.application_business_projection_v2(text,text,text),portal_private.application_business_projection_request_response_base_v1(text,text,text) from public,anon,authenticated,service_role;
-- The current ROAD schema introduced client_applications.v. The historical
-- direct Client projection's unqualified JSON alias v becomes ambiguous in
-- the real SQL join. Qualify only those exact aliases, preserving the existing
-- authorization and any other current definition. Fail closed if unexpected.
do $f$
declare d text;n text;old_agg text:='jsonb_agg(v order by ordinal)';old_join text:='a.application_id=v->>''application_id''';new_agg text:='jsonb_agg(r.v order by r.ordinal)';new_join text:='a.application_id=r.v->>''application_id''';
begin
 select pg_get_functiondef('portal_private.application_business_authorized_v2(uuid,uuid,text,text,text)'::regprocedure) into d;
 if position(old_agg in d)>0 and position(old_join in d)>0 and (length(d)-length(replace(d,old_agg,'')))/length(old_agg)=1 and (length(d)-length(replace(d,old_join,'')))/length(old_join)=1 then
  n:=replace(replace(d,old_agg,new_agg),old_join,new_join);execute n;
 elsif position(new_agg in d)>0 and position(new_join in d)>0 and position(old_agg in d)=0 and position(old_join in d)=0 then null;
 else raise exception 'REQUEST_RESPONSE_DIRECT_PROJECTION_SOURCE_CONFLICT';end if;
end $f$;
commit;
