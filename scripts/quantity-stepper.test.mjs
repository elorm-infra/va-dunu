import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import {
  clampStepperValue,
  createTrailingAnnounceDebouncer,
  DEFAULT_STEPPER_ANNOUNCE_DEBOUNCE_MS,
  getStepperBoundState,
  stepStepperValue,
} from '../src/utils/quantityStepper.ts';

const repoRoot = resolve(import.meta.dirname, '..');
const tscBin = join(repoRoot, 'node_modules', '.bin', 'tsc');
const tmpRoot = join(repoRoot, 'node_modules', '.tmp');
const quantityStepperPath = join(repoRoot, 'src', 'components', 'QuantityStepper').replace(/\\/g, '/');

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

  return { schedule, cancel, advance, pendingCount: () => tasks.size };
}

function typecheckSnippet(source) {
  mkdirSync(tmpRoot, { recursive: true });
  const dir = mkdtempSync(join(tmpRoot, 'va-dunu-quantity-stepper-'));
  try {
    const file = join(dir, 'check.tsx');
    const tsconfig = join(dir, 'tsconfig.json');
    writeFileSync(file, source, 'utf8');
    writeFileSync(
      tsconfig,
      JSON.stringify({
        compilerOptions: {
          target: 'es2023',
          lib: ['ES2023', 'DOM'],
          module: 'esnext',
          moduleResolution: 'bundler',
          jsx: 'react-jsx',
          strict: true,
          noEmit: true,
          skipLibCheck: true,
          verbatimModuleSyntax: true,
          erasableSyntaxOnly: true,
        },
        files: [file],
      }),
      'utf8'
    );
    try {
      execFileSync(tscBin, ['-p', tsconfig], {
        cwd: repoRoot,
        encoding: 'utf8',
        stdio: 'pipe',
      });
      return { ok: true, output: '' };
    } catch (error) {
      return {
        ok: false,
        output: `${error.stdout ?? ''}\n${error.stderr ?? ''}`,
      };
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('clampStepperValue and getStepperBoundState enforce min, max, and external disabled locks', () => {
  assert.equal(clampStepperValue(0, { min: 1, max: 40 }), 1);
  assert.equal(clampStepperValue(55, { min: 1, max: 40 }), 40);
  assert.equal(clampStepperValue(12, { min: 1, max: 40 }), 12);
  assert.equal(clampStepperValue(0, { min: 1 }), 1);
  assert.equal(clampStepperValue(999, { min: 1 }), 999);

  assert.deepEqual(getStepperBoundState(1, { min: 1, max: 40 }), {
    decrementDisabled: true,
    incrementDisabled: false,
  });
  assert.deepEqual(getStepperBoundState(40, { min: 1, max: 40 }), {
    decrementDisabled: false,
    incrementDisabled: true,
  });
  assert.deepEqual(getStepperBoundState(10, { min: 2, max: 30, disabled: true }), {
    decrementDisabled: true,
    incrementDisabled: true,
  });
  assert.deepEqual(getStepperBoundState(1, { min: 1 }), {
    decrementDisabled: true,
    incrementDisabled: false,
  });
});

test('stepStepperValue enforces bounds, custom steps, MAX_SAFE_INTEGER, and disabled lock', () => {
  // HomeView / RecipeDetailView (1..40, step 1)
  assert.deepEqual(stepStepperValue(1, -1, { min: 1, max: 40 }), {
    nextValue: 1,
    changed: false,
    decrementDisabled: true,
    incrementDisabled: false,
  });
  assert.deepEqual(stepStepperValue(39, 1, { min: 1, max: 40 }), {
    nextValue: 40,
    changed: true,
    decrementDisabled: false,
    incrementDisabled: true,
  });
  assert.deepEqual(stepStepperValue(40, 1, { min: 1, max: 40 }), {
    nextValue: 40,
    changed: false,
    decrementDisabled: false,
    incrementDisabled: true,
  });

  // DinnerClockView (2..30, step 2, with external runStarted disabled lock)
  assert.deepEqual(stepStepperValue(4, -1, { min: 2, max: 30, step: 2 }), {
    nextValue: 2,
    changed: true,
    decrementDisabled: true,
    incrementDisabled: false,
  });
  assert.deepEqual(stepStepperValue(28, 1, { min: 2, max: 30, step: 2 }), {
    nextValue: 30,
    changed: true,
    decrementDisabled: false,
    incrementDisabled: true,
  });
  assert.deepEqual(stepStepperValue(10, 1, { min: 2, max: 30, step: 2, disabled: true }), {
    nextValue: 10,
    changed: false,
    decrementDisabled: true,
    incrementDisabled: true,
  });

  // GroceryOrderModal (1..MAX_SAFE_INTEGER)
  assert.deepEqual(
    stepStepperValue(Number.MAX_SAFE_INTEGER, 1, { min: 1, max: Number.MAX_SAFE_INTEGER }),
    {
      nextValue: Number.MAX_SAFE_INTEGER,
      changed: false,
      decrementDisabled: false,
      incrementDisabled: true,
    }
  );
});

test('createTrailingAnnounceDebouncer coalesces rapid multi-step bursts into one final announcement', () => {
  const clock = makeFakeClock();
  const announced = [];
  const debouncer = createTrailingAnnounceDebouncer({
    onAnnounce: (msg) => announced.push(msg),
    delayMs: DEFAULT_STEPPER_ANNOUNCE_DEBOUNCE_MS,
    schedule: clock.schedule,
    cancel: clock.cancel,
  });

  // Simulate 5 rapid presses (4 -> 5 -> 6 -> 7 -> 8 -> 9) spaced 30 ms apart.
  for (const nextCount of [5, 6, 7, 8, 9]) {
    debouncer.schedule(`${nextCount} people`);
    clock.advance(30);
  }

  // Nothing announced yet while still within the trailing debounce window.
  assert.deepEqual(announced, []);

  // Advance just before trailing edge (30 + 149 = 179 ms since last press).
  clock.advance(DEFAULT_STEPPER_ANNOUNCE_DEBOUNCE_MS - 31);
  assert.deepEqual(announced, []);

  // Cross trailing edge: exactly one announcement for the final settled value.
  clock.advance(1);
  assert.deepEqual(announced, ['9 people']);
  assert.equal(clock.pendingCount(), 0);

  // A subsequent separate step announces after its own debounce window.
  debouncer.schedule('10 people');
  clock.advance(DEFAULT_STEPPER_ANNOUNCE_DEBOUNCE_MS);
  assert.deepEqual(announced, ['9 people', '10 people']);

  // Blank message cancels pending timer without emitting; dispose prevents future emissions.
  debouncer.schedule('11 people');
  debouncer.schedule('   ');
  clock.advance(DEFAULT_STEPPER_ANNOUNCE_DEBOUNCE_MS);
  assert.deepEqual(announced, ['9 people', '10 people']);

  debouncer.schedule('12 people');
  debouncer.dispose();
  clock.advance(DEFAULT_STEPPER_ANNOUNCE_DEBOUNCE_MS);
  assert.deepEqual(announced, ['9 people', '10 people']);
  assert.equal(clock.pendingCount(), 0);
});

test('QuantityStepper accepts ariaLabel or ariaLabelledBy and rejects omitting or combining both', () => {
  const withAriaLabel = typecheckSnippet(`
    import { QuantityStepper } from '${quantityStepperPath}';
    export const valid = (
      <QuantityStepper
        ariaLabel="Number of people"
        value={4}
        min={1}
        max={40}
        onChange={() => {}}
        decrementLabel="Decrease guests"
        incrementLabel="Increase guests"
        formatAnnouncement={(v) => String(v)}
      />
    );
  `);
  assert.equal(withAriaLabel.ok, true, `Expected ariaLabel usage to compile:\n${withAriaLabel.output}`);

  const withAriaLabelledBy = typecheckSnippet(`
    import { QuantityStepper } from '${quantityStepperPath}';
    export const valid = (
      <QuantityStepper
        ariaLabelledBy="guests-label"
        value={4}
        min={1}
        max={40}
        onChange={() => {}}
        decrementLabel="Decrease guests"
        incrementLabel="Increase guests"
        formatAnnouncement={(v) => String(v)}
      />
    );
  `);
  assert.equal(withAriaLabelledBy.ok, true, `Expected ariaLabelledBy usage to compile:\n${withAriaLabelledBy.output}`);

  const missingBoth = typecheckSnippet(`
    import { QuantityStepper } from '${quantityStepperPath}';
    export const invalid = (
      <QuantityStepper
        value={4}
        onChange={() => {}}
        decrementLabel="Decrease guests"
        incrementLabel="Increase guests"
        formatAnnouncement={(v) => String(v)}
      />
    );
  `);
  assert.equal(missingBoth.ok, false, 'Expected omitting both ariaLabel and ariaLabelledBy to fail typecheck');
  assert.match(missingBoth.output, /ariaLabel|ariaLabelledBy/);

  const bothProvided = typecheckSnippet(`
    import { QuantityStepper } from '${quantityStepperPath}';
    export const invalid = (
      <QuantityStepper
        ariaLabel="Number of people"
        ariaLabelledBy="guests-label"
        value={4}
        onChange={() => {}}
        decrementLabel="Decrease guests"
        incrementLabel="Increase guests"
        formatAnnouncement={(v) => String(v)}
      />
    );
  `);
  assert.equal(bothProvided.ok, false, 'Expected providing both ariaLabel and ariaLabelledBy to fail typecheck');
});

test('all five stepper views use QuantityStepper and KitchenDock delegates announcements to LiveStatusRegion', () => {
  const views = [
    'src/components/HomeView.tsx',
    'src/components/RecipeDetailView.tsx',
    'src/components/DinnerClockView.tsx',
    'src/components/GroceryOrderModal.tsx',
    'src/components/KitchenDock.tsx',
  ];

  for (const relPath of views) {
    const source = readFileSync(join(repoRoot, relPath), 'utf8');
    assert.match(source, /import\s+\{\s*QuantityStepper\s*\}\s+from\s+'\.\/QuantityStepper'/, `${relPath} must import QuantityStepper`);
    assert.match(source, /<QuantityStepper\b/, `${relPath} must render QuantityStepper`);
  }

  const kitchenDock = readFileSync(join(repoRoot, 'src/components/KitchenDock.tsx'), 'utf8');
  assert.equal(
    /role="status"[\s\S]{0,120}Quantity of |Quantity of [\s\S]{0,120}role="status"/.test(kitchenDock),
    false,
    'KitchenDock should delegate cart quantity announcements to LiveStatusRegion via QuantityStepper'
  );
});
