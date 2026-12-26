import type { StoreProduct } from '../types/cookbook';

export type MealKitFilterId = 'all' | 'plant' | 'fast' | 'fire' | 'double';

export interface MealKitFilterOption {
  readonly value: MealKitFilterId;
  readonly label: string;
}

export const MEAL_KIT_FILTERS: readonly MealKitFilterOption[] = [
  { value: 'all', label: 'All kits' },
  { value: 'plant', label: 'Plant-based' },
  { value: 'fast', label: '40 min or less (est.)' },
  { value: 'fire', label: 'Grill & fire' },
  { value: 'double', label: 'Sunday feast' },
];

export function matchesMealKitFilter(kit: StoreProduct, filter: MealKitFilterId): boolean {
  if (filter === 'plant') {
    return Boolean(kit.kitDetails?.dietaryTags.some((tag) => /vegan|plant-based/i.test(tag)));
  }
  if (filter === 'fast') {
    const match = kit.prepTimeLabel?.match(/^(\d+)\s*min\b/i);
    const estimatedMinutes = match ? Number(match[1]) : Number.NaN;
    return Number.isFinite(estimatedMinutes) && estimatedMinutes <= 40;
  }
  if (filter === 'fire') {
    return kit.id === 'KIT-CHICHINGA' || kit.id === 'KIT-BANKU';
  }
  if (filter === 'double') {
    return kit.id === 'KIT-SOUPS' || kit.id === 'KIT-WAAKYE';
  }
  return true;
}

export function filterMealKits(
  kits: readonly StoreProduct[],
  filter: MealKitFilterId,
): StoreProduct[] {
  return kits.filter((kit) => matchesMealKitFilter(kit, filter));
}
