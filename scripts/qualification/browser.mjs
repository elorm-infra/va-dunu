import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { requireValue } from './config.mjs';

export async function launchQualificationBrowser(env = process.env) {
  requireValue(typeof env.PLAYWRIGHT_MODULE === 'string' && isAbsolute(env.PLAYWRIGHT_MODULE), 'BROWSER_MODULE_REQUIRED');
  const { chromium } = await import(pathToFileURL(env.PLAYWRIGHT_MODULE).href);
  return chromium.launch({
    headless: true,
    env: Object.fromEntries(['PATH', 'HOME', 'TMPDIR', 'DISPLAY'].filter(key => env[key]).map(key => [key, env[key]])),
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let browser;
  try {
    browser = await launchQualificationBrowser();
    const page = await browser.newPage();
    await page.goto('about:blank');
    console.log('Qualification Chromium launch passed.');
  } catch {
    console.error('Qualification Chromium launch failed.');
    process.exitCode = 1;
  } finally {
    await browser?.close();
  }
}
