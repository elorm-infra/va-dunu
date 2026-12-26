import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import {
  addFamilyDish,
  applyCourseRecipeSwap,
  applyGuestCommand,
  applyLighterMenuOption,
  applyTableDirection,
  assignOpenDishToHost,
  buildGatheringHandoff,
  changeMenuSuggestion,
  courseRecipeChoices,
  createSharedTable,
  editDish,
  formatClockFromOffset,
  formatEditorialKicker,
  formatShiftedServeTime,
  lighterMenuOptions,
  menuTimingNotes,
  oneOvenHandoff,
  RECIPE_BY_ID,
  reviewedMenu,
  tableDirections,
  toFreshListItem,
  type GuestCommand,
  type MenuSuggestionState,
  type SharedTable,
} from '@va-dunu/core';
import { menuShareText, renderMenuCard } from './menuShareCard';
import { readLocalTableDraft, saveLocalTableDraft } from './localTableDraft';
import MenuSuggestionRehearsal from './MenuSuggestionRehearsal';
import { DishImage } from '../DishImage';
import { ToggleGroup } from '../ToggleGroup';
import { ChoiceField } from '../ui/ChoiceField';
import { FormField } from '../ui/FormField';
import { StatusNotice } from '../ui/StatusNotice';
import './TableRehearsal.css';

type Guest = 'Ama' | 'Kojo';
type Mode = 'host' | Guest | 'preview';
const initialMenu = () => createSharedTable('Sunday supper', [
  { id: 'main', dish: 'Party Jollof', recipeRef: 'VD-009', portions: 12, bringBy: '18:00', hostOwned: true },
  { id: 'stew', dish: 'Red Red', recipeRef: 'VD-012', portions: 6, bringBy: '17:45', hostOwned: false },
  { id: 'side', dish: 'Kelewele', recipeRef: 'VD-029', portions: 12, bringBy: '17:50', hostOwned: false },
  { id: 'sweet', dish: 'Family dessert', recipeRef: null, portions: 12, bringBy: '17:50', hostOwned: true },
]);

const coverageText = {
  host: 'Host is making it', open: 'Open to bring', covered: 'Covered',
  'cook-not-confirmed': 'Cook not confirmed', 'needs-reconfirmation': 'Needs reconfirmation',
};
const failureText = {
  'dish-unavailable': 'This dish is not available to claim.',
  changed: 'The dish changed. Review the current portions and time.',
  'already-claimed': 'Someone is already bringing this dish.',
  'not-your-claim': 'Only the person bringing the dish can release or confirm it.',
};

