import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withExternalOriginBrowser } from './lib/browser-test-harness.mjs';

test('four-dish plan has readable steps and prep; live serve time changes only on confirmation', { timeout: 45000 }, () =>
  withExternalOriginBrowser({ originEnv: 'VA_DUNU_DINNER_TEST_ORIGIN' }, async ({ browser, origin, isolate }) => {
    for (const width of [320, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, isMobile: true, hasTouch: true,
        reducedMotion: 'reduce', serviceWorkers: 'block' });
      page.setDefaultTimeout(8000);
      const writes = await isolate(page, { apiError: 'Preview only' });
      await page.addInitScript(() => {
        const now = Date.now.bind(Date);
        Date.now = () => now() + Number(sessionStorage.getItem('dinner-test-shift') || 0);
      });
      await page.goto(origin.href + '#/dinner/friday-jollof-fire');
      const main = page.getByRole('main');
      await main.getByRole('heading', { name: 'Table lineup (4 of 4 dishes)', exact: true }).waitFor();
      const dinnerAudit = await page.evaluate(() => {
        const isVisible = (el) => {
          if (!el || el.closest('[hidden], [aria-hidden="true"]')) return false;
          const details = el.closest('details');
          if (details && !details.open && !el.closest('summary')) return false;
          const style = getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) return false;
          if (style.clipPath === 'inset(50%)' || style.clip === 'rect(0px, 0px, 0px, 0px)') return false;
          const rect = el.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0;
        };
        const undersizedControls = [];
        const selector = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=link], [role=slider]';
        for (const el of document.querySelectorAll(selector)) {
          if (!isVisible(el)) continue;
          if (el.tagName === 'INPUT' && el.type === 'checkbox') {
            const label = el.closest('label');
            const h = (label ?? el).getBoundingClientRect().height;
            if (h < 44) undersizedControls.push({ tag: 'checkbox-label', text: (label?.textContent ?? '').trim().slice(0, 40), height: h });
            continue;
          }
          const rect = el.getBoundingClientRect();
          if (rect.height < 43.5) {
            undersizedControls.push({
              tag: el.tagName,
              className: typeof el.className === 'string' ? el.className : (el.className?.baseVal ?? ''),
              text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40),
              height: Math.round(rect.height * 10) / 10,
            });
          }
        }
        const smallText = [];
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          if (!node.nodeValue?.trim()) continue;
          const el = node.parentElement;
          if (!el || !isVisible(el)) continue;
          const fontSize = parseFloat(getComputedStyle(el).fontSize);
          if (fontSize < 13) {
            smallText.push({ tag: el.tagName, fontSize, text: node.nodeValue.trim().slice(0, 40) });
          }
        }
        return { undersizedControls, smallText };
      });
      assert.deepEqual(dinnerAudit.undersizedControls, [], `all visible Dinner Clock controls >= 44px at ${width}px`);
      assert.deepEqual(dinnerAudit.smallText, [], `all visible Dinner Clock text >= 13px at ${width}px`);
      if (width === 320) {
        await page.addStyleTag({ content: 'html { font-size: 125% !important; }' });
      }
      const presets = main.getByRole('group', { name: 'Curated multi-dish dinner tables' });
      const lineup = main.getByRole('region', { name: 'Table lineup and service settings' });
      for (const [name, count] of [
        ['Coastal Banku & Grilled Tilapia', 3], ['Sunday Palm-Nut Soup & Fufu Table', 3],
        ['Weeknight Red Red (Gob3) Express', 2], ['Friday Party Jollof & Fire Table', 4],
      ]) {
        const preset = presets.getByRole('button', { name, exact: true });
        await preset.press('Enter');
        assert.equal(await preset.getAttribute('aria-pressed'), 'true');
        await lineup.getByRole('heading', { name: `Table lineup (${count} of 4 dishes)`, exact: true }).waitFor();
        assert.equal(await main.locator('.gantt-mobile-schedule').count(), count);
      }
      const coastal = presets.getByRole('button', { name: 'Coastal Banku & Grilled Tilapia', exact: true });
      await coastal.click();
      const picker = lineup.getByRole('combobox', { name: /^Add another dish/ });
      const add = lineup.getByRole('button', { name: 'Add', exact: true });
      await picker.selectOption('VD-026');
      await add.click();
      await lineup.getByRole('heading', { name: 'Table lineup (4 of 4 dishes)', exact: true }).waitFor();
      await lineup.getByRole('button', { name: /^Remove / }).first().click();
      const visibleChoice = await picker.locator('option:checked').innerText();
      assert.notEqual(await picker.inputValue(), 'VD-026');
      await add.press('Enter');
      await lineup.getByRole('heading', { name: 'Table lineup (4 of 4 dishes)', exact: true }).waitFor();
      const simpleTitle = visibleChoice.replace(/ \(Kit\)$/, '');
      const addedTitles = await lineup.locator('.clock-dish-name').allTextContents();
      assert(addedTitles.some(title => title.trim() === simpleTitle.trim()), JSON.stringify({ simpleTitle, addedTitles }));
      await presets.getByRole('button', { name: 'Friday Party Jollof & Fire Table', exact: true }).click();
      const jollof = lineup.getByRole('group', { name: 'Preparation mode for Party Jollof' });
      await jollof.getByRole('button', { name: 'Meal kit' }).click();
      assert.equal(await jollof.getByRole('button', { name: 'Meal kit' }).getAttribute('aria-pressed'), 'true');
      await jollof.getByRole('button', { name: 'Scratch' }).click();
      assert.equal(await jollof.getByRole('button', { name: 'Scratch' }).getAttribute('aria-pressed'), 'true');

      const prep = main.getByRole('group', { name: 'Before starting the clock', exact: true });
      const ingredient = prep.getByRole('checkbox').first();
      await ingredient.waitFor();
      const prepRow = prep.locator('label').first();
      assert((await prepRow.boundingBox()).height >= 44);
      await ingredient.focus();
      await page.keyboard.press('Space');
      assert.equal(await ingredient.isChecked(), true);
      await main.getByRole('button', { name: 'More guests', exact: true }).click();
      assert.equal(await ingredient.isChecked(), false, 'a revised menu setup starts with a fresh checklist');
      await main.getByRole('button', { name: 'Fewer guests', exact: true }).click();

      const schedules = main.locator('.gantt-mobile-schedule');
      assert.equal(await schedules.count(), 4);
      const schedule = schedules.first();
      const opener = schedule.locator('summary');
      await opener.focus();
      await page.keyboard.press('Enter');
      assert.equal(await schedule.evaluate((details) => details.open), true);
      const entries = schedule.locator('li');
      const chart = main.locator('.gantt-row').first();
      const titles = await chart.locator('.gantt-bar-text').allTextContents();
      assert.deepEqual(await entries.locator('strong').allTextContents(), titles);
      for (const timeRange of await entries.locator('.tabular').allTextContents()) {
        assert.match(timeRange, /\d+:\d{2}.* to .*\d+:\d{2}.* · \d+ min/i);
      }
      assert.equal(await chart.locator('.gantt-bar-text').first().isVisible(), false);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));

      const time = main.getByLabel('Serve hot at', { exact: true });
      await time.fill('23:55');
      const gantt = main.getByRole('slider', { name: 'Scrub synchronized dinner timeline' });
      assert.equal(await gantt.isEnabled(), true);

      await main.getByRole('button', { name: 'Start live dinner clock', exact: true }).click();
      const live = main.getByRole('region', { name: 'Live dinner plan', exact: true });
      await live.waitFor();
      assert.equal(await schedules.count(), 0);
      for (const label of ['Now', 'Next', 'Serve']) await live.getByRole('heading', { name: label, exact: true }).waitFor();
      assert(await gantt.isDisabled());
      assert(await time.isDisabled());
      await main.getByRole('button', { name: 'Pause clock', exact: true }).waitFor();
      assert.match(await live.innerText(), /11:55 PM/);
      assert(await main.locator('.clock-ros-row[aria-description="Upcoming planned step."]').count() > 0);
      assert(await main.locator('.clock-ros-row[aria-description="Scheduled at this point in the plan."]').count() > 0);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));

      const late = live.getByRole('button', { name: 'Running late?', exact: true });
      await late.click();
      await live.getByLabel('Delay serve time').selectOption({ label: '10 minutes' });
      assert.match(await live.innerText(), /11:55 PM/);
      assert.match(await live.innerText(), /12:05 AM \(next day\)/);
      await live.getByRole('button', { name: 'Keep current plan', exact: true }).click();
      assert.doesNotMatch(await live.innerText(), /12:05 AM/);
      assert.equal(await main.getByRole('button', { name: 'Pause clock', exact: true }).count(), 1);

      const toSeconds = value => value.split(':').reduce((sum, n) => sum * 60 + Number(n), 0);
      const liveTime = live.getByLabel('Time to planned serve');
      assert.deepEqual(await liveTime.evaluate(el => [
        parseFloat(getComputedStyle(el).fontSize) / parseFloat(getComputedStyle(document.documentElement).fontSize),
        getComputedStyle(el).fontVariantNumeric,
      ]), [22 / 16, 'tabular-nums']);
      const beforeDelay = toSeconds(await liveTime.textContent());
      await late.click();
      await live.getByLabel('Delay serve time').selectOption({ label: '10 minutes' });
      await live.getByRole('button', { name: 'Apply delay', exact: true }).click();
      assert.match(await live.innerText(), /12:05 AM \(next day\)/);
      const resume = main.getByRole('button', { name: 'Resume clock', exact: true });
      await resume.waitFor();
      const readout = live.getByLabel('Time to planned serve');
      const paused = await readout.textContent();
      await page.evaluate(() => sessionStorage.setItem('dinner-test-shift', String(5 * 60 * 1000)));
      assert.equal(await readout.textContent(), paused);
      assert.ok(Math.abs(toSeconds(paused) - beforeDelay - 600) <= 3);
      await resume.click();
      assert.ok(Math.abs(toSeconds(await readout.textContent()) - toSeconds(paused) + 300) <= 3);
      await page.evaluate(() => sessionStorage.setItem('dinner-test-shift', String(24 * 60 * 60 * 1000)));
      await main.getByText('SERVING WINDOW', { exact: true }).waitFor();
      assert.doesNotMatch(await live.innerText(), /dinner is ready|ready to serve/i);
      const runOfShow = main.getByLabel('Chronological dinner run of show', { exact:true });
      const elapsedRow = runOfShow.getByRole('button').first();
      await elapsedRow.getByText('Planned window passed. Check the dish.',{exact:true}).waitFor();
      assert.equal(await elapsedRow.getAttribute('aria-description'),'Planned window passed. Check the dish.');
      const cdp = await page.context().newCDPSession(page);
      const { root } = await cdp.send('DOM.getDocument');
      const { nodeId } = await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector:'.clock-ros-row.is-elapsed'});
      const ax = await cdp.send('Accessibility.getPartialAXTree',{nodeId,fetchRelatives:false});
      assert.equal(ax.nodes.find(node=>node.role.value === 'button').description?.value,
        'Planned window passed. Check the dish.');
      await cdp.detach();
      assert(await runOfShow.getByRole('button').count() > 4);
      assert.equal(await runOfShow.locator('.is-done').count(),0);
      await elapsedRow.press('Enter');
      const inspector = main.locator('#dinner-clock-inspector');
      await inspector.getByText('Planned window passed. Check the dish.',{exact:true}).waitFor();
      assert(await inspector.getByText(/Inspecting step/).isVisible());
      assert.equal(await main.locator('.gantt-phase-bar').first().getAttribute('aria-description'),
        'Planned window passed. Check the dish.');
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      assert.deepEqual(writes, []);
      await page.close();
    }
  }));

