import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';

const require = createRequire(import.meta.url);
const origin = 'http://127.0.0.1:4592';
test('Scratch-only build keeps recipes and Pantry Bases without meal-kit entry points', { timeout: 60000 }, async () => {
  const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4592', '--strictPort'], { stdio: 'ignore' });
  let browser;
  try {
    let ready = false;
    for (let i = 0; i < 40 && vite.exitCode === null; i++) {
      try { if ((await fetch(origin)).ok) { ready = true; break; } } catch { /* Preview starting. */ }
      await delay(250);
    }
    assert(ready && vite.exitCode === null);
    const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
    browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
      ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
      : { channel: 'chrome', headless: true });
    for (const width of [390, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
      page.setDefaultTimeout(7000);
      const kit = {id:'old-kit',productId:'KIT-JOLLOF',name:'Saved test meal kit',category:'Meal Kits',quantity:1,price:10};
      await page.addInitScript(item => {
        if (localStorage.getItem('va-dunu-v2-cart') === null) localStorage.setItem('va-dunu-v2-cart',JSON.stringify([item]));
      },kit);
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin !== origin || route.request().method() !== 'GET') return route.abort();
        if (url.pathname.startsWith('/api/')) return route.fulfill({status:503,json:{error:'Local fixture'}});
        return route.continue();
      });
      await page.goto(origin + '/#/kit/KIT-JOLLOF');
      const recipe = page.locator('.recipe-reading');
      await recipe.getByRole('heading',{name:'Party Jollof',exact:true}).waitFor();
      await recipe.getByText('This kit isn’t available right now. You can cook the recipe from scratch.').waitFor();
      assert.equal(await recipe.getByRole('group',{name:'Scratch or Box Kit'}).count(),0);
      assert.equal(await recipe.getByText('Box kit express',{exact:true}).count(),0);
      await recipe.getByRole('button',{name:'Share recipe',exact:true}).waitFor();
      await recipe.getByRole('button',{name:'Jump to ingredients',exact:true}).click();
      await recipe.getByRole('button',{name:'Build grocery list',exact:true}).click();
      const grocery = page.getByRole('dialog',{name:'Grocery shopping list'});
      await grocery.waitFor();
      assert.equal(await grocery.getByText('Specialty bases and kits',{exact:true}).count(),0);
      await page.getByRole('button',{name:'Close grocery shopping list'}).click();
      await recipe.getByRole('button',{name:'Cook step-by-step',exact:true}).click();
      await page.getByRole('button',{name:'Next step',exact:true}).waitFor();
      await page.goto(origin + '/#/shop/bundle');
      await page.getByRole('heading',{name:'The Ghanaian pantry shelf.'}).waitFor();
      await page.getByRole('heading',{name:'Tomato Stew Base',exact:true}).waitFor();
      assert.equal(await page.getByRole('link',{name:'Meal kits',exact:true}).count(),0);
      await page.getByRole('button',{name:'Open preview bag and fresh list (0 items)'}).click();
      assert.equal(await page.getByText(kit.name,{exact:true}).count(),0);
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('va-dunu-v2-cart'))[0].productId),'KIT-JOLLOF');
      await page.getByRole('button',{name:'Close drawer'}).click();
      await page.getByRole('button',{name:/^Save to preview bag\s*:\s*Tomato Stew Base$/}).click();
      const bag = page.getByRole('dialog',{name:'Preview bag and fresh grocery list'});
      await bag.getByText('Tomato Stew Base',{exact:true}).waitFor();
      assert.equal(await bag.getByText(kit.name,{exact:true}).count(),0);
      await page.goto(origin + '/#/home');
      await page.getByRole('heading',{name:'Cook Ghana anywhere',exact:true}).waitFor();
      assert.equal(await page.getByText('Preview the kit lid scanner',{exact:true}).count(),0);
      assert.equal(await page.getByRole('group',{name:'Cooking mode'}).count(),0);
      await page.getByRole('button',{name: width > 1040 ? 'Search Va Dunu ⌘K' : 'Search Va Dunu', exact: true}).click();
      const search = page.getByRole('dialog',{name:'Va Dunu command palette'});
      await search.waitFor();
      assert.equal(await search.getByText('Build a 3-Box Ghana Feast Bundle',{exact:true}).count(),0);
      await search.locator('input').fill('Party Jollof');
      assert.equal(await search.getByText('Meal kits & pantry bases',{exact:true}).count(),0);
      await page.goto(origin + '/#/dinner');
      await page.getByRole('heading',{name:'Synchronized dinner clock',exact:true}).waitFor();
      assert.equal(await page.getByRole('heading',{name:'Box kits powering this table'}).count(),0);
      assert.equal(await page.getByRole('button',{name:'Box kit',exact:true}).count(),0);
      await page.getByRole('heading',{name:/Store-ready grocery list/}).waitFor();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      await page.close();
    }
  } finally {
    await browser?.close();
    if (vite.exitCode === null) { vite.kill(); await once(vite,'exit'); }
  }
});
