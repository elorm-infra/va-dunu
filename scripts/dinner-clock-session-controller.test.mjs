import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
after(() => vite.close());

const {
  DinnerClock,
  getDinnerClockControlState,
  subscribeDinnerClockControls,
} = await vite.ssrLoadModule('/packages/core/src/utils/dinnerClock.ts');
const {
  buildPhaseSpeechCue,
  createDinnerClockSessionController,
  parseServeTime,
  toggleDinnerDishMode,
} = await vite.ssrLoadModule('/packages/core/src/utils/dinnerClockSession.ts');
const { dinnerScheduleKey } = await vite.ssrLoadModule('/packages/core/src/utils/dinnerRecovery.ts');
const { RECIPE_BY_ID } = await vite.ssrLoadModule('/packages/core/src/data/recipes.ts');
const { buildOrchestratedDinnerPlan, DINNER_PRESETS } = await vite.ssrLoadModule('/packages/core/src/utils/orchestrator.ts');

const KIT_RECIPE_ID = Object.values(RECIPE_BY_ID).find((r) => Boolean(r.kitMode))?.id;
const SCRATCH_ONLY_RECIPE_ID = Object.values(RECIPE_BY_ID).find((r) => !r.kitMode)?.id;

test('@va-dunu/core remains strictly React-free with zero runtime dependencies', () => {
  const pkg = JSON.parse(readFileSync(new URL('../packages/core/package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.peerDependencies, undefined);
});

test('subscribeDinnerClockControls ignores ordinary ticks and suspends when active=false', () => {
  let now = 1_000_000;
  const clock = new DinnerClock(120, () => now);
  let notifications = 0;
  const unsub = subscribeDinnerClockControls(clock, () => {
    notifications += 1;
  }, true);

  clock.setSpeed(30);
  assert.equal(notifications, 1);
  clock.toggle();
  assert.equal(notifications, 2);

  // Ordinary ticks do not fire control notifications
  clock.seek(100);
  clock.seek(50);
  assert.equal(notifications, 2);

  // Finishing fires 1 notification
  clock.seek(0);
  assert.equal(notifications, 3);
  assert.deepEqual(getDinnerClockControlState(clock), { running: false, speed: 30, finished: true });
  unsub();

  // Inactive subscription receives 0 notifications
  let inactiveCount = 0;
  const unsubInactive = subscribeDinnerClockControls(clock, () => {
    inactiveCount += 1;
  }, false);
  clock.reset();
  clock.toggle();
  assert.equal(inactiveCount, 0);
  unsubInactive();
});

test('Drift 1: toggleRun restarts finished countdown cleanly when totalClockSeconds > 0', () => {
  let now = 2_000_000;
  const finishes = [];
  const phaseEvents = [];
  const controller = createDinnerClockSessionController({
    initialSelections: [{ recipeId: 'VD-009', mode: 'scratch' }],
    initialGuests: 4,
    unitSystem: 'metric',
    now: () => now,
    alerts: {
      onFinish: (cue) => finishes.push(cue),
      onPhaseCrossed: (phases) => phaseEvents.push(phases.map((p) => p.id)),
    },
  });

  const { totalClockSeconds } = controller.getSnapshot();
  assert.ok(totalClockSeconds > 0);

  // Start and run to completion
  controller.toggleRun();
  assert.equal(controller.getSnapshot().clock.getSnapshot().running, true);
  controller.getSnapshot().clock.seek(0);
  assert.equal(controller.getSnapshot().clock.getSnapshot().remainingSeconds, 0);
  assert.equal(controller.getSnapshot().clock.getSnapshot().running, false);
  assert.equal(finishes.length, 1);

  const phasesBeforeRestart = phaseEvents.length;

  // Toggle again at remainingSeconds === 0 -> clears tracking state and restarts from totalClockSeconds
  controller.toggleRun();
  const restartedSnap = controller.getSnapshot().clock.getSnapshot();
  assert.equal(restartedSnap.running, true);
  assert.equal(restartedSnap.remainingSeconds, totalClockSeconds);
  assert.deepEqual(controller.getSnapshot().catchUpPhases, []);
  assert.equal(controller.getSnapshot().delayedDeadline, null);

  // Reaching 0 again fires finish alert and phase alerts again because tracking state was cleared
  controller.getSnapshot().clock.seek(0);
  assert.equal(finishes.length, 2, 'finish alert fires again after restarting finished countdown');
  assert.ok(phaseEvents.length > phasesBeforeRestart, 'phase alerts re-arm after restart');

  controller.dispose();
});

test('Drift 2: phase-crossing uses exact boundary remainingSeconds <= startBeforeServe * 60 without 0.01-min tolerance', () => {
  let now = 3_000_000;
  const crossedIds = [];
  const controller = createDinnerClockSessionController({
    initialSelections: DINNER_PRESETS[0].dishes,
    initialGuests: 6,
    unitSystem: 'metric',
    now: () => now,
    alerts: {
      onPhaseCrossed: (phases) => {
        for (const p of phases) crossedIds.push(p.id);
      },
    },
  });

  const { plan, totalClockSeconds, clock } = controller.getSnapshot();
  // Pick a phase that starts strictly after the beginning of the timeline
  const laterPhase = plan.phases.find((p) => p.startBeforeServe * 60 < totalClockSeconds);
  assert.ok(laterPhase, 'preset has a phase starting after T-start');
  const exactStartSeconds = laterPhase.startBeforeServe * 60;

  controller.toggleRun();
  // 1 second before the phase boundary (within mobile's old 0.01-min / 0.6s epsilon would be 0.5s, 1s is also outside)
  clock.seek(exactStartSeconds + 1);
  assert.equal(crossedIds.includes(laterPhase.id), false, 'phase must not fire 1s before exact start boundary');

  // 0.5 seconds before boundary: DinnerClock uses Math.ceil(ms/1000) -> exactStartSeconds + 1
  clock.seek(exactStartSeconds + 0.5);
  assert.equal(crossedIds.includes(laterPhase.id), false, 'phase must not fire before exact start boundary');

  // At exact boundary remainingSeconds === startBeforeServe * 60 -> fires!
  clock.seek(exactStartSeconds);
  assert.equal(crossedIds.includes(laterPhase.id), true, 'phase must fire at exact startBeforeServe * 60');

  controller.dispose();
});

test('Drift 3: parseServeTime and controller fall back to 19:00 for empty or malformed serveTime', () => {
  assert.deepEqual(parseServeTime(''), { hour: 19, minute: 0 });
  assert.deepEqual(parseServeTime('   '), { hour: 19, minute: 0 });
  assert.deepEqual(parseServeTime('24:00'), { hour: 19, minute: 0 });
  assert.deepEqual(parseServeTime('invalid'), { hour: 19, minute: 0 });
  assert.deepEqual(parseServeTime('00:00'), { hour: 0, minute: 0 });
  assert.deepEqual(parseServeTime('23:55', 10), { hour: 24, minute: 5 });

  const savedPayloads = [];
  const controller = createDinnerClockSessionController({
    initialSelections: [{ recipeId: 'VD-009', mode: 'scratch' }],
    initialGuests: 4,
    initialServeTime: '',
    unitSystem: 'metric',
    getPath: () => '/dinner',
    persistence: {
      save: (payload) => {
        if (payload) savedPayloads.push(payload);
        return true;
      },
    },
  });

  assert.equal(controller.getSnapshot().serveHour, 19);
  assert.equal(controller.getSnapshot().serveMinute, 0);
  assert.equal(controller.getSnapshot().serveLabel, '7:00 PM');

  controller.toggleRun();
  assert.ok(savedPayloads.length > 0);
  assert.equal(savedPayloads.at(-1).serveTime, '19:00');
  controller.dispose();
});

test('Drift 4: kitMode guard blocks toggling dishes without kitMode on both platforms', () => {
  assert.ok(KIT_RECIPE_ID, 'fixture has a recipe with kitMode');
  assert.ok(SCRATCH_ONLY_RECIPE_ID, 'fixture has a scratch-only recipe');

  const baseSelections = [
    { recipeId: KIT_RECIPE_ID, mode: 'scratch' },
    { recipeId: SCRATCH_ONLY_RECIPE_ID, mode: 'scratch' },
  ];

  // Pure helper guard
  assert.deepEqual(toggleDinnerDishMode(baseSelections, SCRATCH_ONLY_RECIPE_ID), baseSelections);
  assert.equal(toggleDinnerDishMode(baseSelections, KIT_RECIPE_ID)[0].mode, 'kit');

  // Controller guard
  const controller = createDinnerClockSessionController({
    initialSelections: baseSelections,
    initialGuests: 4,
    unitSystem: 'metric',
  });

  // Scratch-only dish cannot be toggled to kit
  assert.equal(controller.toggleDishMode(SCRATCH_ONLY_RECIPE_ID), false);
  assert.equal(controller.getSnapshot().selections[1].mode, 'scratch');

  // Kit-capable dish toggles cleanly
  assert.equal(controller.toggleDishMode(KIT_RECIPE_ID), true);
  assert.equal(controller.getSnapshot().selections[0].mode, 'kit');

  // Once live run starts, toggling dish mode is blocked
  controller.toggleRun();
  assert.equal(controller.toggleDishMode(KIT_RECIPE_ID), false);
  assert.equal(controller.getSnapshot().selections[0].mode, 'kit');

  controller.dispose();
});

test('wake-sync catch-up detection, speech cues, and dismissCatchUp work across platforms', () => {
  let now = 4_000_000;
  let triggerWake = null;
  const spoken = [];
  const phaseCallbacks = [];

  const controller = createDinnerClockSessionController({
    initialSelections: DINNER_PRESETS[0].dishes,
    initialGuests: 6,
    unitSystem: 'metric',
    voiceEnabled: true,
    now: () => now,
    alerts: {
      onPhaseCrossed: (phases, meta) => phaseCallbacks.push({ count: phases.length, jumped: meta.jumpedWhileAway }),
    },
    speech: {
      speak: (text, opts) => spoken.push({ text, opts }),
    },
    subscribeWake: (onWake) => {
      triggerWake = onWake;
      return () => {
        triggerWake = null;
      };
    },
  });

  controller.toggleRun();
  assert.equal(spoken.length >= 1, true);
  assert.match(spoken[0].text, /^Now starting /);

  // Simulate 25 minutes passing in the background and waking up
  now += 25 * 60 * 1000;
  assert.ok(triggerWake);
  triggerWake();

  const catchUp = controller.getSnapshot().catchUpPhases;
  assert.ok(catchUp.length > 0, 'wake-sync records missed phases in catchUpPhases');
  assert.equal(phaseCallbacks.at(-1).jumped, true);
  assert.match(spoken.at(-1).text, /^Synced after sleep\./);

  // buildPhaseSpeechCue formatting check
  assert.equal(buildPhaseSpeechCue([], false), '');
  assert.match(buildPhaseSpeechCue(catchUp.slice(0, 1), true), /^Synced after sleep\./);

  controller.dismissCatchUp();
  assert.deepEqual(controller.getSnapshot().catchUpPhases, []);

  controller.dispose();
  assert.equal(triggerWake, null, 'dispose unsubscribes wake listener');
});

test('saved-session restoration validates schedule, suppresses old alerts, and persists only on live transitions', async () => {
  let now = 5_000_000;
  let stored = null;
  let saveCalls = 0;

  const selections = [{ recipeId: 'VD-009', mode: 'scratch' }];
  const plan = buildOrchestratedDinnerPlan(selections, 6, 'metric');
  const totalSeconds = plan.totalLeadMinutes * 60;

  stored = {
    path: '/dinner',
    savedAt: now - 120_000,
    remainingSeconds: totalSeconds - 60,
    running: true,
    guests: 6,
    serveTime: '20:30',
    serveShift: 5,
    selections,
    schedule: dinnerScheduleKey(plan.phases),
    checkedPrep: [plan.preparedIngredients[0], 'Non-existent prep item'].filter(Boolean),
  };

  const alertsDuringRestore = [];
  const controller = createDinnerClockSessionController({
    initialSelections: DINNER_PRESETS[0].dishes,
    initialGuests: 8,
    unitSystem: 'metric',
    now: () => now,
    getPath: () => '/dinner',
    persistence: {
      load: async () => stored,
      save: (payload) => {
        saveCalls += 1;
        stored = payload;
        return true;
      },
    },
    alerts: {
      onFinish: () => alertsDuringRestore.push('finish'),
      onPhaseCrossed: (phases) => alertsDuringRestore.push(...phases.map((p) => p.id)),
    },
  });

  // Wait for async hydration
  const hydrated = await controller.hydrateSavedDinner();
  assert.ok(hydrated);
  assert.equal(controller.getSnapshot().savedDinner?.serveTime, '20:30');

  const res = await controller.restoreSavedDinner();
  assert.deepEqual(res, { ok: true });
  assert.equal(alertsDuringRestore.length, 0, 'restoring must not re-fire already started phase alerts');
  assert.equal(controller.getSnapshot().runStarted, true);
  assert.equal(controller.getSnapshot().guests, 6);
  assert.equal(controller.getSnapshot().serveTime, '20:30');
  assert.equal(controller.getSnapshot().serveShift, 5);
  assert.equal(controller.getSnapshot().clock.getSnapshot().remainingSeconds, totalSeconds - 180);
  // Filtered checkedPrep excludes invalid items
  assert.equal(controller.getSnapshot().checkedPrep.includes('Non-existent prep item'), false);

  // Ordinary countdown ticks must NOT trigger persistence writes
  const savesAfterRestore = saveCalls;
  controller.getSnapshot().clock.seek(totalSeconds - 200);
  controller.getSnapshot().clock.seek(totalSeconds - 220);
  assert.equal(saveCalls, savesAfterRestore, 'ordinary ticks must not persist');

  // Schedule mismatch rejection
  stored = { ...stored, schedule: 'stale-schedule-key' };
  const mismatchController = createDinnerClockSessionController({
    initialSelections: selections,
    initialGuests: 6,
    unitSystem: 'metric',
    now: () => now,
    getPath: () => '/dinner',
    persistence: {
      load: () => stored,
      save: (payload) => {
        stored = payload;
        return true;
      },
    },
  });
  const mismatchRes = await mismatchController.restoreSavedDinner();
  assert.deepEqual(mismatchRes, { ok: false, reason: 'schedule_changed' });
  assert.equal(stored, null);
  assert.match(mismatchController.getSnapshot().recoveryNotice, /schedule has changed/);

  controller.dispose();
  mismatchController.dispose();
});

test('applyDelay, resume deadline math, scrub, and resetClock behave identically across platforms', () => {
  let now = 6_000_000;
  let stoppedSpeech = 0;
  let clearedStorage = 0;

  const controller = createDinnerClockSessionController({
    initialSelections: [{ recipeId: 'VD-009', mode: 'scratch' }],
    initialGuests: 4,
    initialServeTime: '19:00',
    unitSystem: 'metric',
    now: () => now,
    getPath: () => '/dinner',
    persistence: {
      save: (payload) => {
        if (payload === null) clearedStorage += 1;
        return true;
      },
    },
    speech: {
      stop: () => {
        stoppedSpeech += 1;
      },
    },
  });

  const initialTotal = controller.getSnapshot().totalClockSeconds;
  controller.toggleRun();
  controller.setDelayOpen(true);
  controller.setDelayMinutes(10);

  assert.equal(controller.applyDelay(), true);
  assert.equal(controller.getSnapshot().serveShift, 10);
  assert.equal(controller.getSnapshot().delayOpen, false);
  assert.equal(controller.getSnapshot().clock.getSnapshot().running, false);
  assert.equal(controller.getSnapshot().clock.getSnapshot().remainingSeconds, initialTotal + 600);
  assert.equal(controller.getSnapshot().serveLabel, '7:10 PM');

  // 5 minutes pass while paused -> resuming accounts for paused time against delayedDeadline
  now += 5 * 60 * 1000;
  controller.toggleRun();
  assert.equal(controller.getSnapshot().clock.getSnapshot().running, true);
  assert.equal(controller.getSnapshot().clock.getSnapshot().remainingSeconds, initialTotal + 300);
  assert.equal(controller.getSnapshot().delayedDeadline, null);

  // Scrub seeks cleanly
  controller.scrub(120);
  assert.equal(controller.getSnapshot().clock.getSnapshot().remainingSeconds, (initialTotal + 600) - 120);

  // Reset clears shift, runStarted, storage, and stops speech when requested
  controller.resetClock({ stopSpeech: true });
  assert.equal(controller.getSnapshot().runStarted, false);
  assert.equal(controller.getSnapshot().serveShift, 0);
  assert.equal(controller.getSnapshot().totalClockSeconds, initialTotal);
  assert.equal(controller.getSnapshot().clock.getSnapshot().remainingSeconds, initialTotal);
  assert.equal(stoppedSpeech, 1);
  assert.equal(clearedStorage, 1);

  controller.dispose();
});
