import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
after(() => vite.close());

const {
  GATHERING_PLAN_KEY,
  MAX_GUESTS,
  MIN_GUESTS,
  canMarkMissingPiece,
  estimateMissingPiece,
  formatGatheringPlanText,
  isSameGatheringPlan,
  isValidGatheringDate,
  parseGatheringPlan,
  validateGuestInput,
} = await vite.ssrLoadModule('/packages/core/src/hosting/planner.ts');

const basePlan = {
  hubId: 'us',
  city: 'Washington DC',
  guests: 18,
  date: '2027-02-13',
  menuId: 'HP-01',
  service: 'cook',
  plantForward: true,
  needsStewBase: true,
};

test('exports stable storage key and guest limits', () => {
  assert.equal(GATHERING_PLAN_KEY, 'va-dunu-gathering-plan-v1');
  assert.equal(MIN_GUESTS, 1);
  assert.equal(MAX_GUESTS, 500);
  assert.deepEqual(validateGuestInput('18'), { valid: true, value: 18, error: '' });
});

test('parseGatheringPlan accepts valid plans and preserves legacy compatibility without needsStewBase', () => {
  const parsed = parseGatheringPlan(JSON.stringify(basePlan));
  assert.deepEqual(parsed, basePlan);

  const { needsStewBase: _omitted, ...legacyPlan } = basePlan;
  const parsedLegacy = parseGatheringPlan(JSON.stringify(legacyPlan));
  assert.deepEqual(parsedLegacy, { ...legacyPlan, needsStewBase: false });

  // Incompatible service/menu strips needsStewBase instead of rejecting the plan
  const dropoffParsed = parseGatheringPlan(
    JSON.stringify({ ...basePlan, service: 'dropoff', needsStewBase: true })
  );
  assert.equal(dropoffParsed?.needsStewBase, false);
});

test('parseGatheringPlan rejects malformed JSON and invalid fields', () => {
  assert.equal(parseGatheringPlan(null), null);
  assert.equal(parseGatheringPlan(''), null);
  assert.equal(parseGatheringPlan('{bad json'), null);
  assert.equal(parseGatheringPlan('[]'), null);
  assert.equal(parseGatheringPlan(JSON.stringify({ ...basePlan, hubId: 'mars' })), null);
  assert.equal(parseGatheringPlan(JSON.stringify({ ...basePlan, city: 'London' })), null);
  assert.equal(parseGatheringPlan(JSON.stringify({ ...basePlan, guests: 0 })), null);
  assert.equal(parseGatheringPlan(JSON.stringify({ ...basePlan, guests: 501 })), null);
  assert.equal(parseGatheringPlan(JSON.stringify({ ...basePlan, guests: 12.5 })), null);
  assert.equal(parseGatheringPlan(JSON.stringify({ ...basePlan, date: '2027-02-30' })), null);
  assert.equal(parseGatheringPlan(JSON.stringify({ ...basePlan, date: 'not-a-date' })), null);
  assert.equal(parseGatheringPlan(JSON.stringify({ ...basePlan, menuId: 'UNKNOWN' })), null);
  assert.equal(parseGatheringPlan(JSON.stringify({ ...basePlan, service: 'catering' })), null);
  assert.equal(parseGatheringPlan(JSON.stringify({ ...basePlan, plantForward: 'yes' })), null);
});

test('isValidGatheringDate validates empty string and ISO calendar dates', () => {
  assert.equal(isValidGatheringDate(''), true);
  assert.equal(isValidGatheringDate('2027-02-13'), true);
  assert.equal(isValidGatheringDate('2027-02-30'), false);
  assert.equal(isValidGatheringDate('2027-2-13'), false);
  assert.equal(isValidGatheringDate('2027-99-99'), false);
});

test('isSameGatheringPlan compares all schema fields', () => {
  assert.equal(isSameGatheringPlan(basePlan, { ...basePlan }), true);
  assert.equal(isSameGatheringPlan(basePlan, { ...basePlan, guests: 19 }), false);
  assert.equal(isSameGatheringPlan(basePlan, { ...basePlan, hubId: 'uk' }), false);
  assert.equal(isSameGatheringPlan(basePlan, { ...basePlan, needsStewBase: false }), false);
});

test('formatGatheringPlanText formats base brief and stew-base sourcing note across unit systems', () => {
  assert.equal(canMarkMissingPiece(basePlan), true);
  assert.equal(estimateMissingPiece(basePlan, 'us'), '9 cups');

  const usText = formatGatheringPlanText(basePlan, 'us');
  assert.match(usText, /My Va Dunu gathering plan — not a booking/);
  assert.match(usText, /Washington DC/);
  assert.match(usText, /2027-02-13/);
  assert.match(usText, /18 guests/);
  assert.match(
    usText,
    /Still to source: Ghana Tomato Stew Base for Party Jollof \(recipe estimate: 9 cups for 18 guests\)\. Not ordered\./
  );

  const ukText = formatGatheringPlanText(
    { ...basePlan, hubId: 'uk', city: 'London', guests: 12 },
    'metric'
  );
  assert.match(
    ukText,
    /Still to source: Ghana Tomato Stew Base for Party Jollof \(recipe estimate: 1\.45 L for 12 guests\)\. Not ordered\./
  );

  // Out-of-range guest count omits recipe estimate but keeps sourcing note
  const outOfRangeText = formatGatheringPlanText({ ...basePlan, guests: 23 }, 'us');
  assert.doesNotMatch(outOfRangeText, /recipe estimate:/);
  assert.match(
    outOfRangeText,
    /Still to source: Ghana Tomato Stew Base for Party Jollof\. Not ordered\./
  );

  // Without needsStewBase, omits sourcing note
  const plainText = formatGatheringPlanText({ ...basePlan, needsStewBase: false }, 'us');
  assert.doesNotMatch(plainText, /Still to source:/);
});
