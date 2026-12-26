import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';
import { handleApiRequest } from '../server/handler.mjs';
import { DEVELOPMENT_ROUTE, DEVELOPMENT_UPSTREAM, createInstacartDevelopmentHandler,
  createInstacartDevelopmentTransport } from '../server/instacartDevelopment.mjs';
import {
  INSTACART_SHOPPING_LIST_PATH, prepareInstacartShoppingList, qualifyInstacartShoppingList,
} from '../packages/core/src/services/instacartShoppingList.ts';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
after(() => vite.close());

const {
  ALL_RECIPES,
  DINNER_PRESETS,
  buildInstacartDisplayText,
  buildOrchestratedDinnerPlan,
  classifyTwoBasket,
  convertToRetailPack,
  deriveGroceryBasketView,
  estimateActiveSupermarketUsd,
  formatGroceryShoppingList,
  getActiveSupermarketItems,
  partitionGroceryListLines,
  stepBasketPackOverrides,
  toInstacartPackLine,
  toggleBasketItemExclusion,
  stepRetailPackCount,
} = await vite.ssrLoadModule('/packages/core/src/index.ts');

test('converts recipe rice cups into real US and metric store bags', () => {
  const oneCup = convertToRetailPack({
    name: 'Golden Sella parboiled basmati rice',
    quantity: 1,
    unit: 'cup',
    displayAmount: '1 cup',
    marketSection: 'Supermarket Pantry',
    unitSystem: 'us',
  });
  assert.equal(oneCup.packCount, 1);
  assert.equal(oneCup.packUnit, 'bag');
  assert.equal(oneCup.retailSummary, '1 × 2 lb bag');
  assert.equal(oneCup.idpUnit, 'bag');
  assert.equal(oneCup.pantryStatus, 'buy');

  const twelveCupsUs = convertToRetailPack({
    name: 'Golden Sella parboiled basmati rice',
    quantity: 12,
    unit: 'cups',
    displayAmount: '12 cups',
    marketSection: 'Supermarket Pantry',
    unitSystem: 'us',
  });
  assert.equal(twelveCupsUs.packSizeLabel, '5 lb bag');
  assert.equal(twelveCupsUs.packCount, 2);
  assert.equal(twelveCupsUs.retailSummary, '2 × 5 lb bag');

  const oneCupMetric = convertToRetailPack({
    name: 'Golden Sella parboiled basmati rice',
    quantity: 200,
    unit: 'g',
    displayAmount: '200 g',
    marketSection: 'Supermarket Pantry',
    unitSystem: 'metric',
  });
  assert.equal(oneCupMetric.retailSummary, '1 × 1 kg bag');
});

test('converts citrus juice, fractional produce, and butcher weights into buyable store quantities', () => {
  const limeJuice = convertToRetailPack({
    name: 'Fresh lime juice',
    quantity: 0.33,
    unit: 'cup',
    displayAmount: '1/3 cup',
    marketSection: 'Produce',
    unitSystem: 'us',
  });
  assert.equal(limeJuice.retailName, 'Fresh Limes');
  assert.equal(limeJuice.packCount, 3);
  assert.equal(limeJuice.retailSummary, '3 fresh limes');
  assert.equal(buildInstacartDisplayText(limeJuice.retailSummary, limeJuice.retailName), '3 fresh limes');

  const peppers = convertToRetailPack({
    name: 'Red bell peppers, sliced',
    quantity: 1.5,
    unit: 'large',
    displayAmount: '1 1/2 large',
    marketSection: 'Produce',
    unitSystem: 'us',
  });
  assert.equal(peppers.packCount, 2);
  assert.equal(peppers.retailSummary, '2 whole');

  const beefUs = convertToRetailPack({
    name: 'Beef sirloin, cubed',
    quantity: null,
    unit: '',
    displayAmount: '2 lb 6 oz',
    marketSection: 'Butcher & Fishmonger',
    unitSystem: 'us',
  });
  assert.equal(beefUs.packCount, 3);
  assert.equal(beefUs.retailSummary, '3 lb');
  assert.equal(beefUs.idpUnit, 'pound');

  const beefMetric = convertToRetailPack({
    name: 'Beef sirloin, cubed',
    quantity: null,
    unit: '',
    displayAmount: '1.1 kg',
    weightGrams: 1100,
    marketSection: 'Butcher & Fishmonger',
    unitSystem: 'metric',
  });
  assert.equal(beefMetric.retailSummary, '1.5 kg');
  assert.equal(beefMetric.idpUnit, 'kilogram');
  assert.equal(beefMetric.idpUnitMultiplier, 0.5);

  const tilapia = convertToRetailPack({
    name: '4 whole gutted tilapia',
    quantity: null,
    unit: '',
    displayAmount: 'For 6 guests',
    marketSection: 'Produce',
    unitSystem: 'us',
  });
  assert.equal(tilapia.retailName, 'Whole Cleaned Tilapia');
  assert.equal(tilapia.packCount, 4);
  assert.equal(tilapia.retailSummary, '4 whole fish');
  assert.equal(buildInstacartDisplayText(tilapia.retailSummary, tilapia.retailName), '4 Whole Cleaned Tilapia');

  const mushroomsForSkewers = convertToRetailPack({
    name: 'Cremini or king oyster mushrooms (for plant-forward skewers)',
    quantity: null,
    unit: '',
    displayAmount: '1 lb 3 oz',
    marketSection: 'Produce',
    unitSystem: 'us',
  });
  assert.equal(mushroomsForSkewers.retailName, 'King Oyster / Cremini Mushrooms');
  assert.equal(mushroomsForSkewers.retailSummary, '3 × 8 oz pack');
});

