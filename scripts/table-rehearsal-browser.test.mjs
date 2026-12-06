import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';

const require = createRequire(import.meta.url);
const origin = 'http://127.0.0.1:4262';

test('local Va Dunu menu connects claims to a scaled recipe, fresh list and clock estimate', { timeout: 90000 }, async () => {
  const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '4262', '--strictPort'], { stdio: 'ignore' });
  let browser;
  try {
    let ready = false;
    for (let i = 0; i < 40 && vite.exitCode === null; i++) {
      try { if ((await fetch(origin)).ok) { ready = true; break; } } catch { /* wait for dev server */ }
      await delay(250);
    }
    assert(ready);
    const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
    browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
      ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
      : { channel: 'chrome', headless: true });

    for (const [width, theme] of [[320, 'light'], [390, 'dark'], [1440, 'light']]) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
      page.setDefaultTimeout(8000);
      const effects = []; const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(theme => localStorage.setItem('va-dunu-v2-theme', JSON.stringify(theme)), theme);
      await page.route('**/*', route => {
        const req = route.request();
        if (req.method() !== 'GET') effects.push(req.method());
        if (!req.url().startsWith(origin + '/') || req.method() !== 'GET') return route.abort();
        if (new URL(req.url()).pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'Isolated fixture' } });
        return route.continue();
      });
      await page.goto(origin + '/#/partners');
      await page.getByRole('button', { name: 'Plan a gathering' }).waitFor();
      assert.equal(await page.getByRole('heading', { name: 'Set the table.' }).count(), 0);
      await page.goto(origin + '/?table-rehearsal=1#/partners');
      const surface = page.getByRole('region', { name: 'Set the table.' });
      const kitchen = surface.getByRole('complementary');
      const dish = name => surface.getByRole('listitem', { name, exact: true });
      const action = (scope, name) => scope.getByRole('button', { name, exact: true });
      await surface.waitFor();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Overflow at ${width}`);
      await action(surface, 'Share card').press('Enter');
      assert(await surface.getByText('Serve at 6:00 PM · No link created').isVisible());
      assert.equal(await surface.getByText('Guest view · Ama').count(), 0);
      await action(surface, 'Guest Ama').click();
      assert.equal(await action(dish('Red Red'), 'Yes, please').count(),0);
      assert(await dish('Red Red').getByText('Open to bring',{exact:true}).isVisible());
      await action(dish('Red Red'), 'I’ll bring this').click();
      await action(dish('Red Red'), 'I’ll cook it').click();
      assert(await kitchen.getByText('6 portions', { exact: true }).isVisible());
      await kitchen.getByText('Fresh List · preview').click();
      assert(await kitchen.getByText(/black.eyed peas.*2 cups/i).isVisible());
      await kitchen.getByText('Dinner Clock · estimated plan').click();
      assert(await kitchen.getByText(/5:.*PM · /).first().isVisible());
      await action(kitchen, 'Open recipe').click();
      await page.waitForURL(url => url.hash === '#/recipe/VD-012');
      await page.getByRole('heading', { name: /Red Red/ }).first().waitFor();
      await page.getByRole('button', { name: 'Add ingredients & view list' }).click();
      const savedPeas = page.getByRole('dialog').getByRole('checkbox', {name:/black.eyed peas/i});
      await savedPeas.check();
      const checkedCopy = () => page.evaluate(() => JSON.parse(localStorage.getItem('va-dunu-v2-market') || '[]')
        .filter(item => /black.eyed peas/i.test(item.name)).map(({ id, checked }) => ({ id, checked })));
      let saved;
      for (let retry = 0; retry < 10; retry++) {
        saved = await checkedCopy();
        if (saved.length === 1 && saved[0].checked) break;
        await delay(50);
      }
      assert.equal(saved.length,1);
      assert.equal(saved[0].checked,true);
      await page.goBack();
      await action(surface, 'Guest Kojo').click();
      assert.equal(await action(dish('Red Red'), 'I’ll bring this').count(), 0);
      await action(dish('Kelewele'), 'I’ll bring this').click();
      await action(dish('Kelewele'), 'I’d like a cook to make it').click();
      assert(await dish('Kelewele').getByText(/Cook not confirmed/).isVisible());
      assert(await kitchen.getByText('No confirmed cooking assignments.').isVisible());
      const clockSummary = kitchen.getByText('Dinner Clock · estimated plan', { exact: true });
      if (!await clockSummary.evaluate(el => el.parentElement.open)) await clockSummary.click();
      const pending = kitchen.getByRole('region', { name: 'Awaiting a cook' });
      assert(await pending.getByText('Kelewele', { exact: true }).isVisible());
      assert(await pending.getByText('No cook or pickup is confirmed. These dishes aren’t on the clock.').isVisible());
      await action(surface, 'Guest Ama').click();
      assert.equal(await pending.count(), 0);
      await action(surface, 'Host').click();
      assert(await pending.getByText('Kelewele', { exact: true }).isVisible());
      assert(await kitchen.getByText(/5:.*PM · /).first().isVisible());
      await dish('Party Jollof').getByText('Edit Party Jollof', { exact: true }).click();
      await dish('Party Jollof').getByLabel('Portions').fill('16');
      await action(dish('Party Jollof'), 'Save dish').click();
      assert(await dish('Red Red').getByText('6 portions · 5:45 PM').isVisible());
      assert(await kitchen.getByText('12 portions · Bring by 5:50 PM', { exact: true }).isVisible());
      assert.equal(await kitchen.getByRole('heading', { name: 'Red Red' }).count(), 0);
      await dish('Red Red').getByText('Edit Red Red', { exact: true }).click();
      await dish('Red Red').getByLabel('Portions').fill('8');
      await action(dish('Red Red'), 'Save dish').click();
      await action(surface, 'Guest Ama').click();
      assert(await dish('Red Red').getByText(/Needs reconfirmation/).isVisible());
      assert(await kitchen.getByText('No confirmed cooking assignments.').isVisible());
      await action(dish('Red Red'), 'Reconfirm').click();
      assert(await kitchen.getByText('8 portions', { exact: true }).isVisible());
      assert(await kitchen.getByText(/black.eyed peas.*2 (?:2\/3|⅔) cups/i).isVisible());
      assert.deepEqual(await checkedCopy(),saved);
      await action(surface, 'Host').click();
      const editStew = dish('Red Red').getByText('Edit Red Red', {exact:true});
      if (!await editStew.evaluate(el => el.parentElement.open)) await editStew.click();
      await dish('Red Red').getByLabel('Bring by', {exact:true}).fill('18:05');
      await action(dish('Red Red'), 'Save dish').click();
      await action(surface, 'Guest Ama').click();
      assert(await kitchen.getByText('No confirmed cooking assignments.').isVisible());
      assert.equal(await kitchen.getByText(/black.eyed peas/i).count(),0);
      await action(dish('Red Red'), 'Reconfirm').click();
      await kitchen.getByText('Check the serving time. No clock times estimated.').waitFor();
      await kitchen.getByText(/black.eyed peas.*2 (?:2\/3|⅔) cups/i).waitFor();
      await kitchen.getByText('Check time · Red Red (manual)',{exact:true}).waitFor();
      assert.equal(await kitchen.getByText(/5:.*PM · /).count(),0);
      assert.equal(await action(kitchen,'Open recipe').count(),1);
      await action(dish('Red Red'), 'Release dish').click();
      assert(await dish('Red Red').getByText(/Open to bring/).isVisible());
      assert.equal(await kitchen.getByText(/black.eyed peas/i).count(),0);
      assert.deepEqual(await checkedCopy(),saved);
      await action(surface, 'Host').click();
      await surface.getByText('Edit the occasion', { exact: true }).click();
      await surface.getByLabel('Gathering name').fill('Saturday family table');
      await surface.getByLabel('Serve at', { exact: true }).fill('18:15');
      await action(surface, 'Save occasion').click();
      await surface.getByText('Add a family dish', { exact: true }).click();
      await surface.getByLabel('Family dish name').fill('Auntie’s cake');
      await surface.getByLabel('Family bring by').fill('17:55');
      await action(surface, 'Add dish').click();
      assert(await kitchen.getByText(/Bring by 5:55 PM/).isVisible());
      await action(surface, 'Choose A pot of Light Soup').click();
      assert(await dish('Goat Light Soup').isVisible());
      assert(await dish('Kelewele').getByText(/Cook not confirmed/).isVisible());
      assert(await dish('Party Jollof').getByText('16 portions · 6:00 PM').isVisible());
      assert(await dish('Auntie’s cake').isVisible());
      assert(await surface.getByText(/Kept commitments for Kelewele/).isVisible());
      await action(surface, 'Share card').click();
      assert(await surface.getByRole('heading', { name: 'Saturday family table' }).isVisible());
      assert(await surface.getByText('Serve at 6:15 PM · No link created').isVisible());
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (width === 390) {
        await action(surface,'Host').click();
        const occasion = surface.getByText('Edit the occasion',{exact:true});
        if (!await occasion.evaluate(el => el.parentElement.open)) await occasion.click();
        await surface.getByLabel('Serve at',{exact:true}).fill('00:30');
        await action(surface,'Save occasion').click();
        const editMain = dish('Party Jollof').getByText('Edit Party Jollof',{exact:true});
        if (!await editMain.evaluate(el => el.parentElement.open)) await editMain.click();
        await dish('Party Jollof').getByLabel('Bring by',{exact:true}).fill('00:30');
        await action(dish('Party Jollof'),'Save dish').click();
        const clock = kitchen.getByText('Dinner Clock · estimated plan',{exact:true});
        if (!await clock.evaluate(el => el.parentElement.open)) await clock.click();
        await kitchen.getByText(/^Previous day · .*PM · /).first().waitFor();
      }
      await action(surface, 'Guest Kojo').click();
      if (!await clockSummary.evaluate(el => el.parentElement.open)) await clockSummary.click();
      assert(await pending.getByText('Kelewele', { exact: true }).isVisible());
      await action(dish('Kelewele'), 'Release dish').click();
      assert.equal(await pending.count(), 0);
      assert(await dish('Kelewele').getByText('Open to bring', { exact: true }).isVisible());
      assert.deepEqual(effects, []);
      assert.deepEqual(errors, []);
      await page.close();
    }

    for (const [width, held, incoming, unavailable, method] of [
      [320, 'Kelewele', 'Goat Light Soup', 'Cucumber & lime', 'I’d like a cook to make it'],
      [390, 'Red Red', 'Cucumber & lime', 'Goat Light Soup', 'I’ll cook it'],
    ]) {
      const page = await browser.newPage({viewport:{width,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
      const writes = [];
      await page.route('**/*', route => {
        const r = route.request();
        if (r.method() !== 'GET') writes.push(r.method());
        return r.url().startsWith(origin + '/') && r.method() === 'GET'
          ? route.continue() : route.abort();
      });
      await page.goto(origin + '/?table-rehearsal=1#/partners');
      const surface = page.getByRole('region', {name:'Set the table.'});
      const button = (name, scope = surface) => scope.getByRole('button', {name,exact:true});
      const dish = name => surface.getByRole('listitem', {name,exact:true});
      await button('Guest Ama').click();
      await button('I’ll bring this', dish(held)).click();
      await button(method, dish(held)).click();
      await button('Host').click();
      const opener = surface.getByText('Less frying near serving', {exact:true});
      await opener.press('Enter');
      assert.equal(await button('Review ' + unavailable).count(),0);
      await button('Review ' + incoming).press('Enter');
      const review = surface.getByRole('heading', {name:'Review this swap',exact:true});
      assert(await review.evaluate(el => el === document.activeElement));
      assert.equal(await dish(incoming).count(),0);
      await button('Keep my menu').press('Enter');
      assert.equal(await dish(incoming).count(),0);
      assert(await opener.evaluate(el => el === document.activeElement));
      await button('Review ' + incoming).click();
      await button('Apply this swap').click();
      await dish(incoming).getByText(/Open to bring/).waitFor();
      assert(await dish(held).getByText(method === 'I’ll cook it' ? /Covered/ : /Cook not confirmed/).isVisible());
      assert(await dish('Party Jollof').getByText('12 portions · 6:00 PM').isVisible());
      assert(await dish('Family dessert').isVisible());
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.reload();
      await dish(incoming).waitFor();
      assert.deepEqual(writes, []);
      await page.close();
    }

    for (const width of [320, 390]) {
      const page = await browser.newPage({viewport:{width,height:840},serviceWorkers:'block'});
      const writes = [];
      await page.route('**/*', route => {
        const request = route.request();
        if (request.method() !== 'GET') writes.push(request.method());
        return request.url().startsWith(origin + '/') && request.method() === 'GET'
          ? route.continue() : route.abort();
      });
      await page.goto(origin + '/?table-rehearsal=1#/partners');
      const surface = page.getByRole('region',{name:'Set the table.'});
      const button = (name,scope=surface) => scope.getByRole('button',{name,exact:true});
      const dish = name => surface.locator('.table-lab-rows').getByRole('listitem',{name,exact:true});
      const suggestion = name => surface.locator('.table-lab-suggestion-list').getByRole('listitem',{name,exact:true});
      const title = 'Groundnut stew';
      const note = 'Private rehearsal note';
      await button('Guest Ama').click();
      const open = surface.getByText('Suggest a dish',{exact:true});
      await open.press('Enter');
      await surface.getByLabel('Dish name',{exact:true}).fill(title);
      await surface.getByLabel('Private note (optional)',{exact:true}).fill(note);
      await surface.getByLabel('I can bring it',{exact:true}).check();
      await surface.getByLabel('Propose portions and arrival time',{exact:true}).check();
      await surface.getByLabel('Portions you can bring',{exact:true}).fill('6');
      await surface.getByLabel('Time you can bring it',{exact:true}).fill('17:30');
      await button('Send suggestion').press('Enter');
      assert(await open.evaluate(el => document.activeElement === el));
      await suggestion(title).getByText(/Waiting for the host/).waitFor();
      assert.equal(await dish(title).count(),0);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await button('Guest Kojo').click();
      assert.equal(await suggestion(title).count(),0);
      assert.equal(await surface.getByText(note,{exact:false}).count(),0);
      await button('Host').click();
      await suggestion(title).getByText('Private note: ' + note,{exact:true}).waitFor();
      await suggestion(title).getByText('Review suggestion',{exact:true}).press('Enter');
      const destination = suggestion(title).getByLabel('Where it goes');
      assert.equal(await destination.locator('option').filter({hasText:'Party Jollof'}).count(),0);
      await destination.selectOption({label:width === 320 ? 'Replace Kelewele' : 'Add another dish'});
      await suggestion(title).getByLabel('Requested portions').fill('8');
      await suggestion(title).getByLabel('Requested arrival').fill('17:45');
      const ask = button('Ask Ama to confirm',suggestion(title));
      const description = async locator => locator.evaluate(el => document.getElementById(el.getAttribute('aria-describedby'))?.textContent);
      assert.match(await description(ask), /Nothing changes on the menu until they confirm/);
      await ask.press('Enter');
      await suggestion(title).getByText(/Waiting for Ama to confirm 8 portions by 5:45 PM/).waitFor();
      assert.equal(await dish(title).count(),0);
      await button('Share card').click();
      assert.equal(await surface.getByText(title,{exact:true}).count(),0);
      assert.equal(await surface.getByText(note,{exact:false}).count(),0);
      await button('Guest Kojo').click();
      assert.equal(await button('Confirm I’ll bring it').count(),0);
      if (width === 320) {
        await button('I’ll bring this',dish('Kelewele')).click();
        await button('I’ll cook it',dish('Kelewele')).click();
      }
      await button('Guest Ama').click();
      await suggestion(title).getByText('8 portions by 5:45 PM',{exact:true}).waitFor();
      const confirm = button('Confirm I’ll bring it',suggestion(title));
      assert.match(await description(confirm), /8 portions by 5:45 PM/);
      await confirm.press('Enter');
      if (width === 320) {
        await surface.getByRole('status').filter({hasText:'no longer available as shown'}).waitFor();
        assert.equal(await dish(title).count(),0);
        assert(await dish('Kelewele').getByText('Covered',{exact:true}).isVisible());
        await button('Withdraw suggestion',suggestion(title)).click();
        await suggestion(title).getByText('You withdrew this suggestion.',{exact:true}).waitFor();
      } else {
        await dish(title).getByText('Covered',{exact:true}).waitFor();
        assert(await dish(title).getByText('8 portions · 5:45 PM',{exact:true}).isVisible());
        await button('Share card').click();
        await surface.getByText(title,{exact:true}).waitFor();
        assert.equal(await surface.getByText(note,{exact:false}).count(),0);
        for (const [extra,offers] of [['Coconut cake',false],['Sobolo',true]]) {
          await button('Guest Kojo').click();
          await surface.getByText('Suggest a dish',{exact:true}).press('Enter');
          await surface.getByLabel('Dish name',{exact:true}).fill(extra);
          if (offers) {
            await surface.getByLabel('I can bring it',{exact:true}).check();
            await surface.getByLabel('Propose portions and arrival time',{exact:true}).check();
            await surface.getByLabel('Portions you can bring',{exact:true}).fill('8');
          }
          await button('Send suggestion').press('Enter');
          await button('Host').click();
          const review = suggestion(extra);
          await review.getByText('Review suggestion',{exact:true}).press('Enter');
          await review.getByLabel('Where it goes').selectOption({label:'Add another dish'});
          if (!offers) await review.getByLabel('Requested portions').fill('8');
          const add = button('Add to the menu',review);
          assert.match(await description(add), offers ? /mark it covered by Kojo/ : /leave it open for someone to bring/);
          await add.press('Enter');
          await dish(extra).getByText(offers ? 'Covered' : 'Open to bring',{exact:true}).waitFor();
          await button('Guest Kojo').click();
          await suggestion(extra).getByText('Accepted by the host.',{exact:true}).waitFor();
          assert.equal(await button('Confirm I’ll bring it').count(),0);
        }
      }
      assert(await surface.getByText('Party Jollof',{exact:true}).first().isVisible());
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.deepEqual(writes,[]);
      const draft = await page.evaluate(() => sessionStorage.getItem('va-dunu-table-rehearsal-draft'));
      assert.doesNotMatch(draft ?? '',/suggestions|Private rehearsal note|awaiting-guest|Groundnut stew/);
      await page.close();
    }

    for (const width of [320, 390]) {
      const sharePage = await browser.newPage({ viewport:{width,height:844}, serviceWorkers:'block', acceptDownloads:true });
      sharePage.setDefaultTimeout(10000);
      await sharePage.addInitScript(() => {
        Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => { throw new Error('Denied'); } } });
      });
      const mockCode = 'x'.repeat(43);
      let observed;
      await sharePage.route('**/*', route => {
        const req = route.request();
        const url = new URL(req.url());
        if (url.origin !== origin || url.pathname.startsWith('/api/')) return route.abort();
        if (width === 320 && url.pathname.endsWith('/dish-party-jollof.jpg')) return route.abort();
        if (url.pathname === '/publish-reviewed' && req.method() === 'POST') {
          observed = req.postDataJSON().reviewed;
          return route.fulfill({status:200, json:{ok:true,readLink:mockCode}});
        }
        return req.method() === 'GET' ? route.continue() : route.abort();
      });
      await sharePage.goto(origin + '/?table-rehearsal=1&table-publisher=1#/partners');
      const surface = sharePage.getByRole('region', {name:'Set the table.'});
      await surface.getByText('Edit the occasion', {exact:true}).click();
      await surface.getByLabel('Gathering name').fill('Sunday at our table');
      await surface.getByLabel('Serve at', {exact:true}).fill('18:30');
      await surface.getByRole('button', {name:'Save occasion'}).click();
      await surface.getByText('Add a family dish', {exact:true}).click();
      await surface.getByLabel('Family dish name').fill('Auntie’s coconut cake');
      await surface.getByLabel('Family portions').fill('9');
      await surface.getByLabel('Family bring by').fill('18:10');
      await surface.getByRole('button', {name:'Add dish', exact:true}).click();
      await surface.getByRole('button', {name:'Share card'}).click();
      const fallback = surface.getByRole('textbox', {name:'Menu text'});
      assert.match(await fallback.inputValue(), /Sunday at our table\nServe at 6:30 PM/);
      assert.match(await fallback.inputValue(), /Auntie’s coconut cake · 9 portions · host · by 6:10 PM/);
      assert.match(await fallback.inputValue(), /Draft menu/);
      assert.doesNotMatch(await fallback.inputValue(), /Read-only menu:|Guest pass/);
      const [download] = await Promise.all([sharePage.waitForEvent('download'),
        surface.getByRole('button', {name:'Download menu card'}).click()]);
      const png = await readFile(await download.path());
      assert.equal(download.suggestedFilename(), 'the-ghana-table-menu.png');
      assert.equal(png.toString('ascii', 1, 4), 'PNG');
      assert.equal(png.readUInt32BE(16), 1080);
      assert(png.readUInt32BE(20) >= 1100);
      if (width === 390 && process.env.VA_DUNU_CARD_SAMPLE) await download.saveAs(process.env.VA_DUNU_CARD_SAMPLE);
      await surface.getByRole('button', {name:'Publish reviewed card'}).click();
      await surface.getByText('Reviewed menu published in this rehearsal.', {exact:true}).waitFor();
      assert.deepEqual(Object.keys(observed), ['occasion','serveAt','slots']);
      assert.match(await fallback.inputValue(), new RegExp('Read-only menu: ' + origin + '/#' + mockCode));
      await surface.getByRole('button', {name:'Copy menu text'}).click();
      await surface.getByText('Menu text selected. Use your device’s copy command.', {exact:true}).waitFor();
      assert.equal(await fallback.evaluate(el => document.activeElement === el && el.selectionEnd - el.selectionStart === el.value.length), true);
      await surface.getByRole('button', {name:'Host', exact:true}).click();
      const edit = surface.getByText('Edit the occasion', {exact:true});
      if (!await edit.evaluate(el => el.parentElement.open)) await edit.click();
      await surface.getByLabel('Gathering name').fill('Updated Sunday table');
      await surface.getByRole('button', {name:'Save occasion'}).click();
      await surface.getByRole('button', {name:'Share card'}).click();
      assert.doesNotMatch(await fallback.inputValue(), /Read-only menu:|Guest pass/);
      assert(await sharePage.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await sharePage.close();
    }

    const recoveryContext = await browser.newContext({ viewport:{width:390,height:844}, serviceWorkers:'block' });
    const recovery = await recoveryContext.newPage();
    recovery.setDefaultTimeout(8000);
    const key = 'va-dunu-table-rehearsal-draft';
    const lab = origin + '/?table-rehearsal=1&table-publisher=1#/partners';
    const publishedCode = 'r'.repeat(43);
    let published = 0;
    await recovery.route('**/*', route => {
      const request = route.request(), url = new URL(request.url());
      if (url.origin !== origin || url.pathname.startsWith('/api/')) return route.abort();
      if (url.pathname === '/publish-reviewed' && request.method() === 'POST') {
        published++;
        return route.fulfill({status:200,json:{ok:true,readLink:publishedCode}});
      }
      return request.method() === 'GET' ? route.continue() : route.abort();
    });
    await recovery.goto(lab);
    const surface = recovery.getByRole('region',{name:'Set the table.'});
    const button = label => surface.getByRole('button',{name:label,exact:true});
    await surface.getByText('Edit the occasion',{exact:true}).click();
    await surface.getByLabel('Gathering name').fill('Our Sunday table');
    await surface.getByLabel('Serve at',{exact:true}).fill('18:40');
    await button('Save occasion').click();
    await surface.getByText('Add a family dish',{exact:true}).click();
    await surface.getByLabel('Family dish name').fill('Auntie’s coconut cake');
    await surface.getByLabel('Family portions').fill('9');
    await surface.getByLabel('Family bring by').fill('18:20');
    await button('Add dish').click();
    const jollof = surface.getByRole('listitem',{name:'Party Jollof',exact:true});
    await jollof.getByText('Edit Party Jollof',{exact:true}).click();
    await jollof.getByLabel('Portions').fill('15');
    await jollof.getByLabel('Bring by').fill('18:35');
    await jollof.getByRole('button',{name:'Save dish'}).click();
    await button('Guest Ama').click();
    const red = surface.getByRole('listitem',{name:'Red Red',exact:true});
    await red.getByRole('button',{name:'I’ll bring this'}).click();
    await red.getByRole('button',{name:'I’ll cook it'}).click();
    await recovery.reload();
    await surface.getByText('Draft restored in this tab. Guest activity and links were not restored.',{exact:true}).waitFor();
    await surface.getByRole('heading',{name:'Our Sunday table'}).waitFor();
    assert.equal(await button('Host').getAttribute('aria-pressed'),'true');
    await jollof.getByText('15 portions · 6:35 PM',{exact:true}).waitFor();
    await red.getByText('Open to bring',{exact:true}).waitFor();
    assert.equal(published,0);
    await button('Share card').click();
    const menuText = surface.getByRole('textbox',{name:'Menu text'});
    assert.match(await menuText.inputValue(),/Auntie’s coconut cake · 9 portions · host · by 6:20 PM/);
    await surface.getByText('Serve at 6:40 PM · No link restored',{exact:true}).waitFor();
    await button('Publish reviewed card').click();
    await surface.getByLabel('Last published read-only link').waitFor();
    assert.equal(published,1);
    const raw = await recovery.evaluate(key => sessionStorage.getItem(key),key);
    const saved = JSON.parse(raw);
    assert.deepEqual(Object.keys(saved),['version','menu']);
    assert.deepEqual(Object.keys(saved.menu),['occasion','serveAt','slots']);
    assert.doesNotMatch(raw,/Guest Ama|contributions|votes|auth|readLink|https?:/);
    assert.equal(await recovery.evaluate(key => localStorage.getItem(key),key),null);
    await recovery.reload();
    await button('Share card').click();
    await surface.getByText('Serve at 6:40 PM · No link restored',{exact:true}).waitFor();
    assert.equal(await surface.getByLabel('Last published read-only link').count(),0);
    assert.doesNotMatch(await menuText.inputValue(),new RegExp(publishedCode));
    assert.equal(published,1);
    for (const damaged of ['{[', JSON.stringify({...saved,version:99}), JSON.stringify({...saved,
      menu:{...saved.menu,slots:saved.menu.slots.filter(slot=>slot.id!=='main')}})]) {
      await recovery.evaluate(([key,damaged]) => sessionStorage.setItem(key,damaged),[key,damaged]);
      await recovery.reload();
      await surface.getByText('Couldn’t restore this draft. The starter menu is ready.',{exact:true}).waitFor();
      await surface.getByRole('heading',{name:'Sunday supper'}).waitFor();
      await surface.getByRole('heading',{name:'Party Jollof'}).first().waitFor();
    }
    await recovery.evaluate(([key,raw]) => sessionStorage.setItem(key,raw),[key,raw]);
    await recovery.goto(origin + '/#/partners');
    await recovery.getByRole('button',{name:'Plan a gathering'}).waitFor();
    assert.equal(await surface.count(),0);
    const independentTab = await recovery.context().newPage();
    const isolate = route => {
      const url = new URL(route.request().url());
      return url.origin === origin && !url.pathname.startsWith('/api/') && route.request().method() === 'GET'
        ? route.continue() : route.abort();
    };
    await independentTab.route('**/*', isolate);
    await independentTab.goto(lab);
    await independentTab.getByRole('region',{name:'Set the table.'}).getByRole('heading',{name:'Sunday supper'}).waitFor();
    assert.equal(await independentTab.evaluate(key=>sessionStorage.getItem(key),key),null);
    await recoveryContext.close();
    const denied = await browser.newPage({ viewport:{width:320,height:820}, serviceWorkers:'block' });
    await denied.route('**/*', isolate);
    await denied.addInitScript(key => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function(name,value) {
        if (name === key) throw new DOMException('Storage unavailable','QuotaExceededError');
        return original.call(this,name,value);
      };
    },key);
    await denied.goto(lab);
    const fallback = denied.getByRole('region',{name:'Set the table.'});
    await fallback.getByText('Edit the occasion',{exact:true}).click();
    await fallback.getByLabel('Gathering name').fill('Still editing');
    await fallback.getByRole('button',{name:'Save occasion',exact:true}).click();
    await fallback.getByRole('heading',{name:'Still editing'}).waitFor();
    await fallback.getByText(/This browser couldn’t save the draft/).waitFor();
    assert.equal(await denied.evaluate(key=>sessionStorage.getItem(key),key),null);
    await denied.close();

    for (const [width,height] of [[320,700],[390,844]]) {
      const page = await browser.newPage({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'});
      page.setDefaultTimeout(8000);
      await page.route('**/*',route=>{
        const request = route.request(), url = new URL(request.url());
        return url.origin === origin && !url.pathname.startsWith('/api/') && request.method() === 'GET'
          ? route.continue() : route.abort();
      });
      const entry = page.getByRole('button',{name:'Hosting? Build a shared menu',exact:true});
      const start = page.getByRole('button',{name:'Start cooking',exact:true});
      await page.goto(origin + '/#/home');
      await start.waitFor();
      assert.equal(await entry.count(),0);
      await page.goto(origin + '/?table-rehearsal=1#/home');
      await entry.waitFor();
      const [startRect,entryRect] = await Promise.all([start.boundingBox(),entry.boundingBox()]);
      assert(startRect && entryRect);
      assert(entryRect.height >= 44);
      assert(startRect.y < entryRect.y);
      assert(entryRect.y + entryRect.height <= height,
        `Menu entry below first viewport at ${width}: y=${entryRect.y} h=${entryRect.height}`);
      const unobstructed = await entry.evaluate(el=>{
        const r = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
      });
      assert(unobstructed,'Menu entry must not sit under the dock');
      await entry.press('Enter');
      await page.waitForURL(url=>url.hash === '#/partners');
      const composer = page.getByRole('region',{name:'Set the table.'});
      await composer.waitFor();
      assert.equal(await composer.getByRole('heading',{name:'Set the table.'}).evaluate(el=>el===document.activeElement),true);
      const dish = name => composer.getByRole('listitem',{name,exact:true});
      await composer.getByText('Edit the occasion',{exact:true}).click();
      await composer.getByLabel('Gathering name').fill('Friday dinner');
      await composer.getByLabel('Serve at',{exact:true}).fill('19:10');
      await composer.getByLabel('Jollof portions',{exact:true}).fill('8');
      await composer.getByRole('button',{name:'Save occasion',exact:true}).click();
      await composer.getByRole('heading',{name:'Friday dinner'}).waitFor();
      await dish('Party Jollof').getByText('8 portions · 6:00 PM',{exact:true}).waitFor();
      await dish('Party Jollof').getByText(/Host is making it/).waitFor();
      await dish('Red Red').getByText('6 portions · 5:45 PM',{exact:true}).waitFor();
      const side = dish('Kelewele');
      const choose = async () => {
        await side.getByLabel('Choose a Va Dunu recipe').selectOption('VD-017');
        await side.getByRole('button',{name:'Review dish change'}).click();
        assert(await side.getByRole('heading',{name:'Review this dish'}).evaluate(el => el === document.activeElement));
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      };
      assert.equal(await dish('Party Jollof').getByText('Change Party Jollof',{exact:true}).count(),0);
      await side.getByText('Change Kelewele',{exact:true}).press('Enter');
      await choose();
      await side.getByText('Keeps 12 portions and your 5:50 PM bring-by.',{exact:true}).waitFor();
      await side.getByRole('button',{name:'Keep the original dish'}).click();
      assert(await side.getByText('Change Kelewele',{exact:true}).evaluate(el => el === document.activeElement));
      await choose();
      await side.getByText('Edit Kelewele',{exact:true}).click();
      await side.getByLabel('Portions',{exact:true}).fill('10');
      await side.getByRole('button',{name:'Save dish',exact:true}).click();
      await side.getByRole('button',{name:'Replace this dish',exact:true}).click();
      await composer.getByText('This dish changed after review. Review it again.',{exact:true}).waitFor();
      await choose();
      await side.getByText('Keeps 10 portions and your 5:50 PM bring-by.',{exact:true}).waitFor();
      await side.getByRole('button',{name:'Replace this dish',exact:true}).click();
      const selected = dish('Ampesi (Boiled Yam and Plantain Plate)');
      await selected.getByText('10 portions · 5:50 PM',{exact:true}).waitFor();
      await composer.getByRole('button',{name:'Guest Ama',exact:true}).click();
      await selected.getByRole('button',{name:'I’ll bring this',exact:true}).click();
      await selected.getByRole('button',{name:'I’ll cook it',exact:true}).click();
      const cookPlan = composer.getByRole('complementary');
      await cookPlan.getByText('Fresh List · preview').click();
      await cookPlan.getByText(/African white yam/i).waitFor();
      await cookPlan.getByText('Dinner Clock · estimated plan').click();
      await cookPlan.getByText(/5:.*PM · /).first().waitFor();
      await cookPlan.getByRole('button',{name:'Open recipe',exact:true}).click();
      await page.waitForURL(url=>url.hash === '#/recipe/VD-017');
      await page.goBack();
      await composer.getByRole('button',{name:'Host',exact:true}).click();
      assert.equal(await selected.getByText('Change Ampesi (Boiled Yam and Plantain Plate)',{exact:true}).count(),0);
      await composer.getByRole('button',{name:'Share card',exact:true}).click();
      await composer.getByText('Serve at 7:10 PM · No link created',{exact:true}).waitFor();
      if (width === 390) {
        await page.reload();
        await composer.getByRole('heading',{name:'Friday dinner'}).waitFor();
        await dish('Party Jollof').getByText('8 portions · 6:00 PM',{exact:true}).waitFor();
      }
      await page.goBack();
      await start.click();
      await page.waitForURL(url=>url.hash === '#/recipe/VD-009');
      await page.goto(origin + '/?table-rehearsal=1#/partners/studio');
      await page.getByRole('heading',{name:/Chef Studio/i}).first().waitFor();
      assert.equal(await composer.count(),0);
      await page.close();
    }


    for (const [width, height] of [[320,700],[390,844]]) {
      const page = await browser.newPage({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'});
      await page.route('**/*',isolate);
      await page.goto(lab);
      const composer = page.getByRole('region',{name:'Set the table.'});
      const button = name => composer.getByRole('button',{name,exact:true});
      const item = name => composer.getByRole('listitem',{name,exact:true});
      const preflight = composer.getByRole('complementary',{name:'Before you share'});
      const time = value => ({name:value,exact:true});
      const showEdit = async name => {
        const edit = item(name).getByText('Edit ' + name,{exact:true});
        if (!(await edit.evaluate(el => el.parentElement.open))) await edit.click();
      };
      await showEdit('Kelewele');
      await item('Kelewele').getByLabel('Bring by',time('Bring by')).fill('18:05');
      await item('Kelewele').getByRole('button',time('Save dish')).click();
      await button('Share card').click();
      await preflight.getByText('Bring by 6:05 PM, after serving starts.',{exact:true}).waitFor();
      await preflight.getByRole('button',time('Review Kelewele time')).press('Enter');
      const bringBy = item('Kelewele').getByLabel('Bring by',time('Bring by'));
      assert(await bringBy.evaluate(el=>el === document.activeElement));
      await bringBy.fill('17:55');
      await item('Kelewele').getByRole('button',time('Save dish')).click();
      await item('Party Jollof').getByText('12 portions · 6:00 PM',{exact:true}).waitFor();
      await button('Share card').click();
      assert.equal(await preflight.count(),0);
      await button('Host').click();
      await showEdit('Party Jollof');
      await item('Party Jollof').getByLabel('Bring by',time('Bring by')).fill('00:20');
      await item('Party Jollof').getByRole('button',time('Save dish')).click();
      await button('Guest Ama').click();
      await item('Kelewele').getByRole('button',time('I’ll bring this')).click();
      await item('Kelewele').getByRole('button',time('I’ll cook it')).click();
      assert.equal(await preflight.count(),0);
      await button('Host').click();
      await composer.getByText('Edit the occasion',{exact:true}).click();
      await composer.getByLabel('Serve at',time('Serve at')).fill('00:25');
      await button('Save occasion').click();
      await button('Share card').click();
      await preflight.getByText('Bring by 5:55 PM, after serving starts.',{exact:true}).waitFor();
      await preflight.getByText('Check the timing with the person bringing this dish before changing their plan.',{exact:true}).waitFor();
      await preflight.getByText('The estimated cooking plan starts before the serving day. Check your prep plan.',{exact:true}).waitFor();
      assert.equal(await preflight.getByRole('button',time('Review Kelewele time')).count(),0);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
      await button('Guest Ama').click();
      await item('Kelewele').getByText(/Covered/).waitFor();
      assert.equal(await preflight.count(),0);
      await page.close();
    }
  } finally {
    await browser?.close();
    vite.kill();
  }
});
