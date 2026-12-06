// Rehearsal only. The caller must resolve the guest or host and current epoch
// independently of the body. This module does not authorize or persist writes.
import { guestMenu } from '../../packages/core/src/gathering/sharedTable.ts';
import { changeMenuSuggestion, guestMenuSuggestions, normalizeMenuSuggestionNote, type MenuSuggestionState } from '../../packages/core/src/gathering/menuSuggestions.ts';

type Command = Parameters<typeof changeMenuSuggestion>[2];
type Suggest = Extract<Command, {kind:'suggest'}>;
type Review = Extract<Command, {kind:'review'}>;
type Reply = {id:string; revision:number};
type PrivateScope = {tableKey:string; epoch:number} & ({role:'host'} | {role:'guest'; member:string});
const object = (value:unknown): value is Record<string,unknown> =>
  typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype;
const fields = (value:Record<string,unknown>, ...keys:string[]) => Object.keys(value).every(k => keys.includes(k));
const shortId = (value:unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{1,48}$/.test(value);
const version = (value:unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
const text = (value:unknown, limit:number): value is string => typeof value === 'string' && value.length <= limit
  && !Array.from(value).some(c => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127);

function terms(value:unknown): Review['terms'] | null {
  if (!object(value) || !fields(value,'portions','bringBy')) return null;
  const {portions,bringBy} = value;
  return version(portions) && portions <= 40 && typeof bringBy === 'string'
    && /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(bringBy) ? {portions,bringBy} : null;
}

function destination(value:unknown): Review['destination'] | null {
  if (!object(value)) return null;
  if (value.kind === 'add' && fields(value,'kind')) return {kind:'add'};
  const {slotId,revision} = value;
  if (value.kind === 'replace' && fields(value,'kind','slotId','revision')
      && typeof slotId === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(slotId) && version(revision)) {
    return {kind:'replace',slotId,revision};
  }
  return null;
}

export function parseGuestSuggestion(value:unknown): Omit<Suggest,'id'> | (Reply & {kind:'confirm'|'withdraw'}) | null {
  if (!object(value)) return null;
  if (value.kind === 'suggest') {
    const {dish,offerToBring} = value;
    const hasNote = Object.hasOwn(value,'note');
    const note = hasNote ? normalizeMenuSuggestionNote(value.note) : null;
    if (!fields(value,'kind','dish','note','offerToBring','proposedTerms') || !text(dish,60) || !dish.trim()
        || typeof offerToBring !== 'boolean' || (hasNote && note === null)) return null;
    const proposed = Object.hasOwn(value,'proposedTerms'), proposedTerms = proposed ? terms(value.proposedTerms) : null;
    if (proposed && (!offerToBring || !proposedTerms)) return null;
    return {kind:'suggest',dish:dish.trim(),offerToBring,...(note === null ? {} : {note}),
      ...(proposedTerms ? {proposedTerms} : {})};
  }
  const {kind,id:key,revision} = value;
  return fields(value,'kind','id','revision') && (kind === 'confirm' || kind === 'withdraw')
    && shortId(key) && version(revision) ? {kind,id:key,revision} : null;
}

export function parseHostSuggestion(value:unknown): Review | (Reply & {kind:'decline'}) | null {
  if (!object(value) || !shortId(value.id) || !version(value.revision)) return null;
  const {id,revision} = value;
  if (value.kind === 'decline' && fields(value,'kind','id','revision')) return {kind:'decline',id,revision};
  if (value.kind !== 'review' || !fields(value,'kind','id','revision','destination','terms')) return null;
  const target = destination(value.destination), reviewed = terms(value.terms);
  return target && reviewed ? {kind:'review',id,revision,destination:target,terms:reviewed} : null;
}

export function publicSuggestionMenu(state: MenuSuggestionState) {
  const {occasion,slots} = guestMenu(state.table,'');
  return {occasion,
    slots:slots.map(({id,dish,portions,bringBy,coverage}) => ({id,dish,portions,bringBy,coverage}))};
}

export function privateSuggestions(snapshot: Readonly<{tableKey:string; epoch:number; state:MenuSuggestionState}>, scope:PrivateScope) {
  if (!shortId(snapshot.tableKey) || scope.tableKey !== snapshot.tableKey || !version(snapshot.epoch) || scope.epoch !== snapshot.epoch) return null;
  if (scope.role === 'guest') return shortId(scope.member) ? guestMenuSuggestions(snapshot.state,scope.member) : null;
  // Only the review data goes to the authorized host view, not membership keys.
  return snapshot.state.suggestions.map(({id,dish,note,offerToBring,proposedTerms,revision,status,review}) =>
    ({id,dish,note,offerToBring,proposedTerms,revision,status,reviewedTerms:review?.terms,destination:review?.destination}));
}
