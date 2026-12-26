import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EXPO_MOUNT as mount, EXPO_ORIGIN as origin, openExpoBrowser } from './lib/browser-test-harness.mjs';

test('Expo shared navigation works on a narrow screen', { timeout: 60000 }, async () => {
  const { browser, context, writes } = await openExpoBrowser({ width: 320, height: 640 }, 'dark');
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    await page.goto(origin + mount + '/');
    for (const [name, path, heading] of [
      ['Dinner clock', '/clock', 'Friday Party Jollof & Fire Table'],
      ['Explore', '/explore', 'Atlas'],
      ['Shop', '/forge', 'Inspect Box & Sizes'],
      ['Host & chefs', '/partners', 'Va Dunu Hosting'],
      ['Cook', '/', 'Cook Ghana anywhere'],
    ]) {
      const tab = page.getByRole('tab', { name }).or(page.getByRole('link', { name })).first();
      const tabTarget = await tab.boundingBox();
      assert.ok(tabTarget && tabTarget.width >= 44 && tabTarget.height >= 44, JSON.stringify(tabTarget));
      await tab.click();
      await page.waitForURL(url => url.pathname.replace(/\/$/, '') === (mount + path).replace(/\/$/, ''));
      await page.getByText(heading, { exact: true }).first().waitFor();
    }

    // Reach Atlas and Pantry within two taps from Explore
    await page.getByRole('tab', { name: 'Explore' }).or(page.getByRole('link', { name: 'Explore' })).first().click();
    await page.waitForURL(url => url.pathname.replace(/\/$/, '') === mount + '/explore');
    await page.getByRole('button', { name: /^Atlas\./ }).click();
    await page.waitForURL(url => url.pathname === mount + '/atlas');
    await page.getByText('Culinary atlas of Ghana', { exact: true }).waitFor();
    await page.goBack();
    await page.waitForURL(url => url.pathname.replace(/\/$/, '') === mount + '/explore');
    await page.getByRole('button', { name: /^Pantry\./ }).click();
    await page.waitForURL(url => url.pathname === mount + '/pantry');
    await page.getByText('Ghanaian pantry and techniques', { exact: true }).waitFor();
    await page.goBack();
    await page.waitForURL(url => url.pathname.replace(/\/$/, '') === mount + '/explore');
    await page.getByRole('tab', { name: 'Cook' }).or(page.getByRole('link', { name: 'Cook' })).first().click();
    await page.waitForURL(url => url.pathname.replace(/\/$/, '') === mount);

    const bag = page.getByRole('button', { name: 'Open bag (0 items)', exact: true });
    assert.equal(await page.getByRole('button', { name: 'Scan Box Kit QR code', exact: true }).count(), 0);
    const rect = await bag.boundingBox();
    assert.ok(rect && rect.width >= 44 && rect.height >= 44 && rect.x + rect.width <= 320, JSON.stringify(rect));
    await bag.getByText('0', { exact: true }).waitFor();
    await bag.press('Enter');
    await page.getByText('Your Va Dunu preview bag is empty', { exact: true }).waitFor();
    await page.getByText('Close', { exact: true }).click();
    await page.waitForURL(url => url.pathname.replace(/\/$/, '') === mount);
    assert.deepEqual(writes, []);
  } finally {
    await browser.close();
  }
});

