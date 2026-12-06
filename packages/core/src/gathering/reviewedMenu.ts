import type { DishSlot, SharedTable } from './sharedTable.ts';

export type ReviewedMenu = Readonly<{
  occasion: string;
  serveAt: string;
  slots: readonly DishSlot[];
}>;

const validTime = (value: unknown): value is string => typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
const object = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value));

// Only the reviewed menu crosses this seam, never local votes or claims.
export function reviewedMenu(table: SharedTable, serveAt: string): ReviewedMenu {
  return {
    occasion: table.occasion,
    serveAt,
    slots: table.slots.map(({ id, dish, recipeRef, portions, bringBy, hostOwned, revision }) =>
      ({ id, dish, recipeRef, portions, bringBy, hostOwned, revision })),
  };
}

export function parseReviewedMenu(input: unknown): ReviewedMenu | null {
  if (!object(input) || typeof input.occasion !== 'string' || !validTime(input.serveAt)
      || !Array.isArray(input.slots) || input.slots.length < 1 || input.slots.length > 12) return null;
  const occasion = input.occasion.trim();
  if (!occasion || occasion.length > 80) return null;
  const slots: DishSlot[] = [];
  const ids = new Set<string>();
  for (const raw of input.slots as unknown[]) {
    if (!object(raw)) return null;
    const { id, dish, recipeRef, portions, bringBy, hostOwned, revision } = raw;
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(id) || ids.has(id)
      || typeof dish !== 'string' || !dish.trim() || dish.length > 80
      || !(recipeRef === null || (typeof recipeRef === 'string' && /^VD-\d{3}$/.test(recipeRef)))
      || typeof portions !== 'number' || !Number.isSafeInteger(portions) || portions < 1 || portions > 40
      || !validTime(bringBy) || typeof hostOwned !== 'boolean' || typeof revision !== 'number'
      || !Number.isSafeInteger(revision) || revision < 1) return null;
    ids.add(id);
    slots.push({ id, dish: dish.trim(), recipeRef, portions, bringBy, hostOwned, revision });
  }
  return { occasion, serveAt: input.serveAt, slots };
}