test('the same tab can restore a live or paused dinner after reload without replacing other plans', { timeout: 50000 }, () =>
  withExternalOriginBrowser({ originEnv: 'VA_DUNU_DINNER_TEST_ORIGIN' }, async ({ browser, origin, isolate }) => {
    for (const width of [320, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, serviceWorkers: 'block' });
      page.setDefaultTimeout(7000);
      const writes = await isolate(page, { apiError: 'Preview only' });
      await page.addInitScript(() => {
        const now = Date.now.bind(Date);
        Date.now = () => now() + Number(sessionStorage.getItem('clock-reload-shift') || 0);
      });
      const shift = minutes => page.evaluate(n => sessionStorage.setItem('clock-reload-shift', String(n * 60000)), minutes);
      const path = '#/dinner/friday-jollof-fire';
      const live = page.getByRole('region', { name: 'Live dinner plan', exact: true });
      const restore = page.getByRole('button', { name: 'Restore live dinner', exact: true });
      const start = page.getByRole('button', { name: 'Start live dinner clock', exact: true });
      const currentTarget = page.getByLabel('Serve hot at', { exact: true });
      const timer = live.getByLabel('Time to planned serve');
      const seconds = value => value.split(':').reduce((sum, n) => sum * 60 + Number(n), 0);
      await page.goto(origin.href + path);
      const ready = page.getByRole('group', { name: 'Before starting the clock' }).getByRole('checkbox');
      const preparedName = await ready.first().locator('..').innerText();
      const prepared = page.getByRole('checkbox', { name: preparedName.trim(), exact: true });
      await prepared.check();
      await currentTarget.fill('23:55');
      await start.click();
      const starting = seconds(await timer.textContent());
      await shift(12);
      await page.reload();
      await restore.waitFor();
      await page.waitForFunction(() => {
        const panel = document.querySelector('[aria-label="Saved dinner clock"]');
        const box = panel?.querySelector('button')?.getBoundingClientRect();
        return box && box.top >= 0 && box.bottom < 844 && document.activeElement === panel;
      });
      assert.equal(await live.count(), 0);
      await restore.press('Enter');
      await page.getByRole('button', { name: 'Pause clock', exact: true }).waitFor();
      assert(seconds(await timer.textContent()) <= starting - 719);
      assert.equal(await prepared.isChecked(), true, 'keep the cook’s checked prep after restoring');
      assert.equal(await ready.and(page.locator(':checked')).count(), 1);
      assert.match(await live.innerText(), /11:55 PM/);
      await live.getByRole('button', { name: 'Running late?', exact: true }).click();
      await live.getByLabel('Delay serve time').selectOption('10');
      await live.getByRole('button', { name: 'Apply delay', exact: true }).click();
      await page.getByRole('button', { name: 'Resume clock', exact: true }).waitFor();
      const paused = await timer.textContent();
      await prepared.uncheck();
      await page.waitForFunction(() => history.state?.vaDunuLiveDinnerV1?.checkedPrep?.length === 0);
      await page.evaluate(() => {
        const state = history.state;
        history.replaceState({ ...state, vaDunuLiveDinnerV1: { ...state.vaDunuLiveDinnerV1, checkedPrep: ['Not in this plan', 42] } }, '');
      });
      await shift(20);
      await page.reload();
      await restore.click();
      await page.getByRole('button', { name: 'Resume clock', exact: true }).waitFor();
      assert.equal(await timer.textContent(), paused);
      assert.equal(await prepared.isChecked(), false);
      assert.equal(await ready.and(page.locator(':checked')).count(), 0);
      assert.match(await live.innerText(), /12:05 AM \(next day\)/);
      await page.getByRole('button', { name: 'Reset', exact: true }).click();
      await page.getByRole('button', { name: 'Reset dinner plan', exact: true }).click();
      await page.reload();
      await start.waitFor();
      assert.equal(await restore.count(), 0);
      await start.click();
      await page.getByRole('button', { name: 'Pause clock', exact: true }).waitFor();
      await page.goto(origin.href + '#/dinner/weeknight-gob3');
      await page.reload();
      await page.getByRole('heading', { name: 'Table lineup (2 of 4 dishes)', exact: true }).waitFor();
      assert.equal(await restore.count(), 0);
      await page.evaluate(() => {
        history.replaceState = () => { throw new DOMException('Blocked', 'SecurityError'); };
      });
      await start.click();
      await page.getByText('This browser could not save the live clock. Keep this tab open.', { exact: true }).waitFor();
      assert(await timer.isVisible());
      await page.reload();
      await start.waitFor();
      await page.getByRole('button', { name: '30×', exact: true }).click();
      await page.getByRole('button', { name: 'Start rehearsal', exact: true }).click();
      await page.reload();
      await start.waitFor();
      assert.equal(await restore.count(), 0, 'a rehearsal is not a live dinner');
      await start.click();
      await page.getByRole('button', { name: 'Pause clock', exact: true }).waitFor();
      await page.evaluate(() => {
        const state = history.state;
        history.replaceState({ ...state, vaDunuLiveDinnerV1: { ...state.vaDunuLiveDinnerV1, schedule: 'old revision' } }, '');
      });
      await page.reload();
      await restore.click();
      await page.getByText('The saved schedule has changed. Review your plan before starting.', { exact: true }).waitFor();
      assert.equal(await live.count(), 0);
      await start.click();
      await page.getByRole('button', { name: 'Pause clock', exact: true }).waitFor();
      await shift(13 * 60 + 20);
      await page.reload();
      await start.waitFor();
      assert.equal(await restore.count(), 0, 'old sessions do not offer recovery');
      assert.deepEqual(writes, []);
      await page.close();
    }
  }));

