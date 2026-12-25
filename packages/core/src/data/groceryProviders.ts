import { PRODUCT_BY_ID } from '../data/commerce';
import {
  buildInstacartDisplayText,
  convertToRetailPack,
  formatRetailPackLabel,
  stepRetailPackCount,
  type PantryStatus,
  type RetailPackUnit,
} from './retailPacks';
import type { GlobalHubId, GroceryListLine, MarketSection, StoreProduct } from '../types/cookbook';
import { normalizeGroceryListLine } from '../utils/freshList';

export interface GroceryProvider {
  id: string;
  name: string;
  hubIds: GlobalHubId[];
  buildSearchUrl: (items: string[]) => string;
}

export interface GroceryBasketItem {
  id: string;
  name: string;
  retailName: string;
  quantity: number | null;
  unit: string;
  displayAmount: string;
  recipeNeedLabel: string;
  packCount: number;
  packUnit: RetailPackUnit;
  packSizeLabel: string;
  retailSummary: string;
  leftoverNote?: string;
  pantryStatus: PantryStatus;
  unitPackPriceUsd: number;
  idpUnitMultiplier: number;
  idpUnit: string;
  marketSection: MarketSection;
  sourceLabel: string;
  estimatedUsd: number;
  selected: boolean;
}

export interface SpecialtySuggestion {
  ingredientName: string;
  product: StoreProduct;
  reason: string;
}

export interface TwoBasketSplitResult {
  supermarketItems: GroceryBasketItem[];
  specialtyItems: GroceryBasketItem[];
  excludedTapItems: GroceryBasketItem[];
  pantryStapleCount: number;
  recommendedVaDunuProducts: SpecialtySuggestion[];
  estimatedSupermarketUsd: number;
  estimatedAffiliateCommissionUsd: number;
}

export const GROCERY_PROVIDERS: GroceryProvider[] = [
  {
    id: 'instacart-us',
    name: 'Instacart',
    hubIds: ['us'],
    buildSearchUrl: (items) =>
      `https://www.instacart.com/store/s?k=${encodeURIComponent(items.slice(0, 4).join(' '))}`,
  },
  {
    id: 'walmart-us',
    name: 'Walmart Grocery',
    hubIds: ['us'],
    buildSearchUrl: (items) =>
      `https://www.walmart.com/search?q=${encodeURIComponent(items[0] || 'plum tomatoes')}`,
  },
  {
    id: 'amazon-fresh-us',
    name: 'Amazon Fresh',
    hubIds: ['us'],
    buildSearchUrl: (items) =>
      `https://www.amazon.com/s?i=amazonfresh&k=${encodeURIComponent(items[0] || 'roma tomatoes')}`,
  },
  {
    id: 'instacart-ca',
    name: 'Instacart Canada',
    hubIds: ['ca'],
    buildSearchUrl: (items) =>
      `https://www.instacart.ca/store/s?k=${encodeURIComponent(items.slice(0, 4).join(' '))}`,
  },
  {
    id: 'walmart-ca',
    name: 'Walmart Canada',
    hubIds: ['ca'],
    buildSearchUrl: (items) =>
      `https://www.walmart.ca/en/search?q=${encodeURIComponent(items[0] || 'plum tomatoes')}`,
  },
  {
    id: 'woolworths-au',
    name: 'Woolworths Online',
    hubIds: ['au'],
    buildSearchUrl: (items) =>
      `https://www.woolworths.com.au/shop/search/products?searchTerm=${encodeURIComponent(items[0] || 'roma tomatoes')}`,
  },
  {
    id: 'coles-au',
    name: 'Coles Online',
    hubIds: ['au'],
    buildSearchUrl: (items) =>
      `https://www.coles.com.au/search/products?q=${encodeURIComponent(items[0] || 'roma tomatoes')}`,
  },
  {
    id: 'ocado-uk',
    name: 'Ocado',
    hubIds: ['uk'],
    buildSearchUrl: (items) =>
      `https://www.ocado.com/search?entry=${encodeURIComponent(items[0] || 'plum tomatoes')}`,
  },
  {
    id: 'tesco-uk',
    name: 'Tesco Whoosh',
    hubIds: ['uk'],
    buildSearchUrl: (items) =>
      `https://www.tesco.com/groceries/en-GB/search?query=${encodeURIComponent(items[0] || 'plum tomatoes')}`,
  },
  {
    id: 'rewe-eu',
    name: 'REWE Lieferdienst (DE)',
    hubIds: ['eu'],
    buildSearchUrl: (items) =>
      `https://shop.rewe.de/productList?search=${encodeURIComponent(items[0] || 'tomaten')}`,
  },
  {
    id: 'ah-nl',
    name: 'Albert Heijn (NL)',
    hubIds: ['eu'],
    buildSearchUrl: (items) =>
      `https://www.ah.nl/zoeken?query=${encodeURIComponent(items[0] || 'tomaten')}`,
  },
  {
    id: 'carrefour-fr',
    name: 'Carrefour (FR)',
    hubIds: ['eu'],
    buildSearchUrl: (items) =>
      `https://www.carrefour.fr/s?q=${encodeURIComponent(items[0] || 'tomates')}`,
  },
  {
    id: 'hubtel-gh',
    name: 'Hubtel Express Market',
    hubIds: ['gh'],
    buildSearchUrl: (items) =>
      `https://hubtel.com/search?q=${encodeURIComponent(items[0] || 'tomatoes')}`,
  },
];

