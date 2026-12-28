# Road authority disposable SQL regression

These fixtures execute in an isolated PGlite PostgreSQL engine; no production connection or business data. `verified-*-functions.sql` are catalog definitions inspected read-only on 2026-12-28 before the source-lock patches. Historical rail and owner permissions are preserved. For atomic Standard and Delivered tests, real existing source/receipt/materialization/deal registration function bodies execute against a synthetic schema; the role, source-intake/event and ancillary identifier/action helpers explicitly remain fixture stubs. This does **not** substitute for final PostgreSQL 17 integration and role/edge acceptance.

Run these scripts with `@electric-sql/pglite` 0.6.4 in a disposable package directory, keeping the relative path to the migration tree. No production flag or migration should be applied based only on these tests.