test('wake-sync catches missed phases, narrow Gantt blocks use step badges, and mobile timer dock collapses to a pill', { timeout: 50000 }, () =>
  withExternalOriginBrowser({ originEnv: 'VA_DUNU_DINNER_TEST_ORIGIN' }, async ({ browser, origin }) => {
    // 1. Mobile 390x844: narrow Gantt badges, wake-sync catch-up across a completed phase, and compact timer pill
    const mobilePage = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    mobilePage.setDefaultTimeout(8000);
    await mobilePage.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin.origin) return route.abort();
      if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'Preview only' } });
      return route.continue();
    });
    await mobilePage.addInitScript(() => {
      const now = Date.now.bind(Date);
      Date.now = () => now() + Number(sessionStorage.getItem('wake-sync-shift') || 0);
    });
    await mobilePage.goto(origin.href + '#/dinner/friday-jollof-fire');
    const main = mobilePage.getByRole('main');
    await main.getByRole('heading', { name: 'Table lineup (4 of 4 dishes)', exact: true }).waitFor();

    // Narrow Gantt blocks (< 14% width) render numbered badges with full aria-label instead of clipped text
    const narrowBars = main.locator('.gantt-phase-bar.is-narrow');
    assert.ok(await narrowBars.count() > 0, 'friday-jollof-fire has narrow Gantt blocks');
    const firstNarrow = narrowBars.first();
    const badgeText = (await firstNarrow.locator('.gantt-bar-badge').textContent())?.trim();
    assert.match(badgeText || '', /^\d+$/);
    assert.equal(await firstNarrow.locator('.gantt-bar-badge').isVisible(), true);
    assert.equal(await firstNarrow.locator('.gantt-bar-text').isVisible(), false);
    const narrowAria = await firstNarrow.getAttribute('aria-label');
    assert.match(narrowAria || '', /^Step \d+, .+: .+ \(\d+ min\)$/);

    // Tapping a narrow block displays its full title and time window in the stage inspector
    await firstNarrow.click();
    const inspector = main.locator('#dinner-clock-inspector');
    await inspector.getByText(/Inspecting step/).waitFor();
    assert.ok((await inspector.locator('.clock-stage-step-title').textContent())?.trim().length > 3);

    // Start a step timer so the floating .timer-dock appears, and verify collapsed single-line pill <= 56px above bottom dock
    const timerBtn = main.locator('#dinner-clock-inspector').getByRole('button', { name: /Start \d+m timer/ });
    if (await timerBtn.count() === 0) {
      const allBars = main.locator('.gantt-phase-bar');
      const barCount = await allBars.count();
      for (let i = 0; i < barCount; i++) {
        await allBars.nth(i).click();
        if (await timerBtn.count() > 0) break;
      }
    }
    await timerBtn.first().click();
    const timerDock = mobilePage.getByLabel('Active kitchen timers');
    const bottomDock = mobilePage.getByRole('navigation', { name: 'Mobile navigation', exact: true });
    await timerDock.waitFor();
    await bottomDock.waitFor();
    const pillBox = await timerDock.boundingBox();
    const navBox = await bottomDock.boundingBox();
    assert.ok(pillBox && pillBox.height <= 56, `collapsed timer dock height ${pillBox?.height} must be <= 56px`);
    assert.ok(pillBox && navBox && pillBox.y + pillBox.height <= navBox.y + 1, 'timer pill sits above mobile bottom dock');
    // Expand on tap
    await timerDock.getByRole('button', { name: 'Expand kitchen timers', exact: true }).click();
    await timerDock.locator('.timer-card').first().waitFor({ state: 'visible' });
    await timerDock.getByRole('button', { name: 'Collapse kitchen timers', exact: true }).click();
    await timerDock.locator('.timer-dock-pill').waitFor({ state: 'visible' });

    // Start live dinner clock and simulate backgrounding 25 minutes across a completed phase
    await main.getByRole('button', { name: 'Start live dinner clock', exact: true }).click();
    await main.getByRole('button', { name: 'Pause clock', exact: true }).waitFor();
    await mobilePage.evaluate(() => {
      sessionStorage.setItem('wake-sync-shift', String(25 * 60 * 1000));
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const wakeStrip = main.locator('.clock-wake-sync-strip');
    await wakeStrip.waitFor({ state: 'visible' });
    assert.match(await wakeStrip.innerText(), /Synced after sleep · \d+ steps? started while away/);
    const dismissBtn = wakeStrip.getByRole('button', { name: 'Dismiss sync notice', exact: true });
    const dismissBox = await dismissBtn.boundingBox();
    assert.ok(dismissBox && dismissBox.width >= 44 && dismissBox.height >= 44, 'dismiss button meets 44px tap target');
    await dismissBtn.click();
    await wakeStrip.waitFor({ state: 'hidden' });
    await mobilePage.close();

    // 2. Desktop 1440x900: verify narrow Gantt blocks still render readable step badges without clipped text
    const desktopPage = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    desktopPage.setDefaultTimeout(8000);
    await desktopPage.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin.origin) return route.abort();
      if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'Preview only' } });
      return route.continue();
    });
    await desktopPage.goto(origin.href + '#/dinner/friday-jollof-fire');
    const desktopMain = desktopPage.getByRole('main');
    await desktopMain.getByRole('heading', { name: 'Table lineup (4 of 4 dishes)', exact: true }).waitFor();
    const desktopNarrow = desktopMain.locator('.gantt-phase-bar.is-narrow').first();
    await desktopNarrow.waitFor();
    assert.equal(await desktopNarrow.locator('.gantt-bar-badge').isVisible(), true);
    assert.equal(await desktopNarrow.locator('.gantt-bar-text').isVisible(), false);
    await desktopPage.close();
  }));

