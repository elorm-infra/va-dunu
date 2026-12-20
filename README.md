# Va Dunu — Modern Ghanaian Cooking and Meal Kits

*Va Dunu* ("Come and eat" in Ewe) brings modern Ghanaian home cooking, gathering plans, step-by-step recipes, and previews of meal kits and Hosting to every table.

## Monorepo Architecture

```text
va-dunu/
├── packages/core/       # @va-dunu/core — shared TypeScript domain engine (47 recipes, Dinner Clock unit-merging planner, Two-Basket grocery classifier, Hosting API client)
├── src/                 # Web PWA (Vite + React + offline Service Worker)
├── apps/mobile/         # Native iOS, Android & Expo Web app (Expo SDK 58 + React Native + Expo Router)
├── server/              # Shared API handler (server/handler.mjs) + dual-engine store (Supabase Postgres or local Node 22 SQLite)
├── api/                 # Vercel Node 22 catch-all serverless entrypoint (api/[...route].mjs)
├── supabase/            # Postgres schema, RLS policies & idempotent seed
└── docs/                # Production migration runbook (VERCEL_SUPABASE_MIGRATION.md)
```

## Highlights

1. **Recipes & Synchronized Multi-Dish Dinner Clock**
   - 47 Ghanaian dishes across *Ghana Canon*, *Va Dunu Standard*, and *Va Dunu Signature* tracks.
   - Instant table scaling (`1` to `40` guests), dual-track **From Scratch vs. Va Dunu Meal Kit** steps, hands-free Voice Cook Mode, Pot Rescue matrix, and Ghanaian Sensory Guides.
   - **Dinner Clock** aligns 2 to 4 parallel dishes onto one hot serve time with combined grocery lists and automatic unit merging (`g`/`kg`, `oz`/`lb`, `ml`/`L`, `tsp`/`tbsp`/`cups`, and counts).
2. **Two-Basket Grocery Delivery (Instacart & Regional Grocers)**
   - Separates everyday supermarket produce/meats (**Basket 1** routed to Instacart, Walmart, Amazon Fresh, Woolworths, Coles, Ocado, Tesco, REWE, or Hubtel) from Ghanaian aromatics & sauces (**Basket 2** routed to Va Dunu Direct).
3. **Meal Kit and Pantry Previews**
   - 6 slow-reduced meal kits with transparent box breakdowns, serving tiers, spice selectors, 3-box bundle builder, and QR lid verification.
4. **Partners & Hosting Network**
   - Certified Ghanaian chefs and caterers across Ghana, the United States, Australia, the United Kingdom, Canada, and the European Union, plus a Chef Studio for dispatch, wholesale bases, transport gear, and commissary kitchen rentals.

## Running Locally

### Web PWA + Local SQLite API

```bash
npm install

# Terminal 1: Launch local API backend on port 8787 (SQLite by default, or Supabase when SUPABASE_URL is set)
npm run api

# Terminal 2: Launch Vite Web PWA with automatic /api proxy on port 5173
npm run dev
```

### Native Mobile App (iOS, Android & Expo Web)

```bash
cd apps/mobile
npm install
npx expo start
```

Set `EXPO_PUBLIC_API_URL` (for example `https://vadunu.com/api`) to point native builds at production.

## Deployment

- **GitHub Pages (Static Prototype):** Auto-deployed on push to `main` via [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) (`dist/` Web PWA + `dist/mobile/` Expo Mobile Web).
- **Vercel + Supabase (Production Full-Stack):** Ready out of the box via [`vercel.json`](vercel.json), [`api/[...route].mjs`](api/[...route].mjs), [`supabase/schema.sql`](supabase/schema.sql), and [`supabase/seed.sql`](supabase/seed.sql). See [`docs/VERCEL_SUPABASE_MIGRATION.md`](docs/VERCEL_SUPABASE_MIGRATION.md) for the 10-minute cutover runbook.

## Verification Commands

Running `npm install` in a local git checkout configures `.githooks/pre-commit` automatically to run strict `oxlint --deny-warnings` on staged JS/TS files and `npm run design:check` on design/style changes. See [`AGENTS.md`](AGENTS.md) for full contributor and agent guidelines.

```bash
npm test                                                    # Unit, referential integrity, brand-voice, and readiness tests
node scripts/hosting-ui-smoke.mjs                           # Smoke-test local Hosting web workspace
node scripts/hosting-ui-smoke.mjs --native                  # Smoke-test local Hosting native workspace
npm run design:check                                        # Design token CSS sync, contrast, and drift unit tests
node scripts/design-drift.mjs main                          # Reject new raw color/fontSize literals vs base branch
npm run lint                                                # Strict oxlint static checks (--deny-warnings)
npm run lint:mobile                                         # Strict oxlint static checks for apps/mobile
npm run build                                               # Type-check & build Web PWA
npm run typecheck:mobile                                    # Type-check Expo Mobile App
EXPO_WEB_BASE_URL=/va-dunu/mobile npm run build:mobile-web  # Export Expo Mobile Web bundle
node scripts/assemble-pages.mjs                             # Assemble combined GitHub Pages bundle
npm run build:vercel                                        # Combined Vercel Web (/) + Expo Mobile (/mobile) bundle
```