export function getProvidersForHub(hubId: GlobalHubId): GroceryProvider[] {
  const matched = GROCERY_PROVIDERS.filter((p) => p.hubIds.includes(hubId));
  return matched.length > 0 ? matched : GROCERY_PROVIDERS.slice(0, 2);
}

export interface InstacartPackLinePayload {
  name: string;
  quantity: number;
  idpUnit: string;
  displayAmount: string;
  displayText: string;
}

/**
 * Produces a store-buyable Instacart Developer Platform line item using the
 * retail pack count (respecting any user stepper override) rather than raw recipe cups/spoons.
 */
export function toInstacartPackLine(
  item: GroceryBasketItem,
  packCountOverride?: number
): InstacartPackLinePayload {
  const count = Math.max(1, Math.round(packCountOverride ?? item.packCount));
  const summary = formatRetailPackLabel(count, item.packUnit, item.packSizeLabel);
  const idpQuantity = Number((count * item.idpUnitMultiplier).toFixed(2));
  return {
    name: item.retailName,
    quantity: idpQuantity > 0 ? idpQuantity : count,
    idpUnit: item.idpUnit || 'each',
    displayAmount: summary,
    displayText: buildInstacartDisplayText(summary, item.retailName),
  };
}

const SPECIALTY_KEYWORD_TO_PRODUCT: { pattern: RegExp; productId: string; reason: string }[] = [
  {
    pattern: /\bshito\b/i,
    productId: 'PANTRY-SHITO',
    reason: 'Authentic 2-hour mahogany Black Shito, rarely stocked at standard supermarkets.',
  },
  {
    pattern: /\b(zomi|red\s+palm|palm\s+oil)\b/i,
    productId: 'PANTRY-ZOMI',
    reason: 'Single-origin spiced Volta Zomi red palm oil shipped fresh from origin cooperatives.',
  },
  {
    pattern: /\b(prekese|hwentia|dawadawa|grains\s+of\s+paradise|famwisa|calabash\s+nutmeg|awerewa|ayiku|pepe|house\s+seasoning\s+base)\b/i,
    productId: 'PANTRY-SPICEVAULT',
    reason: 'Core West African aromatics missing from mainstream aisles.',
  },
  {
    pattern: /\b(sobolo|hibiscus|bissap)\b/i,
    productId: 'PANTRY-SOBOLO',
    reason: 'Botanical ruby Sobolo concentrate that dilutes 1:1 instantly over ice.',
  },
  {
    pattern: /\b(stew\s+base|tomato\s+stew)\b/i,
    productId: 'PANTRY-STEW',
    reason: 'Slow-reduced Ghanaian tomato stew base for weeknight stews and Party Jollof.',
  },
  {
    pattern: /\b(waakye|sorghum\s+lea|gari)\b/i,
    productId: 'KIT-WAAKYE',
    reason: 'Includes sun-dried Ghanaian sorghum waakye leaves, toasted gari, and black shito.',
  },
  {
    pattern: /(?<![\p{L}\p{M}\p{N}_])(banku|akple|corn\s+dough|cassava\s+dough|kenkey|kokonte|akyɛkɛ|akyeke|attiéké|attieke)(?![\p{L}\p{M}\p{N}_])/iu,
    productId: 'KIT-BANKU',
    reason: 'Pre-balanced 2:1 fermented corn-cassava flour and coastal staples.',
  },
  {
    pattern: /\b(palm\s+fruit|palm\s+nut|palm\s+soup\s+base|fufu|abekwan|abenkwan)\b/i,
    productId: 'KIT-SOUPS',
    reason: 'Strained Ghanaian palm fruit cream, roasted groundnut paste, prekese & fufu flour.',
  },
  {
    pattern: /\b(suya|chichinga|kyinkyinga|kuli-kuli|kelewele\s+spice)\b/i,
    productId: 'KIT-CHICHINGA',
    reason: 'Roasted Tamale groundnut-ginger chichinga crust & kelewele spice pouch.',
  },
];

