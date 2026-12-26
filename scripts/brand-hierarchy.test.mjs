import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));

const vite = await createServer({
  configFile: false,
  resolve: {
    alias: {
      '@va-dunu/core': fileURLToPath(new URL('../packages/core/src/index.ts', import.meta.url)),
    },
  },
  server: { middlewareMode: true, hmr: false },
});
after(() => vite.close());

const {
  BRAND_HIERARCHY,
  BRAND_IMPRINT,
  BRAND_LOCKUP,
  BRAND_NAME,
  formatEditorialAriaLabel,
  formatEditorialCallout,
  formatEditorialKicker,
  formatHomeTitle,
  formatPageTitle,
  formatRecipeShareMessage,
  formatRecipeShareTitle,
} = await vite.ssrLoadModule('/packages/core/src/index.ts');

const { menuShareText } = await vite.ssrLoadModule('/src/components/hosting/menuShareCard.ts');

function walkFiles(dir, predicate) {
  const results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath, predicate));
    } else if (predicate(fullPath)) {
      results.push(fullPath);
    }
  }
  return results;
}

test('shared brand module exports canonical Va Dunu primary and Ghana Table imprint formatters', () => {
  assert.equal(BRAND_NAME, 'Va Dunu');
  assert.equal(BRAND_IMPRINT, 'The Ghana Table');
  assert.equal(BRAND_LOCKUP, 'Va Dunu · The Ghana Table');
  assert.deepEqual(BRAND_HIERARCHY, {
    primaryName: 'Va Dunu',
    editorialImprint: 'The Ghana Table',
    lockup: 'Va Dunu · The Ghana Table',
    primaryUppercase: 'VA DUNU',
    imprintUppercase: 'THE GHANA TABLE',
    lockupUppercase: 'VA DUNU · THE GHANA TABLE',
  });

  assert.equal(formatHomeTitle('Cook Ghana Anywhere'), 'Va Dunu | Cook Ghana Anywhere');
  assert.equal(formatPageTitle('Party Jollof'), 'Party Jollof | Va Dunu');
  assert.equal(formatRecipeShareTitle('Party Jollof'), 'Party Jollof | Va Dunu');
  assert.equal(
    formatRecipeShareMessage('Party Jollof', 'Rich tomato and pepper base'),
    'Party Jollof — Rich tomato and pepper base (Va Dunu)',
  );
  assert.equal(
    formatEditorialCallout('Cook’s note'),
    'Va Dunu · The Ghana Table / Cook’s note',
  );
  assert.equal(
    formatEditorialKicker('Local rehearsal'),
    'Va Dunu · The Ghana Table · Local rehearsal',
  );
  assert.equal(formatEditorialAriaLabel('issues'), 'Va Dunu · The Ghana Table issues');
});

test('core web and mobile metadata files preserve Va Dunu as primary brand', () => {
  const indexHtml = readFileSync(join(repoRoot, 'index.html'), 'utf8');
  assert.match(indexHtml, new RegExp(`<title>${BRAND_NAME} \\|`));
  assert.match(indexHtml, new RegExp(`<meta name="apple-mobile-web-app-title" content="${BRAND_NAME}" />`));
  assert.match(indexHtml, new RegExp(`<meta property="og:site_name" content="${BRAND_NAME}" />`));
  assert.match(indexHtml, new RegExp(`<meta property="og:title" content="${BRAND_NAME} \\|`));
  assert.match(indexHtml, new RegExp(`<meta name="twitter:title" content="${BRAND_NAME} \\|`));

  const manifest = JSON.parse(readFileSync(join(repoRoot, 'public/manifest.webmanifest'), 'utf8'));
  assert(manifest.name.startsWith(BRAND_NAME), 'manifest name should start with Va Dunu');
  assert.equal(manifest.short_name, BRAND_NAME);

  const appJson = JSON.parse(readFileSync(join(repoRoot, 'apps/mobile/app.json'), 'utf8'));
  assert.equal(appJson.expo.name, BRAND_NAME);
});

