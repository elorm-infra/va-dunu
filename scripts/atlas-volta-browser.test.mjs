import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';

const require = createRequire(import.meta.url);
const origin = 'http://127.0.0.1:4192';
const atlas = origin + '/#/atlas';
const clip = '/audio/pronunciations/phrase-woezor-va-du-nu.mp3';

test('Atlas keeps shared Ghana geography across all food stories, offline', { timeout: 60000 }, async () => {
  const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4192', '--strictPort'], { stdio: 'ignore' });
  let browser;
  try {
    let ready = false;
    for (let attempt = 0; attempt < 45 && vite.exitCode === null; attempt++) {
      try { if ((await fetch(origin)).ok) { ready = true; break; } } catch { /* Starting. */ }
      await delay(200);
    }
    assert(ready && vite.exitCode === null, 'fresh Atlas preview not available');
    const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
    browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
      ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
      : { channel: 'chrome', headless: true });

    for (const [width, height, mode] of [[320, 640, 'light'], [390, 844, 'dark'], [1440, 844, 'light']]) {
      const context = await browser.newContext({ viewport: { width, height }, colorScheme: mode, reducedMotion: 'reduce', serviceWorkers: 'block' });
      let audioRequests = 0;
      let blockAudio = false;
      const writes = [];
      await context.route('**/*', route => {
        const request = route.request();
        const url = new URL(request.url());
        if (request.method() !== 'GET') writes.push(request.method());
        if (url.origin !== origin || request.method() !== 'GET') return route.abort();
        if (url.pathname === clip) {
          audioRequests++;
          if (blockAudio) return route.abort();
        }
        return route.continue();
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
        if (language === 'Fante') assert.equal(await languages.getByRole('button', { name: 'Pronounce Dokono' }).count(), 1);
        if (language === 'Ga') {
          await languages.getByRole('heading', { name: 'Komi', exact: true }).waitFor();
          assert.equal(await languages.getByRole('heading', { name: 'Dokono', exact: true }).count(), 0);
          assert.equal(await languages.getByRole('button', { name: 'Pronounce Komi' }).count(), 1);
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
  } finally {
    await browser?.close();
    if (vite.exitCode === null && vite.signalCode === null) {
      const exited = once(vite, 'exit');
      vite.kill();
      await exited;
    }
  }
});
