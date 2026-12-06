import { RECIPE_BY_ID } from '../data/recipes';
import { buildOrchestratedDinnerPlan, type DinnerDishSelection } from '../utils/orchestrator';
import { guestMenu, plannedCooking, type SharedTable } from './sharedTable';

type Cook = { host: true } | { guestId: string };
const parseTime = (time: string) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)
  ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
  : null;

/** Same-event-day handoff for local rehearsals. No proof of equipment feasibility or delivery. */
export function buildGatheringHandoff(table: SharedTable, cook: Cook, serveAt: string, units: 'us' | 'metric') {
  const serveMinutes = parseTime(serveAt);
  if (serveMinutes === null) throw new RangeError('Use a valid same-day serving time');
  const visible = guestMenu(table, 'guestId' in cook ? cook.guestId : '').slots;
  const assigned = plannedCooking(table, cook);
  const selections: DinnerDishSelection[] = [];
  const ahead = assigned.flatMap(slot => {
    const deadline = parseTime(slot.bringBy);
    const recipeId = slot.recipeRef;
    if (!recipeId || !Object.hasOwn(RECIPE_BY_ID, recipeId) || deadline === null || deadline > serveMinutes) {
      return [{
        slotId: slot.id,
        dish: slot.dish,
        portions: slot.portions,
        bringBy: slot.bringBy,
        reason: deadline === null || deadline > serveMinutes ? 'check-time' : 'manual-recipe',
      } as const];
    }
    selections.push({
      recipeId, mode: 'scratch', slotKey: `${encodeURIComponent(slot.id)}:${slot.revision}`,
      portions: slot.portions, finishMinutesBeforeServe: serveMinutes - deadline,
    });
    return [];
  });

  return {
    menu: visible,
    selections,
    manualTasks: ahead,
    // Default count is unused: each selected slot carries its own serving count.
    plan: buildOrchestratedDinnerPlan(selections, 1, units),
  };
}
