import { PRODUCT_BY_ID } from '../data/commerce';
import {
  buildInstacartDisplayText,
  convertToRetailPack,
  formatRetailPackLabel,
  type PantryStatus,
  type RetailPackUnit,
} from './retailPacks';
import type { GlobalHubId, MarketSection, StoreProduct } from '../types/cookbook';

export interface GroceryProvider {
  id: string;
  name: string;
  hubIds: GlobalHubId[];
  deliveryEta: string;
  integrationMode: 'Instacart IDP API' | 'Multi-Retailer API' | 'Retailer Deep-Link';
  retailersLabel: string;
  affiliateProgram: string;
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
    deliveryEta: 'As fast as 1 hr',
    integrationMode: 'Instacart IDP API',
    retailersLabel: 'Whole Foods, Costco, Kroger, Wegmans, H Mart & 1,500+ grocers',
    affiliateProgram: 'Instacart Impact Affiliate (3% est.)',
    buildSearchUrl: (items) =>
      `https://www.instacart.com/store/s?k=${encodeURIComponent(items.slice(0, 4).join(' '))}`,
  },
  {
    id: 'walmart-us',
    name: 'Walmart Grocery',
    hubIds: ['us'],
    deliveryEta: 'Same-day 2 hr window',
    integrationMode: 'Multi-Retailer API',
    retailersLabel: 'Walmart Supercenter & Neighborhood Market',
    affiliateProgram: 'Walmart Creator Affiliate',
    buildSearchUrl: (items) =>
      `https://www.walmart.com/search?q=${encodeURIComponent(items[0] || 'plum tomatoes')}`,
  },
  {
    id: 'amazon-fresh-us',
    name: 'Amazon Fresh',
    hubIds: ['us'],
    deliveryEta: '2-hr Prime delivery',
    integrationMode: 'Retailer Deep-Link',
    retailersLabel: 'Amazon Fresh & Whole Foods Market',
    affiliateProgram: 'Amazon Associates Fresh',
    buildSearchUrl: (items) =>
      `https://www.amazon.com/s?i=amazonfresh&k=${encodeURIComponent(items[0] || 'roma tomatoes')}`,
  },
  {
    id: 'instacart-ca',
    name: 'Instacart Canada',
    hubIds: ['ca'],
    deliveryEta: 'As fast as 1 hr',
    integrationMode: 'Instacart IDP API',
    retailersLabel: 'Loblaws, Metro, Costco, Real Canadian Superstore & T&T',
    affiliateProgram: 'Instacart Canada Impact Affiliate',
    buildSearchUrl: (items) =>
      `https://www.instacart.ca/store/s?k=${encodeURIComponent(items.slice(0, 4).join(' '))}`,
  },
  {
    id: 'woolworths-au',
    name: 'Woolworths Online',
    hubIds: ['au'],
    deliveryEta: 'Same-day Sydney, Melbourne, Brisbane & Perth',
    integrationMode: 'Multi-Retailer API',
    retailersLabel: 'Woolworths Supermarkets & Metro60',
    affiliateProgram: 'Woolworths Partner Affiliate',
    buildSearchUrl: (items) =>
      `https://www.woolworths.com.au/shop/search/products?searchTerm=${encodeURIComponent(items[0] || 'roma tomatoes')}`,
  },
  {
    id: 'coles-au',
    name: 'Coles Online',
    hubIds: ['au'],
    deliveryEta: 'Same-day & Rapid 60 min',
    integrationMode: 'Multi-Retailer API',
    retailersLabel: 'Coles Supermarkets Australia',
    affiliateProgram: 'Coles Online Partner',
    buildSearchUrl: (items) =>
      `https://www.coles.com.au/search/products?q=${encodeURIComponent(items[0] || 'roma tomatoes')}`,
  },
  {
    id: 'ocado-uk',
    name: 'Ocado',
    hubIds: ['uk'],
    deliveryEta: 'Next-day & Zoom 60 min London',
    integrationMode: 'Multi-Retailer API',
    retailersLabel: 'Ocado & M&S Food UK',
    affiliateProgram: 'Ocado UK Affiliate',
    buildSearchUrl: (items) =>
      `https://www.ocado.com/search?entry=${encodeURIComponent(items[0] || 'plum tomatoes')}`,
  },
  {
    id: 'tesco-uk',
    name: 'Tesco Whoosh',
    hubIds: ['uk'],
    deliveryEta: 'Under 60 min UK metro',
    integrationMode: 'Multi-Retailer API',
    retailersLabel: 'Tesco UK Superstores',
    affiliateProgram: 'Tesco Partner Network',
    buildSearchUrl: (items) =>
      `https://www.tesco.com/groceries/en-GB/search?query=${encodeURIComponent(items[0] || 'plum tomatoes')}`,
  },
  {
    id: 'rewe-eu',
    name: 'REWE Lieferdienst',
    hubIds: ['eu'],
    deliveryEta: 'Same-day Berlin & German metro',
    integrationMode: 'Multi-Retailer API',
    retailersLabel: 'REWE & Picnic EU Corridors',
    affiliateProgram: 'EU Grocery Partner',
    buildSearchUrl: (items) =>
      `https://shop.rewe.de/productList?search=${encodeURIComponent(items[0] || 'tomaten')}`,
  },
  {
    id: 'hubtel-gh',
    name: 'Hubtel Express Market',
    hubIds: ['gh'],
    deliveryEta: '45 min Accra & Kumasi delivery',
    integrationMode: 'Retailer Deep-Link',
    retailersLabel: 'Makola Fresh, Shoprite & Accra Local Markets',
    affiliateProgram: 'Va Dunu Origin Network',
    buildSearchUrl: (items) =>
      `https://hubtel.com/?q=${encodeURIComponent(items[0] || 'tomatoes')}`,
  },
];