test('excludes tap water, auto-unchecks pantry staples, and keeps large frying oil active', () => {
  const split = classifyTwoBasket(
    [
      {
        name: 'Cold water',
        quantity: 4,
        unit: 'cups',
        displayAmount: '4 cups',
        marketSection: 'Supermarket Pantry',
        sourceLabel: 'Sobolo',
      },
      {
        name: 'Fine sea / kosher salt',
        quantity: 2,
        unit: 'tsp',
        displayAmount: '2 tsp',
        marketSection: 'Supermarket Pantry',
        sourceLabel: 'Jollof',
      },
      {
        name: 'Neutral cooking oil',
        quantity: 2,
        unit: 'tbsp',
        displayAmount: '2 tbsp',
        marketSection: 'Supermarket Pantry',
        sourceLabel: 'Chichinga',
      },
      {
        name: 'Neutral frying oil',
        quantity: 4,
        unit: 'cups',
        displayAmount: '4 cups',
        marketSection: 'Supermarket Pantry',
        sourceLabel: 'Kelewele',
      },
    ],
    undefined,
    'us'
  );

  assert.equal(split.excludedTapItems.length, 1);
  assert.equal(split.excludedTapItems[0].retailName, 'Water');

  const salt = split.supermarketItems.find((i) => i.retailName.includes('Salt'));
  const smallOil = split.supermarketItems.find((i) => i.retailName === 'Neutral Cooking Oil');
  const fryOil = split.supermarketItems.find((i) => i.retailName === 'Neutral Frying Oil');

  assert.ok(salt && salt.pantryStatus === 'pantry_staple' && salt.selected === false);
  assert.ok(smallOil && smallOil.pantryStatus === 'pantry_staple' && smallOil.selected === false);
  assert.ok(fryOil && fryOil.pantryStatus === 'buy' && fryOil.selected === true);
  assert.equal(fryOil.retailSummary, '1 × 48 fl oz bottle');
  assert.equal(split.pantryStapleCount, 2);
});

test('routes Va Dunu house bases to Basket 2 even when listed as Supermarket Pantry', () => {
  const split = classifyTwoBasket(
    [
      {
        name: 'Ghana Tomato Stew Base',
        quantity: 3,
        unit: 'cups',
        displayAmount: '3 cups',
        marketSection: 'Supermarket Pantry',
        sourceLabel: 'Party Jollof',
      },
      {
        name: 'Sobolo Concentrate',
        quantity: 2,
        unit: 'cups',
        displayAmount: '2 cups',
        marketSection: 'Supermarket Pantry',
        sourceLabel: 'Ruby Sobolo',
      },
      {
        name: 'Chichinga Dry Seasoning',
        quantity: 4,
        unit: 'tbsp',
        displayAmount: '4 tbsp',
        marketSection: 'Supermarket Pantry',
        sourceLabel: 'Chichinga',
      },
      {
        name: 'Golden Sella parboiled basmati rice',
        quantity: 3.33,
        unit: 'cups',
        displayAmount: '3 1/3 cups',
        marketSection: 'Supermarket Pantry',
        sourceLabel: 'Party Jollof',
      },
    ],
    undefined,
    'us'
  );

  assert.equal(split.supermarketItems.length, 1);
  assert.equal(split.supermarketItems[0].retailName, 'Golden Sella Basmati Rice');
  assert.equal(split.specialtyItems.length, 3);
  const productIds = split.recommendedVaDunuProducts.map((p) => p.product.id);
  assert.ok(productIds.includes('PANTRY-STEW'));
  assert.ok(productIds.includes('PANTRY-SOBOLO'));
  assert.ok(productIds.includes('KIT-CHICHINGA'));
});

test('Dinner Clock plan -> classifyTwoBasket -> toInstacartPackLine emits store-buyable packs', () => {
  const friday = DINNER_PRESETS[0];
  const plan = buildOrchestratedDinnerPlan(friday.dishes, friday.defaultGuests, 'us');

  const split = classifyTwoBasket(
    plan.consolidatedIngredients.map((ing) => ({
      name: ing.name,
      quantity: ing.countAmount ?? null,
      unit: ing.countUnit ?? '',
      displayAmount: ing.amountSummary,
      marketSection: ing.marketSection,
      sourceLabel: ing.sourceDishes.join(' + '),
      weightGrams: ing.weightGrams,
      volumeMl: ing.volumeMl,
      countAmount: ing.countAmount,
      countUnit: ing.countUnit,
    })),
    plan.recommendedKitProductIds[0],
    'us'
  );

  // Tap water excluded; Va Dunu house bases routed to Basket 2
  assert.ok(split.excludedTapItems.some((i) => i.retailName === 'Water'));
  assert.ok(split.specialtyItems.some((i) => /stew base/i.test(i.name)));

  const activeBuyLines = split.supermarketItems.filter((i) => i.selected);
  assert.ok(activeBuyLines.length >= 6);

  for (const item of activeBuyLines) {
    const line = toInstacartPackLine(item);
    assert.ok(line.quantity >= 0.5, `Expected positive quantity for ${line.name}`);
    assert.ok(
      !['cup', 'tablespoon', 'teaspoon'].includes(line.idpUnit),
      `Instacart line should not use raw recipe unit "${line.idpUnit}" for ${line.name}`
    );
    assert.ok(line.displayText.length > 0);
  }

  // Verify user pack stepper override works cleanly
  const rice = activeBuyLines.find((i) => /basmati rice/i.test(i.retailName));
  assert.ok(rice, 'Expected basmati rice in Basket 1');
  const bumpedRice = toInstacartPackLine(rice, 2);
  assert.equal(bumpedRice.quantity, 2);
  assert.equal(bumpedRice.displayAmount, '2 × 2 lb bag');
  assert.equal(bumpedRice.displayText, '2 × 2 lb bag Golden Sella Basmati Rice');
});

test('every ingredient across all recipes converts cleanly to a retail pack', () => {
  assert.ok(ALL_RECIPES.length >= 50);
  for (const recipe of ALL_RECIPES) {
    for (const ing of recipe.ingredients) {
      const pack = convertToRetailPack({
        name: ing.name,
        quantity: ing.usAmount,
        unit: ing.usUnit,
        displayAmount: ing.usAmount !== null ? `${ing.usAmount} ${ing.usUnit}`.trim() : 'To taste',
        marketSection: ing.marketSection,
        unitSystem: 'us',
      });
      assert.ok(pack.retailName.length > 0, `Missing retailName for ${ing.name} in ${recipe.id}`);
      assert.ok(pack.retailSummary.length > 0, `Missing retailSummary for ${ing.name} in ${recipe.id}`);
      assert.ok(pack.pantryStatus === 'tap_water' ? pack.packCount === 0 : pack.packCount >= 1);
    }
  }
});

