import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
after(() => vite.close());

const {
  NAVIGATION_PILLARS,
  EXPLORE_DESTINATIONS,
  formatHubPillLabel,
  formatHubUnitLabel,
  formatHubMetaLabel,
  resolveWebPillar,
} = await vite.ssrLoadModule('/packages/core/src/data/navigation.ts');
const { GLOBAL_HUBS, HUB_BY_ID } = await vite.ssrLoadModule('/packages/core/src/data/commerce.ts');

test('canonical four-pillar navigation registry defines exact cross-platform labels', () => {
  assert.deepEqual(
    NAVIGATION_PILLARS.map((pillar) => pillar.label),
    ['Cook', 'Dinner clock', 'Shop', 'Explore'],
  );
  assert.deepEqual(
    NAVIGATION_PILLARS.map((pillar) => pillar.mobileTab),
    ['index', 'clock', 'forge', 'explore'],
  );
});

test('canonical Explore destinations group Atlas, Pantry, and Host & chefs preview', () => {
  assert.deepEqual(
    EXPLORE_DESTINATIONS.map((dest) => [dest.label, dest.webSection, dest.mobileRoute, dest.preview]),
    [
      ['Ghana Atlas', 'atlas', '/atlas', false],
      ['Pantry & techniques', 'pantry', '/pantry', false],
      ['Host & chefs', 'partners', '/partners', true],
    ],
  );
});

test('resolveWebPillar maps every section to its canonical pillar', () => {
  assert.equal(resolveWebPillar('home'), 'cook');
  assert.equal(resolveWebPillar('recipe'), 'cook');
  assert.equal(resolveWebPillar('dinner'), 'dinner');
  assert.equal(resolveWebPillar('shop'), 'shop');
  assert.equal(resolveWebPillar('kit'), 'shop');
  assert.equal(resolveWebPillar('atlas'), 'explore');
  assert.equal(resolveWebPillar('pantry'), 'explore');
  assert.equal(resolveWebPillar('partners'), 'explore');
  assert.equal(resolveWebPillar(undefined), undefined);
});

test('market pill and unit labels cover all six GLOBAL_HUBS entries', () => {
  assert.equal(GLOBAL_HUBS.length, 6);
  assert.equal(formatHubPillLabel(HUB_BY_ID.us), 'US · USD');
  assert.equal(formatHubPillLabel(HUB_BY_ID.uk), 'UK · GBP');
  assert.equal(formatHubPillLabel(HUB_BY_ID.gh), 'GH · GHS');
  assert.equal(formatHubUnitLabel('us'), 'US units');
  assert.equal(formatHubUnitLabel('metric'), 'Metric');
  assert.equal(formatHubMetaLabel(HUB_BY_ID.us), 'USD · US units');
  assert.equal(formatHubMetaLabel(HUB_BY_ID.uk), 'GBP · Metric');
  assert.equal(formatHubMetaLabel(HUB_BY_ID.gh), 'GHS · Metric');
});