test('static recipe share pages lead with Va Dunu and pair The Ghana Table as imprint', () => {
  const shareFiles = walkFiles(join(repoRoot, 'public/r'), (file) => file.endsWith('.html'));
  assert(shareFiles.length >= 2, 'expected static recipe share pages in public/r');

  for (const file of shareFiles) {
    const html = readFileSync(file, 'utf8');
    const titleMatch = html.match(/<title>([^<]+)<\/title>/);
    const ogSiteNameMatch = html.match(/<meta property="og:site_name" content="([^"]+)">/);
    const ogTitleMatch = html.match(/<meta property="og:title" content="([^"]+)">/);
    const mastheadMatch = html.match(/<p class="masthead">([^<]+)<\/p>/);

    assert(titleMatch, `${file} must have a <title>`);
    assert(titleMatch[1].endsWith(`| ${BRAND_NAME}`), `${file} <title> must end with "| ${BRAND_NAME}"`);
    assert(!titleMatch[1].includes(BRAND_IMPRINT), `${file} <title> must not use ${BRAND_IMPRINT} as primary brand`);

    assert(ogSiteNameMatch, `${file} must have og:site_name`);
    assert.equal(ogSiteNameMatch[1], BRAND_NAME, `${file} og:site_name must be ${BRAND_NAME}`);

    assert(ogTitleMatch, `${file} must have og:title`);
    assert(ogTitleMatch[1].endsWith(`| ${BRAND_NAME}`), `${file} og:title must end with "| ${BRAND_NAME}"`);
    assert(!ogTitleMatch[1].includes(BRAND_IMPRINT), `${file} og:title must not use ${BRAND_IMPRINT} as primary brand`);

    assert(mastheadMatch, `${file} must have a .masthead`);
    assert(mastheadMatch[1].startsWith(BRAND_NAME), `${file} .masthead must lead with ${BRAND_NAME}`);
    assert.equal(mastheadMatch[1], BRAND_LOCKUP, `${file} .masthead must use canonical lockup`);

    assert(
      html.includes('https://theghanatable.com/r/'),
      `${file} must preserve existing https://theghanatable.com/r/ share URLs`,
    );
  }
});

test('hosting share text leads with Va Dunu paired with The Ghana Table imprint', () => {
  const text = menuShareText(
    {
      occasion: 'Sunday family table',
      serveAt: '18:30',
      slots: [
        {
          id: 'slot-1',
          dish: 'Party Jollof',
          portions: 12,
          hostOwned: true,
          bringBy: '18:00',
        },
      ],
    },
    null,
  );
  assert(
    text.startsWith(`${BRAND_HIERARCHY.lockupUppercase}\n`),
    'menuShareText must lead with VA DUNU · THE GHANA TABLE',
  );
});

test('no web or mobile UI file introduces standalone The Ghana Table primary titles or unattributed imprints', () => {
  const uiFiles = [
    ...walkFiles(join(repoRoot, 'src'), (file) => /\.(?:ts|tsx)$/.test(file)),
    ...walkFiles(join(repoRoot, 'apps/mobile/app'), (file) => /\.(?:ts|tsx)$/.test(file)),
  ];

  const violations = [];
  for (const file of uiFiles) {
    const source = readFileSync(file, 'utf8');
    const lines = source.split('\n');
    lines.forEach((line, index) => {
      const trimmed = line.trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*') || trimmed.startsWith('{/*')) {
        return;
      }
      if (/\bThe Ghana Table\b|\bTHE GHANA TABLE\b/.test(line)) {
        violations.push(`${file.slice(repoRoot.length)}:${index + 1}: ${trimmed}`);
      }
    });
  }

  assert.deepEqual(
    violations,
    [],
    `Found hardcoded standalone "The Ghana Table" strings in UI files; use @va-dunu/core brand helpers instead:\n${violations.join('\n')}`,
  );
});
