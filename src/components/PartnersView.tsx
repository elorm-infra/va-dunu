import { ArrowUpRight, Check } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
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
import { getHostingPilotConfig } from './hosting/hostingPilotConfig';
import { ToggleGroup } from './ToggleGroup';
import { FormField } from './ui/FormField';
import { StatusNotice } from './ui/StatusNotice';
import { currentUrl, writeHistoryStateKey } from '../utils/historyState';
import {
  CERTIFIED_PARTNERS,
  CHEF_STUDIO_CAPABILITIES,
  designFoundations,
  formatGatheringPlanText,
  GLOBAL_HUBS,
  HOSTING_PLAYBOOKS,
  HOSTING_SERVICES,
  hostingMenu,
  hostingSampleCities,
  hostingSamples,
  isSameGatheringPlan,
  type GlobalHub,
  type GlobalHubId,
  type HostingBrief,
  type HostingService,
} from '@va-dunu/core';

import './PartnersEditorial.css';

declare const __VA_DUNU_PILOT_HOST__: string;

const HostingPilot = __VA_DUNU_PILOT_HOST__
  ? lazy(() => import('./hosting/HostingPilot').then((m) => ({ default: m.HostingPilot })))
  : null;

interface PartnersViewProps {
  hub: GlobalHub;
  initialAudienceMode?: 'host' | 'studio';
  initialChefId?: string;
  onSelectRecipe?: (recipeId: string) => void;
}

type HostingReturn = {
  url: string;
  plan: LocalGatheringPlan;
};

const HOSTING_RETURN_KEY = 'vaDunuHostingReturnV1';

