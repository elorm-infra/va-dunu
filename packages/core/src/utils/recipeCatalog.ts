import type {
  BookPart,
  GhanaRegionId,
  HeatLevel,
  Recipe,
  RecipeFamily,
} from '../types/cookbook';

export interface RecipeCatalogFilters {
  query?: string;
  part?: 'All' | BookPart;
  family?: 'All' | RecipeFamily;
  region?: 'all' | GhanaRegionId;
  heat?: 'all' | HeatLevel;
  kitOnly?: boolean;
}

export const DEFAULT_RECIPE_CATALOG_FILTERS: Required<RecipeCatalogFilters> = {
  query: '',
  part: 'All',
  family: 'All',
  region: 'all',
  heat: 'all',
  kitOnly: false,
};

export const RECIPE_BOOK_PARTS: readonly ('All' | BookPart)[] = [
  'All',
  'Foundations',
  'Rice & Beans',
  'Starches & Sides',
  'Soups & Stews',
  'Fish & Meat',
  'Street Food & Sweets',
  'Fire Table',
  'The Bar',
];

export const RECIPE_FAMILIES: readonly ('All' | RecipeFamily)[] = [
  'All',
  'Ghana Canon',
  'Va Dunu Standard',
  'Va Dunu Signature',
];

export interface RecipeRegionOption {
  value: 'all' | GhanaRegionId;
  label: string;
}

export const RECIPE_REGION_OPTIONS: readonly RecipeRegionOption[] = [
  { value: 'all', label: 'All regions' },
  { value: 'national', label: 'National' },
  { value: 'coastal-ga', label: 'Greater Accra & Ga' },
  { value: 'central-fante', label: 'Central & Fante Coast' },
  { value: 'volta-ewe', label: 'Volta & Ewe' },
  { value: 'forest-akan', label: 'Ashanti & Forest' },
  { value: 'northern-savannah', label: 'Northern Savannah' },
  { value: 'global-hub', label: 'Global Kitchens' },
];

export interface RecipeHeatOption {
  value: 'all' | HeatLevel;
  label: string;
}

export const RECIPE_HEAT_OPTIONS: readonly RecipeHeatOption[] = [
  { value: 'all', label: 'Any' },
  { value: 'None', label: 'No heat' },
  { value: 'Mild', label: 'Mild' },
  { value: 'Medium', label: 'Medium' },
  { value: 'Medium-Hot', label: 'Medium-hot' },
];

export function formatRecipeFamilyShortLabel(family: 'All' | RecipeFamily): string {
  if (family === 'Va Dunu Standard') return 'Standard';
  if (family === 'Va Dunu Signature') return 'Signature';
  return family;
}

export function getRecipeRegionLabel(region: 'all' | GhanaRegionId): string {
  return RECIPE_REGION_OPTIONS.find((opt) => opt.value === region)?.label ?? 'All regions';
}

export function getRecipeHeatLabel(heat: 'all' | HeatLevel): string {
  return RECIPE_HEAT_OPTIONS.find((opt) => opt.value === heat)?.label ?? heat;
}

export function countActiveRecipeFilters(filters: RecipeCatalogFilters): number {
  let count = 0;
  if (filters.part && filters.part !== 'All') count += 1;
  if (filters.family && filters.family !== 'All') count += 1;
  if (filters.region && filters.region !== 'all') count += 1;
  if (filters.heat && filters.heat !== 'all') count += 1;
  if (filters.kitOnly) count += 1;
  return count;
}

export type FilterableRecipe = Pick<
  Recipe,
  'title' | 'localName' | 'descriptor' | 'part' | 'family' | 'region' | 'heat'
> &
  (
    | { readonly ingredients: readonly { readonly name: string }[]; readonly kitMode?: unknown }
    | { readonly ingredientNames: readonly string[]; readonly hasKitMode: boolean }
  );

export interface IndexedRecipeEntry<TRecipe extends FilterableRecipe = Recipe> {
  recipe: TRecipe;
  titleLower: string;
  localNameLower: string;
  descriptorLower: string;
  partLower: string;
  ingredientNamesLower: string[];
}

function hasKitMode(recipe: FilterableRecipe): boolean {
  if ('hasKitMode' in recipe) return recipe.hasKitMode;
  return Boolean(recipe.kitMode);
}

function getIngredientNames(recipe: FilterableRecipe): readonly string[] {
  if ('ingredientNames' in recipe) return recipe.ingredientNames;
  return recipe.ingredients.map((i) => i.name);
}

function matchesIngredientQuery(recipe: FilterableRecipe, q: string): boolean {
  if ('ingredientNames' in recipe) {
    return recipe.ingredientNames.some((name) => name.toLowerCase().includes(q));
  }
  return recipe.ingredients.some((i) => i.name.toLowerCase().includes(q));
}

export function buildRecipeSearchIndex<TRecipe extends FilterableRecipe>(
  recipes: readonly TRecipe[]
): IndexedRecipeEntry<TRecipe>[] {
  return recipes.map((recipe) => ({
    recipe,
    titleLower: recipe.title.toLowerCase(),
    localNameLower: recipe.localName ? recipe.localName.toLowerCase() : '',
    descriptorLower: recipe.descriptor.toLowerCase(),
    partLower: recipe.part.toLowerCase(),
    ingredientNamesLower: getIngredientNames(recipe).map((name) => name.toLowerCase()),
  }));
}

export function filterIndexedRecipes<TRecipe extends FilterableRecipe>(
  index: readonly IndexedRecipeEntry<TRecipe>[],
  query: string,
  allRecipes: readonly TRecipe[]
): TRecipe[] {
  const q = query.trim().toLowerCase();
  if (!q) return allRecipes as TRecipe[];

  const matches: TRecipe[] = [];
  for (let i = 0; i < index.length; i += 1) {
    const entry = index[i];
    if (
      entry.titleLower.includes(q) ||
      (entry.localNameLower.length > 0 && entry.localNameLower.includes(q)) ||
      entry.descriptorLower.includes(q) ||
      entry.partLower.includes(q) ||
      entry.ingredientNamesLower.some((name) => name.includes(q))
    ) {
      matches.push(entry.recipe);
    }
  }
  return matches;
}

export function filterRecipes<TRecipe extends FilterableRecipe>(
  recipes: readonly TRecipe[],
  filters: RecipeCatalogFilters
): TRecipe[] {
  const part = filters.part ?? 'All';
  const family = filters.family ?? 'All';
  const region = filters.region ?? 'all';
  const heat = filters.heat ?? 'all';
  const kitOnly = Boolean(filters.kitOnly);
  const q = (filters.query ?? '').trim().toLowerCase();

  return recipes.filter((r) => {
    if (part !== 'All' && r.part !== part) return false;
    if (family !== 'All' && r.family !== family) return false;
    if (region !== 'all' && r.region !== region) return false;
    if (heat !== 'all' && r.heat !== heat) return false;
    if (kitOnly && !hasKitMode(r)) return false;
    if (!q) return true;
    return (
      r.title.toLowerCase().includes(q) ||
      Boolean(r.localName && r.localName.toLowerCase().includes(q)) ||
      r.descriptor.toLowerCase().includes(q) ||
      r.part.toLowerCase().includes(q) ||
      matchesIngredientQuery(r, q)
    );
  });
}
