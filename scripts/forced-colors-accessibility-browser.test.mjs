import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const base = 'http://127.0.0.1:4189';

const ROUTES = [
  { name: 'Home', hash: '#/home' },
  { name: 'Recipe detail (VD-009)', hash: '#/recipe/VD-009' },
  { name: 'Dinner Clock', hash: '#/dinner' },
  { name: 'Shop', hash: '#/shop' },
  { name: 'Partners', hash: '#/partners' },
  { name: 'Atlas', hash: '#/atlas' },
  { name: 'Pantry', hash: '#/pantry' },
];

const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 800, isMobile: false, hasTouch: false },
  { name: 'mobile', width: 390, height: 844, isMobile: true, hasTouch: true },
];

const AUDITED_SELECTORS = [
  { name: 'nav-link.active', active: '.nav-link.active', sibling: '.nav-link:not(.active)' },
  { name: 'launcher-mode-toggle button.active', active: '.launcher-mode-toggle button.active', sibling: '.launcher-mode-toggle button:not(.active)' },
  { name: 'tab-item.active', active: '.tab-item.active', sibling: '.tab-item:not(.active)' },
  { name: 'segmented-option.active', active: '.segmented-option.active', sibling: '.segmented-option:not(.active)' },
  { name: 'atlas-lens-btn.active', active: '.atlas-lens-btn.active', sibling: '.atlas-lens-btn:not(.active)' },
  { name: 'hosting-choice-tile.is-selected', active: '.hosting-choice-tile.is-selected', sibling: '.hosting-choice-tile:not(.is-selected)' },
  { name: 'hosting-playbook-card.is-selected', active: '.hosting-playbook-card.is-selected', sibling: '.hosting-playbook-card:not(.is-selected)' },
  { name: 'clock-blueprint-pill.is-active', active: '.clock-blueprint-pill.is-active', sibling: '.clock-blueprint-pill:not(.is-active)' },
  { name: 'clock-mode-btn.is-active', active: '.clock-mode-btn.is-active', sibling: '.clock-mode-btn:not(.is-active)' },
  { name: 'clock-speed-btn.is-active', active: '.clock-speed-btn.is-active', sibling: '.clock-speed-btn:not(.is-active)' },
  { name: 'gantt-phase-bar.is-active', active: '.clock-page .gantt-phase-bar.is-active', sibling: '.clock-page .gantt-phase-bar:not(.is-active)' },
  { name: 'clock-ros-row.is-active', active: '.clock-ros-row.is-active', sibling: '.clock-ros-row:not(.is-active)' },
  { name: 'mobile-dock-link[aria-current]', active: '.mobile-dock-link[aria-current]', sibling: '.mobile-dock-link:not([aria-current])' },
];

async function auditForcedColorsControls(page, selectors) {
  return page.evaluate((specs) => {
    const isVisible = (el) => {
      if (!el) return false;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };

    const isTransparent = (color) =>
      !color || color === 'transparent' || color === 'rgba(0, 0, 0, 0)';

    const inspectIndicator = (el) => {
      const style = getComputedStyle(el);
      const after = getComputedStyle(el, '::after');

      const borderWidth = parseFloat(style.borderTopWidth) || 0;
      const borderVisible =
        borderWidth > 0 &&
        style.borderTopStyle !== 'none' &&
        !isTransparent(style.borderTopColor);

      const outlineWidth = parseFloat(style.outlineWidth) || 0;
      const outlineVisible =
        outlineWidth > 0 &&
        style.outlineStyle !== 'none' &&
        !isTransparent(style.outlineColor);

      const afterBorderWidth = parseFloat(after.borderBottomWidth) || 0;
      const afterOpacity = parseFloat(after.opacity);
      const afterUnderlineVisible =
        after.content !== 'none' &&
        after.content !== '' &&
        (Number.isNaN(afterOpacity) || afterOpacity > 0) &&
        afterBorderWidth > 0 &&
        after.borderBottomStyle !== 'none' &&
        !isTransparent(after.borderBottomColor);

      const signature = JSON.stringify({
        border: borderVisible ? `${style.borderTopWidth} ${style.borderTopStyle} ${style.borderTopColor}` : 'none',
        outline: outlineVisible ? `${style.outlineWidth} ${style.outlineStyle} ${style.outlineColor}` : 'none',
        afterUnderline: afterUnderlineVisible
          ? `${after.borderBottomWidth} ${after.borderBottomStyle} ${after.borderBottomColor}`
          : 'none',
      });

      return {
        hasStructuralIndicator: borderVisible || outlineVisible || afterUnderlineVisible,
        borderVisible,
        outlineVisible,
        afterUnderlineVisible,
        signature,
        label: (el.getAttribute('aria-label') || el.textContent || el.className || el.tagName)
          .toString()
          .trim()
          .replace(/\s+/g, ' ')
          .slice(0, 60),
      };
    };

    const findings = [];
    const seen = [];

    for (const spec of specs) {
      const activeEls = [...document.querySelectorAll(spec.active)].filter(isVisible);
      if (activeEls.length === 0) continue;
      seen.push(spec.name);

      const siblingEls = [...document.querySelectorAll(spec.sibling)].filter(isVisible);
      const siblingSignatures = new Set(siblingEls.map((el) => inspectIndicator(el).signature));

      for (const activeEl of activeEls) {
        const info = inspectIndicator(activeEl);
        const collapsesIntoSibling = siblingEls.length > 0 && siblingSignatures.has(info.signature);
        if (!info.hasStructuralIndicator || collapsesIntoSibling) {
          findings.push({
            selector: spec.name,
            label: info.label,
            hasStructuralIndicator: info.hasStructuralIndicator,
            collapsesIntoSibling,
            activeSignature: info.signature,
            siblingSignatures: [...siblingSignatures],
          });
        }
      }
    }

    const rootStyle = getComputedStyle(document.documentElement);
    const expectedForcedTokens = {
      '--selected-surface': ['SelectedItem'],
      '--selected-ink': ['SelectedItemText'],
      '--selected-border': ['SelectedItem'],
      '--selected-surface-on-forest': ['SelectedItem'],
      '--selected-ink-on-forest': ['SelectedItemText'],
      '--disabled-surface': ['Canvas'],
      '--disabled-border': ['GrayText'],
      '--disabled-ink': ['GrayText'],
      '--disabled-ink-on-forest': ['GrayText'],
      '--disabled-opacity': ['1'],
      '--border-control': ['CanvasText', 'ButtonText'],
      '--border-control-on-forest': ['CanvasText', 'ButtonText'],
    };
    const tokenMismatches = [];
    for (const [prop, allowed] of Object.entries(expectedForcedTokens)) {
      const actual = rootStyle.getPropertyValue(prop).trim();
      if (!allowed.includes(actual)) {
        tokenMismatches.push(`${prop}=${actual || '(empty)'} (expected ${allowed.join(' or ')})`);
      }
    }

    return {
      seen,
      findings,
      tokenMismatches,
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    };
  }, selectors);
}

