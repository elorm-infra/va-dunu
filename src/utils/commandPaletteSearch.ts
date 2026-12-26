import { CULINARY_GLOSSARY, GHANA_REGIONS } from '@va-dunu/core';
import { GLOBAL_HUBS, STORE_PRODUCTS } from '@va-dunu/core';
import { PANTRY_INGREDIENTS, TECHNIQUE_GUIDES } from '@va-dunu/core';
import { RECIPE_SUMMARIES, type RecipeSummary } from '../data/recipeSummaries';
import type {
  GlobalHub,
  GlobalHubId,
  GlossaryTerm,
  PantryIngredient,
  RegionProfile,
  StoreProduct,
  TechniqueGuide,
} from '@va-dunu/core';

export type CommandPaletteSectionTarget =
  | 'home'
  | 'dinner'
  | 'shop'
  | 'partners'
  | 'studio'
  | 'atlas'
  | 'pantry';

export interface CommandPaletteSectionEntry {
  id: string;
  target: CommandPaletteSectionTarget;
  title: string;
  subtitle: string;
  meta: string;
  keywords: readonly string[];
}

export type AtlasGlossaryEntry =
  | { kind: 'region'; id: string; region: RegionProfile }
  | { kind: 'glossary'; id: string; term: GlossaryTerm };

export interface CommandPaletteSearchResults {
  sections: CommandPaletteSectionEntry[];
  recipes: RecipeSummary[];
  pantry: PantryIngredient[];
  techniques: TechniqueGuide[];
  atlasGlossary: AtlasGlossaryEntry[];
  products: StoreProduct[];
  hubs: GlobalHub[];
}

function getCommandPaletteSections(mealKitPreview: boolean): CommandPaletteSectionEntry[] {
  return [
    {
      id: 'section-home',
      target: 'home',
      title: 'Cook & Recipes',
      subtitle: 'Browse Ghanaian recipes',
      meta: 'Section',
      keywords: ['cook', 'recipes', 'home', 'dishes', 'catalog'],
    },
    {
      id: 'section-dinner',
      target: 'dinner',
      title: 'Dinner clock',
      subtitle: 'Coordinate dishes to finish together',
      meta: 'Section',
      keywords: ['dinner', 'clock', 'schedule', 'timing', 'sync'],
    },
    {
      id: 'section-shop',
      target: 'shop',
      title: mealKitPreview ? 'Shop' : 'Pantry bases',
      subtitle: mealKitPreview ? 'Meal kits & pantry bases' : 'Pantry bases',
      meta: 'Section',
      keywords: mealKitPreview
        ? ['shop', 'store', 'meal kits', 'kits', 'bundle', 'bases']
        : ['shop', 'store', 'bases'],
    },
    {
      id: 'section-partners',
      target: 'partners',
      title: 'Hosting',
      subtitle: 'Plan a Ghanaian gathering',
      meta: 'Section',
      keywords: ['hosting', 'host', 'gathering', 'catering', 'partners', 'chefs'],
    },
    {
      id: 'section-studio',
      target: 'studio',
      title: 'Chef Studio',
      subtitle: 'Tools for independent cooks',
      meta: 'Section',
      keywords: ['chef studio', 'studio', 'independent cooks', 'partners'],
    },
    {
      id: 'section-atlas',
      target: 'atlas',
      title: 'Culinary Atlas',
      subtitle: 'Regions, ingredient trails & glossary',
      meta: 'Section',
      keywords: ['atlas', 'regions', 'map', 'glossary', 'languages', 'ghana'],
    },
    {
      id: 'section-pantry',
      target: 'pantry',
      title: 'Pantry & Techniques',
      subtitle: 'Ingredients, techniques & kitchen tools',
      meta: 'Section',
      keywords: ['pantry', 'ingredients', 'techniques', 'equipment', 'handbook'],
    },
  ];
}

export function normalizeSearchText(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/\p{Mark}/gu, '')
    .toLowerCase();
}