test('Ghanaian dried seafood, white corn flour, and leafy greens are never misclassified into wrong fresh items', () => {
  const driedShrimp = convertToRetailPack({
    name: 'Ground dried shrimp',
    quantity: 3,
    unit: 'tbsp',
    displayAmount: '3 tbsp',
    marketSection: 'African & International Grocer',
  });
  assert.doesNotMatch(driedShrimp.retailName, /Raw Large Shrimp/i);
  assert.match(driedShrimp.retailName, /Dried Shrimp/i);

  const koobi = convertToRetailPack({
    name: 'Koobi (salted dried tilapia)',
    quantity: 45,
    unit: 'g',
    displayAmount: '45 g',
    marketSection: 'African & International Grocer',
  });
  assert.doesNotMatch(koobi.retailName, /Whole Cleaned Tilapia/i);
  assert.match(koobi.retailName, /Koobi/i);

  const whiteCorn = convertToRetailPack({
    name: 'Fine white corn flour (maize meal)',
    quantity: 2,
    unit: 'cups',
    displayAmount: '2 cups',
    marketSection: 'African & International Grocer',
  });
  assert.doesNotMatch(whiteCorn.retailName, /Yellow Cornmeal/i);
  assert.match(whiteCorn.retailName, /White Corn Flour/i);

  const kontomire = convertToRetailPack({
    name: 'Fresh kontomire (cocoyam leaves)',
    quantity: 1,
    unit: 'lb',
    displayAmount: '1 lb',
    marketSection: 'African & International Grocer',
  });
  assert.doesNotMatch(kontomire.retailName, /Fresh Spinach/i);
  assert.match(kontomire.retailName, /Kontomire/i);

  const peanutsMetric = convertToRetailPack({
    name: 'Dry-roasted unsalted peanuts',
    quantity: 145,
    unit: 'g',
    displayAmount: '145 g',
    marketSection: 'Supermarket Pantry',
    unitSystem: 'metric',
  });
  assert.equal(peanutsMetric.packUnit, 'pack');
});

function fixtureLine(name, quantity, unit, sourceLabel, options = {}) {
  return { name, quantity, unit, marketSection: 'Produce', displayAmount: 'Keep this local note', sourceLabel, ...options };
}

const list = [
  fixtureLine('Tomatoes', 4, 'each', 'Party Jollof'),
  fixtureLine('Goat', null, '', 'Light Soup', { weightGrams: 850 }),
  fixtureLine('Chickpeas', 2, 'cans', 'Groundnut Stew'),
  fixtureLine('Water', 1, 'liter', 'Party Jollof'),
  fixtureLine('Prekese', 2, 'each', 'Light Soup', { marketSection: 'African & International Grocer' }),
  fixtureLine('Stock', 1, 'ladle', 'Groundnut Stew'),
  fixtureLine('Salt', 1, 'tsp', 'Groundnut Stew', { quantityNeedsReview: true }),
];

test('Instacart handoff uses current line_item_measurements without guessing unknown amounts', () => {
  const prepared = prepareInstacartShoppingList(list, 'us');
  assert.deepEqual(prepared.payload, {
    title: 'Va Dunu shopping list', link_type: 'shopping_list', expires_in: 1,
    line_items: [
      { name: 'Tomatoes', line_item_measurements: [{ quantity: 4, unit: 'each' }] },
      { name: 'Goat', line_item_measurements: [{ quantity: 850, unit: 'gram' }] },
      { name: 'Chickpeas', line_item_measurements: [{ quantity: 2, unit: 'can' }] },
    ],
    landing_page_configuration: { partner_linkback_url: 'https://theghanatable.com/' },
  });
  assert.deepEqual(prepared.manualLines.map(({ row, reason }) => [row.name, reason]), [
    ['Water', 'onsite_water'], ['Prekese', 'specialty'],
    ['Stock', 'quantity_review'], ['Salt', 'quantity_review'],
  ]);
  assert.equal(prepared.manualLines[2].row.displayAmount, 'Keep this local note');

  const friday = DINNER_PRESETS[0];
  const plan = buildOrchestratedDinnerPlan(friday.dishes, friday.defaultGuests, 'us');
  const combined = plan.consolidatedIngredients.map(ing =>
    fixtureLine(ing.name, ing.countAmount ?? null, ing.countUnit ?? '', ing.sourceDishes.join(' + '), {
      weightGrams: ing.weightGrams, volumeMl: ing.volumeMl, countAmount: ing.countAmount,
      countUnit: ing.countUnit, marketSection: ing.marketSection, displayAmount: ing.amountSummary,
    }));
  const realRecipesFixture = prepareInstacartShoppingList(combined, 'us');
  assert.ok(friday.dishes.length >= 3);
  assert.ok(realRecipesFixture.payload.line_items.length > 5);
  assert.equal(realRecipesFixture.payload.line_items.length + realRecipesFixture.manualLines.length, combined.length);
  assert.ok(realRecipesFixture.payload.line_items.every(line =>
    !Object.hasOwn(line, 'quantity') && !Object.hasOwn(line, 'unit') &&
    line.line_item_measurements.every(m => Number.isFinite(m.quantity) && m.quantity > 0)));
});

test('disabled, unknown-quantity and unavailable-store states never invoke the provider', async () => {
  let calls = 0;
  const transport = { createShoppingList: async () => { calls++; throw new Error('should not run'); } };
  assert.deepEqual(await qualifyInstacartShoppingList(list, 'us'), { state: 'disabled', manualLines: list });
  assert.deepEqual(await qualifyInstacartShoppingList(list, 'us', { storeAvailable: false, transport }),
    { state: 'store_unavailable', manualLines: list });
  assert.deepEqual(await qualifyInstacartShoppingList(list, 'ca', { transport }),
    { state: 'store_unavailable', manualLines: list });
  assert.deepEqual(await qualifyInstacartShoppingList(list.slice(3), 'us', { transport }),
    { state: 'manual_only', manualLines: list.slice(3) });
  assert.equal(calls, 0);
});

