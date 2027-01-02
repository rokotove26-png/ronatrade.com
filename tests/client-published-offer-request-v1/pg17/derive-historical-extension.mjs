// Build the minimal post-pinned-baseline fixture extensions from exact source.
// This prints SQL ONLY, never opens a database or reads a production record.
import {readFileSync} from 'node:fs';
const migration=n=>readFileSync(new URL('../../../supabase/migrations/'+n,import.meta.url),'utf8');
const slice=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);if(i<0||j<=i)throw Error('Exact future fixture source boundary changed');return s.slice(i,j);};
const a=migration('20260919223000_admin_impersonation_entity_retirement_v1.sql'),risk=migration('20261230134500_risk_monitor_acceptance_v5.sql'),road=migration('20261228190500_portal_transport_v1_schema.sql'),marker=migration('20260920154500_admin_operations_current_v1_event_driven.sql');
const minimal=`-- Only supplements omitted by the old official fixture. Real historical application triggers, numbering/intake/tasks and auth/binding fixture retained. No actual current records.
alter table portal_private.clients add column lifecycle_state portal_private.lifecycle_state_enum not null default 'ACTIVE';
alter table portal_private.clients add column authority_state portal_private.authority_state_enum not null default 'CONFIRMED';
alter table portal_private.contracts add column lifecycle_state portal_private.lifecycle_state_enum not null default 'ACTIVE';
alter table portal_private.contracts add column authority_state portal_private.authority_state_enum not null default 'CONFIRMED';
alter table portal_private.portal_users add column authority_state portal_private.authority_state_enum not null default 'CONFIRMED';
alter table portal_private.client_user_bindings add column authority_state portal_private.authority_state_enum not null default 'CONFIRMED';
create table if not exists portal_private.agent_persons(id uuid primary key default gen_random_uuid());
create table if not exists portal_private.portal_user_roles(user_id uuid not null, role portal_private.portal_role_enum not null,status portal_private.binding_status_enum not null default 'ACTIVE',revoked_at timestamptz,primary key(user_id,role));
insert into portal_private.portal_user_roles(user_id,role) select user_id,role::portal_private.portal_role_enum from portal_private.qa_session_roles cross join lateral unnest(roles) role where role in ('ADMIN','CLIENT');
create table if not exists auth.users(id uuid primary key);
alter table auth.users add column if not exists email text;
alter table auth.users add column if not exists raw_app_meta_data jsonb;
create function portal_private.resolve_portal_auth(p_auth uuid,p_sid text) returns table(portal_user_id uuid,display_name text,roles text[],session_allowed boolean) language sql stable as $$select * from portal_private.resolve_portal_auth(p_auth,p_sid::uuid)$$;
alter table portal_private.client_applications add column v text not null default 'rail' check(v in ('rail','road'));
alter table portal_private.client_applications add column road_destination_address text;
alter table portal_private.client_applications add constraint road_application_address_required check(v<>'road' or road_destination_address is not null and length(btrim(road_destination_address)) between 1 and 500);
alter table portal_private.portal_reverse_events add column if not exists lifecycle_state portal_private.lifecycle_state_enum not null default 'ACTIVE';
alter table portal_private.portal_reverse_events add column if not exists authority_state portal_private.authority_state_enum not null default 'SOURCE_RECEIVED';
`;
process.stdout.write(minimal+slice(a,'create table if not exists portal_private.admin_impersonation_sessions','create table if not exists portal_private.admin_impersonation_events')+slice(a,'create or replace function portal_private.assert_admin_client_impersonation_business_v2(','create or replace function portal_private.submit_admin_impersonated_client_application_bundle_v2(')+slice(risk,'create table portal_private.risk_monitor_suspension_events_v5(','create function portal_private.risk_monitor_review_facts_v5()')+slice(risk,'create function portal_private.risk_monitor_company_suspended_v1(','commit;')+slice(road,'CREATE TABLE portal_private.road_planning_norm_v1 (','INSERT INTO portal_private.road_planning_norm_v1')+slice(marker,'create table if not exists public.rona_admin_operations_invalidation_v1','do $$')+slice(marker,'CREATE OR REPLACE FUNCTION portal_private.rona_admin_operations_touch_v1()','do $$')+"create trigger rona_admin_operations_signal_v1 after insert or update or delete on portal_private.staff_tasks for each row execute function portal_private.rona_admin_operations_touch_v1('OPERATIONS');\n"+"alter table public.rona_admin_operations_invalidation_v1 drop constraint rona_admin_operations_invalidation_v1_domain_check;alter table public.rona_admin_operations_invalidation_v1 add constraint rona_admin_operations_invalidation_v1_domain_check check(domain in ('OPERATIONS','DEALS','DOCUMENTS','FINANCE','RAIL','REGISTRY','PRICES'));\n");
