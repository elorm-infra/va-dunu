import assert from 'node:assert/strict';
import test from 'node:test';
import { withViteBrowser } from './lib/browser-test-harness.mjs';

const clip = '/audio/pronunciations/phrase-woezo-va-du-nu.mp3';

test('Atlas keeps shared Ghana geography across all food stories, offline', { timeout: 60000 }, () =>
  withViteBrowser(async ({ browser, origin, isolate }) => {
    const atlas = origin + '/#/atlas';

    for (const [width, height, mode] of [[320, 640, 'light'], [390, 844, 'dark'], [1440, 844, 'light']]) {
      const context = await browser.newContext({ viewport: { width, height }, colorScheme: mode, reducedMotion: 'reduce', serviceWorkers: 'block' });
      let audioRequests = 0;
      let blockAudio = false;
      const writes = await isolate(context, {
        stubApi: false,
        onAllowedRequest: async (route, _request, url) => {
          if (url.pathname === clip) {
            audioRequests++;
            if (blockAudio) {
              await route.abort();
              return true;
            }
          }
          return false;
        },
      });
      const page = await context.newPage();
      page.setDefaultTimeout(9000);
      await page.addInitScript(theme => localStorage.setItem('va-dunu-v2-theme', JSON.stringify(theme)), mode);
      await page.goto(atlas);
      const start = page.getByRole('region', { name: 'Where the lagoon meets the table' });
      await start.waitFor();
      const cook = start.getByRole('button', { name: 'Cook fetri detsi' });
      const hear = start.getByRole('button', { name: 'Hear the welcome' });
      const box = await cook.boundingBox();
      assert(box && box.height >= 44 && box.y + box.height <= height, `recipe available in the first viewport at ${width}px`);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      assert.equal(audioRequests, 0, 'welcome does not autoplay');

      if (width === 320 || width === 390) {
        const audit = await page.evaluate(() => {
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
          const seaLabel = document.querySelector('.ghana-map-sea');
          const seaFontSize = seaLabel ? parseFloat(getComputedStyle(seaLabel).fontSize) : 13;
          return { undersizedControls, smallText, seaFontSize };
        });
        assert.deepEqual(audit.undersizedControls, [], `all visible Atlas controls >= 44px at ${width}px`);
        assert.deepEqual(audit.smallText, [], `all visible Atlas text >= 13px at ${width}px`);
        assert(audit.seaFontSize >= 13, `Ghana map sea label >= 13px at ${width}px (got ${audit.seaFontSize})`);
      }

      if (width === 390) {
        await hear.press('Enter');
        await start.getByRole('button', { name: 'Pause welcome' }).waitFor();
        assert(audioRequests > 0, 'plays the existing Volta clip');
        await page.reload();
        blockAudio = true;
        await hear.click();
        await start.getByRole('status').filter({ hasText: 'Audio is unavailable' }).waitFor();
        await start.getByText('Welcome · Come and eat!', { exact: false }).waitFor();
      }

      const mapTitle = page.getByRole('heading', { name: 'Explore Ghana’s culinary regions' });
      await start.getByRole('button', { name: 'Explore the map' }).press('Enter');
      assert(await mapTitle.evaluate(heading => heading === document.activeElement));
      const boundaryMap = page.getByRole('region', { name: 'Ghana administrative geography' });
      const findRegion = boundaryMap.getByRole('combobox', { name: 'Find a region' });
      assert.equal(await boundaryMap.locator('path[data-region-code]').count(), 16);
      assert.equal(await findRegion.inputValue(), 'GH14', 'story opens with Volta highlighted');
      assert.equal(await findRegion.locator('option').filter({ hasText: /^North East$/ }).count(), 1);
      assert.equal(await boundaryMap.locator('.ghana-region.is-highlighted').getAttribute('data-region-code'), 'GH14');
      assert(await boundaryMap.getByRole('link', { name: /Ghana Statistical Service/ }).isVisible());
      await context.setOffline(true);
      await findRegion.selectOption({ label: 'Oti' });
      assert.equal(await boundaryMap.locator('.ghana-region.is-highlighted').getAttribute('data-region-code'), 'GH10');
      const accraPin = boundaryMap.getByRole('button', { name: 'Open Accra food story' });
      await accraPin.press('Enter');
      assert.equal(await accraPin.getAttribute('aria-pressed'), 'true');
      assert(await accraPin.evaluate(pin => pin === document.activeElement), 'pin keeps focus after changing stories');
      assert.equal(await findRegion.inputValue(), 'GH07');
      const sourcePaths = await boundaryMap.locator('path[data-region-code]').evaluateAll(paths => paths.map(path => path.getAttribute('d')));
      const assertSameMap = async () => {
        assert.deepEqual(await boundaryMap.locator('path[data-region-code]').evaluateAll(paths => paths.map(path => path.getAttribute('d'))), sourcePaths);
        assert.equal(await boundaryMap.getByRole('link', { name: /Ghana Statistical Service/ }).count(), 1);
        assert.equal(await page.locator('svg.atlas-svg').count(), 0, 'no older sketch is rendered');
      };
      await page.getByRole('button', { name: 'Spice Trails', exact: true }).press('Enter');
      const trails = page.getByRole('region', { name: 'From harvest to pot' });
      await trails.getByRole('combobox', { name: 'Choose an ingredient trail' }).selectOption('trail-dawadawa');
      await trails.getByText('Tamale & Bolgatanga', { exact: true }).waitFor();
      await trails.getByText(/not measured routes/).waitFor();
      assert.equal(await findRegion.inputValue(), 'GH08');
      await assertSameMap();

      await page.getByRole('button', { name: 'Flavor Notes', exact: true }).press('Enter');
      await page.getByText(/not a measurement or a flavor boundary/).waitFor();
      assert.equal(await page.getByText(/Choropleth|Flavor fingerprint/).count(), 0);
      await assertSameMap();

      await page.getByRole('button', { name: 'Festivals', exact: true }).press('Enter');
      await page.getByText(/not an event listing or a mapped venue/).waitFor();
      const festivalNotes = page.getByRole('region', { name: 'Festival notes', exact: true });
      const festivalSwitches = page.getByRole('group', { name: 'Regions quick switch' });
      await festivalSwitches.getByRole('button', { name: 'Ashanti', exact: true }).press('Enter');
      await festivalNotes.getByRole('heading', { name: 'Akwasidae', exact: true }).waitFor();
      await festivalNotes.getByRole('heading', { name: 'Akuapem Odwira', exact: true }).waitFor();
      await festivalNotes.getByText('Annual observance · Akuapem', { exact: true }).waitFor();
      assert.equal(await festivalNotes.getByRole('link').count(), 2);
      await festivalSwitches.getByRole('button', { name: 'Fante', exact: true }).press('Enter');
      await festivalNotes.getByRole('heading', { name: 'Edina Bakatue', exact: true }).waitFor();
      await festivalNotes.getByRole('heading', { name: 'Oguaa Fetu Afahye', exact: true }).waitFor();
      await festivalNotes.getByText(/Benya Lagoon/).waitFor();
      await festivalNotes.getByText(/Fosu Lagoon/).waitFor();
      assert.equal(await festivalNotes.getByRole('link').count(), 2);
      await boundaryMap.getByRole('button', { name: 'Open Ho food story' }).press('Enter');
      assert.equal(await findRegion.inputValue(), 'GH14');
      await assertSameMap();

      await page.getByRole('button', { name: 'Diaspora Bridge', exact: true }).press('Enter');
      const diaspora = page.getByRole('region', { name: 'Ghanaian tables abroad' });
      assert.equal(await diaspora.getByRole('listitem').count(), 5);
      await diaspora.getByText(/not delivery areas or routes/).waitFor();
      assert.equal(await findRegion.inputValue(), '');
      await assertSameMap();
      await page.getByRole('button', { name: 'Back to Ghana', exact: true }).press('Enter');
      assert.equal(await findRegion.inputValue(), 'GH14');
      await assertSameMap();
      await context.setOffline(false);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      if (process.env.ATLAS_SCREENSHOT_DIR && width !== 320) {
        await boundaryMap.screenshot({ path: `${process.env.ATLAS_SCREENSHOT_DIR}/atlas-boundaries-${width}.png` });
      }
      const switches = page.getByRole('group', { name: 'Regions quick switch' });
      await switches.getByRole('button', { name: 'Accra', exact: true }).press('Enter');
      assert.equal(await switches.getByRole('button', { name: 'Accra', exact: true }).getAttribute('aria-pressed'), 'true');
      await page.getByRole('heading', { name: 'Greater Accra & Ga Coast' }).waitFor();
      await page.getByText(/Prime Meridian crosses nearby Tema, east of Accra/).waitFor();
      await cook.press('Enter');
      await page.waitForURL(url => url.hash === '#/recipe/VD-026');
      await page.getByRole('heading', { name: /Fetri Detsi/ }).first().waitFor();
      await page.goBack();
      await start.waitFor();
      await page.waitForFunction(() => document.activeElement?.id === 'atlas-return-volta-lead');
      assert.equal(await findRegion.inputValue(), 'GH07', 'return keeps the selected map region');
      const languages = page.getByRole('region', { name: 'Languages of the Ghana table' });
      const soundboard = languages.getByRole('group', { name: 'Six languages to explore' });
      const filters = languages.getByRole('group', { name: 'Filter glossary by language' });
      const query = languages.getByRole('searchbox', { name: 'Search Ghanaian culinary terms' });
      const examples = [['Ewe', 'Va ɖu nu!'], ['Twi', 'Akwaaba'], ['Ga', 'Shito'],
        ['Hausa', 'Waakye'], ['Fante', 'Dokono'], ['Nzema', 'Akyɛkɛ']];
      await languages.getByText(/generated pronunciation guide/).waitFor();
      assert.equal(await soundboard.locator('.atlas-welcome-tile').count(), examples.length);
      assert.equal(await soundboard.getByRole('button').count(), examples.length);
      for (const [language, word] of examples) {
        assert(await soundboard.locator('.atlas-welcome-tile').filter({ hasText: language }).getByText(word, { exact: true }).isVisible());
      }
      for (const [language, word] of examples) {
        const filter = filters.getByRole('button', { name: language, exact: true });
        await filter.press('Enter');
        assert.equal(await filter.getAttribute('aria-pressed'), 'true');
        assert.equal(await soundboard.count(), 0, 'overview does not override the filter');
        assert(await languages.getByRole('heading', { name: word, exact: true }).isVisible());
        if (language === 'Fante') assert.equal(await languages.getByRole('button', { name: 'Listen to Dokono' }).count(), 1);
        if (language === 'Ga') {
          await languages.getByRole('heading', { name: 'Komi', exact: true }).waitFor();
          assert.equal(await languages.getByRole('heading', { name: 'Dokono', exact: true }).count(), 0);
          assert.equal(await languages.getByRole('button', { name: 'Listen to Komi' }).count(), 1);
        }
        const otherWord = language === 'Ewe' ? 'Shito' : 'Va ɖu nu!';
        assert.equal(await languages.getByRole('heading', { name: otherWord, exact: true }).count(), 0);
      }
      await query.fill('no term matches this');
      await languages.getByText('No terms match.', { exact: false }).waitFor();
      await query.fill('');
      await filters.getByRole('button', { name: 'All', exact: true }).press('Enter');
      await soundboard.waitFor();

      const spiceLens = page.getByRole('button', { name: 'Spice Trails', exact: true });
      await spiceLens.press('Enter');
      const chooser = trails.getByRole('combobox', { name: 'Choose an ingredient trail' });
      await chooser.selectOption('trail-dawadawa');
      const trailCook = trails.getByRole('button', { name: 'Cook dish', exact: true });
      await trailCook.press('Enter');
      await page.waitForURL(url => url.hash === '#/recipe/VD-031');
      await page.getByRole('heading', { name: /Chichinga/, level: 1 }).first().waitFor();
      await page.goBack();
      await page.waitForFunction(() => document.activeElement?.id === 'atlas-return-trail-lens');
      assert.equal(await spiceLens.getAttribute('aria-pressed'), 'true');
      assert.equal(await chooser.inputValue(), 'trail-dawadawa');
      assert.equal(await findRegion.inputValue(), 'GH08');

      const hausa = filters.getByRole('button', { name: 'Hausa', exact: true });
      await hausa.press('Enter');
      await query.fill('Waakye');
      const term = languages.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Waakye', exact: true }) });
      await term.getByRole('button', { name: /^Cook Waakye/ }).press('Enter');
      await page.waitForURL(url => url.hash === '#/recipe/VD-010');
      await page.getByRole('heading', { name: /Waakye/, level: 1 }).first().waitFor();
      await page.goBack();
      await page.waitForFunction(() => document.activeElement?.id === 'atlas-return-term-Waakye');
      assert.equal(await hausa.getAttribute('aria-pressed'), 'true');
      assert.equal(await query.inputValue(), 'Waakye');
      assert.equal(await chooser.inputValue(), 'trail-dawadawa');
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));

      assert.deepEqual(writes, []);
      await context.close();
    }
  }));

