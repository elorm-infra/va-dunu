export type NavOriginSection =
  | 'home'
  | 'pantry'
  | 'atlas'
  | 'partners'
  | 'studio'
  | 'dinner'
  | 'shop'
  | 'recipe'
  | 'kit';

export type RouteNavMeta = {
  depth: number;
  fromSection?: NavOriginSection;
};

export const NAV_STATE_KEY = 'vaDunuNav';

const VALID_NAV_ORIGINS: ReadonlySet<string> = new Set<NavOriginSection>([
  'home',
  'pantry',
  'atlas',
  'partners',
  'studio',
  'dinner',
  'shop',
  'recipe',
  'kit',
]);

export function readRouteNavMeta(state: unknown = typeof window !== 'undefined' ? window.history.state : null): RouteNavMeta | null {
  if (!state || typeof state !== 'object') return null;
  const raw = (state as Record<string, unknown>)[NAV_STATE_KEY];
  if (!raw || typeof raw !== 'object') return null;
  const { depth, fromSection } = raw as Partial<RouteNavMeta>;
  if (typeof depth !== 'number' || !Number.isInteger(depth) || depth < 0) return null;
  if (fromSection !== undefined && (typeof fromSection !== 'string' || !VALID_NAV_ORIGINS.has(fromSection))) {
    return { depth };
  }
  return fromSection ? { depth, fromSection } : { depth };
}

export function backLabelForOrigin(
  origin: NavOriginSection | undefined,
  fallback: 'recipe' | 'kit',
): string {
  switch (origin) {
    case 'pantry':
      return 'Back to Pantry';
    case 'atlas':
      return 'Back to Atlas';
    case 'partners':
      return 'Back to Hosting';
    case 'studio':
      return 'Back to Chef Studio';
    case 'dinner':
      return 'Back to Dinner Clock';
    case 'shop':
      return fallback === 'kit' ? 'Back to Meal Kits' : 'Back to Shop';
    case 'home':
      return 'Back to recipes';
    case 'recipe':
      return 'Back to recipe';
    case 'kit':
      return 'Back to meal kit';
    default:
      return fallback === 'kit' ? 'Back to Meal Kits' : 'Back to recipes';
  }
}

export function currentUrl(): string {
  return window.location.pathname + window.location.search + window.location.hash;
}

export function writeHistoryStateKey(key: string, value: unknown): boolean {
  try {
    const state: Record<string, unknown> = { ...window.history.state };
    if (value === null || value === undefined) {
      if (!Object.hasOwn(state, key)) return true;
      delete state[key];
    } else {
      state[key] = value;
    }
    window.history.replaceState(state, '');
    return true;
  } catch {
    return false;
  }
}

export function scheduleViewportClampedFocus(
  resolveTarget: () => HTMLElement | null,
): () => void {
  const frame = requestAnimationFrame(() => {
    const target = resolveTarget();
    if (!target) return;
    target.focus({ preventScroll: true });
    const bounds = target.getBoundingClientRect();
    if (bounds.top < window.innerHeight * 0.2 || bounds.bottom > window.innerHeight * 0.78) {
      target.scrollIntoView({ block: 'center' });
    }
  });
  return () => cancelAnimationFrame(frame);
}
