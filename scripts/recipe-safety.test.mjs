import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
after(() => vite.close());
const { RECIPE_BY_ID, HOSTING_PLAYBOOKS, makeStepClipId, speakRecipeStep, PANTRY_INGREDIENTS } = await vite.ssrLoadModule('/packages/core/src/index.ts');
const steps = (id, mode = 'scratch') => (mode === 'kit' ? RECIPE_BY_ID[id].kitMode.expressSteps : RECIPE_BY_ID[id].method);
const instructions = (id, mode) => steps(id, mode).map(s => s.instruction).join(' ');

test('Abolo identifies the shellfish in its Black Shito accompaniment', () => {
  assert.match(RECIPE_BY_ID['VD-051'].allergens, /crustacean shellfish.*when served with Black Shito/i);
});

test('homemade drink batches and Red Red do not make unsupported storage or plant-based claims', () => {
  for (const id of ['VD-008', 'VD-035', 'VD-036', 'VD-037']) {
    const recipe = RECIPE_BY_ID[id];
    assert.match(recipe.makeAhead + ' ' + recipe.holdingAndStorage, /same day|day of serving/, id);
    assert.doesNotMatch(recipe.makeAhead + ' ' + recipe.holdingAndStorage, /[57] days|1\.5 drinks/, id);
  }
  const redRed = RECIPE_BY_ID['VD-012'];
  assert.match(redRed.identityNote, /leave out both the smoked fish and dried shrimp/);
  assert.match(redRed.holdingAndStorage, /shallow containers.*2 hours.*3 days.*165 F/);
});

test('hosting playbooks stay aligned with recipe food-safety, allergen, and held-recipe rules', () => {
  for (const pb of HOSTING_PLAYBOOKS) {
    const pbText = [
      pb.purpose,
      pb.commandCard,
      ...pb.complexityBudget,
      ...pb.menu.flatMap((m) => [m.role, m.dish, m.reason]),
      ...pb.workback.map((w) => w.work),
      ...pb.foodSafety,
    ].join(' ');
    assert.doesNotMatch(pbText, /1\.5 drinks/i, `${pb.id} must not prescribe 1.5 drinks`);
    assert.doesNotMatch(pbText, /\blamugin\b/i, `${pb.id} must not promote held recipe Lamugin`);
    assert.doesNotMatch(pbText, /Hot cooler holds.*above 145 F/i, `${pb.id} must not claim passive cooler guarantees holding temp`);
  }
  const hp01 = HOSTING_PLAYBOOKS.find((p) => p.id === 'HP-01');
  assert.match(hp01.foodSafety.join(' '), /24 hours/, 'HP-01 must preserve Jollof 24-hour rule');
  const hp04 = HOSTING_PLAYBOOKS.find((p) => p.id === 'HP-04');
  const hp04DayBefore = hp04.workback.find((w) => w.offsetLabel === 'T-1 day');
  assert.doesNotMatch(hp04DayBefore.work, /Smoke in the Garden/i, 'HP-04 must batch Smoke in the Garden on event day');
  const hp05 = HOSTING_PLAYBOOKS.find((p) => p.id === 'HP-05');
  assert.match(hp05.menu.map((m) => m.reason).join(' '), /Omit smoked mackerel.*dried shrimp/i);
});

test('scratch and kit chichinga both check beef with a thermometer and keep mushrooms separate', () => {
  for (const mode of ['scratch', 'kit']) {
    const recipe = instructions('VD-031', mode);
    assert.match(recipe, /145 F \(63 C\).*food thermometer/);
    assert.match(recipe, /rest the beef at least 3 minutes|rest at least 3 minutes/);
    assert.match(recipe, /mushroom skewers until browned and tender/);
    assert.doesNotMatch(recipe, /135 F|desired doneness/);
  }
});

