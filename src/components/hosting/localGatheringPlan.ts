import { canMarkMissingPiece } from './missingPiece';
import { GLOBAL_HUBS } from '../../data/commerce';
import { HOSTING_SERVICES, hostingMenu, hostingSampleCities, type HostingBrief } from '../../../packages/core/src/hosting/preview';

export const GATHERING_PLAN_KEY = 'va-dunu-gathering-plan-v1';

export type LocalGatheringPlan = HostingBrief & { needsStewBase: boolean };

export function readGatheringPlan(): LocalGatheringPlan | null {
  try {
    const p = JSON.parse(window.localStorage.getItem(GATHERING_PLAN_KEY) ?? 'null') as (HostingBrief & { needsStewBase?: unknown }) | null;
    if (!p || !GLOBAL_HUBS.some(h => h.id === p.hubId) ||
        typeof p.city !== 'string' || (p.city && !hostingSampleCities(p.hubId).includes(p.city)) ||
        !Number.isInteger(p.guests) || p.guests < 1 || p.guests > 500 || typeof p.date !== 'string' ||
        (p.date !== '' && (!/^\d{4}-\d{2}-\d{2}$/.test(p.date) ||
          new Date(p.date).toISOString().slice(0, 10) !== p.date)) ||
        typeof p.menuId !== 'string' || !hostingMenu(p.menuId) ||
        !HOSTING_SERVICES.some(service => service.id === p.service) || typeof p.plantForward !== 'boolean') return null;
    const { hubId, city, guests, date, menuId, service, plantForward } = p;
    return { hubId, city, guests, date, menuId, service, plantForward,
      needsStewBase: canMarkMissingPiece(p) && p.needsStewBase === true };
  } catch {
    return null;
  }
}
