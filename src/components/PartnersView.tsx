import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Clock, Globe, ShoppingBag, Users } from 'lucide-react';
import { formatHubPrice, GLOBAL_HUBS, HUB_BY_ID } from '../data/commerce';
import { CERTIFIED_PARTNERS, LIVE_DISPATCH_ORDERS } from '../data/partners';
import { HOSTING_PLAYBOOKS } from '../data/playbooks';
import { ALL_RECIPES, RECIPE_BY_ID } from '../data/recipes';
import {
  advanceDispatchOrderStage,
  fetchDispatchQueue,
  submitPartnerApplication,
} from '../services/api';
import type {
  CartItem,
  GlobalHub,
  GlobalHubId,
  PartnerDispatchOrder,
  ShoppingItem,
} from '../types/cookbook';
import { formatClockFromOffset, formatScaledAmount } from '../utils/formatters';
import { GlobalNetworkMap } from './GlobalNetworkMap';

interface PartnersViewProps {
  hub: GlobalHub;
  onChangeHub: (hubId: GlobalHubId) => void;
  onSelectRecipe: (id: string) => void;
  onAddToCart: (item: Omit<CartItem, 'id'>) => void;
  onAddItemsToMarket: (items: Omit<ShoppingItem, 'id' | 'checked'>[]) => void;
}

