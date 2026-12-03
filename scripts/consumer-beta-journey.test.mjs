import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);

// One journey through the built public web app, not a physical cooking or assistive-tech qualification.
test('invited web beta smoke: find, adapt, list, resume and finish one recipe', { timeout: 60000 }, async () => {
  const origin = new URL(process.env.VA_DUNU_BETA_TEST_ORIGIN || 'http://127.0.0.1:4181/');
  assert.equal(origin.protocol, 'http:');
  assert.equal(origin.hostname, '127.0.0.1');
  const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
  const browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
    ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
    : { channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
      reducedMotion: 'reduce', serviceWorkers: 'block',
    });
    page.setDefaultTimeout(8000);
    const writes = [];
    await page.route('**/*', route => {
      const req = route.request();
      const url = new URL(req.url());
      if (!['GET', 'HEAD'].includes(req.method())) writes.push(req.method() + ' ' + url.pathname);
      if (url.origin !== origin.origin) return route.abort();
      if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'Read-only beta test' } });
      return route.continue();
    });

    await page.goto(origin.href);
    await page.getByRole('button', { name: 'Toggle navigation menu' }).click();
    await page.getByRole('button', { name: 'Search Va Dunu' }).click();
    const palette = page.getByRole('dialog', { name: 'Va Dunu command palette' });
    const search = palette.getByRole('searchbox', { name: 'Search recipes and previews' });
    await search.fill('Light Soup');
    await palette.getByRole('button', { name: /Light Soup/ }).first().click();
    await page.getByRole('heading', { name: /Light Soup/ }).first().waitFor();
    assert.equal(new URL(page.url()).hash, '#/recipe/VD-023');

    const guests = page.getByRole('group', { name: 'Adjust guest count' });
    const before = Number((await guests.innerText()).match(/\d+/)?.[0]);
    await guests.getByRole('button', { name: 'More people' }).click();
    const after = Number((await guests.innerText()).match(/\d+/)?.[0]);
    assert.equal(after, before + 1);
    const swap = page.getByRole('button', { name: 'Can’t find prekese?', exact: true });
    await swap.focus();
    await page.keyboard.press('Enter');
    const guide = page.getByRole('dialog', { name: 'Prekese substitutions' });
    assert.match(await guide.innerText(), /Prekese powder/);
    await page.keyboard.press('Escape');
    await guide.waitFor({ state: 'hidden' });
    assert.equal(await swap.evaluate(el => document.activeElement === el), true);
    assert.equal(Number((await guests.innerText()).match(/\d+/)?.[0]), after);

    await page.getByRole('button', { name: 'Add ingredients to list', exact: true }).click();
    const bagButton = page.getByRole('button', { name: /Open preview bag and fresh list/ });
    await bagButton.click();
    const bag = page.getByRole('dialog', { name: 'Preview bag and fresh grocery list' });
    const freshTab = bag.getByRole('tab', { name: /^Fresh list/ });
    if (await freshTab.getAttribute('aria-selected') !== 'true') await freshTab.click();
    await bag.getByRole('button', { name: 'Build grocery list' }).click();
    const grocery = page.getByRole('dialog', { name: 'Grocery shopping list' });
    await grocery.getByRole('button', { name: 'Show text list' }).click();
    const list = await grocery.getByRole('textbox', { name: 'Grocery list text' }).inputValue();
    assert.match(list, /produce|groceries|ingredient|tomato/i);
    assert.doesNotMatch(await grocery.innerText(), /(?:cart (?:ready|prepared)|open checkout)/i);
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Cook step-by-step' }).click();
    const cook = page.getByRole('dialog');
    await cook.getByText('Ingredients checklist', { exact: true }).click();
    await cook.getByRole('checkbox').first().check();
    await cook.getByRole('button', { name: 'Next step' }).click();
    assert.match(await cook.locator('.cook-step-index').innerText(), /^Step 2 of /);
    await page.reload();
    await page.getByRole('button', { name: 'Resume saved cook' }).click();
    assert.match(await cook.locator('.cook-step-index').innerText(), /^Step 2 of /);
    await cook.getByText('Ingredients checklist', { exact: true }).click();
    assert.equal(await cook.getByRole('checkbox').first().isChecked(), true);
    const next = cook.getByRole('button', { name: 'Next step' });
    for (let attempt = 0; attempt < 30 && await next.isVisible(); attempt++) await next.click();
    await cook.getByRole('button', { name: 'Complete dish' }).click();
    await page.getByRole('status').filter({ hasText: 'Dish complete' }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Resume saved cook' }).count(), 0);
    assert.deepEqual(writes, []);
    console.log(JSON.stringify({
      proof: 'consumer-web-browser-smoke', viewport: '390x844', recipe: 'VD-023', externalWrites: 0,
      physicalDevice: false, realMeal: false,
    }));
  } finally {
    await browser.close();
  }
});
