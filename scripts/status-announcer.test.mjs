import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  createStatusAnnouncerController,
  formatActivePhasesAnnouncement,
} from '../src/utils/statusAnnouncer.ts';

function makeFakeClock() {
  let now = 1000;
  let nextId = 1;
  const tasks = new Map();

  const schedule = (fn, delayMs) => {
    const id = nextId++;
    tasks.set(id, { at: now + delayMs, fn });
    return id;
  };

  const cancel = (id) => {
    tasks.delete(id);
  };

  const advance = (ms) => {
    const target = now + ms;
    while (true) {
      let earliestId = null;
      let earliestAt = Infinity;
      for (const [id, task] of tasks.entries()) {
        if (task.at <= target && task.at < earliestAt) {
          earliestAt = task.at;
          earliestId = id;
        }
      }
      if (earliestId === null) break;
      const task = tasks.get(earliestId);
      tasks.delete(earliestId);
      now = task.at;
      task.fn();
    }
    now = target;
  };

  return { schedule, cancel, advance, now: () => now, pendingCount: () => tasks.size };
}

test('announces polite and assertive messages independently and ignores blank strings', () => {
  const clock = makeFakeClock();
  const snapshots = [];
  const announcer = createStatusAnnouncerController({
    onChange: (state) => snapshots.push({ ...state }),
    schedule: clock.schedule,
    cancel: clock.cancel,
    now: clock.now,
  });

  announcer.announce('   ');
  assert.deepEqual(snapshots, []);

  announcer.announce('Cook log saved.');
  assert.deepEqual(announcer.getState(), { polite: 'Cook log saved.', assertive: '' });

  announcer.announce('Automatic copy isn’t available.', { politeness: 'assertive' });
  assert.deepEqual(announcer.getState(), {
    polite: 'Cook log saved.',
    assertive: 'Automatic copy isn’t available.',
  });

  announcer.dispose();
  assert.equal(clock.pendingCount(), 0);
});

test('queues rapid back-to-back updates sequentially without dropping messages', () => {
  const clock = makeFakeClock();
  const politeHistory = [];
  const announcer = createStatusAnnouncerController({
    onChange: (state) => politeHistory.push(state.polite),
    stepDelayMs: 160,
    repeatClearDelayMs: 40,
    schedule: clock.schedule,
    cancel: clock.cancel,
    now: clock.now,
  });

  announcer.announce('Now starting Party Jollof: Toast the rice.');
  announcer.announce('Kits saved to preview bag.');
  announcer.announce('Saved to fresh list.');

  assert.deepEqual(politeHistory, ['Now starting Party Jollof: Toast the rice.']);

  clock.advance(160);
  assert.deepEqual(politeHistory, [
    'Now starting Party Jollof: Toast the rice.',
    'Kits saved to preview bag.',
  ]);

  clock.advance(160);
  assert.deepEqual(politeHistory, [
    'Now starting Party Jollof: Toast the rice.',
    'Kits saved to preview bag.',
    'Saved to fresh list.',
  ]);

  announcer.dispose();
});

test('re-injects repeated identical messages via clear-then-set cycle', () => {
  const clock = makeFakeClock();
  const politeHistory = [];
  const announcer = createStatusAnnouncerController({
    onChange: (state) => politeHistory.push(state.polite),
    stepDelayMs: 160,
    repeatClearDelayMs: 40,
    schedule: clock.schedule,
    cancel: clock.cancel,
    now: clock.now,
  });

  announcer.announce('Cook log saved.');
  assert.deepEqual(politeHistory, ['Cook log saved.']);

  // Trigger identical save again while idle.
  clock.advance(200);
  announcer.announce('Cook log saved.');
  assert.deepEqual(politeHistory, ['Cook log saved.', '']);

  clock.advance(40);
  assert.deepEqual(politeHistory, ['Cook log saved.', '', 'Cook log saved.']);

  // Trigger identical save again while still in the active step window (queued repeat).
  announcer.announce('Cook log saved.');
  clock.advance(160);
  assert.deepEqual(politeHistory, ['Cook log saved.', '', 'Cook log saved.', '']);
  clock.advance(40);
  assert.deepEqual(politeHistory, ['Cook log saved.', '', 'Cook log saved.', '', 'Cook log saved.']);

  announcer.dispose();
});

