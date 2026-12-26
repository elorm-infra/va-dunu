import {
  MARKET_SECTIONS,
  toFreshListItem,
  type ConsolidatedIngredient,
  type DinnerDishSelection,
  type DinnerPreset,
  type GroceryListLine,
  type MarketSection,
  type ShoppingItem,
} from '@va-dunu/core';

export const MIN_DINNER_DISHES = 1;
export const MAX_DINNER_DISHES = 4;

export interface ManifestSectionGroup {
  section: MarketSection;
  items: ConsolidatedIngredient[];
}

export function findMatchingPresetId(
  selections: readonly DinnerDishSelection[],
  presets: readonly DinnerPreset[]
): string | null {
  const selectedIds = new Set(selections.map((s) => s.recipeId));
  const match = presets.find(
    (preset) =>
      preset.dishes.length === selections.length &&
      preset.dishes.every((dish) => selectedIds.has(dish.recipeId))
  );
  return match?.id ?? null;
}

export function canRemoveDinnerDish(
  selections: readonly DinnerDishSelection[],
  runStarted: boolean
): boolean {
  return !runStarted && selections.length > MIN_DINNER_DISHES;
}

export function canAddDinnerDish(
  selections: readonly DinnerDishSelection[],
  runStarted: boolean
): boolean {
  return !runStarted && selections.length < MAX_DINNER_DISHES;
}

export function removeDinnerDishSelection(
  selections: readonly DinnerDishSelection[],
  recipeId: string,
  runStarted: boolean
): DinnerDishSelection[] | null {
  if (!canRemoveDinnerDish(selections, runStarted)) return null;
  const next = selections.filter((s) => s.recipeId !== recipeId);
  if (next.length === selections.length || next.length < MIN_DINNER_DISHES) return null;
  return next;
}

export function addDinnerDishSelection(
  selections: readonly DinnerDishSelection[],
  recipeId: string,
  runStarted: boolean
): DinnerDishSelection[] | null {
  if (!canAddDinnerDish(selections, runStarted)) return null;
  if (selections.some((s) => s.recipeId === recipeId)) return null;
  return [...selections, { recipeId, mode: 'scratch' }];
}

export function getBuyableManifest(
  ingredients: readonly ConsolidatedIngredient[]
): ConsolidatedIngredient[] {
  return ingredients.filter((ing) => ing.retailPack.pantryStatus !== 'tap_water');
}

export function groupBuyableManifestBySection(
  ingredients: readonly ConsolidatedIngredient[]
): ManifestSectionGroup[] {
  const buyable = getBuyableManifest(ingredients);
  const groups: ManifestSectionGroup[] = MARKET_SECTIONS.map((section) => ({
    section,
    items: buyable.filter((ing) => ing.marketSection === section),
  })).filter((group) => group.items.length > 0);

  const knownSections = new Set<string>(MARKET_SECTIONS);
  const extraSections = [
    ...new Set(buyable.map((ing) => ing.marketSection).filter((s) => !knownSections.has(s))),
  ];
  for (const section of extraSections) {
    groups.push({
      section,
      items: buyable.filter((ing) => ing.marketSection === section),
    });
  }
  return groups;
}

export function buildDinnerGroceryLines(
  ingredients: readonly ConsolidatedIngredient[],
  guests: number
): GroceryListLine[] {
  return ingredients.map((ing) => ({
    name: ing.name,
    quantity: ing.countAmount ?? null,
    unit: ing.countUnit ?? '',
    displayAmount: ing.amountSummary,
    marketSection: ing.marketSection,
    sourceLabel: `${ing.sourceDishes.join(' + ')} (${guests} guests)`,
    weightGrams: ing.weightGrams,
    volumeMl: ing.volumeMl,
    countAmount: ing.countAmount,
    countUnit: ing.countUnit,
    quantityNeedsReview:
      ing.quantityNeedsReview ??
      [ing.weightGrams, ing.volumeMl, ing.countAmount].filter(
        (amount) => typeof amount === 'number' && amount > 0
      ).length !== 1,
  }));
}

export function buildDinnerFreshListItems(
  ingredients: readonly ConsolidatedIngredient[],
  guests: number
): Omit<ShoppingItem, 'id' | 'checked'>[] {
  return buildDinnerGroceryLines(getBuyableManifest(ingredients), guests).map(toFreshListItem);
}
