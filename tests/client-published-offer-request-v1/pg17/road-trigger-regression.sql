\set ON_ERROR_STOP on
-- Run in actual disposable PG17 candidate with exact live ROAD source.
do $$begin if to_regclass('test_requests_v1.f') is null or to_regclass('portal_private.qa_session_roles') is null or current_database()<>'qa_candidate' then raise exception 'DISPOSABLE_DATABASE_REQUIRED';end if;end$$;
begin;
insert into portal_private.client_vehicle_planning_source_v1(effective_at,approved_at,approval_reference,product_classes,rail_norms,road_oils_norm,alternative_transports) values(now(),now(),'QA road trigger planning','{"QA SOURCE LPG":"LPG","QA SOURCE FORMULA":"GASOLINE","QA NEGATIVE FORMULA":"GASOLINE","QA OIL":"OILS"}','{"GASOLINE":57,"DIESEL":61,"LPG":34}',17,'{"QA SOURCE LPG":["RAIL","ROAD"],"QA OIL":["ROAD"]}');
insert into portal_private.road_planning_norm_v1(product_class,tonnes_per_vehicle,authority_reference,approved_at) values('LPG',19,'QA synthetic existing road norm',now()) on conflict(product_class) do nothing;
create function test_requests_v1.road_preview(b jsonb) returns jsonb language sql as $$select portal_private.client_request_preview_v1(test_application_v2.get('user1')::uuid,test_application_v2.get('auth1')::uuid,test_application_v2.get('session1')::uuid,test_application_v2.get('user1')::uuid,null,'ALTERNATIVE',b)$$;
insert into test_requests_v1.f select 'roadBody',test_requests_v1.get('ownUsd')||jsonb_build_object('idempotencyKey','QA-ROAD-APPROVED','reference',null,'product','QA SOURCE LPG','transport','ROAD','destination',jsonb_build_object('kind','ROAD_ADDRESS','countryCode','BB','name','QA Road Address / Unit B','stationCode',null),'quantityTonnes',null,'vehicleCount',null,'planning',null,'deferralPreview',null,'clientProposedPrice',jsonb_build_object('value','101.2','currency','USD'));
insert into test_requests_v1.f select 'roadPreview',test_requests_v1.road_preview(test_requests_v1.get('roadBody'));
update test_requests_v1.f set v=v||jsonb_build_object('quantityTonnes',v->'originalQuantityTonnes','vehicleCount',test_requests_v1.get('roadPreview')#>'{planning,plannedVehicleCount}','planning',test_requests_v1.get('roadPreview')->'planning','deferralPreview',test_requests_v1.get('roadPreview')->'deferralEstimate') where k='roadBody';
\if :before_fix
select test_application_v2.expect_error($q$select test_requests_v1.alternate(test_requests_v1.get('roadBody'))$q$,'TRANSPORT_PRICE_SOURCE_ABSENT');
select test_application_v2.check_true(not exists(select 1 from portal_private.client_alternative_inquiries_v1 where idempotency_key='QA-ROAD-APPROVED'),'exact old live trigger denied valid new road and atomically left no source');
\else
insert into test_requests_v1.f select 'roadReceipt',test_requests_v1.alternate(test_requests_v1.get('roadBody'));
select test_application_v2.check_true((select a.v='road' and a.road_destination_address='QA Road Address / Unit B' and a.destination='BB / QA Road Address / Unit B' and a.source_publication_item_id is null and a.source_publication_id is null and a.proposed_price is null and a.linked_deal_key is null and a.quantity_tonnes=(m.source_snapshot->>'originalQuantityTonnes')::numeric and m.source_snapshot#>>'{planning,transport}'='ROAD' and m.source_snapshot#>>'{planning,actualLoadConfirmed}'='false' and exists(select 1 from portal_private.client_intake_v1 i join portal_private.client_intake_task_links_v1 l on l.intake_id=i.intake_id where i.application_key=a.id) from portal_private.client_applications a join portal_private.client_alternative_inquiries_v1 m on m.application_key=a.id where a.application_id=test_requests_v1.get('roadReceipt')->>'application_id'),'exact ROAD approved alternative durable, no invented price item, exact address and requested qty');
select test_application_v2.check_true(test_requests_v1.alternate(test_requests_v1.get('roadBody'))=test_requests_v1.get('roadReceipt'),'exact ROAD alternative retry preserves receipt');
insert into test_requests_v1.f select 'roadCustomBody',test_requests_v1.get('roadBody')||jsonb_build_object('idempotencyKey','QA-ROAD-CUSTOM','productMode','CUSTOM_PRODUCT_UNVERIFIED','product','QA unknown road product','planning',null,'quantityTonnes',null,'vehicleCount',null,'deferralPreview',null);
insert into test_requests_v1.f select 'roadCustomPreview',test_requests_v1.road_preview(test_requests_v1.get('roadCustomBody'));
update test_requests_v1.f set v=v||jsonb_build_object('quantityTonnes',v->'originalQuantityTonnes','deferralPreview',test_requests_v1.get('roadCustomPreview')->'deferralEstimate') where k='roadCustomBody';
insert into test_requests_v1.f select 'roadCustomReceipt',test_requests_v1.alternate(test_requests_v1.get('roadCustomBody'));
select test_application_v2.check_true((select a.v='road' and a.road_destination_address='QA Road Address / Unit B' and a.source_publication_item_id is null and m.source_snapshot->>'productMode'='CUSTOM_PRODUCT_UNVERIFIED' and m.source_snapshot->'planning'='null'::jsonb and m.source_snapshot->'vehicleCount'='null'::jsonb from portal_private.client_applications a join portal_private.client_alternative_inquiries_v1 m on m.application_key=a.id where a.application_id=test_requests_v1.get('roadCustomReceipt')->>'application_id'),'manual custom preferred ROAD durable without fake plan/class or source');
select test_application_v2.expect_error($q$update portal_private.client_applications set v='rail' where application_id=test_requests_v1.get('roadReceipt')->>'application_id'$q$,'APPLICATION_TRANSPORT_IMMUTABLE');
select test_application_v2.expect_error($q$update portal_private.client_applications set destination='BB / QA forged' where application_id=test_requests_v1.get('roadReceipt')->>'application_id'$q$,'TRANSPORT_PRICE_SOURCE_ABSENT');
-- Run real canonical identity/number reservation and actual trigger chain; no
-- fake GUC alone, no disabled triggers, exact legacy old mode preserved.
create function test_requests_v1.road_forged(mode text,with_source boolean,wrong_address boolean) returns void language plpgsql as $$
declare cl uuid:=test_application_v2.get('client1')::uuid;ct uuid:=test_application_v2.get('contract1')::uuid;id uuid:=gen_random_uuid();appid text;b jsonb:=test_requests_v1.get('roadBody');snap jsonb;pi uuid;
begin
 appid:=portal_private.next_application_business_id(cl);
 if with_source and mode='REQUEST_ALTERNATIVE_INQUIRY' then
  b:=b||jsonb_build_object('idempotencyKey','QA-FORGED-ROAD');snap:=portal_private.client_alternative_inquiry_snapshot_v1(b,false);
  insert into portal_private.client_alternative_inquiries_v1(application_key,application_id,client_key,contract_key,idempotency_key,request_sha256,request_payload,source_snapshot,actor_user_id,actor_auth_id,actor_session_id,effective_user_id,request_id,correlation_id) values(id,appid,cl,ct,'QA-FORGED-ROAD',portal_private.client_published_offer_sha_v1(b),b,snap,test_application_v2.get('user1')::uuid,test_application_v2.get('auth1')::uuid,test_application_v2.get('session1')::uuid,test_application_v2.get('user1')::uuid,gen_random_uuid(),gen_random_uuid());
 elsif with_source then select publication_items.id into pi from portal_private.publication_items limit 1;update portal_private.publication_items set v='road' where publication_items.id=pi;end if;
 perform set_config('rona.application_atomic_bundle','on',true);
 insert into portal_private.client_applications(id,application_id,client_key,contract_key,source_publication_item_id,product,quantity_tonnes,delivery_basis,destination,delivery_method,payment_terms,price_mode,status,submitted_at,source_system,source_version,source_timestamp,authority_state,lifecycle_state,source_price_mode,source_submission_state,v,road_destination_address)
 values(id,appid,cl,ct,pi,b->>'product',(b->>'quantityTonnes')::numeric,b->>'basis',case when wrong_address then 'BB / QA forged address' else 'BB / QA Road Address / Unit B' end,'TO_BE_CONFIRMED','REQUESTED_TERMS_PENDING_RONA',mode::portal_private.price_mode_enum,'SUBMITTED',now(),'CLIENT_PORTAL','ALTERNATIVE_INQUIRY_V1',now(),'SOURCE_RECEIVED','ACTIVE',mode,'ALTERNATIVE_INQUIRY_V1:QA-FORGED-ROAD','road',case when wrong_address then 'QA forged address' else 'QA Road Address / Unit B' end);
end $$;
select test_application_v2.expect_error($q$select test_requests_v1.road_forged('REQUEST_ALTERNATIVE_INQUIRY',false,false)$q$,'TRANSPORT_PRICE_SOURCE_ABSENT');
select test_application_v2.expect_error($q$select test_requests_v1.road_forged('REQUEST_ALTERNATIVE_INQUIRY',true,true)$q$,'TRANSPORT_PRICE_SOURCE_ABSENT');
select test_application_v2.expect_error($q$select test_requests_v1.road_forged('ACCEPT_PUBLISHED_PRICE',false,false)$q$,'TRANSPORT_PRICE_SOURCE_ABSENT');
select test_application_v2.expect_error($q$select test_requests_v1.road_forged('ACCEPT_PUBLISHED_PRICE',true,false)$q$,'NO_CURRENT_PUBLISHED_PRICE');
select test_application_v2.check_true(not exists(select 1 from portal_private.client_alternative_inquiries_v1 where idempotency_key='QA-FORGED-ROAD'),'all forged/legacy denied attempts leave no new source');
\endif
rollback;
\echo REAL_POSTGRES_ROAD_TRIGGER_BOUNDARY_COMPLETE
