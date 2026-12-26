import { useId, useRef, useState, type SubmitEvent } from 'react';
import {
  formatShiftedServeTime,
  guestMenuSuggestions,
  needsGuestConfirmation,
  type changeMenuSuggestion,
  type MenuSuggestionState,
} from '@va-dunu/core';
import { ChoiceField } from '../ui/ChoiceField';
import { FormField } from '../ui/FormField';

type Command = Parameters<typeof changeMenuSuggestion>[2];
type Props = {
  state: MenuSuggestionState;
  guest: 'Ama' | 'Kojo' | null;
  serveTime: string;
  submit: (command: Command) => boolean;
};

const readableTime = (time: string) => formatShiftedServeTime(time, 0);

type SuggestionRow = MenuSuggestionState['suggestions'][number];
type Slot = MenuSuggestionState['table']['slots'][number];

function HostReview({ row, slots, canAdd, serveTime, act }: {
  row: SuggestionRow; slots: readonly Slot[]; canAdd: boolean; serveTime: string; act: (command: Command) => void;
}) {
  const outcomeId = useId();
  const [choice,setChoice] = useState('');
  const [portions,setPortions] = useState(() => String(row.review?.terms.portions ?? row.proposedTerms?.portions ?? ''));
  const [bringBy,setBringBy] = useState(row.review?.terms.bringBy ?? row.proposedTerms?.bringBy ?? serveTime);
  const target = slots.find(slot => choice === `${slot.id}:${slot.revision}`);
  const destination = target ? {kind:'replace',slotId:target.id,revision:target.revision} as const
    : choice === 'add' && canAdd ? {kind:'add'} as const : null;
  const terms = {portions:Number(portions),bringBy};
  const needsReply = needsGuestConfirmation(row,terms);
  const ready = destination !== null && Number.isInteger(terms.portions) && terms.portions >= 1 && terms.portions <= 40 && bringBy !== '';
  const action = !ready ? 'Continue' : needsReply ? `Ask ${row.member} to confirm`
    : target ? `Replace ${target.dish}` : 'Add to the menu';
  const dishChange = target ? `replace ${target.dish} with ${row.dish}` : `add ${row.dish}`;
  const outcome = !ready ? 'Choose where the dish goes and enter the portions and arrival time.'
    : needsReply ? `Only ${row.member} sees the request. Nothing changes on the menu until they confirm.`
    : row.offerToBring ? `This will ${dishChange} and mark it covered by ${row.member}.`
    : `This will ${dishChange} and leave it open for someone to bring.`;

  return <details>
    <summary>{row.status === 'awaiting-guest' ? 'Review again' : 'Review suggestion'}</summary>
    <form onSubmit={event => {
      event.preventDefault();
      if (ready && destination) act({kind:'review',id:row.id,revision:row.revision,destination,terms});
    }}>
      <FormField label="Where it goes">
        <select name="destination" required value={choice} onChange={event => setChoice(event.currentTarget.value)}>
          <option value="" disabled>Choose one</option>
          {canAdd && <option value="add">Add another dish</option>}
          {slots.map(slot => <option key={slot.id} value={`${slot.id}:${slot.revision}`}>Replace {slot.dish}</option>)}
        </select>
      </FormField>
      <div className="table-lab-suggest-terms">
        <FormField label="Requested portions">
          <input name="portions" type="number" min={1} max={40} required value={portions} onChange={event => setPortions(event.currentTarget.value)} />
        </FormField>
        <FormField label="Requested arrival">
          <input name="bringBy" type="time" required value={bringBy} onChange={event => setBringBy(event.currentTarget.value)} />
        </FormField>
      </div>
      <p id={outcomeId}>{outcome}</p>
      <button type="submit" aria-describedby={outcomeId}>{action}</button>
    </form>
  </details>;
}