test('mock transport accepts only Instacart shopping-list pages and never loses the local list on failure', async () => {
  const url = 'https://www.instacart.com/store/shopping_lists/12345?utm_source=instacart_idp';
  const success = await qualifyInstacartShoppingList(list, 'us', { transport: {
    createShoppingList: async (path, body) => {
      assert.equal(path, INSTACART_SHOPPING_LIST_PATH);
      assert.equal(body.line_items.length, 3);
      return { products_link_url: url };
    },
  } });
  assert.deepEqual(success, { state: 'shopping_list_ready', shoppingListUrl: url, manualLines: list.slice(3) });
  const rejected = [
    'https://www.instacart.com/store/cart', 'https://www.instacart.com/store/recipes/12345',
    'https://www.instacart.com/store/shopping_lists/12345?redirect=https%3A%2F%2Fexample.com',
    'https://www.instacart.com.example.com/store/shopping_lists/12345',
    'https://example.com@www.instacart.com/store/shopping_lists/12345',
    'http://www.instacart.com/store/shopping_lists/12345',
    'https://www.instacart.com/store/shopping_lists/abc',
    'https://www.instacart.com/store/s?k=tomatoes',
  ];
  for (const products_link_url of rejected) {
    const result = await qualifyInstacartShoppingList(list, 'us', { transport: {
      createShoppingList: async () => ({ products_link_url }),
    } });
    assert.deepEqual(result, { state: 'provider_unavailable', manualLines: list });
  }
  assert.deepEqual(await qualifyInstacartShoppingList(list, 'us', { transport: {
    createShoppingList: async () => { throw new Error('offline'); },
  } }), { state: 'provider_unavailable', manualLines: list });
});

test('legacy grocery endpoints cannot send or persist grocery data in production or local demo', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw Error('Unexpected outbound request'); });
  const counts = { ordersCount: 0, preordersCount: 0, groceryHandoffsCount: 0 };
  const store = { getHealthCounts: async () => counts, listGroceryHandoffs: () => assert.fail(),
    createGroceryHandoff: () => assert.fail() };
  const env = { VA_DUNU_ENABLE_LOCAL_DEMO_API: 'true', INSTACART_API_KEY: 'synthetic-not-a-credential' };
  async function call(method, url, settings) {
    const response = { writeHead(status, headers) { this.status = status; this.headers = headers; },
      end(body) { this.body = JSON.parse(body); } };
    await handleApiRequest({ method, url, body: { ingredients: list } }, response, { env: settings, store });
    return response;
  }
  for (const settings of [env, { ...env, NODE_ENV: 'production' }]) {
    for (const [method, url] of [['POST', '/api/grocery/checkout-link'], ['GET', '/api/grocery/handoffs']]) {
      const response = await call(method, url, settings);
      assert.equal(response.status, 503);
      assert.equal(response.headers['Cache-Control'], 'no-store');
      assert.deepEqual(response.body, { code: 'GROCERY_PROVIDER_DISABLED', error: 'Use your local grocery list.' });
    }
  }
  assert.equal((await call('GET', '/api/health', env)).body.instacartIdpMode, 'disabled');
  assert.equal(fetch.mock.callCount(), 0);
});

const devOrigin = 'https://grocery-qualification.example';
const devListUrl = 'https://www.instacart.com/store/shopping_lists/12345';
const fixture = (id = 'party-jollof', { origin = devOrigin, url = devOrigin + DEVELOPMENT_ROUTE,
  auth = 'subject-001', method = 'POST', body = JSON.stringify({ fixtureId: id }), type = 'application/json' } = {}) =>
  new Request(url, { method, headers: { origin, 'content-type': type, authorization: auth },
    ...(method === 'POST' ? { body } : {}) });
const upstreamResponse = (data = { products_link_url: devListUrl }, options = {}) => {
  const r = Response.json(data, { status: options.status ?? 200 });
  Object.defineProperties(r, {
    url: { value: options.url ?? DEVELOPMENT_UPSTREAM },
    redirected: { value: options.redirected ?? false },
  });
  return r;
};
const options = (overrides = {}) => ({
  enabled: true, environment: 'development', privateOrigin: devOrigin,
  authenticate: async req => req.headers.get('authorization'),
  consumeSharedBudget: async () => true,
  getSyntheticFixture: async () => list,
  transport: { createShoppingList: async () => ({ products_link_url: devListUrl }) },
  ...overrides,
});

test('development shopping-list qualification is unregistered and fails closed on each missing boundary', async () => {
  const noCall = async () => assert.fail('Admission should not have run');
  for (const override of [{ enabled: false }, { enabled: 'true' }, { environment: 'production' },
    { privateOrigin: 'http://qualification.example' }, { privateOrigin: 'https://theghanatable.com' },
    { consumeSharedBudget: null }, { transport: null }]) {
    const handle = createInstacartDevelopmentHandler(options({ authenticate: noCall, ...override }));
    const r = await handle(fixture());
    assert.equal(r.status, 503);
    assert.deepEqual(await r.json(), { state: 'disabled' });
  }
  const handle = createInstacartDevelopmentHandler(options({ authenticate: noCall }));
  assert.equal((await handle(fixture(undefined, { origin: 'https://other.example' }))).status, 404);
  assert.equal((await handle(fixture(undefined, { url: 'https://other.example' + DEVELOPMENT_ROUTE }))).status, 404);
  assert.equal((await handle(fixture(undefined, { url: devOrigin + DEVELOPMENT_ROUTE + '?fixtureId=x' }))).status, 404);
  assert.equal((await handle(fixture(undefined, { method: 'GET' }))).status, 405);
  const res = { writeHead(status) { this.status = status; }, end() {} };
  await handleApiRequest({ method: 'POST', url: DEVELOPMENT_ROUTE }, res, {
    env: { NODE_ENV: 'production', VA_DUNU_ENABLE_LOCAL_DEMO_API: 'true' },
    store: { createGroceryHandoff: noCall },
  });
  assert.equal(res.status, 503);
});

