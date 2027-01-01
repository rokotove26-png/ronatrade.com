# Native cabinet public-reference rollout (technical source scope only)

The public-source monitor and the separate Poland KAS/NBP LPG scenario are not
RONA selling prices, procurement or DAP quotations. Never seed business data
or private source-review/owner evidence into this repository.

## Preserve both verified deployed Edge wrappers

* `rona-portal-api`: keep `verify_jwt=true` and the existing public exact-commit
  import entrypoint, pinned to the final CI-reviewed public candidate commit:
  `https://raw.githubusercontent.com/rokotove26-png/ronatrade.com/<exact-reviewed-commit>/supabase/functions/rona-portal-api/payments-v8-production-hardening.ts`.
  Preserve the existing `deno.json`. The real wrapper resolves the entire chain
  payments-V8 → application-business-bootstrap-v2 → stage24 → stage23 →
  stage21 → bootstrap → canonical index. Never deploy a plain index instead.
* `rona-admin-control-plane`: keep `verify_jwt=true`, the deployed
  `owner-auth-fallback-wrapper.ts` entry (captures canonical index), unchanged
  `deno.json`, and the entire exact existing bundle including the existing
  relative shared authorization imports. Use the complete verified final
  candidate bundle, not only the changed index or wrapper.
* Freeze reviewed wrapper bytes and run
  `tests/native-portal-edge-wrapper-parity-v1.test.mjs`, existing Finance V7/V8
  and owner JWT fallback tests. New reference routes must pass through the
  actual wrappers. This does not authorize or impersonate an owner session.

## Order: old Pages remain functional until the new source is ready

1. After exact CI/review approval, apply only the additive empty ledger/source
   policy migrations in dependency order: LPG public reference 002500, native
   market ledger 014000, native market worker policy 015000, single LPG event
   marker 015500. Verify RLS/revoked grants, exact marker and unchanged business
   data. Existing #1432 future-only CP source terms remain unchanged.
2. Authorized trusted operator separately verifies actual public-source review
   proof, exact PostgreSQL canonical payload SHA, source review SHA, scope
   authority and actual database actor. Populate only approved external public
   reference ledgers. LPG worker requires the atomic marker trigger. Initial
   native monitor reference is required before Pages; gold stale snapshot may
   only display as stale if a fresh real direct quote is unavailable.
3. Deploy the verified final wrapper bundles, preserving `verify_jwt=true`.
   Confirm old UI's existing actual CP list/PDF and other protected behavior,
   new reference GETs through exact role/owner/session checks, and no secret
   or procurement data. The old Pages still use their existing monitor and
   ignore new reference routes; the old CP UI accepts the additive field.
4. Only after the new portal Edge is actually healthy, apply additive CP notice
   revision SQL 020500. Old Edge rejects the extra list field. New Edge accepts
   the exact legacy and additive shapes; new UI safely handles a genuinely
   absent legacy field and never manufactures a correction or duplicate offer.
5. Only after the data, both Edge wrappers and migration preflights are verified,
   merge the exact reviewed Pages source. Verify actual all-role reference
   display, source date/state, original price/ring and role authorization.

Never publish a quote merely because code has passed or because a review-only
file exists. Never infer a live owner identity from standing source approval;
the operator and approval provenance must be truthful and private.
