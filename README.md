# Va Dunu: The Ghanaian Culinary Operating Platform

A software-defined culinary operating platform built to turn anyone into a confident Ghanaian home cook while scaling globally through shelf-stable meal kits, high-margin cookware, pantry foundations, and certified local partner fulfillment.

## Platform Architecture

1. **Interactive Cook Engine (47 Ghanaian Meals)**
   - Pick any dish, set exact guest count (`1` to `40`), and switch live between **From Scratch** and **Va Dunu Box Kit Express** mode.
   - Auto-localizes measurements (U.S. customary vs. Metric) and supermarket substitution guidance based on selected Global Hub (`United States`, `Australia`, `United Kingdom`, `Canada`, `European Union`, `Ghana`).
   - Full-screen **Voice-Guided Kitchen OS** with Web Speech step read-aloud, concurrent kitchen timers with chime, Screen Wake Lock, sensory checkpoints, and instant mid-cook **Pot Rescue** troubleshooting.

2. **Commerce: Meal Kits in a Box, Pantry Bases & High-Margin Cookware**
   - Interactive **Meal-Kit-in-a-Box Configurator** (*Party Jollof Box*, *Complete Waakye Feast*, *Chichinga Live-Fire & Kelewele Kit*, *Red Red & Plantain Night*, *Banku & Coastal Grill*, *Palm-Nut & Groundnut Sunday Soup Kit*) with Home, Party, and Partner Bulk supply tiers.
   - Shelf-stable **Pantry Foundations** (*Slow-Reduced Tomato Stew Base*, *Mahogany Black Shito*, *Ruby Sobolo Botanical Concentrate*, *Volta Zomi Palm Oil*, *Ghana Botanical Spice Vault*).
   - **High-Margin Signature Cookware** (*Wide-Floor 7.5 qt Jollof Dutch Oven*, *Volta Ribbed Earthenware Asanka & Tapoli Set*, *Two-Zone Chichinga & Whole Fish Fire Kit*, *Banku Ta Hardwood Paddle & Crisp-Fry Rack*).

3. **Global Hosting & Certified Partner Fulfillment OS**
   - Host `10` to `100` guests across global hubs (*Sydney, Melbourne, London, Washington DC, Atlanta, Toronto, Berlin, Accra*) via **DIY + Bulk Supply Box**, **Certified Partner Drop-Off**, or **Certified Partner Live-Fire Chef**.
   - Interactive **Partner & Global Logistics Console** modeling regional expansion unit economics (GMV, Bulk Ingredient Supply Revenue, 12% Platform Ops Fee, Local Certified Partner Payouts), live fulfillment QA dispatch tracking, and Partner Kitchen onboarding.

4. **Culinary Atlas, Pantry Encyclopedia & Technique Handbook**
   - Interactive SVG regional map of Ghana, 28-term Ewe/Twi/Ga/Fante/Hausa pronunciation glossary with audio, 30-ingredient substitution encyclopedia, and 12 core culinary techniques.

## Run Locally & Deploy

```bash
npm install
npm run dev
npm run build
```

Configured with `base: './'`, PWA offline service worker, and `.github/workflows/deploy.yml` for GitHub Pages, Vercel, or Netlify deployment.
