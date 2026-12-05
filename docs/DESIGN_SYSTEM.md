# Va Dunu Design System v2: "Accra Atelier"

One dependency-free semantic token contract powering the Web PWA (`src/styles/tokens.css`), Expo Mobile App (`apps/mobile/`), and automated contrast & hygiene tests (`scripts/design-tokens.test.mjs`).

For product experience, example journeys and review criteria, start with [Designing Va Dunu](../DESIGN.md).

## 1. Material Palette & Contrast Contract

Canonical source: [`packages/core/src/design/tokens.ts`](../packages/core/src/design/tokens.ts)

| Material | Semantic Token | Light Mode | Dark Mode | Purpose |
| --- | --- | --- | --- | --- |
| Sunlit Limestone | `bgPage` / `--bg-page` | `#F6F6F2` | `#091712` | Primary page canvas |
| Warm Recipe Paper | `bgPaper` / `--bg-paper` | `#FAF9F5` | `#122921` | Interactive cards, sheets, and grouped lists |
| Inset Stone | `surfaceTinted` / `--surface-tinted` | `#EFEFE7` | `#142F26` | Supporting bands, receipts, and segmented tracks |
| Deep Volta Forest | `bgForest` / `--bg-forest` | `#0D241C` | `#06100D` | Editorial mastheads, Cook Mode, Dinner Clock deck |
| Scotch Bonnet Vermilion | `accent` / `--accent` | `#BA3418` | `#F17857` | Single primary action & stove-focus accent (`accentInk` auto-flips to `#091712` in dark mode) |
| Kpando Clay | `clay` / `--brand-clay` | `#8C4A2F` | `#E4A88B` | Warm earthenware provenance & step accents |
| Ashanti Brass | `gold` / `--brand-gold` | `#845912` | `#E4BA6F` | Heirloom accents & star ratings (never a second primary CTA) |
| Kontomire Fresh | `fresh` / `freshOnForest` | `#196A45` / `#72D4A0` | `#72C99A` | Completion, sensory checkpoints, and kit savings |

The defined semantic foreground/background pairs and tinted status combinations are checked at **≥ 4.5:1** in both Light and Dark Mode via `npm run design:check`. This verifies the token contract, not contrast on every rendered screen. Check the actual page when text sits on photography, gradients, or custom surfaces.

## 2. Typography Ramp & Discipline

Two font families only (`Bricolage Grotesque` for editorial authority + `Plus Jakarta Sans` for scannable kitchen legibility), paired with `font-variant-numeric: tabular-nums` for timers, prices, and scaled measurements:

| Role | Size / Line Height | Tracking | Weight / Font |
| --- | --- | --- | --- |
| `hero` | `34 / 38` | `-0.7px` | Bricolage Grotesque Bold |
| `heading` | `26 / 31` | `-0.5px` | Bricolage Grotesque Bold |
| `title` | `20 / 25` | `-0.3px` | Bricolage Grotesque SemiBold |
| `body` / `bodyStrong` | `16 / 24` | `0` | Plus Jakarta Sans Regular / SemiBold |
| `small` / `label` | `14 / 20` · `14 / 18` | `0` | Plus Jakarta Sans Regular / SemiBold |
| `caption` | `13 / 18` | `+0.1px` | Plus Jakarta Sans Medium (`13px` minimum floor) |
| `numeric` | `22 / 26` | `-0.3px` | Bricolage Grotesque Bold + `tabular-nums` |

## 3. Elevation Ladder & Surface Rhythm

Defined in `designFoundations.elevation` and consumed via `getElevationStyle(level, mode)` on native / `--shadow-*` on web:

- **`flat`**: Inset Stone (`surfaceTinted`) and Volta Forest bands.
- **`raised`**: Warm Paper interactive cards, controls, and inset-grouped lists.
- **`floating`**: Photographic editorial cards, sticky Hosting brief rail, and active stove decks.
- **`sheet`**: Cross-platform bottom sheets (`AdaptiveSheet`).

Organize pages through Volta Forest bands, open Limestone canvas, Warm Paper cards, and `VaDunuDivider` hairlines rather than stacked bordered boxes.

## 4. Motion & Accessibility Physics

Implemented with zero extra dependencies in [`apps/mobile/src/theme/motion.tsx`](../apps/mobile/src/theme/motion.tsx) and CSS variables in [`src/styles/tokens.css`](../src/styles/tokens.css):

- `useReducedMotion()`: reactive hook listening to `AccessibilityInfo` (iOS/Android) and `prefers-reduced-motion: reduce` (Web).
- `usePressScale()`: spring compression (`0.975` buttons, `0.985` editorial cards) using GPU-composited `transform`, degrading cleanly to instant no-op under Reduce Motion.
- `VaRollingCounter`: animated `tabular-nums` counter for steppers, guest counts, and batch values.
- Touch targets strictly enforce **≥ 44pt** (iOS/Web) and **≥ 48dp** (Android).

