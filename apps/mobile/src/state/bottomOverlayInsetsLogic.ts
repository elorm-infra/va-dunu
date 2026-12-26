export type BottomBarInsetMap = Readonly<Record<string, number>>;

export function updateBottomBarInsetMap(
  current: BottomBarInsetMap,
  id: string,
  height: number,
): BottomBarInsetMap {
  const normalized = Number.isFinite(height) ? Math.max(0, Math.round(height)) : 0;
  if (normalized <= 0) {
    if (!Object.hasOwn(current, id)) return current;
    const next: Record<string, number> = { ...current };
    delete next[id];
    return next;
  }
  if (current[id] === normalized) return current;
  return { ...current, [id]: normalized };
}

export function resolveBottomBarHeight(bars: BottomBarInsetMap): number {
  let max = 0;
  for (const height of Object.values(bars)) {
    if (Number.isFinite(height) && height > max) {
      max = height;
    }
  }
  return max;
}

export function computeNonTabDockBottomOffset({
  bottomInset,
  bottomBarHeight,
  baseMargin,
  gap,
}: {
  bottomInset: number;
  bottomBarHeight: number;
  baseMargin: number;
  gap: number;
}): number {
  const safeInset = Number.isFinite(bottomInset) ? Math.max(0, bottomInset) : 0;
  const barHeight = Number.isFinite(bottomBarHeight) ? Math.max(0, bottomBarHeight) : 0;
  if (barHeight > 0) {
    return Math.max(safeInset, baseMargin, barHeight) + gap;
  }
  return Math.max(safeInset, baseMargin) + gap;
}

export function computeDockClearance({
  visible,
  measuredHeight,
  fallbackHeight,
  gap,
}: {
  visible: boolean;
  measuredHeight: number;
  fallbackHeight: number;
  gap: number;
}): number {
  if (!visible) return 0;
  const height =
    Number.isFinite(measuredHeight) && measuredHeight > 0
      ? Math.round(measuredHeight)
      : Math.max(0, Math.round(fallbackHeight));
  return height + gap;
}
