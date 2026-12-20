import type { GlobalHub } from '../types/cookbook';

export type NavigationPillarId = 'cook' | 'dinner' | 'shop' | 'explore';
export type ExploreDestinationId = 'atlas' | 'pantry' | 'partners';

export interface NavigationPillar {
  id: NavigationPillarId;
  label: string;
  webSection: 'home' | 'dinner' | 'shop' | 'explore';
  mobileTab: 'index' | 'clock' | 'forge' | 'explore';
}

export interface ExploreDestination {
  id: ExploreDestinationId;
  label: string;
  detail: string;
  webSection: 'atlas' | 'pantry' | 'partners';
  mobileRoute: '/atlas' | '/pantry' | '/partners';
  preview: boolean;
  previewLabel?: string;
}

/**
 * Single canonical four-pillar navigation registry shared by desktop web,
 * mobile web, web footer, and native mobile.
 */
export const NAVIGATION_PILLARS: readonly NavigationPillar[] = [
  { id: 'cook', label: 'Cook', webSection: 'home', mobileTab: 'index' },
  { id: 'dinner', label: 'Dinner clock', webSection: 'dinner', mobileTab: 'clock' },
  { id: 'shop', label: 'Shop', webSection: 'shop', mobileTab: 'forge' },
  { id: 'explore', label: 'Explore', webSection: 'explore', mobileTab: 'explore' },
] as const;

export const NAVIGATION_PILLAR_BY_ID: Record<NavigationPillarId, NavigationPillar> = {
  cook: NAVIGATION_PILLARS[0],
  dinner: NAVIGATION_PILLARS[1],
  shop: NAVIGATION_PILLARS[2],
  explore: NAVIGATION_PILLARS[3],
};

/**
 * Canonical Explore hub destinations shared across desktop web, mobile web,
 * web footer, and native mobile.
 */
export const EXPLORE_DESTINATIONS: readonly ExploreDestination[] = [
  {
    id: 'atlas',
    label: 'Ghana Atlas',
    detail: 'Places, food stories and voices',
    webSection: 'atlas',
    mobileRoute: '/atlas',
    preview: false,
  },
  {
    id: 'pantry',
    label: 'Pantry & techniques',
    detail: 'Ingredients, substitutions and skills',
    webSection: 'pantry',
    mobileRoute: '/pantry',
    preview: false,
  },
  {
    id: 'partners',
    label: 'Host & chefs',
    detail: 'Example menus, cooks and Chef Studio',
    webSection: 'partners',
    mobileRoute: '/partners',
    preview: true,
    previewLabel: 'Preview',
  },
] as const;

export function formatHubPillLabel(hub: Pick<GlobalHub, 'id' | 'currencyCode'>): string {
  return `${hub.id.toUpperCase()} · ${hub.currencyCode}`;
}

export function formatHubUnitLabel(defaultUnit: GlobalHub['defaultUnit']): string {
  return defaultUnit === 'us' ? 'US units' : 'Metric';
}

export function formatHubMetaLabel(hub: Pick<GlobalHub, 'currencyCode' | 'defaultUnit'>): string {
  return `${hub.currencyCode} · ${formatHubUnitLabel(hub.defaultUnit)}`;
}

export function resolveWebPillar(section?: string): NavigationPillarId | undefined {
  switch (section) {
    case 'home':
    case 'recipe':
      return 'cook';
    case 'dinner':
      return 'dinner';
    case 'shop':
    case 'kit':
      return 'shop';
    case 'atlas':
    case 'pantry':
    case 'partners':
      return 'explore';
    default:
      return undefined;
  }
}
