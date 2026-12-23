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
  const browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
    ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
    : { channel: 'chrome', headless: true });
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

test('cook step, checklist and one wall-clock timer recover after background and reload', { timeout: 60000 }, async () => {
  const origin = new URL(process.env.VA_DUNU_COOK_TEST_ORIGIN || 'http://127.0.0.1:4181/');
  assert.equal(origin.hostname, '127.0.0.1');
  assert.equal(origin.protocol, 'http:');
  const require = createRequire(import.meta.url);
  const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
  const browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
    ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
    : { channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true,
      hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block' });
    const writes = [];
    await page.route('**/*', (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (request.method() !== 'GET') writes.push(request.method() + ' ' + url.pathname);
      if (url.origin !== origin.origin) return route.abort();
      if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'Public preview' } });
      return route.continue();
    });
    // Change the tab's observed wall time without waiting real minutes or touching OS time.
    await page.addInitScript(() => {
      const originalNow = Date.now.bind(Date);
      Date.now = () => originalNow() + Number(sessionStorage.getItem('cook-test-clock-offset') || 0);
    });
    const shiftClock = (delta) => page.evaluate((ms) => {
      const key = 'cook-test-clock-offset';
      sessionStorage.setItem(key, String(Number(sessionStorage.getItem(key) || 0) + ms));
      document.dispatchEvent(new Event('visibilitychange'));
    }, delta);
    await page.goto(origin.href + '#/recipe/VD-009');
    await page.getByRole('button', { name: 'Cook step-by-step', exact: true }).click();
    const dialog = page.getByRole('dialog');
    const checklist = dialog.getByText('Ingredients checklist', { exact: true });
    await checklist.click();
    await dialog.getByRole('checkbox').first().check();
    const next = dialog.getByRole('button', { name: 'Next step', exact: true });
    const timer = dialog.getByRole('button', { name: 'Start timer', exact: true });
    while (!(await timer.count())) {
      assert.equal(await next.count(), 1, 'the test recipe has a timed step');
      await next.click();
    }
    const stepOnTimer = await dialog.locator('.cook-step-index').innerText();
    const countdown = dialog.getByLabel('Step countdown timer').locator('text');
    const initial = await countdown.textContent();
    assert.match(await dialog.getByRole('timer').ariaSnapshot(),
      /timer "Step countdown timer: 15 minutes remaining"/);

    const seconds = (value) => value.split(':').reduce((sum, part) => 60 * sum + Number(part), 0);
    await timer.click();
    await dialog.getByRole('button', { name: 'Pause timer' }).waitFor();
    const storedTimers = () => page.evaluate(() => JSON.parse(localStorage.getItem('va-dunu-web-cook-timers-v1') || '[]'));
    assert.equal((await storedTimers()).length, 1);
    await dialog.getByRole('button', { name: 'Exit cook mode' }).click();
    const dock = page.getByLabel('Active kitchen timers');
    await dock.waitFor();
    assert.equal(await dock.locator('.timer-card').count(), 1);
    await shiftClock(2 * 60 * 1000);
    await page.reload();
    const resume = page.getByRole('button', { name: 'Resume saved cook' });
    await resume.click();
    assert.equal(await dialog.locator('.cook-step-index').innerText(), stepOnTimer);
    assert(seconds(await countdown.textContent()) <= seconds(initial) - 119);
    const restoredName = await dialog.getByRole('timer').getAttribute('aria-label');
    assert.notEqual(restoredName, 'Step countdown timer: 15 minutes remaining');
    assert.match(restoredName, /^Step countdown timer: [0-9].+ remaining$/);
    await checklist.click();
    assert.equal(await dialog.getByRole('checkbox').first().isChecked(), true);

    await dialog.getByRole('button', { name: 'Pause timer' }).click();
    const paused = await countdown.textContent();
    await shiftClock(2 * 60 * 1000);
    await page.reload();
    await resume.click();
    assert.equal(await countdown.textContent(), paused);
    await dialog.getByRole('button', { name: 'Resume timer' }).click();
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const finishCue = dialog.getByRole('status').filter({ hasText: 'Check the food before moving on.' });
    assert.equal(await finishCue.count(), 0);
    await shiftClock(24 * 60 * 60 * 1000);
    await finishCue.waitFor();
    const completion = finishCue.locator('.cook-timer-finish');
    assert.equal(await completion.evaluate(el => getComputedStyle(el).animationName), 'cookTimerFinishArrival');
    const finishBox = await completion.boundingBox();
    assert(finishBox.y >= 0 && finishBox.y + finishBox.height <= 844);
    assert.equal(await dialog.getByRole('timer').getAttribute('aria-live'), 'off');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(await completion.evaluate(el => getComputedStyle(el).animationName), 'none');
    await page.reload();
    await resume.click();
    assert.equal(seconds(await countdown.textContent()), 0);
    assert.equal((await storedTimers()).filter(t => t.completed).length, 1);
    while (await next.count()) await next.click();
    await dialog.getByRole('button', { name: 'Complete dish' }).click();
    await page.getByRole('status').filter({ hasText: 'Dish complete' }).waitFor();
    assert.equal(await resume.count(), 0);
    assert.equal((await storedTimers()).length, 0);
    assert.deepEqual(writes, [], 'progress and timer actions stay local');
    await page.reload();
    assert.equal(await resume.count(), 0);
  } finally {
    await browser.close();
  }
});

