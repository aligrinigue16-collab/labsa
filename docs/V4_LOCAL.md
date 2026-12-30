# Running LEBSA V4

Run commands from the repository root on development/v4. The static V3 site remains in dist. V4 reads the copied assets in apps/web/public and builds into apps/web/build-v4.

## Offline verification

Use Node 26 with npm, install dependencies with `npm ci`, then run `npx prisma generate`. The browser test uses Chrome at its standard Windows location or Playwright Chromium (`npx playwright install chromium`). Run `npm run build` and `npm test`.

The suite uses an ephemeral PostgreSQL cluster under .local, applies the initial migration and runs the Express app on loopback. It compiles a second isolated browser build with test credentials, intercepts Supabase Auth, uses memory-backed storage and injects a Puter test double in Chrome. No production account or hosted project is required. The test server and authentication double exist only in tests.

## Connected development

Use an existing, approved, isolated LEBSA development project. No infrastructure is created by the app.

1. Copy .env.example to .env in the repository root. Set DATABASE_URL to a development PostgreSQL connection for the server and migrations. The API needs a trusted role with access to the application tables. RLS defaults to denying direct client reads and writes.
2. Supply SUPABASE_URL and SUPABASE_SECRET_KEY to the server only. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to the same project's public connection details. Only public configuration can use the VITE_ prefix. Leave VITE_ENABLE_PUTER=false. Enabling generation requires separate approval for credits.
3. Confirm that the project has a private lebsa-print storage bucket and email/password authentication enabled. Configure local confirmation redirects for the Vite origin when using email verification.
4. After verifying the intended empty development database, apply the checked-in migration with `npx prisma migrate deploy`. This seeds the eight V3 products. Existing prototype schemas need a separate migration review.
5. In separate terminals run `npm run api` and `npm run dev`. Vite proxies /api to port 4000. Open the Vite URL. Without credentials the storefront, starter graphics, studio, device drafts and bag are available. Online actions require sign-in.
6. Visit My account once as each test user to create application identities. A trusted database operator can bootstrap the first administrator by setting the verified user's role to admin in the application User table. Verify the Supabase UUID first. The app does not accept a role from registration or user metadata.
7. In the admin account create a workshop with a separate member account UUID, a capacity in simultaneous jobs and a fee per piece in whole TND. Confirm the customer order and assign the workshop with fabric, print method and deadline. The atelier downloads its sheet and PNGs and advances the job. The administrator records shipping and delivery. Refresh My account to see current status.

## Limits

The 30 cm print area, 300 DPI warning, 8 TND delivery fee and V3 price formula are initial assumptions. Confirm physical calibration, fonts and print quality with the atelier before manufacturing. The sheet applies one fabric and print method to the entire job. Catalogue items have no source production artwork in the snapshot. Only custom designs produce printable files.

The browser keeps a device bag and local drafts. Device storage limits can prevent large images from surviving reloads. The API accepts up to 16 MB per design with at most 10 layers per side. Sign out on shared devices and clear local drafts and bag separately. Server authorization still applies to stored design IDs. PNG links expire after 60 seconds.

Generation is disabled by default. If enabled later, the browser uses the user's Puter account. Usage states are client-reported and cannot establish billing. Costs stay unknown until reconciled with provider data. The stored original in a generated layer is a pre-cutout PNG at the studio working resolution. There is no archive of every original provider response.
