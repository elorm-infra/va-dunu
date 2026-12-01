# Va Dunu: The Ghanaian Culinary Operating Platform

A software-defined culinary operating platform built to turn anyone into a confident Ghanaian home cook while scaling globally through shelf-stable meal kits, **Va Dunu Forge** architectural cookware, Two-Basket grocery delivery (Instacart & global grocers), pantry foundations, and certified local partner fulfillment.

## Monorepo Architecture

```text
va-dunu/
├── packages/core/       # @va-dunu/core — shared TypeScript domain engine (47 recipes, Dinner Clock unit-merging orchestrator, Two-Basket Instacart classifier, Forge & Partner API client)
├── src/                 # Live Web PWA (Vite + React + offline Service Worker, deployed to GitHub Pages)
├── apps/mobile/         # Native iOS, Android & Expo Web app (Expo SDK 58 + React Native + Expo Router)
├── server/              # Node 22 SQLite + Stripe Connect Test Mode + Instacart Developer Platform API
└── supabase/            # Production Postgres + Row-Level Security schema
```

## Native Mobile App (`apps/mobile`) — Apple HIG on iOS & Material Design 3 on Android

The phone app is built with **Expo + React Native + Expo Router** sharing `@va-dunu/core` directly via Metro `watchFolders`:

- **Native OS Navigation & Gestures**: OS-native bottom tab bar (`Cook`, `Dinner Clock`, `Forge & Kits`, `Partners`), native stack push transitions with swipe-back on iOS and predictive back gesture on Android, Apple HIG `formSheet` modals (`Order Ingredients`, `Bag & Fresh List`), and full-screen modal presentation for Guided Cook OS and QR Scanning.
- **Platform-Adaptive Controls (`NativePrimitives.tsx`)**:
  - **iOS (Apple HIG)**: Centered navigation titles, `UISegmentedControl` inset tracks, `12pt` cards, `10pt` rounded buttons, crisp opacity press states, and Core Haptics tactile ticks.
  - **Android (Material Design 3)**: Left-aligned top app bars, Material 3 Outlined Segmented Buttons, `16dp` surface cards, `24dp` pill CTAs, `48dp` minimum tap targets, and native `android_ripple` feedback.
- **Branded Splash Screens & Full Native Feel**: Native `expo-splash-screen` light/dark botanical forest launch screen (`app.json`), adaptive Android foreground/background/monochrome icons, iOS standalone PWA startup splash (`apple-touch-startup-image`), smooth animated launch handoff, iOS `formSheet` detents & grabbers, and native pull-to-refresh (`RefreshControl`) on live commerce & dispatch screens.
- **Workout-Grade Guided Cook OS (`app/cook/[id].tsx`)**: Full-screen focus mode with `expo-keep-awake` screen lock, `expo-speech` voice step readout, `expo-haptics` timer completion alerts, live SVG circular countdown ring, Ghanaian sensory calibration dial, Pot Rescue & Ingredients panels, and thumb-zone Prev/Next controls.
- **Native Hardware QR Box Kit Scanner (`app/scan.tsx`)**: Uses `expo-camera` `CameraView` with live QR detection and hardware flashlight/torch toggle to verify Va Dunu Box Kit lids and jump directly into Express Cook OS.

## Core Operating Pillars

1. **Cook Engine & Synchronized Multi-Dish Dinner Clock**
   - 47 authentic Ghanaian dishes across Ghana Canon, Va Dunu Standard, and Va Dunu Signature tracks.
   - Instant guest scaling (`1` to `40`), dual-track **From Scratch vs. Va Dunu Box Kit Express** steps, hands-free Voice Cook OS, Pot Rescue matrix, and visual Ghanaian Sensory Calibration Gauges.
   - **Synchronized Dinner Clock** orchestrates 2 to 4 parallel dishes onto one master Gantt timeline aligned to a single hot serve time, with true dimensional ingredient unit merging (`g`/`kg`, `oz`/`lb`, `ml`/`L`, `tsp`/`tbsp`/`cups`, and counts) and synonym canonicalization.
2. **Two-Basket Grocery Delivery (Instacart IDP & Global Grocers)**
   - Automatically separates standard supermarket produce/meats (**Basket 1** routed to Instacart, Walmart, Amazon Fresh, Woolworths, Coles, Ocado, Tesco, REWE, or Hubtel) from specialty Ghanaian aromatics & sauces (**Basket 2** routed to Va Dunu Direct).
   - Generates official Instacart Developer Platform (`/idp/v1/products/recipe` and `/idp/v1/products/products_link`) payloads via `POST /api/grocery/checkout-link`.
3. **Va Dunu Forge Hardware & Box Kit Commerce**
   - **Va Dunu Forge** Founding Batch #001 serialized pre-order storefront with swipeable photo galleries, finish swatches, live batch scarcity, verified reviews, Prep Station Duo bundle, and sticky Add-to-Bag / Serial Reservation checkout across 6 architectural pieces: *FORGE 01 Wide-Floor Jollof Dutch Oven*, *FORGE 02 Kpando Ribbed Asanka & Tapoli*, *FORGE 03 Two-Zone Fire Kit*, *FORGE 04 Banku Ta Paddle & Crisp Rack*, *FORGE 05 Volta Damascus Chef Knife (8 in)*, *FORGE 06 End-Grain Iroko & Walnut Cutting Board*, and the *Founding Chef 6-Piece Suite*.
   - Interactive Meal-Kit-in-a-Box configurator (Home / Party / Partner Bulk tiers + chile calibration) and shelf-stable pantry foundations.
4. **Certified Partner Fulfillment & Global Distribution OS**
   - Interactive global cold-chain network spanning Ghana Origin, United States (`USD`), Australia (`AUD`), United Kingdom (`GBP`), Canada (`CAD`), and European Union (`EUR`).
   - Host `10` to `100` guests via DIY + Bulk Supply Box, Partner Drop-Off, or Partner Live-Fire Chef with live 3-way split settlement (Va Dunu bulk supply + 12% platform ops fee + instant partner payout).

## Running Locally

### 1. Native Mobile App (iPhone & Android via Expo Go)

```bash
cd apps/mobile
npm install
npx expo start
```

Scan the terminal QR code with **Expo Go** on iPhone or Android (or press `i` for iOS Simulator / `a` for Android Emulator / `w` for Expo Web). Point to a live API server via `EXPO_PUBLIC_API_URL`.

### 2. Full-Stack Web PWA + SQLite Backend

```bash
npm install

# Terminal 1: Launch Node 22 SQLite + Stripe Connect + Instacart IDP API backend (port 8787)
npm run api

# Terminal 2: Launch Vite Web PWA with automatic /api proxy (port 5173)
npm run dev
```

Set `STRIPE_SECRET_KEY` and `INSTACART_API_KEY` in the backend environment to switch from simulated test rails to live Stripe Connect and Instacart IDP checkout URLs. A production Postgres + Row-Level Security schema is included in `supabase/schema.sql`.

### 3. Production Builds

```bash
# Live Web PWA (auto-deployed to GitHub Pages via .github/workflows/deploy.yml)
npm run build

# Type-check & export Expo mobile app
npm run typecheck:mobile
npm run build:mobile-web
```
