import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  createStatusAnnouncerController,
  type LiveStatusState,
  type StatusAnnouncementOptions,
  type StatusAnnouncer,
  type StatusAnnouncerController,
  type StatusPoliteness,
} from '../utils/statusAnnouncer';
import { StatusAnnouncerContext } from '../utils/useStatusAnnouncer';

export interface LiveStatusRegionProps {
  children: ReactNode;
}

export function LiveStatusRegion({ children }: LiveStatusRegionProps) {
  const [state, setState] = useState<LiveStatusState>({ polite: '', assertive: '' });
  const controllerRef = useRef<StatusAnnouncerController | null>(null);

  const getController = useCallback(() => {
    if (!controllerRef.current) {
      controllerRef.current = createStatusAnnouncerController({
        onChange: setState,
      });
    }
    return controllerRef.current;
  }, []);

  useEffect(() => {
    const controller = getController();
    return () => {
      controller.dispose();
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
    };
  }, [getController]);

  const announce = useCallback((message: string, options?: StatusAnnouncementOptions) => {
    getController().announce(message, options);
  }, [getController]);

  const clear = useCallback((politeness?: StatusPoliteness) => {
    controllerRef.current?.clear(politeness);
  }, []);

  const value = useMemo<StatusAnnouncer>(() => ({ announce, clear }), [announce, clear]);

  return (
    <StatusAnnouncerContext.Provider value={value}>
      {children}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
        data-live-status="polite"
      >
        {state.polite}
      </div>
      <div
        role="alert"
        aria-live="assertive"
        aria-atomic="true"
        className="sr-only"
        data-live-status="assertive"
      >
        {state.assertive}
      </div>
    </StatusAnnouncerContext.Provider>
  );
}
