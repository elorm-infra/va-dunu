import { guestMenu, type SharedTable } from './sharedTable.ts';

const minutes = (time: string) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)
  ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) : null;
type HostEstimate = Readonly<{ slotKey: string; startBeforeServe: number }>;

export function menuTimingNotes(table: SharedTable, serveAt: string, hostEstimates: readonly HostEstimate[]) {
  const serve = minutes(serveAt);
  if (serve === null) return { afterServe: [], startBeforeDay: [] };
  const { slots } = guestMenu(table, '');
  const afterServe = slots.flatMap(slot => {
    const bring = minutes(slot.bringBy);
    return bring !== null && bring > serve ? [{ id:slot.id, dish:slot.dish, bringBy:slot.bringBy,
      canEditDirectly:slot.coverage === 'host' || slot.coverage === 'open' }] : [];
  });
  const beforeDay = new Set(hostEstimates.filter(estimate => Number.isFinite(estimate.startBeforeServe)
    && estimate.startBeforeServe > serve).map(estimate => estimate.slotKey));
  const startBeforeDay = slots.filter(slot => slot.coverage === 'host'
    && !afterServe.some(note => note.id === slot.id)
    && beforeDay.has(`${encodeURIComponent(slot.id)}:${slot.revision}`))
    .map(({id,dish}) => ({id,dish}));
  return { afterServe, startBeforeDay };
}
