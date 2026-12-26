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
| Culinary Measure | `measureInk` / `--measure-ink` | `#8C4A2F` | `#E4A88B` | Tabular ingredient amounts & pack quantities (`measureInkOnForest` / `--measure-ink-on-forest`: `#E4A88B`, `measureChangedBg` highlight when servings scale) |
| Ashanti Brass | `gold` / `--brand-gold` | `#845912` | `#E4BA6F` | Heirloom accents & star ratings (`goldOnForest` for forest surfaces; never a second primary CTA) |
| Kontomire Fresh | `fresh` / `freshOnForest` | `#196A45` / `#72D4A0` | `#72C99A` | Completion, sensory checkpoints, and kit savings |
| Forest Status Suite | `fireOnForest`, `dangerOnForest`, `surfaceOnForest` | `#F2B56B`, `#FFA48D`, `8% ivory` | `#F09C38`, `#FFA48D`, `8% ivory` | Calibrated stove heat, overdue timers, rescue alerts, and recessed surfaces on Volta Forest |
| Keyboard Focus Ring | `focusRing` / `focusRingOnForest` | `#0D241C` / `#F39A82` | `#F39A82` / `#F39A82` | Consistent `2px` focus indicator (`--focus-ring-width`, `--focus-ring-offset`) that stays distinct around vermilion CTAs |
| Control Borders | `borderControl` / `borderControlOnForest` | `#767C79` / `#879890` | `#7B8E86` / `#7B8E86` | Opaque input & interactive control borders (`--border-control`, `--border-control-on-forest`) meeting ≥ 3:1 WCAG 2.2 SC 1.4.11 non-text contrast |
| Disabled State | `disabledSurface`, `disabledBorder`, `disabledInk`, `disabledInkOnForest`, `disabledOpacity` | `#ECECE5`, `14% ink`, `#5F6964`, `#8A9B93`, `0.48` | `#132B23`, `14% ivory`, `#7E948A`, `#7A9086`, `0.48` | Unified `:disabled` / `[aria-disabled='true']` surfaces, borders, inks, and opacity (`--disabled-*`) |
| Selected State | `selectedSurface`, `selectedInk`, `selectedBorder`, `selectedSurfaceOnForest`, `selectedInkOnForest` | `#0D241C`, `#F6F6F2`, `#0D241C`, `#BA3418`, `#FFFFFF` | `#F17857`, `#091712`, `#F17857`, `#F17857`, `#091712` | Active toggles, segmented pills, and on-forest lens controls (`--selected-*`) |

Structural active-state tokens (`activeStateTokens` in `packages/core/src/design/tokens.ts`: `--active-border-color`, `--active-border-on-forest`, `--active-indicator-color`, `--active-indicator-on-forest`, `--active-outline-width`, `--active-outline-color`) reserve inactive border geometry without layout shifts and escalate automatically under high-contrast and forced-colors modes:

- **`@media (prefers-contrast: more)`**: Emitted from `highContrastPalettes` (`light` and `dark`) and `activeStateTokens.highContrast` (`2px` `--active-outline-width` and solid foreground active borders), maintaining ≥ 4.5:1 text contrast (SC 1.4.3) and ≥ 3:1 structural border contrast (SC 1.4.11).
- **`@media (forced-colors: active)`**: Emitted from `forcedColorsTokens` and `activeStateTokens.forcedColors`, mapping surfaces, inks, buttons, borders, focus rings, and active indicators to CSS system color keywords (`Canvas`, `CanvasText`, `ButtonFace`, `ButtonText`, `Highlight`).

The defined semantic foreground/background pairs and tinted status combinations are checked at **≥ 4.5:1** in both Light and Dark Mode (and control borders at **≥ 3:1**) via `npm run design:check`. This verifies the token contract, not contrast on every rendered screen. Check the actual page when text sits on photography, gradients, or custom surfaces.

## 2. Typography Ramp & Discipline

Two font families only (`Bricolage Grotesque` for editorial authority + `Plus Jakarta Sans` for scannable kitchen legibility), paired with `font-variant-numeric: tabular-nums` for timers, prices, and scaled measurements:

