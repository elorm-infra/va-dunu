// Isolated mobile-web browser qualification. Requires Playwright + Chromium
// supplied by the caller, and the built app served on an explicit loopback port.
import assert from 'node:assert/strict';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { withExternalOriginBrowser } from './lib/browser-test-harness.mjs';

test('390px guided cook: step first, keyboard modal, rescue, checklist, timer and completion', () =>
  withExternalOriginBrowser({ originEnv: 'VA_DUNU_COOK_TEST_ORIGIN' }, async ({ browser, origin, isolate }) => {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    await isolate(page, { apiError: 'Not needed in this test' });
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
    assert.deepEqual(await countdown.evaluate(el => {
      const style = getComputedStyle(el);
      return [parseFloat(style.fontSize) / parseFloat(getComputedStyle(document.documentElement).fontSize),
        style.fontVariantNumeric, el.getBBox().width < 90];
    }), [22 / 16, 'tabular-nums', true], 'compact timer typography fits inside the ring');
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
    assert.equal(await page.getByText('Kitchen journal', { exact: true }).count(), 1, 'completion leaves the recipe and Kitchen journal available');
    console.log(JSON.stringify({ viewport: [390, 844], openingInstruction: visibleAtLoad }));
  }));

test('cook step, checklist and one wall-clock timer recover after background and reload', { timeout: 60000 }, () =>
  withExternalOriginBrowser({ originEnv: 'VA_DUNU_COOK_TEST_ORIGIN' }, async ({ browser, origin, isolate }) => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true,
      hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block' });
    const writes = await isolate(page, { apiError: 'Public preview' });
    // Change the tab's observed wall time without waiting real minutes or touching OS time.
    await page.addInitScript(() => {
      const originalNow = Date.now.bind(Date);
      Date.now = () => originalNow() + Number(sessionStorage.getItem('cook-test-clock-offset') || 0);
    });
    const shiftClock = (delta, wakeEvent = 'visibilitychange') => page.evaluate(({ ms, eventName }) => {
      const key = 'cook-test-clock-offset';
      sessionStorage.setItem(key, String(Number(sessionStorage.getItem(key) || 0) + ms));
      if (eventName === 'visibilitychange') {
        document.dispatchEvent(new Event('visibilitychange'));
      } else {
        window.dispatchEvent(new Event(eventName));
      }
    }, { ms: delta, eventName: wakeEvent });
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

    for (const wakeEvent of ['pageshow', 'focus']) {
      const beforeWake = seconds(await countdown.textContent());
      await shiftClock(15_000, wakeEvent);
      await page.waitForFunction((previous) => {
        const text = document.querySelector('dialog[open] [role="timer"] text')?.textContent;
        return text?.split(':').reduce((sum, part) => 60 * sum + Number(part), 0) <= previous - 14;
      }, beforeWake);
    }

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
  }));

