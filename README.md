# LEBSA

## Development V4

For Codex tasks, choose [aligrinigue16-collab/labsa](https://github.com/aligrinigue16-collab/labsa/tree/development/v4) and the `development/v4` branch. Start with [AGENTS.md](AGENTS.md). Edit the storefront in `apps/web`, the API in `apps/api` and shared validation in `packages/shared`. Keep the archived `dist/` snapshot intact.

Use Node 26. From this directory run `npm ci`, `npx prisma generate`, `npm run build` and `npm test`. Browser tests need Chrome or Playwright Chromium. Tests use disposable local PostgreSQL, synthetic accounts and private storage doubles. No hosted credentials are needed.

Start the storefront with `npm run dev`. For authenticated checkout, design storage and manufacturing, follow [local setup](docs/V4_LOCAL.md) and start `npm run api` in another terminal. Keep AI disabled until spending is approved.

- [Roadmap and audit](BACKEND_PLAN.md)
- [Milestones, tests and gaps](BACKEND_PROGRESS.md)
- [OpenAPI](docs/openapi.yaml)

## Archived V3

Tunisian streetwear studio, version 3. Static HTML, JavaScript and CSS are in dist. No compilation is needed.

Open this folder in VS Code. Run `python -m http.server 8000 --directory dist` with Python 3 and visit http://localhost:8000/#studio/ai. On Windows use `py` if needed.

AI generation requires a Puter account and credits. Try the starter graphics for free. This snapshot contains the customer prototype. Atelier and admin dashboards and backend services are planned.

The public demo is at https://lebsa.aligrinigue16.chatgpt.site/. GitHub changes do not automatically update that site.
