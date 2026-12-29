begin;
-- Only the existing generic registry invalidation version is incremented.
-- No scope, card identifiers, status, result or finding enters the public channel.
drop trigger if exists risk_monitor_registry_signal_v4 on portal_private.risk_monitor_results_v1;
create trigger risk_monitor_registry_signal_v4
after insert or update or delete on portal_private.risk_monitor_results_v1
for each row execute function portal_private.rona_admin_operations_touch_v1('REGISTRY');
commit;