test('kitchen timer is glanceable and announces completion without ticking announcements', { timeout: 60000 }, () =>
  withExternalOriginBrowser({ originEnv: 'VA_DUNU_COOK_TEST_ORIGIN' }, async ({ browser, origin, isolate }) => {
    const page = await browser.newPage({ viewport: { width: 320, height: 640 }, isMobile: true,
      hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block' });
    await isolate(page, { apiError: 'Public preview' });
    await page.addInitScript(() => {
      const originalNow = Date.now.bind(Date);
      Date.now = () => originalNow() + Number(sessionStorage.getItem('dock-clock') || 0);
    });
    const shiftClock = (delta, wakeEvent = 'visibilitychange') => page.evaluate(({ ms, eventName }) => {
      sessionStorage.setItem('dock-clock', String(Number(sessionStorage.getItem('dock-clock') || 0) + ms));
      if (eventName === 'visibilitychange') {
        document.dispatchEvent(new Event('visibilitychange'));
      } else {
        window.dispatchEvent(new Event(eventName));
      }
    }, { ms: delta, eventName: wakeEvent });
    const secs = (value) => value.split(':').reduce((sum, part) => 60 * sum + Number(part), 0);
    await page.goto(origin.href + '#/recipe/VD-009');
    await page.getByRole('button', { name: 'Cook step-by-step', exact: true }).click();
    const cook = page.getByRole('dialog');
    const start = cook.getByRole('button', { name: 'Start timer', exact: true });
    while (!(await start.count())) await cook.getByRole('button', { name: 'Next step', exact: true }).click();
    await start.click();
    await cook.getByRole('button', { name: 'Exit cook mode' }).click();
    const dock = page.getByLabel('Active kitchen timers');
    const pill = dock.locator('.timer-dock-pill');
    await pill.waitFor();
    const collapsedBox = await dock.boundingBox();
    assert.ok(collapsedBox && collapsedBox.height <= 56, 'mobile timer dock defaults to a compact single-line pill');
    const pillLabel = (await pill.locator('.timer-dock-pill-label').textContent())?.trim();
    assert.ok(pillLabel, 'collapsed mobile pill displays primary timer label');
    await pill.getByRole('button', { name: `Pause ${pillLabel} timer`, exact: true }).waitFor();
    await dock.getByRole('button', { name: 'Expand kitchen timers', exact: true }).click();
    const activeAfterExpand = await page.evaluate(() => ({
      tagName: document.activeElement?.tagName ?? null,
      ariaLabel: document.activeElement?.getAttribute('aria-label') ?? null,
    }));
    assert.notEqual(activeAfterExpand.tagName, 'BODY', 'expanding mobile timer dock must not drop focus to BODY');
    assert.equal(activeAfterExpand.ariaLabel, 'Collapse kitchen timers');
    await dock.getByRole('button', { name: 'Collapse kitchen timers', exact: true }).click();
    const activeAfterCollapse = await page.evaluate(() => ({
      tagName: document.activeElement?.tagName ?? null,
      ariaLabel: document.activeElement?.getAttribute('aria-label') ?? null,
    }));
    assert.notEqual(activeAfterCollapse.tagName, 'BODY', 'collapsing mobile timer dock must not drop focus to BODY');
    assert.equal(activeAfterCollapse.ariaLabel, 'Expand kitchen timers');
    await dock.getByRole('button', { name: 'Expand kitchen timers', exact: true }).click();
    const card = dock.locator('.timer-card');
    const count = card.getByRole('timer');
    await card.getByText('Running', { exact: true }).waitFor();
    const firstLabel = await card.getAttribute('aria-label');
    assert.equal(firstLabel, pillLabel);
    assert.equal(await count.getAttribute('aria-live'), 'off');
    assert.match(await count.ariaSnapshot(),/timer "[^"]+: [0-9][^"]+ remaining"/);

    assert.ok(await count.evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 28));
    assert.equal(await count.evaluate(el => getComputedStyle(el).fontVariantNumeric), 'tabular-nums');
    assert.equal(await count.evaluate(el => el.classList.contains('timer-type')), true);
    const politeStatus = page.locator('[data-live-status="polite"][role="status"][aria-live="polite"][aria-atomic="true"]');
    assert.equal(await card.getByRole('status').count(), 0, 'timer card omits duplicate role="status"');
    assert.equal((await card.locator('.kitchen-timer-finish').textContent()).trim(), '');
    assert.doesNotMatch((await politeStatus.textContent()) ?? '', /Check the food before moving on\./);
    for (const control of await card.getByRole('button').all()) {
      const size = await control.boundingBox();
      assert.ok(size.width >= 44 && size.height >= 44, 'controls are thumb-sized');
    }
    for (const wakeEvent of ['visibilitychange', 'pageshow', 'focus']) {
      const before = secs(await count.textContent());
      await shiftClock(15_000, wakeEvent);
      await page.waitForFunction((previous) => {
        const text = document.querySelector('.timer-card [role="timer"]')?.textContent;
        return text?.split(':').reduce((sum, part) => 60 * sum + Number(part), 0) <= previous - 14;
      }, before);
    }
    await card.getByRole('button', { name: `Pause ${firstLabel} timer`, exact: true }).click();
    await card.getByText('Paused', { exact: true }).waitFor();
    const pausedBefore = await count.textContent();
    const pausedName = await count.getAttribute('aria-label');
    await shiftClock(30_000);
    assert.equal(await count.textContent(), pausedBefore);
    assert.equal(await count.getAttribute('aria-label'), pausedName);
    await card.getByRole('button', { name: `Resume ${firstLabel} timer`, exact: true }).click();
    await card.getByText('Running', { exact: true }).waitFor();
    await shiftClock(24 * 60 * 60 * 1000);
    await card.getByText('Done', { exact: true }).waitFor();
    await card.locator('.kitchen-timer-finish').filter({ hasText: 'Check the food before moving on.' }).waitFor();
    await politeStatus.filter({ hasText: `${firstLabel} is done. Check the food before moving on.` }).waitFor();
    assert.equal(secs(await count.textContent()), 0);
    assert.equal(await card.evaluate(el => getComputedStyle(el).animationName), 'none', 'honor reduced motion');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    assert.equal(await card.evaluate(el => getComputedStyle(el).animationName), 'kitchen-timer-arrival');
    await card.getByRole('button', { name: `Reset ${firstLabel} timer`, exact: true }).click();
    await card.getByText('Paused', { exact: true }).waitFor();
    assert.ok(secs(await count.textContent()) > 0);
    assert.equal((await card.locator('.kitchen-timer-finish').textContent()).trim(), '');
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
    const secondLabel = await second.getAttribute('aria-label');
    assert.notEqual(secondLabel, firstLabel);
    await second.getByRole('button', { name: `Dismiss ${secondLabel} timer`, exact: true }).click();
    assert.equal(await cards.count(), 1);
    await dock.getByRole('group', { name: firstLabel, exact: true }).getByRole('button', { name: `Dismiss ${firstLabel} timer`, exact: true }).click();
    await dock.waitFor({ state: 'hidden' });
  }));

test('cook mode hardens wake lock recovery, speech recognition errors, TTS mic pause/resume, and voice disclosure scroll', { timeout: 60000 }, () =>
  withExternalOriginBrowser({ originEnv: 'VA_DUNU_COOK_TEST_ORIGIN' }, async ({ browser, origin }) => {

  const installCookMocks = async (page) => {
    await page.addInitScript(() => {
      // 1. Mock Screen Wake Lock API with controllable release events
      const wakeState = { requests: 0, sentinels: [] };
      window.__wakeMock = {
        get requests() { return wakeState.requests; },
        releaseLatest() {
          const latest = wakeState.sentinels[wakeState.sentinels.length - 1];
          if (!latest || latest.released) return;
          latest.released = true;
          for (const fn of [...latest._listeners]) fn();
        },
      };
      Object.defineProperty(navigator, 'wakeLock', {
        configurable: true,
        value: {
          async request(type) {
            if (type !== 'screen') throw new Error('Unsupported wake lock type');
            wakeState.requests += 1;
            const sentinel = {
              released: false,
              _listeners: [],
              addEventListener(eventName, fn) {
                if (eventName === 'release') this._listeners.push(fn);
              },
              removeEventListener(eventName, fn) {
                if (eventName === 'release') {
                  this._listeners = this._listeners.filter((cb) => cb !== fn);
                }
              },
              async release() {
                if (this.released) return;
                this.released = true;
                for (const fn of [...this._listeners]) fn();
              },
            };
            wakeState.sentinels.push(sentinel);
            return sentinel;
          },
        },
      });

      // 2. Mock SpeechRecognition with controllable errors and lifecycle counters
      const speechRecState = { starts: 0, stops: 0, active: false, latest: null };
      window.__speechRecMock = {
        get starts() { return speechRecState.starts; },
        get stops() { return speechRecState.stops; },
        get active() { return speechRecState.active; },
        triggerResult(transcript) {
          const rec = speechRecState.latest;
          if (!rec) return;
          rec.onresult?.({ results: [[{ transcript }]] });
        },
        triggerError(code, alsoEnd = true) {
          const rec = speechRecState.latest;
          if (!rec) return;
          rec.onerror?.({ error: code });
          if (alsoEnd) {
            speechRecState.active = false;
            rec.onend?.();
          }
        },
      };
      window.SpeechRecognition = class MockSpeechRecognition {
        constructor() {
          this.continuous = false;
          this.interimResults = false;
          this.lang = 'en-US';
          this.onresult = null;
          this.onerror = null;
          this.onend = null;
          speechRecState.latest = this;
        }
        start() {
          speechRecState.starts += 1;
          speechRecState.active = true;
        }
        stop() {
          speechRecState.stops += 1;
          speechRecState.active = false;
          this.onend?.();
        }
      };

      // 3. Controllable speechSynthesis mock so TTS stays active until finished by test
      let pendingUtterance = null;
      window.__ttsMock = {
        get active() { return Boolean(pendingUtterance); },
        finish() {
          const u = pendingUtterance;
          pendingUtterance = null;
          u?.onend?.();
        },
      };
      Object.defineProperty(window, 'speechSynthesis', {
        configurable: true,
        value: {
          cancel() {
            pendingUtterance = null;
          },
          getVoices() {
            return [{ name: 'Mock Voice', lang: 'en-GB', voiceURI: 'mock-voice' }];
          },
          addEventListener() {},
          removeEventListener() {},
          speak(utterance) {
            pendingUtterance = utterance;
          },
        },
      });
      window.SpeechSynthesisUtterance = class MockUtterance {
        constructor(text) {
          this.text = text;
          this.onend = null;
          this.onerror = null;
        }
      };
    });
  };

  const checkVoiceDisclosureAboveFooter = async (page, label) => {
    const dialog = page.getByRole('dialog');
    const summary = dialog.getByText('Voice & hands-free controls', { exact: true });
    await summary.click();
    await delay(120);

    const footerBox = await dialog.locator('.cook-step-footer').boundingBox();
    const scrollBox = await dialog.locator('.cook-step-scroll').boundingBox();
    assert.ok(footerBox && scrollBox, `${label}: footer and scroll container have bounding boxes`);

    const controls = [
      dialog.getByRole('button', { name: /Hands-free mic|Listening hands-free/ }),
      dialog.getByRole('button', { name: /Read steps aloud|Auto-read on/ }),
      ...['Next step', 'Start timer', 'Read ingredients', 'Pot rescue', 'Repeat'].map((phrase) =>
        dialog.getByRole('button', { name: `“${phrase}”`, exact: true })
      ),
    ];

    for (const control of controls) {
      const box = await control.boundingBox();
      assert.ok(box, `${label}: voice control is visible`);
      assert.ok(box.width >= 44 && box.height >= 44, `${label}: voice control meets 44x44 touch target`);
      assert.ok(
        box.y >= scrollBox.y - 1 && box.y + box.height <= footerBox.y + 1,
        `${label}: voice control (${box.y}..${box.y + box.height}) fits above footer (${footerBox.y})`
      );
    }
  };

    // --- Mobile 390x844 verification (wake lock, speech errors, TTS pause/resume, disclosure scroll) ---
    const mobilePage = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    await installCookMocks(mobilePage);
    await mobilePage.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin.origin) return route.abort();
      if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'Offline' } });
      return route.continue();
    });

    await mobilePage.goto(origin.href + '#/recipe/VD-009');
    await mobilePage.getByRole('button', { name: 'Cook step-by-step', exact: true }).click();
    const dialog = mobilePage.getByRole('dialog');
    await dialog.waitFor();

    // Wake lock: active on open -> clears on sentinel release -> restores on visibilitychange(visible)
    const headerDetail = dialog.locator('.cook-header-detail');
    await headerDetail.filter({ hasText: 'Screen awake' }).waitFor();
    await mobilePage.evaluate(() => window.__wakeMock.releaseLatest());
    await mobilePage.waitForFunction(() => !document.querySelector('.cook-header-detail')?.textContent?.includes('Screen awake'));
    await mobilePage.evaluate(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await headerDetail.filter({ hasText: 'Screen awake' }).waitFor();
    assert.ok((await mobilePage.evaluate(() => window.__wakeMock.requests)) >= 2, 'wake lock re-acquired on visibilitychange');

    // Voice disclosure scrolls cleanly above footer on 390x844 mobile
    await checkVoiceDisclosureAboveFooter(mobilePage, 'mobile 390x844');

    // SpeechRecognition error mapping: distinct messages for not-allowed, no-speech, network
    const micBtn = dialog.getByRole('button', { name: /Hands-free mic|Listening hands-free/ });
    const voiceLog = dialog.locator('.voice-copilot-bar [data-voice-log]').first();
    const politeStatus = dialog.locator('[data-live-status="polite"][role="status"][aria-live="polite"][aria-atomic="true"]');
    const assertiveStatus = dialog.locator('[data-live-status="assertive"][role="alert"][aria-live="assertive"][aria-atomic="true"]');
    assert.equal(await dialog.locator('.voice-copilot-bar [role="status"]').count(), 0, 'visual voice log does not duplicate role="status"');
    assert.equal(await politeStatus.count(), 1, 'dialog mounts one polite live region');
    assert.equal(await assertiveStatus.count(), 1, 'dialog mounts one assertive live region');

    await micBtn.click();
    await politeStatus.filter({ hasText: /Listening hands-free/i }).waitFor();
    await voiceLog.filter({ hasText: /Listening hands-free/i }).waitFor();
    await mobilePage.evaluate(() => window.__speechRecMock.triggerError('not-allowed'));
    await assertiveStatus.filter({ hasText: /permission/i }).waitFor();
    await voiceLog.filter({ hasText: /permission/i }).waitFor();
    const notAllowedMsg = (await voiceLog.innerText()).trim();
    assert.doesNotMatch(notAllowedMsg, /Mic permission skipped/i);
    assert.match(notAllowedMsg, /permission/i);

    await micBtn.click();
    await politeStatus.filter({ hasText: /Listening hands-free/i }).waitFor();
    await voiceLog.filter({ hasText: /Listening hands-free/i }).waitFor();
    await mobilePage.evaluate(() => window.__speechRecMock.triggerError('network'));
    await assertiveStatus.filter({ hasText: /network/i }).waitFor();
    await voiceLog.filter({ hasText: /network/i }).waitFor();
    const networkMsg = (await voiceLog.innerText()).trim();
    assert.doesNotMatch(networkMsg, /Mic permission skipped/i);
    assert.match(networkMsg, /network/i);

    await micBtn.click();
    await politeStatus.filter({ hasText: /Listening hands-free/i }).waitFor();
    await voiceLog.filter({ hasText: /Listening hands-free/i }).waitFor();
    await mobilePage.evaluate(() => window.__speechRecMock.triggerError('no-speech', false));
    await politeStatus.filter({ hasText: /No speech/i }).waitFor();
    await voiceLog.filter({ hasText: /No speech/i }).waitFor();
    const noSpeechMsg = (await voiceLog.innerText()).trim();
    assert.doesNotMatch(noSpeechMsg, /Mic permission skipped/i);
    assert.match(noSpeechMsg, /No speech/i);
    assert.equal(new Set([notAllowedMsg, networkMsg, noSpeechMsg]).size, 3, 'each error code displays a distinct message');

    // TTS pauses active SpeechRecognition and resumes after onEnd
    const startsBeforeTts = await mobilePage.evaluate(() => window.__speechRecMock.starts);
    const stopsBeforeTts = await mobilePage.evaluate(() => window.__speechRecMock.stops);
    await dialog.getByRole('button', { name: '“Read ingredients”', exact: true }).click();
    await mobilePage.waitForFunction(() => window.__ttsMock.active === true);
    const duringTts = await mobilePage.evaluate(() => ({
      active: window.__speechRecMock.active,
      starts: window.__speechRecMock.starts,
      stops: window.__speechRecMock.stops,
    }));
    assert.equal(duringTts.active, false, 'recognition pauses while TTS is speaking');
    assert.equal(duringTts.stops, stopsBeforeTts + 1, 'recognition stop() called before TTS');
    assert.equal(duringTts.starts, startsBeforeTts, 'recognition does not restart while TTS is speaking');

    await mobilePage.evaluate(() => window.__ttsMock.finish());
    await mobilePage.waitForFunction((prevStarts) => window.__speechRecMock.starts === prevStarts + 1, startsBeforeTts);
    assert.equal(await mobilePage.evaluate(() => window.__speechRecMock.active), true, 'recognition resumes after TTS onEnd');

    // Collapsed-disclosure regression: active SpeechRecognition commands and terminal errors remain
    // exposed in the dialog accessibility tree while <details> is collapsed, without duplicating
    // role="status" when re-expanded.
    const voiceSummary = dialog.getByText('Voice & hands-free controls', { exact: true });
    await voiceSummary.click();
    assert.equal(await voiceSummary.evaluate((el) => el.parentElement.open), false, 'voice disclosure collapses');
    assert.equal(await mobilePage.evaluate(() => window.__speechRecMock.active), true, 'speech recognition stays active while collapsed');

    const cdp = await mobilePage.context().newCDPSession(mobilePage);
    const findLiveAxNodes = async (role, textSubstring) => {
      const { nodes } = await cdp.send('Accessibility.getFullAXTree');
      const byId = new Map(nodes.map((node) => [node.nodeId, node]));
      const collectText = (node) => {
        const parts = [];
        if (node.name?.value) parts.push(String(node.name.value));
        for (const childId of node.childIds || []) {
          const child = byId.get(childId);
          if (child) parts.push(collectText(child));
        }
        return parts.join(' ').trim();
      };
      return nodes.filter((node) => {
        if (node.ignored || node.role?.value !== role) return false;
        return collectText(node).includes(textSubstring);
      });
    };

    await mobilePage.evaluate(() => window.__speechRecMock.triggerResult('Read ingredients'));
    await politeStatus.filter({ hasText: /Heard "Read ingredients" -> Read scaled quantities/ }).waitFor();
    const collapsedStatusAx = await findLiveAxNodes('status', 'Heard "Read ingredients" -> Read scaled quantities');
    assert.equal(collapsedStatusAx.length, 1, 'collapsed voice command confirmation is exposed once in AXTree');

    await mobilePage.evaluate(() => window.__ttsMock.finish());
    await mobilePage.waitForFunction(() => window.__speechRecMock.active === true);

    await mobilePage.evaluate(() => window.__speechRecMock.triggerError('audio-capture'));
    await assertiveStatus.filter({ hasText: /No working microphone was detected/ }).waitFor();
    const collapsedAlertAx = await findLiveAxNodes('alert', 'No working microphone was detected');
    assert.equal(collapsedAlertAx.length, 1, 'collapsed terminal speech error is exposed once as alert in AXTree');

    await voiceSummary.click();
    assert.equal(await voiceSummary.evaluate((el) => el.parentElement.open), true, 'voice disclosure re-expands');
    assert.match((await voiceLog.innerText()).trim(), /No working microphone was detected/);
    assert.equal(await dialog.locator('.voice-copilot-bar [role="status"]').count(), 0, 're-expanding disclosure does not duplicate role="status"');
    await cdp.detach();

    await mobilePage.close();

    // --- Desktop 1440x900 verification (disclosure scroll clearance above footer) ---
    const desktopPage = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    await desktopPage.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin.origin) return route.abort();
      if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'Offline' } });
      return route.continue();
    });
    await desktopPage.goto(origin.href + '#/recipe/VD-009');
    await desktopPage.getByRole('button', { name: 'Cook step-by-step', exact: true }).click();
    await desktopPage.getByRole('dialog').waitFor();
    await checkVoiceDisclosureAboveFooter(desktopPage, 'desktop 1440x900');
    await desktopPage.close();
  }));

