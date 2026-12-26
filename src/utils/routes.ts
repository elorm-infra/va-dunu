import { RECIPE_SUMMARY_BY_ID } from '../data/recipeSummaries';
import {
  CERTIFIED_PARTNER_IDS,
  DINNER_PRESET_IDS,
  isMealKitProductId,
} from '@va-dunu/core';
import { TOMATO_BASE_JUMP, tomatoBaseWay } from '../data/tomatoBaseWays';

export const shopTabs = ['kits', 'bundle', 'pantry'] as const;
const LEGACY_STUDIO_TABS = ['bookings', 'wholesale', 'kits', 'kitchens', 'tiers'] as const;
export type RouteShopTab = (typeof shopTabs)[number];

export type WebRoute =
  | { section: 'home' | 'atlas' | 'pantry' }
  | { section: 'recipe'; recipeId: string; focusStep?: typeof TOMATO_BASE_JUMP }
  | { section: 'kit'; kitId: string }
  | { section: 'shop'; tab: RouteShopTab }
  | { section: 'dinner'; presetId?: string }
  | { section: 'partners'; mode: 'host'; chefId?: string }
  | { section: 'partners'; mode: 'studio' }
  | { section: 'not-found' };

function isOneOf<const T extends string>(values: readonly T[], input: string): input is T {
  return (values as readonly string[]).includes(input);
}

const notFound: WebRoute = { section: 'not-found' };

/** Decode only a segment at a time. Decoded delimiters never become path separators. */
export function parseHashRoute(hash: string): WebRoute {
  if (hash === '' || hash === '#' || hash === '#/') return { section: 'home' };
  if (!hash.startsWith('#')) return notFound;
  const raw = hash.slice(hash.startsWith('#/') ? 2 : 1).split('/');
  if (raw.length > 3) return notFound;

  let parts: string[];
  try {
    parts = raw.map((segment) => decodeURIComponent(segment));
  } catch {
    return notFound;
  }
  if (parts.some((segment) => !/^[A-Za-z0-9-]+$/.test(segment))) return notFound;
  const [view, id, selection] = parts;

  switch (view) {
    case 'home':
    case 'atlas':
    case 'pantry':
      return parts.length === 1 ? { section: view } : notFound;
    case 'recipe':
      if (!Object.hasOwn(RECIPE_SUMMARY_BY_ID, id)) return notFound;
      if (parts.length === 2) return { section: 'recipe', recipeId: id };
      return selection === TOMATO_BASE_JUMP && tomatoBaseWay(id)
        ? { section: 'recipe', recipeId: id, focusStep: TOMATO_BASE_JUMP } : notFound;
    case 'kit':
      return parts.length === 2 && isMealKitProductId(id)
        ? { section: 'kit', kitId: id } : notFound;
    case 'shop':
      if (parts.length === 1) return { section: 'shop', tab: 'kits' };
      if (parts.length !== 2) return notFound;
      if (isOneOf(shopTabs, id)) return { section: 'shop', tab: id };
      return notFound;
    case 'dinner':
      if (parts.length === 1) return { section: 'dinner' };
      return parts.length === 2 && DINNER_PRESET_IDS.includes(id)
        ? { section: 'dinner', presetId: id } : notFound;
    case 'partners':
      if (parts.length === 1) return { section: 'partners', mode: 'host' };
      if (id === 'studio') {
        if (parts.length === 2) return { section: 'partners', mode: 'studio' };
        return isOneOf(LEGACY_STUDIO_TABS, selection)
          ? { section: 'partners', mode: 'studio' } : notFound;
      }
      return id === 'chef' && parts.length === 3 && CERTIFIED_PARTNER_IDS.includes(selection)
        ? { section: 'partners', mode: 'host', chefId: selection } : notFound;
    default:
      return notFound;
  }
}

export function canonicalHash(hash: string, route: WebRoute): string | null {
  if (route.section === 'partners' && route.mode === 'studio' && hash !== '#/partners/studio') {
    return '#/partners/studio';
  }
  return null;
}

export function webAppRoot(pathname: string, baseUrl: string): string {
  if (baseUrl.startsWith('/')) return baseUrl.endsWith('/') ? baseUrl : baseUrl + '/';
  // The relative-base build is hosted at /va-dunu/ on GitHub Pages, or / locally.
  return pathname === '/va-dunu' || pathname.startsWith('/va-dunu/') ? '/va-dunu/' : '/';
}

export function parseWebRoute(pathname: string, hash: string, baseUrl: string): WebRoute {
  const root = webAppRoot(pathname, baseUrl);
  return (pathname === root || pathname === root.slice(0, -1) || pathname === root + 'index.html')
    ? parseHashRoute(hash) : notFound;
}
