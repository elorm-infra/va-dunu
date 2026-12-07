# Consumer web beta release

## What we are qualifying

Start with a small, invitation-only recipe-testing cohort on the **web PWA**. An invitation limits who receives the test; it is not application authentication. If the selected surface is protected, verify that testers have approved access. Do not bypass protection or send invitations before the owner signs off.

The core journey is **find a recipe → adjust servings → resolve a missing ingredient → make a grocery list → start cooking → resume and finish**. Use a supported recipe for each step; use Light Soup to test the Pantry jump for prekese. Grocery copy and external search are not stock checks, carts, or orders. Stop before entering personal information or buying anything. Keep kit transactions, lid verification, payments, Hosting, native app distribution and live grocery integration outside this beta.

## Pin the candidate and run these checks

1. Record the exact GitHub commit, successful quality and consumer smoke run links, immutable Vercel deployment, its reported Git SHA, and the domain or test URL actual participants would use. Verify the deployment SHA matches the tested commit rather than trusting an alias, branch, or preview alone. Record the exact previous known-good hardened deployment for rollback.
2. On the candidate, open a shared recipe link and an invalid link. Verify recovery without silently sending an invalid link to some other recipe. Walk the full core journey above. Pantry must show an understandable substitution path back to the same recipe; grocery lists must reflect serving changes, checked items, and pack adjustments and preserve unknown quantities for manual review. Browse preview surfaces to check that they do not make unsupported stock, booking, review, certification, or order claims.
3. On a real **iPhone in Safari** and **Android phone in Chrome**, check cold open and narrow layout, then start a timer, leave the app, lock the phone, and return. Verify the recipe, current step and elapsed timer are accurate. No alert is guaranteed while the phone is locked or the app is closed. Warm the publicly cacheable app with normal access, disconnect, reload, and repeat recipe lookup or resume from the offline copy. Reconnect and verify fresh navigation. A sign-in wall or a protected preview that blocks anonymous static downloads is not proof of offline qualification; validate on an approved surface that permits the exact public bundle to load. Do not weaken access controls to obtain a pass.
4. With a keyboard, verify search, recipe, modal entry, visible focus, Tab/Shift+Tab containment, Escape and opener restoration. Repeat the critical journey with **VoiceOver on iPhone** and **TalkBack on Android**: check meaningful control names, reading order, timer status and confirmation that the selected quantity or recipe step changed. Automated Chromium is useful regression evidence; it does not replace these manual checks.
5. Confirm the public Help and privacy page opens and describes device-local data and external links. An owner or delegate must be ready to receive replies to invitations, acknowledge issues and stop the test if needed. Do not invite users to provide credentials, addresses or payment details through Va Dunu.

**Dinner Clock is optional for the first cohort.** Include it in invitations only after a real four-dish dinner on a phone, with an intentional delay. Verify the Clock shows Now and Next, never reports an elapsed task as confirmed done, and asks before moving serve time. Record what slipped, what the cook saw and whether the revised serve time was understood. If uncovered issues affect ordinary recipe users or mislead people who can still reach the Clock, resolve them before the core beta rather than relying on invitation wording alone.

## Evidence for recipe verification and savings claims

Listing a recipe means it is published, not that a specific variant was kitchen-tested. Before adding a verification label, record a full cook-through for the exact recipe version and mode, including serving size, equipment, key doneness and safety checks, deviations, and any remaining limits. A code review or passing build does not qualify a recipe.

Before publishing minutes saved, compare the same dish, servings and equipment under the scratch and kit methods. Record active work, total elapsed time, and prior prep (soaking, fermentation, thawing, or making a base) separately. Do not turn an estimate or an unexplained difference into a savings claim.

## Go, hold, or roll back

- **Go:** Exact candidate evidence and core real-device and accessibility checks all pass; no unresolved issue can block the core journey, lose progress, mislead about purchases or expose private data. The owner confirms the test surface, cohort, feedback owner and rollback owner. This document does not authorize deployment, access changes, invitations or purchases.
- **Hold:** Any mandatory evidence is missing, the tested SHA no longer matches, or a core user can be trapped, lose work or mistake a preview for a live transaction. Record the smallest fix and retest against the new exact candidate. Do not substitute a passing build for an unperformed user test.
- **Rollback:** Stop new invitations and have the authorized owner restore the last known-good deployment **with the hardened service worker intact**, or forward-fix on the last known-good app code with that worker retained. Never roll back to the legacy v17 worker. Check deployment/SHA and the canonical site in both a fresh browser and a previously warmed one; verify a fresh online reload and the corresponding offline snapshot. A first refresh still controlled by v17 can be stale; let the updated worker take control, then refresh manually. Do not auto-reload sessions or instruct users to clear all site data: that can remove local cook progress and lists.

## One evidence record per candidate

Leave fields blank or record **Not run** until verified. Use role names instead of personal identifiers, public-safe issue references, and a short redacted symptom. Do not record names, device identifiers, test credentials, tokens, private preview-access links, personal notes, or unredacted screenshots.

| Gate | Evidence to record | Result |
| --- | --- | --- |
| Exact candidate | Commit SHA, quality/smoke runs, Vercel deployment ID and commit match, approved surface, date | Not run |
| Consumer recipe loop | Recipe IDs, steps completed, bug references, pass/fail on locked scope | Not run |
| Real iPhone Safari | Device family, OS/browser versions, timer return, offline warm/reload and reconnect | Not run |
| Real Android Chrome | Device family, OS/browser versions, timer return, offline warm/reload and reconnect | Not run |
| Keyboard, VoiceOver, TalkBack | Record the three results separately; note the first blocked step if any | Not run |
| Scope, support and rollback | Protected test access if applicable, verified help, role owners and last known-good hardened deployment | Not run |
| Dinner Clock, optional | Four dishes, observed delay, confirmation and serve-time result; or explicitly excluded | Not run |
| Decision | Go / Hold / Rollback; owner role, date and reason | Hold pending evidence |

### Scratch-only web build

Set `VITE_VA_DUNU_MEAL_KITS=off` before building the recipe beta. Leave it unset to preserve the current preview, or use a separate access-protected build for kit testers. It is a build-time web flag, not an authorization boundary and not an Expo flag. It does not turn on orders, change the catalog data, or erase saved preview-bag items. A kit link opens a corresponding scratch recipe when available. Pantry Bases remain available as previews and checkout stays closed.

To qualify both builds locally: run the normal recipe, share and Shop browser suites with the flag unset. Build with `VITE_BASE_PATH=/ VITE_VA_DUNU_MEAL_KITS=off npm run build`, then run `node --test scripts/meal-kit-flag-browser.test.mjs` with the existing Playwright environment.