test('development handler never uses caller ingredients, origin or unauthenticated subjects', async () => {
  let transported = 0;
  const handle = createInstacartDevelopmentHandler(options({
    consumeSharedBudget: async () => assert.fail('Bad requests must not consume budget'),
    transport: { createShoppingList: async () => { transported++; return null; } },
  }));
  assert.equal((await handle(fixture(undefined, { auth: 'spoof!' }))).status, 403);
  for (const invalid of [
    fixture('surprise'),
    fixture(undefined, { type: 'application/x-www-form-urlencoded' }),
    fixture(undefined, { body: '{}' }),
    fixture(undefined, { body: '{"fixtureId":"party-jollof","ingredients":["private notes"]}' }),
    fixture(undefined, { body: '{"fixtureId":"party-jollof","notes":"' + 'x'.repeat(600) + '"}' }),
  ]) {
    const r = await handle(invalid);
    assert.equal(r.status, 400);
    assert.equal(r.headers.get('Cache-Control'), 'private, no-store');
    assert.deepEqual(await r.json(), { state: 'invalid_fixture' });
  }
  assert.equal(transported, 0);
});

test('development endpoint deduplicates same verified subject/fixture and refuses exhausted shared or local budgets', async () => {
  let calls = 0;
  let budget = 0;
  let clock = 0;
  const handle = createInstacartDevelopmentHandler(options({
    now: () => clock,
    consumeSharedBudget: async subject => { budget++; return subject !== 'subject-999'; },
    transport: { createShoppingList: async () => {
      calls++;
      await new Promise(resolve => setImmediate(resolve));
      return calls < 3 ? { products_link_url: devListUrl } : null;
    } },
  }));
  const both = await Promise.all([handle(fixture()), handle(fixture())]);
  for (const r of both) assert.deepEqual(await r.json(), { state: 'shopping_list_ready', shoppingListUrl: devListUrl });
  assert.equal(calls, 1);
  assert.equal(budget, 1);
  assert.equal((await handle(fixture())).status, 200);
  assert.equal(calls, 1, 'same subject reuses unexpired link');
  assert.equal((await handle(fixture(undefined, { auth: 'subject-002' }))).status, 200);
  assert.equal(calls, 2, 'no cross-subject cache reuse');
  assert.equal((await handle(fixture(undefined, { auth: 'subject-999' }))).status, 429);
  for (let i = 0; i < 3; i++) {
    const r = await handle(fixture('light-soup', { auth: 'subject-111' }));
    assert.equal(r.status, 503);
  }
  assert.equal((await handle(fixture('groundnut-stew', { auth: 'subject-111' }))).status, 429);
  clock += 60001;
  assert.equal((await handle(fixture('groundnut-stew', { auth: 'subject-111' }))).status, 503);
  assert.equal(calls, 6);
});

test('development transport pins the host and method, rejects redirects and bounds provider JSON without any real fetch', async () => {
  const outbound = [];
  let reply = upstreamResponse();
  const transport = createInstacartDevelopmentTransport({ developmentKey: 'synthetic-fake-key', fetchImpl: async (url, init) => {
    outbound.push({ url, init });
    return reply;
  } });
  assert.equal(createInstacartDevelopmentTransport({ developmentKey: 'synthetic-fake-key' }), null);
  const handle = createInstacartDevelopmentHandler(options({ transport }));
  assert.equal((await handle(fixture())).status, 200);
  assert.equal(outbound.length, 1);
  const [{ url, init }] = outbound;
  assert.equal(url, DEVELOPMENT_UPSTREAM);
  assert.equal(init.method, 'POST');
  assert.ok(init.signal instanceof AbortSignal);
  assert.equal(init.redirect, 'error');
  assert.equal(init.credentials, 'omit');
  assert.equal(init.headers.Authorization, 'Bearer synthetic-fake-key');
  assert.deepEqual(JSON.parse(init.body), prepareInstacartShoppingList(list, 'us').payload);
  await assert.rejects(transport.createShoppingList('/idp/v1/orders', {}));
  assert.equal(outbound.length, 1);

  for (const [i, invalid] of [
    upstreamResponse(undefined, { redirected: true }),
    upstreamResponse(undefined, { url: 'https://connect.instacart.com' + INSTACART_SHOPPING_LIST_PATH }),
    upstreamResponse({ products_link_url: 'https://www.instacart.com/store/cart' }),
    upstreamResponse({ products_link_url: devListUrl, excess: 'x'.repeat(4500) }),
    upstreamResponse(undefined, { status: 429 }),
  ].entries()) {
    reply = invalid;
    const r = await handle(fixture(undefined, { auth: 'subject-90' + i }));
    assert.equal(r.status, 503);
    assert.deepEqual(await r.json(), { state: 'provider_unavailable' });
  }
});

test('development qualification also bounds global attempts and concurrent upstream calls', async () => {
  let calls = 0;
  const global = createInstacartDevelopmentHandler(options({
    consumeSharedBudget: async (_subject, policy) => {
      assert.deepEqual(policy, { namespace: 'va-dunu-instacart-development', windowMs: 60000,
        globalAttempts: 12, subjectAttempts: 3 });
      return true;
    },
    transport: { createShoppingList: async () => { calls++; return null; } },
  }));
  for (let i = 0; i < 12; i++) {
    assert.equal((await global(fixture(undefined, { auth: 'tester-' + i }))).status, 503);
  }
  assert.equal((await global(fixture(undefined, { auth: 'tester-999' }))).status, 429);
  assert.equal(calls, 12);

  const active = new Map();
  const limited = createInstacartDevelopmentHandler(options({
    getSyntheticFixture: async (_id, subject) => {
      await new Promise(resolve => active.set(subject, resolve));
      return list;
    },
  }));
  const requests = Array.from({ length: 4 }, (_, i) => limited(fixture(undefined, { auth: 'tester-' + i })));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(active.size, 4);
  assert.equal((await limited(fixture(undefined, { auth: 'tester-999' }))).status, 429);
  for (const resolve of active.values()) resolve();
  assert.deepEqual((await Promise.all(requests)).map(r => r.status), [200, 200, 200, 200]);
});