export function getProvidersForHub(hubId: GlobalHubId): GroceryProvider[] {
  const matched = GROCERY_PROVIDERS.filter((p) => p.hubIds.includes(hubId));
  return matched.length > 0 ? matched : GROCERY_PROVIDERS.slice(0, 2);
}

// Map units cleanly to official Instacart Developer Platform unit enums
export function toInstacartUnit(rawUnit: string): string {
  const u = rawUnit.trim().toLowerCase();
  const map: Record<string, string> = {
    cup: 'cup',
    cups: 'cup',
    tbsp: 'tablespoon',
    tablespoon: 'tablespoon',
    tablespoons: 'tablespoon',
    tsp: 'teaspoon',
    teaspoon: 'teaspoon',
    teaspoons: 'teaspoon',
    lb: 'pound',
    lbs: 'pound',
    pound: 'pound',
    pounds: 'pound',
    oz: 'ounce',
    ounce: 'ounce',
    ounces: 'ounce',
    g: 'gram',
    gram: 'gram',
    grams: 'gram',
    kg: 'kilogram',
    ml: 'milliliter',
    l: 'liter',
    clove: 'clove',
    cloves: 'clove',
    can: 'can',
    cans: 'can',
    tin: 'can',
    bag: 'bag',
    bottle: 'bottle',
    jar: 'jar',
    box: 'box',
    carton: 'carton',
    pack: 'package',
    package: 'package',
    bunch: 'bunch',
    bunches: 'bunch',
    head: 'head',
    stalk: 'stalk',
    stalks: 'stalk',
    sprig: 'sprig',
    sprigs: 'sprig',
  };
  return map[u] || 'each';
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
    pattern: /\b(prekese|hwentia|dawadawa|grains\s+of\s+paradise|famwisa|calabash\s+nutmeg|pepe|house\s+seasoning\s+base)\b/i,
    productId: 'PANTRY-SPICEVAULT',
    reason: 'Core West African aromatics missing from mainstream aisles.',
  },
  {
    pattern: /\b(sobolo|hibiscus|bissap)\b/i,
    productId: 'PANTRY-SOBOLO',
    reason: 'Botanical ruby Sobolo concentrate that dilutes 1:1 instantly over ice.',
  },
  {
    pattern: /\b(stew\s+base|abomu|tomato\s+stew)\b/i,
    productId: 'PANTRY-STEW',
    reason: 'Slow-reduced Ghanaian tomato stew base saves 2+ hours of stovetop reduction.',
  },
  {
    pattern: /\b(waakye|sorghum\s+lea|gari)\b/i,
    productId: 'KIT-WAAKYE',
    reason: 'Includes sun-dried Ghanaian sorghum waakye leaves, toasted gari, and black shito.',
  },
  {
    pattern: /\b(banku|akple|corn\s+dough|cassava\s+dough|kenkey|kokonte)\b/i,
    productId: 'KIT-BANKU',
    reason: 'Pre-balanced 2:1 fermented corn-cassava flour saves 3 days of fermentation.',
  },
  {
    pattern: /\b(palm\s+fruit|palm\s+nut|fufu|abekwan|abenkwan)\b/i,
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
    const matchedRule = SPECIALTY_KEYWORD_TO_PRODUCT.find((r) => r.pattern.test(item.name));
    const isHouseBase = VA_DUNU_HOUSE_BASE_PATTERN.test(item.name);
    const isSpecialty =
      isHouseBase ||
      (item.marketSection === 'African & International Grocer' &&
        Boolean(
          matchedRule ||
            /yam|dried\s+shrimp|smoked\s+herring|momoni|koobi|egusi|agushie|kontomire|garden\s+egg/i.test(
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
