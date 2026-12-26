import { HUB_BY_ID } from '../data/hubs.ts';
import { readThemePreference, type ThemePreference } from '../design/tokens.ts';
import type {
  CartItem,
  CookLogEntry,
  GlobalHubId,
  GroceryListLine,
  MarketSection,
  ShoppingItem,
} from '../types/cookbook.ts';

const VALID_CART_CATEGORIES = new Set<CartItem['category']>([
  'Meal Kits',
  'Pantry Bases',
  'Cookware',
  'Event Fulfillment',
  'Wholesale Supply',
  'Freshness Kits',
  'Commissary Kitchen',
]);

const VALID_MARKET_SECTIONS = new Set<MarketSection>([
  'African & International Grocer',
  'Produce',
  'Butcher & Fishmonger',
  'Supermarket Pantry',
]);

const VALID_COOK_VERDICTS = new Set<CookLogEntry['verdict']>([
  'Retest',
  'Saved',
  'House Favorite',
]);

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function readHubId(raw: unknown): GlobalHubId {
  if (typeof raw === 'string' && Object.hasOwn(HUB_BY_ID, raw)) {
    return raw as GlobalHubId;
  }
  return 'us';
}

export function readTheme(raw: unknown): ThemePreference {
  return readThemePreference(raw);
}

export function readTimerVoiceCues(raw: unknown): boolean {
  return typeof raw === 'boolean' ? raw : true;
}

export function readCartItems(raw: unknown): CartItem[] {
  if (!Array.isArray(raw)) return [];
  const valid: CartItem[] = [];
  for (const entry of raw) {
    if (!isPlainObject(entry)) continue;
    const { id, productId, name, category, variantLabel, unitPriceUsd, price, quantity, image } = entry;
    const resolvedPrice = unitPriceUsd !== undefined ? unitPriceUsd : price;
    if (
      !isNonEmptyString(id) ||
      !isNonEmptyString(productId) ||
      !isNonEmptyString(name) ||
      typeof category !== 'string' ||
      !VALID_CART_CATEGORIES.has(category as CartItem['category']) ||
      (variantLabel !== undefined && typeof variantLabel !== 'string') ||
      !isFiniteNumber(resolvedPrice) ||
      resolvedPrice < 0 ||
      !isFiniteNumber(quantity) ||
      quantity <= 0
    ) {
      continue;
    }
    const item: CartItem = {
      id,
      productId,
      name,
      category: category as CartItem['category'],
      variantLabel: typeof variantLabel === 'string' ? variantLabel : '',
      unitPriceUsd: resolvedPrice,
      quantity,
    };
    if (typeof image === 'string') {
      item.image = image;
    }
    valid.push(item);
  }
  return valid;
}

function readGroceryListLine(raw: unknown): GroceryListLine | undefined {
  if (!isPlainObject(raw)) return undefined;
  const {
    name,
    quantity,
    unit,
    displayAmount,
    marketSection,
    sourceLabel,
    weightGrams,
    volumeMl,
    countAmount,
    countUnit,
    sourceRowKey,
    quantityNeedsReview,
  } = raw;
  if (
    !isNonEmptyString(name) ||
    !(quantity === null || isFiniteNumber(quantity)) ||
    typeof unit !== 'string' ||
    typeof displayAmount !== 'string' ||
    typeof marketSection !== 'string' ||
    !VALID_MARKET_SECTIONS.has(marketSection as MarketSection) ||
    typeof sourceLabel !== 'string'
  ) {
    return undefined;
  }
  const line: GroceryListLine = {
    name,
    quantity,
    unit,
    displayAmount,
    marketSection: marketSection as MarketSection,
    sourceLabel,
  };
  if (isFiniteNumber(weightGrams)) line.weightGrams = weightGrams;
  if (isFiniteNumber(volumeMl)) line.volumeMl = volumeMl;
  if (isFiniteNumber(countAmount)) line.countAmount = countAmount;
  if (typeof countUnit === 'string') line.countUnit = countUnit;
  if (typeof sourceRowKey === 'string') line.sourceRowKey = sourceRowKey;
  if (typeof quantityNeedsReview === 'boolean') line.quantityNeedsReview = quantityNeedsReview;
  return line;
}

