import { applyGuestCommand, editDish, type SharedTable } from './sharedTable.ts';

type Terms = Readonly<{ portions: number; bringBy: string }>;
type Destination = Readonly<{ kind: 'add' } | { kind: 'replace'; slotId: string; revision: number }>;
type Review = Readonly<{ destination: Destination; terms: Terms }>;
type Actor = Readonly<{ role: 'host' } | { role: 'guest'; member: string }>;
type Suggestion = Readonly<{
  id: string; member: string; dish: string; note: string; offerToBring: boolean; proposedTerms: Terms | null;
  revision: number; status: 'submitted' | 'awaiting-guest' | 'added' | 'declined' | 'withdrawn';
  review?: Review;
}>;
export type MenuSuggestionState = Readonly<{ table: SharedTable; suggestions: readonly Suggestion[] }>;
type Command = Readonly<
  | { kind: 'suggest'; id: string; dish: string; note?: string; offerToBring: boolean; proposedTerms?: Terms }
  | { kind: 'review'; id: string; revision: number; destination: Destination; terms: Terms }
  | { kind: 'decline' | 'withdraw' | 'confirm'; id: string; revision: number }
>;

const validTerms = (terms: Terms) => !!terms && Number.isInteger(terms.portions) && terms.portions >= 1 && terms.portions <= 40
  && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(terms.bringBy);
const termsMatch = (a: Terms | null, b: Terms) => a?.portions === b.portions && a.bringBy === b.bringBy;

// The review button and reducer use the same consent rule.
export function needsGuestConfirmation(row: Pick<Suggestion, 'offerToBring' | 'proposedTerms'>, terms: Terms) {
  return row.offerToBring && !termsMatch(row.proposedTerms,terms);
}
const nameKey = (name: string) => name.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
const opaqueKey = (key: string) => typeof key === 'string' && /^[A-Za-z0-9_-]{1,48}$/.test(key);
const validText = (value: string) => {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return false;
  }
  return true;
};
/** Notes from the guest textarea may contain pasted line breaks. Save one
 * bounded plain-text paragraph. Do not silently strip other control characters. */
export function normalizeMenuSuggestionNote(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > 180) return null;
  const note = raw.replaceAll('\r\n','\n').replaceAll('\r','\n').split('\n')
    .map(line => line.replace(/^ +| +$/g, '')).filter(Boolean).join(' ');
  return validText(note) ? note.trim() : null;
}

const isPending = (row: Suggestion) => row.status === 'submitted' || row.status === 'awaiting-guest';

export function guestMenuSuggestions(state: MenuSuggestionState, member: string) {
  return state.suggestions.filter(row => row.member === member).map(row => ({
    id:row.id, dish:row.dish, note:row.note, revision:row.revision, status:row.status,
    offerToBring:row.offerToBring, proposedTerms:row.proposedTerms, reviewedTerms:row.review?.terms,
  }));
}

function destinationAvailable(table: SharedTable, row: Suggestion, destination: Destination): boolean {
  if (table.slots.some(slot => nameKey(slot.dish) === nameKey(row.dish))) return false;
  if (destination.kind === 'add') {
    return table.slots.length < 12 && !table.slots.some(slot => slot.id === 'suggest-' + row.id);
  }
  const slot = table.slots.find(item => item.id === destination.slotId);
  return !!slot && slot.revision === destination.revision && !slot.hostOwned
    && !table.contributions.some(item => item.slotId === slot.id);
}

// Role and member come from a trusted caller. This pure model neither verifies
// a session nor persists data. A runtime must commit the returned pair atomically.
export function changeMenuSuggestion(state: MenuSuggestionState, actor: Actor, command: Command) {
  const reject = (reason: 'invalid' | 'unavailable' | 'changed' | 'dish-unavailable') =>
    ({ ok:false, reason, state } as const);
  const success = (table: SharedTable, suggestions: readonly Suggestion[]) =>
    ({ ok:true, state:{table,suggestions} } as const);
  const { table, suggestions } = state;
  if (command.kind === 'suggest') {
    if (actor.role !== 'guest' || !opaqueKey(actor.member)) return reject('unavailable');
    if (typeof command.dish !== 'string' || (command.note !== undefined && typeof command.note !== 'string')
        || typeof command.offerToBring !== 'boolean') return reject('invalid');
    const dish = command.dish.trim(), note = normalizeMenuSuggestionNote(command.note ?? '');
    if (!opaqueKey(command.id) || !dish || dish.length > 60 || note === null ||
        !validText(dish) ||
        (command.proposedTerms && (!command.offerToBring || !validTerms(command.proposedTerms))))
      return reject('invalid');
    if (suggestions.length >= 72 || suggestions.some(row => row.id === command.id ||
        (isPending(row) && row.member === actor.member && nameKey(row.dish) === nameKey(dish))) ||
        suggestions.filter(row => isPending(row) && row.member === actor.member).length >= 3 ||
        table.slots.some(slot => nameKey(slot.dish) === nameKey(dish))) return reject('dish-unavailable');
    return success(table,[...suggestions,{
      id:command.id, member:actor.member, dish, note, offerToBring:command.offerToBring,
      proposedTerms:command.proposedTerms ? {...command.proposedTerms} : null,
      revision:1, status:'submitted',
    }]);
  }
  const row = suggestions.find(item => item.id === command.id);
  const hostAction = command.kind === 'review' || command.kind === 'decline';
  if (!row || (hostAction ? actor.role !== 'host' : actor.role !== 'guest' || actor.member !== row.member))
    return reject('unavailable');
  if (!isPending(row) || command.revision !== row.revision) return reject('changed');
  const update = (nextTable: SharedTable, fields: Partial<Suggestion>) =>
    success(nextTable,suggestions.map(item => item.id === row.id ? {...row,...fields,revision:row.revision + 1} : item));

  if (command.kind === 'withdraw') return update(table,{status:'withdrawn'});
  if (command.kind === 'decline') return update(table,{status:'declined'});

  let review: Review;
  if (command.kind === 'review') {
    if (!validTerms(command.terms)) return reject('invalid');
    review = {terms:{...command.terms},destination:{...command.destination}};
    if (!destinationAvailable(table,row,review.destination)) return reject('dish-unavailable');
    if (needsGuestConfirmation(row,review.terms))
      return update(table,{status:'awaiting-guest',review});
  } else {
    if (row.status !== 'awaiting-guest' || !row.review) return reject('changed');
    review = row.review;
    if (!destinationAvailable(table,row,review.destination)) return reject('dish-unavailable');
  }

  const spec = {dish:row.dish,recipeRef:null,...review.terms};
  const slotId = review.destination.kind === 'replace' ? review.destination.slotId : 'suggest-' + row.id;
  let next: SharedTable = review.destination.kind === 'replace' ? editDish(table,slotId,spec)
    : {...table,slots:[...table.slots,{...spec,id:slotId,revision:1,hostOwned:false}]};
  if (row.offerToBring) {
    const slot = next.slots.find(item => item.id === slotId)!;
    const result = applyGuestCommand(next,row.member,{kind:'claim',slotId,revision:slot.revision,method:'cook'});
    if (!result.ok) return reject('changed');
    next = result.table;
  }
  return update(next,{status:'added',review});
}