test('Expo scanner and closed Hosting preview explain next steps at 320px', { timeout: 60000 }, async () => {
  const { browser, context, writes } = await openExpoBrowser({ width: 320, height: 640 });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const open = (path) => page.goto(origin + mount + path);
    await open('/scan');
    const scans = [];
    await context.route('**/batches/**', async route => {
      scans.push(new URL(route.request().url()).pathname);
      await route.abort();
    });
    await page.getByText('Lid verification isn’t open yet', { exact: true }).waitFor();
    assert.equal(await page.getByRole('textbox', { name: 'Lid batch code', exact: true }).count(), 0);
    assert.equal(await page.getByRole('button', { name: 'Allow Camera Access', exact: true }).count(), 0);
    assert.deepEqual(scans, []);

    const directScan = await context.newPage();
    await directScan.goto(origin + mount + '/scan');
    await directScan.getByRole('button', { name: 'Close', exact: true }).click();
    await directScan.waitForURL(url => url.pathname.replace(/\/$/, '') === mount);
    await directScan.close();

    await open('/partners');
    await page.getByText('Choose a city', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Washington DC', exact: true }).click();
    await page.getByText('Potomac Gold Kitchen', { exact: true }).click();
    await page.waitForURL(url => url.pathname.startsWith(mount + '/partner/'));
    await page.getByText('Illustrative profile only', { exact: true }).waitFor();
    await page.goBack();
    await page.waitForURL(url => url.pathname === mount + '/partners');
    await page.getByRole('button', { name: 'Washington DC', exact: true }).click();
    await page.getByRole('button', { name: 'Increase Guests', exact: true }).click();
    await page.getByRole('textbox', { name: 'Date (optional)', exact: true }).fill('2027-01-23');
    await page.getByRole('button', { name: 'View my plan', exact: true }).click();
    await page.getByText(/My Va Dunu gathering plan.*not a booking/s).filter({ hasText: '13 guests' }).filter({ hasText: '2027-01-23' }).waitFor();
    await page.getByRole('button', { name: 'Explore Chef Studio', exact: true }).click();
    await page.waitForURL(url => url.pathname === mount + '/chef-studio');
    await page.getByText('Professional access is not open yet', { exact: true }).waitFor();
    assert.deepEqual(writes, []);
  } finally {
    await browser.close();
  }
});

test('Expo grocery pack controls are operable without an external store request', { timeout: 60000 }, async () => {
  const { browser, context, writes } = await openExpoBrowser({ width: 320, height: 640 });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    await page.goto(origin + mount + '/grocery?requestId=expired');
    await page.getByText('No grocery list open', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Open Fresh List', exact: true }).click();
    await page.waitForURL(url => url.pathname === mount + '/bag' && url.searchParams.get('tab') === 'market');
    await page.goto(origin + mount + '/recipe/VD-023');
    await page.getByRole('button', { name: 'Build grocery list', exact: true }).click();
    await page.waitForURL(url => url.pathname === mount + '/grocery');
    await page.getByText('Share or copy list', { exact: true }).waitFor();

    const use = async (control, key = 'Enter') => {
      await control.scrollIntoViewIfNeeded();
      const box = await control.boundingBox();
      assert.ok(box && box.width >= 44 && box.height >= 44 && box.x >= 0 && box.x + box.width <= 320, JSON.stringify(box));
      await control.press(key);
    };
    const included = page.getByRole('checkbox', { checked: true }).first();
    await included.waitFor();
    const name = (await included.getAttribute('aria-label')).slice('Include '.length);
    const copyCard = page.getByText('Share or copy list', { exact: true }).locator('..');
    // Text list is collapsed by default; expand it via Show text list
    const showTextBtn = page.getByRole('button', { name: 'Show text list', exact: true });
    assert.equal(await showTextBtn.getAttribute('aria-expanded'), 'false');
    await use(showTextBtn);
    const hideTextBtn = page.getByRole('button', { name: 'Hide text list', exact: true });
    await hideTextBtn.waitFor();
    assert.equal(await hideTextBtn.getAttribute('aria-expanded'), 'true');
    const initialListText = await copyCard.innerText();
    assert.match(initialListText, /Light Soup/i);
    assert.match(initialListText, /Supermarket groceries/);
    assert.match(initialListText, /\(Recipe needs [^)]+\)/);
    assert.ok(initialListText.includes(`- ${name}: `), initialListText);

    // One-tap Share list copies via clipboard on web and announces status
    await page.evaluate(() => {
      window.__copiedText = null;
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (text) => {
            window.__copiedText = text;
          },
        },
      });
    });
    await use(page.getByRole('button', { name: 'Share list', exact: true }));
    await page.getByText('Grocery list copied.', { exact: true }).waitFor();
    assert.ok((await page.evaluate(() => window.__copiedText))?.includes(`- ${name}: `));

    const checkbox = page.getByRole('checkbox', { name: 'Include ' + name, exact: true });
    await use(checkbox, 'Space');
    assert.equal(await checkbox.getAttribute('aria-checked'), 'false');
    assert.equal((await copyCard.innerText()).includes(`- ${name}: `), false);
    await use(checkbox, 'Space');
    assert.equal(await checkbox.getAttribute('aria-checked'), 'true');
    assert.equal((await copyCard.innerText()).includes(`- ${name}: `), true);

    const up = page.getByRole('button', { name: 'Increase ' + name + ' pack count, currently ' });
    const count = Number((await up.getAttribute('aria-label')).split(' ').at(-1));
    await use(up);
    assert.ok((await copyCard.innerText()).includes(`- ${name}: ${count + 1} `), await copyCard.innerText());

    const provider = page.getByRole('button', { name: 'Walmart Grocery', exact: true });
    await use(provider);
    assert.equal(await provider.getAttribute('aria-pressed'), 'true');
    await page.getByRole('button', { name: 'Search Walmart Grocery', exact: true }).waitFor();

    // Reloading /grocery restores active list, pack count override, and selected retailer
    await page.reload();
    await page.getByText('Share or copy list', { exact: true }).waitFor();
    assert.equal(await page.getByText('No grocery list open', { exact: true }).count(), 0);
    assert.equal(
      await page.getByRole('button', { name: 'Increase ' + name + ' pack count, currently ' + (count + 1), exact: true }).count(),
      1
    );
    await page.getByRole('button', { name: 'Search Walmart Grocery', exact: true }).waitFor();

    const down = page.getByRole('button', { name: 'Decrease ' + name + ' pack count, currently ' + (count + 1), exact: true });
    await use(down);
    assert.equal(await page.getByRole('button', { name: 'Increase ' + name + ' pack count, currently ' + count, exact: true }).count(), 1);

    // Adding a specialty item triggers View bag toast and updates header Bag shortcut
    const addSpecialty = page.getByRole('button', { name: 'Add to Va Dunu Bag', exact: true }).first();
    await use(addSpecialty);
    await page.getByRole('button', { name: 'View bag', exact: true }).waitFor();
    const headerBag = page.getByRole('button', { name: 'Open bag (1 item)', exact: true });
    await headerBag.waitFor();
    await headerBag.click();
    await page.waitForURL(url => url.pathname === mount + '/bag' && url.searchParams.get('tab') === 'bag');
    await page.getByText('Item estimate', { exact: false }).waitFor();

    // Return to grocery list and verify unchecking all items disables store search
    await page.goBack();
    await page.getByText('Share or copy list', { exact: true }).waitFor();
    const boxes = page.getByRole('checkbox', { checked: true });
    const checkedCount = await boxes.count();
    for (let i = 0; i < checkedCount; i++) await use(boxes.first(), 'Space');
    assert.equal(await boxes.count(), 0);
    assert.equal(await page.getByRole('button', { name: 'Search Walmart Grocery', exact: true }).isDisabled(), true);
    assert.deepEqual(writes, []);
  } finally {
    await browser.close();
  }
});

