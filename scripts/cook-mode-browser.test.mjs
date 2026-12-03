// Isolated mobile-web browser qualification. Requires Playwright + Chromium
// supplied by the caller, and the built app served on an explicit loopback port.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';

test('390px guided cook: step first, keyboard modal, rescue, checklist, timer and completion', async () => {
  const origin = new URL(process.env.VA_DUNU_COOK_TEST_ORIGIN || 'http://127.0.0.1:4181/');
  assert.equal(origin.protocol, 'http:');
  assert.equal(origin.hostname, '127.0.0.1');
  const require = createRequire(import.meta.url);
  const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
  const browser = await chromium.launch({
    executablePath: process.env.VA_DUNU_CHROMIUM,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin.origin) return route.abort();
      if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'Not needed in this test' } });
      return route.continue();
    });
    await page.goto(origin.href);
    await page.getByRole('button', { name: 'Start cooking', exact: true }).click();
    const opener = page.getByRole('button', { name: 'Cook step-by-step', exact: true });
    await opener.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    const title = dialog.locator('.cook-step-title');
    const instruction = dialog.locator('.cook-step-text');
    const stepIndex = dialog.locator('.cook-step-index');
    const next = dialog.getByRole('button', { name: 'Next step', exact: true });
    const back = dialog.getByRole('button', { name: 'Back', exact: true });
    const rescue = dialog.getByRole('button', { name: 'Pot rescue', exact: true });
    const exit = dialog.getByRole('button', { name: 'Exit cook mode', exact: true });
    const ingredients = dialog.getByText('Ingredients checklist', { exact: true });
    const voice = dialog.getByText('Voice & hands-free controls', { exact: true });
    const focused = (locator) => locator.evaluate((element) => document.activeElement === element);
    const visibleAtLoad = await instruction.boundingBox();
    assert(visibleAtLoad?.y >= 0 && visibleAtLoad.y + visibleAtLoad.height <= 844);
    assert.equal(await focused(title), true);
    assert.equal(await stepIndex.innerText().then((value) => value.startsWith('Step 1 of ')), true);
    assert.equal(await back.isDisabled(), true);
    assert.equal(await ingredients.evaluate((element) => element.parentElement.open), false);
    assert.equal(await voice.evaluate((element) => element.parentElement.open), false);
    for (const control of [next, back, rescue, exit, ingredients, voice]) {
      const box = await control.boundingBox();
      assert(box && box.height >= 44 && box.width >= 44);
    }

    for (const shortcut of ['Control+k', 'Meta+k']) {
      await page.keyboard.press(shortcut);
      assert.equal(await page.locator('[aria-label="Va Dunu command palette"]').count(), 0, 'global palette does not open behind cook mode');
    }
    assert.equal(await focused(title), true);

    await next.focus();
    await page.keyboard.press('Tab');
    assert.equal(await focused(rescue), true, 'Tab wraps from last to first');
    await page.keyboard.press('Shift+Tab');
    assert.equal(await focused(next), true, 'Shift+Tab wraps from first to last');

    await rescue.click();
    const rescueHeading = dialog.getByRole('heading', { name: 'Pot rescue', exact: true });
    await rescueHeading.waitFor();
    assert.equal(await focused(rescueHeading), true);
    await page.keyboard.press('ArrowRight');
    assert.match(await stepIndex.innerText(), /^Step 1 of /, 'rescue does not advance the recipe');
    await dialog.getByRole('button', { name: 'Close rescue', exact: true }).click();
    assert.equal(await focused(rescue), true);

    await ingredients.click();
    const item = dialog.getByRole('checkbox').first();
    await item.check();
    await item.focus();
    await page.keyboard.press('ArrowRight');
    assert.match(await stepIndex.innerText(), /^Step 1 of /, 'field retains its own keyboard behavior');
    await next.click();
    assert.match(await stepIndex.innerText(), /^Step 2 of /);
    assert.equal(await focused(title), true);
    assert.equal(await item.isChecked(), true, 'checklist survives step navigation');
    await page.keyboard.press('ArrowLeft');
    assert.match(await stepIndex.innerText(), /^Step 1 of /);

    while (!(await dialog.getByRole('button', { name: 'Start timer', exact: true }).count())) {
      assert.equal(await next.count(), 1, 'fixture has at least one timer step');
      await next.click();
    }
    const countdown = dialog.getByLabel('Step countdown timer').locator('text');
    const originalTime = await countdown.textContent();
    assert.notEqual(originalTime, '0:00');
    const timer = dialog.getByRole('button', { name: 'Start timer', exact: true });
    const timerBox = await timer.boundingBox();
    const background = (control) => control.evaluate((element) => getComputedStyle(element).backgroundColor);
    assert(timerBox && timerBox.width >= 44 && timerBox.height >= 44);
    assert.notEqual(await background(timer), await background(next), 'timer and primary navigation use distinct fills');
    await timer.click();
    // Read the actual dialog text from the test runner; page-script polling can
    // itself be throttled in headless Chromium while the countdown still advances.
    const seconds = (value) => value.split(':').reduce((sum, part) => 60 * sum + Number(part), 0);
    let observed = originalTime;
    for (let attempt = 0; attempt < 35 && seconds(observed) >= seconds(originalTime); attempt++) {
      await delay(200);
      observed = await countdown.textContent();
    }
    assert(seconds(observed) > 0 && seconds(observed) < seconds(originalTime), 'visible countdown advances');
    await dialog.getByRole('button', { name: 'Pause timer', exact: true }).click();
    const paused = await countdown.textContent();
    await dialog.getByRole('button', { name: 'Resume timer', exact: true }).waitFor();
    await dialog.getByRole('button', { name: 'Reset step timer', exact: true }).click();
    assert.equal(await countdown.textContent(), originalTime);
    assert.notEqual(paused, originalTime);
    assert((await next.boundingBox()).y + (await next.boundingBox()).height <= 844, 'navigation stays in the thumb zone');

    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    assert.equal(await focused(opener), true);
    await page.keyboard.press('Enter');
    await dialog.waitFor();
    while (await next.count()) await next.click();
    await dialog.getByRole('button', { name: 'Complete dish', exact: true }).click();
    await dialog.waitFor({ state: 'hidden' });
    assert.equal(await focused(opener), true);
    assert.equal(await page.getByText('My cook log', { exact: true }).count(), 1, 'completion leaves the recipe and cook log available');
    console.log(JSON.stringify({ viewport: [390, 844], openingInstruction: visibleAtLoad }));
  } finally {
    await browser.close();
  }
});
