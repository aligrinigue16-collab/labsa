# V4 progress
2026-12-30: Clean static import audited (see PROJECT_CONTEXT.md); local development/v4 branch created. Preserve dist as a reference. No remote changes.

## 2026-12-31 · V4 foundation

Resumed the uncommitted Express, Prisma, shared domain, tests and V3 web copy. Added the Vite entry point and isolated apps/web/build-v4 output. The initial migration enables RLS with no direct client policies, seeds eight products and 48 variants, and records order fingerprints and assignment specifications. The API verifies identities, derives roles, prices and production paths, renders separate PNGs, checks assignment capacity and guards status transitions.

Local checks passed with Node 26.13.1 after Prisma generation. npm run build includes type checking. npm test passed 1/1 using disposable PostgreSQL with auth and storage doubles. Windows sandbox restrictions required running Vite and PostgreSQL outside the sandbox. Root dist unchanged. No hosted services used. Still missing the web account, checkout and production UI, browser checks, and live Supabase configuration.
