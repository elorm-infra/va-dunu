import { RECIPE_BY_ID } from '@va-dunu/core';

export function resolveRecipeLink(id: unknown, guests: unknown, mode: unknown) {
  if (typeof id !== 'string' || !Object.hasOwn(RECIPE_BY_ID, id)) return null;
  const recipe = RECIPE_BY_ID[id];
  const resolvedMode = mode === 'kit' && recipe.kitMode ? ('kit' as const) : ('scratch' as const);
  const maxGuests = resolvedMode === 'kit' && recipe.kitMode ? Math.max(40, recipe.kitMode.baseBoxServings * 6) : 40;
  const guestCount = typeof guests === 'string' && /^[0-9]{1,3}$/.test(guests) ? Number(guests) : 0;
  return {
    recipe,
    guests: guestCount >= 1 && guestCount <= maxGuests ? guestCount : recipe.baseServings,
    mode: resolvedMode,
  };
}

export type RecipeLink = NonNullable<ReturnType<typeof resolveRecipeLink>>;
