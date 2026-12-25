import assert from 'node:assert/strict';
import test from 'node:test';
import { withViteBrowser } from './lib/browser-test-harness.mjs';

async function getAxNameViaCdp(page, selector, index = 0) {
  const cdp = await page.context().newCDPSession(page);
  try {
    const { root } = await cdp.send('DOM.getDocument', { depth: -1 });
    const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector });
    assert(nodeIds.length > index, `Expected selector ${selector} at index ${index}, found ${nodeIds.length}`);
    const { nodes } = await cdp.send('Accessibility.getPartialAXTree', {
      nodeId: nodeIds[index],
      fetchRelatives: false,
    });
    const axNode = nodes.find((n) => n.role?.value === 'button');
    assert(axNode, `No button AX node for ${selector}[${index}]`);
    return axNode.name?.value ?? '';
  } finally {
    await cdp.detach();
  }
}

test('Accessible names match visible labels across all six components and dynamic transitions', { timeout: 90000 }, () =>
  withViteBrowser(async ({ browser, origin, isolate }) => {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    page.setDefaultTimeout(9000);

    // Mock audio playback so Listen -> Speaking / Stop transitions stay active long enough to assert.
    await page.addInitScript(() => {
      class MockAudio {
        constructor(src) {
          this.src = src;
          this.paused = true;
          this.currentTime = 0;
          this.listeners = new Map();
        }
        addEventListener(type, fn) {
          if (!this.listeners.has(type)) this.listeners.set(type, []);
          this.listeners.get(type).push(fn);
        }
        removeEventListener(type, fn) {
          const list = this.listeners.get(type) || [];
          this.listeners.set(type, list.filter((item) => item !== fn));
        }
        play() {
          this.paused = false;
          return Promise.resolve();
        }
        pause() {
          this.paused = true;
        }
        load() {}
      }
      window.Audio = MockAudio;
      Object.defineProperty(window, 'speechSynthesis', {
        configurable: true,
        value: {
          cancel() {},
          speak() {},
          getVoices() { return []; },
        },
      });
    });

    await isolate(page);

    // 1. SiteHeader & VoltaMagazine on Desktop (1440px) and dynamic resize to Mobile (390px)
    await page.goto(origin + '/#/home');
    await page.locator('.ghana-issue-shelf button').first().waitFor();

    // SiteHeader on desktop
    const desktopSearchName = await getAxNameViaCdp(page, '.header-search-button', 0);
    assert.equal(desktopSearchName, 'Search Va Dunu ⌘K');
    assert.equal(await page.locator('.header-search-button').getAttribute('aria-label'), null);
    assert.equal(await page.locator('.header-search-shortcut').getAttribute('aria-hidden'), null);

    // VoltaMagazine on desktop
    const desktopExpectedIssues = [
      'Issue 01 Volta',
      'Issue 02 Greater Accra',
      'Issue 03 Ashanti',
      'Issue 04 Northern Region',
      'Issue 05 Central Coast',
    ];
    for (let i = 0; i < desktopExpectedIssues.length; i++) {
      const btn = page.locator('.ghana-issue-shelf button').nth(i);
      assert.equal(await btn.getAttribute('aria-label'), null);
      const axName = await getAxNameViaCdp(page, '.ghana-issue-shelf button', i);
      const visibleText = (await btn.innerText()).replace(/\s+/g, ' ').trim();
      assert.equal(axName, desktopExpectedIssues[i]);
      assert.equal(visibleText, desktopExpectedIssues[i]);
    }

    // Dynamic viewport transition: Desktop -> Mobile (390px)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByText('Browse all five issues', { exact: true }).waitFor();

    // SiteHeader on mobile (shortcut hidden via CSS)
    const mobileSearchName = await getAxNameViaCdp(page, '.header-search-button', 0);
    assert.equal(mobileSearchName, 'Search Va Dunu');

    // VoltaMagazine on mobile
    const mobileExpectedIssues = ['01 Volta', '02 Accra', '03 Ashanti', '04 North', '05 Coast'];
    for (let i = 0; i < mobileExpectedIssues.length; i++) {
      const btn = page.locator('.ghana-issue-shelf button').nth(i);
      assert.equal(await btn.getAttribute('aria-label'), null);
      const axName = await getAxNameViaCdp(page, '.ghana-issue-shelf button', i);
      const visibleText = (await btn.innerText()).replace(/\s+/g, ' ').trim();
      assert.equal(axName, mobileExpectedIssues[i]);
      assert.equal(visibleText, mobileExpectedIssues[i]);
    }

    // 2. AtlasView glossary PronounceButton (desktop + dynamic Listen -> Stop -> Listen transition)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(origin + '/#/atlas');
    await page.locator('.atlas-glossary-card button.icon-control').first().waitFor();
    const atlasCount = await page.locator('.atlas-glossary-card button.icon-control').count();
    assert.equal(atlasCount, 37);

    const firstAtlasBtn = page.locator('.atlas-glossary-card button.icon-control').first();
    const firstAtlasTerm = (await page.locator('.atlas-glossary-card h3').first().innerText()).trim();
    assert.equal(await firstAtlasBtn.getAttribute('aria-label'), null);
    assert.equal(await firstAtlasBtn.getAttribute('aria-pressed'), 'false');
    assert.equal(await firstAtlasBtn.locator('svg').getAttribute('aria-hidden'), 'true');
    assert.equal(await getAxNameViaCdp(page, '.atlas-glossary-card button.icon-control', 0), `Listen to ${firstAtlasTerm}`);

    await firstAtlasBtn.click();
    assert.equal(await firstAtlasBtn.getAttribute('aria-pressed'), 'true');
    assert.equal(await firstAtlasBtn.evaluate((el) => Array.from(el.childNodes).filter((n) => !(n instanceof HTMLElement && n.classList.contains('sr-only'))).map((n) => n.textContent).join('').trim()), 'Stop');
    assert.equal(await getAxNameViaCdp(page, '.atlas-glossary-card button.icon-control', 0), `Stop to ${firstAtlasTerm}`);

    await firstAtlasBtn.click();
    assert.equal(await firstAtlasBtn.getAttribute('aria-pressed'), 'false');
    assert.equal(await firstAtlasBtn.evaluate((el) => Array.from(el.childNodes).filter((n) => !(n instanceof HTMLElement && n.classList.contains('sr-only'))).map((n) => n.textContent).join('').trim()), 'Listen');
    assert.equal(await getAxNameViaCdp(page, '.atlas-glossary-card button.icon-control', 0), `Listen to ${firstAtlasTerm}`);

    // 2a. AtlasView greeting button and six welcome tiles (aria-pressed, aria-hidden, label-in-name)
    const getVisibleTextWithoutSrOnly = (el) =>
      Array.from(el.children)
        .filter((child) => child instanceof HTMLElement && !child.classList.contains('sr-only'))
        .map((child) => child.innerText.replace(/\s+/g, ' ').trim())
        .filter(Boolean)
        .join(' ');

    const greetingBtn = page.locator('.atlas-greeting-btn').first();
    await greetingBtn.waitFor();
    assert.equal(await greetingBtn.getAttribute('aria-label'), null);
    assert.equal(await greetingBtn.getAttribute('aria-pressed'), 'false');
    assert.equal(await greetingBtn.locator('svg').getAttribute('aria-hidden'), 'true');
    const greetingVisible = await greetingBtn.evaluate(getVisibleTextWithoutSrOnly);
    const greetingAxName = (await getAxNameViaCdp(page, '.atlas-greeting-btn', 0)).replace(/\s+/g, ' ').trim();
    assert(greetingAxName.startsWith(greetingVisible), `Expected "${greetingAxName}" to start with "${greetingVisible}"`);
    assert.match(greetingAxName, /,\s*listen to greeting$/);

    await greetingBtn.click();
    assert.equal(await greetingBtn.getAttribute('aria-pressed'), 'true');
    await greetingBtn.click();
    assert.equal(await greetingBtn.getAttribute('aria-pressed'), 'false');

    const welcomeTiles = page.locator('button.atlas-welcome-tile');
    const welcomeTileCount = await welcomeTiles.count();
    assert.equal(welcomeTileCount, 6);
    for (let i = 0; i < welcomeTileCount; i++) {
      const tile = welcomeTiles.nth(i);
      assert.equal(await tile.getAttribute('aria-label'), null);
      assert.equal(await tile.getAttribute('aria-pressed'), 'false');
      assert.equal(await tile.locator('svg').getAttribute('aria-hidden'), 'true');
      const visibleText = await tile.evaluate(getVisibleTextWithoutSrOnly);
      const axName = (await getAxNameViaCdp(page, 'button.atlas-welcome-tile', i)).replace(/\s+/g, ' ').trim();
      assert(axName.startsWith(visibleText), `Expected "${axName}" to start with "${visibleText}"`);
      assert.match(axName, /,\s*listen to pronunciation$/);

      await tile.click();
      assert.equal(await tile.getAttribute('aria-pressed'), 'true');
      await tile.click();
      assert.equal(await tile.getAttribute('aria-pressed'), 'false');
    }

    // 2b. RecipeDetailView PronounceButton (desktop + dynamic Listen -> Stop -> Listen transition)
    await page.goto(origin + '/#/recipe/VD-026');
    const recipePronounceBtn = page.locator('.recipe-opening-language button.icon-control').first();
    await recipePronounceBtn.waitFor();
    assert.equal(await recipePronounceBtn.getAttribute('aria-label'), null);
    assert.equal(await recipePronounceBtn.getAttribute('aria-pressed'), 'false');
    assert.equal(await recipePronounceBtn.locator('svg').getAttribute('aria-hidden'), 'true');
    assert.equal(await getAxNameViaCdp(page, '.recipe-opening-language button.icon-control', 0), 'Listen to Fetri Detsi');

    await recipePronounceBtn.click();
    assert.equal(await recipePronounceBtn.getAttribute('aria-pressed'), 'true');
    assert.equal(await recipePronounceBtn.evaluate((el) => Array.from(el.childNodes).filter((n) => !(n instanceof HTMLElement && n.classList.contains('sr-only'))).map((n) => n.textContent).join('').trim()), 'Stop');
    assert.equal(await getAxNameViaCdp(page, '.recipe-opening-language button.icon-control', 0), 'Stop to Fetri Detsi');

    await recipePronounceBtn.click();
    assert.equal(await recipePronounceBtn.getAttribute('aria-pressed'), 'false');
    assert.equal(await recipePronounceBtn.evaluate((el) => Array.from(el.childNodes).filter((n) => !(n instanceof HTMLElement && n.classList.contains('sr-only'))).map((n) => n.textContent).join('').trim()), 'Listen');
    assert.equal(await getAxNameViaCdp(page, '.recipe-opening-language button.icon-control', 0), 'Listen to Fetri Detsi');

    // 3. PantryView PronounceButton (desktop + dynamic Listen -> Stop -> Listen transition)
    await page.goto(origin + '/#/pantry');
    await page.locator('.pantry-listen-btn').first().waitFor();
    const pantryCount = await page.locator('.pantry-listen-btn').count();
    assert.equal(pantryCount, 41);

    const firstPantryBtn = page.locator('.pantry-listen-btn').first();
    const firstPantryName = (await page.locator('.pantry-entry h2').first().innerText()).trim();
    assert.equal(await firstPantryBtn.getAttribute('aria-label'), null);
    assert.equal(await firstPantryBtn.getAttribute('aria-pressed'), 'false');
    assert.equal(await firstPantryBtn.locator('svg').getAttribute('aria-hidden'), 'true');
    assert.equal(await getAxNameViaCdp(page, '.pantry-listen-btn', 0), `Listen to ${firstPantryName}`);

    await firstPantryBtn.click();
    assert.equal(await firstPantryBtn.getAttribute('aria-pressed'), 'true');
    assert.equal(await firstPantryBtn.evaluate((el) => Array.from(el.childNodes).filter((n) => !(n instanceof HTMLElement && n.classList.contains('sr-only'))).map((n) => n.textContent).join('').trim()), 'Stop');
    assert.equal(await getAxNameViaCdp(page, '.pantry-listen-btn', 0), `Stop to ${firstPantryName}`);

    await firstPantryBtn.click();
    assert.equal(await firstPantryBtn.getAttribute('aria-pressed'), 'false');
    assert.equal(await firstPantryBtn.evaluate((el) => Array.from(el.childNodes).filter((n) => !(n instanceof HTMLElement && n.classList.contains('sr-only'))).map((n) => n.textContent).join('').trim()), 'Listen');
    assert.equal(await getAxNameViaCdp(page, '.pantry-listen-btn', 0), `Listen to ${firstPantryName}`);

    // 4. ShopPantryBases Save to preview bag buttons
    await page.goto(origin + '/#/shop/pantry');
    await page.locator('.pantry-bases-edit-save').first().waitFor();
    const saveCount = await page.locator('.pantry-bases-edit-save').count();
    assert.equal(saveCount, 5);
    for (let i = 0; i < saveCount; i++) {
      const btn = page.locator('.pantry-bases-edit-save').nth(i);
      const title = (await page.locator('.pantry-bases-edit-card h3').nth(i).innerText()).trim();
      assert.equal(await btn.getAttribute('aria-label'), null);
      const axName = await getAxNameViaCdp(page, '.pantry-bases-edit-save', i);
      assert(axName.startsWith('Save to preview bag'), `Expected "${axName}" to start with visible text`);
      assert.match(axName, new RegExp(`^Save to preview bag\\s*:\\s*${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
    }

    // 5. DinnerNowNextServe inspect step buttons
    await page.goto(origin + '/#/dinner/friday-jollof-fire');
    await page.getByRole('button', { name: 'Start live dinner clock', exact: true }).click();
    await page.locator('.dinner-live-plan__inspect').first().waitFor();
    const inspectCount = await page.locator('.dinner-live-plan__inspect').count();
    assert(inspectCount > 0, 'expected upcoming steps in DinnerNowNextServe');
    for (let i = 0; i < inspectCount; i++) {
      const btn = page.locator('.dinner-live-plan__inspect').nth(i);
      const dish = (await btn.locator('.dinner-live-plan__dish').innerText()).trim();
      const step = (await btn.locator('.dinner-live-plan__step-title').innerText()).trim();
      assert.equal(await btn.getAttribute('aria-label'), null);
      const axName = await getAxNameViaCdp(page, '.dinner-live-plan__inspect', i);
      const visiblePrefix = `${dish} ${step}`;
      assert(axName.startsWith(visiblePrefix), `Expected "${axName}" to start with "${visiblePrefix}"`);
      assert.match(axName, /,\s*inspect step$/);
    }

    await page.close();
  }));
