import type { CartItem, GroceryListLine, KitFreshAddition, MarketSection, ShoppingItem } from '../types/cookbook';
import { SHOPPING_GLOSSARY } from '../data/shoppingGlossary';
import { formatScaledAmount } from './formatters';
import { STANDARD_VOLUME_TO_ML, WEIGHT_TO_GRAMS } from './units';

export const MARKET_SECTIONS: readonly MarketSection[] = [
  'African & International Grocer',
  'Produce',
  'Butcher & Fishmonger',
  'Supermarket Pantry',
] as const;

export const FRESH_LIST_UNDO_WINDOW_MS = 8000;

export interface FreshListUndoState {
  clearedSnapshot: ShoppingItem[] | null;
}

export interface FreshListUndoCallbacks {
  onClear?: () => void;
  onRestore?: (items: ShoppingItem[]) => void;
  onFinalize?: () => void;
  onAnnounce?: (message: string) => void;
}

export interface FreshListUndoControllerOptions extends FreshListUndoCallbacks {
  windowMs?: number | null;
  setTimer?: typeof setTimeout;
  clearTimer?: typeof clearTimeout;
}

export interface FreshListUndoController {
  getSnapshot(): FreshListUndoState;
  subscribe(listener: () => void): () => void;
  setCallbacks(callbacks: FreshListUndoCallbacks): void;
  clear(items: readonly ShoppingItem[]): boolean;
  undo(): boolean;
  finalize(): void;
  dispose(): void;
}

function formatIngredientCount(count: number): string {
  return `${count} ${count === 1 ? 'ingredient' : 'ingredients'}`;
}

function formatClearedAnnouncement(count: number, windowMs: number | null): string {
  if (windowMs === null) {
    return `Cleared ${formatIngredientCount(count)} from Fresh list. Undo available.`;
  }
  const seconds = Math.max(1, Math.round(windowMs / 1000));
  const unit = seconds === 1 ? 'second' : 'seconds';
  return `Cleared ${formatIngredientCount(count)} from Fresh list. Undo available for ${seconds} ${unit}.`;
}

function formatRestoredAnnouncement(count: number): string {
  return `Restored ${formatIngredientCount(count)} to Fresh list.`;
}

export function createFreshListUndoController(
  options: FreshListUndoControllerOptions = {},
): FreshListUndoController {
  const windowMs = options.windowMs === undefined ? FRESH_LIST_UNDO_WINDOW_MS : options.windowMs;
  const setTimer = options.setTimer ?? setTimeout;
  const clearTimer = options.clearTimer ?? clearTimeout;

  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let snapshot: FreshListUndoState = { clearedSnapshot: null };
  let callbacks: FreshListUndoCallbacks = {
    onClear: options.onClear,
    onRestore: options.onRestore,
    onFinalize: options.onFinalize,
    onAnnounce: options.onAnnounce,
  };

  function emit(clearedSnapshot: ShoppingItem[] | null) {
    if (snapshot.clearedSnapshot === clearedSnapshot) return;
    snapshot = { clearedSnapshot };
    for (const listener of listeners) listener();
  }

  function clearUndoTimer() {
    if (timer !== null) {
      clearTimer(timer);
      timer = null;
    }
  }

  function setCallbacks(next: FreshListUndoCallbacks) {
    callbacks = { ...callbacks, ...next };
  }

  function finalize() {
    clearUndoTimer();
    if (!snapshot.clearedSnapshot) return;
    emit(null);
    callbacks.onFinalize?.();
  }

  function clear(items: readonly ShoppingItem[]): boolean {
    if (items.length === 0) return false;
    clearUndoTimer();
    const nextSnapshot = [...items];
    emit(nextSnapshot);
    callbacks.onClear?.();
    callbacks.onAnnounce?.(formatClearedAnnouncement(nextSnapshot.length, windowMs));
    if (windowMs !== null) {
      timer = setTimer(() => {
        timer = null;
        finalize();
      }, Math.max(0, windowMs));
    }
    return true;
  }

  function undo(): boolean {
    const pending = snapshot.clearedSnapshot;
    if (!pending) return false;
    clearUndoTimer();
    emit(null);
    callbacks.onRestore?.(pending);
    callbacks.onAnnounce?.(formatRestoredAnnouncement(pending.length));
    return true;
  }

  function dispose() {
    clearUndoTimer();
    listeners.clear();
    if (!snapshot.clearedSnapshot) return;
    snapshot = { clearedSnapshot: null };
    callbacks.onFinalize?.();
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setCallbacks,
    clear,
    undo,
    finalize,
    dispose,
  };
}

