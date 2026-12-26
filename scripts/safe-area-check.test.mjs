import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkMobileSafeArea,
  checkViewportMeta,
  checkWebSafeAreaCss,
  runSafeAreaCheck,
} from './safe-area-check.mjs';

test('checkViewportMeta passes when viewport-fit=cover is present and flags omissions', () => {
  assert.deepEqual(
    checkViewportMeta('<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />'),
    []
  );

  const missingCover = checkViewportMeta('<meta name="viewport" content="width=device-width, initial-scale=1.0" />');
  assert.equal(missingCover.length, 1);
  assert.equal(missingCover[0].rule, 'viewport-fit-cover');
});

test('checkWebSafeAreaCss verifies shared --safe-* tokens, overlay usage, and bans raw env() calls', () => {
  const validGlobal = `
:root {
  --safe-top: env(safe-area-inset-top, 0px);
  --safe-right: env(safe-area-inset-right, 0px);
  --safe-bottom: env(safe-area-inset-bottom, 0px);
  --safe-left: env(safe-area-inset-left, 0px);
}
.site-header { padding-top: calc(var(--space-sm) + var(--safe-top)); }
.skip-link:focus, .skip-link:focus-visible { top: calc(var(--space-md) + var(--safe-top)); }
.timer-dock { bottom: calc(1.25rem + var(--safe-bottom)); }
.drawer-head { padding-top: calc(var(--space-lg) + var(--safe-top)); }
.drawer-footer { padding-bottom: calc(var(--space-lg) + var(--safe-bottom)); }
.mobile-nav-panel { padding-bottom: calc(var(--space-xl) + var(--safe-bottom)); }
.modal-backdrop { padding-top: calc(var(--space-lg) + var(--safe-top)); }
`;
  const validDialogs = `
@media (max-width: 480px) {
  .va-dunu-shopping-dialog .drawer-head { padding-inline: calc(var(--space-sm) + var(--safe-left)); }
}
`;
  const validLazyModalShell = `
@media (max-width: 480px) {
  .va-dunu-shopping-dialog.modal-backdrop { padding-top: calc(var(--space-md) + var(--safe-top)); }
}
`;

  assert.deepEqual(
    checkWebSafeAreaCss(
      new Map([
        ['src/styles/global.css', validGlobal],
        ['src/components/ShoppingDialogs.css', validDialogs],
        ['src/components/LazyModalShell.css', validLazyModalShell],
      ])
    ),
    []
  );

  const rawEnvIssues = checkWebSafeAreaCss(
    new Map([
      ['src/styles/global.css', validGlobal],
      ['src/components/ShoppingDialogs.css', validDialogs],
      ['src/components/LazyModalShell.css', validLazyModalShell],
      ['src/components/OtherOverlay.css', '.other { padding-bottom: env(safe-area-inset-bottom, 0px); }'],
    ])
  );
  assert.equal(rawEnvIssues.length, 1);
  assert.equal(rawEnvIssues[0].rule, 'use-safe-area-tokens');

  const missingOverlayIssues = checkWebSafeAreaCss(
    new Map([
      ['src/styles/global.css', validGlobal.replace('var(--safe-bottom)', '0px')],
      ['src/components/ShoppingDialogs.css', validDialogs],
      ['src/components/LazyModalShell.css', validLazyModalShell],
    ])
  );
  assert.ok(missingOverlayIssues.some((issue) => issue.rule === 'overlay-safe-area' && issue.message.includes('.timer-dock')));
});

test('checkMobileSafeArea allows AdaptiveSafeScrollView and flags unprotected vertical ScrollView', () => {
  const safeScreen = `
    import { AdaptiveSafeScrollView } from '@/src/components/NativePrimitives';
    export default function Screen() {
      return <AdaptiveSafeScrollView><View /></AdaptiveSafeScrollView>;
    }
  `;
  assert.deepEqual(checkMobileSafeArea('apps/mobile/app/scan.tsx', safeScreen), []);

  const unsafeScreen = `
    import { ScrollView, View } from 'react-native';
    export default function Screen() {
      return <ScrollView contentContainerStyle={{ paddingBottom: 44 }}><View /></ScrollView>;
    }
  `;
  const issues = checkMobileSafeArea('apps/mobile/app/scan.tsx', unsafeScreen);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].rule, 'mobile-safe-area-scroll');

  const horizontalOnly = `
    import { ScrollView, View } from 'react-native';
    export default function Screen() {
      return <ScrollView horizontal><View /></ScrollView>;
    }
  `;
  assert.deepEqual(checkMobileSafeArea('apps/mobile/app/scan.tsx', horizontalOnly), []);
});

test('runSafeAreaCheck passes on the repository workspace', () => {
  const { issues } = runSafeAreaCheck(process.cwd());
  assert.deepEqual(issues, []);
});