export function PartnersView({
  hub,
  onChangeHub,
  onSelectRecipe,
  onAddToCart,
  onAddItemsToMarket,
}: PartnersViewProps) {
  const [viewTab, setViewTab] = useState<'host' | 'console' | 'architect'>('host');

  // Tab 1: Host an Event state
  const [playbookId, setPlaybookId] = useState(HOSTING_PLAYBOOKS[0].id);
  const [guests, setGuests] = useState(20);
  const [arrivalTime, setArrivalTime] = useState('18:30');
  const [fulfillmentMode, setFulfillmentMode] = useState<'diy-bulk' | 'partner-dropoff' | 'partner-livefire'>('partner-dropoff');
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});
  const [bookingAdded, setBookingAdded] = useState(false);

  // Tab 2: Partner Logistics & Global Expansion Console state
  const [orders, setOrders] = useState<PartnerDispatchOrder[]>(LIVE_DISPATCH_ORDERS);
  const [simMonthlyEvents, setSimMonthlyEvents] = useState(40);
  const [simAvgGuests, setSimAvgGuests] = useState(24);
  const [partnerAppName, setPartnerAppName] = useState('');
  const [partnerAppCity, setPartnerAppCity] = useState(hub.cities[0] || '');
  const [partnerAppSubmitted, setPartnerAppSubmitted] = useState<string | null>(null);

  useEffect(() => {
    void fetchDispatchQueue().then((liveOrders) => setOrders(liveOrders));
  }, []);

  // Tab 3: Custom Menu Architect state
  const [customAnchor, setCustomAnchor] = useState('VD-009');
  const [customHero, setCustomHero] = useState('VD-031');
  const [customSecondHero, setCustomSecondHero] = useState('');
  const [customBalance, setCustomBalance] = useState('VD-027');
  const [customCondiments, setCustomCondiments] = useState<string[]>(['VD-001', 'VD-004']);
  const [customDrink, setCustomDrink] = useState('VD-035');
  const [customDessert, setCustomDessert] = useState('VD-046');

  const playbook = useMemo(
    () => HOSTING_PLAYBOOKS.find((p) => p.id === playbookId) || HOSTING_PLAYBOOKS[0],
    [playbookId]
  );

  const hubPartners = useMemo(
    () => CERTIFIED_PARTNERS.filter((p) => p.hubId === hub.id),
    [hub.id]
  );
  const matchedPartner = hubPartners[0] || CERTIFIED_PARTNERS[0];

  const [arrivalHour, arrivalMinute] = useMemo(() => {
    const [h, m] = arrivalTime.split(':').map(Number);
    return [Number.isFinite(h) ? h : 18, Number.isFinite(m) ? m : 30];
  }, [arrivalTime]);

  const perGuestUsd =
    fulfillmentMode === 'diy-bulk'
      ? playbook.bulkKitPricePerGuestUsd
      : fulfillmentMode === 'partner-dropoff'
        ? playbook.partnerDropOffPerGuestUsd
        : playbook.partnerLiveFirePerGuestUsd;

  const totalEventUsd = perGuestUsd * guests;
  const bulkSupplySliceUsd = Math.round(playbook.bulkKitPricePerGuestUsd * guests);
  const platformOpsFeeUsd = fulfillmentMode === 'diy-bulk' ? 0 : Math.round(totalEventUsd * 0.12);
  const partnerPayoutUsd =
    fulfillmentMode === 'diy-bulk' ? 0 : totalEventUsd - bulkSupplySliceUsd - platformOpsFeeUsd;

  const handleBookOrSupply = () => {
    const modeLabel =
      fulfillmentMode === 'diy-bulk'
        ? 'Bulk Ingredient Supply Pack'
        : fulfillmentMode === 'partner-dropoff'
          ? `Partner Drop-Off (${matchedPartner.kitchenName})`
          : `Partner Live-Fire Chef (${matchedPartner.kitchenName})`;

    onAddToCart({
      productId: `${playbook.id}-${fulfillmentMode}-${hub.id}`,
      name: `${playbook.title} (${guests} guests)`,
      category: 'Event Fulfillment',
      variantLabel: `${hub.name} · ${modeLabel}`,
      unitPriceUsd: totalEventUsd,
      quantity: 1,
      image: playbook.image,
    });
    setBookingAdded(true);
    setTimeout(() => setBookingAdded(false), 2200);
  };

  const handleExportBulkGroceryList = () => {
    const items: Omit<ShoppingItem, 'id' | 'checked'>[] = playbook.quantities.map((q) => ({
      name: q.item,
      amountLabel:
        hub.defaultUnit === 'metric' && q.metricPerGuest && q.metricUnit
          ? formatScaledAmount(q.metricPerGuest, q.metricUnit, guests)
          : formatScaledAmount(q.perGuestAmount, q.unit, guests),
      marketSection: q.marketSection,
      sourceLabel: `${playbook.title} (${guests} guests)`,
    }));
    onAddItemsToMarket(items);
  };

  const advanceOrderStage = async (orderId: string) => {
    const updated = await advanceDispatchOrderStage(orderId, orders);
    setOrders(updated);
  };

  // Global Hub Unit-Economics Simulator
  const simGmvUsd = simMonthlyEvents * simAvgGuests * 30;
  const simBulkSupplyUsd = Math.round(simMonthlyEvents * simAvgGuests * 9.5);
  const simSoftwareFeeUsd = Math.round(simGmvUsd * 0.12);
  const simPartnerPayoutsUsd = simGmvUsd - simBulkSupplyUsd - simSoftwareFeeUsd;

  const architectWarnings = useMemo(() => {
    const w: string[] = [];
    const chosen = [customAnchor, customHero, customSecondHero, customBalance, ...customCondiments, customDrink, customDessert].filter(Boolean);
    const liveFireCount = chosen.filter((id) => RECIPE_BY_ID[id]?.liveFire).length;
    if (liveFireCount > 1) {
      w.push('Operational constraint: More than one live-fire hero creates a kitchen bottleneck. Swap one dish to a make-ahead braise or oven finish.');
    }
    if (customCondiments.length > 3) {
      w.push('Condiment constraint: Limit table condiments to two or three distinct flavors.');
    }
    return w;
  }, [customAnchor, customHero, customSecondHero, customBalance, customCondiments, customDrink, customDessert]);

  return (
    <main className="page-top-offset">
      <div className="container" style={{ paddingBottom: '5rem' }}>
        <header style={{ marginBottom: '2rem' }}>
          <h1 className="section-heading" style={{ fontSize: 'clamp(2.2rem, 4vw, 3.4rem)' }}>
            Hosting and global partner fulfillment
          </h1>
          <p className="section-intro">
            Scale Ghanaian gatherings from 10 to 100 guests in {hub.name} or any global hub. Order
            bulk wholesale bases to cook yourself, or dispatch a certified local partner while Va
            Dunu runs the menu logistics and bulk ingredient supply.
          </p>
        </header>

        <div className="tab-strip" role="tablist" aria-label="Hosting and partner operating views">
          <button
            type="button"
            role="tab"
            aria-selected={viewTab === 'host'}
            className={`tab-item ${viewTab === 'host' ? 'active' : ''}`}
            onClick={() => setViewTab('host')}
          >
            Host an event (10 to 100 guests)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewTab === 'console'}
            className={`tab-item ${viewTab === 'console' ? 'active' : ''}`}
            onClick={() => setViewTab('console')}
          >
            Partner &amp; global logistics OS
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewTab === 'architect'}
            className={`tab-item ${viewTab === 'architect' ? 'active' : ''}`}
            onClick={() => setViewTab('architect')}
          >
            Custom menu architect
          </button>
        </div>

        {/* TAB 1: HOST AN EVENT / BOOK PARTNER FULFILLMENT */}
        {viewTab === 'host' && (
          <>
            <div className="playbook-controls">
              <label style={{ display: 'grid', gap: '0.4rem', fontSize: 'var(--text-sm)' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600 }}>
                  <Globe size={15} className="text-accent" /> Distribution hub
                </span>
                <select
                  className="select-control"
                  value={hub.id}
                  onChange={(e) => onChangeHub(e.target.value as GlobalHubId)}
                >
                  {GLOBAL_HUBS.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} ({h.cities.slice(0, 2).join(', ')})
                    </option>
                  ))}
                </select>
                <span className="meta-line">{hub.partnerCount} certified local partners active</span>
              </label>

              <label style={{ display: 'grid', gap: '0.4rem', fontSize: 'var(--text-sm)' }}>
                <span style={{ fontWeight: 600 }}>Hosting playbook</span>
                <select
                  className="select-control"
                  value={playbookId}
                  onChange={(e) => setPlaybookId(e.target.value)}
                >
                  {HOSTING_PLAYBOOKS.map((pb) => (
                    <option key={pb.id} value={pb.id}>
                      {pb.title} ({pb.hostingMode})
                    </option>
                  ))}
                </select>
                <span className="meta-line">Hero: {playbook.liveFireHero}</span>
              </label>

              <div style={{ display: 'grid', gap: '0.4rem', fontSize: 'var(--text-sm)' }}>
                <label htmlFor="event-guest-slider" style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                    <Users size={15} className="text-accent" /> Guest count
                  </span>
                  <strong className="tabular text-accent">{guests} guests</strong>
                </label>
                <input
                  id="event-guest-slider"
                  type="range"
                  min={8}
                  max={100}
                  step={2}
                  value={guests}
                  onChange={(e) => setGuests(Number(e.target.value))}
                  style={{ width: '100%', accentColor: 'var(--accent)' }}
                />
                <span className="meta-line">Includes {playbook.leftoverTarget}</span>
              </div>
            </div>

            {/* Fulfillment Execution Mode Selector + Live Economics Card */}
            <section
              style={{
                padding: '1.75rem',
                borderRadius: 'var(--radius-md)',
                backgroundColor: 'var(--bg-forest)',
                color: 'var(--text-on-forest)',
                marginBottom: '3rem',
                display: 'grid',
                gap: '1.5rem',
              }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
                <div>
                  <h2 className="subheading" style={{ color: 'var(--text-on-forest)', fontSize: '1.25rem' }}>
                    Choose execution mode for {hub.name}
                  </h2>
                  <p style={{ margin: '0.25rem 0 0', fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)' }}>
                    Software handles bulk supply ratios, workback timing, and food-safety QA automatically.
                  </p>
                </div>

                <div className="launcher-mode-toggle" style={{ gridTemplateColumns: 'repeat(3, auto)' }}>
                  <button
                    type="button"
                    className={fulfillmentMode === 'diy-bulk' ? 'active' : ''}
                    style={{ padding: '0 0.9rem' }}
                    onClick={() => setFulfillmentMode('diy-bulk')}
                  >
                    DIY + Bulk Box
                  </button>
                  <button
                    type="button"
                    className={fulfillmentMode === 'partner-dropoff' ? 'active' : ''}
                    style={{ padding: '0 0.9rem' }}
                    onClick={() => setFulfillmentMode('partner-dropoff')}
                  >
                    Partner Drop-Off
                  </button>
                  <button
                    type="button"
                    className={fulfillmentMode === 'partner-livefire' ? 'active' : ''}
                    style={{ padding: '0 0.9rem' }}
                    onClick={() => setFulfillmentMode('partner-livefire')}
                  >
                    Partner Live-Fire
                  </button>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.25rem', paddingTop: '1rem', borderTop: '1px solid var(--border-on-forest)' }}>
                <div>
                  <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)' }}>
                    {fulfillmentMode === 'diy-bulk' ? 'Fulfillment channel' : 'Matched certified partner'}
                  </div>
                  <div style={{ fontWeight: 700, marginTop: '0.2rem' }}>
                    {fulfillmentMode === 'diy-bulk'
                      ? `${hub.name} Wholesale Hub`
                      : `${matchedPartner.kitchenName} (${matchedPartner.city})`}
                  </div>
                  <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)', marginTop: '0.2rem' }}>
                    {fulfillmentMode === 'diy-bulk'
                      ? hub.leadTimeLabel
                      : `${matchedPartner.name} · ${matchedPartner.completedEvents} verified events · ${matchedPartner.rating}/5`}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)' }}>
                    Per guest / total ({hub.currencyCode})
                  </div>
                  <div className="tabular" style={{ fontFamily: 'var(--font-display)', fontSize: '1.65rem', fontWeight: 700, marginTop: '0.15rem' }}>
                    {formatHubPrice(totalEventUsd, hub)}
                  </div>
                  <div className="tabular" style={{ fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)' }}>
                    {formatHubPrice(perGuestUsd, hub)} per guest for {guests} guests
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)' }}>
                    Backend logistics split
                  </div>
                  <div className="tabular" style={{ fontSize: 'var(--text-sm)', marginTop: '0.25rem', display: 'grid', gap: '0.15rem' }}>
                    <span>Va Dunu bulk supply: {formatHubPrice(bulkSupplySliceUsd, hub)}</span>
                    {fulfillmentMode !== 'diy-bulk' && (
                      <>
                        <span>Platform ops &amp; QA: {formatHubPrice(platformOpsFeeUsd, hub)}</span>
                        <span style={{ color: '#45b37c' }}>Local partner payout: {formatHubPrice(partnerPayoutUsd, hub)}</span>
                      </>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '0.6rem' }}>
                  <button type="button" className="btn-primary" onClick={handleBookOrSupply}>
                    {bookingAdded ? <Check size={16} /> : <ShoppingBag size={16} />}
                    {bookingAdded
                      ? 'Added to store bag'
                      : fulfillmentMode === 'diy-bulk'
                        ? 'Order bulk supply box'
                        : 'Reserve partner fulfillment'}
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ borderColor: 'var(--border-on-forest)', color: 'var(--text-on-forest)' }}
                    onClick={handleExportBulkGroceryList}
                  >
                    Export scaled grocery list
                  </button>
                </div>
              </div>
            </section>

            {/* Menu Architecture & Scaled Bulk Supply Table */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '3rem', marginBottom: '3.5rem' }}>
              <div>
                <h2 className="section-heading" style={{ fontSize: '1.6rem', marginBottom: '0.45rem' }}>
                  Standardized menu architecture
                </h2>
                <p className="meta-line" style={{ marginTop: 0, marginBottom: '1rem' }}>
                  Command rule: {playbook.commandCard}
                </p>
                <div className="data-table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Role</th>
                        <th>Menu dish</th>
                      </tr>
                    </thead>
                    <tbody>
                      {playbook.menu.map((item) => (
                        <tr key={item.role}>
                          <td style={{ whiteSpace: 'nowrap', color: 'var(--text-muted)' }}>{item.role}</td>
                          <td>
                            {item.recipeId ? (
                              <button
                                type="button"
                                onClick={() => onSelectRecipe(item.recipeId!)}
                                style={{ border: 0, background: 'transparent', padding: 0, color: 'var(--accent)', fontWeight: 600, textDecoration: 'underline', textAlign: 'left' }}
                              >
                                {item.dish}
                              </button>
                            ) : (
                              <strong>{item.dish}</strong>
                            )}
                            <div className="meta-line">{item.reason}</div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h2 className="section-heading" style={{ fontSize: '1.6rem', marginBottom: '0.45rem' }}>
                  Bulk supply manifest ({guests} guests)
                </h2>
                <p className="meta-line" style={{ marginTop: 0, marginBottom: '1rem' }}>
                  Calibrated in {hub.defaultUnit === 'metric' ? 'metric' : 'U.S.'} units for {hub.name}.
                </p>
                <div className="data-table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Ingredient / base</th>
                        <th style={{ textAlign: 'right' }}>Quantity</th>
                      </tr>
                    </thead>
                    <tbody>
                      {playbook.quantities.map((q) => {
                        const qty =
                          hub.defaultUnit === 'metric' && q.metricPerGuest && q.metricUnit
                            ? formatScaledAmount(q.metricPerGuest, q.metricUnit, guests)
                            : formatScaledAmount(q.perGuestAmount, q.unit, guests);
                        return (
                          <tr key={q.item}>
                            <td>{q.item}</td>
                            <td className="tabular text-accent" style={{ textAlign: 'right', fontWeight: 700, whiteSpace: 'nowrap' }}>
                              {qty}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Live Clock Workback Runway */}
            <section>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', marginBottom: '1.25rem' }}>
                <div>
                  <h2 className="section-heading" style={{ fontSize: '1.6rem' }}>
                    Live execution runbook
                  </h2>
                  <div className="meta-line">
                    80% completion target: {formatClockFromOffset(arrivalHour, arrivalMinute, -30)}
                  </div>
                </div>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem', fontSize: 'var(--text-sm)', fontWeight: 600 }}>
                  <Clock size={15} className="text-accent" />
                  Arrival time:
                  <input
                    type="time"
                    className="search-input"
                    style={{ width: 'auto', paddingLeft: '0.75rem' }}
                    value={arrivalTime}
                    onChange={(e) => setArrivalTime(e.target.value)}
                  />
                </label>
              </div>

              {playbook.workback.map((step, idx) => {
                const key = `${playbook.id}-${idx}`;
                const done = Boolean(checkedSteps[key]);
                const clockTime =
                  typeof step.offsetMinutesFromArrival === 'number'
                    ? formatClockFromOffset(arrivalHour, arrivalMinute, step.offsetMinutesFromArrival)
                    : step.offsetLabel;
                return (
                  <div key={key} className={`timeline-row ${done ? 'done' : ''}`}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={done}
                        onChange={() => setCheckedSteps((prev) => ({ ...prev, [key]: !prev[key] }))}
                        style={{ accentColor: 'var(--accent)' }}
                      />
                      <span className="timeline-time">{clockTime}</span>
                    </label>
                    <div style={{ textDecoration: done ? 'line-through' : 'none' }}>{step.work}</div>
                    <div className="meta-line" style={{ fontWeight: 600 }}>
                      Gate: {step.stopPoint}
                    </div>
                  </div>
                );
              })}
            </section>
          </>
        )}

        {/* TAB 2: PARTNER & GLOBAL SUPPLY LOGISTICS CONSOLE */}
        {viewTab === 'console' && (
          <div style={{ display: 'grid', gap: '3.25rem' }}>
            <GlobalNetworkMap hub={hub} onChangeHub={onChangeHub} />

            {/* Regional Expansion Unit Economics Simulator */}
            <section
              style={{
                padding: '1.75rem',
                borderRadius: 'var(--radius-md)',
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                display: 'grid',
                gap: '1.5rem',
              }}
            >
              <div>
                <h2 className="section-heading" style={{ fontSize: '1.65rem' }}>
                  Global market expansion simulator ({hub.name})
                </h2>
                <p className="prose-muted" style={{ marginTop: '0.4rem', marginBottom: 0 }}>
                  Model how Va Dunu expands into a new country such as Australia using local
                  certified kitchens and regional cold-chain distribution while software controls
                  recipes, QA, and bulk ingredient supply.
                </p>
              </div>

              <div className="playbook-controls" style={{ marginBottom: 0 }}>
                <label style={{ display: 'grid', gap: '0.35rem', fontSize: 'var(--text-sm)' }}>
                  Target launch hub
                  <select
                    className="select-control"
                    value={hub.id}
                    onChange={(e) => onChangeHub(e.target.value as GlobalHubId)}
                  >
                    {GLOBAL_HUBS.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name} ({h.cities.join(', ')})
                      </option>
                    ))}
                  </select>
                </label>

                <label style={{ display: 'grid', gap: '0.35rem', fontSize: 'var(--text-sm)' }}>
                  <span style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Monthly partner events</span>
                    <strong className="tabular text-accent">{simMonthlyEvents} orders</strong>
                  </span>
                  <input
                    type="range"
                    min={10}
                    max={250}
                    step={5}
                    value={simMonthlyEvents}
                    onChange={(e) => setSimMonthlyEvents(Number(e.target.value))}
                    style={{ accentColor: 'var(--accent)' }}
                  />
                </label>

                <label style={{ display: 'grid', gap: '0.35rem', fontSize: 'var(--text-sm)' }}>
                  <span style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Average guests per event</span>
                    <strong className="tabular text-accent">{simAvgGuests} guests</strong>
                  </span>
                  <input
                    type="range"
                    min={12}
                    max={80}
                    step={2}
                    value={simAvgGuests}
                    onChange={(e) => setSimAvgGuests(Number(e.target.value))}
                    style={{ accentColor: 'var(--accent)' }}
                  />
                </label>
              </div>

              <div className="recipe-specs-grid" style={{ borderBottom: 0, paddingBottom: 0 }}>
                <div>
                  <div className="spec-label">Monthly hub GMV</div>
                  <div className="spec-value">{formatHubPrice(simGmvUsd, hub)}</div>
                </div>
                <div>
                  <div className="spec-label">Bulk ingredient supply rev</div>
                  <div className="spec-value text-accent">{formatHubPrice(simBulkSupplyUsd, hub)}</div>
                </div>
                <div>
                  <div className="spec-label">Platform ops fee (12%)</div>
                  <div className="spec-value text-fresh">{formatHubPrice(simSoftwareFeeUsd, hub)}</div>
                </div>
                <div>
                  <div className="spec-label">Paid to local partners</div>
                  <div className="spec-value">{formatHubPrice(simPartnerPayoutsUsd, hub)}</div>
                </div>
              </div>
            </section>

            {/* Live Order Dispatch Queue */}
            <section>
              <div style={{ marginBottom: '1rem' }}>
                <h2 className="section-heading" style={{ fontSize: '1.65rem' }}>
                  Live certified partner dispatch queue
                </h2>
                <p className="meta-line" style={{ marginTop: '0.3rem' }}>
                  Click any order status to advance its fulfillment checkpoint across global hubs.
                </p>
              </div>

              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Event and city</th>
                      <th>Certified partner</th>
                      <th>Bulk supply</th>
                      <th>Partner payout</th>
                      <th>Fulfillment gate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.map((ord) => {
                      const ordHub = HUB_BY_ID[ord.hubId];
                      return (
                        <tr key={ord.id}>
                          <td className="tabular">
                            <strong>{ord.id}</strong>
                            <div className="meta-line">{ord.guests} guests</div>
                          </td>
                          <td>
                            <strong>{ord.eventName}</strong>
                            <div className="meta-line">
                              {ord.city} ({ordHub.name}) · {ord.eventDateLabel}
                            </div>
                          </td>
                          <td>{ord.partnerName}</td>
                          <td className="tabular">{formatHubPrice(ord.bulkSupplyRevenueUsd, hub)}</td>
                          <td className="tabular text-fresh">{formatHubPrice(ord.partnerPayoutUsd, hub)}</td>
                          <td>
                            <button
                              type="button"
                              className="btn-secondary"
                              style={{ height: '32px', padding: '0 0.75rem' }}
                              onClick={() => advanceOrderStage(ord.id)}
                            >
                              {ord.stage}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Certified Partner Directory & Application */}
            <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '3rem' }}>
              <div>
                <h2 className="section-heading" style={{ fontSize: '1.6rem', marginBottom: '1rem' }}>
                  Certified partner kitchens worldwide
                </h2>
                {CERTIFIED_PARTNERS.map((p) => (
                  <div key={p.id} style={{ paddingBlock: '0.9rem', borderBottom: '1px solid var(--border-subtle)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem' }}>
                      <strong>{p.kitchenName}</strong>
                      <span className="meta-line tabular">
                        {p.city} · Up to {p.maxGuests} guests
                      </span>
                    </div>
                    <div className="meta-line">
                      Lead chef: {p.name} · {p.specialty}
                    </div>
                    <div className="meta-line text-fresh">
                      Supply: {p.bulkSupplyTier} · {p.completedEvents} verified events
                    </div>
                  </div>
                ))}
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await submitPartnerApplication({
                    kitchenName: partnerAppName,
                    city: partnerAppCity || hub.name,
                    hubId: hub.id,
                  });
                  setPartnerAppSubmitted(res.id);
                }}
                style={{
                  padding: '1.75rem',
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  alignSelf: 'start',
                  display: 'grid',
                  gap: '1rem',
                }}
              >
                <h2 className="section-heading" style={{ fontSize: '1.5rem' }}>
                  Apply as a certified partner kitchen
                </h2>
                <p className="meta-line" style={{ margin: 0 }}>
                  Receive bulk wholesale Va Dunu stew bases, spices, and event orders in your city
                  while our platform handles customer checkout, scaling, and delivery dispatch.
                </p>

                {partnerAppSubmitted ? (
                  <div className="prose text-fresh" style={{ fontWeight: 600 }}>
                    Application {partnerAppSubmitted} logged for {partnerAppCity || hub.name}. Our
                    regional onboarding team reviews commercial food-safety certification and
                    schedules a live test cook.
                  </div>
                ) : (
                  <>
                    <label style={{ display: 'grid', gap: '0.3rem', fontSize: 'var(--text-sm)' }}>
                      Chef or kitchen name
                      <input
                        required
                        type="text"
                        className="search-input"
                        style={{ paddingLeft: '0.85rem' }}
                        value={partnerAppName}
                        onChange={(e) => setPartnerAppName(e.target.value)}
                        placeholder="e.g., Brisbane Gold Kitchen"
                      />
                    </label>
                    <label style={{ display: 'grid', gap: '0.3rem', fontSize: 'var(--text-sm)' }}>
                      City and country
                      <input
                        required
                        type="text"
                        className="search-input"
                        style={{ paddingLeft: '0.85rem' }}
                        value={partnerAppCity}
                        onChange={(e) => setPartnerAppCity(e.target.value)}
                        placeholder="e.g., Sydney, Australia"
                      />
                    </label>
                    <button type="submit" className="btn-primary">
                      Submit partner application
                    </button>
                  </>
                )}
              </form>
            </section>
          </div>
        )}

        {/* TAB 3: CUSTOM MENU ARCHITECT */}
        {viewTab === 'architect' && (
          <section style={{ maxWidth: '860px', display: 'grid', gap: '1.75rem' }}>
            <div>
              <h2 className="section-heading" style={{ fontSize: '1.7rem' }}>
                Build an operationally balanced Ghana menu
              </h2>
              <p className="section-intro">
                Validates your custom gathering against Va Dunu’s kitchen guardrails: one clear
                anchor, at most one live-fire hero, balanced sides, and zero-proof hospitality first.
              </p>
            </div>

            {architectWarnings.length > 0 && (
              <div
                role="alert"
                style={{
                  padding: '1.1rem 1.25rem',
                  borderLeft: '3px solid var(--state-fire)',
                  backgroundColor: 'var(--bg-surface)',
                  display: 'grid',
                  gap: '0.5rem',
                }}
              >
                {architectWarnings.map((msg) => (
                  <div key={msg} style={{ display: 'flex', gap: '0.6rem', fontSize: 'var(--text-sm)' }}>
                    <AlertTriangle size={16} className="text-fire" style={{ flexShrink: 0, marginTop: '0.2rem' }} />
                    <span>{msg}</span>
                  </div>
                ))}
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.15rem' }}>
              <label style={{ display: 'grid', gap: '0.35rem', fontSize: 'var(--text-sm)' }}>
                Anchor
                <select className="select-control" value={customAnchor} onChange={(e) => setCustomAnchor(e.target.value)}>
                  {ALL_RECIPES.filter((r) => r.hostingRole === 'Anchor').map((r) => (
                    <option key={r.id} value={r.id}>{r.title}</option>
                  ))}
                </select>
              </label>

              <label style={{ display: 'grid', gap: '0.35rem', fontSize: 'var(--text-sm)' }}>
                Primary hero
                <select className="select-control" value={customHero} onChange={(e) => setCustomHero(e.target.value)}>
                  {ALL_RECIPES.filter((r) => r.hostingRole === 'Hero').map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title} {r.liveFire ? '(Live Fire)' : '(Make-Ahead)'}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ display: 'grid', gap: '0.35rem', fontSize: 'var(--text-sm)' }}>
                Optional second protein
                <select className="select-control" value={customSecondHero} onChange={(e) => setCustomSecondHero(e.target.value)}>
                  <option value="">None (recommended)</option>
                  {ALL_RECIPES.filter((r) => r.hostingRole === 'Hero' || r.hostingRole === 'Arrival Bite').map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title} {r.liveFire ? '(Live Fire)' : ''}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ display: 'grid', gap: '0.35rem', fontSize: 'var(--text-sm)' }}>
                Balancing vegetable side
                <select className="select-control" value={customBalance} onChange={(e) => setCustomBalance(e.target.value)}>
                  {ALL_RECIPES.filter((r) => r.hostingRole === 'Balance').map((r) => (
                    <option key={r.id} value={r.id}>{r.title}</option>
                  ))}
                </select>
              </label>

              <label style={{ display: 'grid', gap: '0.35rem', fontSize: 'var(--text-sm)' }}>
                Zero-proof welcome drink
                <select className="select-control" value={customDrink} onChange={(e) => setCustomDrink(e.target.value)}>
                  {ALL_RECIPES.filter((r) => r.hostingRole === 'Zero-Proof Drink').map((r) => (
                    <option key={r.id} value={r.id}>{r.title}</option>
                  ))}
                </select>
              </label>

              <label style={{ display: 'grid', gap: '0.35rem', fontSize: 'var(--text-sm)' }}>
                Make-ahead dessert
                <select className="select-control" value={customDessert} onChange={(e) => setCustomDessert(e.target.value)}>
                  {ALL_RECIPES.filter((r) => r.hostingRole === 'Dessert').map((r) => (
                    <option key={r.id} value={r.id}>{r.title}</option>
                  ))}
                </select>
              </label>
            </div>

            <div>
              <div className="meta-line" style={{ marginBottom: '0.45rem' }}>Table condiments:</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem' }}>
                {ALL_RECIPES.filter((r) => r.hostingRole === 'Condiment' || r.id === 'VD-003').map((c) => (
                  <label key={c.id} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={customCondiments.includes(c.id)}
                      onChange={() =>
                        setCustomCondiments((prev) =>
                          prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id]
                        )
                      }
                      style={{ accentColor: 'var(--accent)' }}
                    />
                    {c.title}
                  </label>
                ))}
              </div>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