export default function TableRehearsal({ active, units, onOpenRecipe }: {
  active: boolean;
  units: 'us' | 'metric';
  onOpenRecipe: (id: string, guests: number, mode: 'scratch') => void;
}) {
  const [recovery] = useState(readLocalTableDraft);
  const [menu, setMenu] = useState<MenuSuggestionState>(() => ({
    table: recovery.kind === 'restored'
      ? { occasion:recovery.menu.occasion, slots:recovery.menu.slots, contributions:[], votes:[] }
      : initialMenu(),
    suggestions: [],
  }));
  const { table } = menu;
  const setTable = (next: SharedTable) => setMenu(current => ({...current,table:next}));
  const [serveTime, setServeTime] = useState(() => recovery.kind === 'restored' ? recovery.menu.serveAt : '18:00');
  const [draftStatus, setDraftStatus] = useState<typeof recovery.kind | 'saved'>(recovery.kind);
  const [ovenOut, setOvenOut] = useState<string | null>(null);
  const [lighterReview, setLighterReview] = useState<ReturnType<typeof lighterMenuOptions>[number] | null>(null);
  const lighterReviewTitle = useRef<HTMLHeadingElement>(null);
  const lighterSummary = useRef<HTMLElement>(null);
  const [courseReview, setCourseReview] = useState<{
    slotId: string; revision: number; recipeId: string; oldTitle: string; title: string; portions: number; bringBy: string;
  } | null>(null);
  const courseReviewTitle = useRef<HTMLHeadingElement>(null);
  const [mode, setMode] = useState<Mode>('host');
  const [methodSlot, setMethodSlot] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [publication, setPublication] = useState<{ snapshot: string; link: string } | null>(null);
  const [rendering, setRendering] = useState(false);
  const shareTextInput = useRef<HTMLTextAreaElement>(null);
  const [sending, setSending] = useState(false);
  const attempt = useRef<{ snapshot: string; intent: string } | null>(null);
  const publisherEnabled = import.meta.env.DEV && window.location.hostname === '127.0.0.1'
    && new URLSearchParams(window.location.search).get('table-publisher') === '1';
  const pageTitle = useRef<HTMLHeadingElement>(null);
  const editTimingSlot = useRef<string | null>(null);
  const timeFields = useRef(new Map<string, HTMLInputElement>());
  useEffect(() => {
    if (active) pageTitle.current?.focus({ preventScroll:true });
  }, [active]);
  const signature = table.slots.find(slot => slot.id === 'main' && slot.recipeRef === 'VD-009');
  const guest = mode === 'Ama' || mode === 'Kojo' ? mode : null;
  const lighter = mode === 'host' ? lighterMenuOptions(table) : [];
  useEffect(() => {
    if (lighterReview) lighterReviewTitle.current?.focus();
  }, [lighterReview]);
  useEffect(() => {
    if (courseReview) courseReviewTitle.current?.focus();
  }, [courseReview]);
  const { selections, menu: slots, plan, manualTasks, ingredientsForCook } = buildGatheringHandoff(
    table, guest ? { guestId: guest } : { host: true }, serveTime, units,
  );
  const awaitingCook = slots.filter(slot => slot.coverage === 'cook-not-confirmed' && (!guest || slot.mine));
  const preview = mode === 'preview';
  const timingReview = preview ? menuTimingNotes(table, serveTime, plan.phases.flatMap(phase => {
    const slotKey = selections[phase.laneIndex]?.slotKey;
    return slotKey ? [{slotKey,startBeforeServe:phase.startBeforeServe}] : [];
  })) : null;
  useEffect(() => {
    if (mode !== 'host' || !editTimingSlot.current) return;
    const key = editTimingSlot.current;
    editTimingSlot.current = null;
    const input = timeFields.current.get(key);
    const details = input?.closest('details');
    if (details) details.open = true;
    input?.focus();
  }, [mode]);

  const serveLabel = formatShiftedServeTime(serveTime, 0);
  const [hour, minute] = serveTime.split(':').map(Number);
  const clockLabel = (startBeforeServe: number) => {
    const daysBefore = Math.ceil((startBeforeServe - hour * 60 - minute) / 1440);
    const day = daysBefore > 1 ? `${daysBefore} days before · ` : daysBefore === 1 ? 'Previous day · ' : '';
    return day + formatClockFromOffset(hour, minute, -startBeforeServe);
  };
  const ovenKey = guest ? null : oneOvenHandoff(table);
  const reviewed = preview && publisherEnabled ? reviewedMenu(table, serveTime) : null;
  const readLink = reviewed && publication?.snapshot === JSON.stringify(reviewed) ? publication.link : null;
  const photoPath = `${import.meta.env.BASE_URL}images/dish-party-jollof.jpg`;

  async function downloadCard() {
    if (!reviewed || rendering) return;
    setRendering(true);
    try {
      const blob = await renderMenuCard(reviewed, photoPath);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'the-ghana-table-menu.png';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
      setNote('Menu card downloaded. Nothing was sent.');
    } catch { setNote('Image unavailable. The menu text is still ready to copy.'); }
    finally { setRendering(false); }
  }

  async function copyMenuText() {
    if (!reviewed) return;
    try {
      await navigator.clipboard.writeText(menuShareText(reviewed, readLink));
      setNote(readLink ? 'Menu and matching read-only link copied.' : 'Draft menu text copied.');
    } catch {
      shareTextInput.current?.focus();
      shareTextInput.current?.select();
      setNote('Menu text selected. Use your device’s copy command.');
    }
  }


  function keepDraft(next: SharedTable, time = serveTime) {
    setTable(next);
    setServeTime(time);
    setDraftStatus(saveLocalTableDraft(next, time) ? 'saved' : 'unavailable');
  }

  function saveOccasion(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const occasion = String(values.get('occasion')).trim();
    const nextTime = String(values.get('serveTime'));
    if (!occasion || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(nextTime)) return;
    const portions = Number(values.get('jollofPortions'));
    if (signature && (!Number.isInteger(portions) || portions < 1 || portions > 40)) return;
    const withOccasion = { ...table, occasion };
    keepDraft(signature ? editDish(withOccasion, signature.id, { ...signature, portions }) : withOccasion, nextTime);
    setNote('Table updated. Other portions and dish deadlines are unchanged.');
  }

  function openMode(next: Mode) {
    setMode(next);
    setMethodSlot(null);
    setLighterReview(null);
    setCourseReview(null);
    setNote('');
    pageTitle.current?.focus({ preventScroll: true });
  }

  function takeAction(command: GuestCommand, message: string) {
    if (!guest) return;
    const result = applyGuestCommand(table, guest, command);
    if (!result.ok) {
      setNote(failureText[result.reason]);
      return;
    }
    setTable(result.table);
    setMethodSlot(null);
    setNote(message);
  }

  function submitSuggestion(command: Parameters<typeof changeMenuSuggestion>[2]) {
    if (mode === 'preview') return false;
    const result = changeMenuSuggestion(menu, guest ? {role:'guest',member:guest} : {role:'host'}, command);
    if (!result.ok) {
      setNote(result.reason === 'invalid' ? 'Check the dish name, portions and arrival time.'
        : 'That dish or suggestion is no longer available as shown. Review the current menu.');
      return false;
    }
    setMenu(result.state);
    const changedMenu = result.state.table !== table;
    const notice = command.kind === 'suggest' ? 'Suggestion sent to the host only.'
      : command.kind === 'withdraw' ? 'Suggestion withdrawn.'
      : command.kind === 'decline' ? 'Suggestion declined. The menu is unchanged.'
      : changedMenu ? 'Dish added to the menu. Other commitments are unchanged.'
      : 'Waiting for the guest to confirm. The menu is unchanged.';
    setNote(notice);
    return true;
  }

  async function publishCard() {
    if (!reviewed || sending) return;
    const snapshot = JSON.stringify(reviewed);
    if (attempt.current?.snapshot !== snapshot) attempt.current = { snapshot, intent: crypto.randomUUID() };
    const { intent } = attempt.current;
    setSending(true);
    try {
      const response = await fetch('/publish-reviewed', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ intent, reviewed }),
      });
      const result = await response.json();
      if (result.ok && /^[A-Za-z0-9_-]{43}$/.test(result.readLink)) {
        setPublication({ snapshot, link: window.location.origin + '/#' + result.readLink });
        setNote('Reviewed menu published in this rehearsal.');
      } else {
        setNote(result.reason === 'host-required'
          ? 'Simulated sign-in needed. Your draft is unchanged.'
          : result.reason === 'already-published'
            ? 'This table already has a published menu. No new link was created here.'
            : 'Could not confirm sharing. Your draft is unchanged.');
      }
    } catch { setNote('Could not confirm sharing. Your draft is unchanged.'); }
    finally { setSending(false); }
  }

  return (
    <section className="container page-top-offset table-lab" aria-labelledby="table-lab-title">
      <header className="table-lab-heading">
        <p className="table-lab-kicker">{formatEditorialKicker('Local rehearsal')}</p>
        <h1 id="table-lab-title" tabIndex={-1} ref={pageTitle}>Set the table.</h1>
        <p>Try the host and guest views. Nothing is sent, saved to your real list, or ordered.</p>
      </header>
      <ToggleGroup<Mode>
        className="table-lab-actions"
        activeClassName=""
        ariaLabel="Rehearsal views"
        value={mode}
        onChange={openMode}
        options={([['host', 'Host'], ['Ama', 'Guest Ama'], ['Kojo', 'Guest Kojo'], ['preview', 'Share card']] as const).map(([id, label]) => ({
          value: id,
          label,
          disabled: sending,
        }))}
      />
      {note && (
        <StatusNotice tone="neutral" compact role="status" className="table-lab-banner">
          {note}
        </StatusNotice>
      )}
      {!guest && draftStatus !== 'empty' && (
        <StatusNotice
          tone="warning"
          compact
          ariaLive="polite"
          className="table-lab-banner"
          action={
            <button type="button" onClick={() => setDraftStatus('empty')}>
              Dismiss
            </button>
          }
        >
          {draftStatus === 'restored' ? 'Draft restored in this tab. Guest activity and links were not restored.'
            : draftStatus === 'saved' ? 'Menu draft saved in this tab. Saving does not share the menu.'
            : draftStatus === 'unreadable' ? 'Couldn’t restore this draft. The starter menu is ready.'
            : 'This browser couldn’t save the draft. Your edits are still here until you close or reload the tab.'}
        </StatusNotice>
      )}
      {preview ? (<>
        {timingReview && (timingReview.afterServe.length > 0 || timingReview.startBeforeDay.length > 0) &&
          <aside className="table-lab-card table-lab-timing" aria-labelledby="table-timing-title">
            <h2 id="table-timing-title">Before you share</h2>
            <p>For a same-day gathering serving at {serveLabel}. You can still share the menu.</p>
            <ul className="table-lab-rows">
              {timingReview.afterServe.map(dish => <li key={dish.id}>
                <h3>{dish.dish}</h3>
                <p>Bring by {formatShiftedServeTime(dish.bringBy, 0)}, after serving starts.</p>
                {dish.canEditDirectly ? <button type="button" onClick={() => {
                  openMode('host');
                  editTimingSlot.current = dish.id;
                }}>Review {dish.dish} time</button>
                  : <p>Check the timing with the person bringing this dish before changing their plan.</p>}
              </li>)}
              {timingReview.startBeforeDay.map(dish => <li key={dish.id}>
                <h3>{dish.dish}</h3>
                <p>The estimated cooking plan starts before the serving day. Check your prep plan.</p>
              </li>)}
            </ul>
            <p>Only you see this timing check; it isn’t added to the menu card or link.</p>
          </aside>}
        <article className="table-lab-cover">
          <DishImage src={photoPath} alt="Party Jollof on the table" variant="detail" loading="eager" />
          <div><p className="table-lab-kicker">{formatEditorialKicker('A menu to share')}</p>
            <h2>{table.occasion}</h2>
            <p>Serve at {serveLabel} · {readLink ? 'Rehearsal link created' : recovery.kind === 'restored' ? 'No link restored' : 'No link created'}</p>
            <ul>{slots.map(dish => <li key={dish.id}>{dish.dish}{publisherEnabled
              ? ` · ${dish.portions} portions · ${formatShiftedServeTime(dish.bringBy, 0)}` : ''}</li>)}</ul>
            {reviewed && <div className="table-lab-share-tools">
              <div className="table-lab-actions">
                <button type="button" disabled={rendering} onClick={downloadCard}>{rendering ? 'Making the card…' : 'Download menu card'}</button>
                <button type="button" onClick={copyMenuText}>Copy menu text</button>
                <button type="button" disabled={sending} onClick={publishCard}>Publish reviewed card</button>
              </div>
              {readLink && (
                <FormField label="Last published read-only link">
                  <input readOnly value={readLink} />
                </FormField>
              )}
              <FormField label="Menu text">
                <textarea ref={shareTextInput} readOnly rows={4} value={menuShareText(reviewed, readLink)} />
              </FormField>
              <p>The image carries the menu only. Copy the text for the matching read-only link when available.</p>
            </div>}
          </div>
        </article>
      </>) : (
        <div className="table-lab-grid">
          <article className="table-lab-card" aria-labelledby="table-menu-title">
            <p className="table-lab-kicker">{guest ? `Guest view · ${guest}` : 'Host view · 01'}</p>
            <h2 id="table-menu-title">{table.occasion}</h2>
            <p>Serve at {serveLabel}. See which dishes are covered and which still need someone.</p>
            <MenuSuggestionRehearsal key={mode} state={menu} guest={guest} serveTime={serveTime} submit={submitSuggestion} />
            {!guest && <div className="table-lab-compose">
              <details>
                <summary>Edit the occasion</summary>
                <form onSubmit={saveOccasion}>
                  <FormField label="Gathering name">
                    <input name="occasion" required maxLength={60} defaultValue={table.occasion} />
                  </FormField>
                  <FormField label="Serve at">
                    <input name="serveTime" type="time" required defaultValue={serveTime} />
                  </FormField>
                  {signature && (
                    <FormField label="Jollof portions">
                      <input key={signature.revision} name="jollofPortions" type="number" min={1} max={40} required defaultValue={signature.portions} />
                    </FormField>
                  )}
                  <button type="submit">Save occasion</button>
                </form>
              </details>
              <details className="table-lab-lighter" onToggle={event => {
                if (!event.currentTarget.open) setLighterReview(null);
              }}>
                <summary ref={lighterSummary}>Less frying near serving</summary>
                <p>Keep your signature Jollof. Review an open dish before changing it. Dishes you or a guest have taken on stay as agreed.</p>
                {lighter.length > 0 ? <ul className="table-lab-directions">
                  {lighter.map(option => <li key={option.id}>
                    <h4>{option.title}</h4>
                    <p>{option.reason}</p>
                    <button type="button" onClick={() => setLighterReview(option)}>Review {option.to.dish}</button>
                  </li>)}
                </ul> : <p>No open frying dishes to swap. Nothing on your menu will change.</p>}
                {lighterReview && <div className="table-lab-oven">
                  <h4 tabIndex={-1} ref={lighterReviewTitle}>Review this swap</h4>
                  <p>{lighterReview.previous.dish} → <strong>{lighterReview.to.dish}</strong></p>
                  <p>{lighterReview.previous.portions} portions · Bring by {formatShiftedServeTime(lighterReview.previous.bringBy, 0)} · Still open to bring</p>
                  <p>Only this dish changes. This doesn’t share your draft.</p>
                  <div className="table-lab-actions">
                    <button type="button" onClick={() => {
                      const next = applyLighterMenuOption(table, lighterReview);
                      setLighterReview(null);
                      lighterSummary.current?.focus();
                      if (next !== table) keepDraft(next);
                      setNote(next === table ? 'That dish changed since review. Check the current menu.'
                        : `${lighterReview.to.dish} is on the draft. Other dishes are unchanged.`);
                    }}>Apply this swap</button>
                    <button type="button" onClick={() => { setLighterReview(null); lighterSummary.current?.focus(); }}>Keep my menu</button>
                  </div>
                </div>}
              </details>
              <section aria-labelledby="table-direction-title">
                <p className="table-lab-kicker">Choose the mood</p>
                <h3 id="table-direction-title">Three ways to set this table</h3>
                <p>Party Jollof and family dishes stay. We won’t swap a dish you or a guest has taken on.</p>
                <ul className="table-lab-directions">
                  {tableDirections.map((direction, index) => <li key={direction.id}>
                    <p className="table-lab-kicker">0{index + 1} / Menu edit</p>
                    <h4>{direction.title}</h4><p>{direction.note}</p>
                    <button type="button" onClick={() => {
                      const result = applyTableDirection(table, direction.id);
                      keepDraft(result.table);
                      setNote(result.keptCommitments.length
                        ? 'Kept commitments for ' + result.keptCommitments.join(' and ') + '. Open dishes follow your choice.'
                        : result.table === table ? 'This is already your menu.' : 'Menu updated. Jollof and your family dishes stay.');
                    }}>Choose {direction.title}</button>
                  </li>)}
                </ul>
              </section>
              <details>
                <summary>Add a family dish</summary>
                <form onSubmit={event => {
                  event.preventDefault();
                  const form = event.currentTarget;
                  const data = new FormData(form);
                  const result = addFamilyDish(table, String(data.get('dish')), Number(data.get('portions')), String(data.get('bringBy')));
                  if (result === table) {
                    setNote('Check the dish name, portions and time. This rehearsal fits up to 12 dishes.');
                  } else {
                    keepDraft(result);
                    form.reset();
                    setNote('Family dish added. It keeps its deadline without an invented recipe or timer.');
                  }
                }}>
                  <FormField label="Family dish name">
                    <input name="dish" required maxLength={60} />
                  </FormField>
                  <FormField label="Family portions">
                    <input name="portions" type="number" min={1} max={40} defaultValue={12} required />
                  </FormField>
                  <FormField label="Family bring by">
                    <input name="bringBy" type="time" defaultValue={serveTime} required />
                  </FormField>
                  <button type="submit">Add dish</button>
                </form>
              </details>
            </div>}
            <ul className="table-lab-rows">
              {slots.map(dish => {
                const choices = mode === 'host' ? courseRecipeChoices(table, dish.id, RECIPE_BY_ID) : [];
                const review = courseReview?.slotId === dish.id ? courseReview : null;
                return <li key={dish.id} aria-label={dish.dish}>
                  <h3>{dish.dish}</h3>
                  <p>{dish.portions} portions · {formatShiftedServeTime(dish.bringBy, 0)}</p>
                  <p className="table-lab-coverage">{coverageText[dish.coverage]}</p>
                  <div className="table-lab-actions">
                    {!guest ? (
                      <>
                        <details className="table-lab-dish-edit">
                          <summary>Edit {dish.dish}</summary>
                          <form key={dish.revision} onSubmit={event => {
                            event.preventDefault();
                            const values = new FormData(event.currentTarget);
                            const portions = Number(values.get('portions'));
                            const bringBy = String(values.get('bringBy'));
                            if (portions < 1 || portions > 40 || !Number.isInteger(portions)
                              || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(bringBy)) return;
                            const result = editDish(table, dish.id, { ...dish, portions, bringBy });
                            keepDraft(result);
                            setNote(result === table ? 'No dish changes.' : 'Dish updated. Only this dish may need reconfirmation.');
                          }}>
                            <FormField label="Portions">
                              <input name="portions" type="number" required min={1} max={40} defaultValue={dish.portions} />
                            </FormField>
                            <FormField label="Bring by">
                              <input ref={element => {
                                if (element) timeFields.current.set(dish.id,element);
                                else timeFields.current.delete(dish.id);
                              }} name="bringBy" type="time" required defaultValue={dish.bringBy} />
                            </FormField>
                            <button type="submit">Save dish</button>
                          </form>
                          {dish.id === 'side' && dish.coverage === 'open' && <button type="button"
                            onClick={() => keepDraft(assignOpenDishToHost(table, dish.id))}>Host will make the side</button>}
                        </details>
                        {choices.length > 0 && <details className="table-lab-dish-edit">
                          <summary>Change {dish.dish}</summary>
                          <form onSubmit={event => {
                            event.preventDefault();
                            const selected = new FormData(event.currentTarget).get('recipe');
                            const choice = choices.find(item => item.recipeId === selected);
                            if (!choice) return;
                            setCourseReview({ ...choice, slotId:dish.id, oldTitle:dish.dish, portions:dish.portions, bringBy:dish.bringBy });
                          }}>
                            <FormField label="Choose a Va Dunu recipe">
                              <select name="recipe" defaultValue="" required>
                                <option value="" disabled>Select one dish</option>
                                {choices.map(choice => <option key={choice.recipeId} value={choice.recipeId}>{choice.title}</option>)}
                              </select>
                            </FormField>
                            <button type="submit">Review dish change</button>
                          </form>
                          {review && <div className="table-lab-swap-review">
                            <h4 ref={courseReviewTitle} tabIndex={-1}>Review this dish</h4>
                            <p>{review.oldTitle} → {review.title}</p>
                            <p>Keeps {review.portions} portions and your {formatShiftedServeTime(review.bringBy, 0)} bring-by.</p>
                            <p>The new dish will be open for someone to bring.</p>
                            <button type="button" onClick={() => {
                              const next = applyCourseRecipeSwap(table, review, RECIPE_BY_ID);
                              setCourseReview(null);
                              pageTitle.current?.focus({ preventScroll:true });
                              if (next !== table) keepDraft(next);
                              setNote(next === table ? 'This dish changed after review. Review it again.'
                                : `${review.title} is on the draft. Other dishes are unchanged.`);
                            }}>Replace this dish</button>
                            <button type="button" onClick={event => {
                              event.currentTarget.closest('details')?.querySelector('summary')?.focus();
                              setCourseReview(null);
                            }}>Keep the original dish</button>
                          </div>}
                        </details>}
                      </>
                    ) : (
                      <>
                        {dish.coverage === 'open' && methodSlot !== dish.id &&
                          <button type="button" onClick={() => setMethodSlot(dish.id)}>I’ll bring this</button>}
                        {dish.coverage === 'open' && methodSlot === dish.id && <>
                          <button type="button" autoFocus onClick={() => takeAction(
                            { kind: 'claim', slotId: dish.id, revision: dish.revision, method: 'cook' },
                            'Dish covered. It’s in your cooking plan.')}>I’ll cook it</button>
                          <button type="button" onClick={() => takeAction(
                            { kind: 'claim', slotId: dish.id, revision: dish.revision, method: 'request-prepared' },
                            'Interest noted. No cook or order is confirmed.')}>I’d like a cook to make it</button>
                        </>}
                        {dish.mine && dish.coverage === 'needs-reconfirmation' && <button type="button" onClick={() =>
                          takeAction({ kind: 'reconfirm', slotId: dish.id, revision: dish.revision },
                            'Updated portions and time confirmed.')}>Reconfirm</button>}
                        {dish.mine && <button type="button" onClick={() =>
                          takeAction({ kind: 'release', slotId: dish.id }, 'Dish released and open again.')}>Release dish</button>}
                      </>
                    )}
                  </div>
                </li>;
              })}
            </ul>
          </article>
          <aside className="table-lab-card" aria-labelledby="table-prep-title">
            <p className="table-lab-kicker">Your kitchen · 02</p>
            <h2 id="table-prep-title">{guest ? `${guest}’s cooking plan` : 'Host’s cooking plan'}</h2>
            {ovenKey && <div className="table-lab-oven" aria-label="One-oven cookout">
              <h3>Give Jollof the oven first.</h3>
              <ChoiceField
                label="Rice passed its check and is out of the oven"
                checked={ovenOut === ovenKey}
                onChange={event => setOvenOut(event.target.checked ? ovenKey : null)}
              />
              <StatusNotice tone={ovenOut === ovenKey ? 'success' : 'warning'} compact role="status">
                {ovenOut === ovenKey ? 'Oven released for the Kelewele hold.' : 'Oven reserved for Party Jollof. Do not start the Kelewele hold yet.'}
              </StatusNotice>
            </div>}
            {!selections.length && !manualTasks.length && <p>No confirmed cooking assignments.</p>}
            <ul className="table-lab-rows">
              {selections.map((selection, index) => <li key={selection.slotKey}>
                <h3>{plan.dishes[index].recipe.title}</h3><p>{selection.portions} portions</p>
                <button type="button" onClick={() => onOpenRecipe(selection.recipeId, selection.portions ?? 1, 'scratch')}>Open recipe</button>
              </li>)}
              {manualTasks.map(task => <li key={task.slotId}><h3>{task.dish}</h3>
                <p>{task.portions} portions · Bring by {formatShiftedServeTime(task.bringBy, 0)}</p>
                <p>{task.reason === 'check-time' ? 'Check the serving time. No clock times estimated.' : 'Manual recipe. No groceries or timers estimated.'}</p>
                {task.recipeId && <button type="button"
                  onClick={() => task.recipeId && onOpenRecipe(task.recipeId, task.portions, 'scratch')}>Open recipe</button>}</li>)}
            </ul>
            <details>
              <summary>Fresh List · preview</summary>
              <p>This preview follows the menu. Your saved shopping list is separate.</p>
              <ul>{ingredientsForCook.map((line, index) => {
                const item = toFreshListItem({ name: line.name, sourceLabel: line.sourceDishes.join(', '),
                  quantity: null, unit: '', displayAmount: line.amountSummary, marketSection: line.marketSection,
                  weightGrams: line.weightGrams, volumeMl: line.volumeMl, countAmount: line.countAmount, countUnit: line.countUnit });
                return <li key={index}>{item.name} · {item.amountLabel}</li>;
              })}</ul>
            </details>
            <details>
              <summary>Dinner Clock · estimated plan</summary>
              <p>This is a timing estimate, not a check of equipment availability or a live timer.</p>
              {awaitingCook.length > 0 && <section className="table-lab-clock-hold" aria-labelledby="table-clock-hold-title">
                <h3 id="table-clock-hold-title">Awaiting a cook</h3>
                <p>No cook or pickup is confirmed. These dishes aren’t on the clock.</p>
                <ul>{awaitingCook.map(slot => <li key={slot.id}><strong>{slot.dish}</strong>{' · '}
                  {slot.portions} portions · Bring by {formatShiftedServeTime(slot.bringBy, 0)}</li>)}</ul>
              </section>}
              {(plan.phases.length > 0 || manualTasks.length > 0) && <ol>
                {plan.phases.map(phase => <li key={phase.id}>{clockLabel(phase.startBeforeServe)} · {phase.stepTitle}</li>)}
                {manualTasks.map(task => <li key={task.slotId}>{task.reason === 'check-time'
                  ? 'Check time' : formatShiftedServeTime(task.bringBy, 0)} · {task.dish} (manual)</li>)}
              </ol>}
            </details>
          </aside>
        </div>
      )}
    </section>
  );
}