test('specialty recipe volumes scale to the corresponding retail pack counts', () => {
  for (const [name, cups, grams, count] of [
    ['Ground dried shrimp or prawn', 3, 300, 3],
    ['Sun-dried Keta schoolboys', 6, 480, 4],
    ['Ground agushie', 5, 600, 3],
    ['Dried whole tiger nuts', 8, 1200, 3],
    ['Palm fruit cream', 9, 2160, 3],
  ]) {
    const item = { name, displayAmount: '', marketSection: 'African & International Grocer' };
    assert.equal(convertToRetailPack({ ...item, quantity: cups, unit: 'cups' }).packCount, count, name);
    assert.equal(convertToRetailPack({ ...item, quantity: grams, unit: 'g', unitSystem: 'metric' }).packCount, count, name);
  }
});

test('accented cassava couscous names route to the specialty basket with a scaled pack count', () => {
  for (const name of ['Fermented akyɛkɛ', 'Dried attiéké', 'Dried attiéké'.normalize('NFD')]) {
    const { specialtyItems } = classifyTwoBasket([{ name, quantity: 6, unit: 'cups', displayAmount: '6 cups',
      marketSection: 'African & International Grocer', sourceLabel: 'VD-053' }]);
    assert.equal(specialtyItems[0]?.retailName, 'Akyɛkɛ (Attiéké Cassava Couscous)');
    assert.equal(specialtyItems[0].packCount, 2);
  }
});

test('manual grocery pack edits remain one step above twenty', () => {
  assert.equal(stepRetailPackCount(24,1),25);
  assert.equal(stepRetailPackCount(24,-1),23);
  assert.equal(stepRetailPackCount(20,1),21);
  assert.equal(stepRetailPackCount(1,-1),1);
  assert.equal(stepRetailPackCount(Number.MAX_SAFE_INTEGER,1),Number.MAX_SAFE_INTEGER);
});

test('partitionGroceryListLines keeps qualitative tap water out of manual review and passes it to classifyTwoBasket', () => {
  const { knownLines, manualLines } = partitionGroceryListLines(
    [
      {
        name: 'Cold water',
        quantity: null,
        unit: '',
        displayAmount: 'As needed',
        marketSection: 'Supermarket Pantry',
        sourceLabel: 'Banku',
      },
      {
        name: 'Fresh ginger',
        quantity: null,
        unit: '',
        displayAmount: 'To taste',
        marketSection: 'Produce',
        sourceLabel: 'Kelewele',
      },
      {
        name: 'Roma tomatoes',
        quantity: 6,
        unit: 'each',
        displayAmount: '6 medium',
        marketSection: 'Produce',
        sourceLabel: 'Party Jollof',
      },
    ],
    'us'
  );

  assert.deepEqual(
    manualLines.map((line) => line.name),
    ['Fresh ginger']
  );
  assert.deepEqual(
    knownLines.map((line) => line.name),
    ['Cold water', 'Roma tomatoes']
  );

  const split = classifyTwoBasket(knownLines, undefined, 'us');
  assert.equal(split.excludedTapItems.length, 1);
  assert.equal(split.excludedTapItems[0].retailName, 'Water');
  assert.equal(split.supermarketItems.length, 1);
});

test('shared two-basket helpers filter active items, round USD totals, toggle exclusions, and step pack overrides', () => {
  const split = classifyTwoBasket(
    [
      {
        name: 'Golden Sella parboiled basmati rice',
        quantity: 2,
        unit: 'cups',
        displayAmount: '2 cups',
        marketSection: 'Supermarket Pantry',
        sourceLabel: 'Party Jollof',
      },
      {
        name: 'Fine sea / kosher salt',
        quantity: 2,
        unit: 'tsp',
        displayAmount: '2 tsp',
        marketSection: 'Supermarket Pantry',
        sourceLabel: 'Party Jollof',
      },
    ],
    undefined,
    'us'
  );

  const rice = split.supermarketItems.find((item) => /basmati rice/i.test(item.retailName));
  const salt = split.supermarketItems.find((item) => /salt/i.test(item.retailName));
  assert.ok(rice && rice.selected === true);
  assert.ok(salt && salt.selected === false);

  // Default active filtering excludes auto-unchecked pantry staples
  assert.deepEqual(
    getActiveSupermarketItems(split.supermarketItems).map((item) => item.id),
    [rice.id]
  );

  // Toggling exclusions flips default-selected and default-unselected items without mutating input
  const initialOverrides = {};
  const riceExcluded = toggleBasketItemExclusion(initialOverrides, rice.id, rice.selected);
  assert.deepEqual(initialOverrides, {});
  assert.equal(riceExcluded[rice.id], true);
  assert.deepEqual(getActiveSupermarketItems(split.supermarketItems, riceExcluded), []);

  const riceRestored = toggleBasketItemExclusion(riceExcluded, rice.id, rice.selected);
  assert.equal(riceRestored[rice.id], false);

  const saltIncluded = toggleBasketItemExclusion(initialOverrides, salt.id, salt.selected);
  assert.equal(saltIncluded[salt.id], false);
  assert.deepEqual(
    getActiveSupermarketItems(split.supermarketItems, saltIncluded).map((item) => item.id),
    [rice.id, salt.id]
  );

  // Rounded USD estimation respects packOverrides and clamps non-positive overrides to 1
  const activeBoth = getActiveSupermarketItems(split.supermarketItems, saltIncluded);
  assert.equal(
    estimateActiveSupermarketUsd(activeBoth, {}),
    Math.round(rice.packCount * rice.unitPackPriceUsd + salt.packCount * salt.unitPackPriceUsd)
  );
  assert.equal(
    estimateActiveSupermarketUsd(activeBoth, { [rice.id]: 3, [salt.id]: 0 }),
    Math.round(3 * rice.unitPackPriceUsd + 1 * salt.unitPackPriceUsd)
  );

  // Decrement clamps at 1 and leaves excludedOverrides unchanged
  const excludedState = {
    excludedOverrides: { [rice.id]: true },
    packOverrides: {},
  };
  const decremented = stepBasketPackOverrides(excludedState, rice.id, 1, -1);
  assert.equal(decremented.packOverrides[rice.id], 1);
  assert.equal(decremented.excludedOverrides[rice.id], true);

  // Positive increment steps count and clears exclusion override (sets to false)
  const incremented = stepBasketPackOverrides(decremented, rice.id, 1, 1);
  assert.equal(incremented.packOverrides[rice.id], 2);
  assert.equal(incremented.excludedOverrides[rice.id], false);
  assert.deepEqual(
    getActiveSupermarketItems(split.supermarketItems, incremented.excludedOverrides).map((item) => item.id),
    [rice.id]
  );
});