function readHostingReturn(): LocalGatheringPlan | null {
  if (typeof window === 'undefined') return null;
  const saved = window.history.state?.[HOSTING_RETURN_KEY] as Partial<HostingReturn> | undefined;
  if (!saved || saved.url !== currentUrl() || !saved.plan || typeof saved.plan !== 'object') {
    return null;
  }
  const { plan } = saved;
  if (
    !GLOBAL_HUBS.some((h) => h.id === plan.hubId) ||
    typeof plan.city !== 'string' ||
    typeof plan.guests !== 'number' ||
    !Number.isInteger(plan.guests) ||
    plan.guests < MIN_GUESTS ||
    plan.guests > MAX_GUESTS ||
    typeof plan.date !== 'string' ||
    !HOSTING_PLAYBOOKS.some((p) => p.id === plan.menuId) ||
    !HOSTING_SERVICES.some((s) => s.id === plan.service) ||
    typeof plan.plantForward !== 'boolean' ||
    typeof plan.needsStewBase !== 'boolean'
  ) {
    return null;
  }
  return plan;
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
  initialChefId,
  onSelectRecipe,
}: PartnersViewProps) {
  const pilotConfig = useMemo(() => getHostingPilotConfig(), []);
  const [pilotRole, setPilotRole] = useState<'host' | 'cook' | 'applicant' | null>(null);
  const [savedPlan, setSavedPlan] = useState(readGatheringPlan);
  const [returnPlan] = useState(readHostingReturn);
  const initialPlan = returnPlan ?? savedPlan;
  const [planHubId, setPlanHubId] = useState<GlobalHubId>(initialPlan?.hubId ?? hub.id);
  const planHub = GLOBAL_HUBS.find(item => item.id === planHubId) ?? hub;
  const [city, setCity] = useState(initialPlan?.city ?? '');
  const [guests, setGuests] = useState(initialPlan?.guests ?? 12);
  const [guestField, setGuestField] = useState(String(initialPlan?.guests ?? 12));
  const [guestBadInput, setGuestBadInput] = useState(false);
  const [guestError, setGuestError] = useState('');
  const [date, setDate] = useState(initialPlan?.date ?? '');
  const [menuId, setMenuId] = useState(initialPlan?.menuId ?? HOSTING_PLAYBOOKS[0].id);
  const [service, setService] = useState<HostingService>(initialPlan?.service ?? 'dropoff');
  const [plantForward, setPlantForward] = useState(initialPlan?.plantForward ?? false);
  const [needsStewBase, setNeedsStewBase] = useState(initialPlan?.needsStewBase ?? false);
  const [showPlan, setShowPlan] = useState(false);
  const [manualCopyRequest, setManualCopyRequest] = useState(0);
  const planHeading = useRef<HTMLHeadingElement>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const planTextArea = useRef<HTMLTextAreaElement>(null);
  const savePlanButton = useRef<HTMLButtonElement>(null);
  const guestInputRef = useRef<HTMLInputElement>(null);
  const [planNotice, setPlanNotice] = useState('');
  useEffect(() => {
    if (!returnPlan) return;
    writeHistoryStateKey(HOSTING_RETURN_KEY, null);
  }, [returnPlan]);

  useEffect(() => {
    if (!manualCopyRequest) return;
    planTextArea.current?.focus();
    planTextArea.current?.select();
  }, [manualCopyRequest]);

  const brief: HostingBrief = { hubId: planHub.id, city, guests, date, menuId, service, plantForward };
  const showMissingPiece = canMarkMissingPiece(brief);
  const guestValidation = validateGuestInput(guestField);
  const guestInputValid = !guestBadInput && guestValidation.valid;
  const missingPieceAmount = showMissingPiece && guestInputValid ? estimateMissingPiece(brief, planHub.defaultUnit) : null;
  const localPlan: LocalGatheringPlan = { ...brief, needsStewBase: showMissingPiece && needsStewBase };
  const planText = formatGatheringPlanText(localPlan, planHub.defaultUnit);
  const planTextVisible = showPlan && guestInputValid;
  const isSavedVersion = !!savedPlan && guestInputValid && !guestError && isSameGatheringPlan(localPlan, savedPlan);
  function jumpToHeading(heading: HTMLHeadingElement | null) {
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: 'start' });
  }
  function ensureValidGuests(): boolean {
    if (guestBadInput || guestInputRef.current?.validity.badInput) {
      setGuestBadInput(true);
      setGuestError(GUEST_INTEGER_ERROR);
      setPlanNotice('');
      guestInputRef.current?.focus();
      return false;
    }
    if (!guestValidation.valid) {
      setGuestError(guestValidation.error);
      setPlanNotice('');
      guestInputRef.current?.focus();
      return false;
    }
    return true;
  }
  function restoreSavedPlan() {
    if (!savedPlan) return;
    setPlanHubId(savedPlan.hubId);
    setCity(savedPlan.city);
    setGuests(savedPlan.guests);
    setGuestField(String(savedPlan.guests));
    setGuestBadInput(false);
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
  function togglePlanText() {
    if (planTextVisible) {
      setShowPlan(false);
      return;
    }
    if (!ensureValidGuests()) return;
    setShowPlan(true);
  }
  async function copyPlan() {
    if (!ensureValidGuests()) return;
    try {
      await navigator.clipboard.writeText(planText);
      setPlanNotice('Gathering plan copied.');
    } catch {
      offerPlanText('Automatic copy isn’t available. Copy the selected plan manually.');
    }
  }
  function savePlan() {
    if (!ensureValidGuests()) return;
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

  if (pilotRole && pilotConfig && HostingPilot) {
    return (
      <Suspense
        fallback={(
          <main id="main-content" tabIndex={-1} className="page-top-offset hosting-page">
            <div className="container">
              <p className="meta-line" role="status" aria-live="polite">
                Loading hosting pilot…
              </p>
            </div>
          </main>
        )}
      >
        <HostingPilot
          key={pilotRole}
          config={pilotConfig}
          role={pilotRole}
          onClose={() => setPilotRole(null)}
        />
      </Suspense>
    );
  }

  if (initialAudienceMode === 'studio') {
    return (
      <main id="main-content" tabIndex={-1} className="page-top-offset hosting-page">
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
          <section aria-labelledby="studio-intent-title">
            <p className="partners-edition-label">For independent cooks</p>
            <h2 id="studio-intent-title" className="hosting-section-title">What we’re building</h2>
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
    <main id="main-content" tabIndex={-1} className="page-top-offset hosting-page">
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
              <FormField className="planner-field" label="Region">
                <select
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
              </FormField>

              <FormField className="planner-field" label="City">
                <select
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
              </FormField>

              <FormField
                className="planner-field"
                id="hosting-guests"
                label="Guests"
                helper={GUEST_RANGE_HINT}
                error={guestError || undefined}
              >
                <input
                  ref={guestInputRef}
                  className="hosting-tabular measure-inline"
                  type="number"
                  min={MIN_GUESTS}
                  max={MAX_GUESTS}
                  step={1}
                  value={guestField}
                  inputMode="numeric"
                  onChange={(e) => {
                    const nextValue = e.target.value;
                    const isBad = e.target.validity.badInput;
                    setGuestField(nextValue);
                    setGuestBadInput(isBad);
                    if (isBad) return;
                    const result = validateGuestInput(nextValue);
                    if (result.valid) {
                      setGuests(result.value);
                      if (guestError) setGuestError('');
                    }
                  }}
                  onBlur={(e) => {
                    if (e.currentTarget.validity.badInput) {
                      setGuestBadInput(true);
                      setGuestError(GUEST_INTEGER_ERROR);
                      return;
                    }
                    setGuestBadInput(false);
                    const result = validateGuestInput(e.currentTarget.value);
                    setGuestError(result.valid ? '' : result.error);
                  }}
                />
              </FormField>

              <FormField className="planner-field" label="Date (optional)">
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </FormField>
            </div>

            <div className="hosting-subsection">
              <h3 id="hosting-service-heading" className="hosting-subsection-title">How would you like to host?</h3>
              <ToggleGroup<HostingService>
                className="hosting-choice-grid"
                optionClassName="hosting-choice-tile"
                activeClassName="is-selected"
                ariaLabelledBy="hosting-service-heading"
                value={service}
                onChange={(nextService) => {
                  setService(nextService);
                  if (!canMarkMissingPiece({ menuId, service: nextService })) setNeedsStewBase(false);
                }}
                options={HOSTING_SERVICES.map((s) => ({
                  value: s.id,
                  label: (
                    <>
                      <span className="hosting-choice-head">
                        <strong>{s.label}</strong>
                        <span className="hosting-choice-dot" aria-hidden="true" />
                      </span>
                      <span className="hosting-choice-desc">{s.description}</span>
                    </>
                  ),
                }))}
              />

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

            <ToggleGroup<string>
              className="hosting-playbook-grid"
              optionClassName="hosting-playbook-card"
              activeClassName="is-selected"
              ariaLabelledBy="hosting-table"
              value={menuId}
              onChange={(nextMenuId) => {
                setMenuId(nextMenuId);
                if (!canMarkMissingPiece({ menuId: nextMenuId, service })) setNeedsStewBase(false);
              }}
              options={HOSTING_PLAYBOOKS.map((p) => ({
                value: p.id,
                label: (
                  <>
                    <span className="hosting-playbook-media">
                      <DishImage src={p.image} alt="" variant="card" loading="lazy" />
                    </span>
                    <span className="hosting-playbook-body">
                      <strong>{p.title}</strong>
                      <span><span className="measure-inline-subtle">{p.guestRange.join('–')} guests</span> suggested</span>
                    </span>
                  </>
                ),
              }))}
            />

            {menu && (
              <div className="hosting-menu-detail">
                <div className="hosting-menu-detail-head">
                  <h3>{menu.title}</h3>
                  <span className="hosting-tabular hosting-menu-range">
                    Suggested for <span className="measure-inline-subtle">{menu.guestRange.join('–')} guests</span>
                  </span>
                </div>
                {guestInputValid && (guests < menu.guestRange[0] || guests > menu.guestRange[1]) && (
                  <StatusNotice tone="warning" role="status">
                    Adjust this menu for your guest count before cooking.
                  </StatusNotice>
                )}
                <ul className="hosting-dish-list">
                  {menu.dishes.map((d, i) => (
                    <li key={i}>
                      {d.recipeId ? (
                        <a
                          className="hosting-dish-link"
                          href={`#/recipe/${d.recipeId}`}
                          onClick={(event) => {
                            if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
                            writeHistoryStateKey(HOSTING_RETURN_KEY, {
                              url: currentUrl(),
                              plan: localPlan,
                            } satisfies HostingReturn);
                            if (onSelectRecipe && d.recipeId) {
                              event.preventDefault();
                              onSelectRecipe(d.recipeId);
                            }
                          }}
                        >
                          <span>{d.name}</span>
                          <span aria-hidden="true">→</span>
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
              <p>
                {menu?.title ?? 'Choose a menu'} <span aria-hidden="true">·</span>{' '}
                {guestInputValid ? (
                  <span className="hosting-tabular measure-inline-subtle-on-forest">{guests} guests</span>
                ) : (
                  <span className="hosting-plan-cover-status">Guest count needed</span>
                )}
              </p>
            </header>

            <div className="hosting-plan-paper">
              <p className="hosting-rail-copy">
                This is a plan, not a booking. Saving keeps it in this browser. Nothing is sent to a cook.
              </p>
              {!guestInputValid && (
                <p className="hosting-plan-validation-notice" role="status">
                  Fix the guest count to save, copy, or view plan text.
                </p>
              )}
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
                  {!guestInputValid ? (
                    <p>Enter a valid guest count to estimate this batch.</p>
                  ) : missingPieceAmount ? (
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
                      {localPlan.needsStewBase && <Check size={designFoundations.icon.size.md} aria-hidden="true" />}
                      Add sourcing note
                    </button>
                    <a
                      href={`#/recipe/${MISSING_PIECE_BASE_ID}`}
                      onClick={(event) => {
                        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
                        writeHistoryStateKey(HOSTING_RETURN_KEY, {
                          url: currentUrl(),
                          plan: localPlan,
                        } satisfies HostingReturn);
                        if (onSelectRecipe) {
                          event.preventDefault();
                          onSelectRecipe(MISSING_PIECE_BASE_ID);
                        }
                      }}
                    >
                      Make the base <ArrowUpRight size={designFoundations.icon.size.sm} aria-hidden="true" />
                    </a>
                  </div>
                  <p>{localPlan.needsStewBase ? 'Included when you copy this plan. Nothing has been ordered.' : 'A note for you. Nothing is sent to a supplier.'}</p>
                </section>
              )}
              {savedPlan && (
                <p className="hosting-plan-saved">{isSavedVersion ? 'Saved on this device' : 'Unsaved edits · Your saved version is unchanged'}</p>
              )}

              <div className="hosting-plan-actions">
                <button type="button" className="btn-primary" ref={savePlanButton} aria-disabled={isSavedVersion || !guestInputValid} onClick={savePlan}>
                  {isSavedVersion ? 'Plan saved' : savedPlan ? 'Save changes' : 'Save on this device'}
                </button>
                <button type="button" className="btn-secondary" aria-disabled={!guestInputValid} onClick={() => void copyPlan()}>Copy plan</button>
              </div>
              <div className="hosting-plan-tools">
                <button type="button" aria-expanded={planTextVisible} aria-controls="hosting-plan-text" onClick={togglePlanText}>
                  {planTextVisible ? 'Hide plan text' : 'View plan text'}
                </button>
                {savedPlan && !isSavedVersion && <button type="button" onClick={restoreSavedPlan}>Restore saved version</button>}
                {savedPlan && <button type="button" onClick={removeSavedPlan}>Remove saved plan</button>}
              </div>
              <div id="hosting-plan-text" hidden={!planTextVisible}>
                <FormField label="Gathering plan" hideLabel>
                  <textarea readOnly rows={8}
                    className="hosting-brief-textarea" value={guestInputValid ? planText : ''} ref={planTextArea} />
                </FormField>
              </div>
              <div className="hosting-plan-notice" aria-live="polite">
                {planNotice && (
                  <StatusNotice tone="neutral" role="status">
                    {planNotice}
                  </StatusNotice>
                )}
              </div>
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
                        <a
                          className="hosting-cook-card-link"
                          href={`#/partners/chef/${encodeURIComponent(p.id)}`}
                        >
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
                        </a>
                      </article>
                    ))}
                  </div>
                ) : (
                  <StatusNotice tone="neutral" role="none">
                    {city
                      ? 'No example profiles match these preferences. Change your service, city or guest count to explore.'
                      : 'Choose a city to explore example profiles.'}
                  </StatusNotice>
                )}
              </section>
            </div>
          )}
      </div>
    </main>
  );
}