## 5. Component Catalog

### Shared Native Primitives ([`apps/mobile/src/components/NativePrimitives.tsx`](../apps/mobile/src/components/NativePrimitives.tsx))
- Typography & Motifs: `VaText`, `VaDunuMarkNative` (theme-aware), `AsankaGroovePattern` (pure SVG concentric clay grooves), `VaGradientScrim` (multi-stop SVG photographic clearing), `VaDunuDivider`.
- Controls & Surfaces: `AdaptiveButton` (spring press + auto-tinted `iconName` / `trailingIconName`), `AdaptiveSegmentedControl` (measured spring-sliding pill on iOS/Web, Material 3 tonal strip on Android), `AdaptiveCard` (`paper | surface | tinted | forest`), `AdaptiveSectionHeader`, `AdaptiveField`, `AdaptiveStatus`, `AdaptiveBadge`, `AdaptiveStepper`, `AdaptiveListGroup` + `AdaptiveListRow`, `AdaptiveSheet`, `VaCulinaryProgressBar`.

### Shared Native Patterns ([`apps/mobile/src/components/NativePatterns.tsx`](../apps/mobile/src/components/NativePatterns.tsx))
- `AdaptiveChoice`, `AdaptiveDiscoveryCard`, `AdaptiveEditorialCard`, `AdaptiveTimeline`, `AdaptiveMoneyBreakdown`, `VaSensorySwatchBar`.

### Interactive Design Specimen
- In a development Expo build, open **`/design-reference`** (under `/mobile` if the development web app is mounted there) for the zero-backend showcase and **Sunlit Light / Volta Dark** switcher. Production builds return Not Found.

## 6. Verification & Hygiene Commands

```bash
npm run design:generate   # Regenerate src/styles/tokens.css from canonical TS tokens
npm run design:check      # Verify CSS sync, WCAG AA & alpha-composite contrast, and zero-hex native primitives
npm run typecheck:mobile  # Type-check Expo app & shared primitives
npm run lint              # Run Oxlint
npm test                  # Run the repository unit/domain suite
```

## 7. Make the spec enforceable

Start with one proven specimen before adding variants. The [Jollof walkthrough and Light Soup transfer check](design-reference/party-jollof.md) show how one design holds across two recipes. The spec does not pass just because the route does, or because the web and native screens look alike.

| Contract | Web implementation to start from | Native implementation to start from | Pass before standardizing |
| --- | --- | --- | --- |
| **Color and hierarchy** | Generated CSS roles; compare the timer and Next in the recipe specimen. | Semantic theme roles through `VaText`, `AdaptiveButton` and `AdaptiveStatus`. | Defined token checks pass in both themes. Inspect actual text over images and translucent surfaces. One dominant action per task state; status is readable without color. |
| **Type and touch** | Shared type roles; keep the 13px caption floor and 44px tap targets for kitchen controls. | `VaText` and adaptive controls; check 44pt on iOS and 48dp on Android. | At 320px with enlarged text, no horizontal scrolling or dock overlap. On real phones, system text scaling cannot hide the instruction, timer or recovery action. |
| **Overlays and motion** | Check initial focus, Escape where applicable, focus return, and reduced-motion behavior in browser tests. | `AdaptiveSheet` and [motion helpers](../apps/mobile/src/theme/motion.tsx); use platform dismiss and navigation gestures. | Keyboard and screen-reader users can enter and leave; reduced motion still presents the result. Use text for timer states and exceptions, not animation or sound alone. |
| **Recovery and truth** | Verify normal, empty or unavailable, and recoverable failure states with browser fixtures. | Use the same domain state and verify background/resume while running and while paused. | No silent reset, false confirmation or stale status. Record explicitly what required a real device, cook-through or service rehearsal. |

### Path to 10/10

1. **Fill the web catalog by task.** For recipe, clock and hosting, link one actual web and one native example for the states above. Document intentional differences rather than forcing visual parity. Mark missing or draft variants as such.
2. **Guard new work, not old debt.** Keep the existing token checks in CI. Add narrowly scoped checks on new or modified surfaces for raw color and unsanctioned type sizes; pair them with behavioral tests for focus, tap size and overflow. Name justified exceptions and avoid a migration that blocks unrelated fixes. The added rules are proposed, not current lint enforcement.
3. **Prove the contract outside the browser.** Keep a small device pass for larger text, screen readers, reduced motion, and app resume; keep a kitchen or service pass for decision-making and safe handoff. Attach the build, tested state and remaining gaps. Repeat the design on a second journey without author coaching before graduating it from example to standard.