function tokenizeQuery(query: string): string[] {
  return normalizeSearchText(query)
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function matchesFields(fields: string[], tokens: string[]): boolean {
  if (tokens.length === 0) return true;
  return fields.some((field) => {
    if (!field) return false;
    const normalized = normalizeSearchText(field);
    return tokens.every((token) => normalized.includes(token));
  });
}

function directMatchScore(primary: string, tokens: string[]): number {
  if (tokens.length === 0) return 0;
  const normalized = normalizeSearchText(primary);
  return tokens.every((token) => normalized.includes(token)) ? 1 : 0;
}

export function searchCommandPalette(
  query: string,
  options: {
    activeHubId: GlobalHubId;
    mealKitPreview: boolean;
  },
): CommandPaletteSearchResults {
  const tokens = tokenizeQuery(query);
  const searchableProducts = STORE_PRODUCTS.filter(
    (product) =>
      (options.mealKitPreview && product.category === 'Meal Kits') ||
      product.category === 'Pantry Bases',
  );

  const allSections = getCommandPaletteSections(options.mealKitPreview);

  if (tokens.length === 0) {
    return {
      sections: allSections,
      recipes: [...RECIPE_SUMMARIES],
      pantry: [],
      techniques: [],
      atlasGlossary: [],
      products: searchableProducts,
      hubs: GLOBAL_HUBS.filter((hub) => hub.id !== options.activeHubId),
    };
  }

  const sections = allSections
    .filter((entry) =>
      matchesFields(
        [entry.title, entry.subtitle, ...entry.keywords],
        tokens,
      ),
    )
    .sort(
      (a, b) => directMatchScore(b.title, tokens) - directMatchScore(a.title, tokens),
    );

  const recipes = RECIPE_SUMMARIES.filter((recipe) =>
    matchesFields(
      [
        `${recipe.title} ${recipe.localName ?? ''}`,
        recipe.part,
        ...recipe.ingredientNames,
      ],
      tokens,
    ),
  ).sort(
    (a, b) =>
      directMatchScore(`${b.title} ${b.localName ?? ''}`, tokens) -
      directMatchScore(`${a.title} ${a.localName ?? ''}`, tokens),
  );

  const pantry = PANTRY_INGREDIENTS.filter((item) =>
    matchesFields(
      [
        `${item.name} ${item.localNames}`,
        item.botanicalName ?? '',
        item.category,
        item.description,
        item.flavorProfile,
        item.workingNote,
        ...Object.values(item.substitutions),
      ],
      tokens,
    ),
  ).sort(
    (a, b) =>
      directMatchScore(`${b.name} ${b.localNames}`, tokens) -
      directMatchScore(`${a.name} ${a.localNames}`, tokens),
  );

  const techniques = TECHNIQUE_GUIDES.filter((guide) =>
    matchesFields(
      [
        guide.title,
        guide.category,
        guide.summary,
        guide.sensoryCue,
        guide.commonMistake,
        ...guide.steps,
      ],
      tokens,
    ),
  ).sort(
    (a, b) =>
      directMatchScore(b.title, tokens) - directMatchScore(a.title, tokens),
  );

  const matchedRegions: AtlasGlossaryEntry[] = GHANA_REGIONS.filter((region) =>
    matchesFields(
      [
        region.name,
        region.peoples,
        region.geography,
        region.biomeLabel ?? '',
        region.flavorSignature,
        region.hospitalityNote,
        region.tradeHighlight ?? '',
        ...region.stapleCrops,
        region.greeting?.phrase ?? '',
        region.greeting?.translation ?? '',
        region.greeting?.language ?? '',
        region.festival?.name ?? '',
        region.festival?.ceremonialDish ?? '',
        region.festival?.note ?? '',
        region.signatureVessel?.name ?? '',
        region.signatureVessel?.note ?? '',
        ...(region.cities ?? []).map((city) => `${city.name} ${city.culinaryRole}`),
      ],
      tokens,
    ),
  ).map((region) => ({
    kind: 'region',
    id: `region-${region.id}`,
    region,
  }));

  const matchedGlossary: AtlasGlossaryEntry[] = CULINARY_GLOSSARY.filter((entry) =>
    matchesFields(
      [
        `${entry.term} ${entry.meaning}`,
        entry.language,
        entry.culinaryContext,
      ],
      tokens,
    ),
  ).map((term, index) => ({
    kind: 'glossary',
    id: `glossary-${index}-${term.term}`,
    term,
  }));

  const atlasGlossary = [...matchedRegions, ...matchedGlossary].sort((a, b) => {
    const aPrimary = a.kind === 'region' ? a.region.name : `${a.term.term} ${a.term.meaning}`;
    const bPrimary = b.kind === 'region' ? b.region.name : `${b.term.term} ${b.term.meaning}`;
    return directMatchScore(bPrimary, tokens) - directMatchScore(aPrimary, tokens);
  });

  const products = searchableProducts.filter((product) =>
    matchesFields(
      [
        product.name,
        product.category,
        product.tagline,
        ...product.whatsInside,
      ],
      tokens,
    ),
  ).sort(
    (a, b) =>
      directMatchScore(b.name, tokens) - directMatchScore(a.name, tokens),
  );

  const hubs = GLOBAL_HUBS.filter((hub) =>
    matchesFields(
      [hub.name, hub.currencyCode, ...hub.cities],
      tokens,
    ),
  );

  return {
    sections,
    recipes,
    pantry,
    techniques,
    atlasGlossary,
    products,
    hubs,
  };
}