test('deriveGroceryBasketView resolves hub providers, meal-kit filtering, row pack math, and search URLs', () => {
  const items = [
    {
      name: 'Golden Sella parboiled basmati rice',
      quantity: 2,
      unit: 'cups',
      displayAmount: '2 cups',
      marketSection: 'Supermarket Pantry',
      sourceLabel: 'Party Jollof',
    },
    {
      name: 'Fine sea / kosher salt',
      quantity: 2,
      unit: 'tsp',
      displayAmount: '2 tsp',
      marketSection: 'Supermarket Pantry',
      sourceLabel: 'Party Jollof',
    },
    {
      name: 'Black Shito',
      quantity: 2,
      unit: 'tbsp',
      displayAmount: '2 tbsp',
      marketSection: 'African & International Grocer',
      sourceLabel: 'Party Jollof',
    },
    {
      name: 'Fresh ginger',
      quantity: null,
      unit: '',
      displayAmount: 'To taste',
      marketSection: 'Produce',
      sourceLabel: 'Party Jollof',
    },
    {
      name: 'Cold water',
      quantity: null,
      unit: '',
      displayAmount: 'As needed',
      marketSection: 'Supermarket Pantry',
      sourceLabel: 'Party Jollof',
    },
  ];

  const base = deriveGroceryBasketView({
    hubId: 'us',
    unitSystem: 'us',
    items,
    defaultKitProductId: 'KIT-JOLLOF',
    includeMealKits: true,
    providerId: 'walmart-us',
  });

  assert.equal(base.activeProvider.id, 'walmart-us');
  assert.ok(base.providers.some((p) => p.id === 'instacart-us'));
  assert.ok(base.split.recommendedVaDunuProducts.some(({ product }) => product.category === 'Meal Kits'));
  assert.equal(base.manualLines.length, 1);
  assert.equal(base.manualLines[0].name, 'Fresh ginger');
  assert.equal(base.split.excludedTapItems.length, 1);
  assert.equal(base.hasShoppingLines, true);
  assert.match(base.providerSearchUrl, /^https:\/\/www\.walmart\.com\/search\?q=/);

  const riceRow = base.supermarketRows.find((row) => /basmati rice/i.test(row.item.retailName));
  const saltRow = base.supermarketRows.find((row) => /salt/i.test(row.item.retailName));
  assert.ok(riceRow && riceRow.excluded === false && riceRow.isStaple === false);
  assert.ok(saltRow && saltRow.excluded === true && saltRow.isStaple === true);
  assert.equal(riceRow.packCount, riceRow.item.packCount);
  assert.equal(riceRow.linePriceUsd, Math.max(1, Math.round(riceRow.packCount * riceRow.item.unitPackPriceUsd)));
  assert.equal(base.activeSupermarketItems.length, 1);
  assert.equal(base.estimatedActiveUsd, Math.round(riceRow.packCount * riceRow.item.unitPackPriceUsd));

  // Optional meal-kit filtering removes Meal Kits and falls back to default provider when providerId is unknown
  const noKits = deriveGroceryBasketView({
    hubId: 'us',
    unitSystem: 'us',
    items,
    defaultKitProductId: 'KIT-JOLLOF',
    includeMealKits: false,
    providerId: 'non-existent-provider',
    overrides: {
      excludedOverrides: { [riceRow.item.id]: false, [saltRow.item.id]: false },
      packOverrides: { [riceRow.item.id]: 3 },
    },
  });

  assert.equal(noKits.activeProvider.id, 'instacart-us');
  assert.equal(
    noKits.split.recommendedVaDunuProducts.some(({ product }) => product.category === 'Meal Kits'),
    false
  );
  const updatedRiceRow = noKits.supermarketRows.find((row) => row.item.id === riceRow.item.id);
  assert.equal(updatedRiceRow.packCount, 3);
  assert.match(updatedRiceRow.liveSummary, /^3 × /);
  assert.equal(updatedRiceRow.linePriceUsd, Math.max(1, Math.round(3 * riceRow.item.unitPackPriceUsd)));
  assert.equal(noKits.activeSupermarketItems.length, 2);

  // Excluding all supermarket items produces a null providerSearchUrl while keeping specialty/manual lines active
  const allExcluded = deriveGroceryBasketView({
    hubId: 'gh',
    unitSystem: 'metric',
    items,
    overrides: {
      excludedOverrides: { [riceRow.item.id]: true, [saltRow.item.id]: true },
    },
  });
  assert.equal(allExcluded.activeProvider.id, 'hubtel-gh');
  assert.equal(allExcluded.activeSupermarketItems.length, 0);
  assert.equal(allExcluded.providerSearchUrl, null);
  assert.equal(allExcluded.hasShoppingLines, true);

  // Empty item list sets hasShoppingLines to false
  const empty = deriveGroceryBasketView({ hubId: 'us', items: [] });
  assert.equal(empty.hasShoppingLines, false);
  assert.equal(empty.providerSearchUrl, null);
  assert.equal(empty.estimatedActiveUsd, 0);
});

