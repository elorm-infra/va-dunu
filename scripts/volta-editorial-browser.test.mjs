import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';

const require = createRequire(import.meta.url);
const origin = 'http://127.0.0.1:4208';
const clip = '/audio/pronunciations/phrase-woezo-va-du-nu.mp3';

test('Volta editorial cover links to food, place and pantry without changing Cook Mode', { timeout: 90000 }, async () => {
  const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4208', '--strictPort'], { stdio: 'ignore' });
  let browser;
  try {
    let ready = false;
    for (let i = 0; i < 40 && vite.exitCode === null; i++) {
      try { if ((await fetch(origin)).ok) { ready = true; break; } } catch { /* Preview is starting. */ }
      await delay(250);
    }
    assert(ready && vite.exitCode === null);
    const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
    browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
      ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
      : { channel: 'chrome', headless: true });
    for (const [width, theme] of [[320, 'light'], [390, 'dark'], [1440, 'light']]) {
      const page = await browser.newPage({ viewport: { width, height: width === 320 ? 640 : width === 390 ? 844 : 900 }, hasTouch: width < 720, reducedMotion: 'reduce', serviceWorkers: 'block' });
      page.setDefaultTimeout(9000);
      await page.addInitScript(({ theme, width }) => {
        localStorage.setItem('va-dunu-v2-theme', JSON.stringify(theme));
        if (width === 320) document.documentElement.style.fontSize = '20px';
      }, { width, theme });
      const writes = [];
      let clipRequests = 0;
      await page.route('**/*', route => {
        const req = route.request();
        const url = new URL(req.url());
        if (req.method() !== 'GET') writes.push(req.method());
        if (url.origin !== origin || req.method() !== 'GET') return route.abort();
        if (url.pathname === clip) {
          clipRequests++;
          if (width === 390) return route.abort();
        }
        if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'Local preview' } });
        return route.continue();
      });
      await page.goto(origin);
      await page.getByRole('button', { name: 'Start cooking', exact: true }).waitFor();
      const cover = page.getByRole('region', { name: 'Where the lagoon meets the table.' });
      await cover.waitFor();
      assert.equal(clipRequests, 0);
      const coverBody = cover.getByRole('link', { name: 'Cook fetri detsi' });
      assert.equal(await coverBody.getAttribute('href'), '#/recipe/VD-026');
      assert.deepEqual(await cover.getByRole('navigation').getByRole('link').evaluateAll((links) => links.map((link) => link.getAttribute('href'))), ['#/recipe/VD-026', '#/atlas', '#/pantry']);
      const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
      assert(await noOverflow());
      await cover.getByRole('button', { name: 'Hear the Ewe welcome' }).press('Enter');
      if (width === 390) {
        await cover.getByRole('status').getByText(/Audio is unavailable/).waitFor();
        assert.equal(await cover.locator('[lang="ee"]').count(), 1);
      } else {
        await cover.getByRole('button', { name: 'Pause welcome' }).waitFor();
        await cover.getByRole('button', { name: 'Pause welcome' }).click();
      }
      assert(clipRequests > 0);
      if (process.env.VOLTA_CAPTURE_DIR && width !== 320) await cover.screenshot({ path: `${process.env.VOLTA_CAPTURE_DIR}/volta-cover-${width}.png` });
      const issueShelf = page.getByRole('group', { name: 'The Ghana Table issues' });
      assert.equal(await issueShelf.getByRole('button').count(), 5);
      const artAndShelf = () => page.evaluate(() => {
        const cover = document.querySelector('.volta-issue-cover');
        const shelf = document.querySelector('.ghana-issue-shelf');
        const image = document.querySelector('.volta-issue-image');
        const dock = document.querySelector('.mobile-bottom-dock');
        return {
          coverBeforeShelf: Boolean(cover.compareDocumentPosition(shelf) & Node.DOCUMENT_POSITION_FOLLOWING),
          coverBottom: cover.getBoundingClientRect().bottom,
          shelfTop: shelf.getBoundingClientRect().top,
          shelfBottom: shelf.getBoundingClientRect().bottom,
          artTop: image.getBoundingClientRect().top,
          dockTop: dock?.getBoundingClientRect().top ?? innerHeight,
        };
      });
      const layout = await artAndShelf();
      if (width < 720) {
        assert.equal(layout.coverBeforeShelf, true, 'mobile reading order matches the visual order');
        assert(layout.coverBottom <= layout.shelfTop, 'issue shelf follows the complete cover');
        await cover.getByText('Browse all five issues', { exact: true }).waitFor();
      } else {
        assert.equal(layout.coverBeforeShelf, false, 'desktop keeps the original issue shelf order');
        assert(layout.shelfBottom <= layout.artTop);
        assert.equal(await cover.getByText('Browse all five issues', { exact: true }).count(), 0);
      }
      if (width === 390) {
        await page.setViewportSize({ width, height: 675 });
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
        await page.waitForFunction(() => window.scrollY === 0);
        const opening = await artAndShelf();
        assert(opening.dockTop - opening.artTop >= 44, JSON.stringify(opening));
        if (process.env.VOLTA_CAPTURE_DIR) await page.screenshot({ path: `${process.env.VOLTA_CAPTURE_DIR}/cover-first-opening.png` });
        await page.setViewportSize({ width, height: 844 });
      }
      const motion = () => page.locator('.volta-issue-image').evaluate(el => {
        const style = getComputedStyle(el);
        return [style.animationName, style.animationDuration];
      });
      assert.equal((await motion())[0], 'none');
      if (width === 390) await page.emulateMedia({ reducedMotion: 'no-preference' });
      const editions = [
        ['02', 'Greater Accra', 'Accra', 'Smoke, pepper, and the whole fish.', 'VD-032', 'Grill the tilapia'],
        ['03', 'Ashanti', 'Ashanti', 'The good green pot.', 'VD-027', 'Cook kontomire stew'],
        ['04', 'Northern Region', 'North', 'The skewer doesn’t need a plate.', 'VD-031', 'Cook chichinga'],
        ['05', 'Central Coast', 'Coast', 'A table wrapped in leaves.', 'VD-049', 'Cook Fante Fante'],
      ];
      for (const [num, label, shortLabel, title, id, action] of editions) {
        const choice = issueShelf.getByRole('button', { name: width <= 720 ? `${num} ${shortLabel}` : `Issue ${num} ${label}`, exact: true });
        await choice.press('Enter');
        const edition = page.getByRole('region', { name: title });
        await edition.waitFor();
        assert.equal(await choice.getAttribute('aria-pressed'), 'true');
        if (width === 390) {
          assert.deepEqual(await motion(), ['ghanaIssueReveal', '0.2s']);
          assert.equal(await choice.evaluate(el => el === document.activeElement), true);
        } else {
          assert.equal((await motion())[0], 'none');
        }
        assert.equal(await issueShelf.locator('[aria-pressed="true"]').count(), 1);
        const cook = edition.getByRole('link', { name: action });
        assert.equal(await cook.getAttribute('href'), '#/recipe/' + id);
        assert.deepEqual(await edition.getByRole('navigation').getByRole('link').evaluateAll((links) => links.map((link) => link.getAttribute('href'))), ['#/recipe/' + id, '#/atlas', '#/pantry']);
        assert.equal(await edition.locator('.atlas-volta-outline.is-volta').count(), 1);
        assert.equal(await edition.locator('.food-steam[data-scene="grill"]').count(), num === '04' ? 1 : 0);
        if (num === '05') {
          assert.equal(await edition.locator('.ghana-issue-leaf').count(), 1);
        } else {
          const photo = edition.getByRole('img');
          await photo.scrollIntoViewIfNeeded();
          await page.waitForFunction(() => {
            const img = document.querySelector('.volta-issue-image img');
            return img instanceof HTMLImageElement && img.naturalWidth > 0;
          });
        }
        assert(await noOverflow());
        if (process.env.VOLTA_CAPTURE_DIR && width !== 320) {
          await edition.screenshot({ path: `${process.env.VOLTA_CAPTURE_DIR}/issue-${num}-${width}.png` });
        }
      }
      if (width < 720) {
        const shelfGeometry = await issueShelf.getByRole('button').evaluateAll(choices => choices.map(el => {
          const rect = el.getBoundingClientRect();
          return [Math.round(rect.top), rect.width, rect.height];
        }));
        assert.equal(new Set(shelfGeometry.map(([top]) => top)).size, 1, 'all five issues share one row');
        assert(shelfGeometry.every(([, w, h]) => w >= 44 && h >= 44));
        for (const num of ['02', '05']) {
          await issueShelf.evaluate(shelf => window.scrollTo({
            top: window.scrollY + shelf.getBoundingClientRect().top - window.innerHeight * .52,
            behavior: 'instant',
          }));
          await issueShelf.getByRole('button', { name: new RegExp(`^${num} `) }).tap();
          await page.locator(`.volta-issue-cover[data-issue="${num}"]`).waitFor();
          await page.waitForFunction(() => {
            const bounds = (sel) => document.querySelector(sel)?.getBoundingClientRect();
            const art = bounds('.volta-issue-image');
            const heading = bounds('#volta-cover-title');
            const header = bounds('.site-header');
            const dock = bounds('.mobile-bottom-dock');
            return art && heading && art.top >= (header?.bottom ?? 0) && art.bottom <= heading.top &&
              heading.bottom <= (dock?.height ? dock.top : window.innerHeight);
          });
          assert(await noOverflow());
        }
      }
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await issueShelf.getByRole('button', { name: width <= 720 ? '01 Volta' : 'Issue 01 Volta', exact: true }).press('Enter');
      assert.equal((await motion())[0], 'none');
      await coverBody.press('Enter');
      await page.waitForURL((url) => url.hash === '#/recipe/VD-026');
      const note = page.getByRole('complementary', { name: 'Cook’s margin note' });
      await note.waitFor();
      assert.match(await note.innerText(), /Vivid emerald okra rings/);
      const step = page.locator('.volta-note-step');
      assert.match(await step.innerText(), /Add okra/);
      assert.equal(await step.getByRole('button', { name: 'Start 6 min timer' }).count(), 1);
      assert(await noOverflow());
      if (process.env.VOLTA_CAPTURE_DIR && width !== 320) await step.screenshot({ path: `${process.env.VOLTA_CAPTURE_DIR}/volta-note-${width}.png` });
      for (const [, , , , id] of editions.slice(0, 3)) {
        await page.goto(origin + '/#/recipe/' + id);
        await page.getByRole('complementary', { name: 'Cook’s margin note' }).waitFor();
        assert(await noOverflow());
      }
      await page.goto(origin + '/#/recipe/VD-009');
      assert.equal(await page.getByRole('complementary', { name: 'Cook’s margin note' }).count(), 0);
      assert.deepEqual(writes, []);
      await page.close();
    }
  } finally {
    await browser?.close();
    if (vite.exitCode === null) { vite.kill(); await once(vite, 'exit'); }
  }
});
