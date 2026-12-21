import { ArrowUpRight, Check } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CookoutDayCard } from './hosting/CookoutDayCard';
import { DishImage } from './DishImage';
import { GATHERING_PLAN_KEY, readGatheringPlan, type LocalGatheringPlan } from './hosting/localGatheringPlan';
import {
  GUEST_INTEGER_ERROR,
  GUEST_RANGE_HINT,
  MAX_GUESTS,
  MIN_GUESTS,
  validateGuestInput,
} from './hosting/guestValidation';
import { MISSING_PIECE_BASE_ID, MISSING_PIECE_BASE_NAME, canMarkMissingPiece, estimateMissingPiece } from './hosting/missingPiece';
import { HostingPilot, getHostingPilotConfig } from './hosting/HostingPilot';
import { GLOBAL_HUBS } from '../data/commerce';
import { CERTIFIED_PARTNERS } from '../data/partners';
import type { RouteStudioTab } from '../utils/routes';
import { HOSTING_PLAYBOOKS } from '../data/playbooks';
import type { CartItem, GlobalHub, GlobalHubId, ShoppingItem } from '../types/cookbook';
import {
  CHEF_STUDIO_CAPABILITIES,
  HOSTING_SERVICES,
  hostingBriefSummary,
  hostingMenu,
  hostingSampleCities,
  hostingSamples,
  type HostingBrief,
  type HostingService,
} from '../../packages/core/src/hosting/preview';

import './PartnersEditorial.css';

export type PartnerStudioTab = RouteStudioTab;
const studioPreviewLabels: Record<PartnerStudioTab, string> = {
  bookings: 'Bookings & customers',
  wholesale: 'Wholesale & equipment',
  kits: 'Freshness kits',
  kitchens: 'Kitchen access',
  tiers: 'Professional tiers',
};

interface PartnersViewProps {
  hub: GlobalHub;
  initialAudienceMode?: 'host' | 'studio';
  initialStudioTab?: PartnerStudioTab;
  initialChefId?: string;
  orderRefreshNonce?: number;
  onAddToCart: (item: Omit<CartItem, 'id'>) => void;
  onAddItemsToMarket: (items: Omit<ShoppingItem, 'id' | 'checked'>[]) => void;
}

function AsankaGroovesSvg() {
  return (
    <svg
      className="hosting-asanka-grooves"
      viewBox="0 0 420 260"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      {[72, 114, 156, 198, 240].map((r, idx) => (
        <circle
          key={r}
          cx="360"
          cy="34"
          r={r}
          stroke="currentColor"
          strokeWidth={idx % 2 === 0 ? 1.15 : 0.85}
          strokeOpacity={Math.max(0.03, 0.1 - idx * 0.014)}
          strokeDasharray={idx === 2 ? '8 6' : undefined}
        />
      ))}
    </svg>
  );
}

