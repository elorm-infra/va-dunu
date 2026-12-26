import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  readPersistedGroceryState,
  serializePersistedGroceryState,
} from '../apps/mobile/src/state/groceryPersistence.ts';

const SAMPLE_STATE = {
  request: {
    requestId: 'req-1730000000-abc',
    mode: 'recipe',
    title: 'Party Jollof Rice',
    servings: 6,
    cookTimeMinutes: 65,
    defaultKitProductId: 'KIT-JOLLOF',
    items: [
      {
        name: 'Jasmine Rice',
        quantity: 2,
        unit: 'cups',
        sourceLabel: 'Party Jollof Rice',
      },
      {
        name: 'Plum Tomatoes',
        quantity: 6,
        unit: 'whole',
        sourceLabel: 'Party Jollof Rice',
      },
    ],
  },
  excludedOverrides: {
    'plum-tomatoes': true,
  },
  packOverrides: {
    'jasmine-rice': 2,
  },
  selectedProviderId: 'walmart',
};

test('persisted grocery state round-trips request, overrides, and selected provider', () => {
  const serialized = serializePersistedGroceryState(SAMPLE_STATE);
  const restored = readPersistedGroceryState(serialized);
  assert.deepEqual(restored, SAMPLE_STATE);
});

test('readPersistedGroceryState sanitizes invalid overrides and drops corrupted payloads', () => {
  assert.equal(readPersistedGroceryState(null), null);
  assert.equal(readPersistedGroceryState(''), null);
  assert.equal(readPersistedGroceryState('{not json'), null);
  assert.equal(readPersistedGroceryState('[]'), null);
  assert.equal(
    readPersistedGroceryState(
      JSON.stringify({
        request: {
          requestId: 'req-1',
          mode: 'recipe',
          title: 'Empty list',
          servings: 2,
          cookTimeMinutes: 10,
          items: [],
        },
        excludedOverrides: {},
        packOverrides: {},
      }),
    ),
    null,
  );

  const sanitized = readPersistedGroceryState(
    JSON.stringify({
      request: SAMPLE_STATE.request,
      excludedOverrides: { ok: true, bad: 'yes', '': false },
      packOverrides: { good: 3, zero: 0, negative: -2, float: 1.5, str: '2' },
      selectedProviderId: '   ',
    }),
  );

  assert.deepEqual(sanitized, {
    request: SAMPLE_STATE.request,
    excludedOverrides: { ok: true },
    packOverrides: { good: 3 },
  });
});
