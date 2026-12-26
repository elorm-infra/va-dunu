import type { CartItem, GroceryListLine, KitFreshAddition, MarketSection, ShoppingItem } from '../types/cookbook';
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
  windowMs?: number;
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

function formatClearedAnnouncement(count: number, windowMs: number): string {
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
  const windowMs = options.windowMs ?? FRESH_LIST_UNDO_WINDOW_MS;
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
    timer = setTimer(() => {
      timer = null;
      finalize();
    }, Math.max(0, windowMs));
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
    `VA DUNU FRESH MARKET LIST (${hubName})`,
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
    marketSection: 'Produce',
    sourceLabel,
    quantityNeedsReview: manual,
    displayAmount: manual ? manualLabel : /plantain/i.test(unit)
      ? `${quantity} ${quantity === 1 ? 'plantain' : 'plantains'}`
      : formatScaledAmount(quantity, unit, 1),
  });
}