| Role | Size / Line Height | Tracking | Weight / Font | Web Fluid Bounds / CSS Custom Properties |
| --- | --- | --- | --- | --- |
| `hero` | `34 / 38` | `-0.7px` | Bricolage Grotesque Bold (`700`) | `clamp(2.125rem, 4.5vw, 3.1rem)` · `--text-hero` |
| `heading` | `26 / 31` | `-0.5px` | Bricolage Grotesque Bold (`700`) | `clamp(1.625rem, 2.8vw, 2.45rem)` · `--text-heading` |
| `title` | `20 / 25` | `-0.3px` | Bricolage Grotesque SemiBold (`600`) | `1.25rem` · `--text-title` |
| `body` / `bodyStrong` | `16 / 24` | `0` | Plus Jakarta Sans Regular (`400`) / SemiBold (`600`) | `1rem` · `--text-body` / `--text-body-strong` |
| `measure` | `15 / 20` | `0` | Plus Jakarta Sans Bold (`700`) + `tabular-nums` (ingredient & pack quantities) | `0.9375rem` · `--text-measure` |
| `small` / `label` | `14 / 20` · `14 / 18` | `0` | Plus Jakarta Sans Regular (`400`) / SemiBold (`600`) | `0.875rem` · `--text-small` (`--text-sm` alias) / `--text-label` |
| `caption` | `13 / 18` | `+0.1px` | Plus Jakarta Sans Medium (`500`, `13px` minimum floor) | `0.8125rem` · `--text-caption` |
| `phonetic` | `13 / 18` | `+0.4px` | Plus Jakarta Sans Medium (`500`, Ghanaian pronunciation guides) | `0.8125rem` · `--text-phonetic` |
| `numeric` | `22 / 26` | `-0.3px` | Bricolage Grotesque Bold (`700`) + `tabular-nums` | `1.375rem` · `--text-numeric` |
| `timer` | `44 / 48` | `-0.8px` | Bricolage Grotesque Bold (`700`) + `tabular-nums` (Cook Mode & Dinner Clock countdowns) | `clamp(2rem, 6vw, 3.25rem)` · `--text-timer` |
| `timerCompact` | `22 / 26` | `-0.3px` | Bricolage Grotesque Bold (`700`) + `tabular-nums` (compact dock & inline countdowns) | `1.375rem` · `--text-timer-compact` |

Generated web CSS (`src/styles/tokens.css`, from `npm run design:generate`) emits four custom properties for every role (`--text-<role>`, `--leading-<role>`, `--tracking-<role>`, `--weight-<role>`, using kebab-case for `body-strong` and `timer-compact` and keeping `--text-sm` as a backward-compatible alias for `--text-small`) alongside `--font-display` and `--font-body`. Pair these custom properties directly in component stylesheets (with `font-variant-numeric: tabular-nums` for `measure`, `numeric`, `timer`, and `timerCompact`). Fluid `clamp()` bounds live on `designFoundations.typography.<role>.webFluid` in `packages/core/src/design/tokens.ts`.

## 3. Elevation, Scrims, Rings, Glows & Icon Scale

Defined in `designFoundations.elevation`, `designFoundations.scrims`, `designFoundations.rings`, `designFoundations.glows`, `designFoundations.icon`, and `designFoundations.zIndex` and consumed via `getElevationStyle(level, mode)` on native / `--shadow-*`, `--ring-*`, `--glow-*`, `--icon-*`, `--scrim-photo-bottom`, and `--z-*` on web:

- **`flat`**: Inset Stone (`surfaceTinted`) and Volta Forest bands.
- **`raised`**: Warm Paper interactive cards, controls, and inset-grouped lists.
- **`floating`**: Photographic editorial cards, sticky Hosting brief rail, and active stove decks.
- **`sheet`**: Cross-platform bottom sheets (`AdaptiveSheet`).
- **Ring shadows (`designFoundations.rings` / `--ring-*`)**: Light/dark calibrated outline rings for active, on-forest, invalid, and upcoming timeline states (`--ring-accent`, `--ring-on-forest`, `--ring-danger`, `--ring-danger-focus`, `--ring-upcoming-start`, `--ring-upcoming-peak`).
- **Glows & pulses (`designFoundations.glows` / `--glow-*`)**: Playhead, scanner, timer, and atlas pulse glows (`--glow-playhead`, `--glow-playhead-dot`, `--glow-scan-line`, `--glow-timer-pulse-start`, `--glow-timer-pulse-end`, `--glow-atlas-pulse-start`, `--glow-atlas-pulse-peak`, `--glow-atlas-pulse-end`).
- **Icon scale (`designFoundations.icon` / `--icon-*`)**: Shared sizing ramp (`--icon-xs`: `12px`, `--icon-sm`: `14px`, `--icon-md`: `16px`, `--icon-lg`: `20px`, `--icon-xl`: `24px`, `--icon-display`: `32px`) and stroke weights (`--icon-stroke-default`: `2`, `--icon-stroke-emphasis`: `2.5`).
- **Stacking order (`--z-*`)**: `base (0)` < `sticky (20)` < `nav-sheet (55)` < `header (60)` < `dock (94)` < `timer-dock (95)` < `drawer (110)` < `cook (120)` < `modal (130)` < `toast (140)`.
- **Media scrims (`scrims.photoBottom` / `--scrim-photo-bottom`)**: Shared three-stop Volta Forest gradient stops keep dish photography clear while preserving text contrast.

