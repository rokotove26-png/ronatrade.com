# Personal Agent commercial proposals (candidate)
Owner decision: only on explicit click «Подготовить КП», three fields company,
recipient title and full name. The selected current published selling row is
captured automatically. Issuance is independent of price publication. This
migration does not replace the price publisher, introduce a publication gate,
create generic proposals, issue documents, transmit to counterparties or add
permission grants. Agent application action removed.

## Transaction and dispatch
GET/POST routes under /portal/api/v1/agent/commercial-proposal*. The Edge
requires a direct live AGENT session or the separately owner-approved, live
target-bound admin impersonation of that exact Agent. The CP-only extension
never authorizes another impersonated operation. On explicit admin submission
the actual ADMIN actor/auth IDs, exact target Agent, impersonation session and
effective identity are immutable in job provenance and reverse event; the
committed/replayed action is also recorded in the existing impersonation audit.
The SQL re-resolves the actual authenticated session, exact one active agent
card and absence of cooperation suspension. The UI provides a sale row as an
equality selector only; SQL stores the exact current immutable publication
projection after checking validity in Bishkek date and publication timestamp.
The JSON body contains request UUID, selected publication time, exact sale row
and the three recipient fields; any price or product manually altered fails.
Neither client nor agent may supply job identity, authority, folder, signature,
status or registry proof. A transaction lock protects deduplication (agent +
publication + offer + normalized recipient); request UUID replay cannot change
recipient/offer. One opaque event references one job. Native reverse event
routes to Commercial Director and linked Assistant staff task has an independent
source key but shares job ID; both roles work on one document. PostgreSQL
failure rolls back event/tasks/job together. No automatic external sending.

## Trusted worker (required for release)
- Configure exact active owner-approved canonical standard, specific template
  RONA-DOC-2026-000081 with trusted reviewed master SHA, and private
  Drive folder using agent_cp_set_policy_v1 (DB owner only; never browser).
- The internal event/task provides the job key. Claim once via agent_cp_claim_v1;
  it returns recipient object {company,title,name}, singleton offers array,
  immutable source fingerprint, policy, exact separately approved master ID and expiring lease. The general active document standard is not assumed to contain a proposal master field.
  Pending requests whose published conditions have changed or expired cannot
  be issued; no substitution with later sale conditions.
- Before any registry or rendering action, recover using
  `agent_cp_get_preparation_v1(jobKey, leaseToken)`. It returns exact existing
  pending registry candidate (`UNBOUND_PENDING`), bound reservation, unsigned
  cache, authorization, signed stage and final registry binding, as applicable.
  These private owner-worker-only records are not accessible to Agent, Client,
  anon/authenticated/service-role SQL or portal DTOs.
- Reserve a registry number through the existing authoritative Assistant
  registry mechanism, initial version with source AGENT_PERSONAL_CP_PENDING:<jobKey>
  and no file hash/Drive proof. Use deterministic registry idempotency key and
  recover the exact pending registry UUID before creating anything; duplicate
  source lineage fails closed. Bind reservation with
  `agent_cp_bind_reservation_v1(jobKey,leaseToken,registryId)`; the registry ID,
  number and v1 version are immutable. Retry does not allocate another number.
- Render unsigned PDF once in native Word from the separately approved specific
  document master, using the exact registry number and request recipient.
  Before any signature store the exact unsigned bytes with
  `agent_cp_cache_unsigned_v1(jobKey,leaseToken,registryId,sha256,pdf,proof)`.
  Required proof: masterId, sourceMasterSha256, unsignedSha256, saleSha256,
  recipientSha256 (canonical SQL agent_cp_sha_v1 of {company,title,name}),
  registryNumber, pageCount, renderer=NATIVE_WORD, allPagesReviewed,
  saleFieldsVerified, recipientVerified, noPrivateFields, barcodeVerified,
  fontLayoutVerified, masterLayoutVerified, noSignatureOrSeal, result=PASS.
  Changed bytes, registry, master or review evidence cannot overwrite the cache.
- Owner-specific approval binds exact cached unsigned SHA and job under live
  lease using `agent_cp_authorize_sign_v1(jobKey,leaseToken,unsignedSha256,true,approvalRef)`.
  Worker claim is not signing authority. Retry reads original approval; changed
  hash or approval reference cannot re-authorize. Lease reclaim returns the exact
  already cached bytes, not a fresh Word render.
- After canonical sign/seal overlays and review, before Drive upload stage exact
  signed bytes with `agent_cp_stage_signed_v1(jobKey,leaseToken,registryId,signedSha256,pdf,qa)`.
  Staging is immutable and does not make the file READY. Recover staged signed
  bytes after restart instead of repeating signing or rendering.
- Verify restricted Drive folder/ACL and exact revision, preserve original
  filename, register one final authoritative version v2 with source
  AGENT_PERSONAL_CP_JOB:<jobKey> and exact signed SHA/Drive provenance. A retry
  after registration recovers existing exact final version from preparation;
  mismatched/duplicate lineage fails rather than adding another version.
  Finalize with lease, exact staged PDF/QA and registry/Drive evidence. Server
  verifies current binding, policy/assets, cached unsigned approval, staged
  signed SHA, exact unique v1+v2 lineage, barcode/QA, and one artifact per job.
- Each worker step rechecks unexpired lease, current published revision and
  validity, canonical active policy, target Agent binding and suspension. For an explicit admin-created request the
   original authorized target remains durable after the preview ends; future
   preview actions require a newly valid correctly bound session.
  Policy changes fail closed without silently modifying the previous request,
  generating new unsigned bytes or creating a duplicate registry entry.
- Completion is not proven until the real worker, actual approved signing
  scope, registry version update and Drive ACL have passed end-to-end.
  Do not activate production migration or routes solely on synthetic QA.

## Agent
Ready list/File queried only within the requesting Agent's exact live scope
(direct or valid target-bound admin impersonation) and current published
offer and validity, exact registered proof, current policy and cooperation.
No public Drive URLs, raw sources, purchase data or foreign Agent files.
Download enabled only for ready current selected offer, and choice is shown
when several addressed offers exist. Same passport PDF viewer and original
filename, verified SHA and private/no-store response; download obtains a
fresh authorization. Real generic readiness marker only when visible
ready set changes, never pending requests/recipient content.
Client does not subscribe or read CP. No extra polling or navigation writes.