export interface MarketSectionGroup {
  section: MarketSection;
  items: ShoppingItem[];
}

export function groupFreshListBySection(items: readonly ShoppingItem[]): MarketSectionGroup[] {
  return MARKET_SECTIONS
    .map((section) => ({
      section,
      items: items.filter((item) => item.marketSection === section),
    }))
    .filter((group) => group.items.length > 0);
}

export function formatFreshListText(items: readonly ShoppingItem[], hubName: string): string {
  const groups = groupFreshListBySection(items.filter((item) => !item.checked));
  return [
    SHOPPING_GLOSSARY.freshList.exportHeader(hubName),
    '',
    ...groups.flatMap(({ section, items: sectionItems }) => [
      section,
      ...sectionItems.map((item) => `[ ] ${item.amountLabel} ${item.name} (${item.sourceLabel})`),
      '',
    ]),
  ].join('\n');
}

export function calculateBagSubtotalUsd(items: readonly CartItem[]): number {
  return items.reduce((sum, item) => sum + item.unitPriceUsd * item.quantity, 0);
}

export function clampCartQuantity(quantity: number, delta = 0): number {
  const base = Number.isFinite(quantity) ? quantity : 1;
  const step = Number.isFinite(delta) ? delta : 0;
  return Math.max(1, Math.round(base + step));
}

export function updateCartItemQuantity(
  items: readonly CartItem[],
  id: string,
  delta: number,
): CartItem[] {
  return items.map((item) =>
    item.id === id ? { ...item, quantity: clampCartQuantity(item.quantity, delta) } : item
  );
}

type DraftItem = Omit<ShoppingItem, 'id' | 'checked'>;

const positive = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0;
const key = (value: string) => value.trim().toLowerCase().replace(/\s+/g, ' ');
const canonicalUnits: Record<string, readonly [string, number]> = {
  ...Object.fromEntries(
    Object.entries(WEIGHT_TO_GRAMS).map(([unit, factor]) => [unit, ['g', factor] as const]),
  ),
  ...Object.fromEntries(
    Object.entries(STANDARD_VOLUME_TO_ML).map(([unit, factor]) => [unit, ['ml', factor] as const]),
  ),
  each: ['each', 1],
  whole: ['each', 1],
  plantain: ['each', 1],
  plantains: ['each', 1],
};

export function normalizeGroceryListLine(line: GroceryListLine): GroceryListLine {
  const quantity = positive(line.quantity) ? line.quantity : null;
  const weightGrams = positive(line.weightGrams) ? line.weightGrams : undefined;
  const volumeMl = positive(line.volumeMl) ? line.volumeMl : undefined;
  const countAmount = positive(line.countAmount) ? line.countAmount : undefined;
  return {
    ...line, quantity, weightGrams, volumeMl, countAmount,
    quantityNeedsReview: Boolean(line.quantityNeedsReview ||
      !(weightGrams || volumeMl || countAmount || (quantity !== null && line.unit.trim()))),
  };
}

export function toFreshListItem(line: GroceryListLine): DraftItem {
  const groceryLine = normalizeGroceryListLine(line);
  return {
    name: line.name,
    amountLabel: line.displayAmount,
    marketSection: line.marketSection,
    sourceLabel: line.sourceLabel,
    groceryLine,
  };
}

function savedLine(item: DraftItem): GroceryListLine {
  if (item.groceryLine) return normalizeGroceryListLine(item.groceryLine);
  // Previously saved rows contain formatted notes, ranges or rounded estimates.
  // Keep them readable rather than interpreting any string as a single unit.
  return {
    name: item.name,
    quantity: null,
    unit: '',
    displayAmount: item.amountLabel,
    marketSection: item.marketSection,
    sourceLabel: item.sourceLabel,
    quantityNeedsReview: true,
  };
}

function signature(item: DraftItem): string {
  const l = savedLine(item);
  if (l.sourceRowKey) return JSON.stringify(['source-row', l.sourceRowKey]);
  return JSON.stringify([
    key(l.name), l.marketSection, key(l.sourceLabel), key(l.displayAmount),
    l.quantity, key(l.unit), l.weightGrams, l.volumeMl, l.countAmount,
    key(l.countUnit ?? ''), l.quantityNeedsReview ?? false,
  ]);
}

/** Existing web and native rows used opposite order for track and servings.
 * Read both without rewriting rows, their quantities, or their checked state. */
