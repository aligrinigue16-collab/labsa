# LEBSA backend milestones

Run from the checkout root with Node 26. Install with `npm ci`, generate the client with `npx prisma generate` and verify with `npm run build` and `npm test`. Tests create an isolated local database and launch a compiled browser build with synthetic accounts. No hosted credentials are used. See [local setup](docs/V4_LOCAL.md) and [API](docs/openapi.yaml).

## 2026-12-31 · HTTP foundation

Audited the React and canvas frontend and device-only state. Added API health, explicit CORS origins, Helmet, rate limiting, validated configuration, sanitized JSON request logs and centralized API errors. npm run build passed with type checking. npm test passed 8/8 after correcting invalid origin handling. No hosted actions. npm audit flagged four high-severity findings in the Prisma CLI dependency chain. Review the major-version upgrade before production. The local Blueprint includes a new CORS setting and has not been synchronized. Next are auth, schema and versioned designs.

## 2026-12-31 · Accounts and roles

The Supabase adapter now requires verified email identities. Added owner-only display names, recovery and verification requests, a new password screen and server-enforced customer, creator, atelier, admin and super_admin roles. Role strings stay lowercase for compatibility. npm run build passed. npm test passed 9/9 including forged profile fields, unverified identities, restricted creator access, admin permissions and browser recovery and resend requests against doubles. Real email delivery and recovery redirects need an approved development project. Next are schema and design versioning.

## 2026-12-31 · Database and precision

Added relational catalogue options, five print areas, design projects, version keys, assets, previews, drafts, addresses, payments, creator campaigns, commissions, pricing and generation tables. Expanded RLS, foreign keys and checks. TND values now use decimal(14,3), and COD orders write a payment snapshot. The local-only seed script adds example weights and prototype pricing. npm run build passed. npm test passed 10/10, including upgrade of an existing design, repeated development seed, 96 variants and a 185.405 TND order. No live changes. These tables do not imply the associated workflow endpoints exist. Next is the design engine.

## 2026-12-31 · Persistent customization

Added revision-checked cloud autosave, history, duplication, restore and archive with immutable order references. Five independent zones include the wearer's left and right sleeves. Private originals, production PNGs with placements and DPI, and four previews use separate keys. Added localized Studio and account controls, file validation, download checks, openapi.yaml and startup instructions. npm run build and npm test passed 11/11 on disposable PostgreSQL and mobile Chrome. No real storage or manufacturing check. Side diagrams are schematic. A calibrated 360° viewer still needs assets. Next is the opt-in image worker.

## 2026-12-31 · Server image generation

Integrated the official OpenAI SDK behind ENABLE_OPENAI=false. Added private reference edits, transparent PNGs, owner history, regeneration, Studio insertion, provider token counts and a rolling quota. The API process claims jobs atomically and retries only rate-limit rejections. npm run build passed. npm test passed 12/12 with a mock, including concurrent workers, mismatched replays, tenant boundaries and terminal timeout. No credits spent. See docs/V4_LOCAL.md for model selection and operation. Actual model access and TND cost reconciliation remain unverified. Next is configurable pricing.

## 2026-12-31 · Pricing and snapshots

Configurable millime rules now price the saved placements, garment weight, method, layers, zones, discounts, margin and delivery. Quotes reprice immutable versions, and orders retain delivery separately. Removed V4 hardcoded storefront prices. Missing or development-only rules fail closed outside local development. npm run build and npm test passed 13/13. The multi-user test fixture needed an isolated higher request quota. Production policy remains unchanged. No confirmed commercial rates are available. Group tiers await campaign eligibility. Next are carts, guest checkout and cancellations.

## 2026-12-31 · Persistent cart and COD

Added owner-scoped revisioned cart replacement and restoration on review, verified anonymous Supabase checkout, Tunisian address and phone checks, payment adapter, transactional cart clearing, per-user retry serialization, tracking and cancellation requests. npm run build passed and npm test passed 14/14 after fixing the pricing gate and default variant selection. Includes concurrent checkout, guest isolation and mobile checkout. Device bag stays local until review. Anonymous sessions require project configuration and are lost at sign-out. No project configuration was changed. Next is atelier QC.

## 2026-12-31 · Atelier jobs

Added private QC uploads, authorized signed downloads, issue notes, canonical stage aliases, assigned workshop handover and delivered fee totals. Assignment checks the print methods on purchased revisions. npm run build and npm test passed 15/15 including isolation across two workshops and the customer, malformed photos, handover and fee totals. Actual manufacturing, delivery carriers, print calibration and payouts remain unverified. Next are creators and campaigns.

## 2026-12-31 · Creators and group orders

Added creator profiles, owned public collections, limited preview access, time-bounded drops and per-member commitments. The minimum tier freezes the price and commission terms. Activation creates confirmed COD orders and commission rows in one transaction. npm run build passed. npm test passed 16/16 with withdrawal, deadline rejection, threshold activation, privacy and two commissions. These are APIs. Creator publishing screens, settlement and retention operations remain. Next is administration.

## 2026-12-31 · Administration and deployment configuration

Added audited account controls, retail approvals, workshop edits, pricing and order acceptance settings, commission approvals, usage reconciliation and analytics. Kept elevated actions server-side with super_admin checks. Added a V4-only Vercel build and explicit public API origin. npm run build passed. npm test passed 17/17 with role checks, disabled accounts, paused checkout, cost reconciliation, commission gates and reporting. OpenAPI parsed with 43 paths. No external hosting, credentials, migrations or payouts were used. Production still requires live provider verification, confirmed rates and print calibration. New administration capabilities beyond existing order and workshop controls are API-only.

## 2026-12-31 · Local verification and dependency fixes

Scoped npm overrides update @prisma/config's deepmerge-ts to 8.0.3 and effect to 3.22.6. npm audit reports zero known findings. Prisma generation passed. Added a second disposable loopback database for Prisma CLI deployment and a diff against the declared schema. No drift detected. npm run build passed including TypeScript. npm test passed 18/18 after a slow Chrome run timed out and the test timeout was increased from 10 to 30 seconds. The repeat browser flow took 13.3 seconds in total. OpenAPI parses with 45 paths and 55 resolved internal references. V3 dist has no changes.

Run npm ci, npx prisma generate, npm run build and npm test for isolated verification. For the app see docs/V4_LOCAL.md, then npm run api and npm run dev in separate terminals. No push, deployment, hosted database change or paid call. Full 360° assets, real supplier dimensions, commercial approvals, hosted auth and storage tests, provider access, expired campaign data retention and creator and advanced admin screens remain outside this verified local backend.
