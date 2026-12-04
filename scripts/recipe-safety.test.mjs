import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
after(() => vite.close());
const { RECIPE_BY_ID, makeStepClipId, speakRecipeStep, PANTRY_INGREDIENTS } = await vite.ssrLoadModule('/packages/core/src/index.ts');
const steps = (id, mode = 'scratch') => (mode === 'kit' ? RECIPE_BY_ID[id].kitMode.expressSteps : RECIPE_BY_ID[id].method);
const instructions = (id, mode) => steps(id, mode).map(s => s.instruction).join(' ');

test('homemade drink batches and Red Red do not make unsupported storage or plant-based claims', () => {
  for (const id of ['VD-008', 'VD-037']) {
    const recipe = RECIPE_BY_ID[id];
    assert.match(recipe.makeAhead + ' ' + recipe.holdingAndStorage, /same day|day of serving/, id);
    assert.doesNotMatch(recipe.makeAhead + ' ' + recipe.holdingAndStorage, /[57] days|1.5 drinks/, id);
  }
  const redRed = RECIPE_BY_ID['VD-012'];
  assert.match(redRed.identityNote, /leave out both the smoked fish and dried shrimp/);
  assert.match(redRed.holdingAndStorage, /shallow containers.*2 hours.*3 days.*165 F/);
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

test('poultry guidance does not permit partial cooking and chilling or rely on a timer alone', () => {
  assert.match(RECIPE_BY_ID['VD-034'].makeAhead, /never chill partially cooked chicken/);
  for (const [id, mode] of [['VD-034','scratch'], ['VD-045','scratch'], ['VD-024','scratch'], ['VD-024','kit']]) {
    assert.match(instructions(id, mode), /165 F/, id + ' ' + mode);
  }
});

test('allergen notes name conditional ingredients without declaring an allergen-free guarantee', () => {
  const soup = RECIPE_BY_ID['VD-023'];
  assert.match(soup.ingredients[0].name, /goat/i);
  assert.doesNotMatch(soup.ingredients[0].name, /snapper|chicken/);
  assert.doesNotMatch(soup.allergens, /fish[- ]free/i);
  assert.match(RECIPE_BY_ID['VD-009'].allergens, /stock.*fish and shrimp/);
  assert.match(instructions('VD-009', 'kit'), /Black Shito.*fish and shrimp/);
  assert.match(RECIPE_BY_ID['VD-009'].holdingAndStorage, /shallow containers.*1 hour.*24 hours.*165 F/);
  assert.match(RECIPE_BY_ID['VD-012'].allergens, /shellfish/);
  assert.match(RECIPE_BY_ID['VD-029'].allergens, /^Peanuts/);
  assert.match(RECIPE_BY_ID['VD-038'].allergens, /Milk/);
  assert.match(RECIPE_BY_ID['VD-047'].allergens, /Peanuts.*milk/);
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
  assert.match(shrimp.substitutions.emergency, /contains fish.*cross-contact/);
  assert.match(kanwe.workingNote, /not chemically identical/);
  assert.doesNotMatch(kanwe.substitutions.emergency, /15 minutes/);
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
    ['VD-009', 'kit', [3]], ['VD-018', 'scratch', [0, 1]],
    ['VD-023', 'scratch', [3]], ['VD-024', 'scratch', [3]], ['VD-024', 'kit', [1]],
    ['VD-031', 'scratch', [1, 2, 3]], ['VD-031', 'kit', [0, 1, 2]], ['VD-044', 'scratch', [0]], ['VD-045', 'scratch', [0]], ['VD-047', 'scratch', [1]],
  ]) {
    for (const index of indices) {
      const previousClip = clips[`step-${recipeId}-${mode}-${index}`];
      const newKey = makeStepClipId(recipeId, mode, index);
      assert.match(newKey, /-safety-v2$/);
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
