import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { checkMobileA11y, inScope } from './mobile-a11y-check.mjs';

test('scopes strictly to apps/mobile/app and apps/mobile/src TSX files', () => {
  assert(inScope('apps/mobile/app/(tabs)/forge.tsx'));
  assert(inScope('apps/mobile/src/components/NativePrimitives.tsx'));
  assert(!inScope('src/components/Card.tsx'));
  assert(!inScope('apps/mobile/src/theme/tokens.ts'));
});

test('passes compliant AdaptivePressable, AdaptiveButton, and native accessibility props', () => {
  const code = `
    export function Screen() {
      return (
        <View>
          <AdaptivePressable
            accessibilityRole="button"
            accessibilityLabel="Inspect Party Jollof Meal Kit details"
            selected={true}
            onPress={() => {}}
          >
            <VaText accessibilityLiveRegion="polite">Ready</VaText>
          </AdaptivePressable>
          <AdaptivePressable
            accessibilityRole="button"
            accessibilityLabel="Compact chip"
            compactHeight={36}
            style={{ minHeight: 36 }}
            onPress={() => {}}
          />
          <AdaptiveButton label="Save preview" onPress={() => {}} />
        </View>
      );
    }
  `;
  assert.deepEqual(checkMobileA11y('apps/mobile/app/sample.tsx', code), []);
});

test('allows raw Pressable inside NativePrimitives.tsx and rejects raw Pressable/Touchable* elsewhere', () => {
  const rawPressable = `
    export function Wrapper() {
      return (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear"
          hitSlop={8}
          style={{ height: 32 }}
          onPress={() => {}}
        />
      );
    }
  `;
  assert.deepEqual(
    checkMobileA11y('apps/mobile/src/components/NativePrimitives.tsx', rawPressable),
    []
  );

  const outsideIssues = checkMobileA11y('apps/mobile/app/sample.tsx', rawPressable);
  assert.equal(outsideIssues.length, 1);
  assert.equal(outsideIssues[0].rule, 'no-raw-touchable');

  const rawTouchable = `
    export function Legacy() {
      return (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Legacy tap"
          onPress={() => {}}
        />
      );
    }
  `;
  const touchableIssues = checkMobileA11y('apps/mobile/src/components/Card.tsx', rawTouchable);
  assert.equal(touchableIssues.length, 1);
  assert.equal(touchableIssues[0].rule, 'no-raw-touchable');
});

test('rejects web aria-* props, nested interactive controls, missing role/label, raw touchables, and undersized targets without hitSlop', () => {
  const code = `
    export function Broken() {
      return (
        <View>
          <Pressable onPress={() => {}} style={{ minHeight: 36 }} aria-pressed={true}>
            <AdaptiveButton label="Nested" onPress={() => {}} />
          </Pressable>
          <Text aria-live="polite">Status</Text>
          <AdaptivePressable accessibilityRole="button" accessibilityLabel="Too short" style={{ height: 40 }} onPress={() => {}} />
        </View>
      );
    }
  `;
  const issues = checkMobileA11y('apps/mobile/app/broken.tsx', code);
  const rules = issues.map((i) => i.rule);
  assert(rules.includes('no-raw-touchable'));
  assert(rules.includes('no-web-aria'));
  assert(rules.includes('no-nested-interactive'));
  assert(rules.includes('require-accessibility-role'));
  assert(rules.includes('require-accessibility-label'));
  assert.equal(rules.filter((r) => r === 'min-tap-height').length, 2);
});

test('CLI exits 1 on synthetic undersized, unlabeled, or raw Pressable fixtures and 0 when fixed', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'va-dunu-mobile-a11y-'));
  const scriptPath = fileURLToPath(new URL('./mobile-a11y-check.mjs', import.meta.url));
  try {
    mkdirSync(join(cwd, 'apps/mobile/app'), { recursive: true });
    const target = join(cwd, 'apps/mobile/app/fixture.tsx');
    writeFileSync(
      target,
      `export const Bad = () => <Pressable accessibilityRole="button" style={{ minHeight: 32 }} onPress={() => {}} />;`
    );
    const failed = spawnSync(process.execPath, [scriptPath, cwd], { encoding: 'utf8' });
    assert.equal(failed.status, 1);
    assert.match(failed.stderr, /no-raw-touchable/);
    assert.match(failed.stderr, /require-accessibility-label/);
    assert.match(failed.stderr, /min-tap-height/);

    writeFileSync(
      target,
      `export const RawOnly = () => <Pressable accessibilityRole="button" accessibilityLabel="Raw tap" onPress={() => {}} />;`
    );
    const rawFailed = spawnSync(process.execPath, [scriptPath, cwd], { encoding: 'utf8' });
    assert.equal(rawFailed.status, 1);
    assert.match(rawFailed.stderr, /no-raw-touchable/);

    writeFileSync(
      target,
      `export const Good = () => <AdaptivePressable accessibilityRole="button" accessibilityLabel="Toggle mode" onPress={() => {}} />;`
    );
    const passed = spawnSync(process.execPath, [scriptPath, cwd], { encoding: 'utf8' });
    assert.equal(passed.status, 0);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test('accepts compact AdaptivePressable sizing for 28px remove buttons and 30px Gantt blocks and rejects missing compactHeight', () => {
  const compliantCompact = `
    export function ClockControls() {
      return (
        <View>
          <AdaptivePressable
            accessibilityRole="button"
            accessibilityLabel="Remove Party Jollof"
            compactHeight={28}
            compactWidth={28}
            style={{ width: 28, height: 28 }}
            onPress={() => {}}
          />
          <AdaptivePressable
            accessibilityRole="button"
            accessibilityLabel="Step 1, Party Jollof: Roast peppers (15 min)"
            compactHeight={30}
            style={{ position: 'absolute', top: 3, bottom: 3 }}
            onPress={() => {}}
          />
        </View>
      );
    }
  `;
  assert.deepEqual(checkMobileA11y('apps/mobile/app/(tabs)/clock.tsx', compliantCompact), []);

  const missingCompactHeight = `
    export function BrokenCompact() {
      return (
        <AdaptivePressable
          accessibilityRole="button"
          accessibilityLabel="Remove Party Jollof"
          style={{ width: 28, height: 28 }}
          onPress={() => {}}
        />
      );
    }
  `;
  const issues = checkMobileA11y('apps/mobile/app/(tabs)/clock.tsx', missingCompactHeight);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].rule, 'min-tap-height');
});
