# Va Dunu: The Ghanaian Culinary Operating Platform

A software-defined culinary operating platform built to turn anyone into a confident Ghanaian home cook while scaling globally through shelf-stable meal kits, **Va Dunu Forge** architectural cookware, pantry foundations, and certified local partner fulfillment.

## Core Operating Pillars

1. **Cook Engine & Synchronized Multi-Dish Dinner Clock**
   - 47 authentic Ghanaian dishes across Ghana Canon, Va Dunu Standard, and Va Dunu Signature tracks.
   - Instant guest scaling (`1` to `40`), dual-track **From Scratch vs. Va Dunu Box Kit Express** steps, hands-free two-way Voice Cook OS (`SpeechRecognition` + Web Speech), embedded SVG countdown rings, Pot Rescue matrix, and visual Ghanaian Sensory Calibration Gauges.
   - **Synchronized Dinner Clock** orchestrates 2 to 4 parallel dishes onto one master Gantt timeline aligned to a single hot serve time, with true dimensional ingredient unit merging (`g`/`kg`, `oz`/`lb`, `ml`/`L`, `tsp`/`tbsp`/`cups`, and counts) and synonym canonicalization.
2. **Va Dunu Forge Hardware & Box Kit Commerce**
   - **Va Dunu Forge** Founding Batch #001 serialized pre-order cookware (*FORGE 01 Wide-Floor Jollof Dutch Oven*, *FORGE 02 Kpando Ribbed Asanka & Tapoli*, *FORGE 03 Two-Zone Fire Kit*, *FORGE 04 Banku Ta Paddle & Crisp Rack*, and the *Founding Chef 4-Piece Suite*).
   - Interactive Meal-Kit-in-a-Box configurator (Home / Party / Partner Bulk tiers + chile calibration) and shelf-stable pantry foundations.
   - **PWA Native Camera QR Scanner** (`getUserMedia` + `jsQR`) verifying box batch provenance against the live backend registry.
3. **Certified Partner Fulfillment & Global Distribution OS**
   - Interactive global cold-chain network map spanning Ghana Origin, United States (`USD`), Australia (`AUD`), United Kingdom (`GBP`), Canada (`CAD`), and European Union (`EUR`).
   - Host `10` to `100` guests via DIY + Bulk Supply Box, Partner Drop-Off, or Partner Live-Fire Chef with live 3-way split settlement (Va Dunu bulk supply + 12% platform ops fee + instant partner payout).

## Local Full-Stack Development

```bash
npm install

# Terminal 1: Launch Node 22 SQLite + Stripe Connect API backend (port 8787)
npm run api

# Terminal 2: Launch Vite frontend with automatic /api proxy (port 5173)
npm run dev
```

Set `STRIPE_SECRET_KEY` in the backend environment to move from simulated Stripe Connect test mode to live Stripe rails. A production Postgres + Row-Level Security schema is also included in `supabase/schema.sql`.

## Static PWA Deployment (GitHub Pages)

```bash
npm run build
```

Built with Vite + React + TypeScript, installable offline-capable PWA (`public/manifest.webmanifest` + `public/sw.js`), and automatic GitHub Pages deployment via `.github/workflows/deploy.yml`.
