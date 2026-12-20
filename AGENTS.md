# Va Dunu Contributor & Agent Guide

This guide documents the repository architecture, quality guardrails, and exact local verification commands required for pull request CI parity (`.github/workflows/quality.yml`).

## Repository Layout

- `packages/core/` — Shared `@va-dunu/core` TypeScript domain engine, recipes, Dinner Clock planner, Two-Basket grocery classifier, design tokens, and Hosting API client.
- `src/` — Web PWA (Vite + React + TypeScript).
- `apps/mobile/` — Native iOS, Android, and Expo Web app (Expo + React Native + Expo Router).
- `server/` — Shared API handler and storage adapters (Postgres / local SQLite).
- `api/` — Vercel catch-all serverless entrypoint.
- `qualification/` — Local qualification harnesses.
- `scripts/` — Domain tests, smoke checks, design token checks, and build/assembly scripts.

## Guardrails

- **Strict linting**: `oxlint --deny-warnings` is enforced locally and in CI across root and `apps/mobile`. Fix all warnings rather than disabling rules in `.oxlintrc.json` or adding ignore comments.
- **Native git hooks**: Running `npm install` in a local git checkout automatically sets `core.hooksPath` to `.githooks` via `npm run prepare` (skipped in CI and non-git directories). `.githooks/pre-commit` runs `oxlint --deny-warnings` on staged JS/TS files and runs `npm run design:check` when staged files touch design tokens or styles.
- **Design tokens**: Do not introduce new raw color hex or `fontSize` literals in `src/**/*.{css,tsx}` or `apps/mobile/{app,src}/**/*.tsx`. Update `packages/core/src/design/tokens.ts` and run `npm run design:generate` when changing tokens.

## Local CI Parity Verification Commands

Run these commands locally before opening or updating a pull request (matching `.github/workflows/quality.yml`):

```bash
# 1. Unit and domain regression tests
npm test

# 2. Smoke-test local Hosting workspace (web and native)
node scripts/hosting-ui-smoke.mjs
node scripts/hosting-ui-smoke.mjs --native

# 3. Design tokens, CSS sync, and contrast qualification
npm run design:check

# 4. Reject new Accra Atelier style literals against base branch
node scripts/design-drift.mjs main

# 5. Strict static lint (root + mobile, zero warnings allowed)
npm run lint
npm run lint:mobile

# 6. Web typecheck and production build
npm run build

# 7. Mobile typecheck and Expo web export
npm run typecheck:mobile
EXPO_WEB_BASE_URL=/va-dunu/mobile npm run build:mobile-web

# 8. Assemble GitHub Pages bundle
node scripts/assemble-pages.mjs
```

If mobile dependencies have not been installed yet, run `npm --prefix apps/mobile ci` before steps 7–8.
