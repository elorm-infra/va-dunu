import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withExternalOriginBrowser } from './lib/browser-test-harness.mjs';

// One journey through the built public web app, not a physical cooking or assistive-tech qualification.
test('invited web beta smoke: find, adapt, list, resume and finish one recipe', { timeout: 60000 }, () =>
  withExternalOriginBrowser({ originEnv: 'VA_DUNU_BETA_TEST_ORIGIN' }, async ({ browser, origin, isolate }) => {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
      reducedMotion: 'reduce', serviceWorkers: 'block',
    });
    page.setDefaultTimeout(8000);
    const writes = await isolate(page, { allowedMethods: ['GET', 'HEAD'], apiError: 'Read-only beta test' });

    await page.goto(origin.href);
    await page.getByRole('button', { name: 'Search Va Dunu' }).click();
    const palette = page.getByRole('dialog', { name: 'Va Dunu command palette' });
    const search = palette.getByRole('combobox', { name: 'Search Va Dunu' });
    await search.fill('Light Soup');
    await palette.getByRole('option', { name: /Light Soup/ }).first().click();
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

    const addAndView = page.getByRole('button', { name: 'Add to Fresh list', exact: true });
    await addAndView.press('Enter');
    const viewFreshToast = page.getByRole('button', { name: 'View Fresh list', exact: true });
    await viewFreshToast.waitFor();
    await viewFreshToast.click();
    const bag = page.getByRole('dialog', { name: 'Preview bag and fresh grocery list' });
    await bag.waitFor();
    const freshTab = bag.getByRole('tab', { name: /^Fresh list/ });
    assert.equal(await freshTab.getAttribute('aria-selected'), 'true');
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
  }));
