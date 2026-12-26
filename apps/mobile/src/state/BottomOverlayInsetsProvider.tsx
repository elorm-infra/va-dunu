import React, { useCallback, useMemo, useState } from 'react';
import {
  BottomOverlayInsetsContext,
  type BottomOverlayInsetsValue,
} from './bottomOverlayInsets';
import {
  resolveBottomBarHeight,
  updateBottomBarInsetMap,
  type BottomBarInsetMap,
} from './bottomOverlayInsetsLogic';

export function BottomOverlayInsetsProvider({ children }: { children: React.ReactNode }) {
  const [bottomBars, setBottomBars] = useState<BottomBarInsetMap>({});
  const [dockClearance, setDockClearanceState] = useState(0);

  const setBottomBarInset = useCallback((id: string, height: number) => {
    setBottomBars((prev) => updateBottomBarInsetMap(prev, id, height));
  }, []);

  const clearBottomBarInset = useCallback((id: string) => {
    setBottomBars((prev) => updateBottomBarInsetMap(prev, id, 0));
  }, []);

  const setDockClearance = useCallback((height: number) => {
    const normalized = Number.isFinite(height) ? Math.max(0, Math.round(height)) : 0;
    setDockClearanceState((prev) => (prev === normalized ? prev : normalized));
  }, []);

  const bottomBarHeight = useMemo(() => resolveBottomBarHeight(bottomBars), [bottomBars]);

  const value = useMemo<BottomOverlayInsetsValue>(
    () => ({
      bottomBarHeight,
      dockClearance,
      setBottomBarInset,
      clearBottomBarInset,
      setDockClearance,
    }),
    [bottomBarHeight, dockClearance, setBottomBarInset, clearBottomBarInset, setDockClearance],
  );

  return (
    <BottomOverlayInsetsContext.Provider value={value}>
      {children}
    </BottomOverlayInsetsContext.Provider>
  );
}
