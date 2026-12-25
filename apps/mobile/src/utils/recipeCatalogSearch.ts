import type { Recipe, RecipeCatalogFilters } from '@va-dunu/core';

export interface IndexedRecipeEntry {
  recipe: Recipe;
  titleLower: string;
  localNameLower: string;
  descriptorLower: string;
  partLower: string;
  ingredientNamesLower: string[];
}

export function buildRecipeSearchIndex(recipes: readonly Recipe[]): IndexedRecipeEntry[] {
  return recipes.map((recipe) => ({
    recipe,
    titleLower: recipe.title.toLowerCase(),
    localNameLower: recipe.localName ? recipe.localName.toLowerCase() : '',
    descriptorLower: recipe.descriptor.toLowerCase(),
    partLower: recipe.part.toLowerCase(),
    ingredientNamesLower: recipe.ingredients.map((ingredient) => ingredient.name.toLowerCase()),
  }));
}

export function filterIndexedRecipes(
  index: readonly IndexedRecipeEntry[],
  query: string,
  allRecipes: readonly Recipe[],
  filters?: Omit<RecipeCatalogFilters, 'query'>
): Recipe[] {
  const part = filters?.part ?? 'All';
  const family = filters?.family ?? 'All';
  const region = filters?.region ?? 'all';
  const heat = filters?.heat ?? 'all';
  const kitOnly = Boolean(filters?.kitOnly);
  const q = query.trim().toLowerCase();

  if (
    !q &&
    part === 'All' &&
    family === 'All' &&
    region === 'all' &&
    heat === 'all' &&
    !kitOnly
  ) {
    return allRecipes as Recipe[];
  }

  const matches: Recipe[] = [];
  for (let i = 0; i < index.length; i += 1) {
    const entry = index[i];
    const r = entry.recipe;
    if (part !== 'All' && r.part !== part) continue;
    if (family !== 'All' && r.family !== family) continue;
    if (region !== 'all' && r.region !== region) continue;
    if (heat !== 'all' && r.heat !== heat) continue;
    if (kitOnly && !r.kitMode) continue;
    if (
      !q ||
      entry.titleLower.includes(q) ||
      (entry.localNameLower.length > 0 && entry.localNameLower.includes(q)) ||
      entry.descriptorLower.includes(q) ||
      entry.partLower.includes(q) ||
      entry.ingredientNamesLower.some((name) => name.includes(q))
    ) {
      matches.push(r);
    }
  }
  return matches;
}
