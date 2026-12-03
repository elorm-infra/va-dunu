import { RECIPE_BY_ID } from '../data/recipes';

export const COOK_PROGRESS_KEY = 'va-dunu-web-cook-progress-v1';
export const COOK_TIMERS_KEY = 'va-dunu-web-cook-timers-v1';

export interface CookSessionOptions {
  recipeId: string;
  guests: number;
  unitSystem: 'us' | 'metric';
  prepMode: 'scratch' | 'kit';
}
export interface CookProgress extends CookSessionOptions {
  stepIndex: number;
  checkedIndices: number[];
  savedAt: number;
}

export function cookSessionKey(session: CookSessionOptions) {
  return `cook:${session.recipeId}:${session.guests}:${session.unitSystem}:${session.prepMode}`;
}

export function readCookProgress(raw: unknown): CookProgress[] {
  if (!Array.isArray(raw)) return [];
  const valid: CookProgress[] = [];
  const seen = new Set<string>();
  for (const item of raw.slice(0, 12)) {
    if (!item || typeof item !== 'object') continue;
    const c = item as Partial<CookProgress>;
    if (typeof c.recipeId !== 'string' || !Object.hasOwn(RECIPE_BY_ID, c.recipeId) ||
        typeof c.guests !== 'number' || !Number.isInteger(c.guests) || c.guests < 1 || c.guests > 500 ||
        (c.unitSystem !== 'us' && c.unitSystem !== 'metric') ||
        (c.prepMode !== 'kit' && c.prepMode !== 'scratch') ||
        typeof c.savedAt !== 'number' || !Number.isFinite(c.savedAt)) continue;
    const recipe = RECIPE_BY_ID[c.recipeId];
    if (c.prepMode === 'kit' && !recipe.kitMode) continue;
    const steps = c.prepMode === 'kit' ? recipe.kitMode!.expressSteps : recipe.method;
    const ingredientCount = c.prepMode === 'kit'
      ? recipe.kitMode!.includedInBox.length + recipe.kitMode!.freshItemsNeeded.length
      : recipe.ingredients.length;
    if (!steps.length) continue;
    const entry: CookProgress = {
      recipeId: c.recipeId, guests: c.guests, unitSystem: c.unitSystem, prepMode: c.prepMode,
      savedAt: c.savedAt,
      stepIndex: typeof c.stepIndex === 'number' && Number.isInteger(c.stepIndex)
        ? Math.max(0, Math.min(steps.length - 1, c.stepIndex)) : 0,
      checkedIndices: Array.isArray(c.checkedIndices)
        ? [...new Set(c.checkedIndices.filter((index) => Number.isInteger(index) && index >= 0 && index < ingredientCount))]
        : [],
    };
    const key = cookSessionKey(entry);
    if (seen.has(key)) continue;
    seen.add(key);
    valid.push(entry);
  }
  return valid;
}