test('poultry, seafood, goat, egg, and banku steps include explicit internal temperature and fermentation guards', () => {
  assert.match(RECIPE_BY_ID['VD-034'].makeAhead, /never chill partially cooked chicken/);
  for (const [id, mode] of [
    ['VD-034', 'scratch'],
    ['VD-045', 'scratch'],
    ['VD-024', 'scratch'],
    ['VD-024', 'kit'],
    ['VD-025', 'scratch'],
    ['VD-025', 'kit'],
  ]) {
    assert.match(instructions(id, mode), /165 F/, id + ' ' + mode);
  }
  for (const [id, mode] of [
    ['VD-015', 'kit'],
    ['VD-025', 'scratch'],
    ['VD-025', 'kit'],
    ['VD-026', 'scratch'],
    ['VD-044', 'scratch'],
    ['VD-049', 'scratch'],
    ['VD-050', 'scratch'],
  ]) {
    assert.match(instructions(id, mode), /145 F/, id + ' ' + mode);
  }
  assert.match(instructions('VD-043', 'scratch'), /160 F/);
  assert.match(instructions('VD-014', 'scratch'), /160 F/);
  assert.doesNotMatch(JSON.stringify(RECIPE_BY_ID['VD-015']), /yogurt rested 24 hr warm/i);
  assert.match(instructions('VD-015', 'scratch'), /Do not taste the uncooked slurry/);
  assert.match(instructions('VD-017', 'scratch'), /(labeled|verified culinary) sweet cassava.*discard/is);
  assert.match(instructions('VD-052', 'scratch'), /verified culinary sweet cassava.*discard/is);
});

test('allergen notes name conditional ingredients without declaring an allergen-free guarantee', () => {
  const soup = RECIPE_BY_ID['VD-023'];
  assert.match(soup.ingredients[0].name, /goat/i);
  assert.doesNotMatch(soup.ingredients[0].name, /snapper|chicken/);
  assert.doesNotMatch(soup.allergens, /fish[- ]free/i);
  assert.match(RECIPE_BY_ID['VD-009'].allergens, /stock.*fish and shrimp/);
  assert.match(instructions('VD-009', 'kit'), /Black Shito.*fish and shrimp/);
  assert.match(RECIPE_BY_ID['VD-009'].holdingAndStorage, /shallow containers.*1 hour.*24 hours.*165 F/);
  assert.match(RECIPE_BY_ID['VD-011'].allergens, /shellfish/i);
  assert.match(RECIPE_BY_ID['VD-012'].allergens, /shellfish/);
  assert.match(RECIPE_BY_ID['VD-014'].allergens, /shellfish/i);
  assert.match(RECIPE_BY_ID['VD-015'].allergens, /shellfish/i);
  assert.match(RECIPE_BY_ID['VD-029'].allergens, /^Peanuts/);
  assert.match(RECIPE_BY_ID['VD-031'].allergens, /shellfish/i);
  assert.match(RECIPE_BY_ID['VD-032'].allergens, /shellfish/i);
  assert.match(RECIPE_BY_ID['VD-038'].allergens, /Milk/);
  assert.match(RECIPE_BY_ID['VD-045'].allergens, /shellfish/i);
  assert.match(RECIPE_BY_ID['VD-047'].allergens, /Peanuts.*milk/);
  assert.match(instructions('VD-010', 'kit'), /fish and crustacean shellfish/i);
  assert.match(instructions('VD-015', 'kit'), /fish and crustacean shellfish/i);
  assert.match(instructions('VD-031', 'kit'), /fish and crustacean shellfish/i);
  assert.match(instructions('VD-032', 'kit'), /fish and crustacean shellfish/i);
});

test('scratch variants separate refrigeration, flour cooking, and cross-contact from estimates', () => {
  assert.match(steps('VD-044')[0].instruction, /cover and refrigerate.*overnight/);
  assert.match(RECIPE_BY_ID['VD-044'].holdingAndStorage, /shallow containers.*2 hours.*165 F/);
  const koko = RECIPE_BY_ID['VD-047'];
  assert.doesNotMatch(koko.ingredients.map(i => i.prep).join(' '), /ferment overnight/);
  assert.match(steps('VD-047')[1].instruction, /just before cooking.*Do not taste the uncooked slurry/);
  assert.match(RECIPE_BY_ID['VD-048'].allergens, /labeled gluten-free.*cross-contact/);
  const shrimp = PANTRY_INGREDIENTS.find(i => i.id === 'VD-I002');
  const kanwe = PANTRY_INGREDIENTS.find(i => i.id === 'VD-I028');
  const waakyeLeaves = PANTRY_INGREDIENTS.find(i => i.id === 'VD-I029');
  assert.match(shrimp.substitutions.emergency, /contains fish.*cross-contact/);
  assert.match(kanwe.workingNote, /not chemically identical/);
  assert.doesNotMatch(kanwe.substitutions.emergency, /15 minutes/);
  assert.doesNotMatch(waakyeLeaves.substitutions.acceptable, /hibiscus \+ 1 tsp baking soda/i);
});

