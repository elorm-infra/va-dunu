import {
  normalizeCookingContextHandoff,
  RECIPE_BY_ID,
  type CookingUnitSystem,
} from '@va-dunu/core';

export function resolveRecipeLink(
  id: unknown,
  guests: unknown,
  mode: unknown,
  unitSystem?: unknown,
) {
  const handoff = normalizeCookingContextHandoff(
    { recipeId: id, guests, mode, unitSystem },
    (recipeId) => (Object.hasOwn(RECIPE_BY_ID, recipeId) ? RECIPE_BY_ID[recipeId] : undefined),
    { outOfRangeStrategy: 'fallback' },
  );
  if (!handoff) return null;
  const recipe = RECIPE_BY_ID[handoff.recipeId];
  return {
    recipe,
    guests: handoff.guests,
    mode: handoff.mode,
    ...(handoff.unitSystem ? { unitSystem: handoff.unitSystem as CookingUnitSystem } : {}),
  };
}

export type RecipeLink = NonNullable<ReturnType<typeof resolveRecipeLink>>;
