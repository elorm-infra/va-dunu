/** Synthetic, in-process domain model. Actor keys here are not authentication. */
export type DishSpec = Readonly<{
  dish: string;
  recipeRef: string | null;
  portions: number;
  bringBy: string;
}>;
export type DishSlot = DishSpec & Readonly<{ id: string; revision: number; hostOwned: boolean }>;
type Vote = 'up' | 'down';
type Contribution = Readonly<{
  slotId: string;
  guestId: string;
  revision: number;
  method: 'cook' | 'request-prepared';
}>;
export type SharedTable = Readonly<{
  occasion: string;
  slots: readonly DishSlot[];
  contributions: readonly Contribution[];
  votes: readonly Readonly<{ slotId: string; guestId: string; vote: Vote }>[];
}>;
export type GuestCommand =
  | { kind: 'vote'; slotId: string; revision: number; vote: Vote | null }
  | { kind: 'claim'; slotId: string; revision: number; method: Contribution['method'] }
  | { kind: 'reconfirm'; slotId: string; revision: number }
  | { kind: 'release'; slotId: string };
type Failure = 'dish-unavailable' | 'changed' | 'already-claimed' | 'not-your-claim';
type Result = { ok: true; table: SharedTable } | { ok: false; reason: Failure; table: SharedTable };

export function createSharedTable(occasion: string, slots: readonly Omit<DishSlot, 'revision'>[]): SharedTable {
  if (!occasion.trim() || new Set(slots.map(slot => slot.id)).size !== slots.length
      || slots.some(slot => !slot.id || !isDishSpec(slot))) throw new RangeError('Invalid gathering menu');
  return { occasion, slots: slots.map(slot => ({ ...slot, revision: 1 })), contributions: [], votes: [] };
}
function isDishSpec(dish: DishSpec): boolean {
  return Boolean(dish.dish.trim()) && Number.isSafeInteger(dish.portions)
    && dish.portions > 0 && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(dish.bringBy);
}

export function editDish(table: SharedTable, id: string, spec: DishSpec): SharedTable {
  if (!isDishSpec(spec)) throw new RangeError('Invalid dish portions, title, or bring-by time');
  const slot = table.slots.find(candidate => candidate.id === id);
  if (!slot || (slot.dish === spec.dish && slot.portions === spec.portions &&
    slot.bringBy === spec.bringBy && slot.recipeRef === spec.recipeRef)) return table;
  const replaced = slot.dish !== spec.dish || slot.recipeRef !== spec.recipeRef;
  const next = { ...slot, dish: spec.dish, recipeRef: spec.recipeRef,
    portions: spec.portions, bringBy: spec.bringBy, revision: slot.revision + 1 };
  return {
    ...table,
    slots: table.slots.map(candidate => candidate.id === id ? next : candidate),
    contributions: replaced ? table.contributions.filter(c => c.slotId !== id) : table.contributions,
    votes: replaced ? table.votes.filter(v => v.slotId !== id) : table.votes,
  };
}

export function applyGuestCommand(table: SharedTable, guestId: string, command: GuestCommand): Result {
  const fail = (reason: Failure): Result => ({ ok: false, reason, table });
  const slot = table.slots.find(candidate => candidate.id === command.slotId);
  if (!guestId || !slot) return fail('dish-unavailable');
  const claim = table.contributions.find(c => c.slotId === slot.id);
  if (command.kind !== 'release' && command.revision !== slot.revision) return fail('changed');
  if (command.kind === 'vote') {
    const others = table.votes.filter(v => v.slotId !== slot.id || v.guestId !== guestId);
    return { ok: true, table: { ...table, votes: command.vote
      ? [...others, { slotId: slot.id, guestId, vote: command.vote }]
      : others } };
  }
  if (slot.hostOwned) return fail('dish-unavailable');
  const otherSlots = table.contributions.filter(c => c.slotId !== slot.id);
  if (command.kind === 'claim') {
    if (claim) return fail('already-claimed');
    return { ok: true, table: { ...table, contributions: [...otherSlots,
      { slotId: slot.id, guestId, revision: slot.revision, method: command.method }] } };
  }
  if (!claim || claim.guestId !== guestId) return fail('not-your-claim');
  return { ok: true, table: { ...table, contributions: command.kind === 'release'
    ? otherSlots : [...otherSlots, { ...claim, revision: slot.revision }] } };
}

/** Deliberately excludes guest identifiers, even when another guest holds a slot. */
export function guestMenu(table: SharedTable, guestId: string) {
  return {
    occasion: table.occasion,
    slots: table.slots.map(slot => {
      const claim = table.contributions.find(c => c.slotId === slot.id);
      const votes = table.votes.filter(v => v.slotId === slot.id);
      const coverage = slot.hostOwned ? 'host' : !claim ? 'open' : claim.revision !== slot.revision
        ? 'needs-reconfirmation' : claim.method === 'cook' ? 'covered' : 'cook-not-confirmed';
      return {
        id: slot.id, dish: slot.dish, recipeRef: slot.recipeRef, portions: slot.portions,
        bringBy: slot.bringBy, revision: slot.revision, coverage,
        mine: claim?.guestId === guestId,
        vote: votes.find(v => v.guestId === guestId)?.vote ?? null,
        up: votes.filter(v => v.vote === 'up').length,
        down: votes.filter(v => v.vote === 'down').length,
      } as const;
    }),
  };
}

/** Scope the consumer's next work. Pending/stale commitments never create prep work. */
export function plannedCooking(table: SharedTable, cook: { host: true } | { guestId: string }): DishSlot[] {
  return table.slots.filter(slot => 'host' in cook ? slot.hostOwned
    : table.contributions.some(c => c.slotId === slot.id && c.revision === slot.revision
      && c.method === 'cook' && c.guestId === cook.guestId));
}
