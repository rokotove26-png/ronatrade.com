# RONA cabinet event delivery contract (V1)

**Owner rule:** every live section in Admin, Client and Agent has event-driven refresh and a relevant, canonical unread/navigation indication when an authoritative event actually changes that section. A routine signal, heartbeat, initial load, duplicate version, reconnect with unchanged data, another client's/agent's change or unsupported section never creates a notification. No forced browser reload is part of the ordinary workflow.

## Required registration

`portal-src/ecosystem-v2/assets/section-event-contract.js` enumerates **every** role navigation section, plus the agent profile entry. An empty source array is explicitly dormant: no claim is made that a not-yet-wired module receives events. Adding or removing a section requires changing the inventory and the build guard in `tests/ecosystem-v2-stage.test.mjs`.

| Role/section | Existing authoritative event binding | Status |
| --- | --- | --- |
| Admin / Filing (`people`) | `REGISTRY` public generic invalidation → owner-only current company and agent directory + risk projection → stable substantive row/risk comparison → refresh + canonical dot if changed | Connected |
| Admin / Prices (`prices`) | `PRICES`, `PRICE_PUBLICATIONS` generic invalidation → owner-authenticated formula-price version endpoint → confirmed monotonic version → invalidate current cache; deferred heavy monitor load if section offscreen | Connected |
| Client / Prices (`prices`) | `PRICE_PUBLICATIONS` invalidation → selected exact client+contract+impersonation private marker/monitor → confirmed publication version → invalidate visible data or cache; update dot even before first visit | Connected |
| Agent / Prices (`prices`) | Same publication binding scoped to current agent+impersonation; `AGENT_CP` remains the dedicated opaque current-person verified PDF/request-ready feed, with its own canonical action/read indication | Connected |
| All / News and Analytics | Authoritative published feed reads are already implemented; existing on-entry/hourly behavior remains until producer-specific durable invalidation marker is available | Dormant event binding, not fake notification |
| Remaining current nav and future modules | No applicable verified live producer/reader binding in this canonical cabinet, or not yet implemented | Dormant event binding |

## Implementing the next live section

1. Define a durable Producer event emitted **only after** the authoritative business transaction/publication commits; a generic public marker may be used for invalidation but must contain neither identities nor business values.
2. Add the exact role/section/source to the inventory. Establish the exact authenticated scope (including selected company/contract and target-bound admin preview). Wake only its existing authorized projection read. Never use a global marker as evidence of a scoped client/agent event.
3. Establish an initial baseline from a successful accepted projection; compare stable substantive values/revision, not wall-clock or fetch metadata. Duplicate/stale/reconnect/no-change responses do not alert; new accepted projection refreshes the relevant live section or invalidates offscreen cache. Use `RONA_SECTION_EVENTS.observe(source, exactScope, fingerprint)` only after accepted auth/scope validation; for action-bearing records (such as ready PDF), preserve the actual existing scoped per-record read/done semantics rather than converting a global version to an action.
4. Clear source on context switch, logout/denial/cooperation suspension. Do not retain or present other actors' information in a badge. Avoid forced reload, background polling, unnecessary heavy reads, and mid-edit DOM rewrites. Admin registry background reads and application are deferred while a non-risk action dialog is open, including a dialog opened during an already-in-flight read. Explicit post-save loads supersede older background generations; closing the dialog wakes a fresh scoped read. Preserve the existing permission checks and deliberate action confirmation.
5. Add a synthetic integration case that emits an actual source event while on another section *before first opening the target section*: prove initial no badge, one relevant update, no duplicate, unchanged/foreign/stale/denied scope no alert, and correct data when opening the section. Add reconnect and role/preview/suspension checks. `scripts/qa-role-section-events-browser.mjs` demonstrates this across all three cabinet roles. Build guard detects newly added role routes and new realtime subscriber source files until mapped and tested.

The contract is for the currently authorized page memory only. It never writes business state, mutates prices, changes permissions, or persists another entity's data. The existing per-record CP notification remains separately scoped; the common visual dot yields to an already visible canonical `.bd` indicator rather than doubling it.