test('Expo export recovers from invalid detail links and opens only the requested items', { timeout: 90000 }, async () => {
  const { browser, context, writes } = await openExpoBrowser();
  try {

    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const open = (path) => page.goto(origin + mount + path);
    const unavailable = page.getByRole('heading', { name: 'Screen not found', exact: true });
    for (const [path, reason] of [
      ['/recipe/VD-039', 'recipe'],
      ['/cook/VD-039', 'recipe'],
      ['/recipe/NO-SUCH-DISH', 'recipe'],
      ['/recipe/constructor', 'recipe'],
      ['/cook/KIT-JOLLOF', 'recipe'],
      ['/kit/FORGE-01', 'kit'],
      ['/kit/NO-SUCH-KIT', 'kit'],
      ['/forge/NO-SUCH-SKU', null],
      ['/no-such-screen', null],
    ]) {
      await open(path);
      await unavailable.waitFor();
      if (reason) await page.getByText(new RegExp('This ' + reason + ' link is no longer available')).waitFor();
      assert.equal(await page.getByRole('button', { name: /Cook step-by-step|Start timer/i }).count(), 0);
    }
    await page.getByRole('button', { name: 'Return to Cook', exact: true }).click();
    await page.waitForURL(url => url.pathname.replace(/\/$/, '') === mount);

    // The home launcher carries the exact chosen recipe, track and servings.
    await open('/');
    await page.getByRole('button', { name: 'Waakye', exact: true }).click();
    assert.equal(await page.getByRole('button', { name: 'Waakye', exact: true }).getAttribute('aria-pressed'), 'true');
    await page.getByRole('button', { name: 'Increase People eating', exact: true }).click();
    await page.getByRole('button', { name: 'Box kit', exact: true }).click();
    await page.getByRole('button', { name: 'Cook Waakye', exact: true }).click();
    await page.waitForURL(url => url.pathname === mount + '/recipe/VD-010'
      && url.searchParams.get('guests') === '7' && url.searchParams.get('mode') === 'kit');

    await open('/');
    const search = page.getByRole('textbox', { name: 'Search Ghanaian meals or ingredients' });
    await search.fill('qzz-not-a-dish');
    await page.getByText('No matching recipes', { exact: true }).waitFor();
    const clear = page.getByRole('button', { name: 'Clear recipe search', exact: true });
    await clear.scrollIntoViewIfNeeded();
    const clearTarget = await clear.boundingBox();
    assert.ok(clearTarget && clearTarget.width >= 44 && clearTarget.height >= 44);
    await clear.press('Enter');
    assert.equal(await search.inputValue(), '');
    await search.fill('prekese');
    await page.getByRole('button', { name: /Light Soup/ }).first().waitFor();
    await clear.click();
    await page.getByRole('button', { name: 'Cook with what you have', exact: true }).click();
    const rice = page.getByRole('button', { name: 'Rice', exact: true });
    await rice.press('Enter');
    assert.equal(await rice.getAttribute('aria-pressed'), 'true');
    const usesRice = page.getByText(/^Uses Rice · \d+ other ingredients?$/);
    await usesRice.first().waitFor();
    await rice.press('Enter');
    assert.equal(await rice.getAttribute('aria-pressed'), 'false');
    assert.equal(await usesRice.count(), 0);
    const tomatoes = page.getByRole('button', { name: 'Tomatoes / Paste', exact: true });
    await tomatoes.press('Enter');
    const usesTomatoes = page.getByText(/^Uses Tomatoes \/ Paste · \d+ other ingredients?$/);
    await usesTomatoes.first().waitFor();
    await page.getByText(/Showing 4 of \d+ recipe ideas/i).waitFor();
    const showMoreTomatoes = page.getByRole('button', { name: /Show \d+ more recipe ideas?/i });
    await showMoreTomatoes.waitFor();
    await showMoreTomatoes.press('Enter');
    assert.ok((await usesTomatoes.count()) > 4, 'Expo pantry matcher expands beyond initial 4 results');
    await tomatoes.press('Enter');
    assert.equal(await usesTomatoes.count(), 0);

    await open('/recipe/VD-023?guests=12');
    await page.getByText(/Light Soup/i).first().waitFor();
    await page.getByText('12 people', { exact: true }).first().waitFor();
    await page.getByRole('button', { name: /Cook step-by-step/ }).first().click();
    await page.waitForURL(url => url.pathname === mount + '/cook/VD-023');
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await page.waitForURL(url => url.pathname === mount + '/recipe/VD-023');

    await open('/recipe/VD-023?guests=1e99');
    await page.getByRole('button', { name: /Cook step-by-step/ }).first().waitFor();
    await page.getByText('6 people', { exact: true }).first().waitFor();
    await open('/recipe/VD-023?guests=99');
    await page.getByText('6 people', { exact: true }).first().waitFor();

    const directCook = await context.newPage();
    directCook.setDefaultTimeout(10000);
    await directCook.goto(origin + mount + '/cook/VD-023?guests=12');
    await directCook.getByRole('button', { name: 'Done', exact: true }).click();
    await directCook.waitForURL(url => url.pathname === mount + '/recipe/VD-023');
    await directCook.getByText('12 people', { exact: true }).first().waitFor();
    await directCook.close();

    await open('/cook/VD-023?guests=12');
    await page.getByText('Steam-braise the seasoned goat first', { exact: true }).first().waitFor();
    await page.getByRole('button', { name: 'Start timer', exact: true }).click();
    await page.getByRole('button', { name: 'Next step', exact: true }).click();
    await page.getByText('Timer running on step 1', { exact: true }).waitFor();
    await page.reload();
    await page.getByText('Poach whole vegetables directly in the pot', { exact: true }).first().waitFor();
    await page.getByRole('button', { name: 'Previous', exact: true }).click();
    await page.getByRole('button', { name: 'Pause timer', exact: true }).click();
    await page.reload();
    await page.getByRole('button', { name: 'Resume timer', exact: true }).click();
    const now = Date.now();
    await page.clock.setSystemTime(now + 16 * 60000);
    await page.getByText('Timer finished. Check the food before moving on.', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Next step', exact: true }).click();
    await page.reload();
    await page.getByText('Timer finished on step 1. Check the food.', { exact: true }).waitFor();
    for (let step = 0; step < 2; step++) await page.getByRole('button', { name: 'Next step', exact: true }).click();
    await page.getByRole('button', { name: 'Finish dish', exact: true }).click();
    assert.equal(await page.evaluate(() => localStorage.getItem('va-dunu-native-cook-v1:VD-023:12:scratch')), null);


    for (const recipeId of ['VD-009', 'VD-010', 'VD-011', 'VD-019']) {
      await open('/recipe/' + recipeId);
      await page.getByRole('heading', { name: 'Kitchen reference', exact: true }).waitFor();
      await page.getByRole('heading', { name: 'Holding and food safety', exact: true }).waitFor();
      await page.getByText(/shallow containers.*1 hour.*24 hours.*165 F/).waitFor();
      await page.getByText(/^Make-ahead window:/).waitFor();
    }
    await open('/recipe/VD-023');
    await page.getByRole('button', { name: /Cook step-by-step/ }).first().waitFor();
    await page.getByRole('heading', { name: 'Kitchen reference', exact: true }).waitFor();
    await page.getByRole('heading', { name: 'Holding and food safety', exact: true }).waitFor();
    await page.getByText(/^Make-ahead window:/).waitFor();
    assert.equal(await page.getByRole('heading', { name: 'Storing cooked rice', exact: true }).count(), 0);

    await open('/kit/KIT-JOLLOF');
    await page.getByText(/Party Jollof Box Kit/i).first().waitFor();
    await open('/forge');
    await page.getByText('Ghanaian Meal Kits in a Box').waitFor();
    assert.equal(await page.getByText('Va Dunu Forge', { exact: true }).count(), 0);
    await open('/forge/FORGE-01');
    await page.getByText(/This cookware preview has been retired/).waitFor();
    await open("/kit/KIT-JOLLOF");
    await page.getByText(/Party Jollof Box Kit/i).first().waitFor();
    const clockPage = await context.newPage();
    clockPage.setDefaultTimeout(10000);
    await clockPage.setViewportSize({ width: 320, height: 640 });
    await clockPage.clock.install({ time: new Date('2026-12-04T19:00:00Z') });
    await clockPage.goto(origin + mount + '/clock');
    const time = clockPage.getByRole('textbox', { name: 'Serve time in 24-hour format', exact: true });
    await time.fill('25:00');
    assert.equal(await time.getAttribute('aria-invalid'), 'true');
    await clockPage.getByText(/The plan still uses 19:00/).waitFor();
    assert.equal(await clockPage.getByRole('button', { name: 'Start dinner clock', exact: true }).isDisabled(), true);
    await time.fill('20:15');
    assert.equal(await time.getAttribute('aria-invalid'), 'false');
    await clockPage.getByText(/Start .*Serve hot 8:15 PM/i).first().waitFor();

    const prep = clockPage.getByRole('button', { name: /Before you start/ }).first();
    await prep.press('Enter');
    assert.equal(await prep.getAttribute('aria-expanded'), 'true');
    const preset = clockPage.getByRole('button', { name: 'Coastal Banku & Grilled Tilapia', exact: true });
    await preset.press('Enter');
    assert.equal(await preset.getAttribute('aria-pressed'), 'true');
    assert.ok((await preset.boundingBox()).height >= 44);
    await clockPage.evaluate(() => {
      window.phaseCues = [];
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
        getVoices: () => [], cancel() {}, speak(utterance) { window.phaseCues.push(utterance.text); },
      } });
      window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
    });
    await clockPage.getByRole('button', { name: 'Enable dinner voice cues' }).click();
    await clockPage.getByRole('button', { name: /Rehearse.*120/ }).press('Enter');
    await clockPage.getByRole('button', { name: 'Start rehearsal', exact: true }).click();
    await clockPage.waitForFunction(() => window.phaseCues.length > 0);
    const openingCue = await clockPage.evaluate(() => window.phaseCues[0]);
    await clockPage.clock.fastForward(240000);
    await clockPage.getByText('Planned serve time reached. Check each dish before serving.', { exact: true }).waitFor();
    await clockPage.getByRole('button', { name: /scheduled time passed/ }).first().press('Enter');
    await clockPage.getByText(/Inspecting ·/).first().waitFor();
    await clockPage.getByRole('button', { name: 'Back to live', exact: true }).click();
    await clockPage.evaluate(() => { window.phaseCues = []; });
    await clockPage.getByRole('button', { name: 'Start rehearsal', exact: true }).click();
    await clockPage.waitForFunction(cue => window.phaseCues.includes(cue), openingCue);
    await clockPage.getByRole('button', { name: 'Build grocery list', exact: true }).click();
    await clockPage.waitForURL(url => url.pathname === mount + '/grocery');
    await clockPage.getByText('Va Dunu Dinner Table (3 dishes · 6 guests)', { exact: true }).first().waitFor();
    await clockPage.close();
    assert.equal(await unavailable.count(), 0);
    assert.deepEqual(writes, []);
  } finally {
    await browser.close();
  }
});

