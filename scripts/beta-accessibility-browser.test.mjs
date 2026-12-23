import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const base = 'http://127.0.0.1:4187';
const viewportHeight = 844;

test('320px and 390px cooking paths expose swaps, maintain focus, and keep lists intact', { timeout: 90000 }, async () => {
  const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4187', '--strictPort'], { stdio: 'ignore' });
  let browser;
  try {
    let ready = false;
    for (let attempt = 0; attempt < 40; attempt++) {
      if (vite.exitCode !== null) break;
      try { if ((await fetch(base)).ok) { ready = true; break; } } catch {}
      await delay(250);
    }
    assert(ready && vite.exitCode === null, 'fresh Vite preview not available');
    const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
    browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
      ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
      : { channel: 'chrome', headless: true });

    for (const width of [320, 390]) {
      const page = await browser.newPage({ viewport: { width, height: viewportHeight }, isMobile: true, hasTouch: true,
        reducedMotion: 'reduce', colorScheme: width === 320 ? 'light' : 'dark', serviceWorkers: 'block' });
      page.setDefaultTimeout(9000);
      await page.addInitScript(({ dark }) => {
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
          writeText: async text => {
            if (dark) throw new Error('Clipboard permission denied in test');
            window.freshCopyForTest = text;
          },
        } });
        localStorage.setItem('va-dunu-v2-theme', JSON.stringify(dark ? 'dark' : 'light'));
        if (!dark) document.documentElement.style.fontSize = '20px';
      }, { dark: width === 390 });
      const writes = [];
      await page.route('**/*', route => {
        const request = route.request();
        const url = new URL(request.url());
        if (request.method() !== 'GET') writes.push(request.method() + ' ' + url.pathname);
        if (url.origin !== base) return route.abort();
        if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'Preview only' } });
        return route.continue();
      });
      const focused = (locator) => locator.evaluate(element => document.activeElement === element);
      const containsFocus = (locator) => locator.evaluate(element => element.contains(document.activeElement));
      const noPageOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
      await page.goto(base + '/#/recipe/VD-023');
      const swap = page.getByRole('button', { name: 'Can’t find prekese?', exact: true });
      await swap.scrollIntoViewIfNeeded();
      assert((await swap.boundingBox()).height >= 44);
      const before = await page.evaluate(() => ({
        hash: location.hash, list: localStorage.getItem('va-dunu-v2-market'), steps: localStorage.getItem('va-dunu-web-cook-progress-v1'),
      }));
      await swap.focus();
      await page.keyboard.press('Enter');
      const guide = page.getByRole('dialog', { name: 'Prekese substitutions', exact: true });
      await guide.waitFor();
      const closeSwap = guide.getByRole('button', { name: 'Close substitutions', exact: true });
      assert(await containsFocus(guide));
      assert.match(await guide.innerText(), /Prekese powder/);
      assert.match(await guide.innerText(), /black cardamom/);
      assert((await closeSwap.boundingBox()).height >= 44);
      assert(await noPageOverflow());
      const bounds = await guide.boundingBox();
      assert(bounds.x >= 0 && bounds.x + bounds.width <= width && bounds.height <= viewportHeight);
      await page.keyboard.press('Shift+Tab');
      assert(await containsFocus(guide));
      await page.keyboard.press('Escape');
      await guide.waitFor({ state: 'hidden' });
      assert.equal(await focused(swap), true);
      assert.deepEqual(await page.evaluate(() => ({
        hash: location.hash, list: localStorage.getItem('va-dunu-v2-market'), steps: localStorage.getItem('va-dunu-web-cook-progress-v1'),
      })), before);
      await swap.click();
      await closeSwap.click();
      assert.equal(await focused(swap), true);

      const grocery = page.getByRole('button', { name: 'Build grocery list', exact: true }).first();
      await swap.click();
      // Native dialog.close() restores focus synchronously, then queues the
      // close event. Move focus before that event can reach the React handler.
      const nextControlKeptFocus = await grocery.evaluate(async (button, id) => {
        const dialog = document.getElementById(id);
        const closed = new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }));
        dialog.querySelector('button').click();
        button.focus();
        await closed;
        return document.activeElement === button;
      }, await swap.getAttribute('aria-controls'));
      assert.equal(nextControlKeptFocus, true, 'late substitution close must not steal the next control’s focus');
      await swap.click();
      const fallbackRestored = await swap.evaluate(async (button, id) => {
        const dialog = document.getElementById(id);
        const closed = new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }));
        dialog.querySelector('button').click();
        button.blur();
        await closed;
        return document.activeElement === button;
      }, await swap.getAttribute('aria-controls'));
      assert.equal(fallbackRestored, true, 'closing with no active control returns focus to substitutions');


      await grocery.focus();
      await page.keyboard.press('Enter');
      const shopping = page.getByRole('dialog', { name: 'Grocery shopping list' });
      await shopping.waitFor();
      assert(await containsFocus(shopping));
      for (let index = 0; index < 20; index++) await page.keyboard.press(index < 10 ? 'Tab' : 'Shift+Tab');
      assert(await containsFocus(shopping));
      await page.keyboard.press('Escape');
      await shopping.waitFor({ state: 'hidden' });
      assert.equal(await focused(grocery), true);

      const bagTrigger = page.getByRole('button', { name: /Open preview bag and fresh list/ });
      await bagTrigger.click();
      const bag = page.getByRole('dialog', { name: 'Preview bag and fresh grocery list' });
      await bag.waitFor();
      assert(await containsFocus(bag));
      await bag.getByRole('heading', { name: 'Saved Va Dunu previews' }).waitFor();
      await page.keyboard.press('Escape');
      await bag.waitFor({ state: 'hidden' });
      assert.equal(await focused(bagTrigger), true);
      const addAndView = page.getByRole('button', { name: 'Add ingredients & view list', exact: true });
      await addAndView.press('Enter');
      await bag.waitFor();
      assert(await containsFocus(bag));
      const fresh = bag.getByRole('tab', { name: /^Fresh list/ });
      assert.equal(await fresh.getAttribute('aria-selected'), 'true');
      await bag.getByRole('heading', { name: 'Groceries to buy elsewhere' }).waitFor();
      const freshPanel = bag.getByRole('tabpanel', { name: /^Fresh list/ });
      const itemChecks = freshPanel.getByRole('checkbox');
      const copy = freshPanel.getByRole('button', { name: 'Copy list', exact: true });
      const clearChecked = freshPanel.getByRole('button', { name: 'Clear checked', exact: true });
      assert.equal(await clearChecked.isEnabled(), false);
      const initial = await itemChecks.count();
      assert(initial > 2);
      const first = itemChecks.first();
      const checkedName = await first.evaluate(input => input.closest('li').querySelector('button').getAttribute('aria-label').slice(7));
      await first.check();
      assert.equal(await clearChecked.isEnabled(), true);
      await page.keyboard.press('Escape');
      await bag.waitFor({ state: 'hidden' });
      await addAndView.press('Enter');
      await bag.waitFor();
      assert.equal(await itemChecks.count(), initial, 'adding the same recipe cannot duplicate its groceries');
      assert.equal(await first.isChecked(), true, 'adding the same recipe preserves checked items');
      await copy.press('Enter');
      let copied;
      if (width === 390) {
        await freshPanel.getByText('Automatic copy isn’t available. Copy the selected list manually.', { exact: true }).waitFor();
        const fallback = freshPanel.getByRole('textbox', { name: 'Fresh list text' });
        assert(await fallback.evaluate(node => node === document.activeElement && node.selectionStart === 0 && node.selectionEnd === node.value.length));
        copied = await fallback.inputValue();
      } else {
        await freshPanel.getByText('Remaining ingredients copied.', { exact: true }).waitFor();
        copied = await page.evaluate(() => window.freshCopyForTest);
      }
      assert(!copied.split('\n').some(line => line.includes(' ' + checkedName + ' (')));
      assert.equal(copied.match(/^\[ \]/gm)?.length, initial - 1);
      await clearChecked.click();
      assert.equal(await itemChecks.count(), initial - 1);
      await freshPanel.getByRole('button', { name: /^Remove / }).first().click();
      assert.equal(await itemChecks.count(), initial - 2);
      assert(await containsFocus(bag));
      for (const input of await itemChecks.all()) await input.check();
      assert.equal(await copy.isEnabled(), false);
      await freshPanel.getByText('Everything is checked off.', { exact: true }).waitFor();
      assert.equal(await freshPanel.getByRole('textbox', { name: 'Fresh list text' }).count(), 0);
      await page.keyboard.press('Escape');
      await bag.waitFor({ state: 'hidden' });
      assert.equal(await focused(addAndView), true);
      await bagTrigger.press('Enter');
      await bag.waitFor();
      assert.equal(await fresh.getAttribute('aria-selected'), 'true', 'checked-only list reopens on the Fresh list');
      await freshPanel.getByRole('button', { name: 'Clear all', exact: true }).click();
      await freshPanel.getByText(/No ingredients yet/).waitFor();
      assert(await containsFocus(bag));
      await page.keyboard.press('Escape');
      await bag.waitFor({ state: 'hidden' });
      await addAndView.press('Enter');
      await bag.waitFor();
      assert.equal(await fresh.getAttribute('aria-selected'), 'true');
      await bag.getByRole('button', { name: 'Build grocery list', exact: true }).click();
      await shopping.waitFor();
      assert(await containsFocus(shopping));
      await page.keyboard.press('Escape');
      await shopping.waitFor({ state: 'hidden' });
      assert.equal(await focused(bagTrigger), true);

      const searchTrigger = page.getByRole('button', { name: 'Search Va Dunu', exact: true });
      const triggerSize = await searchTrigger.boundingBox();
      assert(triggerSize && triggerSize.height >= 44 && triggerSize.width >= 44);
      assert(triggerSize.x >= 0 && triggerSize.x + triggerSize.width <= width);
      await searchTrigger.click();
      const palette = page.getByRole('dialog', { name: 'Va Dunu command palette' });
      const find = palette.getByRole('searchbox', { name: 'Search recipes and previews' });
      await palette.waitFor();
      assert.equal(await focused(find), true);
      const sheet = await palette.locator('.command-palette-shell').boundingBox();
      assert(sheet && sheet.width === width && sheet.height >= viewportHeight - 1);
      await find.fill('no-match-12345');
      await palette.getByRole('status').filter({ hasText: 'No matches' }).waitFor();
      await palette.getByRole('button', { name: 'Clear', exact: true }).click();
      assert.equal(await focused(find), true);
      assert.equal(await find.inputValue(), '');
      await find.fill('Light Soup');
      assert.match(await palette.innerText(), /Light Soup/i);
      await page.keyboard.press('Escape');
      await palette.waitFor({ state: 'hidden' });
      assert.equal(await focused(searchTrigger), true);

      await searchTrigger.click();
      await find.fill('Wide-Floor Jollof Dutch Oven');
      await palette.getByRole('status').filter({ hasText: 'No matches' }).waitFor();
      await page.keyboard.press('Escape');
      await page.goto(base + '/#/pantry');
      const pantry = page.getByRole('searchbox', { name: 'Search pantry ingredients' });
      const fieldGuide = page.locator('.pantry-page');
      const searchBox = await pantry.boundingBox();
      assert(searchBox && searchBox.height >= 44 && searchBox.y + searchBox.height <= viewportHeight,
        `search must fit in the first viewport at ${width}px`);
      assert.equal(await fieldGuide.locator('img, picture').count(), 0);
      await page.getByRole('button', { name: 'Prekese', exact: true }).click();
      assert.equal(await pantry.inputValue(), 'Prekese');
      const prekeseEntry = fieldGuide.locator('article').first();
      assert.match(await prekeseEntry.getByRole('heading', { level: 2 }).innerText(), /Prekese/);
      const fallback = prekeseEntry.getByRole('region', { name: 'Substitutions for Prekese (Aidan fruit)' });
      assert.match(await fallback.innerText(), /Prekese powder/);
      if (width === 390) {
        const box = await fallback.boundingBox();
        assert(box && box.y + box.height <= viewportHeight, 'the closest swap fits on the first phone screen');
      }
      const more = prekeseEntry.getByText('Buying, using & storing', { exact: true });
      await more.press('Enter');
      assert.equal(await prekeseEntry.locator('details').getAttribute('open'), '');
      await more.press('Enter');
      assert.equal(await prekeseEntry.locator('details').getAttribute('open'), null);
      await pantry.fill('no-such-ingredient-here');
      await fieldGuide.getByRole('heading', { name: 'No ingredients match' }).waitFor();
      await fieldGuide.getByRole('button', { name: 'Clear search and filters' }).click();
      assert.equal(await focused(pantry), true);
      assert.equal(await pantry.inputValue(), '');
      assert(await noPageOverflow());
      await pantry.fill('black cardamom');
      await page.getByRole('heading', { name: 'Prekese (Aidan fruit)', exact: true }).waitFor();
      await page.getByRole('button', { name: 'Equipment', exact: true }).click();
      await page.getByRole('button', { name: 'Ingredients', exact: true }).click();
      await page.getByRole('heading', { name: 'Prekese (Aidan fruit)', exact: true }).waitFor();
      await page.getByRole('link', { name: /Light Soup/ }).first().click();
      await swap.waitFor();
      assert(await noPageOverflow());
      await page.goto(base + '/#/recipe/VD-025');
      await page.getByRole('heading', { name: /Palm.Nut Soup/i }).first().waitFor();
      assert.equal(await swap.count(), 0);
      assert.deepEqual(writes, []);
      await page.close();
    }
  } finally {
    if (browser) await browser.close();
    if (vite.exitCode === null) { vite.kill('SIGTERM'); await once(vite, 'exit'); }
  }
});