test('formatGroceryShoppingList produces canonical sectioned plain text with overrides, empty sections, and missing manual amounts', () => {
  const view = deriveGroceryBasketView({
    hubId: 'us',
    unitSystem: 'us',
    items: [
      {
        name: 'Golden Sella parboiled basmati rice',
        quantity: 2,
        unit: 'cups',
        displayAmount: '2 cups',
        marketSection: 'Supermarket Pantry',
        sourceLabel: 'Party Jollof',
      },
      {
        name: 'Black Shito',
        quantity: 2,
        unit: 'tbsp',
        displayAmount: '2 tbsp',
        marketSection: 'African & International Grocer',
        sourceLabel: 'Party Jollof',
      },
      {
        name: 'Fresh ginger',
        quantity: null,
        unit: '',
        displayAmount: 'To taste',
        marketSection: 'Produce',
        sourceLabel: 'Party Jollof',
      },
      {
        name: 'Scotch bonnet pepper',
        quantity: null,
        unit: '',
        displayAmount: '',
        marketSection: 'Produce',
        sourceLabel: 'Old list',
      },
    ],
  });

  const rice = view.activeSupermarketItems[0];
  const fullList = formatGroceryShoppingList({
    title: 'Party Jollof',
    activeSupermarketItems: view.activeSupermarketItems,
    specialtyItems: view.split.specialtyItems,
    manualLines: view.manualLines,
    packOverrides: { [rice.id]: 3 },
  });

  assert.equal(
    fullList,
    [
      'Party Jollof',
      'Supermarket groceries',
      `- ${rice.retailName}: 3 × ${rice.packSizeLabel} (Recipe needs ${rice.recipeNeedLabel})`,
      'Specialty groceries',
      `- ${view.split.specialtyItems[0].name}: ${view.split.specialtyItems[0].recipeNeedLabel}`,
      'Check these amounts before shopping',
      '- Fresh ginger: To taste (Party Jollof; confirm amount)',
      '- Scotch bonnet pepper: Amount not provided (Old list; confirm amount)',
    ].join('\n')
  );

  // Empty sections are omitted cleanly
  const manualOnly = formatGroceryShoppingList({
    title: 'Va Dunu Fresh Market List',
    activeSupermarketItems: [],
    specialtyItems: [],
    manualLines: [
      {
        name: 'Old produce mix',
        quantity: null,
        unit: '',
        displayAmount: '',
        marketSection: 'Produce',
        sourceLabel: 'Old list',
      },
    ],
  });
  assert.equal(
    manualOnly,
    [
      'Va Dunu Fresh Market List',
      'Check these amounts before shopping',
      '- Old produce mix: Amount not provided (Old list; confirm amount)',
    ].join('\n')
  );
  assert.equal(manualOnly.includes('Supermarket groceries'), false);
  assert.equal(manualOnly.includes('Specialty groceries'), false);

  // Non-positive pack override clamps to 1
  const clamped = formatGroceryShoppingList({
    title: 'Party Jollof',
    activeSupermarketItems: [rice],
    specialtyItems: [],
    manualLines: [],
    packOverrides: { [rice.id]: 0 },
  });
  assert.match(clamped, new RegExp(`- ${rice.retailName}: 1 × `));
  assert.equal(clamped.includes('Specialty groceries'), false);
  assert.equal(clamped.includes('Check these amounts before shopping'), false);
});

test('Box Kit Dinner Clock plans never turn compound kit strings into wrong single retail packs and emit valid Instacart packs for quantifiable items', () => {
  for (const unitSystem of ['us', 'metric']) {
    // Groundnut Soup (2 1/2 lb bone-in chicken + "4 tomatoes, 1 onion, ginger") + Chichinga ("3 lb cubed beef sirloin or mushrooms" + neutral oil)
    const plan = buildOrchestratedDinnerPlan(
      [
        { recipeId: 'VD-024', mode: 'kit' },
        { recipeId: 'VD-031', mode: 'kit' },
      ],
      10,
      unitSystem
    );

    const gingerCompound = plan.consolidatedIngredients.find((ing) => /4 tomatoes, 1 onion, ginger/i.test(ing.name));
    assert.ok(gingerCompound, `Expected compound tomatoes/onion/ginger line (${unitSystem})`);
    assert.equal(gingerCompound.quantityNeedsReview, true);
    assert.equal(gingerCompound.retailPack.retailName, '4 tomatoes, 1 onion, ginger');
    assert.equal(gingerCompound.retailPack.retailSummary, 'Check recipe');

    const proteinChoice = plan.consolidatedIngredients.find((ing) => /cubed beef sirloin or mushrooms/i.test(ing.name));
    assert.ok(proteinChoice, `Expected beef sirloin or mushrooms line (${unitSystem})`);
    assert.equal(proteinChoice.quantityNeedsReview, true);
    assert.notEqual(proteinChoice.retailPack.retailName, 'Cremini Mushrooms');
    assert.equal(proteinChoice.retailPack.retailSummary, 'Check recipe');

    const chicken = plan.consolidatedIngredients.find((ing) => /bone-in chicken/i.test(ing.name));
    assert.ok(chicken, `Expected parsed bone-in chicken (${unitSystem})`);
    assert.equal(chicken.quantityNeedsReview, false);
    assert.ok((chicken.weightGrams ?? 0) > 1000);

    const groceryLines = plan.consolidatedIngredients.map((ing) => ({
      name: ing.name,
      quantity: ing.countAmount ?? null,
      unit: ing.countUnit ?? '',
      displayAmount: ing.amountSummary,
      marketSection: ing.marketSection,
      sourceLabel: ing.sourceDishes.join(' + '),
      weightGrams: ing.weightGrams,
      volumeMl: ing.volumeMl,
      countAmount: ing.countAmount,
      countUnit: ing.countUnit,
      quantityNeedsReview: ing.quantityNeedsReview,
    }));

    const { knownLines, manualLines } = partitionGroceryListLines(groceryLines, unitSystem);
    const split = classifyTwoBasket(knownLines, plan.recommendedKitProductIds[0], unitSystem);

    assert.ok(split.supermarketItems.some((item) => /chicken/i.test(item.retailName)));
    assert.ok(split.supermarketItems.some((item) => /neutral cooking oil/i.test(item.retailName)));
    assert.equal(
      split.supermarketItems.some((item) => /Cremini Mushrooms|Fresh Ginger Root/i.test(item.retailName)),
      false
    );
    assert.ok(manualLines.some((line) => /4 tomatoes, 1 onion, ginger/i.test(line.name)));
    assert.ok(manualLines.some((line) => /cubed beef sirloin or mushrooms/i.test(line.name)));

    for (const item of split.supermarketItems.filter((i) => i.selected)) {
      const packLine = toInstacartPackLine(item);
      assert.ok(packLine.quantity > 0);
      assert.ok(packLine.displayText.length > 0);
    }
  }
});

