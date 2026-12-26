import { createContext, useContext, useEffect } from 'react';

export interface BottomOverlayInsetsValue {
  bottomBarHeight: number;
  dockClearance: number;
  setBottomBarInset: (id: string, height: number) => void;
  clearBottomBarInset: (id: string) => void;
  setDockClearance: (height: number) => void;
}

const NOOP = () => {};

export const BottomOverlayInsetsContext = createContext<BottomOverlayInsetsValue>({
  bottomBarHeight: 0,
  dockClearance: 0,
  setBottomBarInset: NOOP,
  clearBottomBarInset: NOOP,
  setDockClearance: NOOP,
});

export function useBottomOverlayInsets(): BottomOverlayInsetsValue {
  return useContext(BottomOverlayInsetsContext);
}

export function useRegisterBottomBarInset(id: string, height: number, active = true): void {
  const { setBottomBarInset, clearBottomBarInset } = useBottomOverlayInsets();

  useEffect(() => {
    if (active && height > 0) {
      setBottomBarInset(id, height);
    } else {
      clearBottomBarInset(id);
    }
  }, [id, height, active, setBottomBarInset, clearBottomBarInset]);

  useEffect(() => {
    return () => {
      clearBottomBarInset(id);
    };
  }, [id, clearBottomBarInset]);
}
