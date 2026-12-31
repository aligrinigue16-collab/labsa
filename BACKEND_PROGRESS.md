# LEBSA backend milestones

Run from the checkout root with Node 26. Install with `npm ci`, generate the client with `npx prisma generate` and verify with `npm run build` and `npm test`. Tests create an isolated local database and launch a compiled browser build with synthetic accounts. No hosted credentials are used. See [local setup](docs/V4_LOCAL.md) and [API](docs/openapi.yaml).

## 2026-12-31 · HTTP foundation

Audited the React and canvas frontend and device-only state. Added API health, explicit CORS origins, Helmet, rate limiting, validated configuration, sanitized JSON request logs and centralized API errors. npm run build passed with type checking. npm test passed 8/8 after correcting invalid origin handling. No hosted actions. npm audit flagged four high-severity findings in the Prisma CLI dependency chain. Review the major-version upgrade before production. The local Blueprint includes a new CORS setting and has not been synchronized. Next are auth, schema and versioned designs.

## 2026-12-31 · Accounts and roles

The Supabase adapter now requires verified email identities. Added owner-only display names, recovery and verification requests, a new password screen and server-enforced customer, creator, atelier, admin and super_admin roles. Role strings stay lowercase for compatibility. npm run build passed. npm test passed 9/9 including forged profile fields, unverified identities, restricted creator access, admin permissions and browser recovery and resend requests against doubles. Real email delivery and recovery redirects need an approved development project. Next are schema and design versioning.
