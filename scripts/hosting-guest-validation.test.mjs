import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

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
  GUEST_EMPTY_ERROR,
  GUEST_INTEGER_ERROR,
  GUEST_RANGE_ERROR,
  validateGuestInput,
} = await vite.ssrLoadModule('/src/components/hosting/guestValidation.ts');

const corePlanner = await vite.ssrLoadModule('/packages/core/src/hosting/planner.ts');

test('web guestValidation re-exports core planner validation', () => {
  assert.equal(validateGuestInput, corePlanner.validateGuestInput);
});

test('accepts whole numbers within the 1 to 500 guest range', () => {
  for (const [input, expected] of [['1', 1], ['12', 12], ['500', 500], [' 42 ', 42]]) {
    assert.deepEqual(validateGuestInput(input), { valid: true, value: expected, error: '' });
  }
});

test('rejects out-of-range integers with descriptive error text', () => {
  for (const input of ['0', '501', '-5', '99999999999999999999']) {
    const result = validateGuestInput(input);
    assert.equal(result.valid, false);
    assert.equal(result.value, null);
    assert.equal(result.error, GUEST_RANGE_ERROR);
    assert.match(result.error, /1.*500/);
  }
});

test('rejects decimal and non-integer inputs with descriptive error text', () => {
  for (const input of ['12.5', '12.0', '12e', '1e2', 'abc']) {
    const result = validateGuestInput(input);
    assert.equal(result.valid, false);
    assert.equal(result.value, null);
    assert.equal(result.error, GUEST_INTEGER_ERROR);
    assert.match(result.error, /whole number/i);
  }
});

test('rejects blank input with descriptive error text', () => {
  for (const input of ['', '   ']) {
    const result = validateGuestInput(input);
    assert.equal(result.valid, false);
    assert.equal(result.value, null);
    assert.equal(result.error, GUEST_EMPTY_ERROR);
    assert.match(result.error, /1.*500/);
  }
});
