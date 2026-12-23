import { CULINARY_GLOSSARY, GHANA_REGIONS } from '../data/atlasAndGlossary';
import { GLOBAL_HUBS, STORE_PRODUCTS } from '../data/commerce';
import { PANTRY_INGREDIENTS, TECHNIQUE_GUIDES } from '../data/pantryAndTechniques';
import { ALL_RECIPES } from '../data/recipes';
import type {
  GlobalHub,
  GlobalHubId,
  GlossaryTerm,
  PantryIngredient,
  Recipe,
  RegionProfile,
  StoreProduct,
  TechniqueGuide,
} from '../types/cookbook';

export type AtlasGlossaryEntry =
  | { kind: 'region'; id: string; region: RegionProfile }
  | { kind: 'glossary'; id: string; term: GlossaryTerm };

export interface CommandPaletteSearchResults {
  recipes: Recipe[];
  pantry: PantryIngredient[];
  techniques: TechniqueGuide[];
  atlasGlossary: AtlasGlossaryEntry[];
  products: StoreProduct[];
  hubs: GlobalHub[];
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

  if (tokens.length === 0) {
    return {
      recipes: ALL_RECIPES,
      pantry: [],
      techniques: [],
      atlasGlossary: [],
      products: searchableProducts,
      hubs: GLOBAL_HUBS.filter((hub) => hub.id !== options.activeHubId),
    };
  }

  const recipes = ALL_RECIPES.filter((recipe) =>
    matchesFields(
      [
        `${recipe.title} ${recipe.localName ?? ''}`,
        recipe.part,
        ...recipe.ingredients.map((ingredient) => ingredient.name),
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
    recipes,
    pantry,
    techniques,
    atlasGlossary,
    products,
    hubs,
  };
}
