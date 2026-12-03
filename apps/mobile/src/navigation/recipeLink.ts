import { RECIPE_BY_ID } from '@va-dunu/core';

export function resolveRecipeLink(id: unknown, guests: unknown, mode: unknown) {
  if (typeof id !== 'string' || !Object.hasOwn(RECIPE_BY_ID, id)) return null;
  const recipe = RECIPE_BY_ID[id];
  const guestCount = typeof guests === 'string' && /^[0-9]{1,2}$/.test(guests) ? Number(guests) : 0;
  return {
    recipe,
    guests: guestCount >= 1 && guestCount <= 40 ? guestCount : recipe.baseServings,
    mode: mode === 'kit' && recipe.kitMode ? 'kit' as const : 'scratch' as const,
  };
}

export type RecipeLink = NonNullable<ReturnType<typeof resolveRecipeLink>>;