export function readMarketItems(raw: unknown): ShoppingItem[] {
  if (!Array.isArray(raw)) return [];
  const valid: ShoppingItem[] = [];
  for (const entry of raw) {
    if (!isPlainObject(entry)) continue;
    const { id, name, amountLabel, marketSection, sourceLabel, checked, groceryLine } = entry;
    if (
      !isNonEmptyString(id) ||
      !isNonEmptyString(name) ||
      typeof amountLabel !== 'string' ||
      typeof checked !== 'boolean'
    ) {
      continue;
    }
    let resolvedSection: MarketSection = 'Supermarket Pantry';
    if (marketSection !== undefined) {
      if (typeof marketSection !== 'string' || !VALID_MARKET_SECTIONS.has(marketSection as MarketSection)) {
        continue;
      }
      resolvedSection = marketSection as MarketSection;
    }
    if (sourceLabel !== undefined && typeof sourceLabel !== 'string') {
      continue;
    }
    const item: ShoppingItem = {
      id,
      name,
      amountLabel,
      marketSection: resolvedSection,
      sourceLabel: typeof sourceLabel === 'string' ? sourceLabel : '',
      checked,
    };
    const parsedLine = readGroceryListLine(groceryLine);
    if (parsedLine) {
      item.groceryLine = parsedLine;
    }
    valid.push(item);
  }
  return valid;
}

export function readCookLogs(raw: unknown): Record<string, CookLogEntry> {
  if (!isPlainObject(raw)) return {};
  const valid: Record<string, CookLogEntry> = {};
  for (const [key, entry] of Object.entries(raw)) {
    if (!isNonEmptyString(key) || FORBIDDEN_KEYS.has(key) || !isPlainObject(entry)) continue;
    const { recipeId, date, cookModeUsed, guestsCookedFor, rating, notes, verdict, cooked, updatedAt } = entry;
    if (
      !isNonEmptyString(recipeId) ||
      typeof date !== 'string' ||
      (cookModeUsed !== 'scratch' && cookModeUsed !== 'kit') ||
      !isFiniteNumber(guestsCookedFor) ||
      guestsCookedFor <= 0 ||
      !isFiniteNumber(rating) ||
      rating < 1 ||
      rating > 5 ||
      typeof notes !== 'string' ||
      typeof verdict !== 'string' ||
      !VALID_COOK_VERDICTS.has(verdict as CookLogEntry['verdict'])
    ) {
      continue;
    }
    const parsedEntry: CookLogEntry = {
      recipeId,
      date,
      cookModeUsed,
      guestsCookedFor,
      rating,
      notes,
      verdict: verdict as CookLogEntry['verdict'],
    };
    if (typeof cooked === 'boolean') {
      parsedEntry.cooked = cooked;
    }
    if (typeof updatedAt === 'string' && updatedAt.trim().length > 0) {
      parsedEntry.updatedAt = updatedAt.trim();
    }
    valid[key] = parsedEntry;
  }
  return valid;
}

export function readPrepChecks(raw: unknown): Record<string, string[]> {
  if (!isPlainObject(raw)) return {};
  const valid: Record<string, string[]> = {};
  for (const [recipeId, list] of Object.entries(raw)) {
    if (!isNonEmptyString(recipeId) || FORBIDDEN_KEYS.has(recipeId) || !Array.isArray(list)) {
      continue;
    }
    const seen = new Set<string>();
    const items: string[] = [];
    for (const item of list) {
      if (!isNonEmptyString(item) || seen.has(item)) continue;
      seen.add(item);
      items.push(item);
      if (items.length >= 100) break;
    }
    if (items.length > 0) {
      valid[recipeId] = items;
    }
  }
  return valid;
}
