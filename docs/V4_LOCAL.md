# Running LEBSA V4

Run commands from the repository root on development/v4. The static V3 site remains in dist. V4 reads the copied assets in apps/web/public and builds into apps/web/build-v4.

## Offline verification

Use Node 26 with npm, install dependencies with `npm ci`, then run `npx prisma generate`. The browser test uses Chrome at its standard Windows location or Playwright Chromium (`npx playwright install chromium`). Run `npm run build` and `npm test`.

The suite uses an ephemeral PostgreSQL cluster under .local, applies all migrations and the development seed and runs the Express app on loopback. It compiles a second isolated browser build with test credentials, intercepts Supabase Auth, uses memory-backed storage and injects a Puter test double in Chrome. No production account or hosted project is required. The test server and authentication double exist only in tests.

## Connected development

Use an existing, approved, isolated LEBSA development project. No infrastructure is created by the app.

1. Copy .env.example to .env in the repository root. Set DATABASE_URL to a development PostgreSQL connection for the server and migrations. The API needs a trusted role with access to the application tables. RLS defaults to denying direct client reads and writes.
2. Supply SUPABASE_URL and SUPABASE_SECRET_KEY to the server only. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to the same project's public connection details. Only public configuration can use the VITE_ prefix. Leave VITE_ENABLE_PUTER=false. Enabling generation requires separate approval for credits.
3. Confirm that the project has a private lebsa-print storage bucket and email/password authentication enabled. Require email confirmation. Allow the Vite origin with a trailing slash for confirmation and recovery. Match CORS_ORIGINS to the exact origins without trailing slashes.
4. After verifying the intended empty development database, apply the checked-in migrations with `npx prisma migrate deploy`. This includes the eight V3 examples. For a loopback development database only, run `npm run seed:dev` to add alternative weights and example prices. Existing prototype schemas need a separate migration review.
5. In separate terminals run `npm run api` and `npm run dev`. Vite proxies /api to port 4000. Open the Vite URL. Without credentials the storefront, starter graphics, studio, device drafts and bag are available. Online actions require sign-in.
6. Visit My account once as each test user to create application identities. A trusted database operator can bootstrap the first administrator by setting the verified user's role to admin in the application User table. Verify the Supabase UUID first. The app does not accept a role from registration or user metadata.
7. In the admin account create a workshop with a separate member account UUID, a capacity in simultaneous jobs and a fee per piece in TND with up to three decimals. Confirm the customer order and assign the workshop with fabric, print method and deadline. The atelier downloads its sheet and PNGs and advances the job. The administrator records shipping and delivery. Refresh My account to see current status.

## LEBSA on Render and Supabase

The root [render.yaml](../render.yaml) describes the LEBSA project, development environment and free lebsa-api web service in Frankfurt. It does not create a second PostgreSQL database. The local file and a remote Blueprint plan do not deploy the app. Keep Blueprint auto-sync disabled and review the plan before approving any deployment. Service auto-deploys are disabled in the file.