test('cook mode exposes always-mounted polite status live regions for voice, sensory dial, and timer reset', { timeout: 60000 }, () =>
  withExternalOriginBrowser({ originEnv: 'VA_DUNU_COOK_TEST_ORIGIN' }, async ({ browser, origin }) => {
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

    // Verify dialog-scoped live regions are mounted outside <details> and start empty on open.
    const politeStatus = dialog.locator('[data-live-status="polite"][role="status"][aria-live="polite"][aria-atomic="true"]');
    const assertiveStatus = dialog.locator('[data-live-status="assertive"][role="alert"][aria-live="assertive"][aria-atomic="true"]');
    assert.equal(await politeStatus.count(), 1, 'dialog-scoped polite status region is mounted before clicks');
    assert.equal(await assertiveStatus.count(), 1, 'dialog-scoped assertive alert region is mounted before clicks');
    assert.equal(await politeStatus.evaluate((node) => Boolean(node.closest('details'))), false, 'polite status region sits outside <details>');
    assert.equal(await assertiveStatus.evaluate((node) => Boolean(node.closest('details'))), false, 'assertive alert region sits outside <details>');
    assert.equal((await politeStatus.textContent()).trim(), '', 'polite status region starts empty on open');
    assert.equal((await assertiveStatus.textContent()).trim(), '', 'assertive alert region starts empty on open');

    await page.evaluate(() => {
      const node = document.querySelector('dialog [data-live-status="polite"]');
      window.__cookPoliteLog = [];
      const observer = new MutationObserver(() => {
        window.__cookPoliteLog.push((node?.textContent || '').trim());
      });
      observer.observe(node, { childList: true, characterData: true, subtree: true });
    });

    // Expand voice controls and verify visual log updates alongside the dialog-scoped live region.
    await dialog.getByText('Voice & hands-free controls', { exact: true }).click();
    assert.equal(await dialog.locator('.voice-copilot-bar [role="status"]').count(), 0, 'visual voice log omits redundant role="status"');
    const voiceLog = dialog.locator('.voice-copilot-bar [data-voice-log]');
    assert.equal(await voiceLog.count(), 1, 'visual voice log is rendered inside .voice-copilot-bar');
    assert.match(await voiceLog.innerText(), /Voice guide ready/);

    const politeStatusHandle = await politeStatus.elementHandle();
    await dialog.locator('.voice-trigger-btn', { hasText: 'Start timer' }).click();
    await politeStatus.filter({ hasText: /Heard "Start timer"/ }).waitFor();
    await voiceLog.filter({ hasText: /Heard "Start timer"/ }).waitFor();
    assert.match(await voiceLog.innerText(), /Heard "Start timer"/);
    assert.equal(
      await politeStatus.evaluate((node, original) => node === original, politeStatusHandle),
      true,
      'dialog-scoped polite status container stays mounted on update'
    );

    await dialog.locator('.voice-trigger-btn', { hasText: 'Read ingredients' }).click();
    await politeStatus.filter({ hasText: /Heard "Read ingredients" -> Read scaled quantities/ }).waitFor();
    await voiceLog.filter({ hasText: /Heard "Read ingredients" -> Read scaled quantities/ }).waitFor();
    assert.match(await voiceLog.innerText(), /Heard "Read ingredients" -> Read scaled quantities/);
    await dialog.locator('.voice-trigger-btn', { hasText: 'Read ingredients' }).click();
    await page.waitForFunction(
      () => window.__cookPoliteLog.filter((entry) => entry.includes('Heard "Read ingredients" -> Read scaled quantities')).length >= 2
    );
    await politeStatus.filter({ hasText: /Heard "Read ingredients" -> Read scaled quantities/ }).waitFor();
    await voiceLog.filter({ hasText: /Heard "Read ingredients" -> Read scaled quantities/ }).waitFor();
    assert.match(await voiceLog.innerText(), /Heard "Read ingredients" -> Read scaled quantities/);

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
  }));
