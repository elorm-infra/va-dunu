import { createContext, useContext } from 'react';
import type { StatusAnnouncer } from './statusAnnouncer';

const NOOP_ANNOUNCER: StatusAnnouncer = {
  announce: () => {},
  clear: () => {},
};

export const StatusAnnouncerContext = createContext<StatusAnnouncer>(NOOP_ANNOUNCER);

export function useStatusAnnouncer(): StatusAnnouncer {
  return useContext(StatusAnnouncerContext);
}