/**
 * Va Dunu proprietary kitchen bases & spice blends are always routed to Basket 2
 * even when listed under Supermarket Pantry in a recipe ingredient table.
 */
const VA_DUNU_HOUSE_BASE_PATTERN =
  /\b(ghana\s+tomato\s+stew\s+base|tomato\s+stew\s+base|sobolo\s+concentrate|chichinga\s+(dry\s+seasoning|basting\s+oil)|kelewele\s+spice\s+paste|va\s+dunu\s+house\s+seasoning|black\s+shito|green\s+kpakpo\s+shito)\b/i;

export interface ClassifyTwoBasketItemInput {
  name: string;
  quantity: number | null;
  unit: string;
  displayAmount: string;
  marketSection: MarketSection;
  sourceLabel: string;
  weightGrams?: number;
  volumeMl?: number;
  countAmount?: number;
  countUnit?: string;
}

export function classifyTwoBasket(
  rawItems: ClassifyTwoBasketItemInput[],
  defaultKitProductId?: string,
  unitSystem: 'us' | 'metric' = 'us'
): TwoBasketSplitResult {
  const supermarketItems: GroceryBasketItem[] = [];
  const specialtyItems: GroceryBasketItem[] = [];
  const excludedTapItems: GroceryBasketItem[] = [];
  const productMap = new Map<string, SpecialtySuggestion>();

  rawItems.forEach((item, idx) => {
    const matchedRule = SPECIALTY_KEYWORD_TO_PRODUCT.find((r) => r.pattern.test(item.name.normalize('NFC')));
    const isHouseBase = VA_DUNU_HOUSE_BASE_PATTERN.test(item.name);
    const isSpecialty =
      isHouseBase ||
      (item.marketSection === 'African & International Grocer' &&
        Boolean(
          matchedRule ||
            /yam|dried\s+shrimp|smoked\s+(herring|mackerel|catfish|fish)|keta\s+schoolboy|abobi|momoni|koobi|egusi|agushie|kontomire|gboma|garden\s+egg|ayoyo|molokhia|ademe|turkey\s+berr|nsusuaa|kanwe|potash|trona|kpakpo\s+shito|cocoyam|mankani|tamarind|yooyi|millet|bambara|aboboi|atadwe|tiger\s+nut|shea\s+butter|nkuto|white\s+corn\s+flour|white\s+cornmeal|bean\s+flour|black-eyed\s+pea\s+flour/i.test(
              item.name
            )
        ));

    const pack = convertToRetailPack({
      name: item.name,
      quantity: item.quantity,
      unit: item.unit,
      displayAmount: item.displayAmount,
      marketSection: item.marketSection,
      weightGrams: item.weightGrams,
      volumeMl: item.volumeMl,
      countAmount: item.countAmount,
      countUnit: item.countUnit,
      unitSystem,
    });

    const estimatedUsd =
      pack.pantryStatus === 'tap_water'
        ? 0
        : Number((pack.packCount * pack.unitPackPriceUsd).toFixed(2));

    const entry: GroceryBasketItem = {
      id: `gb-${idx}-${item.name.slice(0, 12).toLowerCase()}`,
      name: item.name,
      retailName: pack.retailName,
      quantity: pack.packCount,
      unit: pack.packUnit,
      displayAmount: pack.retailSummary,
      recipeNeedLabel: pack.recipeNeedLabel,
      packCount: pack.packCount,
      packUnit: pack.packUnit,
      packSizeLabel: pack.packSizeLabel,
      retailSummary: pack.retailSummary,
      leftoverNote: pack.leftoverNote,
      pantryStatus: pack.pantryStatus,
      unitPackPriceUsd: pack.unitPackPriceUsd,
      idpUnitMultiplier: pack.idpUnitMultiplier,
      idpUnit: pack.idpUnit,
      marketSection: item.marketSection,
      sourceLabel: item.sourceLabel,
      estimatedUsd,
      selected: pack.pantryStatus === 'buy',
    };

    if (isSpecialty) {
      specialtyItems.push(entry);
      if (matchedRule && PRODUCT_BY_ID[matchedRule.productId] && !productMap.has(matchedRule.productId)) {
        productMap.set(matchedRule.productId, {
          ingredientName: item.name,
          product: PRODUCT_BY_ID[matchedRule.productId],
          reason: matchedRule.reason,
        });
      }
    } else if (pack.pantryStatus === 'tap_water') {
      excludedTapItems.push(entry);
    } else {
      supermarketItems.push(entry);
    }
  });

  // Sort Basket 1 so active fresh buys appear first and auto-unchecked pantry staples sit neatly at the bottom
  supermarketItems.sort((a, b) => {
    if (a.pantryStatus !== b.pantryStatus) {
      return a.pantryStatus === 'buy' ? -1 : 1;
    }
    return 0;
  });

  // Always offer the recipe's flagship Box Kit or Pantry Base when relevant
  if (defaultKitProductId && PRODUCT_BY_ID[defaultKitProductId] && !productMap.has(defaultKitProductId)) {
    const kit = PRODUCT_BY_ID[defaultKitProductId];
    productMap.set(defaultKitProductId, {
      ingredientName: 'Skip 2+ hours of base prep',
      product: kit,
      reason: kit.tagline,
    });
  }

  // Ensure Basket 2 always recommends authentic Va Dunu time-saving engines
  if (productMap.size === 0) {
    if (PRODUCT_BY_ID['PANTRY-STEW']) {
      productMap.set('PANTRY-STEW', {
        ingredientName: 'Slow-reduced stew base',
        product: PRODUCT_BY_ID['PANTRY-STEW'],
        reason: 'Skip 2+ hours of onion and tomato paste reduction with our slow-fried Ghanaian base.',
      });
    }
    if (PRODUCT_BY_ID['PANTRY-SHITO']) {
      productMap.set('PANTRY-SHITO', {
        ingredientName: 'Black Shito table condiment',
        product: PRODUCT_BY_ID['PANTRY-SHITO'],
        reason: 'Small-batch mahogany Black Shito finishes every Ghanaian rice, grill, and plantain plate.',
      });
    }
  }

  const pantryStapleCount = supermarketItems.filter((i) => i.pantryStatus === 'pantry_staple').length;
  const estimatedSupermarketUsd = Math.round(
    supermarketItems
      .filter((i) => i.selected)
      .reduce((sum, i) => sum + i.estimatedUsd, 0)
  );
  const estimatedAffiliateCommissionUsd = Number((estimatedSupermarketUsd * 0.03).toFixed(2));

  return {
    supermarketItems,
    specialtyItems,
    excludedTapItems,
    pantryStapleCount,
    recommendedVaDunuProducts: Array.from(productMap.values()),
    estimatedSupermarketUsd,
    estimatedAffiliateCommissionUsd,
  };
}

