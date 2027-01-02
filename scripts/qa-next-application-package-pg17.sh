#!/usr/bin/env bash
# Exact disposable PG17 foundation and next application package migrations.
# Never connect to a real DB: loopback, dedicated port, pristine synthetic
# service, and an explicit QA marker are mandatory.
set -euo pipefail
[[ "${RONA_QA_DISPOSABLE_ONLY:-}" == SYNTHETIC_PG17 && "${PGHOST:-}" == 127.0.0.1 && "${PGPORT:-}" =~ ^55[0-9]{3}$ && "${PGUSER:-}" == postgres && "${PGDATABASE:-}" == postgres ]]
: "${RONA_QA_PG_DRIVER_MODULE:?pinned local pg driver required}"
P="${PSQL_BIN:-psql}"
test "$("$P" -XAt -U supabase_admin -v ON_ERROR_STOP=1 -c "select current_database()='postgres' and current_user='supabase_admin' and current_setting('server_version_num')::int between 170000 and 179999 and to_regnamespace('portal_private') is null and not exists(select 1 from pg_roles where rolname='postgres')")" = t
"$P" -X -U supabase_admin -v ON_ERROR_STOP=1 -c "create role postgres login nosuperuser createdb createrole bypassrls; alter database postgres owner to postgres; grant all on schema public to postgres;"
test "$("$P" -XAt -v ON_ERROR_STOP=1 -c 'select rolsuper from pg_roles where rolname=current_user')" = f
B="$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/rona-app-immutable-baseline.XXXXXX")"
trap 'rm -rf "$B"' EXIT
git archive c4e93c8445a84aa987588558823533be2d1f4511 tests/client-intake-v1 supabase/migrations | tar -x -C "$B"
apply(){ for f in "$@"; do echo "EXACT_FIXTURE_FILE $f"; "$P" -X -v ON_ERROR_STOP=1 -f "$f"; done; }
sql(){ "$P" -X -v ON_ERROR_STOP=1 -c "$1"; }
# Same immutable foundation used by the registered existing canonical QA job.
apply "$B/tests/client-intake-v1/pg17/baseline.sql" "$B/tests/client-intake-v1/pg17/client-projection-dependencies.sql"
apply "$B"/supabase/migrations/20260915123*_client_intake*.sql "$B"/supabase/migrations/20260916010000_client_intake_p1_completion_v1.sql
apply tests/client-application-business-v2/pg17/production-shape-extension.sql tests/client-application-business-v2/pg17/review-dependencies.sql
apply supabase/migrations/20260916110[0-5]00_client_application*.sql tests/client-application-business-v2/pg17/integration.sql
apply supabase/migrations/20260916110[6-9]00_client_application*.sql supabase/migrations/20260916194500_client_application_resource_projection_authority_v3.sql
apply tests/client-application-business-v2/pg17/review-seed.sql tests/client-application-business-v2/pg17/resource-projection-authority-regression.sql tests/client-application-business-v2/pg17/review-regressions.sql tests/client-application-business-v2/pg17/authority-regressions.sql tests/client-application-business-v2/pg17/owner-authority-regressions.sql
sql 'create database qa_candidate template postgres'
export PGDATABASE=qa_candidate
F=tests/client-published-offer-request-v1/pg17
node "$F/derive-historical-extension.mjs" > "$B/historical-extension.sql"
apply "$B/historical-extension.sql" supabase/migrations/20261228231418_admin_client_card_profile_v1.sql supabase/migrations/20261230134600_risk_monitor_new_business_gate_v1.sql supabase/migrations/20261230202500_admin_formula_price_drafts_v1.sql supabase/migrations/20261230203600_fresh_price_book_interim_gate_v1.sql supabase/migrations/20261230230000_admin_formula_price_publication_v1.sql
apply supabase/migrations/20270101220000_client_application_published_offer_mode_v1.sql supabase/migrations/20270101220050_client_application_vehicle_planning_v1.sql supabase/migrations/20270101220075_client_alternative_inquiry_sources_v1.sql supabase/migrations/20270101220100_client_application_published_offer_request_v1.sql "$F/historical-regression.sql"
apply supabase/migrations/20270101220300_client_request_response_ledger_v1.sql "$F/admin-response-regression.sql" "$F/admin-response-source-regression.sql"
apply supabase/migrations/20270101220400_client_request_deal_draft_preview_v1.sql supabase/migrations/20270101220500_client_request_capabilities_catalogue_v1.sql supabase/migrations/20270101220600_client_request_custom_product_admin_capabilities_v1.sql "$F/road-trigger-exact-baseline.sql"
apply supabase/migrations/20270101220700_client_request_road_source_guard_v1.sql supabase/migrations/20270101220800_client_request_individual_rail_load_v1.sql supabase/migrations/20270101220900_client_request_current_price_product_gate_v1.sql
apply supabase/migrations/20270102060000_monitoring_deal_draft_plan_v1.sql supabase/migrations/20270102060100_monitoring_saved_draft_indicator_v1.sql
export PGDATABASE=postgres
sql 'create database qa_monitoring_draft template qa_candidate'
export PGDATABASE=qa_monitoring_draft
apply "$F/monitoring-registration-fixture.sql" supabase/migrations/20270102060200_monitoring_deal_registration_v1.sql supabase/migrations/20270102060300_monitoring_registration_projection_mode_v1.sql
# The exact already existing concurrency-fixture preparation, before any
# registration fault injection. Only synthetic helper/plan rows are seeded.
node --input-type=module - "$F/monitoring-registration-regression.sql" <<'JS' > "$B/registration-setup.sql"
import {readFileSync} from 'node:fs';const parts=readFileSync(process.argv[2],'utf8').split("select set_config('rona.qa_registration_fail_delta','1',true);");if(parts.length!==2)throw Error('REGISTRATION_FIXTURE_SOURCE_BOUNDARY');process.stdout.write(parts[0]+'\ncommit;\n');
JS
apply "$B/registration-setup.sql"
export PGDATABASE=postgres
sql 'create database qa_admin_entity template qa_monitoring_draft'
export PGDATABASE=qa_admin_entity
apply supabase/migrations/20270102070000_published_request_transport_v1.sql supabase/migrations/20270102140100_client_request_admin_entity_v1.sql "$F/admin-on-behalf-regression.sql"
apply supabase/migrations/20270102140200_client_request_consignee_code_v1.sql "$F/consignee-code-regression.sql" "$F/consignee-code-transport-regression.sql"
# DS140300 has its independent exact PG17/PGlite registered-document fixture,
# because this historical application fixture lacks the earlier DS/storage schema.
apply supabase/migrations/20270102140400_client_application_pdf_attachment_v1.sql
node --test "$F/application-pdf-attachment.test.mjs"
echo NEXT_APPLICATION_PACKAGE_REAL_PG17_COMPLETE