export function otherFreshListRecipeBatchSizes(
  items: readonly ShoppingItem[], recipeId: string, mode: 'scratch' | 'kit', servings: number,
): number[] {
  const sizes = new Set<number>();
  for (const item of items) {
    const key = item.groceryLine?.sourceRowKey;
    if (typeof key !== 'string') continue;
    const match = /^recipe:([^:]+):(?:(scratch|kit):([1-9]\d*)|([1-9]\d*):(scratch|kit)):(0|[1-9]\d*)$/.exec(key);
    if (!match || match[1] !== recipeId || (match[2] ?? match[5]) !== mode) continue;
    const size = Number(match[3] ?? match[4]);
    if (Number.isSafeInteger(size)) sizes.add(size);
  }
  return sizes.has(servings) ? [] : [...sizes].sort((a,b) => a-b);
}

export function appendFreshListItems(
  prev: readonly ShoppingItem[], incoming: readonly DraftItem[],
): ShoppingItem[] {
  const seen = new Set(prev.map(signature));
  const result = [...prev];
  for (const item of incoming) {
    const fingerprint = signature(item);
    if (seen.has(fingerprint)) continue;
    seen.add(fingerprint);
    result.push({ ...item, id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, checked: false });
  }
  return result;
}

/** Keep dimensions separate: grams plus cups is not safe to add without a density. */
function measure(line: GroceryListLine): readonly [string, number] | undefined {
  const amounts = [
    ['g', line.weightGrams],
    ['ml', line.volumeMl],
    [key(line.countUnit || 'each'), line.countAmount],
  ] as const;
  const active = amounts.filter(([, amount]) => positive(amount));
  if (active.length > 1) return undefined;
  if (active.length === 1) {
    const [unit, amount] = active[0];
    if (positive(amount)) return [canonicalUnits[unit]?.[0] ?? unit, amount];
  }
  if (!positive(line.quantity)) return undefined;
  const unit = key(line.unit);
  if (!unit || /[+/,]|\bor\b/.test(unit)) return undefined;
  const [kind, factor] = canonicalUnits[unit] ?? [unit, 1];
  return [kind, line.quantity * factor];
}

export function freshListToGroceryLines(items: readonly ShoppingItem[]): GroceryListLine[] {
  const result: GroceryListLine[] = [];
  const byMeasure = new Map<string, { index: number; amount: number; labels: Set<string> }>();
  for (const item of items) {
    if (item.checked) continue;
    const line = savedLine(item);
    const value = line.quantityNeedsReview ? undefined : measure(line);
    if (!value) {
      result.push(line);
      continue;
    }
    const [unit, amount] = value;
    const group = JSON.stringify([key(line.name), line.marketSection, unit]);
    const previous = byMeasure.get(group);
    if (!previous) {
      byMeasure.set(group, { index: result.length, amount, labels: new Set([line.sourceLabel]) });
      result.push(line);
      continue;
    }
    const first = result[previous.index];
    previous.amount += amount;
    previous.labels.add(line.sourceLabel);
    // Raw units such as 28-oz cans and packed cups still need the retail converter.
    const explicitCount = unit !== 'g' && unit !== 'ml' &&
      (positive(first.countAmount) || positive(line.countAmount) || unit === 'each');
    result[previous.index] = {
      ...first,
      quantity: previous.amount,
      unit,
      weightGrams: unit === 'g' ? previous.amount : undefined,
      volumeMl: unit === 'ml' ? previous.amount : undefined,
      countAmount: explicitCount ? previous.amount : undefined,
      countUnit: explicitCount ? unit : undefined,
      displayAmount: `${first.displayAmount} + ${line.displayAmount}`,
      sourceLabel: [...previous.labels].join(' + '),
    };
  }
  return result;
}

const AFRICAN_GROCER_RE =
  /\b(zomi|palm\s+oil|palm\s+fruit|shito|gari|prekese|hwentia|waakye\s+leaves?|koobi|momoni|agbelima|kontomire|kokonte|dawadawa|egusi|atti[eé]k[eé]|banku\s+mix|fufu\s+flour|garden\s+eggs?)\b/i;
const STOCK_OR_BROTH_RE = /\b(stock|broth)\b/i;
const BUTCHER_OR_FISHMONGER_RE =
  /\b(beef|sirloin|chicken|goat|lamb|pork|turkey|tilapia|snapper|mackerel|catfish|sea\s+bass|fish|shrimp|prawn|crab|oxtail)\b/i;
const SUPERMARKET_PANTRY_RE =
  /\b(oil|stock|broth|tequila|liqueur|water|peanuts?|eggs?|salt|rice|sugar|vinegar)\b/i;

export function inferMarketSection(name: string): MarketSection {
  if (AFRICAN_GROCER_RE.test(name)) return 'African & International Grocer';
  if (STOCK_OR_BROTH_RE.test(name)) return 'Supermarket Pantry';
  if (BUTCHER_OR_FISHMONGER_RE.test(name)) return 'Butcher & Fishmonger';
  if (SUPERMARKET_PANTRY_RE.test(name)) return 'Supermarket Pantry';
  return 'Produce';
}

