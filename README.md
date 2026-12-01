# Va Dunu: The Ghana Table

**Cook with intention. Serve with generosity. Gather often.**

Va Dunu (Ewe: *"Come and eat!"*) converts the Addae-Nuku Family's *Va Dunu: The Ghana Table* manuscript (`v5.1`) and deep Ghanaian regional culinary research into an installable, offline-capable web application for kitchens worldwide.

## Features

- **47 Authentic Ghanaian Recipes** across 8 chapters: Foundations (`VD-001` Black Shito, `VD-002` House Seasoning Base, `VD-003` Tomato Stew Base, `VD-004` Green Kpakpo Shito, `VD-006` Kelewele Spice Paste, `VD-007` Chichinga Seasoning, `VD-008` Sobolo Concentrate), Rice & Beans, Starches & Sides, Soups & Stews, Fish & Meat, Street Food & Sweets, Fire Table, and The Bar (Zero-Proof First + Signature Cocktails).
- **Live Scaling & Kitchen Workbench**: Dynamic `0.5x` to `3x` scaling in U.S. customary and metric units, clickable foundation dependencies, expandable diaspora substitution ladders (*Preferred*, *Acceptable*, *Emergency*), sensory checkpoints, failure-mode rescue tables, and built-in multi-timer dock with chime.
- **Hands-Free Cook Mode**: Full-screen distraction-free cooking view with Screen Wake Lock API, keyboard step navigation, live timers, and ingredient checklists.
- **Six Complete Hosting Playbooks + Custom Menu Architect**: Interactive guest sliders (6 to 36 guests), live arrival-time workback clock calculators, checkable timelines, one-click Market List bundling grouped by store section, and persisted After-Action Reviews.
- **Interactive Culinary Atlas of Ghana & 28-Term Pronunciation Glossary**: Custom regional map spanning Northern Savannah, Ashanti Forest, Volta / Ewe Coast, Greater Accra / Ga Coast, Central / Fante Coast, and the Diaspora Kitchen, paired with Web Speech audio pronunciation.
- **30-Item Pantry Encyclopedia, 12 Technique Guides & Personal Test Kitchen Log**: Private browser-persisted scoring and locking (`Retest` -> `Provisional Pass` -> `Family Locked`).

## Local Development & Deployment

```bash
npm install
npm run dev
npm run build
```

Includes `.github/workflows/deploy.yml` for one-click GitHub Pages deployment and works out of the box on Vercel, Netlify, or Cloudflare Pages (`dist/` output with relative `./` asset paths and PWA manifest).