export interface PartitionedGroceryLines {
  knownLines: GroceryListLine[];
  manualLines: GroceryListLine[];
}

export function partitionGroceryListLines(
  items: readonly GroceryListLine[],
  unitSystem: 'us' | 'metric' = 'us'
): PartitionedGroceryLines {
  const knownLines: GroceryListLine[] = [];
  const manualLines: GroceryListLine[] = [];
  for (const raw of items) {
    const line = normalizeGroceryListLine(raw);
    // Kitchen tap water and ice are excluded even when the authored amount is qualitative.
    if (
      line.quantityNeedsReview &&
      convertToRetailPack({ ...line, unitSystem }).pantryStatus !== 'tap_water'
    ) {
      manualLines.push(line);
    } else {
      knownLines.push(line);
    }
  }
  return { knownLines, manualLines };
}

export function getActiveSupermarketItems(
  supermarketItems: readonly GroceryBasketItem[],
  excludedOverrides: Readonly<Record<string, boolean>> = {}
): GroceryBasketItem[] {
  return supermarketItems.filter((item) => {
    const override = excludedOverrides[item.id];
    return override !== undefined ? !override : item.selected;
  });
}

export function estimateActiveSupermarketUsd(
  activeItems: readonly GroceryBasketItem[],
  packOverrides: Readonly<Record<string, number>> = {}
): number {
  return Math.round(
    activeItems.reduce((sum, item) => {
      const count = Math.max(1, packOverrides[item.id] ?? item.packCount);
      return sum + count * item.unitPackPriceUsd;
    }, 0)
  );
}

