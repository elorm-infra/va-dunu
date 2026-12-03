import type { GlobalHubId, GroceryListLine } from '../types/cookbook';

export const INSTACART_SHOPPING_LIST_PATH = '/idp/v1/products/products_link';
const MAX_LINES = 100;
const SHOPPING_LIST_RETURN = 'https://theghanatable.com/';
const US_HUB: GlobalHubId = 'us';

const units = new Map([
  ['each', 'each'], ['whole', 'each'], ['plantain', 'each'], ['plantains', 'each'],
  ['g', 'gram'], ['gram', 'gram'], ['grams', 'gram'], ['kg', 'kilogram'], ['kilogram', 'kilogram'],
  ['oz', 'ounce'], ['ounce', 'ounce'], ['lb', 'pound'], ['lbs', 'pound'], ['pound', 'pound'],
  ['ml', 'milliliter'], ['milliliter', 'milliliter'], ['l', 'liter'], ['liter', 'liter'],
  ['cup', 'cup'], ['cups', 'cup'], ['tbsp', 'tablespoon'], ['tablespoon', 'tablespoon'],
  ['tsp', 'teaspoon'], ['teaspoon', 'teaspoon'], ['can', 'can'], ['cans', 'can'],
  ['bunch', 'bunch'], ['bunches', 'bunch'], ['head', 'head'], ['heads', 'head'],
  ['package', 'package'], ['packages', 'package'], ['packet', 'packet'],
]);

interface Measurement { quantity: number; unit: string }
export interface InstacartShoppingListPayload {
  title: 'Va Dunu shopping list';
  link_type: 'shopping_list';
  expires_in: 1;
  line_items: { name: string; line_item_measurements: [Measurement] }[];
  landing_page_configuration: { partner_linkback_url: string };
}

function positive(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 1_000_000;
}

function measurement(row: GroceryListLine): Measurement | undefined {
  if (row.quantityNeedsReview) return undefined;
  const particular = positive(row.countAmount) ? units.get(row.countUnit?.trim().toLowerCase() ?? '') : undefined;
  if (particular && positive(row.countAmount)) return { quantity: row.countAmount, unit: particular };
  if (positive(row.weightGrams)) return { quantity: row.weightGrams, unit: 'gram' };
  if (positive(row.volumeMl)) return { quantity: row.volumeMl, unit: 'milliliter' };
  const unit = units.get(row.unit.trim().toLowerCase());
  if (unit && positive(row.quantity)) return { quantity: row.quantity, unit };
  return undefined;
}

export type ManualGroceryLine = {
  row: GroceryListLine;
  reason: 'specialty' | 'onsite_water' | 'quantity_review' | 'unsupported' | 'limit';
};

export function prepareInstacartShoppingList(rows: readonly GroceryListLine[], hubId: GlobalHubId) {
  const items: InstacartShoppingListPayload['line_items'] = [];
  const manualLines: ManualGroceryLine[] = [];
  for (const row of rows) {
    const name = row.name.trim();
    const measure = measurement(row);
    const reason = hubId !== US_HUB ? 'unsupported'
      : row.marketSection === 'African & International Grocer' ? 'specialty'
      : /^(?:(?:cold|warm|hot|boiling|tap|filtered) )*water$/i.test(name) ? 'onsite_water'
      : !measure || !name || name.length > 128 || /[\p{Cc}\p{Cf}]/u.test(name) ? 'quantity_review'
      : items.length >= MAX_LINES ? 'limit' : null;
    if (reason) manualLines.push({ row, reason });
    else if (measure) items.push({ name, line_item_measurements: [measure] });
  }
  const payload: InstacartShoppingListPayload | null = items.length ? {
    title: 'Va Dunu shopping list',
    link_type: 'shopping_list',
    expires_in: 1,
    line_items: items,
    landing_page_configuration: { partner_linkback_url: SHOPPING_LIST_RETURN },
  } : null;
  return { payload, manualLines };
}

export type InstacartListResult =
  | { state: 'disabled' | 'store_unavailable' | 'manual_only' | 'provider_unavailable'; manualLines: readonly GroceryListLine[] }
  | { state: 'shopping_list_ready'; shoppingListUrl: string; manualLines: readonly GroceryListLine[] };

function shoppingListUrl(result: unknown): string | null {
  if (!result || typeof result !== 'object' || !('products_link_url' in result) ||
      typeof result.products_link_url !== 'string' || result.products_link_url.length > 2048) return null;
  try {
    const url = new URL(result.products_link_url);
    if (url.origin !== 'https://www.instacart.com' || url.username || url.password || url.hash ||
        !/^\/store\/shopping_lists\/[0-9]+\/?$/.test(url.pathname)) return null;
    const attribution = new Set([
      'aff_id', 'offer_id', 'affiliate_platform', 'utm_campaign', 'utm_medium',
      'utm_source', 'utm_term', 'utm_content',
    ]);
    for (const key of url.searchParams.keys()) {
      if (!attribution.has(key) || url.searchParams.getAll(key).length !== 1) return null;
    }
    return url.href;
  } catch {
    return null;
  }
}

interface ShoppingListTransport {
  createShoppingList: (path: typeof INSTACART_SHOPPING_LIST_PATH, payload: InstacartShoppingListPayload) => Promise<unknown>;
}

/** No default network, credential, enrollment or fallback URL. Transport is injected for qualification. */
export async function qualifyInstacartShoppingList(
  rows: readonly GroceryListLine[],
  hubId: GlobalHubId,
  options: { transport?: ShoppingListTransport; storeAvailable?: boolean } = {},
): Promise<InstacartListResult> {
  if (!options.transport) return { state: 'disabled', manualLines: rows };
  if (hubId !== US_HUB || options.storeAvailable === false) return { state: 'store_unavailable', manualLines: rows };
  const { payload, manualLines } = prepareInstacartShoppingList(rows, hubId);
  if (!payload) return { state: 'manual_only', manualLines: rows };
  try {
    const result = await options.transport.createShoppingList(INSTACART_SHOPPING_LIST_PATH, payload);
    const url = shoppingListUrl(result);
    if (url) return { state: 'shopping_list_ready', shoppingListUrl: url, manualLines: manualLines.map(({ row }) => row) };
  } catch { /* No raw provider errors or requests exposed; leave the list usable. */ }
  return { state: 'provider_unavailable', manualLines: rows };
}
