import { useRef, useState, type FormEvent } from 'react';
import { guestMenuSuggestions, type MenuSuggestionState, type changeMenuSuggestion } from '../../../packages/core/src/gathering/menuSuggestions';
import { formatShiftedServeTime } from '../../utils/dinnerRunOfShow';

type Command = Parameters<typeof changeMenuSuggestion>[2];
type Props = {
  state: MenuSuggestionState;
  guest: 'Ama' | 'Kojo' | null;
  serveTime: string;
  submit: (command: Command) => boolean;
};

const readableTime = (time: string) => formatShiftedServeTime(time, 0);

export default function MenuSuggestionRehearsal({ state, guest, serveTime, submit }: Props) {
  const [offer, setOffer] = useState(false);
  const [proposeTerms, setProposeTerms] = useState(false);
  const panelTitle = useRef<HTMLHeadingElement>(null);
  const suggestOpen = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);
  function sendSuggestion(event: FormEvent<HTMLFormElement>) {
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
          <label>Dish name<input name="dish" required maxLength={60} placeholder="e.g. Groundnut stew" /></label>
          <label>Private note (optional)<input name="note" maxLength={180} /></label>
          <label className="table-lab-suggest-check"><input type="checkbox" checked={offer} onChange={e => {
            setOffer(e.currentTarget.checked); setProposeTerms(false);
          }} /> I can bring it</label>
          {offer && <label className="table-lab-suggest-check"><input type="checkbox" checked={proposeTerms}
            onChange={e => setProposeTerms(e.currentTarget.checked)} /> Propose portions and arrival time</label>}
          {offer && proposeTerms && <div className="table-lab-suggest-terms">
            <label>Portions you can bring<input name="portions" type="number" min={1} max={40} required /></label>
            <label>Time you can bring it<input name="bringBy" type="time" required defaultValue={serveTime} /></label>
          </div>}
          <button type="submit">Send suggestion</button>
        </form>
      </details>
      {own.length > 0 && <ul className="table-lab-suggestion-list">
        {own.map(row => <li key={row.id} aria-label={row.dish}>
          <h4>{row.dish}</h4>
          {row.status === 'submitted' && <p>Waiting for the host. Not on the menu yet.</p>}
          {row.status === 'awaiting-guest' && row.reviewedTerms && <>
            <p>The host asks for <strong>{row.reviewedTerms.portions} portions by {readableTime(row.reviewedTerms.bringBy)}</strong>. It isn’t on the menu yet.</p>
            <button type="button" onClick={() => act({kind:'confirm',id:row.id,revision:row.revision})}>Confirm I’ll bring it</button>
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
        <details key={row.revision}>
          <summary>{row.status === 'awaiting-guest' ? 'Review again' : 'Review suggestion'}</summary>
          <p>{row.offerToBring
            ? 'The guest must confirm any new portions or arrival time before this goes on the menu.'
            : 'If added, this dish stays open for someone to bring.'}</p>
          <form onSubmit={event => {
            event.preventDefault();
            const fields = new FormData(event.currentTarget);
            const choice = fields.get('destination');
            const target = openSlots.find(slot => choice === `${slot.id}:${slot.revision}`);
            if (choice !== 'add' && !target) return;
            act({kind:'review',id:row.id,revision:row.revision,destination:target
              ? {kind:'replace',slotId:target.id,revision:target.revision}
              : {kind:'add'},terms:{portions:Number(fields.get('portions')),bringBy:String(fields.get('bringBy'))}});
          }}>
            <label>Where it goes<select name="destination" required defaultValue="">
              <option value="" disabled>Choose one</option>
              {state.table.slots.length < 12 && <option value="add">Add another dish</option>}
              {openSlots.map(slot => <option key={slot.id} value={`${slot.id}:${slot.revision}`}>Replace {slot.dish}</option>)}
            </select></label>
            <div className="table-lab-suggest-terms">
              <label>Requested portions<input name="portions" type="number" min={1} max={40} required
                defaultValue={row.review?.terms.portions ?? row.proposedTerms?.portions} /></label>
              <label>Requested arrival<input name="bringBy" type="time" required
                defaultValue={row.review?.terms.bringBy ?? row.proposedTerms?.bringBy ?? serveTime} /></label>
            </div>
            <button type="submit">Accept suggestion</button>
          </form>
        </details>
        <button type="button" onClick={() => act({kind:'decline',id:row.id,revision:row.revision})}>Decline suggestion</button>
      </li>)}
    </ul>}
  </section>;
}
