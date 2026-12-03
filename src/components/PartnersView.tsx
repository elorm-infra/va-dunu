import { useMemo, useState } from 'react';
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
  onChangeHub: (hubId: GlobalHubId) => void;
  onSelectRecipe: (id: string) => void;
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
  onChangeHub,
  onSelectRecipe,
}: PartnersViewProps) {
  const pilotConfig = useMemo(() => getHostingPilotConfig(), []);
  const [pilotRole, setPilotRole] = useState<'host' | 'cook' | 'applicant' | null>(null);
  const [city, setCity] = useState('');
  const [guests, setGuests] = useState(12);
  const [date, setDate] = useState('');
  const [menuId, setMenuId] = useState(HOSTING_PLAYBOOKS[0].id);
  const [service, setService] = useState<HostingService>('dropoff');
  const [plantForward, setPlantForward] = useState(false);
  const [showPlan, setShowPlan] = useState(false);

  const brief: HostingBrief = { hubId: hub.id, city, guests, date, menuId, service, plantForward };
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
        <section className="hosting-hero-band">
          <div className="container hosting-hero-inner">
            <AsankaGroovesSvg />
            <a href="#/partners" className="hosting-back-link">
              ← Back to Hosting
            </a>
            <p className="hosting-kicker">Va Dunu · Chef Studio</p>
            <h1 className="hosting-hero-title">Chef Studio</h1>
            <p className="hosting-hero-lead">
              Build a thriving culinary business with Va Dunu.
            </p>
            <p role="status" className="hosting-hero-note">
              Professional access requires an invitation and verified business account.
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
          <div className="hosting-capability-grid">
            {CHEF_STUDIO_CAPABILITIES.map((item) => (
              <article key={item.title} className="hosting-paper-card">
                <h2 className="hosting-card-title">{item.title}</h2>
                <p className="hosting-card-copy">{item.description}</p>
              </article>
            ))}
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="page-top-offset hosting-page">
      {/* Full-bleed Volta Forest Opening Band with Kpando Asanka Grooves */}
      <section className="hosting-hero-band">
        <div className="container hosting-hero-inner">
          <AsankaGroovesSvg />
          <p className="hosting-kicker">Va Dunu Hosting</p>
          <h1 className="hosting-hero-title">{linkedCook?.kitchenName || 'Good food. Great company.'}</h1>
          <p className="hosting-hero-lead">
            {linkedCook
              ? `Example kitchen · ${linkedCook.city} · ${linkedCook.featuredDishes.join(' · ')}`
              : 'From a family celebration to a backyard feast, plan a Ghanaian gathering that feels like home.'}
          </p>
          <p className="hosting-hero-note">
            Planning preview · Example menus and cooks. Bookings are not open yet.
          </p>
          {pilotConfig && (
            <div className="hosting-hero-actions">
              <button
                type="button"
                className="btn-primary"
                onClick={() => setPilotRole('host')}
              >
                Invited host sign in
              </button>
            </div>
          )}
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
                <h2 id="hosting-plan" className="hosting-section-title">
                  Tell us about your gathering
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
                  value={hub.id}
                  onChange={(e) => {
                    onChangeHub(e.target.value as GlobalHubId);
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
                  {hostingSampleCities(hub.id).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>

              <label className="planner-field">
                <span className="hosting-field-label">Guests</span>
                <input
                  className="input-control hosting-tabular"
                  type="number"
                  min={1}
                  max={500}
                  value={guests}
                  onChange={(e) =>
                    setGuests(Math.max(1, Math.min(500, Math.trunc(Number(e.target.value) || 1))))
                  }
                />
              </label>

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
                      onClick={() => setService(s.id)}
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
                  Pick a curated menu blueprint and inspect any dish recipe directly.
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
                    onClick={() => setMenuId(p.id)}
                    className={`hosting-playbook-card${selected ? ' is-selected' : ''}`}
                  >
                    <span className="hosting-playbook-media">
                      <img src={p.image} alt="" loading="lazy" />
                    </span>
                    <span className="hosting-playbook-body">
                      <strong>{p.title}</strong>
                      <span>{p.guestRange.join('–')} guests suggested</span>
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
                    Suggested for {menu.guestRange.join('–')} guests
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
                        <button
                          type="button"
                          className="hosting-dish-link"
                          onClick={() => onSelectRecipe(d.recipeId!)}
                        >
                          <span>{d.name}</span>
                          <span aria-hidden="true">→</span>
                        </button>
                      ) : (
                        <span className="hosting-dish-plain">{d.name}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* 3. Illustrative Cooks */}
          {service !== 'cook' && (
            <>
              <hr className="hosting-divider" />
              <section className="hosting-section" aria-labelledby="hosting-cooks">
                <div className="hosting-section-head">
                  <span className="hosting-step-num" aria-hidden="true">03</span>
                  <div>
                    <h2 id="hosting-cooks" className="hosting-section-title">
                      Explore what a cook could offer
                    </h2>
                    <p className="hosting-section-sub">
                      Illustrative profiles only. Availability, pricing and credentials are not verified.
                    </p>
                  </div>
                </div>

                {matches.length > 0 ? (
                  <div className="hosting-cooks-grid">
                    {matches.map((p) => (
                      <article key={p.id} className="hosting-cook-card">
                        <div className="hosting-cook-media">
                          <img src={p.image} alt="" loading="lazy" />
                        </div>
                        <div className="hosting-cook-body">
                          <p className="hosting-cook-eyebrow">Example profile · {p.city}</p>
                          <h3>{p.kitchenName}</h3>
                          <p className="hosting-cook-dishes">{p.dishes.join(' · ')}</p>
                          <p className="hosting-cook-capacity hosting-tabular">
                            Example capacity: {p.capacity} guests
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
            </>
          )}
        </div>

        {/* Sticky Gathering Brief & Chef Studio Rail */}
        <aside className="hosting-workbench-rail" aria-label="Gathering brief and Chef Studio">
          <section className="hosting-brief-card">
            <p className="hosting-rail-kicker">Gathering brief</p>
            <h2 className="hosting-rail-title">Your gathering plan</h2>
            <p className="hosting-rail-copy">
              Keep a planning brief for your own use. Nothing is sent to a cook and no booking is made.
            </p>

            <dl className="hosting-brief-summary">
              <div>
                <dt>Location</dt>
                <dd>{city ? `${city}, ${hub.name}` : hub.name}</dd>
              </div>
              <div>
                <dt>Table size</dt>
                <dd className="hosting-tabular">{guests} guests</dd>
              </div>
              <div>
                <dt>Format</dt>
                <dd>{activeService.label}</dd>
              </div>
              <div>
                <dt>Menu</dt>
                <dd>{menu?.title ?? 'Custom menu'}</dd>
              </div>
              {date && (
                <div>
                  <dt>Target date</dt>
                  <dd className="hosting-tabular">{date}</dd>
                </div>
              )}
            </dl>

            <button
              className="btn-primary hosting-full-btn"
              type="button"
              onClick={() => setShowPlan((v) => !v)}
            >
              {showPlan ? 'Hide plan' : 'View my plan'}
            </button>

            {showPlan && (
              <textarea
                aria-label="Gathering plan"
                readOnly
                rows={11}
                className="input-control hosting-brief-textarea"
                value={hostingBriefSummary(brief)}
              />
            )}
          </section>

          <section className="hosting-studio-card">
            <h2 className="hosting-rail-title">Cook professionally?</h2>
            <p className="hosting-rail-copy">
              Discover how Chef Studio will help independent cooks grow their business.
            </p>
            <a href="#/partners/studio" className="btn-secondary hosting-full-btn">
              Explore Chef Studio
            </a>
          </section>
        </aside>
      </div>
    </main>
  );
}