test('Expo preview bag and Fresh List have keyboard-operable, named controls at 320px', { timeout: 90000 }, async () => {
  const { browser, context, writes } = await openExpoBrowser({ width: 320, height: 640 });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const open = (path) => page.goto(origin + mount + path);
    const use = async (control, key = 'Enter') => {
      await control.scrollIntoViewIfNeeded();
      const box = await control.boundingBox();
      assert.ok(box && box.width >= 44 && box.height >= 44 && box.x >= 0 && box.x + box.width <= 320, JSON.stringify(box));
      await control.focus();
      assert.equal(await control.evaluate(element => document.activeElement === element), true);
      await page.keyboard.press(key);
    };

    await open('/kit/KIT-JOLLOF');
    await page.getByRole('button', { name: /^Save .* to preview bag$/ }).click();
    await page.getByRole('button', { name: 'Add Fresh List', exact: true }).click();
    await open('/bag');
    await use(page.getByRole('button', { name: /^Increase quantity of Party Jollof Box Kit.*currently 1$/ }));
    await use(page.getByRole('button', { name: /^Decrease quantity of Party Jollof Box Kit.*currently 2$/ }));
    await page.reload();
    await page.getByRole('button', { name: /^Increase quantity of Party Jollof Box Kit.*currently 1$/ }).waitFor();
    await use(page.getByRole('button', { name: /^Remove Party Jollof Box Kit.*from bag$/ }));
    await page.getByText('Your Va Dunu preview bag is empty', { exact: true }).waitFor();

    await open('/bag?tab=market');
    const first = page.getByRole('checkbox').first();
    const next = page.getByRole('checkbox').nth(1);
    await next.waitFor();
    assert.ok(await page.getByRole('checkbox').count() > 1);
    assert.equal(await first.getAttribute('aria-checked'), 'false');
    await use(first, 'Space');
    assert.equal(await first.getAttribute('aria-checked'), 'true');
    assert.equal(await next.getAttribute('aria-checked'), 'false');
    await page.reload();
    await first.waitFor();
    assert.equal(await first.getAttribute('aria-checked'), 'true');
    const items = page.getByRole('checkbox');
    for (let i = 1; i < await items.count(); i++) await use(items.nth(i), 'Space');
    assert.ok(await page.getByRole('button', { name: 'All ingredients checked', exact: true }).isDisabled());
    await use(next, 'Space');
    await page.getByRole('button', { name: 'Build grocery list', exact: true }).click();
    await page.waitForURL(url => url.pathname === mount + '/grocery');
    await page.getByText('Va Dunu Fresh Market List', { exact: true }).first().waitFor();
    await page.getByText('Share or copy list', { exact: true }).waitFor();
    assert.deepEqual(writes, []);
  } finally {
    await browser.close();
  }
});