test('deduplicates simultaneous announcements with the same dedupeKey within the window', () => {
  const clock = makeFakeClock();
  const politeHistory = [];
  const announcer = createStatusAnnouncerController({
    onChange: (state) => politeHistory.push(state.polite),
    dedupeWindowMs: 1000,
    schedule: clock.schedule,
    cancel: clock.cancel,
    now: clock.now,
  });

  announcer.announce('The planned serving time has arrived. Check each dish before serving.', {
    dedupeKey: 'dinner-serving-window',
  });
  announcer.announce('The schedule has ended. Check each dish before serving.', {
    dedupeKey: 'dinner-serving-window',
  });

  clock.advance(500);
  assert.deepEqual(politeHistory, [
    'The planned serving time has arrived. Check each dish before serving.',
  ]);

  // After the dedupe window expires, a new run can announce again.
  clock.advance(600);
  announcer.announce('The planned serving time has arrived. Check each dish before serving.', {
    dedupeKey: 'dinner-serving-window',
  });
  clock.advance(40);
  assert.deepEqual(politeHistory, [
    'The planned serving time has arrived. Check each dish before serving.',
    '',
    'The planned serving time has arrived. Check each dish before serving.',
  ]);

  announcer.dispose();
});

test('formatActivePhasesAnnouncement formats single and parallel phase activations', () => {
  assert.equal(formatActivePhasesAnnouncement([]), '');
  assert.equal(
    formatActivePhasesAnnouncement([{ recipeTitle: 'Party Jollof', stepTitle: 'Toast rice' }]),
    'Now starting Party Jollof: Toast rice.'
  );
  assert.equal(
    formatActivePhasesAnnouncement([
      { recipeTitle: 'Party Jollof', stepTitle: 'Steam rice' },
      { recipeTitle: 'Kelewele', stepTitle: 'Fry plantain' },
    ]),
    'Now starting Party Jollof: Steam rice; Kelewele: Fry plantain.'
  );
});

test('affected components mount no conditional role="status" and keep KitchenTimerDock timer markup intact', () => {
  const dinnerNowNext = readFileSync(new URL('../src/components/DinnerNowNextServe.tsx', import.meta.url), 'utf8');
  const kitchenDock = readFileSync(new URL('../src/components/KitchenDock.tsx', import.meta.url), 'utf8');
  const kitchenTimerDock = readFileSync(new URL('../src/components/KitchenTimerDock.tsx', import.meta.url), 'utf8');
  const dinnerClock = readFileSync(new URL('../src/components/DinnerClockView.tsx', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const modalDialog = readFileSync(new URL('../src/components/ModalDialog.tsx', import.meta.url), 'utf8');
  const cookMode = readFileSync(new URL('../src/components/CookModeOverlay.tsx', import.meta.url), 'utf8');

  assert.equal(dinnerNowNext.includes('role="status"'), false, 'DinnerNowNextServe should not mount conditional role="status"');
  assert.equal(
    /visibleCopy\s*&&\s*<p[^>]*role="status"/.test(kitchenDock),
    false,
    'KitchenDock copy notice should not mount conditional role="status"'
  );
  assert.equal(
    /fresh-list-undo-bar[^>]*role="status"|role="status"[^>]*fresh-list-undo-bar/.test(kitchenDock),
    false,
    'KitchenDock undo bar should not mount conditional role="status"'
  );
  assert.equal(
    kitchenDock.includes('FRESH_LIST_UNDO_WINDOW_MS'),
    false,
    'KitchenDock should not auto-expire the Fresh list undo bar after 8 seconds'
  );
  assert.match(
    kitchenDock,
    /createFreshListUndoController\(\{\s*windowMs:\s*null\s*\}\)/,
    'KitchenDock must configure createFreshListUndoController with windowMs: null for persistent undo'
  );
  assert.equal(
    /recoveryNotice\s*&&\s*<p[^>]*role="status"/.test(dinnerClock),
    false,
    'DinnerClockView recovery notice should not mount conditional role="status"'
  );
  assert.match(
    kitchenTimerDock,
    /<div role="status" aria-atomic="true" className="kitchen-timer-finish">/,
    'KitchenTimerDock always-mounted timer completion live region must remain intact'
  );
  assert.match(app, /<LiveStatusRegion>/, 'App.tsx must mount LiveStatusRegion at the root');
  assert.match(modalDialog, /<LiveStatusRegion>\{children\}<\/LiveStatusRegion>/, 'ModalDialog must wrap open children in LiveStatusRegion');
  assert.equal(cookMode.includes('<LiveStatusRegion>'), false, 'CookModeOverlay must not wrap children in a duplicate LiveStatusRegion');
});
