import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';

const require = createRequire(import.meta.url);
const origin = 'http://127.0.0.1:4212';

test('Recipe reading separates cooking, groceries, and secondary actions', { timeout: 90000 }, async () => {
  const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4212', '--strictPort'], { stdio: 'ignore' });
  let browser;
  try {
    let ready = false;
    for (let i = 0; i < 40 && vite.exitCode === null; i++) {
      try { if ((await fetch(origin)).ok) { ready = true; break; } } catch { /* Preview is starting. */ }
      await delay(250);
    }
    assert(ready && vite.exitCode === null);
    const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
    browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
      ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
      : { channel: 'chrome', headless: true });
    for (const [width, theme] of [[320, 'light'], [390, 'dark'], [1440, 'light']]) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      page.setDefaultTimeout(9000);
      await page.addInitScript(({ theme, width }) => {
        window.print = () => { window.__recipePrintInvoked = true; };
        localStorage.setItem('va-dunu-v2-theme', JSON.stringify(theme));
        if (width === 320) document.documentElement.style.fontSize = '20px';
      }, { width, theme });
      const networkEffects = [];
      await page.route('**/*', route => {
        const req = route.request();
        const url = new URL(req.url());
        if (req.method() !== 'GET' || url.pathname.startsWith('/api/hosting/')) networkEffects.push(req.method() + ' ' + url.pathname);
        if (url.origin !== origin || req.method() !== 'GET') return route.abort();
        if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'Local preview' } });
        return route.continue();
      });
      await page.goto(origin + '/#/recipe/VD-023');
      const reading = page.locator('.recipe-reading');
      await reading.getByRole('heading', { name: /Light Soup/ }).first().waitFor();
      const mainAction = reading.getByRole('button', { name: 'Cook step-by-step' });
      assert.equal(await mainAction.count(), 1);
      const print = reading.getByRole('button', { name: 'Print', exact: true });
      assert.equal(await print.count(), 0);
      await reading.getByText('More recipe actions', { exact: true }).press('Enter');
      await print.waitFor();
      await reading.getByText('More recipe actions', { exact: true }).press('Enter');
      assert.equal(await print.count(), 0);
      for (const [label, headingName] of [['Jump to ingredients','Ingredients'], ['Read the method','Step-by-step method']]) {
        await reading.getByRole('button', { name: label }).press('Enter');
        const target = reading.getByRole('heading', { name: headingName, exact: true });
        assert(await target.evaluate(node => node === document.activeElement));
      }
      await reading.getByRole('button', { name: 'Metric', exact: true }).click();
      assert.equal(await reading.getByRole('button', { name: 'Metric', exact: true }).getAttribute('aria-pressed'), 'true');
      const ingredients = reading.getByRole('heading', { name: 'Ingredients', exact: true });
      const groceries = reading.getByRole('group', { name: 'Grocery tools' });
      assert.equal(await reading.locator('.recipe-detail-hero').getByRole('group', { name: 'Grocery tools' }).count(), 0);
      assert((await groceries.boundingBox()).y > (await ingredients.boundingBox()).y, 'grocery tools belong with ingredient controls');
      await groceries.getByRole('button', { name: 'Build grocery list', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: 'Grocery shopping list' });
      await dialog.waitFor();
      await page.getByRole('button', { name: 'Close grocery shopping list' }).click();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `recipe overflow at ${width}px`);
      await page.goto(origin + '/#/recipe/VD-026');
      await reading.getByRole('complementary', { name: 'Cook’s margin note' }).waitFor();
      await page.goto(origin + '/#/recipe/VD-009');
      await reading.getByRole('heading', { name: 'Party Jollof', exact: true }).first().waitFor();
      if (width === 390) {
        const market = () => page.evaluate(() => JSON.parse(localStorage.getItem('va-dunu-v2-market') || '[]'));
        const add = reading.getByRole('button', { name: 'Add ingredients & view list', exact: true });
        const close = page.getByRole('button', { name: 'Close drawer' });
        await add.click();
        await page.getByRole('checkbox').first().check();
        const before = await market();
        assert(before.length > 0 && before.some(item => item.checked));
        await close.click();
        await add.click();
        assert.deepEqual(await market(), before, 'adding the same batch again saves no duplicate rows');
        await close.click();
        const people = reading.getByRole('group', { name: 'Adjust guest count' });
        await people.getByRole('button', { name: 'More people' }).click();
        await reading.getByText(/Add 13 only if you’re shopping for another batch/).waitFor();
        await reading.getByRole('button', { name: 'View saved list', exact: true }).press('Enter');
        await close.waitFor();
        assert.deepEqual(await market(), before, 'viewing instead preserves the checked item and all saved amounts');
        await close.click();
        await reading.getByRole('button', { name: 'Add a separate batch for 13', exact: true }).click();
        const both = await market();
        assert.deepEqual(both.slice(0,before.length), before);
        assert.equal(both.length, 2 * before.length);
        await close.click();
        await people.getByRole('button', { name: 'Fewer people' }).click();
        await page.goto(origin + '/#/recipe/VD-023');
        await reading.getByRole('button', { name: 'Add ingredients & view list', exact: true }).waitFor();
        assert.equal(await reading.getByRole('button', { name: 'View saved list', exact: true }).count(), 0);
        await page.goto(origin + '/#/recipe/VD-009');
        await reading.getByRole('heading', { name: 'Party Jollof', exact: true }).first().waitFor();
      }

      assert.equal(await reading.locator('.food-steam[data-scene="jollof"]').count(), 1);
      const roastNote = reading.getByRole('complementary', { name: 'Chef’s note: Roast before you blend' });
      const toastNote = reading.getByRole('complementary', { name: 'Chef’s note: Toast the rice before the stock' });
      await roastNote.waitFor();
      await toastNote.waitFor();
      assert.match(await roastNote.locator('..').getByRole('heading', { level: 3 }).innerText(), /Build and taste the simmering stew base/);
      assert.match(await toastNote.locator('..').getByRole('heading', { level: 3 }).innerText(), /Fold in rice once and calibrate liquid/);
      assert.equal(await toastNote.getByText(/hold back the stock/).count(), 1);
      assert.equal(await toastNote.getByRole('link').count(), 0, 'the optional technique has no external reference link');
      assert.equal(await roastNote.getByRole('link').getAttribute('href'), '#/recipe/VD-003');
      assert.equal(await reading.getByRole('button', { name: 'Start 35 min timer' }).count(), 1);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `chef notes overflow at ${width}px`);
      await reading.getByRole('button', { name: 'Box kit express', exact: true }).click();
      assert.equal(await reading.getByRole('complementary', { name: /^Chef’s note:/ }).count(), 0);
      await reading.getByRole('button', { name: 'From scratch', exact: true }).click();
      await toastNote.waitFor();
      const guests = reading.getByRole('group', { name: 'Adjust guest count' });
      await guests.getByRole('button', { name: 'More people' }).click();
      const selectedServings = await guests.locator('span.tabular').innerText();
      await reading.getByRole('button', { name: 'Metric', exact: true }).click();
      const quantities = await reading.locator('.ingredient-qty').allTextContents();
      const ingredientLabels = await reading.locator('.ingredient-main > span:first-child').allInnerTexts();
      assert(quantities.some(quantity => /\b(?:g|ml)\b/.test(quantity)), 'scaled metric quantities');
      await reading.getByText('More recipe actions', { exact: true }).click();
      await print.click();
      assert(await page.evaluate(() => window.__recipePrintInvoked), 'Print opens browser print');
      await reading.getByRole('button', { name: 'Start 35 min timer' }).click();
      await page.getByRole('complementary', { name: 'Active kitchen timers' }).waitFor();

      for (const track of ['From scratch', 'Box kit express']) {
        const inKit = track === 'Box kit express';
        const prepTrack = reading.getByRole('group', { name: 'Scratch or Box Kit' });
        await prepTrack.getByRole('button', { name: track }).click();
        const timing = reading.getByRole('region', { name: 'Dish timing and table details' });
        await timing.getByText(inKit ? 'Estimated time (Meal Kit)' : 'Estimated time (Scratch)', { exact: true }).waitFor();
        const estimateNote = timing.getByText(/^Cook times are estimates/);
        await estimateNote.waitFor();
        await page.emulateMedia({ media: 'print' });
        assert(await estimateNote.isVisible(), 'the same estimate note appears in print');
        if (inKit) await timing.getByText('1 hr', { exact: true }).waitFor();
        assert.equal(await page.locator('.site-header').isVisible(), false, 'site navigation must not print');
        assert.equal(await page.locator('.timer-dock').isVisible(), false, 'floating timers must not print');
        assert.equal(await reading.locator('.kit-upsell-strip').isVisible(), false, 'shop promotion must not print');
        assert.equal(await reading.getByRole('button', { name: 'Cook step-by-step' }).count(), 0);
        await reading.getByRole('heading', { name: inKit ? 'Express box kit walkthrough' : 'Step-by-step method' }).waitFor();
        await reading.getByRole('heading', { name: 'Ingredients', exact: true }).waitFor();
        await reading.getByRole('heading', { name: 'Holding and food safety' }).waitFor();
        const paper = await reading.innerText();
        assert(paper.includes(selectedServings), 'printed recipe retains scaled portions');
        assert(paper.includes('(Metric)'), 'printed recipe retains selected units');
        assert(!paper.includes('Build grocery list'));
        assert(!paper.includes('My cook log'));
        assert.equal(paper.includes('Included in Party Jollof Box Kit'), inKit);
        if (!inKit) {
          assert.deepEqual(await reading.locator('.ingredient-qty').allTextContents(), quantities);
          assert.deepEqual(await reading.locator('.ingredient-main > span:first-child').allInnerTexts(), ingredientLabels);
          await reading.locator('.recipe-print-ingredient-name').getByText(/tomato stew base/i).waitFor();
          await reading.locator('.step-header').getByText('35 min', { exact: true }).waitFor();
          await toastNote.waitFor();
        } else {
          assert.equal(await toastNote.count(), 0);
        }
        await page.emulateMedia({ media: 'screen' });
      }
      await reading.getByRole('button', { name: 'From scratch', exact: true }).click();
      await page.goto(origin + '/#/recipe/VD-029');
      await reading.locator('.food-steam[data-scene="kelewele"]').waitFor({ state: 'attached' });
      await page.goto(origin + '/#/recipe/VD-009');
      const reference = reading.getByRole('tablist', { name: 'Kitchen reference' });
      const tabs = ['Failure modes and rescue', 'Storage, safety, and pairings', 'Culinary rationale', 'My cook log'];
      const tab = name => reference.getByRole('tab', { name, exact: true });
      const assertSelected = async index => {
        const selected = tab(tabs[index]);
        const panel = reading.getByRole('tabpanel', { name: tabs[index], exact: true });
        assert.equal(await reading.getByRole('tabpanel').count(), 1);
        assert.equal(await selected.getAttribute('aria-selected'), 'true');
        assert.equal(await selected.getAttribute('tabindex'), '0');
        assert.equal(await selected.getAttribute('aria-controls'), await panel.getAttribute('id'));
        assert.equal(await selected.evaluate(el => el === document.activeElement), true);
        for (const [i, label] of tabs.entries()) {
          const current = tab(label);
          if (i !== index) assert.equal(await current.getAttribute('tabindex'), '-1');
          assert((await current.boundingBox()).height >= 44, `Reference target at ${width}px needs 44px`);
        }
      };
      await tab(tabs[0]).focus();
      await assertSelected(0);
      await tab(tabs[0]).press('ArrowRight');
      await assertSelected(1);
      await tab(tabs[1]).press('Tab');
      const storagePanel = reading.getByRole('tabpanel', { name: tabs[1] });
      assert.equal(await storagePanel.evaluate(el => el === document.activeElement), true);
      await tab(tabs[1]).press('End');
      await assertSelected(3);
      const notes = reading.getByRole('textbox', { name: 'Kitchen notes', exact: false });
      await notes.fill('Synthetic note, not saved');
      await tab(tabs[3]).press('ArrowRight');
      await assertSelected(0);
      await tab(tabs[0]).press('ArrowLeft');
      await assertSelected(3);
      assert.equal(await notes.inputValue(), 'Synthetic note, not saved');
      await tab(tabs[3]).press('Home');
      await assertSelected(0);
      await tab(tabs[2]).click();
      await assertSelected(2);
      await reading.getByRole('heading', { name: 'Regional and household variations' }).waitFor();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `reference overflow at ${width}px`);
      for (const [id, storage] of [
        ['VD-008', /not shelf-stable/i],
        ['VD-012', /shallow containers.*3 days.*165 F/],
        ['VD-037', /label the cocktail as alcoholic/i],
      ]) {
        await page.goto(origin + '/#/recipe/' + id);
        await reading.getByRole('tab', { name: 'Storage, safety, and pairings', exact: true }).click();
        await reading.getByRole('tabpanel', { name: 'Storage, safety, and pairings' }).getByText(storage).waitFor();
      }
      if (width === 390) {
        await page.evaluate(() => {
          const entry = (id, name, quantity, checked) => ({id,name,checked,sourceLabel:'Sunday batch',
            amountLabel:`${quantity} whole`,marketSection:'Produce',groceryLine:{name,quantity,unit:'whole',countAmount:quantity,
              countUnit:'each',displayAmount:`${quantity} whole`,marketSection:'Produce',sourceLabel:'Sunday batch'}});
          localStorage.setItem('va-dunu-v2-market', JSON.stringify([
            entry('plants','Ripe plantains',24,false), entry('limes','Fresh limes',3,true),
          ]));
        });
        await page.goto(origin + '/');
        await page.getByRole('button', { name: /Open preview bag and fresh list/ }).click();
        await page.getByRole('button', { name: 'Build grocery list', exact: true }).click();
        const groceries = page.getByRole('dialog', { name: 'Grocery shopping list' });
        const count = groceries.getByRole('group', { name: 'Adjust pack quantity for Ripe Yellow Plantains' });
        await count.getByText('24 whole plantains', {exact:true}).waitFor();
        await count.getByRole('button', {name:'Increase Ripe Yellow Plantains packs'}).press('Enter');
        await count.getByText('25 whole plantains', {exact:true}).waitFor();
        await groceries.getByRole('button',{name:'Show text list'}).click();
        const textList = groceries.getByRole('textbox',{name:'Grocery list text'});
        assert.match(await textList.inputValue(), /25 whole plantains/);
        assert.doesNotMatch(await textList.inputValue(), /limes/i);
        await count.getByRole('button', {name:'Decrease Ripe Yellow Plantains packs'}).press('Enter');
        await count.getByText('24 whole plantains', {exact:true}).waitFor();
        assert.match(await textList.inputValue(), /24 whole plantains/);
      }

      // Recipe craft upgrades on VD-009 (batch presets, inline prep check-off, cooked & private notes, base-recipe link)
      await page.evaluate(() => {
        localStorage.removeItem('va-dunu-v2-cooklogs');
        localStorage.removeItem('va-dunu-v2-prep-checks');
      });
      await page.goto(origin + '/#/recipe/VD-009');
      await reading.getByRole('heading', { name: 'Party Jollof', exact: true }).first().waitFor();
      const presets = reading.getByRole('group', { name: 'Quick batch size' });
      await presets.getByRole('button', { name: /2× batch/ }).click();
      await reading.getByRole('group', { name: 'Adjust guest count' }).getByText('24 people', { exact: true }).waitFor();

      const firstCheck = reading.locator('.ingredient-check-btn').first();
      await firstCheck.click();
      assert.equal(await firstCheck.getAttribute('aria-pressed'), 'true');
      await reading.locator('.recipe-prep-status').getByText(/^1 of \d+ prepped$/).waitFor();
      await reading.getByRole('button', { name: 'Clear checked', exact: true }).click();
      assert.equal(await firstCheck.getAttribute('aria-pressed'), 'false');

      const openingCooked = reading.locator('.recipe-opening-toolbar').getByRole('button', { name: 'Mark as cooked', exact: true });
      await openingCooked.click();
      await reading.locator('.recipe-opening-toolbar').getByRole('button', { name: 'Cooked', exact: true }).waitFor();
      const privateCard = reading.getByRole('region', { name: 'My kitchen notes' });
      await privateCard.getByRole('button', { name: 'Add private note', exact: true }).click();
      await privateCard.getByRole('textbox', { name: 'Private recipe note' }).fill('Slightly less salt next batch');
      await privateCard.getByRole('button', { name: 'Save note', exact: true }).click();
      await privateCard.getByText('Slightly less salt next batch', { exact: true }).waitFor();
      const storedLogs = await page.evaluate(() => JSON.parse(localStorage.getItem('va-dunu-v2-cooklogs') || '{}'));
      assert.equal(storedLogs['VD-009']?.notes, 'Slightly less salt next batch');
      await reading.getByRole('tab', { name: 'My cook log', exact: true }).click();
      assert.equal(
        await reading.getByRole('textbox', { name: 'Kitchen notes', exact: false }).inputValue(),
        'Slightly less salt next batch'
      );

      await reading.locator('.ingredient-dependency-link').filter({ hasText: 'Ghana Tomato Stew Base' }).click();
      await reading.getByRole('heading', { name: 'Ghana Tomato Stew Base', exact: true }).first().waitFor();
      assert.equal(new URL(page.url()).hash, '#/recipe/VD-003');
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `craft VD-009 overflow at ${width}px`);

      // Large-batch Bar upgrades on VD-036 (yield label, active/chill split, make ahead, vessel sizing, spirit-on-the-side, base link)
      await page.goto(origin + '/#/recipe/VD-036');
      await reading.getByRole('heading', { name: 'Va Dunu Sobolo Margarita', exact: true }).first().waitFor();
      const margTiming = reading.getByRole('region', { name: 'Dish timing and table details' });
      await margTiming.getByText('12 cocktails', { exact: true }).waitFor();
      await margTiming.getByText(/15 min active · 2 hr chill \/ steep/i).waitFor();
      await margTiming.getByText(/Make ahead:/i).waitFor();

      const barGuide = reading.getByRole('region', { name: 'Large-batch bar guide' });
      await barGuide.getByText(/Estimated batch volume/i).waitFor();
      const baseVessel = await barGuide.locator('.recipe-bar-host-metrics').innerText();
      await reading.getByRole('group', { name: 'Quick batch size' }).getByRole('button', { name: /2× batch/ }).click();
      await reading.getByRole('group', { name: 'Adjust guest count' }).getByText('24 cocktails', { exact: true }).waitFor();
      const doubledVessel = await barGuide.locator('.recipe-bar-host-metrics').innerText();
      assert.notEqual(doubledVessel, baseVessel, 'doubling cocktail batch should update vessel/volume sizing');

      await barGuide.getByRole('button', { name: 'Zero-proof base + spirit on the side', exact: true }).click();
      await reading.getByRole('heading', { name: 'Zero-proof pitcher base', exact: true }).waitFor();
      await reading.getByRole('heading', { name: 'Spirit station on the side', exact: true }).waitFor();
      await reading.locator('.ingredient-pour-note').first().waitFor();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `bar VD-036 overflow at ${width}px`);

      await reading.locator('.ingredient-dependency-link').filter({ hasText: 'Sobolo Concentrate' }).click();
      await reading.getByRole('heading', { name: 'Sobolo Concentrate', exact: true }).first().waitFor();
      assert.equal(new URL(page.url()).hash, '#/recipe/VD-008');

      // Non-linear potent spice caution on VD-037 at 2x
      await page.goto(origin + '/#/recipe/VD-037');
      await reading.getByRole('heading', { name: 'Smoke in the Garden', exact: true }).first().waitFor();
      await reading.getByRole('group', { name: 'Quick batch size' }).getByRole('button', { name: /2× batch/ }).click();
      await reading.getByRole('group', { name: 'Adjust guest count' }).getByText('16 cocktails', { exact: true }).waitFor();
      const cautions = await reading.locator('.ingredient-scale-caution').allInnerTexts();
      assert(cautions.length >= 2, `Expected potent spice cautions on VD-037 at 2x, got ${cautions.length}`);
      assert(cautions.some(text => /Concentrated spice/i.test(text)));
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `bar VD-037 overflow at ${width}px`);

      assert.deepEqual(networkEffects, []);
      await page.close();
    }
  } finally {
    await browser?.close();
    if (vite.exitCode === null) { vite.kill(); await once(vite, 'exit'); }
  }
});
