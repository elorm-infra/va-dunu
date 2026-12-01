import { useEffect, useState } from 'react';
import { Check, Play, RotateCcw, ShieldCheck } from 'lucide-react';
import { formatHubPrice, GLOBAL_HUBS } from '../data/commerce';
import { CERTIFIED_PARTNERS } from '../data/partners';
import type { GlobalHub, GlobalHubId } from '../types/cookbook';

interface GlobalNetworkMapProps {
  hub: GlobalHub;
  onChangeHub: (hubId: GlobalHubId) => void;
}

interface HubMapNode {
  id: GlobalHubId;
  x: number;
  y: number;
  labelX: number;
  labelY: number;
  shortLabel: string;
}

const ORIGIN_GHANA = { x: 472, y: 238 };

const HUB_NODES: HubMapNode[] = [
  { id: 'us', x: 240, y: 158, labelX: 228, labelY: 178, shortLabel: 'United States' },
  { id: 'ca', x: 252, y: 122, labelX: 252, labelY: 100, shortLabel: 'Canada' },
  { id: 'uk', x: 465, y: 112, labelX: 414, labelY: 92, shortLabel: 'United Kingdom' },
  { id: 'eu', x: 514, y: 118, labelX: 576, labelY: 102, shortLabel: 'European Union' },
  { id: 'gh', x: 472, y: 238, labelX: 472, labelY: 270, shortLabel: 'Ghana Origin' },
  { id: 'au', x: 832, y: 318, labelX: 832, labelY: 350, shortLabel: 'Australia' },
];

function buildCurvePath(from: { x: number; y: number }, to: { x: number; y: number }): string {
  const midX = (from.x + to.x) / 2;
  const dist = Math.hypot(to.x - from.x, to.y - from.y);
  const lift = Math.min(115, dist * 0.28);
  const midY = Math.min(from.y, to.y) - lift;
  return `M ${from.x} ${from.y} Q ${midX} ${midY} ${to.x} ${to.y}`;
}

