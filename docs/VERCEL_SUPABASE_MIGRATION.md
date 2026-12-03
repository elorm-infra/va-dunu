# Current release gate

**Do not activate production commerce using this historical migration runbook.** The API now defaults to disabled, and its prototype routes are available only with `VA_DUNU_ENABLE_LOCAL_DEMO_API=true` in local, non-production mode without Vercel, Supabase, or Stripe credentials. The local development listener is loopback-only. Hosted `/api/health` reports commerce disabled. Existing static clients may still show local prototype interactions; frontend transaction gating is a separate required release gate. Production requires verified identity, role authorization, server pricing, real payment reconciliation, and data isolation. The instructions below describe the previous intended deployment architecture, not authorization to launch.

# Vercel + Supabase Migration Runbook

Va Dunu runs identically on **GitHub Pages (static prototype)** and **Vercel + Supabase (live production)** with zero code changes between environments. When `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are configured, the shared API handler (`server/handler.mjs` via `api/[...route].mjs`) switches automatically from local SQLite to Supabase Postgres.

---

## 1. Provision Supabase Postgres (5 minutes)

1. Create a new project in [Supabase](https://supabase.com/dashboard) (choose the region closest to your primary audience, e.g., `us-east-1` or `eu-west-2`).
2. Open **SQL Editor → New Query** and run [`supabase/schema.sql`](../supabase/schema.sql).
   - Creates all **12 tables**, indexes, Row-Level Security (RLS) policies, and the atomic `public.reserve_forge_preorder(...)` RPC function (`SELECT ... FOR UPDATE`) so Forge Batch #001 serial numbers never collide under concurrent traffic.
3. Open a second query and run [`supabase/seed.sql`](../supabase/seed.sql).
   - Idempotently seeds the 7 `forge_batches`, 6 `qr_batches`, and 4 initial `partner_dispatch` rows.
4. Copy two values from **Project Settings → API**:
   - `Project URL` → `SUPABASE_URL`
   - `service_role` secret key → `SUPABASE_SERVICE_ROLE_KEY` *(server-only; never expose with `VITE_` or `EXPO_PUBLIC_`)*

---

## 2. Deploy on Vercel (5 minutes)

1. In [Vercel](https://vercel.com/new), import `elorm-infra/va-dunu`.
2. Vercel automatically reads [`vercel.json`](../vercel.json):
   - **Install command:** `npm ci && npm --prefix apps/mobile ci`
   - **Build command:** `npm run build:vercel` (builds Web PWA at `/` + Expo Mobile Web at `/mobile`)
   - **Output directory:** `dist`
   - **Serverless API:** `api/[...route].mjs` (Node 22, all 23 `/api/*` endpoints)
3. Add Environment Variables in **Vercel Project Settings → Environment Variables** (see [`.env.example`](../.env.example)):
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - Optional for live Gemini studio TTS: `GEMINI_API_KEY`, `GEMINI_VOICE_ID`.
   - Instacart is not connected. Do not configure grocery API credentials on a deployment based on this guide; see the [separate qualification plan](INSTACART_SHOPPING_LIST.md).
4. Click **Deploy**.

> **Zero-cost studio voice pack:** Run `GEMINI_API_KEY=... npm run voices:design` and `GEMINI_API_KEY=... npm run voices:generate` once locally to pre-render all 276 clips into `public/audio/` (`manifest.json`) for \$0/month ongoing on both Vercel and GitHub Pages.

> **Graceful fallback:** Even if you deploy to Vercel *before* adding Supabase credentials, the frontend works cleanly in offline/localStorage mode instead of crashing on a read-only filesystem.

---

## 3. Smoke-Test the Live Cutover

Run these checks against your Vercel URL (e.g., `https://vadunu.com`):

```bash
# 1. Verify API switched to Supabase Postgres
curl -s https://vadunu.com/api/health
# Expect: { "status": "ok", "engine": "supabase-postgres", ... }

# 2. Verify seeded Forge batches & QR codes
curl -s https://vadunu.com/api/preorders/stats | jq '.batches | length'   # Expect: 7
curl -s https://vadunu.com/api/batches | jq '.batches | length'           # Expect: 6

# 3. Verify Web PWA and Expo Mobile Web both serve 200 OK
curl -sI https://vadunu.com/ | head -n 1
curl -sI https://vadunu.com/mobile/ | head -n 1
```

---

## 4. Connect Custom Domain & Native Expo Mobile App

- **Domain / DNS (Cloudflare optional):** Point your domain's `A` / `CNAME` records in Cloudflare (or your registrar) to Vercel per Vercel's Domains tab.
- **Native iOS / Android Expo App:** Set `EXPO_PUBLIC_API_URL=https://vadunu.com/api` in EAS Build / `.env` so native mobile clients sync cook logs, orders, QR verification, and partner bookings with the same Supabase database.
- **GitHub Pages coexistence:** `.github/workflows/deploy.yml` continues working untouched until you decide to disable GitHub Pages in repo settings.
