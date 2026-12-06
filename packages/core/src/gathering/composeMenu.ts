import { editDish, type DishSlot, type SharedTable } from './sharedTable.ts';

const red = { dish: 'Red Red', recipeRef: 'VD-012' };
const kelewele = { dish: 'Kelewele', recipeRef: 'VD-029' };
const cucumber = { dish: 'Cucumber & lime', recipeRef: null };
const soup = { dish: 'Goat Light Soup', recipeRef: 'VD-023' };

export const tableDirections = [
  { id: 'sunday', title: 'Sunday at the table', note: 'Red Red and hot Kelewele. Two generous dishes alongside the Jollof.', stew: red, side: kelewele },
  { id: 'cool', title: 'Keep the kitchen cool', note: 'Keep the Red Red; a chilled cucumber side means one less thing to fry.', stew: red, side: cucumber },
  { id: 'comfort', title: 'A pot of Light Soup', note: 'Goat Light Soup brings a brothy course. Keep the side cold and simple.', stew: soup, side: cucumber },
] as const;
export type DirectionId = typeof tableDirections[number]['id'];

export function applyTableDirection(table: SharedTable, id: DirectionId) {
  const direction = tableDirections.find(choice => choice.id === id);
  if (!direction) return { table, keptCommitments: [] as string[] };
  let next = table;
  const keptCommitments: string[] = [];
  for (const key of ['stew', 'side'] as const) {
    const slot = next.slots.find(candidate => candidate.id === key);
    const dish = direction[key];
    if (!slot || (slot.dish === dish.dish && slot.recipeRef === dish.recipeRef)) continue;
    if (slot.hostOwned || table.contributions.some(claim => claim.slotId === key)) {
      keptCommitments.push(slot.dish);
    } else {
      next = editDish(next, key, { ...slot, ...dish });
    }
  }
  return { table: next, keptCommitments };
}

// Editorial choices for the authored Sunday menu, not inferred cook times.
const lighterChoices = [
  { id:'cool-side', slotId:'side', from:'VD-029', to:cucumber, title:'A cool crunch',
    reason:'Cucumber and lime give the Jollof a bright side without a separate Kelewele fry. It’s a manual dish, not a timed Va Dunu recipe.' },
  { id:'brothy-course', slotId:'stew', from:'VD-012', to:soup, title:'A brothy course instead',
    reason:'Goat Light Soup swaps Red Red’s finishing plantain fry for a simmered course. The soup still takes cooking, and any separate Kelewele stays on the menu.' },
] as const;

export function lighterMenuOptions(table: SharedTable) {
  return lighterChoices.flatMap(choice => {
    const slot = table.slots.find(row => row.id === choice.slotId && row.recipeRef === choice.from);
    if (!slot || slot.hostOwned || table.contributions.some(claim => claim.slotId === slot.id)) return [];
    return [{ ...choice, previous:slot }];
  });
}

type LighterMenuOption = ReturnType<typeof lighterMenuOptions>[number];

export function applyLighterMenuOption(table: SharedTable, reviewed: LighterMenuOption): SharedTable {
  const current = lighterMenuOptions(table).find(choice => choice.id === reviewed.id);
  if (!current || current.previous.revision !== reviewed.previous.revision) return table;
  return editDish(table, current.slotId, { ...current.previous, ...current.to });
}

export function addFamilyDish(table: SharedTable, dish: string, portions: number, bringBy: string): SharedTable {
  const name = dish.trim();
  if (!name || name.length > 60 || !Number.isSafeInteger(portions) || portions < 1 || portions > 40
      || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(bringBy) || table.slots.length >= 12) return table;
  let n = table.slots.length + 1;
  while (table.slots.some(slot => slot.id === `family-${n}`)) n++;
  const slot: DishSlot = { id: `family-${n}`, dish: name, recipeRef: null, portions, bringBy, revision: 1, hostOwned: true };
  return { ...table, slots: [...table.slots, slot] };
}

export function assignOpenDishToHost(table: SharedTable, slotId: string): SharedTable {
  const slot = table.slots.find(candidate => candidate.id === slotId);
  if (!slot || slot.hostOwned || table.contributions.some(c => c.slotId === slotId)) return table;
  return { ...table, slots: table.slots.map(candidate => candidate.id === slotId
    ? { ...candidate, hostOwned: true, revision: candidate.revision + 1 } : candidate) };
}

/** Narrow rule for the authored Party Jollof + oven-held Kelewele cookout only. */
export function oneOvenHandoff(table: SharedTable) {
  const own = table.slots.filter(s => s.hostOwned);
  const rice = own.filter(s => s.recipeRef === 'VD-009');
  const plantain = own.filter(s => s.recipeRef === 'VD-029');
  if (rice.length !== 1 || plantain.length !== 1) return null;
  return JSON.stringify([rice[0].id, rice[0].revision, plantain[0].id, plantain[0].revision]);
}


// A first authored collection for these two courses, not the entire catalog.
const courseRecipes = {
  stew:['VD-012', 'VD-023', 'VD-027', 'VD-028'],
  side:['VD-029', 'VD-017', 'VD-016'],
} as const;
type MenuRecipeCatalog = Readonly<Record<string, {title:string}>>;
type RecipeSwapReview = { slotId: string; revision: number; recipeId: string };

export function courseRecipeChoices(table: SharedTable, slotId: string, catalog: MenuRecipeCatalog) {
  if (slotId !== 'stew' && slotId !== 'side') return [];
  const slot = table.slots.find(row => row.id === slotId);
  if (!slot || slot.hostOwned || table.contributions.some(row => row.slotId === slotId)) return [];
  return courseRecipes[slotId].flatMap(id => {
    const recipe = Object.hasOwn(catalog,id) ? catalog[id] : undefined;
    return !recipe || table.slots.some(row => row.recipeRef === id || row.dish.toLowerCase() === recipe.title.toLowerCase())
      ? [] : [{ recipeId:id, title:recipe.title, revision:slot.revision }];
  });
}

export function applyCourseRecipeSwap(table: SharedTable, review: RecipeSwapReview, catalog: MenuRecipeCatalog): SharedTable {
  const choice = courseRecipeChoices(table, review.slotId, catalog).find(row => row.recipeId === review.recipeId
    && row.revision === review.revision);
  const slot = table.slots.find(row => row.id === review.slotId);
  if (!choice || !slot) return table;
  return editDish(table, review.slotId, { ...slot, dish:choice.title, recipeRef:choice.recipeId });
}
