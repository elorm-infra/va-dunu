import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withViteBrowser } from './lib/browser-test-harness.mjs';

function normalizeWhitespace(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

async function getFullAxInteractiveNames(page, { scopeSelector = 'main' } = {}) {
  const cdp = await page.context().newCDPSession(page);
  try {
    const { root } = await cdp.send('DOM.getDocument', { depth: -1 });
    const { nodeId: scopeNodeId } = await cdp.send('DOM.querySelector', {
      nodeId: root.nodeId,
      selector: scopeSelector,
    });
    assert(scopeNodeId, `Expected scope selector "${scopeSelector}" to exist`);

    const { nodeIds: buttonIds } = await cdp.send('DOM.querySelectorAll', {
      nodeId: scopeNodeId,
      selector: 'button, summary',
    });

    const results = [];
    for (const nodeId of buttonIds) {
      const { nodes } = await cdp.send('Accessibility.getPartialAXTree', {
        nodeId,
        fetchRelatives: false,
      });
      const axNode = nodes.find((n) => {
        const role = String(n.role?.value ?? '').toLowerCase();
        return !n.ignored && (role === 'button' || role === 'disclosuretriangle');
      });
      if (!axNode) continue;

      const { object } = await cdp.send('DOM.resolveNode', { nodeId });
      const { result } = await cdp.send('Runtime.callFunctionOn', {
        objectId: object.objectId,
        returnByValue: true,
        functionDeclaration: `function () {
          const el = this;
          const style = getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden') return null;
          const rect = el.getBoundingClientRect();
          if (rect.width === 0 && rect.height === 0) return null;
          const visibleParts = [];
          const walk = (node) => {
            if (node.nodeType === Node.TEXT_NODE) {
              visibleParts.push(node.textContent || '');
              return;
            }
            if (node.nodeType !== Node.ELEMENT_NODE) return;
            if (node.classList.contains('sr-only') || node.getAttribute('aria-hidden') === 'true') return;
            const nodeStyle = getComputedStyle(node);
            if (nodeStyle.display === 'none' || nodeStyle.visibility === 'hidden') return;
            for (const child of node.childNodes) walk(child);
          };
          walk(el);
          return {
            tag: el.tagName.toLowerCase(),
            visibleText: visibleParts.join('').replace(/\\s+/g, ' ').trim(),
            hasSrOnly: Boolean(el.querySelector('.sr-only')),
          };
        }`,
      });
      if (!result?.value) continue;

      results.push({
        role: axNode.role.value,
        tag: result.value.tag,
        name: normalizeWhitespace(axNode.name?.value),
        visibleText: result.value.visibleText,
        hasSrOnly: result.value.hasSrOnly,
      });
    }
    return results;
  } finally {
    await cdp.detach();
  }
}

function assertNoDuplicateNamesAndLabelInName(controls, viewLabel, { allowedDuplicates = new Set() } = {}) {
  const counts = new Map();
  for (const ctrl of controls) {
    assert(ctrl.name.length > 0, `${viewLabel}: found unnamed ${ctrl.tag} (${ctrl.role})`);
    if (ctrl.hasSrOnly && ctrl.visibleText.length > 0) {
      assert(
        ctrl.name.toLowerCase().startsWith(ctrl.visibleText.toLowerCase()),
        `${viewLabel}: accessible name "${ctrl.name}" must start with visible label "${ctrl.visibleText}" (WCAG 2.2 SC 2.5.3)`
      );
    }
    const key = `${ctrl.role}::${ctrl.name}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const duplicates = [];
  for (const [key, count] of counts.entries()) {
    if (count > 1 && !allowedDuplicates.has(key)) {
      duplicates.push({ key, count });
    }
  }
  assert.deepEqual(
    duplicates,
    [],
    `${viewLabel}: expected zero duplicate button/disclosure accessible names, found: ${JSON.stringify(duplicates)}`
  );
}

test('Chromium accessibility tree has zero duplicate generic card button or disclosure names across audited views', { timeout: 120000 }, () =>
  withViteBrowser(async ({ browser, origin, isolate }) => {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    page.setDefaultTimeout(12000);
    await isolate(page);

    // 1. #/pantry — Ingredients tab (41 disclosures), Techniques tab (19 disclosures), Equipment tab
    await page.goto(`${origin}/#/pantry`);
    await page.locator('.pantry-entry-details summary').first().waitFor();
    const pantryIngredientsControls = await getFullAxInteractiveNames(page);
    assert(
      pantryIngredientsControls.some((c) => c.tag === 'summary' && c.name.startsWith('Buying, using & storing for ')),
      'PantryView disclosures must include ingredient context'
    );
    assertNoDuplicateNamesAndLabelInName(pantryIngredientsControls, '#/pantry (Ingredients)');

    await page.getByRole('button', { name: /^Techniques(?:\s|$)/ }).click();
    await page.locator('.pantry-technique-steps summary').first().waitFor();
    const pantryTechniquesControls = await getFullAxInteractiveNames(page);
    assert(
      pantryTechniquesControls.some((c) => c.tag === 'summary' && /^How to do it \d+ steps for /.test(c.name)),
      'PantryTechniques disclosures must include guide title after step count'
    );
    assertNoDuplicateNamesAndLabelInName(pantryTechniquesControls, '#/pantry (Techniques)');

    await page.getByRole('button', { name: /^Equipment(?:\s|$)/ }).click();
    await page.locator('.gear-alternatives summary').first().waitFor();
    const pantryEquipmentControls = await getFullAxInteractiveNames(page);
    assert(
      pantryEquipmentControls.some((c) => c.tag === 'summary' && c.name.startsWith('Another place to look for ')),
      'PantryEquipment disclosures must include tool title'
    );
    assertNoDuplicateNamesAndLabelInName(pantryEquipmentControls, '#/pantry (Equipment)');

    // 2. #/atlas — Trail notes and Cook buttons
    await page.goto(`${origin}/#/atlas`);
    await page.locator('.atlas-trail-card button').first().waitFor();
    const atlasTrailControls = await getFullAxInteractiveNames(page, { scopeSelector: '.atlas-trails-grid' });
    assert(
      atlasTrailControls.some((c) => c.name.startsWith('Open trail notes for ')),
      'AtlasView trail notes buttons must include trail name'
    );
    assert(
      atlasTrailControls.some((c) => /^Cook .+ \(.+\)$/.test(c.name)),
      'AtlasView trail Cook buttons must include recipe title and trail name'
    );
    assertNoDuplicateNamesAndLabelInName(atlasTrailControls, '#/atlas (.atlas-trails-grid)');

    // 3. #/recipe/VD-009 — Substitutions, matched kits/pantry bases, and step timers
    const recipeSameActionAllowlist = new Set(['button::Mark as cooked']);
    await page.goto(`${origin}/#/recipe/VD-009`);
    await page.locator('.method-step button').first().waitFor();
    const vd009Controls = await getFullAxInteractiveNames(page);
    assert(
      vd009Controls.some((c) => /^Local substitutions \(.+\) for /.test(c.name)),
      'RecipeDetailView VD-009 substitution toggles must include ingredient name'
    );
    assert(
      vd009Controls.some((c) => /^Start \d+ min timer for /.test(c.name)),
      'RecipeDetailView VD-009 step timer buttons must include step title'
    );
    assert(
      vd009Controls.some((c) => /^Save to preview bag\s*:\s*.+/.test(c.name)),
      'RecipeDetailView VD-009 Save to preview bag buttons must include product name'
    );
    assertNoDuplicateNamesAndLabelInName(vd009Controls, '#/recipe/VD-009', {
      allowedDuplicates: recipeSameActionAllowlist,
    });

    // Toggle a local substitution disclosure and verify the "Hide local substitutions for ..." state
    const firstSubBtn = page.getByRole('button', { name: /^Local substitutions \(.+\) for / }).first();
    await firstSubBtn.click();
    const vd009OpenSubControls = await getFullAxInteractiveNames(page);
    assert(
      vd009OpenSubControls.some((c) => c.name.startsWith('Hide local substitutions for ')),
      'RecipeDetailView expanded substitution toggle must include ingredient name'
    );
    assertNoDuplicateNamesAndLabelInName(vd009OpenSubControls, '#/recipe/VD-009 (expanded substitution)', {
      allowedDuplicates: recipeSameActionAllowlist,
    });

    // 4. GroceryOrderModal — opened from #/recipe/VD-009
    await page.getByRole('button', { name: 'Plan store packs', exact: true }).click();
    await page.locator('dialog.va-dunu-shopping-dialog').waitFor();
    const modalControls = await getFullAxInteractiveNames(page, { scopeSelector: 'dialog.va-dunu-shopping-dialog' });
    assert(
      modalControls.some((c) => /^Save to preview bag\s*:\s*.+/.test(c.name)),
      'GroceryOrderModal Save to preview bag buttons must include product name'
    );
    assertNoDuplicateNamesAndLabelInName(modalControls, 'GroceryOrderModal');

    // Click first Save to preview bag inside modal and verify "Saved to preview bag: ..." state
    const firstModalSave = page.locator('dialog.va-dunu-shopping-dialog').getByRole('button', { name: /^Save to preview bag\s*:\s*/ }).first();
    await firstModalSave.click();
    const modalSavedControls = await getFullAxInteractiveNames(page, { scopeSelector: 'dialog.va-dunu-shopping-dialog' });
    assert(
      modalSavedControls.some((c) => /^Saved to preview bag\s*:\s*.+/.test(c.name)),
      'GroceryOrderModal Saved to preview bag button must include product name'
    );
    assertNoDuplicateNamesAndLabelInName(modalSavedControls, 'GroceryOrderModal (after save)');
    await page.keyboard.press('Escape');

    // 5. #/recipe/VD-001 — Substitutions, matched kits/pantry bases, and step timers
    await page.goto(`${origin}/#/recipe/VD-001`);
    await page.locator('.method-step button').first().waitFor();
    const vd001Controls = await getFullAxInteractiveNames(page);
    assert(
      vd001Controls.some((c) => /^Start \d+ min timer for /.test(c.name)),
      'RecipeDetailView VD-001 step timer buttons must include step title'
    );
    assertNoDuplicateNamesAndLabelInName(vd001Controls, '#/recipe/VD-001', {
      allowedDuplicates: recipeSameActionAllowlist,
    });

    // 6. #/dinner — Dish Box kit / Scratch toggles + live clock / inspected phase timers
    await page.goto(`${origin}/#/dinner`);
    await page.locator('.clock-dish-card').first().waitFor();
    const dinnerControls = await getFullAxInteractiveNames(page);
    assert(
      dinnerControls.some((c) => c.name.startsWith('Meal kit for ')),
      'DinnerClockView Meal kit buttons must include recipe title'
    );
    assert(
      dinnerControls.some((c) => c.name.startsWith('Scratch for ')),
      'DinnerClockView Scratch buttons must include recipe title'
    );
    assertNoDuplicateNamesAndLabelInName(dinnerControls, '#/dinner');

    // Start live dinner clock so active burner timers render
    await page.getByRole('button', { name: 'Start live dinner clock', exact: true }).click();
    await page.locator('.clock-stage-card').first().waitFor();
    const dinnerLiveControls = await getFullAxInteractiveNames(page);
    assertNoDuplicateNamesAndLabelInName(dinnerLiveControls, '#/dinner (live)');

    // Inspect a timed phase on the timeline to verify inspectedPhase timer button name
    const ganttBar = page.locator('.gantt-phase-bar').first();
    await ganttBar.click();
    const dinnerInspectedControls = await getFullAxInteractiveNames(page);
    assertNoDuplicateNamesAndLabelInName(dinnerInspectedControls, '#/dinner (inspected phase)');

    await page.close();
  }));
