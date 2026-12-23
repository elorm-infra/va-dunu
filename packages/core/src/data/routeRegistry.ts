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
