# LEBSA backend milestones

Run from the checkout root with Node 26. Install with `npm ci`, generate the client with `npx prisma generate` and verify with `npm run build` and `npm test`. Tests create an isolated local database and launch a compiled browser build with synthetic accounts. No hosted credentials are used. See [local setup](docs/V4_LOCAL.md) and [API](docs/openapi.yaml).

## 2026-12-31 · HTTP foundation

Audited the React and canvas frontend and device-only state. Added API health, explicit CORS origins, Helmet, rate limiting, validated configuration, sanitized JSON request logs and centralized API errors. npm run build passed with type checking. npm test passed 8/8 after correcting invalid origin handling. No hosted actions. npm audit flagged four high-severity findings in the Prisma CLI dependency chain. Review the major-version upgrade before production. The local Blueprint includes a new CORS setting and has not been synchronized. Next are auth, schema and versioned designs.