test('kitchen timer is glanceable and announces completion without ticking announcements', { timeout: 60000 }, async () => {
  const origin = new URL(process.env.VA_DUNU_COOK_TEST_ORIGIN || 'http://127.0.0.1:4181/');
  assert.equal(origin.protocol, 'http:');
  assert.equal(origin.hostname, '127.0.0.1');
  const require = createRequire(import.meta.url);
  const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
  const browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
    ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
    : { channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 640 }, isMobile: true,
      hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block' });
    await page.route('**/*', (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== origin.origin || request.method() !== 'GET') return route.abort();
      if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'Public preview' } });
      return route.continue();
    });
    await page.addInitScript(() => {
      const originalNow = Date.now.bind(Date);
      Date.now = () => originalNow() + Number(sessionStorage.getItem('dock-clock') || 0);
    });
    const shiftClock = (delta) => page.evaluate((ms) => {
      sessionStorage.setItem('dock-clock', String(Number(sessionStorage.getItem('dock-clock') || 0) + ms));
      document.dispatchEvent(new Event('visibilitychange'));
    }, delta);
    const secs = (value) => value.split(':').reduce((sum, part) => 60 * sum + Number(part), 0);
    await page.goto(origin.href + '#/recipe/VD-009');
    await page.getByRole('button', { name: 'Cook step-by-step', exact: true }).click();
    const cook = page.getByRole('dialog');
    const start = cook.getByRole('button', { name: 'Start timer', exact: true });
    while (!(await start.count())) await cook.getByRole('button', { name: 'Next step', exact: true }).click();
    await start.click();
    await cook.getByRole('button', { name: 'Exit cook mode' }).click();
    const dock = page.getByLabel('Active kitchen timers');
    const card = dock.locator('.timer-card');
    const count = card.getByRole('timer');
    await card.getByText('Running', { exact: true }).waitFor();
    assert.equal(await count.getAttribute('aria-live'), 'off');
    assert.match(await count.ariaSnapshot(),/timer "[^"]+: [0-9][^"]+ remaining"/);

    assert.ok(await count.evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 28));
    assert.equal((await card.getByRole('status').textContent()).trim(), '');
    for (const control of await card.getByRole('button').all()) {
      const size = await control.boundingBox();
      assert.ok(size.width >= 44 && size.height >= 44, 'controls are thumb-sized');
    }
    let before = secs(await count.textContent());
    await shiftClock(15_000);
    await page.waitForFunction((previous) => {
      const text = document.querySelector('.timer-card [role="timer"]')?.textContent;
      return text?.split(':').reduce((sum, part) => 60 * sum + Number(part), 0) <= previous - 14;
    }, before);
    await card.getByRole('button', { name: 'Pause timer' }).click();
    await card.getByText('Paused', { exact: true }).waitFor();
    before = await count.textContent();
    const pausedName = await count.getAttribute('aria-label');
    await shiftClock(30_000);
    assert.equal(await count.textContent(), before);
    assert.equal(await count.getAttribute('aria-label'), pausedName);
    await card.getByRole('button', { name: 'Resume timer' }).click();
    await card.getByText('Running', { exact: true }).waitFor();
    await shiftClock(24 * 60 * 60 * 1000);
    await card.getByText('Done', { exact: true }).waitFor();
    await card.getByRole('status').filter({ hasText: 'Check the food before moving on.' }).waitFor();
    assert.equal(secs(await count.textContent()), 0);
    assert.equal(await card.evaluate(el => getComputedStyle(el).animationName), 'none', 'honor reduced motion');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    assert.equal(await card.evaluate(el => getComputedStyle(el).animationName), 'kitchen-timer-arrival');
    await card.getByRole('button', { name: 'Reset timer' }).click();
    await card.getByText('Paused', { exact: true }).waitFor();
    assert.ok(secs(await count.textContent()) > 0);
    assert.equal((await card.getByRole('status').textContent()).trim(), '');
    const firstLabel = await card.getAttribute('aria-label');
    await page.getByRole('button', { name: 'Resume saved cook' }).click();
    await cook.getByRole('button', { name: 'Next step', exact: true }).click();
    while (!(await start.count())) await cook.getByRole('button', { name: 'Next step', exact: true }).click();
    await start.click();
    await cook.getByRole('button', { name: 'Exit cook mode' }).click();
    const cards = dock.getByRole('group');
    assert.equal(await cards.count(), 2);
    const dockSize = await dock.evaluate(el => ({ actual: el.clientHeight, content: el.scrollHeight, viewport: innerHeight }));
    assert.ok(dockSize.actual <= dockSize.viewport * 0.39, 'timer dock leaves most of the phone visible');
    assert.ok(dockSize.content > dockSize.actual, 'multiple timers can scroll');
    const second = cards.nth(1);
    assert.notEqual(await second.getAttribute('aria-label'), firstLabel);
    await second.getByRole('button', { name: 'Dismiss timer' }).click();
    assert.equal(await cards.count(), 1);
    await dock.getByRole('group', { name: firstLabel, exact: true }).getByRole('button', { name: 'Dismiss timer' }).click();
    await dock.waitFor({ state: 'hidden' });
  } finally {
    await browser.close();
  }
});

