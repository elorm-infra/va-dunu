import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';

const require = createRequire(import.meta.url);
const origin = 'http://127.0.0.1:4587';
const publicOrigin = 'https://theghanatable.com';

test('Public recipe sharing uses the phone share sheet or an accessible copy fallback', { timeout: 90000 }, async () => {
  const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4587', '--strictPort'], { stdio: 'ignore' });
  let browser;
  try {
    let ready = false;
    for (let i = 0; i < 40 && vite.exitCode === null; i++) {
      try { if ((await fetch(origin)).ok) { ready = true; break; } } catch { /* Preview starting. */ }
      await delay(250);
    }
    assert(ready && vite.exitCode === null);
    const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
    browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
      ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
      : { channel: 'chrome', headless: true });
    for (const [width, id, title, behavior] of [
      [390, 'VD-009', 'Party Jollof', 'native'],
      [390, 'VD-009', 'Party Jollof', 'cancel'],
      [390, 'VD-009', 'Party Jollof', 'native-error'],
      [1440, 'VD-023', 'Light Soup', 'clipboard'],
      [320, 'VD-023', 'Light Soup', 'manual'],
    ]) {
      const page = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      page.setDefaultTimeout(7000);
      await page.addInitScript(({ behavior, width }) => {
        if (width === 320) document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '20px'; });
        if (width === 390) localStorage.setItem('va-dunu-v2-theme', JSON.stringify('dark'));
        window.shareCalls = [];
        window.copyCalls = [];
        Object.defineProperty(navigator, 'share', {
          configurable: true,
          value: ['native', 'cancel', 'native-error'].includes(behavior)
            ? async data => {
              window.shareCalls.push(data);
              if (behavior === 'cancel') throw new DOMException('Cancelled', 'AbortError');
              if (behavior === 'native-error') throw new DOMException('Unavailable', 'NotAllowedError');
            }
            : undefined,
        });
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: { writeText: async text => {
            window.copyCalls.push(text);
            if (behavior === 'manual') throw new DOMException('Clipboard blocked', 'NotAllowedError');
          } },
        });
      }, { behavior, width });
      const unexpected = [];
      await page.route('**/*', route => {
        const req = route.request();
        const url = new URL(req.url());
        if (req.method() === 'GET' && ['fonts.googleapis.com', 'fonts.gstatic.com'].includes(url.hostname)) return route.abort();
        if (req.method() !== 'GET' || url.origin !== origin) {
          unexpected.push(req.method() + ' ' + url.origin);
          return route.abort();
        }
        if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'Local fixture' } });
        return route.continue();
      });

      await page.goto(origin + '/#/recipe/' + id);
      const recipe = page.locator('.recipe-reading');
      await recipe.getByRole('heading', { name: new RegExp(title), level: 1 }).waitFor();
      const canonical = publicOrigin + '/#/recipe/' + id;
      const button = recipe.getByRole('button', { name: 'Share recipe', exact: true });
      assert((await button.boundingBox()).height >= 44);
      if (width === 390) await button.click(); else await button.press('Enter');
      const input = recipe.getByRole('textbox', { name: 'Recipe link', exact: true });
      if (['native-error', 'manual'].includes(behavior)) {
        await input.waitFor();
        assert.equal(await input.inputValue(), canonical);
        assert.deepEqual(await input.evaluate(el => [document.activeElement === el, el.selectionStart, el.selectionEnd]), [true, 0, canonical.length]);
        if (behavior === 'manual') await recipe.getByRole('button', { name: 'Done', exact: true }).click();
        else await input.press('Escape');
        assert.equal(await input.count(), 0);
        assert(await button.evaluate(el => el === document.activeElement));
      } else if (behavior === 'clipboard') {
        await recipe.getByText('Recipe link copied.', { exact: true }).waitFor();
        assert(await button.evaluate(el => el === document.activeElement));
      } else {
        assert.equal(await input.count(), 0);
        assert.equal(await recipe.getByText('Recipe link copied.', { exact: true }).count(), 0);
      }
      const { shareCalls, copyCalls } = await page.evaluate(() => ({ shareCalls: window.shareCalls, copyCalls: window.copyCalls }));
      if (['native', 'cancel', 'native-error'].includes(behavior)) {
        assert.equal(shareCalls.length, 1);
        assert.equal(shareCalls[0].url, canonical);
        assert.match(shareCalls[0].title, new RegExp(title));
        assert.deepEqual(copyCalls, []);
      } else {
        assert.deepEqual(shareCalls, []);
        assert.deepEqual(copyCalls, [canonical]);
      }
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `no horizontal overflow at ${width}px: ${await page.evaluate(() => Array.from(document.querySelectorAll('body *')).filter(e => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).slice(0, 12).map(e => [e.tagName, e.className, e.getBoundingClientRect().right]))}`);
      assert.deepEqual(unexpected, []);
      await page.goto(origin + new URL(canonical).hash.replace(/^#/, '/#'));
      await recipe.getByRole('heading', { name: new RegExp(title), level: 1 }).waitFor();
      assert.equal(new URL(page.url()).hash, new URL(canonical).hash);
      await page.close();
    }
  } finally {
    await browser?.close();
    if (vite.exitCode === null) { vite.kill(); await once(vite, 'exit'); }
  }
});