export interface BasketOverrideState {
  excludedOverrides: Record<string, boolean>;
  packOverrides: Record<string, number>;
}

export function toggleBasketItemExclusion(
  excludedOverrides: Readonly<Record<string, boolean>>,
  id: string,
  defaultSelected: boolean
): Record<string, boolean> {
  const currentlyExcluded =
    excludedOverrides[id] !== undefined ? excludedOverrides[id] : !defaultSelected;
  return { ...excludedOverrides, [id]: !currentlyExcluded };
}

export function stepBasketPackOverrides(
  state: {
    excludedOverrides: Readonly<Record<string, boolean>>;
    packOverrides: Readonly<Record<string, number>>;
  },
  id: string,
  fallback: number,
  delta: -1 | 1
): BasketOverrideState {
  const current = state.packOverrides[id] ?? fallback;
  const next = stepRetailPackCount(current, delta);
  return {
    packOverrides: { ...state.packOverrides, [id]: next },
    excludedOverrides:
      delta > 0
        ? { ...state.excludedOverrides, [id]: false }
        : { ...state.excludedOverrides },
  };
}

export interface DeriveGroceryBasketViewInput {
  hubId: GlobalHubId;
  unitSystem?: 'us' | 'metric';
  items: readonly GroceryListLine[];
  defaultKitProductId?: string;
  includeMealKits?: boolean;
  providerId?: string;
  overrides?: Partial<{
    excludedOverrides: Readonly<Record<string, boolean>>;
    packOverrides: Readonly<Record<string, number>>;
  }>;
}

export interface GrocerySupermarketRowView {
  item: GroceryBasketItem;
  excluded: boolean;
  packCount: number;
  liveSummary: string;
  linePriceUsd: number;
  isStaple: boolean;
}

export interface GroceryBasketView {
  providers: GroceryProvider[];
  activeProvider: GroceryProvider;
  split: TwoBasketSplitResult;
  manualLines: GroceryListLine[];
  activeSupermarketItems: GroceryBasketItem[];
  supermarketRows: GrocerySupermarketRowView[];
  estimatedActiveUsd: number;
  hasShoppingLines: boolean;
  providerSearchUrl: string | null;
}

