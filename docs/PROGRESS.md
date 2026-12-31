# V4 progress
2026-12-30: Clean static import audited (see PROJECT_CONTEXT.md); local development/v4 branch created. Preserve dist as a reference. No remote changes.

## 2026-12-31 · V4 foundation

Resumed the uncommitted Express, Prisma, shared domain, tests and V3 web copy. Added the Vite entry point and isolated apps/web/build-v4 output. The initial migration enables RLS with no direct client policies, seeds eight products and 48 variants, and records order fingerprints and assignment specifications. The API verifies identities, derives roles, prices and production paths, renders separate PNGs, checks assignment capacity and guards status transitions.

Local checks passed with Node 26.13.1 after Prisma generation. npm run build includes type checking. npm test passed 1/1 using disposable PostgreSQL with auth and storage doubles. Windows sandbox restrictions required running Vite and PostgreSQL outside the sandbox. Root dist unchanged. No hosted services used. Still missing the web account, checkout and production UI, browser checks, and live Supabase configuration.

## 2026-12-31 · Customer to atelier

Added React + TypeScript account, sign-up/sign-in, design saving and reopening, server-quoted COD checkout, order history, admin confirmation and assignment, capacity/fee configuration, atelier downloads, status controls, QC and localized tracking. Kept the V3 UI in the V4 public directory with a small integration bridge and added undo/redo, studio translations, a device cart snapshot and a default-off Puter adapter. See V4_LOCAL.md for credentials and limits.

npm run build passed including TypeScript. Rollup discards two misplaced pure annotations in Zod. npm test passed 2/2 with clean exit after replacing forceful Windows PostgreSQL teardown with pg_ctl. The mobile Chrome test runs a compiled V4 build at 375 × 812, exercises a two-sided hoodie, mocked Puter generation, save/reopen, COD, admin assignment, both PNG downloads and the sheet, atelier acceptance, French and Arabic tracking and RTL storefront widths. API test covers through delivery.

Open work includes live auth, private bucket and cost reconciliation checks, further legacy translations, cross-device carts, original provider file archival, inventory, finance, notifications, advanced admin and atelier pages. No live AI, hosted database changes or deployment.

## 2026-12-31 · Print and order failure handling

Validated raster headers, declared formats and pixel limits for print layers and originals. Both sides now render before upload. On failure the API removes known new uploads when no committed design exists. Signed downloads include the file ID and side from the manufacturing sheet. Rejected and cancelled jobs hide print metadata and cannot request new links. Previously issued links remain valid for up to 60 seconds. Checkout refreshes its quote after bag edits.

npm run build passed with the existing Zod annotation warnings. npm test passed 5/5 with clean exit. Added checks for partial upload cleanup, low DPI, invalid raster data, RLS under an untrusted database role with explicit table privileges, capacity, rejection, reassignment, cancellation, stale cart totals and mocked Flare to Sunburst refinement with usage records. git diff against 81d9ea6 shows no changes under dist. Storage cleanup is best effort if a provider or database cannot be reached. Hosted credentials and approved print calibration remain outstanding. Recommended next increments are cross-device carts, the full production queue and finance and inventory workflows.

## 2026-12-31 · LEBSA integration preparation

Inspected the confirmed Render workspace and found no LEBSA project or web service. The Supabase connector did not list a dedicated LEBSA organization. Kept existing unrelated infrastructure untouched. Added render.yaml for LEBSA / development / lebsa-api using the free Frankfurt plan, explicit manual deploys, private Supabase inputs and /healthz. Documented setup in V4_LOCAL.md. The Render public JSON Schema validation passed. npm run build passed with existing Zod warnings. npm test passed 6/6, including readiness before and after migration on disposable PostgreSQL. No live database, storage, or deploy verification. The GitHub repository has only main, so Render needs an authorized remote V4 branch and a separate Blueprint plan. Supabase needs a dedicated free organization first.

## 2026-12-31 · Render Blueprint linked, pending Supabase and API source

Verified the supplied ChatGPT Sites URL is active at V3 and has no Supabase or Render environment keys. It was left unchanged. The public GitHub development/v4 branch was created from main da58346 with only render.yaml added in 7767b31. The full V4 application remains in this local checkout with a separate history. Do not force-push. Before a future approved deployment, integrate the reviewed application changes on top of the remote branch, retaining its README and V3 snapshot, then generate a fresh plan.

The LEBSA Blueprint plan references that configuration commit. The proposed development web service is lebsa-api on the free Frankfurt plan. Render confirmed autoSync=false and no active Blueprint resources. The plan has not been applied. It is not runnable with only the configuration file. No credentials were published. Supabase still needs a separate LEBSA organization visible to the connector, a project, secure server settings, schema and private storage. No paid resources or deploys.

Local npm run build passed with the existing Zod annotation warnings. npm test passed 6/6. The remote diff contains only render.yaml and matches the local file exactly.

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

## 2026-12-31 · GitHub handoff for Codex mobile

Prepared development/v4 for aligrinigue16-collab/labsa on top of GitHub commit 7767b31. Retained the remote V3 demo guidance and snapshot. Updated README and PROJECT_CONTEXT for new Codex tasks. The local V4 history was backed up before integration. npm run build passed with existing Zod warnings and npm test passed 18/18 including mobile Chrome and the clean migration check. No deployment, live database change or paid call. Use development/v4 for ongoing edits. The public site remains separate.