test('Atlas and RecipeDetailView unify stop toggles, Volta overlap isolation, and navigation cleanup', { timeout: 60000 }, () =>
  withViteBrowser(async ({ browser, origin, isolate }) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    const writes = await isolate(context, { stubApi: false });
    const page = await context.newPage();
    page.setDefaultTimeout(9000);

    await page.addInitScript(() => {
      window.__speechAudit = {
        audioInstances: [],
        cancelCalls: 0,
      };
      class MockAudio {
        constructor(src) {
          this.src = src;
          this.paused = true;
          this.currentTime = 0;
          this.pauseCalls = 0;
          window.__speechAudit.audioInstances.push(this);
        }
        play() {
          this.paused = false;
          return Promise.resolve();
        }
        pause() {
          this.paused = true;
          this.pauseCalls += 1;
        }
        load() {}
      }
      window.Audio = MockAudio;
      Object.defineProperty(window, 'speechSynthesis', {
        configurable: true,
        value: {
          cancel() {
            window.__speechAudit.cancelCalls += 1;
          },
          speak() {},
          getVoices() { return []; },
        },
      });
    });

    await page.goto(origin + '/#/atlas');
    const start = page.getByRole('region', { name: 'Where the lagoon meets the table' });
    await start.waitFor();

    // 1. Start Volta welcome audio, then trigger an Atlas glossary clip -> Volta pauses and resets to 0.
    const hearBtn = start.getByRole('button', { name: 'Hear the welcome' });
    await hearBtn.click();
    await start.getByRole('button', { name: 'Pause welcome' }).waitFor();
    const voltaStateBefore = await start.locator('audio').evaluate((el) => ({ paused: el.paused }));
    assert.equal(voltaStateBefore.paused, false, 'Volta welcome audio should be playing');

    const firstGlossaryBtn = page.locator('.atlas-glossary-card button.icon-control').first();
    await firstGlossaryBtn.click();
    assert.equal(await firstGlossaryBtn.getAttribute('aria-pressed'), 'true');
    await start.getByRole('button', { name: 'Hear the welcome' }).waitFor();
    const voltaStateAfter = await start.locator('audio').evaluate((el) => ({
      paused: el.paused,
      currentTime: el.currentTime,
    }));
    assert.equal(voltaStateAfter.paused, true, 'Starting Atlas pronunciation must pause Volta welcome audio');
    assert.equal(voltaStateAfter.currentTime, 0, 'Volta welcome audio must reset to 0 when stopped externally');

    // 2. Re-clicking the active glossary button stops playback and resets aria-pressed.
    const cancelsBeforeStop = await page.evaluate(() => window.__speechAudit.cancelCalls);
    await firstGlossaryBtn.click();
    assert.equal(await firstGlossaryBtn.getAttribute('aria-pressed'), 'false');
    const cancelsAfterStop = await page.evaluate(() => window.__speechAudit.cancelCalls);
    assert(cancelsAfterStop > cancelsBeforeStop, 'Re-clicking active glossary button must call stopSpeech');

    // 3. Greeting button and welcome tiles expose aria-pressed and toggle off on re-click.
    const greetingBtn = page.locator('.atlas-greeting-btn').first();
    assert.equal(await greetingBtn.getAttribute('aria-pressed'), 'false');
    await greetingBtn.click();
    assert.equal(await greetingBtn.getAttribute('aria-pressed'), 'true');
    await greetingBtn.click();
    assert.equal(await greetingBtn.getAttribute('aria-pressed'), 'false');

    const welcomeTile = page.locator('.atlas-welcome-tile').first();
    assert.equal(await welcomeTile.getAttribute('aria-pressed'), 'false');
    await welcomeTile.click();
    assert.equal(await welcomeTile.getAttribute('aria-pressed'), 'true');

    // 4. Starting Volta welcome clears active Atlas speaking state.
    await start.getByRole('button', { name: 'Hear the welcome' }).click();
    await start.getByRole('button', { name: 'Pause welcome' }).waitFor();
    assert.equal(await welcomeTile.getAttribute('aria-pressed'), 'false');

    // 5. Navigating away from Atlas stops speech on unmount.
    const cancelsBeforeAtlasNav = await page.evaluate(() => window.__speechAudit.cancelCalls);
    await start.getByRole('button', { name: 'Cook fetri detsi' }).click();
    await page.waitForURL((url) => url.hash === '#/recipe/VD-026');
    await page.getByRole('heading', { name: /Fetri Detsi/, level: 1 }).first().waitFor();
    const cancelsAfterAtlasNav = await page.evaluate(() => window.__speechAudit.cancelCalls);
    assert(cancelsAfterAtlasNav > cancelsBeforeAtlasNav, 'Leaving Atlas must stop active speech');

    // 6. RecipeDetailView PronounceButton toggles Listen -> Stop -> Listen and cleans up on navigation.
    const dishBtn = page.locator('.recipe-opening-language button.icon-control').first();
    assert.equal(await dishBtn.getAttribute('aria-pressed'), 'false');
    await dishBtn.click();
    assert.equal(await dishBtn.getAttribute('aria-pressed'), 'true');
    await dishBtn.click();
    assert.equal(await dishBtn.getAttribute('aria-pressed'), 'false');

    await dishBtn.click();
    assert.equal(await dishBtn.getAttribute('aria-pressed'), 'true');
    const cancelsBeforeRecipeNav = await page.evaluate(() => window.__speechAudit.cancelCalls);
    await page.getByRole('button', { name: 'Back to recipes' }).click();
    await page.waitForURL((url) => url.hash !== '#/recipe/VD-026');
    const cancelsAfterRecipeNav = await page.evaluate(() => window.__speechAudit.cancelCalls);
    assert(cancelsAfterRecipeNav > cancelsBeforeRecipeNav, 'Leaving RecipeDetailView must stop active speech');

    assert.deepEqual(writes, []);
    await context.close();
  }));

