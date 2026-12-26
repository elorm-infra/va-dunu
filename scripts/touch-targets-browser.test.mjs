import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withViteBrowser } from './lib/browser-test-harness.mjs';

const MIN_TARGET_PX = 44;

const VIEWPORTS = [
  { name: '320x640', width: 320, height: 640, isMobile: true, hasTouch: true },
  { name: '390x844', width: 390, height: 844, isMobile: true, hasTouch: true },
  { name: '768x1024', width: 768, height: 1024, isMobile: false, hasTouch: true },
  { name: '1280x800', width: 1280, height: 800, isMobile: false, hasTouch: false },
];

const ROUTES = [
  { name: 'Home', hash: '#/' },
  { name: 'Recipe', hash: '#/recipe/VD-026' },
  { name: 'Kit', hash: '#/kit/KIT-JOLLOF' },
  { name: 'Shop', hash: '#/shop' },
  { name: 'Dinner Clock', hash: '#/dinner' },
  { name: 'Hosting', hash: '#/partners' },
  { name: 'Hosting Chef Profile', hash: '#/partners/chef/PTN-US-01' },
  { name: 'Atlas', hash: '#/atlas' },
  { name: 'Pantry', hash: '#/pantry' },
];

test('all visible interactive controls across primary routes meet the 44px touch-target contract', { timeout: 120000 }, () =>
  withViteBrowser(async ({ browser, origin, isolate }) => {
    const violations = [];
    const overflowFailures = [];
    const specificFailures = [];

    for (const vp of VIEWPORTS) {
      const page = await browser.newPage({
        viewport: { width: vp.width, height: vp.height },
        isMobile: vp.isMobile,
        hasTouch: vp.hasTouch,
        reducedMotion: 'reduce',
        serviceWorkers: 'block',
      });
      page.setDefaultTimeout(10000);
      await isolate(page, { allowedMethods: ['GET', 'HEAD'], apiError: 'Preview only' });

      try {
        for (const route of ROUTES) {
          await page.goto(`${origin}/${route.hash}`, { waitUntil: 'domcontentloaded' });
          await page.waitForFunction(() => {
            if (document.querySelector('main[role="status"]')) return false;
            return [...document.querySelectorAll('h1')]
              .some((el) => el.getClientRects().length > 0 && !el.closest('[hidden], [aria-hidden="true"]'));
          }, null, { timeout: 8000 });
          await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));

          const audit = await page.evaluate(({ minPx, viewportWidth }) => {
            const selector = [
              'button',
              'input:not([type="hidden"])',
              'select',
              'textarea',
              'summary',
              'a[href]',
              '[role="button"]',
              '[role="link"]',
              '[role="tab"]',
              '[role="switch"]',
              '[role="checkbox"]',
              '[role="radio"]',
              '[role="slider"]',
            ].join(', ');

            const isEffectivelyVisible = (el) => {
              if (el.closest('[hidden], [aria-hidden="true"], .sr-only')) return false;
              const style = getComputedStyle(el);
              if (style.display === 'none' || style.visibility === 'hidden' || Number.parseFloat(style.opacity) === 0) {
                return false;
              }
              const rect = el.getBoundingClientRect();
              if (rect.width <= 1 || rect.height <= 1) return false;
              // Exclude offscreen skip links when not focused
              if (el.classList.contains('skip-link') && rect.bottom <= 0) return false;
              // Exclude clipped/collapsed ancestors (e.g. closed drawers or zero-size overflow wrappers)
              let parent = el.parentElement;
              while (parent && parent !== document.body) {
                const ps = getComputedStyle(parent);
                if (ps.display === 'none' || ps.visibility === 'hidden' || Number.parseFloat(ps.opacity) === 0) {
                  return false;
                }
                if (ps.overflow === 'hidden' || ps.overflowX === 'hidden' || ps.overflowY === 'hidden') {
                  const pr = parent.getBoundingClientRect();
                  if (pr.width <= 1 || pr.height <= 1) return false;
                }
                parent = parent.parentElement;
              }
              return true;
            };

            const sub44 = [];
            for (const el of document.querySelectorAll(selector)) {
              if (!(el instanceof HTMLElement)) continue;
              if (el.closest('.gantt-phase-bar')) continue;
              if (!isEffectivelyVisible(el)) continue;

              const isLabelWrappedInput =
                el.tagName === 'INPUT' &&
                (el.type === 'radio' || el.type === 'checkbox') &&
                el.closest('label');
              const targetEl = isLabelWrappedInput || el;
              const rect = targetEl.getBoundingClientRect();
              const width = Math.round(rect.width * 10) / 10;
              const height = Math.round(rect.height * 10) / 10;
              if (width < minPx - 0.5 || height < minPx - 0.5) {
                const label = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('name') || el.id || '')
                  .trim()
                  .replace(/\s+/g, ' ')
                  .slice(0, 60);
                sub44.push({
                  tag: el.tagName.toLowerCase(),
                  className: typeof el.className === 'string' ? el.className.trim() : '',
                  label,
                  width,
                  height,
                });
              }
            }

            const overflow = document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
              ? document.documentElement.scrollWidth - document.documentElement.clientWidth
              : 0;

            return { sub44, overflow, clientWidth: document.documentElement.clientWidth, viewportWidth };
          }, { minPx: MIN_TARGET_PX, viewportWidth: vp.width });

          for (const item of audit.sub44) {
            violations.push(`${vp.name} ${route.name} (${route.hash}): <${item.tag} class="${item.className}"> "${item.label}" measured ${item.width}x${item.height}px`);
          }

          if (vp.width === 320 && audit.overflow > 0) {
            overflowFailures.push(`${vp.name} ${route.name} (${route.hash}): horizontal overflow +${audit.overflow}px`);
          }

          // Explicit acceptance-criteria spot checks
          if (route.hash === '#/') {
            const expandLauncher = page.locator('button[aria-controls="launcher-fields"]');
            if (await expandLauncher.isVisible()) {
              if ((await expandLauncher.getAttribute('aria-expanded')) === 'false') {
                await expandLauncher.click();
              }
            }
            const launcherButtons = await page.locator('.launcher-stepper button').evaluateAll((els) =>
              els.map((el) => {
                const r = el.getBoundingClientRect();
                return { label: el.getAttribute('aria-label'), width: r.width, height: r.height };
              }),
            );
            assert(launcherButtons.length === 2, `Expected 2 .launcher-stepper buttons on ${vp.name}`);
            for (const btn of launcherButtons) {
              if (btn.width < MIN_TARGET_PX - 0.5 || btn.height < MIN_TARGET_PX - 0.5) {
                specificFailures.push(`${vp.name} Home .launcher-stepper button "${btn.label}" measured ${btn.width.toFixed(1)}x${btn.height.toFixed(1)}px`);
              }
            }
            if (vp.width >= 768) {
              const utilityBox = await page.locator('.hero-utility-link').first().boundingBox();
              if (!utilityBox || utilityBox.height < MIN_TARGET_PX - 0.5) {
                specificFailures.push(`${vp.name} Home .hero-utility-link height measured ${utilityBox?.height?.toFixed(1) ?? 'missing'}px`);
              }
            }
          }

          if (route.hash === '#/recipe/VD-026') {
            await page.getByRole('button', { name: 'Kitchen journal', exact: true }).click();
            const journalDrawer = page.getByRole('dialog', { name: 'Kitchen journal' });
            await journalDrawer.waitFor();
            const sliderBox = await journalDrawer.locator('input[type="range"].range-slider').boundingBox();
            if (!sliderBox || sliderBox.height < MIN_TARGET_PX - 0.5) {
              specificFailures.push(`${vp.name} Recipe cook-score slider height measured ${sliderBox?.height?.toFixed(1) ?? 'missing'}px`);
            }
            await page.keyboard.press('Escape');
            await journalDrawer.waitFor({ state: 'hidden' });
            const stepperButtons = await page.locator('[aria-label="Adjust guest count"] button.segmented-option').evaluateAll((els) =>
              els.map((el) => {
                const r = el.getBoundingClientRect();
                return { label: el.getAttribute('aria-label'), width: r.width, height: r.height };
              }),
            );
            assert(stepperButtons.length === 2, `Expected 2 Recipe guest stepper buttons on ${vp.name}`);
            for (const btn of stepperButtons) {
              if (btn.width < MIN_TARGET_PX - 0.5 || btn.height < MIN_TARGET_PX - 0.5) {
                specificFailures.push(`${vp.name} Recipe .segmented-option stepper "${btn.label}" measured ${btn.width.toFixed(1)}x${btn.height.toFixed(1)}px`);
              }
            }
          }

          if (vp.width >= 768) {
            const hubBox = await page.locator('.site-header .hub-select').boundingBox();
            if (!hubBox || hubBox.height < MIN_TARGET_PX - 0.5) {
              specificFailures.push(`${vp.name} ${route.name} .hub-select height measured ${hubBox?.height?.toFixed(1) ?? 'missing'}px`);
            }
          }

          if (route.hash === '#/partners/chef/PTN-US-01' && vp.width >= 768) {
            const backBox = await page.locator('.hosting-back-link').first().boundingBox();
            if (!backBox || backBox.height < MIN_TARGET_PX - 0.5) {
              specificFailures.push(`${vp.name} Hosting .hosting-back-link height measured ${backBox?.height?.toFixed(1) ?? 'missing'}px`);
            }
          }

          if (route.hash === '#/atlas' && vp.width >= 768) {
            const diasporaBox = await page.locator('.atlas-diaspora-btn').first().boundingBox();
            if (!diasporaBox || diasporaBox.height < MIN_TARGET_PX - 0.5) {
              specificFailures.push(`${vp.name} Atlas .atlas-diaspora-btn height measured ${diasporaBox?.height?.toFixed(1) ?? 'missing'}px`);
            }
            const greetingBox = await page.locator('.atlas-greeting-btn').first().boundingBox();
            if (!greetingBox || greetingBox.height < MIN_TARGET_PX - 0.5) {
              specificFailures.push(`${vp.name} Atlas .atlas-greeting-btn height measured ${greetingBox?.height?.toFixed(1) ?? 'missing'}px`);
            }
          }
        }
      } finally {
        await page.close();
      }
    }

    assert.deepEqual(overflowFailures, [], `320px horizontal overflow detected:\n${overflowFailures.join('\n')}`);
    assert.deepEqual(specificFailures, [], `Specific 44px touch-target checks failed:\n${specificFailures.join('\n')}`);
    assert.deepEqual(violations, [], `Found ${violations.length} sub-44px interactive controls:\n${violations.join('\n')}`);
  }),
);