test('320x640 mobile touch targets keep footer nav links and checkboxes at least 44x44px without overflow', { timeout: 60000 }, async () => {
  const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4187', '--strictPort'], { stdio: 'ignore' });
  let browser;
  try {
    let ready = false;
    for (let attempt = 0; attempt < 40; attempt++) {
      if (vite.exitCode !== null) break;
      try { if ((await fetch(base)).ok) { ready = true; break; } } catch {}
      await delay(250);
    }
    assert(ready && vite.exitCode === null, 'fresh Vite preview not available');
    const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
    browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
      ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
      : { channel: 'chrome', headless: true });

    const page = await browser.newPage({
      viewport: { width: 320, height: 640 },
      isMobile: true,
      hasTouch: true,
      reducedMotion: 'reduce',
      colorScheme: 'light',
      serviceWorkers: 'block',
    });
    page.setDefaultTimeout(9000);
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== base) return route.abort();
      if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'Preview only' } });
      return route.continue();
    });

    for (const hash of ['#/dinner', '#/partners']) {
      await page.goto(`${base}/${hash}`, { waitUntil: 'domcontentloaded' });
      await page.locator('h1:visible').first().waitFor();
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));

      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      assert(
        overflow.scrollWidth <= overflow.clientWidth,
        `${hash}: horizontal overflow at 320x640 (${overflow.scrollWidth} > ${overflow.clientWidth})`,
      );

      const footerLinks = await page.locator('footer .nav-link:visible').evaluateAll(nodes =>
        nodes.map(node => {
          const rect = node.getBoundingClientRect();
          return { text: node.textContent?.trim(), width: rect.width, height: rect.height };
        }),
      );
      assert(footerLinks.length >= 6, `${hash}: expected footer .nav-link buttons`);
      for (const link of footerLinks) {
        assert(
          link.width >= 44 && link.height >= 44,
          `${hash}: footer .nav-link "${link.text}" measured ${link.width}x${link.height}px (< 44x44px)`,
        );
      }

      const checkboxes = await page.locator('input[type="checkbox"]:visible').evaluateAll(nodes =>
        nodes.map(node => {
          const rect = node.getBoundingClientRect();
          return {
            label: node.closest('label')?.textContent?.trim().slice(0, 60) || node.id || 'checkbox',
            width: rect.width,
            height: rect.height,
          };
        }),
      );
      assert(checkboxes.length >= 1, `${hash}: expected visible checkboxes`);
      for (const box of checkboxes) {
        assert(
          box.width >= 44 && box.height >= 44,
          `${hash}: checkbox "${box.label}" measured ${box.width}x${box.height}px (< 44x44px)`,
        );
      }

      const firstCheckbox = page.locator('input[type="checkbox"]:visible').first();
      const beforeChecked = await firstCheckbox.isChecked();
      await firstCheckbox.click();
      assert.equal(await firstCheckbox.isChecked(), !beforeChecked, `${hash}: checkbox must toggle on click`);
    }

    await page.close();
  } finally {
    if (browser) await browser.close();
    if (vite.exitCode === null) { vite.kill('SIGTERM'); await once(vite, 'exit'); }
  }
});