test('all 7 primary routes preserve visible, distinct active states under forced-colors: active on desktop and mobile', { timeout: 120000 }, async () => {
  const vite = spawn(
    process.execPath,
    ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4189', '--strictPort'],
    { stdio: 'ignore' }
  );
  let browser;
  try {
    let ready = false;
    for (let attempt = 0; attempt < 40; attempt++) {
      if (vite.exitCode !== null) break;
      try {
        if ((await fetch(base)).ok) {
          ready = true;
          break;
        }
      } catch {}
      await delay(250);
    }
    assert(ready && vite.exitCode === null, 'fresh Vite preview not available');

    const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
    browser = await chromium.launch(
      process.env.VA_DUNU_CHROMIUM
        ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
        : { channel: 'chrome', headless: true }
    );

    const failures = [];
    const observedSelectors = new Set();

    for (const vp of VIEWPORTS) {
      const page = await browser.newPage({
        viewport: { width: vp.width, height: vp.height },
        isMobile: vp.isMobile,
        hasTouch: vp.hasTouch,
        forcedColors: 'active',
        reducedMotion: 'reduce',
        serviceWorkers: 'block',
      });
      page.setDefaultTimeout(12000);

      await page.route('**/*', (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== base) return route.abort();
        if (url.pathname.startsWith('/api/')) {
          return route.fulfill({ status: 503, json: { error: 'Preview only' } });
        }
        return route.continue();
      });

      for (const route of ROUTES) {
        await page.goto(`${base}/${route.hash}`, { waitUntil: 'domcontentloaded' });
        await page.locator('h1:visible').first().waitFor();
        await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));

        // Ensure Dinner Clock has an active Gantt phase bar and active Run-of-Show row
        if (route.hash === '#/dinner') {
          const scrubSlider = page.locator('.gantt-scrub-slider');
          if (await scrubSlider.count()) {
            await scrubSlider.evaluate((input) => {
              const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
              setter?.call(input, '30');
              input.dispatchEvent(new Event('input', { bubbles: true }));
              input.dispatchEvent(new Event('change', { bubbles: true }));
            });
            await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
          }
        }

        const result = await auditForcedColorsControls(page, AUDITED_SELECTORS);
        for (const name of result.seen) observedSelectors.add(name);

        if (result.findings.length > 0) {
          failures.push({
            viewport: vp.name,
            route: route.name,
            hash: route.hash,
            findings: result.findings,
          });
        }
        if (result.tokenMismatches.length > 0) {
          failures.push({
            viewport: vp.name,
            route: route.name,
            hash: route.hash,
            tokenMismatches: result.tokenMismatches,
          });
        }
        if (result.overflow) {
          failures.push({
            viewport: vp.name,
            route: route.name,
            hash: route.hash,
            overflow: { scrollWidth: result.scrollWidth, clientWidth: result.clientWidth },
          });
        }
      }

      await page.close();
    }

    assert.deepEqual(
      failures,
      [],
      `Forced-colors active-state or overflow failures found:\n${JSON.stringify(failures, null, 2)}`
    );

    const missingSelectors = AUDITED_SELECTORS
      .map((s) => s.name)
      .filter((name) => !observedSelectors.has(name));
    assert.deepEqual(
      missingSelectors,
      [],
      `Expected all 13 audited active/selected selectors to be exercised, missing: ${missingSelectors.join(', ')}`
    );
  } finally {
    if (browser) await browser.close();
    if (vite.exitCode === null) {
      vite.kill('SIGTERM');
      await once(vite, 'exit');
    }
  }
});
