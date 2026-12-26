# Owner cockpit production source gate (DRAFT; no deployment)

## Verified source mapping

The pinned portal release owner-api routes GET /admin/operations-current-v2 to the existing public.rona_admin_operations_current_v2() RPC. The RPC uses the existing portal_private.owner_r1_actor('ADMIN') guard. The live RPC definition inspection (2026-12-27) returned md5 b2a6177565ae2eb272d8874595ec0074 and returns actions, deals, systems and KPIs, but not the complete task/dependency/cockpit projection. The deployed owner-acceptance v41 compatibility wrapper imports a pinned older index that does not contain buildOperationsCenter. The owner_r1_admin_bootstrap fallback does not return operations or aiOffice. Thus main's older operations-center.ts is evidence of the intended data contract, not evidence that production delivers it.

The UI prefers snap.ownerTaskCockpit when present and fails closed if neither source provides the complete contract. No alternate direct browser-to-DB query, no new API, no new privilege, no external service.

## Required backend delta for the existing V2 RPC

1. Recover fresh live RPC definition and compare source digest to the verified digest above. On mismatch, stop and re-review. Record exact pre-change byte definition and source digest as rollback artifact; do not overwrite newer changes.
2. Within the existing authenticated ADMIN guard path, append a read-only JSON property ownerTaskCockpit with existing tasks, aiOffice.dependencies, aiOffice.exceptionCockpits, generated_at, and explicit source limits/completeness. Preserve every existing function field and authorization. Reuse existing staff_tasks (qa_only=false, nonterminal), ai_task_dependencies_v1 (status, dependency_type, target fields, required_state, source_ref), ai_role_exception_cockpit_v1 for active materialized roles, and the same deal/application joins used in main operations-center.ts. No new table, grants, role, scheduler, public endpoint, or mutation.
3. Enforce existing owner-only gate before data access even when there are no active deals. Do not select private payloads or credentials or include new general-purpose data access. Derive role_title from existing role authority registry; exclude QA tasks and terminal rows. Preserve distinct task IDs, actual statuses, source references; never resolve or merge authoritative tasks.
4. Production staff_task_status_enum: NEW, ACKNOWLEDGED, IN_PROGRESS, WAITING, DECIDED, COMPLETED, REJECTED, CLOSED. Only DECIDED plus explicit open human APPROVAL dependencies and no other open gates or block/conflict supports the approval-ready presentation. No new task statuses.
5. Preflight staging tests under synthetic authorized ADMIN, CLIENT, AGENT, unauthenticated roles: compare existing response keys/values for unchanged data; authorized ADMIN gets complete task evidence; CLIENT/AGENT/anon denied. Pair grouping demands exact two event refs, source IDs, event families and corresponding entity_ref, never a title match; ambiguity and cross-category conflict remain separate. Verify empty, partial, missing, stale/error, blocked and linked navigation cases. Run full pinned build and regression suite.
6. Rollback: restore byte-exact captured previous RPC function definition through existing migration/release workflow, only if current definition equals the expected deployed candidate hash; otherwise stop. Verify prior API contracts/auth and source digest. No rollout until source-lock, rollback, CI, authenticated owner UAT and existing release authority are confirmed.

## Current gate

Draft UI has synthetic contract tests and exact pinned V10 render-anchor validation. Full authenticated end-to-end testing and complete build remain open. No production SQL or deployment performed. All examples are synthetic.