Organize pages through Volta Forest bands, open Limestone canvas, Warm Paper cards, and `VaDunuDivider` hairlines rather than stacked bordered boxes.

## 4. Motion & Accessibility Physics

Implemented with zero extra dependencies in [`apps/mobile/src/theme/motion.ts`](../apps/mobile/src/theme/motion.ts), [`apps/mobile/src/theme/VaRollingCounter.tsx`](../apps/mobile/src/theme/VaRollingCounter.tsx), and CSS variables in [`src/styles/tokens.css`](../src/styles/tokens.css):

- `useReducedMotion()`: reactive hook listening to `AccessibilityInfo` (iOS/Android) and `prefers-reduced-motion: reduce` (Web).
- `usePressScale()`: spring compression (`0.975` buttons, `0.985` editorial cards) using GPU-composited `transform`, degrading cleanly to instant no-op under Reduce Motion.
- `VaRollingCounter` ([`apps/mobile/src/theme/VaRollingCounter.tsx`](../apps/mobile/src/theme/VaRollingCounter.tsx)): animated `tabular-nums` counter for steppers, guest counts, and batch values.
- Touch targets strictly enforce **≥ 44pt** (iOS/Web) and **≥ 48dp** (Android).

## 5. Component Catalog

### Shared Web Primitives ([`src/components/ui/`](../src/components/ui/))
- [`ModalDialog`](../src/components/ModalDialog.tsx): Native top-layer `<dialog>` primitive backed by `useModalFocus` (focus trap, Escape handling, backdrop dismiss variants `scrim | transparent | fullscreen`, and focus restoration).
- [`ToggleGroup`](../src/components/ToggleGroup.tsx): Accessible `role="group"` segmented toggle primitive enforcing an explicit group label (`ariaLabel` or `ariaLabelledBy`) and `aria-pressed` button state.
- **`FormField`** ([`FormField.tsx`](../src/components/ui/FormField.tsx), [`FormField.css`](../src/components/ui/FormField.css)): Canonical web wrapper for `<input>`, `<select>`, and `<textarea>` controls. Handles accessible `<label>` wiring, `id` / `aria-describedby` / `aria-invalid` propagation, helper and error text, `density="default" | "compact"` (toolbar/header/dock selects and search bars), optional `leadingIcon` slot, `hideLabel` (sr-only), disabled opacity (`--disabled-opacity`), 44px minimum tap height, and dark-mode `color-scheme: dark`. Continuous `<input type="range">` sliders remain unwrapped.
- **`ChoiceField`** ([`ChoiceField.tsx`](../src/components/ui/ChoiceField.tsx), [`ChoiceField.css`](../src/components/ui/ChoiceField.css)): Canonical web primitive for checkbox and radio inputs. Enforces a 44px minimum tap target, `variant="row" | "inline"` layout rhythm, theme-aware `accent-color: var(--selected-surface)` (Deep Volta Forest in light mode, Scotch Bonnet Vermilion in dark mode), consistent `:focus-visible` ring, optional `description`, and disabled opacity.
- **`StatusNotice`** ([`StatusNotice.tsx`](../src/components/ui/StatusNotice.tsx), [`StatusNotice.css`](../src/components/ui/StatusNotice.css)): Canonical web banner for visible status and alert messages (`tone="neutral" | "success" | "warning" | "error"`). Supports an optional `icon`, optional `action` slot (Retry, Dismiss, Undo), `compact` padding density, and `role="alert" | "status"` with `ariaLive` / `ariaAtomic`. Screen-reader-only regions (`sr-only`) and lightweight inline count/meta lines (`.meta-line`, `-count`, `.bundle-edit-progress`, `.acoustic-wave`) remain plain elements.
- [`QuantityStepper`](../src/components/QuantityStepper.tsx): Bounded numeric increment/decrement control with trailing debounced polite live-region announcements via `useStatusAnnouncer`.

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
npm run design:check      # Run the full design-system hygiene suite (listed below)
npm run typecheck:mobile  # Type-check Expo app & shared primitives
npm run lint              # Run Oxlint
npm test                  # Run the repository unit/domain suite
```

`npm run design:check` executes:
- `node --experimental-strip-types scripts/generate-design-css.mjs --check`: Verifies `src/styles/tokens.css` matches `packages/core/src/design/tokens.ts`.
- `node --experimental-strip-types --test scripts/design-tokens.test.mjs scripts/design-drift.test.mjs scripts/mobile-a11y-check.test.mjs scripts/safe-area-check.test.mjs scripts/toggle-group.test.mjs`: Verifies WCAG AA / SC 1.4.11 contrast, high-contrast & forced-colors blocks, non-color token guards, unused/undefined CSS variable tracking, doc sync, drift rules, safe-area contracts, and primitive contracts.
- `node scripts/mobile-a11y-check.mjs`: Audits `apps/mobile/` TSX for native accessibility roles/labels, ≥ 44pt touch targets, disallowed web `aria-*` props, nested interactive controls, and raw `Pressable`/`Touchable*` usage outside `NativePrimitives.tsx`.
- `node scripts/web-toggle-group-check.mjs`: Audits `src/` TSX to ensure multi-button `aria-pressed` `role="group"` controls use `ToggleGroup`.
- `node scripts/safe-area-check.mjs`: Verifies `viewport-fit=cover`, shared `--safe-*` CSS inset tokens, and `AdaptiveSafeScrollView` usage across mobile screens.
- `node scripts/design-drift.mjs --mobile-all`: Audits all `apps/mobile/` TSX files for zero Accra Atelier token/primitive bypasses (color, typography, icon, raw `Text`/`TextInput`, and legacy `designFoundations.type`).

## 7. Make the spec enforceable

Start with one proven specimen before adding variants. The [Jollof walkthrough and Light Soup transfer check](design-reference/party-jollof.md) show how one design holds across two recipes. The spec does not pass just because the route does, or because the web and native screens look alike.

| Contract | Web implementation to start from | Native implementation to start from | Pass before standardizing |
| --- | --- | --- | --- |
| **Color and hierarchy** | Generated CSS roles; compare the timer and Next in the recipe specimen. | Semantic theme roles through `VaText`, `AdaptiveButton` and `AdaptiveStatus`. | Defined token checks pass in both themes. Inspect actual text over images and translucent surfaces. One dominant action per task state; status is readable without color. |
| **Type and touch** | Shared type roles; keep the 13px caption floor and 44px tap targets for kitchen controls. | `VaText` and adaptive controls; check 44pt on iOS and 48dp on Android. | At 320px with enlarged text, no horizontal scrolling or dock overlap. On real phones, system text scaling cannot hide the instruction, timer or recovery action. |
| **Overlays and motion** | Check initial focus, Escape where applicable, focus return, and reduced-motion behavior in browser tests. | `AdaptiveSheet` and [motion helpers](../apps/mobile/src/theme/motion.ts); use platform dismiss and navigation gestures. | Keyboard and screen-reader users can enter and leave; reduced motion still presents the result. Use text for timer states and exceptions, not animation or sound alone. |
| **Recovery and truth** | Verify normal, empty or unavailable, and recoverable failure states with browser fixtures. | Use the same domain state and verify background/resume while running and while paused. | No silent reset, false confirmation or stale status. Record explicitly what required a real device, cook-through or service rehearsal. |

### Path to 10/10

1. **Fill the web catalog by task.** For recipe, clock and hosting, link one actual web and one native example for the states above. Document intentional differences rather than forcing visual parity. Mark missing or draft variants as such.
2. **Guard new work, not old debt.** Keep the token checks and the PR drift check below. Pair them with behavioral tests for focus, tap size and overflow. Expand coverage only after a real example exposes a gap.
3. **Prove the contract outside the browser.** Keep a small device pass for larger text, screen readers, reduced motion, and app resume; keep a kitchen or service pass for decision-making and safe handoff. Attach the build, tested state and remaining gaps. Repeat the design on a second journey without author coaching before graduating it from example to standard.

### Working patterns and evidence

| Task | Web reference | Native reference | Evidence or limit |
| --- | --- | --- | --- |
| **Read → cook → recover** | [Cook overlay](../src/components/CookModeOverlay.tsx) and [share fallback](../src/components/RecipeShareAction.tsx) | [Guided cook](../apps/mobile/app/cook/%5Bid%5D.tsx) and its recovery states | [Browsers: steps, focus and running/paused timers](../scripts/cook-mode-browser.test.mjs); [Expo recovery logic](../scripts/expo-cook-recovery.test.mjs). Physical lock screen, sharing and assistive technology remain separate. |
| **Plan → serve** | [Dinner Clock](../src/components/DinnerClockView.tsx) | [Native Plan](../apps/mobile/app/%28tabs%29/clock.tsx) | [Browser live-clock journey](../scripts/dinner-live-browser.test.mjs) and [serve-time logic](../scripts/dinner-run-of-show.test.mjs). A real multi-dish cook is not covered. |
| **Plan a gathering** | [Partners and public planner](../src/components/PartnersView.tsx) | [Native Partners](../apps/mobile/app/%28tabs%29/partners.tsx) | [Browser public preview](../scripts/partners-editorial-browser.test.mjs). None of these references is proof of booking or an operational drop-off. |

### PR drift check

Run `node scripts/design-drift.mjs <base-commit>` to check changes against the PR's base (CI runs it on pull requests), or `node scripts/design-drift.mjs --mobile-all` (run in `npm run design:check`) to enforce zero bypasses across all mobile TSX files. The check enforces these rules in changed web CSS and web/native TSX presentation, excluding generated tokens (`src/styles/tokens.css`):

- **`color`**: Direct color literals (`#hex`, `rgb()`, `rgba()`) in CSS, inline TSX styles, and `theme-color` meta tags.
- **`type` & `subFloor`**: Fixed typography declarations (`font-size`, `line-height`, `letter-spacing`, `font-weight`, `font-family`, `font` shorthand) and sub-13px web font sizes (`subFloor`, including `clamp()` floors below `13px`).
- **`font-weight`**: Unloaded web numeric font weights outside `400`, `500`, `600`, and `700`.
- **`space`**: Raw spacing literals (`padding`, `margin`, `gap`, `row-gap`, `column-gap`, and directional/TSX equivalents).
- **`radius`**: Raw border-radius literals.
- **`icon`**: Raw numeric `size` or `strokeWidth` props on Lucide icons (web) or `size` on `Ionicons` (mobile) instead of `designFoundations.icon`.
- **`raw-dialog`**: Raw `<dialog>` elements or `role="dialog"` outside `src/components/ModalDialog.tsx`.
- **`raw-web-form-control`**: Raw `<input>` (except `type="range"`), `<select>`, and `<textarea>` controls in web TSX outside `FormField` or `ChoiceField`.
- **`raw-web-status-banner`**: Raw visible web `role="alert"` / `role="status"` banners outside `StatusNotice`.
- **`inline-danger-alert`**: Inline `color: 'var(--state-danger)'` styles in web TSX instead of `StatusNotice` or `FormField`.
- **`raw-text` & `raw-text-input`**: Raw React Native `<Text>` or `<TextInput>` outside `apps/mobile/src/components/NativePrimitives.tsx` instead of `VaText` or `AdaptiveField`.
- **`legacy-type`**: Deprecated `designFoundations.type` references on mobile instead of `designFoundations.typography` or `VaText`.

Existing literal counts are grandfathered per file; adding a literal, adding another occurrence, or replacing one with a different literal fails with the file, line and recommended fix. Moving the same declaration within a file is fine; moving it into another file is a new occurrence there.

Use semantic color roles, typography primitives, shared spacing tokens (`--space-xs`..`--space-section` / `--gutter` on web; `designFoundations.space` on mobile), and shared radius tokens (`--radius-sm`..`--radius-xl`, `--radius-pill` on web; `designFoundations.radius`, `theme.cardRadius`, `theme.buttonRadius` on mobile) instead of raw literals. Zero/auto resets (`0`, `auto`, `inherit`), circular percentages (`50%`, `100%`), responsive `clamp()` layout gutters, `env()` safe-area insets, and hairline `1px`/`-1px` offsets remain allowed. If a visual treatment genuinely needs a new role, propose it in the canonical token contract with its rendered example. This is deliberately not a full CSS or accessibility audit: it doesn't resolve computed values, arbitrary color formats, template interpolation, or visual contrast. Don't use indirection to pass the check; show the rendered state.