Use a dedicated LEBSA Supabase project. Provide the same project's DATABASE_URL, SUPABASE_URL and SUPABASE_SECRET_KEY through Render's private inputs. For an IPv4 connection, use the [Supabase session pooler](https://supabase.com/docs/guides/database/connecting-to-postgres) from the project's Connect screen. Keep credentials out of the repository and browser. For Vercel, use the repository root and vercel.json. Set VITE_API_ORIGIN to the exact HTTPS origin of the approved LEBSA Render service without a trailing slash. Use only public VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY there. Add the exact frontend origin to CORS_ORIGINS and email redirects. Leave VITE_API_ORIGIN empty for the local Vite proxy. No URL is preassigned.

Database migration and private bucket setup are separate from service startup. The unauthenticated /healthz endpoint returns HTTP 200 when the Product table is queryable and 503 otherwise. This check does not test Auth or Storage. Verify those separately with a test user and private design download.

## Limits

The 30 cm torso, 10 cm sleeve and 8 cm neck print widths, 300 DPI warning and example prices are initial assumptions. Confirm physical calibration, fonts and print quality with the atelier before manufacturing. The sheet applies one fabric and the union of the ordered print methods to each job. Catalogue items have no source production artwork in the snapshot. Only custom designs produce printable files.

The browser keeps a device bag and local drafts. Signed-in customers and creators can resume one revision-checked cloud draft and save immutable versions across devices. Left and right refer to the wearer. The front and back use garment photos. Side previews use placement diagrams pending calibrated 3D assets. Device storage limits can prevent large images from surviving reloads. The API accepts up to 24 MB of JSON per design with at most 10 layers per zone. Each PNG, JPEG or WebP upload is limited to 12 MiB and 12 megapixels, with 48 megapixels total including pre-cutout uploads. Sign out on shared devices and clear local drafts and bag separately. Server authorization still applies to stored design IDs. PNG links expire after 60 seconds.

Generation is disabled by default. If enabled later, the browser uses the user's Puter account. Usage states are client-reported and cannot establish billing. Costs stay unknown until reconciled with provider data. The stored original in a generated layer is a pre-cutout PNG at the studio working resolution. There is no archive of every original provider response.

## Server generation

Leave ENABLE_OPENAI=false and OPENAI_API_KEY empty for normal development and testing. The server provider is independent of the older optional Puter panel. The [OpenAI image guide](https://developers.openai.com/api/docs/guides/image-generation) documents the generation and edit endpoints, PNG transparency and Flare and Sunburst models. The server accepts the 2.5 and 2.6 model families listed in config.ts. Model availability depends on project access.

Only after spending approval, configure the API key on the server and explicitly enable the provider. The API process polls the PostgreSQL queue while it is awake. Signed-in customers and creators use My account → AI print studio. AI_DAILY_LIMIT applies to each account over a rolling 24 hours. A new key regenerates a print. References are private uploads or the account's own completed jobs. Only HTTP 429 gets up to two retries. An uncertain timeout or interrupted process requires reconciliation. Usage counts come from the provider. Exact TND costs remain null until reconciled. Never infer a zero bill from missing data.

## Pricing

The loopback seed is the only development fixture for the pricing engine. API processes outside loopback or running with NODE_ENV=production reject development rules. Approve catalogue prices separately before accepting orders. PricingRule.garments must satisfy apps/api/pricing.ts. Use integer millimes, per-square-centimeter rates on the placed layer rectangles, and basis points for margin and discounts. Overlapping rectangles count separately. Quantity and eligible group tiers each use the highest matching discount. Round per unit to a millime after each step. Delivery is charged once per order. A missing rule returns 503 for quotes and final design saves. Drafts remain available.

## Checkout

For guest orders, enable [Supabase anonymous sign-ins](https://supabase.com/docs/guides/auth/auth-anonymous) in the isolated project with appropriate abuse protection. A guest has a verified anonymous session and loses access on sign-out. Email accounts still require confirmation. Guests cannot use server AI or staff privileges.

Review order resolves device snapshots and saves a server cart. My account can restore it on another device. A different saved bag requires explicit replacement. The retry key, confirmed total and optional cart revision protect checkout. A new order retains its address and immutable design version references. Cancellation requests are reviewed by an administrator.

## Production jobs

GET /api/orders includes the authorized workshop’s job, fee, deadline, stage, item details and photo IDs. For a mixed job use DTF+DTG. Supply a note with ISSUE. Stage names keep the existing tracking timeline. ASSIGNED maps to PENDING, CUTTING and SEWING to IN_PRODUCTION, READY_FOR_PICKUP to READY, SHIPPED to HANDED_TO_DELIVERY and DELIVERED to COMPLETED. The workshop can hand over ready work. The administrator records delivery and COD collection. Earnings are fees on delivered orders, independent of payouts. Up to twelve private photos per job are accepted during quality control, rework and incident investigation.

## Creator campaigns

Creators set a public slug and bio, publish owned versions and open a campaign for one version and size. The group tier uses the minimum quantity. The unit price, delivery and commission rate are fixed at opening. A verified member commits a quantity and delivery details at the expected COD total. Before activation, PUT replaces the commitment and DELETE withdraws it. A row lock serializes changes. Hitting the minimum creates confirmed orders ready for admin assignment and records commissions. Public endpoints expose only published previews and aggregate quantities. Expired campaigns stop accepting commitments. An automatic cleanup schedule for expired addresses is still needed.

## Administration

Only a trusted operator can bootstrap a super_admin in the application database after verifying the account UUID. Ordinary admins can manage customers, approve product prices, update ateliers, assign orders, record confirmed AI expenses and review commissions. Only super_admin can change creator membership, publish pricing rules and pause ordering. The two staff roles cannot assign themselves or other accounts to admin through the API. Outside local development the original V3 catalogue remains unavailable until each product is approved with PATCH /api/admin/products/{id}. Updating pricing requires the complete validated rule, including commissionBps for campaigns. Preserve the audit log. Approval records no money transfer.

OpenAPI covers the application API. Registration, confirmation, recovery and login use the Supabase JS client. GET /api/admin/analytics returns delivered gross TND totals including delivery, order status counts, delivered workshop fees, late jobs and recorded AI charges. Missing provider charges require manual reconciliation. The usage endpoints for the optional legacy Puter integration are separate from provider billing.