export function PartnersView({
  hub,
  initialAudienceMode = 'host',
  initialStudioTab,
  initialChefId,
}: PartnersViewProps) {
  const pilotConfig = useMemo(() => getHostingPilotConfig(), []);
  const [pilotRole, setPilotRole] = useState<'host' | 'cook' | 'applicant' | null>(null);
  const [savedPlan, setSavedPlan] = useState(readGatheringPlan);
  const [planHubId, setPlanHubId] = useState<GlobalHubId>(savedPlan?.hubId ?? hub.id);
  const planHub = GLOBAL_HUBS.find(item => item.id === planHubId) ?? hub;
  const [city, setCity] = useState(savedPlan?.city ?? '');
  const [guests, setGuests] = useState(savedPlan?.guests ?? 12);
  const [guestField, setGuestField] = useState(String(savedPlan?.guests ?? 12));
  const [guestError, setGuestError] = useState('');
  const [date, setDate] = useState(savedPlan?.date ?? '');
  const [menuId, setMenuId] = useState(savedPlan?.menuId ?? HOSTING_PLAYBOOKS[0].id);
  const [service, setService] = useState<HostingService>(savedPlan?.service ?? 'dropoff');
  const [plantForward, setPlantForward] = useState(savedPlan?.plantForward ?? false);
  const [needsStewBase, setNeedsStewBase] = useState(savedPlan?.needsStewBase ?? false);
  const [showPlan, setShowPlan] = useState(false);
  const [manualCopyRequest, setManualCopyRequest] = useState(0);
  const planHeading = useRef<HTMLHeadingElement>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const planTextArea = useRef<HTMLTextAreaElement>(null);
  const savePlanButton = useRef<HTMLButtonElement>(null);
  const guestInputRef = useRef<HTMLInputElement>(null);
  const [planNotice, setPlanNotice] = useState('');
  useEffect(() => {
    if (!manualCopyRequest) return;
    planTextArea.current?.focus();
    planTextArea.current?.select();
  }, [manualCopyRequest]);

  const brief: HostingBrief = { hubId: planHub.id, city, guests, date, menuId, service, plantForward };
  const showMissingPiece = canMarkMissingPiece(brief);
  const missingPieceAmount = showMissingPiece ? estimateMissingPiece(brief, planHub.defaultUnit) : null;
  const localPlan: LocalGatheringPlan = { ...brief, needsStewBase: showMissingPiece && needsStewBase };
  const planText = hostingBriefSummary(brief) + (localPlan.needsStewBase
    ? `
Still to source: ${MISSING_PIECE_BASE_NAME} for Party Jollof${missingPieceAmount ? ` (recipe estimate: ${missingPieceAmount} for ${guests} guests)` : ''}. Not ordered.`
    : '');
  const guestValidation = validateGuestInput(guestField);
  const isSavedVersion = !!savedPlan && guestValidation.valid && !guestError && (Object.keys(localPlan) as (keyof LocalGatheringPlan)[])
    .every(key => localPlan[key] === savedPlan[key]);
  function jumpToHeading(heading: HTMLHeadingElement | null) {
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: 'start' });
  }
  function restoreSavedPlan() {
    if (!savedPlan) return;
    setPlanHubId(savedPlan.hubId);
    setCity(savedPlan.city);
    setGuests(savedPlan.guests);
    setGuestField(String(savedPlan.guests));
    setGuestError('');
    setDate(savedPlan.date);
    setMenuId(savedPlan.menuId);
    setService(savedPlan.service);
    setPlantForward(savedPlan.plantForward);
    setNeedsStewBase(savedPlan.needsStewBase);
    setPlanNotice('Saved version restored.');
    jumpToHeading(reviewHeading.current);
  }
  function offerPlanText(notice: string) {
    setShowPlan(true);
    setManualCopyRequest(n => n + 1);
    setPlanNotice(notice);
  }
  async function copyPlan() {
    try {
      await navigator.clipboard.writeText(planText);
      setPlanNotice('Gathering plan copied.');
    } catch {
      offerPlanText('Automatic copy isn’t available. Copy the selected plan manually.');
    }
  }
  function savePlan() {
    if (guestInputRef.current?.validity.badInput) {
      setGuestError(GUEST_INTEGER_ERROR);
      guestInputRef.current.focus();
      return;
    }
    if (!guestValidation.valid) {
      setGuestError(guestValidation.error);
      guestInputRef.current?.focus();
      return;
    }
    if (isSavedVersion) return;
    try {
      window.localStorage.setItem(GATHERING_PLAN_KEY, JSON.stringify(localPlan));
      setSavedPlan(localPlan);
      setPlanNotice('Gathering plan saved on this device.');
    } catch {
      offerPlanText('This browser couldn’t save the plan. Copy the selected text to keep these changes.');
    }
  }
  function removeSavedPlan() {
    try {
      window.localStorage.removeItem(GATHERING_PLAN_KEY);
      setSavedPlan(null);
      setPlanNotice('Saved plan removed. The open plan hasn’t changed.');
      savePlanButton.current?.focus();
    } catch {
      setPlanNotice('This browser couldn’t remove the saved plan.');
    }
  }
  const menu = hostingMenu(menuId);
  const matches = hostingSamples(brief);
  const linkedCook = initialChefId ? CERTIFIED_PARTNERS.find(({ id }) => id === initialChefId) : undefined;
  const activeService = HOSTING_SERVICES.find((s) => s.id === service) ?? HOSTING_SERVICES[0];

  if (pilotRole && pilotConfig) {
    return (
      <HostingPilot
        key={pilotRole}
        config={pilotConfig}
        role={pilotRole}
        onClose={() => setPilotRole(null)}
      />
    );
  }

  if (initialAudienceMode === 'studio') {
    return (
      <main className="page-top-offset hosting-page">
        <section className="hosting-hero-band partners-studio-front">
          <div className="container hosting-hero-inner">
            <AsankaGroovesSvg />
            <a href="#/partners" className="hosting-back-link">
              ← Back to Hosting
            </a>
            <p className="hosting-kicker">Va Dunu · Chef Studio</p>
            <h1 className="hosting-hero-title">Chef Studio</h1>
            <p className="hosting-hero-lead">
              A place for independent cooks to manage enquiries, plan service, and bring customers back to the table.
            </p>
            <p className="hosting-hero-note">
              {pilotConfig ? 'Access is by invitation.' : 'Professional access isn’t open to the public.'}
            </p>
            {pilotConfig && (
              <div className="hosting-hero-actions">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => setPilotRole('cook')}
                >
                  Invited cook sign in
                </button>
                <button
                  type="button"
                  className="btn-secondary hosting-hero-secondary-btn"
                  onClick={() => setPilotRole('applicant')}
                >
                  Invited applicant sign in
                </button>
              </div>
            )}
          </div>
        </section>

        <div className="container hosting-studio-body">
          {initialStudioTab && (
            <section className="hosting-paper-card" aria-labelledby="linked-studio-area" style={{ marginBottom: '1rem' }}>
              <h2 id="linked-studio-area" className="hosting-card-title">{studioPreviewLabels[initialStudioTab]} preview</h2>
              <p className="hosting-card-copy">This is an overview. These tools are not open to the public.</p>
            </section>
          )}
          <section aria-labelledby="studio-intent-title">
            <p className="partners-edition-label">For independent cooks</p>
            <h2 id="studio-intent-title" className="hosting-section-title">What we’re building</h2>
            <nav className="partners-studio-previews" aria-label="Chef Studio previews">
              <a href="#/partners/studio" aria-current={!initialStudioTab ? 'page' : undefined}>Overview</a>
              {(Object.keys(studioPreviewLabels) as PartnerStudioTab[]).map(tab => (
                <a key={tab} href={`#/partners/studio/${tab}`} aria-current={tab === initialStudioTab ? 'page' : undefined}>
                  {studioPreviewLabels[tab]}
                </a>
              ))}
            </nav>
            <ol className="partners-studio-index">
              {CHEF_STUDIO_CAPABILITIES.map((item, index) => (
                <li key={item.title}>
                  <span aria-hidden="true">0{index + 1}</span>
                  <div><h3 className="hosting-card-title">{item.title}</h3><p className="hosting-card-copy">{item.description}</p></div>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="page-top-offset hosting-page">
      <section className="partners-front-door container" aria-labelledby="partners-host-title">
        <div className="partners-feature">
          <div className="partners-feature-copy">
            <AsankaGroovesSvg />
            {linkedCook && <a href="#/partners" className="hosting-back-link">← Back to Hosting</a>}
            <p className="partners-edition-label">Va Dunu / At the table</p>
            <h1 id="partners-host-title">{linkedCook?.kitchenName || 'Good food. Great company.'}</h1>
            <p className="partners-feature-lead">
              {linkedCook
                ? `Example kitchen · ${linkedCook.city} · ${linkedCook.featuredDishes.join(' · ')}`
                : 'Start with the occasion. Build a Ghanaian menu for the people you’re bringing together.'}
            </p>
            <p className="partners-preview-note">Planning preview · Bookings aren’t open.</p>
            <div className="partners-feature-actions">
              <button type="button" className="btn-primary" onClick={() => jumpToHeading(planHeading.current)}>Plan a gathering <span aria-hidden="true">↓</span></button>
              {pilotConfig && <button type="button" className="hosting-hero-secondary-btn btn-secondary" onClick={() => setPilotRole('host')}>Invited host sign in</button>}
            </div>
          </div>
          <figure className="partners-feature-photo">
            <DishImage
              src={`${import.meta.env.BASE_URL}images/hero-ghana-table.jpg`}
              alt="A spread of Ghanaian dishes on a shared table"
              variant="detail"
              loading="eager"
            />
            <figcaption>Gathering inspiration · Not a bookable menu</figcaption>
          </figure>
        </div>
        <div className="partners-cook-entry">
          <div><p className="partners-edition-label">For independent cooks</p><h2>Chef Studio</h2></div>
          <p>See what we’re building for the cooks who make the gathering happen.</p>
          <a className="btn-secondary" href="#/partners/studio">Explore Chef Studio <span aria-hidden="true">→</span></a>
        </div>
      </section>

      {/* Asymmetric 2-Column Editorial Workbench */}
      <div className="container hosting-workbench">
        <div className="hosting-workbench-main">
          {/* 1. Gathering Details */}
          <section className="hosting-section" aria-labelledby="hosting-plan">
            <div className="hosting-section-head">
              <span className="hosting-step-num" aria-hidden="true">01</span>
              <div>
                <h2 ref={planHeading} tabIndex={-1} id="hosting-plan" className="hosting-section-title">
                  Start with the gathering
                </h2>
                <p className="hosting-section-sub">
                  Set your region, table size, and preferred hosting format.
                </p>
              </div>
            </div>

            <div className="hosting-fields-grid">
              <label className="planner-field">
                <span className="hosting-field-label">Region</span>
                <select
                  className="input-control"
                  value={planHub.id}
                  onChange={(e) => {
                    setPlanHubId(e.target.value as GlobalHubId);
                    setCity('');
                  }}
                >
                  {GLOBAL_HUBS.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="planner-field">
                <span className="hosting-field-label">City</span>
                <select
                  className="input-control"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                >
                  <option value="">Choose a city</option>
                  {hostingSampleCities(planHub.id).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>

              <div className="planner-field">
                <label className="hosting-field-label" htmlFor="hosting-guests">Guests</label>
                <input
                  ref={guestInputRef}
                  id="hosting-guests"
                  className="input-control hosting-tabular measure-inline"
                  type="number"
                  min={MIN_GUESTS}
                  max={MAX_GUESTS}
                  step={1}
                  value={guestField}
                  inputMode="numeric"
                  aria-describedby={guestError ? 'hosting-guests-hint hosting-guests-error' : 'hosting-guests-hint'}
                  aria-invalid={guestError ? true : undefined}
                  onChange={(e) => {
                    const nextValue = e.target.value;
                    setGuestField(nextValue);
                    if (e.target.validity.badInput) return;
                    const result = validateGuestInput(nextValue);
                    if (result.valid) {
                      setGuests(result.value);
                      if (guestError) setGuestError('');
                    }
                  }}
                  onBlur={(e) => {
                    if (e.currentTarget.validity.badInput) {
                      setGuestError(GUEST_INTEGER_ERROR);
                      return;
                    }
                    const result = validateGuestInput(e.currentTarget.value);
                    setGuestError(result.valid ? '' : result.error);
                  }}
                />
                <span id="hosting-guests-hint" className="hosting-field-hint">{GUEST_RANGE_HINT}</span>
                {guestError && (
                  <p id="hosting-guests-error" className="hosting-field-error" role="alert">
                    {guestError}
                  </p>
                )}
              </div>

              <label className="planner-field">
                <span className="hosting-field-label">Date (optional)</span>
                <input
                  className="input-control"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </label>
            </div>

            <div className="hosting-subsection">
              <h3 className="hosting-subsection-title">How would you like to host?</h3>
              <div className="hosting-choice-grid">
                {HOSTING_SERVICES.map((s) => {
                  const selected = service === s.id;
                  return (
                    <button
                      type="button"
                      key={s.id}
                      aria-pressed={selected}
                      onClick={() => {
                        setService(s.id);
                        if (!canMarkMissingPiece({ menuId, service: s.id })) setNeedsStewBase(false);
                      }}
                      className={`hosting-choice-tile${selected ? ' is-selected' : ''}`}
                    >
                      <span className="hosting-choice-head">
                        <strong>{s.label}</strong>
                        <span className="hosting-choice-dot" aria-hidden="true" />
                      </span>
                      <span className="hosting-choice-desc">{s.description}</span>
                    </button>
                  );
                })}
              </div>

              <label className="hosting-checkbox-row">
                <input
                  type="checkbox"
                  checked={plantForward}
                  onChange={(e) => setPlantForward(e.target.checked)}
                />
                <span>Include plant-forward options</span>
              </label>
            </div>
          </section>

          <hr className="hosting-divider" />

          {/* 2. Set Your Table */}
          <section className="hosting-section" aria-labelledby="hosting-table">
            <div className="hosting-section-head">
              <span className="hosting-step-num" aria-hidden="true">02</span>
              <div>
                <h2 id="hosting-table" className="hosting-section-title">
                  Set your table
                </h2>
                <p className="hosting-section-sub">
                  Choose an example menu. Recipes open in a new tab so you don’t lose your plan.
                </p>
              </div>
            </div>

            <div className="hosting-playbook-grid">
              {HOSTING_PLAYBOOKS.map((p) => {
                const selected = menuId === p.id;
                return (
                  <button
                    type="button"
                    key={p.id}
                    aria-pressed={selected}
                    onClick={() => {
                      setMenuId(p.id);
                      if (!canMarkMissingPiece({ menuId: p.id, service })) setNeedsStewBase(false);
                    }}
                    className={`hosting-playbook-card${selected ? ' is-selected' : ''}`}
                  >
                    <span className="hosting-playbook-media">
                      <DishImage src={p.image} alt="" variant="card" loading="lazy" />
                    </span>
                    <span className="hosting-playbook-body">
                      <strong>{p.title}</strong>
                      <span><span className="measure-inline-subtle">{p.guestRange.join('–')} guests</span> suggested</span>
                    </span>
                  </button>
                );
              })}
            </div>

            {menu && (
              <div className="hosting-menu-detail">
                <div className="hosting-menu-detail-head">
                  <h3>{menu.title}</h3>
                  <span className="hosting-tabular hosting-menu-range">
                    Suggested for <span className="measure-inline-subtle">{menu.guestRange.join('–')} guests</span>
                  </span>
                </div>
                {(guests < menu.guestRange[0] || guests > menu.guestRange[1]) && (
                  <p className="hosting-callout-warning">
                    Adjust this menu for your guest count before cooking.
                  </p>
                )}
                <ul className="hosting-dish-list">
                  {menu.dishes.map((d, i) => (
                    <li key={i}>
                      {d.recipeId ? (
                        <a className="hosting-dish-link" href={`#/recipe/${d.recipeId}`} target="_blank" rel="noopener">
                          <span>{d.name}</span>
                          <span aria-hidden="true">↗</span>
                        </a>
                      ) : (
                        <span className="hosting-dish-plain">{d.name}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

        </div>

        <aside className="hosting-workbench-rail" aria-labelledby="hosting-review">
          <section className="hosting-brief-card">
            <header className="hosting-plan-cover">
              <p className="hosting-rail-kicker">03 · At the table</p>
              <h2 ref={reviewHeading} tabIndex={-1} id="hosting-review">Your gathering plan</h2>
              <p>{menu?.title ?? 'Choose a menu'} <span aria-hidden="true">·</span> <span className="hosting-tabular measure-inline-subtle-on-forest">{guests} guests</span></p>
            </header>

            <div className="hosting-plan-paper">
              <p className="hosting-rail-copy">
                This is a plan, not a booking. Saving keeps it in this browser. Nothing is sent to a cook.
              </p>
              <dl className="hosting-brief-summary">
                <div><dt>Where</dt><dd>{city ? `${city}, ${planHub.name}` : `${planHub.name} · City to be decided`}</dd></div>
                <div><dt>When</dt><dd>{date || 'Date to be decided'}</dd></div>
                <div><dt>Format</dt><dd>{activeService.label}</dd></div>
              </dl>
              {plantForward && <p className="hosting-plan-diet">Plant-forward preference noted. It doesn’t change the example menu. Check ingredients for allergies.</p>}
              {showMissingPiece && (
                <section className="hosting-missing-piece" aria-labelledby="hosting-missing-piece-title">
                  <p className="hosting-rail-kicker">The Missing Piece · Pantry</p>
                  <h3 id="hosting-missing-piece-title">{MISSING_PIECE_BASE_NAME}</h3>
                  <p>The base for your Party Jollof. Leave yourself a sourcing note or make it from scratch.</p>
                  {missingPieceAmount ? (
                    <p className="hosting-missing-piece-amount">
                      <strong className="hosting-tabular">{missingPieceAmount}</strong> estimated for {guests} guests
                    </p>
                  ) : <p>Check the recipe before sizing this batch.</p>}
                  <div className="hosting-missing-piece-actions">
                    <button type="button" className="btn-secondary" aria-pressed={localPlan.needsStewBase}
                      onClick={() => {
                        setNeedsStewBase(!localPlan.needsStewBase);
                        setPlanNotice(localPlan.needsStewBase ? 'Sourcing note removed.' : 'Sourcing note added to your open plan.');
                      }}>
                      {localPlan.needsStewBase && <Check size={16} aria-hidden="true" />}
                      Add sourcing note
                    </button>
                    <a href={`#/recipe/${MISSING_PIECE_BASE_ID}`} target="_blank" rel="noopener">
                      Make the base <ArrowUpRight size={14} aria-hidden="true" /><span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  </div>
                  <p>{localPlan.needsStewBase ? 'Included when you copy this plan. Nothing has been ordered.' : 'A note for you. Nothing is sent to a supplier.'}</p>
                </section>
              )}
              {savedPlan && (
                <p className="hosting-plan-saved">{isSavedVersion ? 'Saved on this device' : 'Unsaved edits · Your saved version is unchanged'}</p>
              )}

              <div className="hosting-plan-actions">
                <button type="button" className="btn-primary" ref={savePlanButton} aria-disabled={isSavedVersion} onClick={savePlan}>
                  {isSavedVersion ? 'Plan saved' : savedPlan ? 'Save changes' : 'Save on this device'}
                </button>
                <button type="button" className="btn-secondary" onClick={() => void copyPlan()}>Copy plan</button>
              </div>
              <div className="hosting-plan-tools">
                <button type="button" aria-expanded={showPlan} aria-controls="hosting-plan-text" onClick={() => setShowPlan(v => !v)}>
                  {showPlan ? 'Hide plan text' : 'View plan text'}
                </button>
                {savedPlan && !isSavedVersion && <button type="button" onClick={restoreSavedPlan}>Restore saved version</button>}
                {savedPlan && <button type="button" onClick={removeSavedPlan}>Remove saved plan</button>}
              </div>
              <div id="hosting-plan-text" hidden={!showPlan}>
                <textarea aria-label="Gathering plan" readOnly rows={8}
                  className="input-control hosting-brief-textarea" value={planText} ref={planTextArea} />
              </div>
              <p className="hosting-plan-notice" role="status">{planNotice}</p>
              {service === 'cook' && menuId === 'HP-01' && <CookoutDayCard key={date} />}
            </div>
          </section>
        </aside>

          {/* 3. Illustrative Cooks */}
          {service !== 'cook' && (
            <div className="hosting-workbench-examples">
              <hr className="hosting-divider" />
              <section className="hosting-section" aria-labelledby="hosting-cooks">
                <div className="hosting-section-head">
                  <span className="hosting-step-num" aria-hidden="true">04</span>
                  <div>
                    <h2 id="hosting-cooks" className="hosting-section-title">
                      Explore what a cook could offer
                    </h2>
                    <p className="hosting-section-sub">
                      Example kitchens, not available suppliers.
                    </p>
                  </div>
                </div>

                {matches.length > 0 ? (
                  <div className="hosting-cooks-grid">
                    {matches.map((p) => (
                      <article key={p.id} className="hosting-cook-card">
                        <div className="hosting-cook-media">
                          <DishImage src={p.image} alt="" variant="card" loading="lazy" />
                        </div>
                        <div className="hosting-cook-body">
                          <p className="hosting-cook-eyebrow">Example profile · {p.city}</p>
                          <h3>{p.kitchenName}</h3>
                          <p className="hosting-cook-dishes">{p.dishes.join(' · ')}</p>
                          <p className="hosting-cook-capacity hosting-tabular">
                            Example capacity: <span className="measure-inline-subtle">{p.capacity} guests</span>
                          </p>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="hosting-empty-notice">
                    <p>
                      {city
                        ? 'No example profiles match these preferences. Change your service, city or guest count to explore.'
                        : 'Choose a city to explore example profiles.'}
                    </p>
                  </div>
                )}
              </section>
            </div>
          )}
      </div>
    </main>
  );
}