export function GlobalNetworkMap({ hub, onChangeHub }: GlobalNetworkMapProps) {
  // Interactive 5-stage live order pipeline trace
  const [traceStage, setTraceStage] = useState<number>(0);
  const [traceRunning, setTraceRunning] = useState<boolean>(false);

  // Certified Home-Cook / Micro-Kitchen Partner Earnings Calculator
  const [partnerEventsPerMonth, setPartnerEventsPerMonth] = useState<number>(8);
  const [partnerBoxKitsPerMonth, setPartnerBoxKitsPerMonth] = useState<number>(60);

  useEffect(() => {
    if (!traceRunning) return;
    if (traceStage >= 4) {
      setTraceRunning(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setTraceStage((s) => Math.min(4, s + 1));
    }, 1150);
    return () => window.clearTimeout(timer);
  }, [traceRunning, traceStage]);

  const hubPartner =
    CERTIFIED_PARTNERS.find((p) => p.hubId === hub.id) || CERTIFIED_PARTNERS[0];
  const primaryCity = hub.cities[0] || hub.name;

  // Live 20-guest party trace financials (USD base converted to active hub currency)
  const orderGrossUsd = 520; // 20 guests * $26
  const bulkSupplyUsd = 180; // 20 guests * $9
  const opsFeeUsd = 62; // 12%
  const partnerPayoutUsd = orderGrossUsd - bulkSupplyUsd - opsFeeUsd;
  const vaDunuTotalCaptureUsd = bulkSupplyUsd + opsFeeUsd;

  const pipelineStages = [
    {
      title: '1. Order captured & menu validated',
      detail: `Host books 20-guest Casual Ghana Cookout in ${primaryCity} (${formatHubPrice(orderGrossUsd, hub)}). Software enforces one live-fire hero and scales metric/U.S. ratios automatically.`,
      metric: formatHubPrice(orderGrossUsd, hub),
    },
    {
      title: '2. Bulk ingredient supply dispatched',
      detail: `${hub.name} regional cold-chain hub releases 1-gal Red Stew Base, 64 oz Black Shito, and Chichinga Crust to certified kitchen. Va Dunu captures wholesale supply margin immediately.`,
      metric: `${formatHubPrice(bulkSupplyUsd, hub)} supply rev`,
    },
    {
      title: '3. Certified partner routed',
      detail: `Assigned to ${hubPartner.kitchenName} (${hubPartner.name}). Partner receives T-24h workback schedule and exact portion manifest inside Partner OS.`,
      metric: `${hubPartner.rating}/5 partner`,
    },
    {
      title: '4. Digital food-safety & temp QA gate',
      detail: `Partner logs core grill protein check (74°C / 165°F), hot-hold pack at 65°C, and zero-proof sobolo seal before courier pickup unlocks.`,
      metric: 'HACCP gate passed',
    },
    {
      title: '5. Courier delivered & auto-settled',
      detail: `Va Dunu splits settlement automatically: ${formatHubPrice(partnerPayoutUsd, hub)} instant payout to ${hubPartner.name}, plus ${formatHubPrice(vaDunuTotalCaptureUsd, hub)} combined bulk + software revenue.`,
      metric: `${formatHubPrice(vaDunuTotalCaptureUsd, hub)} platform capture`,
    },
  ];

  // Certified Home-Cook / Micro-Kitchen Partner Economics (USD base -> local hub currency)
  // Party fulfillment avg 20 guests -> partner nets ~$278 net labor/margin after Va Dunu bulk supply & fee
  // Local Box Kit assembly/fulfillment -> home-cook partner earns $9 net margin per kit supplied while Va Dunu supplies bulk pouches ($11 wholesale)
  const monthlyPartyTakeHomeUsd = partnerEventsPerMonth * 278;
  const monthlyKitTakeHomeUsd = partnerBoxKitsPerMonth * 9;
  const monthlyTotalPartnerNetUsd = monthlyPartyTakeHomeUsd + monthlyKitTakeHomeUsd;
  const monthlyVaDunuBulkFromPartnerUsd =
    partnerEventsPerMonth * 180 + partnerBoxKitsPerMonth * 11;
  const monthlyHoursSaved = Math.round(partnerEventsPerMonth * 3.5 + partnerBoxKitsPerMonth * 0.45);

  return (
    <div style={{ display: 'grid', gap: '2.75rem' }}>
      {/* Interactive Architectural Global Supply-Chain Network Map */}
      <section className="network-map-card" aria-label="Va Dunu global supply chain and partner network map">
        <div className="network-map-header">
          <div>
            <h2 className="section-heading" style={{ fontSize: '1.65rem', color: '#f6f6f2' }}>
              Global distribution &amp; cold-chain network
            </h2>
            <p style={{ margin: '0.4rem 0 0', fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)', maxWidth: '62ch' }}>
              Origin aromatics, shito, and retort stew bases flow from Ghana into regional cold-chain
              hubs while Va Dunu software orchestrates local certified kitchens worldwide. Click any
              hub to switch active currency, units, and partner telemetry.
            </p>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)' }}>
              Active corridor
            </div>
            <div className="subheading" style={{ color: '#f39a82', fontSize: '1.15rem' }}>
              {hub.id === 'gh' ? 'Accra Origin Hub' : `Accra -> ${primaryCity} (${hub.currencyCode})`}
            </div>
          </div>
        </div>

        <div className="world-map-stage">
          <svg
            viewBox="0 0 1000 420"
            role="img"
            aria-label="World map connecting Ghana origin hub to United States, Canada, United Kingdom, European Union, and Australia"
            style={{ width: '100%', height: 'auto', display: 'block' }}
          >
            {/* Subtle architectural latitude/longitude grid */}
            {[80, 160, 240, 320].map((y) => (
              <line
                key={`lat-${y}`}
                x1="20"
                y1={y}
                x2="980"
                y2={y}
                stroke="rgba(246, 246, 242, 0.06)"
                strokeWidth="1"
              />
            ))}
            {[160, 320, 480, 640, 800].map((x) => (
              <line
                key={`lon-${x}`}
                x1={x}
                y1="20"
                x2={x}
                y2="400"
                stroke="rgba(246, 246, 242, 0.06)"
                strokeWidth="1"
              />
            ))}

            {/* Clean architectural continent silhouettes */}
            <g fill="rgba(246, 246, 242, 0.09)" stroke="rgba(246, 246, 242, 0.16)" strokeWidth="1" pointerEvents="none">
              {/* North America */}
              <path d="M 85 88 L 195 62 L 295 75 L 325 128 L 285 162 L 245 198 L 205 218 L 185 192 L 152 175 L 118 136 Z" />
              {/* South America */}
              <path d="M 248 232 L 308 242 L 348 288 L 322 365 L 282 396 L 265 348 L 246 285 Z" />
              {/* Europe */}
              <path d="M 442 74 L 525 65 L 575 94 L 560 144 L 495 148 L 452 135 Z" />
              {/* Africa */}
              <path d="M 435 168 L 526 164 L 576 205 L 592 252 L 548 338 L 502 358 L 478 296 L 458 246 L 424 222 Z" />
              {/* Asia */}
              <path d="M 578 74 L 748 68 L 855 110 L 845 184 L 765 215 L 692 232 L 622 204 L 585 152 Z" />
              {/* Australia */}
              <path d="M 758 286 L 838 274 L 882 308 L 872 356 L 802 358 L 754 328 Z" />
            </g>

            {/* Curved Supply-Chain Arcs from Ghana Origin to all diaspora hubs */}
            {HUB_NODES.filter((n) => n.id !== 'gh').map((node) => {
              const isActive = node.id === hub.id;
              return (
                <path
                  key={`arc-${node.id}`}
                  d={buildCurvePath(ORIGIN_GHANA, node)}
                  fill="none"
                  stroke={isActive ? '#d43e1c' : 'rgba(69, 179, 124, 0.45)'}
                  strokeWidth={isActive ? 2.8 : 1.5}
                  strokeDasharray={isActive ? '7 5' : '4 5'}
                  pointerEvents="none"
                  className={isActive ? 'supply-arc-active' : ''}
                />
              );
            })}

            {/* Interactive Hub Nodes */}
            {HUB_NODES.map((node) => {
              const hubMeta = GLOBAL_HUBS.find((h) => h.id === node.id)!;
              const isSelected = node.id === hub.id;
              const isOrigin = node.id === 'gh';
              return (
                <g
                  key={node.id}
                  onClick={() => onChangeHub(node.id)}
                  style={{ cursor: 'pointer', outline: 'none' }}
                  role="button"
                  tabIndex={0}
                  aria-label={`Switch to ${hubMeta.name} hub (${hubMeta.currencyCode})`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onChangeHub(node.id);
                    }
                  }}
                >
                  {/* Generous transparent hit target covering dot and label */}
                  <circle cx={node.x} cy={node.y} r="32" fill="transparent" />
                  {(isSelected || isOrigin) && (
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={isSelected ? 17 : 12}
                      fill={isSelected ? 'rgba(212, 62, 28, 0.24)' : 'rgba(69, 179, 124, 0.22)'}
                      className={isSelected ? 'map-pulse-ring' : ''}
                    />
                  )}
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={isSelected ? 7.5 : 5.5}
                    fill={isSelected ? '#d43e1c' : isOrigin ? '#45b37c' : '#f6f6f2'}
                    stroke="#0d241c"
                    strokeWidth="2"
                  />
                  <text
                    x={node.labelX}
                    y={node.labelY}
                    textAnchor="middle"
                    fill={isSelected ? '#f6f6f2' : 'rgba(246, 246, 242, 0.82)'}
                    fontSize="12.5"
                    fontWeight={isSelected ? '700' : '500'}
                    fontFamily="Plus Jakarta Sans, sans-serif"
                  >
                    {node.shortLabel} ({hubMeta.currencyCode})
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Live Telemetry Strip for Selected Map Hub */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '1rem',
            paddingTop: '1.25rem',
            borderTop: '1px solid var(--border-on-forest)',
          }}
        >
          <div>
            <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)' }}>
              Active metro corridors
            </div>
            <div style={{ fontWeight: 600, color: '#f6f6f2', marginTop: '0.2rem' }}>
              {hub.cities.join(', ')}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)' }}>
              Certified partner kitchens
            </div>
            <div className="tabular" style={{ fontWeight: 700, color: '#45b37c', marginTop: '0.2rem', fontSize: '1.1rem' }}>
              {hub.partnerCount} kitchens active
            </div>
          </div>
          <div>
            <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)' }}>
              Dispatch SLA
            </div>
            <div style={{ fontWeight: 600, color: '#f6f6f2', marginTop: '0.2rem' }}>
              {hub.leadTimeLabel}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)' }}>
              Default kitchen scale
            </div>
            <div style={{ fontWeight: 600, color: '#f6f6f2', marginTop: '0.2rem' }}>
              {hub.defaultUnit === 'metric' ? 'Metric (g / ml / °C)' : 'U.S. (oz / cups / °F)'}
            </div>
          </div>
        </div>
      </section>

      {/* Interactive 5-Stage Live 20-Guest Party Fulfillment Pipeline Simulator */}
      <section
        style={{
          padding: '1.75rem',
          borderRadius: 'var(--radius-md)',
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-subtle)',
          display: 'grid',
          gap: '1.4rem',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: '1rem' }}>
          <div>
            <h2 className="section-heading" style={{ fontSize: '1.65rem' }}>
              Trace a live 20-guest order in {primaryCity}
            </h2>
            <p className="prose-muted" style={{ marginTop: '0.35rem', marginBottom: 0 }}>
              Watch how Va Dunu software automates bulk ingredient fulfillment, local partner
              dispatch, food-safety QA, and instant settlement without owning a single brick-and-mortar kitchen.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.6rem' }}>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                setTraceStage(0);
                setTraceRunning(true);
              }}
            >
              <Play size={15} />
              {traceRunning ? 'Simulating order...' : `Simulate ${primaryCity} order`}
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setTraceRunning(false);
                setTraceStage(0);
              }}
            >
              <RotateCcw size={14} /> Reset
            </button>
          </div>
        </div>

        <div className="pipeline-grid">
          {pipelineStages.map((stage, idx) => {
            const done = idx < traceStage;
            const active = idx === traceStage;
            return (
              <button
                key={stage.title}
                type="button"
                className={`pipeline-step ${active ? 'active' : ''} ${done ? 'done' : ''}`}
                onClick={() => {
                  setTraceRunning(false);
                  setTraceStage(idx);
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                  <span className="tabular" style={{ fontWeight: 700, fontSize: 'var(--text-sm)', color: active ? 'var(--accent)' : done ? 'var(--state-fresh)' : 'var(--text-muted)' }}>
                    {done ? 'Completed' : active ? 'Executing now' : 'Queued'}
                  </span>
                  {done && <Check size={14} className="text-fresh" />}
                </div>
                <div className="subheading" style={{ marginTop: '0.35rem' }}>
                  {stage.title}
                </div>
                <p className="meta-line" style={{ marginTop: '0.35rem', marginBottom: '0.65rem' }}>
                  {stage.detail}
                </p>
                <div className="tabular" style={{ fontWeight: 700, fontSize: 'var(--text-sm)', color: 'var(--text-primary)' }}>
                  {stage.metric}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Home-Cook Micro-Kitchen & Certified Kit-Maker Earnings Calculator */}
      <section
        style={{
          padding: '1.75rem',
          borderRadius: 'var(--radius-md)',
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-subtle)',
          display: 'grid',
          gap: '1.4rem',
        }}
      >
        <div>
          <h2 className="section-heading" style={{ fontSize: '1.65rem' }}>
            Certified home-cook &amp; kit-supplier earnings ({hub.name})
          </h2>
          <p className="prose-muted" style={{ marginTop: '0.35rem', marginBottom: 0 }}>
            Selling standardized boxes unlocks a distributed network of certified Ghanaian cooks who
            fulfill weekend parties and assemble local fresh-paired kits using Va Dunu bulk pouches.
          </p>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: '1.5rem',
          }}
        >
          <label style={{ display: 'grid', gap: '0.4rem', fontSize: 'var(--text-sm)' }}>
            <span style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
              <span>Weekend 20-guest parties fulfilled / mo</span>
              <strong className="tabular text-accent">{partnerEventsPerMonth} events</strong>
            </span>
            <input
              type="range"
              min={2}
              max={20}
              step={1}
              value={partnerEventsPerMonth}
              onChange={(e) => setPartnerEventsPerMonth(Number(e.target.value))}
              style={{ width: '100%', accentColor: 'var(--accent)' }}
            />
          </label>

          <label style={{ display: 'grid', gap: '0.4rem', fontSize: 'var(--text-sm)' }}>
            <span style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
              <span>Local Box Kits supplied / mo</span>
              <strong className="tabular text-accent">{partnerBoxKitsPerMonth} kits</strong>
            </span>
            <input
              type="range"
              min={10}
              max={160}
              step={5}
              value={partnerBoxKitsPerMonth}
              onChange={(e) => setPartnerBoxKitsPerMonth(Number(e.target.value))}
              style={{ width: '100%', accentColor: 'var(--accent)' }}
            />
          </label>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
            gap: '1rem',
            paddingTop: '1rem',
            borderTop: '1px solid var(--border-subtle)',
          }}
        >
          <div>
            <div className="meta-line">Partner monthly take-home</div>
            <div className="tabular" style={{ fontSize: '1.55rem', fontWeight: 700, color: 'var(--state-fresh)' }}>
              {formatHubPrice(monthlyTotalPartnerNetUsd, hub)}
            </div>
          </div>
          <div>
            <div className="meta-line">Va Dunu bulk supply rev</div>
            <div className="tabular" style={{ fontSize: '1.55rem', fontWeight: 700 }}>
              {formatHubPrice(monthlyVaDunuBulkFromPartnerUsd, hub)}
            </div>
          </div>
          <div>
            <div className="meta-line">Prep hours saved by bases</div>
            <div className="tabular" style={{ fontSize: '1.55rem', fontWeight: 700 }}>
              {monthlyHoursSaved} hrs/mo
            </div>
          </div>
          <div>
            <div className="meta-line">Quality standard</div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontWeight: 600, marginTop: '0.25rem' }}>
              <ShieldCheck size={16} className="text-fresh" /> Standardized OS specs
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