test('dinner clock phase bars meet 24px targets without overlap, manifest is focusable, and upcoming glow is finite', { timeout: 45000 }, () =>
  withExternalOriginBrowser({ originEnv: 'VA_DUNU_DINNER_TEST_ORIGIN' }, async ({ browser, origin }) => {
    for (const width of [320, 390]) {
      const page = await browser.newPage({
        viewport: { width, height: 844 },
        isMobile: true,
        hasTouch: true,
        serviceWorkers: 'block',
      });
      page.setDefaultTimeout(8000);
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin !== origin.origin) return route.abort();
        if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'Preview only' } });
        return route.continue();
      });

      await page.goto(origin.href + '#/dinner/friday-jollof-fire');
      const main = page.getByRole('main');
      await main.getByRole('heading', { name: 'Table lineup (4 of 4 dishes)', exact: true }).waitFor();
      await page.evaluate(() =>
        Promise.all(
          document
            .getAnimations()
            .filter((anim) => anim instanceof CSSAnimation && anim.animationName === 'ganttBarReveal')
            .map((anim) => anim.finished.catch(() => {}))
        )
      );

      const laneAudit = await page.evaluate(() => {
        const lanes = Array.from(document.querySelectorAll('.gantt-bar-lane'));
        return lanes.map((lane) => {
          const bars = Array.from(lane.querySelectorAll('.gantt-phase-bar')).map((bar) => {
            const rect = bar.getBoundingClientRect();
            return {
              label: bar.getAttribute('aria-label') || '',
              left: rect.left,
              right: rect.right,
              width: rect.width,
              height: rect.height,
            };
          });
          bars.sort((a, b) => a.left - b.left);
          const overlaps = [];
          for (let i = 0; i < bars.length - 1; i++) {
            if (bars[i].right > bars[i + 1].left + 0.5) {
              overlaps.push({ first: bars[i].label, second: bars[i + 1].label, overlapPx: bars[i].right - bars[i + 1].left });
            }
          }
          return {
            overflowing: lane.scrollWidth > lane.clientWidth + 1,
            tabIndex: lane.tabIndex,
            barCount: bars.length,
            minWidth: Math.min(...bars.map((b) => b.width)),
            minHeight: Math.min(...bars.map((b) => b.height)),
            overlaps,
          };
        });
      });

      assert(laneAudit.length === 4, `expected 4 Gantt lanes at ${width}px, got ${laneAudit.length}`);
      for (const lane of laneAudit) {
        assert(lane.barCount > 0, `expected phase bars in lane at ${width}px`);
        assert(lane.minWidth >= 24, `expected every phase bar width >= 24px at ${width}px, got ${lane.minWidth}`);
        assert(lane.minHeight >= 24, `expected every phase bar height >= 24px at ${width}px, got ${lane.minHeight}`);
        assert.deepEqual(lane.overlaps, [], `expected no overlapping phase bars at ${width}px`);
        if (lane.overflowing) {
          assert.equal(lane.tabIndex, 0, `expected overflowing .gantt-bar-lane to have tabIndex=0 at ${width}px`);
        }
      }

      assert(
        await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
        `expected no document horizontal overflow at ${width}px`
      );

      const manifest = main.getByRole('region', { name: 'Combined grocery manifest', exact: true });
      await manifest.scrollIntoViewIfNeeded();
      assert.equal(await manifest.evaluate((el) => el.tabIndex), 0);
      await manifest.focus();
      assert.equal(
        await manifest.evaluate((el) => document.activeElement === el),
        true,
        `expected .clock-manifest-list to receive keyboard focus at ${width}px`
      );

      const slider = main.getByRole('slider', { name: 'Scrub synchronized dinner timeline' });
      const maxSeconds = Number(await slider.getAttribute('max'));
      let upcomingStyle = null;
      for (let elapsed = 0; elapsed <= maxSeconds; elapsed += 60) {
        await slider.fill(String(elapsed));
        upcomingStyle = await page.evaluate(() => {
          const bar = document.querySelector('.gantt-phase-bar.is-upcoming');
          if (!bar) return null;
          const style = getComputedStyle(bar);
          return {
            animationName: style.animationName,
            animationDuration: style.animationDuration,
            animationIterationCount: style.animationIterationCount,
            animationFillMode: style.animationFillMode,
          };
        });
        if (upcomingStyle) break;
      }

      assert(upcomingStyle, `expected at least one .gantt-phase-bar.is-upcoming state when scrubbing at ${width}px`);
      assert.equal(upcomingStyle.animationName, 'ganttUpcomingGlow');
      assert.notEqual(upcomingStyle.animationIterationCount, 'infinite');
      const iterations = Number(upcomingStyle.animationIterationCount);
      const durationSeconds = parseFloat(upcomingStyle.animationDuration);
      assert(Number.isFinite(iterations) && iterations > 0, `expected finite positive iteration count, got ${upcomingStyle.animationIterationCount}`);
      assert(durationSeconds * iterations <= 5, `expected upcoming glow duration <= 5s, got ${durationSeconds * iterations}s`);
      assert.equal(upcomingStyle.animationFillMode, 'forwards');

      await page.close();
    }
  }));

