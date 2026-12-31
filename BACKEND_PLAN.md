# LEBSA backend roadmap

## Audit on development/v4

The published V3 and the local V4 copy use a canvas editor with two blank photos per garment. There is no mesh, 360° viewer, sleeve photo or 3D renderer in this checkout. Keep the original dist snapshot, hash routes, React account area, transitions and device fallback. Only oversized T-shirts and hoodies belong in the catalogue.

- apps/web/public/app.js defines eight example drops, four creators and TND display prices. It keeps likes and the bag under lebsa.*. studio.js saves one device draft and embeds canvas composites in the bag. art.js uses sample graphics and optional Puter. The account page also keeps language and checkout retry metadata locally. Browser data is untrusted.
- apps/api/app.ts authenticates bearer tokens with Supabase, loads roles from PostgreSQL, creates immutable two-sided Design rows, calculates checkout totals and authorizes production work. The print renderer reads V4 assets. Existing orders reference immutable design IDs. Preserve that invariant.
- The initial migration seeds example variants, enables RLS and assumes a trusted server connection. Prices are currently whole dinars. Tests use embedded PostgreSQL, Chrome and doubles for external providers. The public GitHub V4 branch contains only a Render configuration on V3. Never deploy that branch as-is.

## Increments

1. Separate HTTP policy, configuration and errors. Add readiness, CORS, safe request logs, rate limits and local verification.
2. Complete the Supabase session lifecycle. Keep authorization server-side, implement profiles and distinguish customers, creators, ateliers, admins and super admins.
3. Expand the relational model with constraints, indexes, RLS, garment options, accounting in decimal TND with integer millime rules, identities for design histories, assets, commerce and creator campaigns. Keep migrations additive and test the upgrade from the original schema.
4. Link immutable design versions to editable projects. Add autosave, history, duplication, restoration and deletion without breaking orders. Produce five separate print zones and four previews with wearer-relative left and right. Retain the 2D fallback until calibrated 3D assets are available.
5. Add an opt-in OpenAI generation worker with private originals, reference edits, usage accounting, deduplication and bounded retries. Verify models against official docs before enabling the adapter. Use mocks only in tests.
6. Replace example quotes with configurable pricing rules and millime arithmetic, including surfaces, quantity tiers, group discounts and margin.
7. Persist the bag, guest identities, addresses, COD payment snapshots and cancellation requests.
8. Extend assigned jobs with private QC photos, views, deadlines, handover and earnings.
9. Implement creator publishing, group thresholds, participants, deadlines and commissions.
10. Add audited administration, revenue and production reporting, settings and reconciliation.

Each increment must pass npm run build and npm test. Log gaps in BACKEND_PROGRESS.md and docs/PROGRESS.md. Only use disposable local databases and synthetic data during implementation.
