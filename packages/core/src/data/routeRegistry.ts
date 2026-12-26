/**
 * Lightweight route ID registries so route parsing and shell navigation do not
 * pull full commerce, partner, or dinner orchestrator data modules into the entry chunk.
 */

export interface MealKitRouteMeta {
  readonly name: string;
  readonly linkedRecipeIds: readonly string[];
}

export const MEAL_KIT_ROUTE_META: Readonly<Record<string, MealKitRouteMeta>> = {
  'KIT-JOLLOF': {
    name: 'Party Jollof Box Kit',
    linkedRecipeIds: ['VD-009', 'VD-003'],
  },
  'KIT-WAAKYE': {
    name: 'Complete Waakye Feast Kit',
    linkedRecipeIds: ['VD-010', 'VD-001'],
  },
  'KIT-CHICHINGA': {
    name: 'Chichinga Live-Fire & Kelewele Kit',
    linkedRecipeIds: ['VD-031', 'VD-029', 'VD-035'],
  },
  'KIT-REDRED': {
    name: 'Red Red (Gob3) & Plantain Night Kit',
    linkedRecipeIds: ['VD-012'],
  },
  'KIT-BANKU': {
    name: 'Banku & Coastal Grill Kit',
    linkedRecipeIds: ['VD-015', 'VD-032', 'VD-004'],
  },
  'KIT-SOUPS': {
    name: 'Sunday Soup & Fufu Double-Pot Kit',
    linkedRecipeIds: ['VD-025', 'VD-024', 'VD-018', 'VD-019'],
  },
};

export function isMealKitProductId(id: string): boolean {
  return Object.hasOwn(MEAL_KIT_ROUTE_META, id);
}

export const DINNER_PRESET_IDS: readonly string[] = [
  'friday-jollof-fire',
  'coastal-banku-night',
  'sunday-palm-fufu',
  'weeknight-gob3',
];

export const CERTIFIED_PARTNER_IDS: readonly string[] = [
  'PTN-US-01',
  'PTN-US-02',
  'PTN-US-03',
  'PTN-UK-01',
  'PTN-UK-02',
  'PTN-AU-01',
  'PTN-AU-02',
  'PTN-CA-01',
  'PTN-EU-01',
  'PTN-GH-01',
];

export type PrimaryNavKey = 'home' | 'dinner' | 'shop' | 'partners' | 'atlas' | 'pantry';

export type MobileNavSlotKey = 'home' | 'dinner' | 'explore' | 'shop' | 'partners';

export type ExpoPrimaryTabName = 'index' | 'clock' | 'explore' | 'forge' | 'partners';

export interface PrimaryNavItem {
  readonly key: PrimaryNavKey;
  readonly label: string;
  readonly webHash: `#/${PrimaryNavKey}`;
  readonly mobileTabName?: Exclude<ExpoPrimaryTabName, 'explore'>;
  readonly mobilePath: '/' | '/clock' | '/forge' | '/partners' | '/atlas' | '/pantry';
  readonly exploreGroup: boolean;
  readonly exploreSummary?: string;
}

export const EXPLORE_NAV_LABEL = 'Explore' as const;

export const PRIMARY_NAV_ITEMS: readonly PrimaryNavItem[] = [
  {
    key: 'home',
    label: 'Cook',
    webHash: '#/home',
    mobileTabName: 'index',
    mobilePath: '/',
    exploreGroup: false,
  },
  {
    key: 'dinner',
    label: 'Dinner clock',
    webHash: '#/dinner',
    mobileTabName: 'clock',
    mobilePath: '/clock',
    exploreGroup: false,
  },
  {
    key: 'shop',
    label: 'Shop',
    webHash: '#/shop',
    mobileTabName: 'forge',
    mobilePath: '/forge',
    exploreGroup: false,
  },
  {
    key: 'partners',
    label: 'Host & chefs',
    webHash: '#/partners',
    mobileTabName: 'partners',
    mobilePath: '/partners',
    exploreGroup: false,
  },
  {
    key: 'atlas',
    label: 'Atlas',
    webHash: '#/atlas',
    mobilePath: '/atlas',
    exploreGroup: true,
    exploreSummary: 'Places, food stories and voices',
  },
  {
    key: 'pantry',
    label: 'Pantry',
    webHash: '#/pantry',
    mobilePath: '/pantry',
    exploreGroup: true,
    exploreSummary: 'Ingredients, substitutions and skills',
  },
] as const;

export const PRIMARY_NAV_BY_KEY: Readonly<Record<PrimaryNavKey, PrimaryNavItem>> = {
  home: PRIMARY_NAV_ITEMS[0],
  dinner: PRIMARY_NAV_ITEMS[1],
  shop: PRIMARY_NAV_ITEMS[2],
  partners: PRIMARY_NAV_ITEMS[3],
  atlas: PRIMARY_NAV_ITEMS[4],
  pantry: PRIMARY_NAV_ITEMS[5],
};

export const EXPLORE_NAV_ITEMS: readonly PrimaryNavItem[] = PRIMARY_NAV_ITEMS.filter(
  (item) => item.exploreGroup
);

export interface MobileNavSlot {
  readonly key: MobileNavSlotKey;
  readonly label: string;
  readonly mobileTabName: ExpoPrimaryTabName;
  readonly webHash?: `#/${PrimaryNavKey}`;
}

export const MOBILE_NAV_SLOTS: readonly MobileNavSlot[] = [
  {
    key: 'home',
    label: PRIMARY_NAV_BY_KEY.home.label,
    mobileTabName: 'index',
    webHash: PRIMARY_NAV_BY_KEY.home.webHash,
  },
  {
    key: 'dinner',
    label: PRIMARY_NAV_BY_KEY.dinner.label,
    mobileTabName: 'clock',
    webHash: PRIMARY_NAV_BY_KEY.dinner.webHash,
  },
  {
    key: 'explore',
    label: EXPLORE_NAV_LABEL,
    mobileTabName: 'explore',
  },
  {
    key: 'shop',
    label: PRIMARY_NAV_BY_KEY.shop.label,
    mobileTabName: 'forge',
    webHash: PRIMARY_NAV_BY_KEY.shop.webHash,
  },
  {
    key: 'partners',
    label: PRIMARY_NAV_BY_KEY.partners.label,
    mobileTabName: 'partners',
    webHash: PRIMARY_NAV_BY_KEY.partners.webHash,
  },
] as const;