test('DinnerClockView stays mounted across navigation, applies recipe handoffs in place, guards live clocks and 4-dish lineups, and recovers on reload', { timeout: 60000 }, () =>
  withExternalOriginBrowser({ originEnv: 'VA_DUNU_DINNER_TEST_ORIGIN' }, async ({ browser, origin, isolate }) => {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 900 },
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    page.setDefaultTimeout(8000);
    const writes = await isolate(page, { apiError: 'Preview only' });

    // 1. Build a custom two-dish menu on #/dinner
    await page.goto(origin.href + '#/dinner');
    const main = page.getByRole('main');
    const presets = main.getByRole('group', { name: 'Curated multi-dish dinner tables' });
    const lineup = main.getByRole('region', { name: 'Table lineup and service settings' });
    await presets.getByRole('button', { name: 'Weeknight Red Red (Gob3) Express', exact: true }).click();
    await lineup.getByRole('heading', { name: 'Table lineup (2 of 4 dishes)', exact: true }).waitFor();
    const initialTwo = (await lineup.locator('.clock-dish-name').allTextContents()).map((t) => t.trim());
    assert.equal(initialTwo.length, 2);

    // Customize serve time and guests to verify DinnerClockView state survives navigation without remounting
    await main.getByLabel('Serve hot at', { exact: true }).fill('20:30');
    await main.getByRole('button', { name: 'More guests', exact: true }).click();
    assert.equal(await main.locator('.clock-stepper-val').textContent(), '6');

    // 2. Visit a third recipe and click Add to dinner clock -> 3-dish lineup preserving original 2
    await page.goto(origin.href + '#/recipe/VD-009');
    const moreActions = page.locator('details.recipe-reading-more');
    await moreActions.locator('summary').click();
    await moreActions.getByRole('button', { name: 'Add to dinner clock', exact: true }).click();

    await lineup.getByRole('heading', { name: 'Table lineup (3 of 4 dishes)', exact: true }).waitFor();
    const afterThird = (await lineup.locator('.clock-dish-name').allTextContents()).map((t) => t.trim());
    assert.deepEqual(afterThird.slice(0, 2), initialTwo, 'original two dishes stay intact');
    assert.equal(afterThird[2], 'Party Jollof', 'third recipe is appended in place');
    assert.equal(await main.getByLabel('Serve hot at', { exact: true }).inputValue(), '20:30', 'serve time preserved without remount');
    assert.equal(await main.locator('.clock-stepper-val').textContent(), '6', 'guest count preserved without remount');

    // 3. Add a 4th dish via dropdown, then try adding a 5th dish from RecipeDetailView -> inline replacement prompt
    const picker = lineup.getByRole('combobox', { name: /^Add another dish/ });
    await picker.selectOption('VD-026');
    await lineup.getByRole('button', { name: 'Add', exact: true }).click();
    await lineup.getByRole('heading', { name: 'Table lineup (4 of 4 dishes)', exact: true }).waitFor();
    const fourDishes = (await lineup.locator('.clock-dish-name').allTextContents()).map((t) => t.trim());
    assert.equal(fourDishes.length, 4);

    // Visit a 5th recipe (VD-015 Banku) and click Add to dinner clock
    await page.goto(origin.href + '#/recipe/VD-015');
    await page.locator('details.recipe-reading-more summary').click();
    await page.locator('details.recipe-reading-more').getByRole('button', { name: 'Add to dinner clock', exact: true }).click();

    const replaceBanner = main.getByRole('region', { name: 'Replace a dish in your dinner clock', exact: true });
    await replaceBanner.waitFor();
    assert.deepEqual(
      (await lineup.locator('.clock-dish-name').allTextContents()).map((t) => t.trim()),
      fourDishes,
      'all 4 dishes stay intact while replacement prompt is shown'
    );
    // Replace the 4th dish with the incoming 5th dish
    await replaceBanner.getByRole('button', { name: `Replace ${fourDishes[3]}`, exact: true }).click();
    await replaceBanner.waitFor({ state: 'hidden' });
    const afterReplace = (await lineup.locator('.clock-dish-name').allTextContents()).map((t) => t.trim());
    assert.equal(afterReplace.length, 4);
    assert.deepEqual(afterReplace.slice(0, 3), fourDishes.slice(0, 3), 'other 3 dishes stay intact');
    assert.notEqual(afterReplace[3], fourDishes[3], 'chosen dish is replaced');

    // 4. Start live countdown, navigate to recipe, click Add to dinner clock -> countdown keeps running + inline confirmation
    await main.getByRole('button', { name: 'Start live dinner clock', exact: true }).click();
    await main.getByRole('button', { name: 'Pause clock', exact: true }).waitFor();

    // Navigate to a recipe and back via header tab -> clock stays running, no remount
    await page.goto(origin.href + '#/recipe/VD-026');
    await page.getByRole('banner').getByRole('button', { name: 'Dinner clock', exact: true }).click();
    await main.getByRole('button', { name: 'Pause clock', exact: true }).waitFor();
    assert.equal(await main.getByLabel('Serve hot at', { exact: true }).inputValue(), '20:30', 'serve time preserved via header tab');
    assert.equal(await main.locator('.clock-stepper-val').textContent(), '6', 'guest count preserved via header tab');

    // Navigate to recipe and click Add to dinner clock while live countdown is running
    await page.goto(origin.href + '#/recipe/VD-026');
    await page.locator('details.recipe-reading-more summary').click();
    await page.locator('details.recipe-reading-more').getByRole('button', { name: 'Add to dinner clock', exact: true }).click();

    const liveBanner = main.getByRole('region', { name: 'Live dinner clock change confirmation', exact: true });
    await liveBanner.waitFor();
    await main.getByRole('button', { name: 'Pause clock', exact: true }).waitFor();

    // Dismissing keeps the live clock running
    await liveBanner.getByRole('button', { name: 'Keep live clock', exact: true }).click();
    await liveBanner.waitFor({ state: 'hidden' });
    await main.getByRole('button', { name: 'Pause clock', exact: true }).waitFor();

    // 5. Refreshing on #/dinner after navigating away and back still offers Restore live dinner
    await page.reload();
    await page.getByRole('button', { name: 'Restore live dinner', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Restore live dinner', exact: true }).click();
    await main.getByRole('button', { name: 'Pause clock', exact: true }).waitFor();

    // Also verify stop-and-apply from the live confirmation banner stops the clock and shows replacement prompt (4 dishes)
    await page.goto(origin.href + '#/recipe/VD-026');
    await page.locator('details.recipe-reading-more summary').click();
    await page.locator('details.recipe-reading-more').getByRole('button', { name: 'Add to dinner clock', exact: true }).click();
    await liveBanner.waitFor();
    await liveBanner.getByRole('button', { name: /^Stop clock and add / }).click();
    await liveBanner.waitFor({ state: 'hidden' });
    await main.getByRole('button', { name: 'Start live dinner clock', exact: true }).waitFor();
    await replaceBanner.waitFor();

    assert.deepEqual(writes, []);
    await page.close();
  }));