const NUM_TOKEN = '\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d+(?:\\.\\d+)?';
const WEIGHT_UNIT_TOKEN = 'kg|kilograms?|g|grams?|lbs?|pounds?|oz|ounces?';
const VOLUME_UNIT_TOKEN = 'fl\\s+oz|cups?|tbsp|tablespoons?|tsp|teaspoons?|quarts?|qt|ml|milliliters?|l|liters?';

const LEADING_RANGE_RE = new RegExp(`^(?:${NUM_TOKEN})\\s*(?:-|–|\\bto\\b)\\s*(?:${NUM_TOKEN})\\b`, 'i');
const COMPOUND_VOLUME_RE = new RegExp(
  `^(${NUM_TOKEN})\\s+(${VOLUME_UNIT_TOKEN})\\s*\\+\\s*(${NUM_TOKEN})\\s+(${VOLUME_UNIT_TOKEN})\\s+(.+)$`,
  'i',
);
const COMPOUND_WEIGHT_RE = new RegExp(
  `^(${NUM_TOKEN})\\s+(lbs?|pounds?)\\s+(${NUM_TOKEN})\\s+(oz|ounces?)\\s+(.+)$`,
  'i',
);
const LEADING_MEASURE_RE = new RegExp(
  `^(${NUM_TOKEN})\\s+(${WEIGHT_UNIT_TOKEN}|${VOLUME_UNIT_TOKEN})\\s+(.+)$`,
  'i',
);
const LEADING_COUNT_RE = new RegExp(`^(${NUM_TOKEN})\\s+(.+)$`);

function parseMixedNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const mixed = trimmed.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) {
    const den = Number(mixed[3]);
    return den > 0 ? Number(mixed[1]) + Number(mixed[2]) / den : null;
  }
  const frac = trimmed.match(/^(\d+)\/(\d+)$/);
  if (frac) {
    const den = Number(frac[2]);
    return den > 0 ? Number(frac[1]) / den : null;
  }
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