test('cook mode exposes always-mounted polite status live regions for voice, sensory dial, and timer reset', { timeout: 60000 }, async () => {
  const origin = new URL(process.env.VA_DUNU_COOK_TEST_ORIGIN || 'http://127.0.0.1:4181/');
  assert.equal(origin.protocol, 'http:');
  assert.equal(origin.hostname, '127.0.0.1');
  const require = createRequire(import.meta.url);
  const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
  const browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
    ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
    : { channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    await page.route('**/*', (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== origin.origin || request.method() !== 'GET') return route.abort();
      if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'Public preview' } });
      return route.continue();
    });

    await page.goto(origin.href + '#/recipe/VD-009');
    await page.getByRole('button', { name: 'Cook step-by-step', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();

    // Expand voice controls and verify always-mounted status live region before clicks.
    await dialog.getByText('Voice & hands-free controls', { exact: true }).click();
    const voiceStatus = dialog.locator('.voice-copilot-bar [role="status"][aria-live="polite"][aria-atomic="true"]');
    assert.equal(await voiceStatus.count(), 1, 'voice log status region is mounted before clicks');
    assert.match(await voiceStatus.innerText(), /Voice guide ready/);

    const voiceStatusHandle = await voiceStatus.elementHandle();
    await dialog.locator('.voice-trigger-btn', { hasText: 'Start timer' }).click();
    assert.match(await voiceStatus.innerText(), /Heard "Start timer"/);
    assert.equal(
      await voiceStatus.evaluate((node, original) => node === original, voiceStatusHandle),
      true,
      'voice status container stays mounted on update'
    );

    await dialog.locator('.voice-trigger-btn', { hasText: 'Read ingredients' }).click();
    assert.match(await voiceStatus.innerText(), /Heard "Read ingredients" -> Read scaled quantities/);
    const firstInnerSpan = await voiceStatus.locator('span').elementHandle();
    await dialog.locator('.voice-trigger-btn', { hasText: 'Read ingredients' }).click();
    assert.match(await voiceStatus.innerText(), /Heard "Read ingredients" -> Read scaled quantities/);
    assert.equal(
      await voiceStatus.locator('span').evaluate((node, previous) => node !== previous, firstInnerSpan),
      true,
      'repeated identical voice command replaces inner span to re-announce'
    );

    // Navigate to Step 2 of 5 on VD-009 (sensory calibration + step timer).
    await dialog.getByRole('button', { name: 'Next step', exact: true }).click();
    assert.equal(await dialog.locator('.cook-step-index').innerText(), 'Step 2 of 5');

    const sensoryLiveRegions = dialog.locator('.sensory-dial-panel [role="status"][aria-live="polite"][aria-atomic="true"]');
    assert.equal(await sensoryLiveRegions.count(), 1, 'sensory dial has one always-mounted status region');
    assert.equal((await sensoryLiveRegions.textContent()).trim(), '', 'sensory status region starts empty');
    const sensoryStatusHandle = await sensoryLiveRegions.elementHandle();

    await dialog.getByRole('button', { name: 'Pale watery orange', exact: true }).click();
    assert.equal(await sensoryLiveRegions.count(), 1, 'clicking swatch does not insert a new live region');
    assert.equal(
      await sensoryLiveRegions.evaluate((node, original) => node === original, sensoryStatusHandle),
      true,
      'clicking swatch populates the existing sensory live region node'
    );
    assert.match(await sensoryLiveRegions.innerText(), /Too raw \(keep reducing\):/);

    // Advance to a timed step and verify step timer reset updates the dedicated sr-only polite status region
    // while the countdown <svg role="timer"> keeps aria-live="off".
    const next = dialog.getByRole('button', { name: 'Next step', exact: true });
    const startTimer = dialog.getByRole('button', { name: 'Start timer', exact: true });
    while (!(await startTimer.count())) {
      assert.equal(await next.count(), 1, 'VD-009 has a timed step');
      await next.click();
    }
    const timerResetStatus = dialog.locator('.cook-ring-card .sr-only[role="status"][aria-live="polite"][aria-atomic="true"]');
    assert.equal(await timerResetStatus.count(), 1, 'step timer reset status region is mounted before reset');
    assert.equal((await timerResetStatus.textContent()).trim(), '');
    assert.equal(await dialog.getByRole('timer').getAttribute('aria-live'), 'off');

    await startTimer.click();
    await dialog.getByRole('button', { name: 'Pause timer', exact: true }).waitFor();
    await dialog.getByRole('button', { name: 'Reset step timer', exact: true }).click();
    assert.equal((await timerResetStatus.textContent()).trim(), 'Step timer reset.');
    assert.equal(await dialog.getByRole('timer').getAttribute('aria-live'), 'off');
  } finally {
    await browser.close();
  }
});