test('Expo three-box preview exposes keyboard actions and the full state', { timeout: 60000 }, async () => {
  const { browser, context, writes } = await openExpoBrowser({ width: 320, height: 640 }, 'dark');
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(9000);
    await page.goto(origin + mount + '/forge');
    const button = name => page.getByRole('button', { name });
    // Starts empty at 0/3
    await page.getByText('Build a 3-Box Feast Bundle (0/3)').waitFor();
    await button(/Pick 3 more boxes/).waitFor();
    const reset = button('Reset bundle');
    await reset.press('Enter');
    assert.equal(await reset.evaluate(el => el === document.activeElement), true);
    assert((await reset.boundingBox()).height >= 44);
    // Add 1 box and verify single-slot removal works at 1/3
    await button(/^Add Party Jollof, 0 selected$/).press('Enter');
    await page.getByText('Build a 3-Box Feast Bundle (1/3)').waitFor();
    const removeSlot1 = button(/^Remove Party Jollof Box Kit from box 1$/);
    assert((await removeSlot1.boundingBox()).height >= 44);
    await removeSlot1.press('Enter');
    await page.getByText('Build a 3-Box Feast Bundle (0/3)').waitFor();
    // Switch size and spice level
    const gatheringSize = button(/^Box size: Gathering/);
    assert((await gatheringSize.boundingBox()).height >= 44);
    await gatheringSize.press('Enter');
    const fireSpice = button(/^Spice level: Accra Fire$/);
    assert((await fireSpice.boundingBox()).height >= 44);
    await fireSpice.press('Enter');
    for (let i = 0; i < 3; i++) {
      const add = button(new RegExp(`^Add Party Jollof, ${i} selected$`));
      assert((await add.boundingBox()).height >= 44);
      await add.press('Enter');
    }
    await page.getByText(/Save 15%/).waitFor();
    const remove = button(/^Remove one Party Jollof, 3 selected$/);
    await remove.waitFor();
    for (const unavailable of await button(/bundle is full/).all()) assert.equal(await unavailable.isDisabled(), true);
    await remove.press('Enter');
    await button(/^Add Party Jollof, 2 selected$/).press('Enter');
    await button(/^Save bundle preview/).press('Enter');
    await page.getByText('Saved bundle preview to this device').waitFor();
    await page.goto(origin + mount + '/bag');
    await page.getByText('3-Box Ghana Feast Bundle Preview', { exact: true }).first().waitFor();
    await page.getByText(/Gathering Boxes \(8–10 ea\) · Accra Fire/).first().waitFor();
    assert.deepEqual(writes, []);
  } finally {
    await browser.close();
  }
});