export default function MenuSuggestionRehearsal({ state, guest, serveTime, submit }: Props) {
  const [offer, setOffer] = useState(false);
  const [proposeTerms, setProposeTerms] = useState(false);
  const panelTitle = useRef<HTMLHeadingElement>(null);
  const suggestOpen = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);
  function sendSuggestion(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const proposedTerms = offer && proposeTerms ? {
      portions:Number(fields.get('portions')),bringBy:String(fields.get('bringBy')),
    } : undefined;
    if (submit({kind:'suggest', id:crypto.randomUUID(), dish:String(fields.get('dish')),
      note:String(fields.get('note')), offerToBring:offer, proposedTerms})) {
      form.reset();
      setOffer(false);
      setProposeTerms(false);
      if (suggestOpen.current) suggestOpen.current.open = false;
      summary.current?.focus();
    }
  }
  function act(command: Command) {
    if (submit(command)) panelTitle.current?.focus({preventScroll:true});
  }
  const openSlots = state.table.slots.filter(slot => !slot.hostOwned
    && !state.table.contributions.some(item => item.slotId === slot.id));
  const pending = state.suggestions.filter(row => row.status === 'submitted' || row.status === 'awaiting-guest');
  const own = guest ? guestMenuSuggestions(state,guest) : [];
  return <section className="table-lab-suggestions" aria-labelledby="table-suggestions-title">
    <p className="table-lab-kicker">Around the table</p>
    <h3 id="table-suggestions-title" tabIndex={-1} ref={panelTitle}>{guest ? 'Your suggestions' : 'Guest suggestions'}</h3>
    {guest ? <>
      <details ref={suggestOpen}>
        <summary ref={summary}>Suggest a dish</summary>
        <p>Suggest a finished dish. Only the host sees your suggestion and note until there’s a decision. Your note never goes on the shared menu.</p>
        <form onSubmit={sendSuggestion}>
          <FormField label="Dish name" helper="Only the host sees your suggestion until there is a decision.">
            <input name="dish" required maxLength={60} placeholder="e.g. Groundnut stew" />
          </FormField>
          <FormField label="Private note (optional)">
            <input name="note" maxLength={180} placeholder="Spice level or dietary note" />
          </FormField>
          <ChoiceField
            label="I can bring it"
            checked={offer}
            onChange={e => {
              setOffer(e.currentTarget.checked);
              setProposeTerms(false);
            }}
          />
          {offer && (
            <ChoiceField
              label="Propose portions and arrival time"
              checked={proposeTerms}
              onChange={e => setProposeTerms(e.currentTarget.checked)}
            />
          )}
          {offer && proposeTerms && (
            <div className="table-lab-suggest-terms">
              <FormField label="Portions you can bring">
                <input name="portions" type="number" min={1} max={40} required />
              </FormField>
              <FormField label="Time you can bring it">
                <input name="bringBy" type="time" required defaultValue={serveTime} />
              </FormField>
            </div>
          )}
          <button type="submit">Send suggestion</button>
        </form>
      </details>
      {own.length > 0 && <ul className="table-lab-suggestion-list">
        {own.map(row => <li key={row.id} aria-label={row.dish}>
          <h4>{row.dish}</h4>
          {row.status === 'submitted' && <p>Waiting for the host. Not on the menu yet.</p>}
          {row.status === 'awaiting-guest' && row.reviewedTerms && <>
            <p id={`suggestion-terms-${row.id}`}>The host asks for <strong>{row.reviewedTerms.portions} portions by {readableTime(row.reviewedTerms.bringBy)}</strong>. It isn’t on the menu yet.</p>
            <button type="button" aria-describedby={`suggestion-terms-${row.id}`} onClick={() => act({kind:'confirm',id:row.id,revision:row.revision})}>Confirm I’ll bring it</button>
          </>}
          {row.status === 'added' && <p>Accepted by the host.</p>}
          {row.status === 'declined' && <p>Not accepted by the host.</p>}
          {row.status === 'withdrawn' && <p>You withdrew this suggestion.</p>}
          {(row.status === 'submitted' || row.status === 'awaiting-guest') &&
            <button type="button" onClick={() => act({kind:'withdraw',id:row.id,revision:row.revision})}>Withdraw suggestion</button>}
        </li>)}
      </ul>}
    </> : pending.length === 0 ? <p>No suggestions to review.</p> : <ul className="table-lab-suggestion-list">
      {pending.map(row => <li key={row.id} aria-label={row.dish}>
        <h4>{row.dish}</h4>
        <p>From {row.member} · {row.offerToBring ? 'Offered to bring it' : 'Idea only'}</p>
        {row.note && <p className="table-lab-private-note">Private note: {row.note}</p>}
        {row.proposedTerms && <p>Offered: {row.proposedTerms.portions} portions by {readableTime(row.proposedTerms.bringBy)}</p>}
        {row.status === 'awaiting-guest' && row.review && <p>
          Waiting for {row.member} to confirm {row.review.terms.portions} portions by {readableTime(row.review.terms.bringBy)}. Not on the menu yet.
        </p>}
        <HostReview key={row.revision} row={row} slots={openSlots} canAdd={state.table.slots.length < 12}
          serveTime={serveTime} act={act} />
        <button type="button" onClick={() => act({kind:'decline',id:row.id,revision:row.revision})}>Decline suggestion</button>
      </li>)}
    </ul>}
  </section>;
}