function capitalizeLeading(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return trimmed;
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function isAmbiguousFreshItem(itemName: string): boolean {
  const trimmed = itemName.trim();
  if (!trimmed) return true;
  return /\bor\b|\bplus\b|\boptional\b/i.test(trimmed) || /[,&+/]/.test(trimmed);
}

export function recipeKitFreshGroceryLine(
  freshItem: string,
  sourceLabel: string,
  sourceRowKey?: string,
): GroceryListLine {
  const raw = freshItem.trim();
  const marketSection = inferMarketSection(raw);
  const manualLine = (): GroceryListLine =>
    normalizeGroceryListLine({
      name: raw,
      ...(sourceRowKey ? { sourceRowKey } : {}),
      quantity: null,
      unit: '',
      displayAmount: 'Use the amount shown in the recipe',
      marketSection,
      sourceLabel,
      quantityNeedsReview: true,
    });

  if (!raw || /^for\s+\d+\b/i.test(raw) || /\boptional\b/i.test(raw) || LEADING_RANGE_RE.test(raw)) {
    return manualLine();
  }

  const compoundVol = raw.match(COMPOUND_VOLUME_RE);
  if (compoundVol) {
    const v1 = parseMixedNumber(compoundVol[1]);
    const u1 = compoundVol[2].trim().toLowerCase().replace(/\s+/g, ' ');
    const v2 = parseMixedNumber(compoundVol[3]);
    const u2 = compoundVol[4].trim().toLowerCase().replace(/\s+/g, ' ');
    const rest = compoundVol[5].trim();
    if (
      positive(v1) &&
      positive(v2) &&
      u1 in STANDARD_VOLUME_TO_ML &&
      u2 in STANDARD_VOLUME_TO_ML &&
      !isAmbiguousFreshItem(rest)
    ) {
      const volumeMl = v1 * STANDARD_VOLUME_TO_ML[u1] + v2 * STANDARD_VOLUME_TO_ML[u2];
      return normalizeGroceryListLine({
        name: capitalizeLeading(rest),
        ...(sourceRowKey ? { sourceRowKey } : {}),
        quantity: volumeMl,
        unit: 'ml',
        volumeMl,
        displayAmount: `${compoundVol[1].trim()} ${compoundVol[2].trim()} + ${compoundVol[3].trim()} ${compoundVol[4].trim()}`,
        marketSection,
        sourceLabel,
        quantityNeedsReview: false,
      });
    }
    return manualLine();
  }

  const compoundWeight = raw.match(COMPOUND_WEIGHT_RE);
  if (compoundWeight) {
    const lbs = parseMixedNumber(compoundWeight[1]);
    const oz = parseMixedNumber(compoundWeight[3]);
    const rest = compoundWeight[5].trim();
    if (positive(lbs) && positive(oz) && !isAmbiguousFreshItem(rest)) {
      const weightGrams = lbs * WEIGHT_TO_GRAMS.lb + oz * WEIGHT_TO_GRAMS.oz;
      return normalizeGroceryListLine({
        name: capitalizeLeading(rest),
        ...(sourceRowKey ? { sourceRowKey } : {}),
        quantity: weightGrams,
        unit: 'g',
        weightGrams,
        displayAmount: `${compoundWeight[1].trim()} ${compoundWeight[2].trim()} ${compoundWeight[3].trim()} ${compoundWeight[4].trim()}`,
        marketSection,
        sourceLabel,
        quantityNeedsReview: false,
      });
    }
    return manualLine();
  }

  const measureMatch = raw.match(LEADING_MEASURE_RE);
  if (measureMatch) {
    const quantity = parseMixedNumber(measureMatch[1]);
    const unit = measureMatch[2].trim();
    const rest = measureMatch[3].trim();
    const unitNorm = unit.toLowerCase().replace(/\s+/g, ' ');
    if (positive(quantity) && !isAmbiguousFreshItem(rest)) {
      const weightGrams = unitNorm in WEIGHT_TO_GRAMS ? quantity * WEIGHT_TO_GRAMS[unitNorm] : undefined;
      const volumeMl = unitNorm in STANDARD_VOLUME_TO_ML ? quantity * STANDARD_VOLUME_TO_ML[unitNorm] : undefined;
      return normalizeGroceryListLine({
        name: capitalizeLeading(rest),
        ...(sourceRowKey ? { sourceRowKey } : {}),
        quantity,
        unit,
        weightGrams,
        volumeMl,
        displayAmount: `${measureMatch[1].trim()} ${unit}`,
        marketSection,
        sourceLabel,
        quantityNeedsReview: false,
      });
    }
    return manualLine();
  }

  const countMatch = raw.match(LEADING_COUNT_RE);
  if (countMatch) {
    const quantity = parseMixedNumber(countMatch[1]);
    const rest = countMatch[2].trim();
    if (positive(quantity) && !isAmbiguousFreshItem(rest)) {
      const wholeMatch = rest.match(/^whole\s+(.+)$/i);
      const isWhole = Boolean(wholeMatch);
      const itemName = wholeMatch ? wholeMatch[1].trim() : rest;
      const countUnit = isWhole ? 'whole' : 'each';
      return normalizeGroceryListLine({
        name: capitalizeLeading(itemName),
        ...(sourceRowKey ? { sourceRowKey } : {}),
        quantity,
        unit: countUnit,
        countAmount: quantity,
        countUnit,
        displayAmount: isWhole ? `${countMatch[1].trim()} whole` : countMatch[1].trim(),
        marketSection,
        sourceLabel,
        quantityNeedsReview: false,
      });
    }
  }

  return manualLine();
}

export function kitFreshGroceryLine(
  item: KitFreshAddition, multiplier: number, unitSystem: 'us' | 'metric', sourceLabel: string,
): GroceryListLine {
  const label = unitSystem === 'metric' ? item.amountMetric : item.amountUs;
  const scale = positive(multiplier) ? multiplier : 1;
  const manualLabel = scale === 1 ? label : `(${label}) × ${scale}`;
  // Only unambiguous authored amounts are machine-readable. Ranges, alternatives,
  // compound lines and lengths are handed to the cook unchanged for a decision.
  const match = label.trim().match(/^(\d+(?:\.\d+)?)\s+(g|kg|oz|lbs?|ml|l|tsp|tbsp|cups?|plantains?)$/i);
  const name = item.name.split(' (')[0];
  const quantity = match ? Number(match[1]) * scale : null;
  const unit = match?.[2] ?? '';
  const manual = !positive(quantity) || /\bor\b|,|&|\+/.test(name) || /\bplus\b/i.test(item.name);
  return normalizeGroceryListLine({
    name: item.name,
    quantity,
    unit,
    marketSection: inferMarketSection(item.name),
    sourceLabel,
    quantityNeedsReview: manual,
    displayAmount: manual ? manualLabel : /plantain/i.test(unit)
      ? `${quantity} ${quantity === 1 ? 'plantain' : 'plantains'}`
      : formatScaledAmount(quantity, unit, 1),
  });
}
