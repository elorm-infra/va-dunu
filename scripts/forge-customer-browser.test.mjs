import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { startForgeRehearsal } from '../server/forge/rehearsal-http.mjs';

const require = createRequire(import.meta.url);
const mockEnv = { VA_DUNU_FORGE_REHEARSAL: 'true' };
test('Forge customer rehearsal is disconnected, accessible at phone widths and recovers a lost confirmation without a second order', { timeout: 60_000 }, async t => {
  for (const [width, scheme] of [[320, 'light'], [390, 'dark']]) {
    const runtime = await startForgeRehearsal({ env: mockEnv, customerPreview: true });
    t.after(runtime.close);
    const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
    const browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
      ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
      : { channel: 'chrome', headless: true });
    try {
      const page = await browser.newPage({viewport: { width, height: 740 }, colorScheme: scheme, hasTouch: true });
      if (width === 320) await page.addInitScript(() => { document.documentElement.style.fontSize = '125%'; });
      const origin = new URL(runtime.customerUrl).origin;
      const outside = [], confirmations = [];
      let failResponse = true;
      await page.route('**/*', async route => {
        const req = route.request(), url = new URL(req.url());
        if (url.origin !== origin) { outside.push(url.origin); return route.abort(); }
        if (url.pathname.endsWith('/v1/orders') && req.method() === 'POST') {
          const response = await route.fetch();
          confirmations.push({ code: response.status(), data: await response.json() });
          if (failResponse) {
            failResponse = false;
            return route.abort('connectionreset');
          }
          return route.fulfill({ response });
        }
        return route.continue();
      });
      const anonymous = await page.goto(runtime.customerUrl.split('#')[0]);
      assert.equal(anonymous.headers()['cache-control'], 'no-store');
      assert.match(anonymous.headers()['content-security-policy'], /frame-ancestors 'none'/);
      await page.getByRole('heading', { name: 'Rehearsal link required' }).waitFor();
      await page.goto(runtime.customerUrl);
      await page.getByRole('heading', { name: 'Choose a quantity' }).waitFor();
      assert.equal(new URL(page.url()).hash, '', 'the token fragment is removed before interaction');
      assert.equal(await page.getByRole('textbox').count(), 0);
      assert.equal(await page.locator('input').count(), 0);
      await page.getByRole('combobox', { name: 'Quantity', exact: true }).selectOption('2');
      await page.getByRole('button', { name: 'Get a sample quote' }).press('Enter');
      const review = page.getByRole('heading', { name: 'Review your sample quote' });
      await review.waitFor();
      assert(await review.evaluate(element => element === document.activeElement));
      assert.match(await page.locator('#quote-totals').innerText(), /\$258\.90/);
      const confirm = page.getByRole('button', { name: 'Place sample order' });
      const box = await confirm.boundingBox();
      assert(box && box.height >= 44);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      // Repeated Enter/click before the first response cannot create another send.
      await confirm.evaluate(button => { button.click(); button.click(); });
      await page.getByRole('status').filter({ hasText: 'The result could not be confirmed' }).waitFor();
      assert.equal(confirmations.length, 1);
      assert.equal(confirmations[0].code, 201);
      assert(await page.getByRole('button', { name: 'Change quantity' }).isHidden());
      await page.reload();
      await confirm.waitFor();
      assert(await page.getByRole('button', { name: 'Change quantity' }).isHidden());
      await confirm.press('Enter');
      const status = page.getByRole('heading', { name: 'Sample order status' });
      await status.waitFor();
      assert(await status.evaluate(element => element === document.activeElement));
      assert.deepEqual(confirmations.map(x => x.code), [201, 200]);
      const order = confirmations[0].data.order;
      assert.equal(confirmations[1].data.order.id, order.id);
      assert.equal(await page.locator('#order-state').innerText(), 'Waiting for simulated payment');
      const event = await fetch(runtime.url + '/events', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + runtime.tokens.operator, 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventId: 'sim_capture', orderId: order.id, type: 'capture',
          currency: order.amounts.currency, totalCents: order.amounts.totalCents }),
      });
      assert.equal(event.status, 200);
      await page.getByRole('button', { name: 'Refresh order status' }).press('Enter');
      await page.getByRole('status').filter({ hasText: 'Simulated payment recorded' }).waitFor();
      assert(await page.getByRole('button', { name: 'Cancel sample order' }).isHidden());
      assert.equal(await page.locator('#order-history li').count(), 2);
      await page.reload();
      await page.waitForFunction(() => document.getElementById('order-state').textContent === 'Simulated payment recorded');
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.deepEqual(outside, []);
    } finally { await browser.close(); }
  }
});