test('fresh-root fufu is only for known sweet cassava and discards the cooking water', () => {
  const recipe = instructions('VD-018', 'scratch');
  assert.match(recipe, /Do not use bitter cassava or roots of unknown variety/);
  assert.match(recipe, /discard the cooking water/);
  assert.match(recipe, /Never use the cassava cooking water/);
});

test('updated safety steps cannot resolve the old packaged studio audio', async () => {
  const { clips } = JSON.parse(await readFile('public/audio/manifest.json', 'utf8'));
  for (const [recipeId, mode, indices] of [
    ['VD-001', 'scratch', [7]],
    ['VD-003', 'scratch', [6]],
    ['VD-009', 'kit', [3]],
    ['VD-010', 'kit', [2]],
    ['VD-011', 'scratch', [3]],
    ['VD-014', 'scratch', [1]],
    ['VD-015', 'scratch', [0, 4]],
    ['VD-015', 'kit', [0, 1, 2, 3]],
    ['VD-016', 'scratch', [3]],
    ['VD-017', 'scratch', [0, 2]],
    ['VD-018', 'scratch', [0, 1]],
    ['VD-020', 'scratch', [0, 3]],
    ['VD-023', 'scratch', [3]],
    ['VD-024', 'scratch', [3]],
    ['VD-024', 'kit', [1]],
    ['VD-025', 'scratch', [3]],
    ['VD-025', 'kit', [1]],
    ['VD-026', 'scratch', [1, 3]],
    ['VD-031', 'scratch', [1, 2, 3]],
    ['VD-031', 'kit', [0, 1, 2]],
    ['VD-032', 'kit', [1]],
    ['VD-034', 'scratch', [0, 1, 2]],
    ['VD-042', 'scratch', [0]],
    ['VD-043', 'scratch', [2]],
    ['VD-044', 'scratch', [0, 1]],
    ['VD-045', 'scratch', [0]],
    ['VD-047', 'scratch', [1]],
  ]) {
    for (const index of indices) {
      const previousClip = clips[`step-${recipeId}-${mode}-${index}`];
      const newKey = makeStepClipId(recipeId, mode, index);
      assert.match(newKey, /-safety-v[23]$/);
      if (previousClip) assert.notEqual(clips[newKey], previousClip);
    }
  }
  assert.equal(makeStepClipId('VD-009', 'scratch', 0), 'step-VD-009-scratch-0');
});

test('a stale studio pack falls back to the current spoken safety instruction', async (t) => {
  const uttered = [];
  const audioUrls = [];
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true,
    json: async () => ({ clips: { 'step-VD-031-scratch-2': 'steps/stale-135-degrees.mp3' } }),
  }));
  for (const [key, value] of Object.entries({
    window: {
      setTimeout: (callback) => queueMicrotask(callback),
      speechSynthesis: {
        cancel() {},
        getVoices() { return []; },
        speak(utterance) {
          uttered.push(utterance.text);
          queueMicrotask(() => utterance.onend());
        },
      },
    },
    Audio: class {
      constructor(url) { audioUrls.push(url); }
      play() { queueMicrotask(() => this.onended()); return Promise.resolve(); }
    },
    SpeechSynthesisUtterance: class {
      constructor(text) { this.text = text; }
    },
  })) {
    const existing = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    t.after(() => existing
      ? Object.defineProperty(globalThis, key, existing)
      : Reflect.deleteProperty(globalThis, key));
  }
  const step = steps('VD-031')[2];
  const source = await new Promise((resolve) => {
    let playback;
    speakRecipeStep('VD-031', 'scratch', 2, step.title, step.instruction, {
      onStart: (name) => { playback = name; },
      onEnd: () => resolve(playback),
    });
  });
  assert.equal(source, 'neural-device');
  assert.deepEqual(audioUrls, []);
  assert.match(uttered.join(' '), /145/);
  assert.doesNotMatch(uttered.join(' '), /135/);
});

test('published cooked rice dishes share conservative storage and thermometer guidance', () => {
  for (const id of ['VD-009', 'VD-010', 'VD-011', 'VD-019']) {
    const recipe = RECIPE_BY_ID[id];
    assert.match(recipe.holdingAndStorage, /140 F.*shallow containers.*1 hour.*24 hours.*165 F/, id);
    assert.doesNotMatch(recipe.makeAhead, /hold covered|reheat gently/i, id);
  }
});