export function deriveGroceryBasketView(
  input: DeriveGroceryBasketViewInput
): GroceryBasketView {
  const unitSystem = input.unitSystem ?? 'us';
  const includeMealKits = input.includeMealKits ?? true;
  const providers = getProvidersForHub(input.hubId);
  const activeProvider =
    providers.find((provider) => provider.id === input.providerId) || providers[0];

  const { knownLines, manualLines } = partitionGroceryListLines(input.items, unitSystem);
  const rawSplit = classifyTwoBasket(
    knownLines,
    includeMealKits ? input.defaultKitProductId : undefined,
    unitSystem
  );
  const split: TwoBasketSplitResult = includeMealKits
    ? rawSplit
    : {
        ...rawSplit,
        recommendedVaDunuProducts: rawSplit.recommendedVaDunuProducts.filter(
          ({ product }) => product.category !== 'Meal Kits'
        ),
      };

  const excludedOverrides = input.overrides?.excludedOverrides ?? {};
  const packOverrides = input.overrides?.packOverrides ?? {};

  const activeSupermarketItems = getActiveSupermarketItems(
    split.supermarketItems,
    excludedOverrides
  );
  const estimatedActiveUsd = estimateActiveSupermarketUsd(
    activeSupermarketItems,
    packOverrides
  );

  const supermarketRows: GrocerySupermarketRowView[] = split.supermarketItems.map((item) => {
    const override = excludedOverrides[item.id];
    const excluded = override !== undefined ? override : !item.selected;
    const packCount = Math.max(1, packOverrides[item.id] ?? item.packCount);
    const liveSummary = formatRetailPackLabel(packCount, item.packUnit, item.packSizeLabel);
    const linePriceUsd = Math.max(1, Math.round(packCount * item.unitPackPriceUsd));
    const isStaple = item.pantryStatus === 'pantry_staple';
    return {
      item,
      excluded,
      packCount,
      liveSummary,
      linePriceUsd,
      isStaple,
    };
  });

  const hasShoppingLines =
    activeSupermarketItems.length + split.specialtyItems.length + manualLines.length > 0;
  const providerSearchUrl = activeSupermarketItems.length
    ? activeProvider.buildSearchUrl(activeSupermarketItems.map((item) => item.retailName))
    : null;

  return {
    providers,
    activeProvider,
    split,
    manualLines,
    activeSupermarketItems,
    supermarketRows,
    estimatedActiveUsd,
    hasShoppingLines,
    providerSearchUrl,
  };
}

export interface FormatGroceryShoppingListInput {
  title: string;
  activeSupermarketItems: readonly GroceryBasketItem[];
  specialtyItems: readonly GroceryBasketItem[];
  manualLines: readonly GroceryListLine[];
  packOverrides?: Readonly<Record<string, number>>;
}

export function formatGroceryShoppingList({
  title,
  activeSupermarketItems,
  specialtyItems,
  manualLines,
  packOverrides = {},
}: FormatGroceryShoppingListInput): string {
  const formattedPackLines = activeSupermarketItems.map((item) => {
    const count = Math.max(1, packOverrides[item.id] ?? item.packCount);
    return `- ${item.retailName}: ${formatRetailPackLabel(count, item.packUnit, item.packSizeLabel)} (Recipe needs ${item.recipeNeedLabel})`;
  });
  const formattedSpecialtyLines = specialtyItems.map(
    (item) => `- ${item.name}: ${item.recipeNeedLabel}`
  );
  const formattedManualLines = manualLines.map(
    (item) => `- ${item.name}: ${item.displayAmount || 'Amount not provided'} (${item.sourceLabel}; confirm amount)`
  );
  return [
    title,
    ...(formattedPackLines.length ? ['Supermarket groceries', ...formattedPackLines] : []),
    ...(formattedSpecialtyLines.length ? ['Specialty groceries', ...formattedSpecialtyLines] : []),
    ...(formattedManualLines.length
      ? ['Check these amounts before shopping', ...formattedManualLines]
      : []),
  ].join('\n');
}