test('Expo storefront controls distinguish kits and pantry products by name', { timeout: 45000 }, async () => {
  const { browser, context, writes } = await openExpoBrowser({ width: 320, height: 640 }, 'dark');
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(7000);
    await page.goto(origin + mount + '/forge');
    await page.getByText('Inspect Box & Sizes', { exact: true }).first().waitFor();
    const kitLinks = page.getByRole('button', { name: /^Inspect Box & Sizes for / });
    const kitSaves = page.getByRole('button', { name: /^Save preview of / });
    assert.equal(await kitLinks.count(), 6);
    assert.equal(await kitSaves.count(), 6);
    assert.equal(new Set(await kitLinks.evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')))).size, 6);
    assert.equal(new Set(await kitSaves.evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')))).size, 6);
    await page.getByRole('button', { name: 'Inspect Box & Sizes for Party Jollof Box Kit', exact: true }).press('Enter');
    await page.waitForURL(url => url.pathname === mount + '/kit/KIT-JOLLOF');
    await page.goto(origin + mount + '/forge');
    await page.getByRole('button', { name: 'Pantry & Gear', exact: true }).press('Enter');
    const saves = page.getByRole('button', { name: /^Save to preview bag: / });
    await saves.first().waitFor();
    assert.equal(await saves.count(), 5);
    assert.equal(new Set(await saves.evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')))).size, 5);
    const stew = page.getByRole('button', { name: 'Save to preview bag: Va Dunu Tomato Stew Base (32 oz)', exact: true });
    const box = await stew.boundingBox();
    assert.ok(box && box.width >= 44 && box.height >= 44);
    await stew.press('Enter');
    await page.getByText(/Saved Va Dunu Tomato Stew Base/).waitFor();
    const paid = page.getByRole('button', { name: /Paid link for / });
    assert.ok(await paid.count() > 0);
    assert.equal(new Set(await paid.evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')))).size, await paid.count());
    await page.goto(origin + mount + '/bag');
    await page.getByRole('button', { name: /Remove Va Dunu Tomato Stew Base.*from bag/ }).waitFor();
    assert.deepEqual(writes, []);
  } finally {
    await browser.close();
  }
});

test('Expo labels Jollof timing as an estimate and explains variability', { timeout: 45000 }, async () => {
  const { browser, context, writes } = await openExpoBrowser({ width: 390, height: 844 });
  try {
    const page = await context.newPage();
    await page.goto(origin + mount + '/recipe/VD-009?mode=kit');
    await page.getByRole('button', { name: 'Cook step-by-step (est. 1 hr)', exact: true }).waitFor();
    await page.getByText(/^Cook times are estimates/).waitFor();
    await page.getByRole('heading', { name: 'Kitchen reference', exact: true }).waitFor();
    assert.deepEqual(writes, []);
  } finally {
    await browser.close();
  }
});

test('Expo recipe detail surfaces inline diaspora substitutions, sub-recipe links, prekese guidance, and Kitchen reference', { timeout: 60000 }, async () => {
  const { browser, context, writes } = await openExpoBrowser({ width: 320, height: 640 });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(10000);

    await page.goto(origin + mount + '/recipe/VD-009');
    const subToggle = page.getByRole('button', { name: /^Local substitutions \(/ }).first();
    await subToggle.waitFor();
    assert.ok((await subToggle.boundingBox()).height >= 44);
    const qtyBadge = page.getByText('5 cups', { exact: true }).first();
    const beforeQtyBox = await qtyBadge.boundingBox();
    await subToggle.click();
    await page.getByText(/Preferred:/).first().waitFor();
    await page.getByText(/Acceptable:/).first().waitFor();
    await page.getByText(/Emergency:/).first().waitFor();
    await page.getByText(/Flavor note:/).first().waitFor();
    const afterQtyBox = await qtyBadge.boundingBox();
    assert.ok(beforeQtyBox && afterQtyBox && Math.abs(beforeQtyBox.x - afterQtyBox.x) <= 1, 'quantity badge stays aligned when substitutions expand');
    await page.getByRole('button', { name: /^Hide local substitutions/ }).click();
    assert.equal(await page.getByText(/Flavor note:/).count(), 0);

    const subRecipeLink = page.getByRole('link', { name: /Ghana Tomato Stew Base/ });
    await subRecipeLink.waitFor();
    assert.ok((await subRecipeLink.boundingBox()).height >= 44);
    await subRecipeLink.click();
    await page.waitForURL(url => url.pathname === mount + '/recipe/VD-003');
    await page.getByRole('heading', { name: 'Ghana Tomato Stew Base', exact: true }).last().waitFor();
    await page.goBack();
    await page.waitForURL(url => url.pathname === mount + '/recipe/VD-009');

    await page.getByRole('heading', { name: 'Kitchen reference', exact: true }).waitFor();
    await page.getByRole('heading', { name: 'Holding and food safety', exact: true }).waitFor();
    await page.getByText(/^Make-ahead window:/).waitFor();
    await page.getByRole('button', { name: 'Rescue & notes', exact: true }).click();
    await page.getByRole('heading', { name: 'Pot rescue', exact: true }).waitFor();
    await page.getByRole('heading', { name: 'Culinary consensus', exact: true }).waitFor();
    await page.getByRole('heading', { name: 'Va Dunu standard', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Storage & pairings', exact: true }).click();
    const pairingChip = page.getByRole('button', { name: 'Black Shito', exact: true });
    await pairingChip.waitFor();
    assert.ok((await pairingChip.boundingBox()).height >= 44);
    await pairingChip.click();
    await page.waitForURL(url => url.pathname === mount + '/recipe/VD-001');

    await page.goto(origin + mount + '/recipe/VD-023');
    const prekeseToggle = page.getByRole('button', { name: "Can't find prekese?", exact: true });
    await prekeseToggle.waitFor();
    assert.ok((await prekeseToggle.boundingBox()).height >= 44);
    await prekeseToggle.click();
    await page.getByText(/Closest substitute:/).waitFor();
    await page.getByText(/Flavor echo only:/).waitFor();
    await page.getByText(/Using the whole pod:/).waitFor();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'no horizontal overflow at 320px');
    assert.deepEqual(writes, []);
  } finally {
    await browser.close();
  }
});
