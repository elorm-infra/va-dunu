import { useEffect, useState } from 'react';
import { ArrowRight, Check, Flame, ShieldCheck, ShoppingBag } from 'lucide-react';
import { formatHubPrice } from '../data/commerce';
import { FORGE_HARDWARE, type ForgeHardwarePiece } from '../data/forge';
import {
  fetchForgeBatchStats,
  submitForgePreorder,
  type ForgeBatchStatus,
  type ForgeReservationResult,
} from '../services/api';
import type { CartItem, GlobalHub } from '../types/cookbook';

interface ForgePreorderShowcaseProps {
  hub: GlobalHub;
  onAddToCart: (item: Omit<CartItem, 'id'>) => void;
}

export function ForgePreorderShowcase({ hub, onAddToCart }: ForgePreorderShowcaseProps) {
  const [batches, setBatches] = useState<ForgeBatchStatus[]>([]);
  const [liveSync, setLiveSync] = useState<boolean>(false);
  const [selectedSku, setSelectedSku] = useState<ForgeHardwarePiece['sku']>('FORGE-01');
  const [selectedFinish, setSelectedFinish] = useState<string>(FORGE_HARDWARE[0].finishes[0].name);
  const [paymentPlan, setPaymentPlan] = useState<'deposit' | 'full'>('deposit');

  // Pre-order reservation form state
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [city, setCity] = useState(hub.cities[0] || hub.name);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<ForgeReservationResult | null>(null);

  useEffect(() => {
    setCity(hub.cities[0] || hub.name);
  }, [hub]);

  useEffect(() => {
    void fetchForgeBatchStats().then(({ batches: b, live }) => {
      setBatches(b);
      setLiveSync(live);
    });
  }, []);

  const piece = FORGE_HARDWARE.find((p) => p.sku === selectedSku) || FORGE_HARDWARE[0];
  const liveBatch = batches.find((b) => b.sku === piece.sku);
  const reservedCount = liveBatch?.reserved_count ?? 318;
  const totalAlloc = liveBatch?.total_allocation ?? 500;
  const remaining = Math.max(0, totalAlloc - reservedCount);
  const fillPct = Math.min(100, Math.round((reservedCount / totalAlloc) * 100));

  const activePriceUsd = paymentPlan === 'full' ? piece.fullPriceUsd : piece.depositUsd;

  const handleSelectPiece = (next: ForgeHardwarePiece) => {
    setSelectedSku(next.sku);
    setSelectedFinish(next.finishes[0].name);
    setConfirmation(null);
    setErrorMsg(null);
  };

  const handleReserve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerEmail.trim() || !customerEmail.includes('@')) {
      setErrorMsg('Enter a valid email address to issue your serialized Batch #001 reservation.');
      return;
    }
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const { reservation, batches: nextBatches } = await submitForgePreorder({
        sku: piece.sku,
        finish: selectedFinish,
        paymentPlan,
        hubId: hub.id,
        currencyCode: hub.currencyCode,
        customerName: customerName.trim() || 'Founding Member',
        customerEmail: customerEmail.trim(),
        city: city.trim() || hub.name,
      });
      setBatches(nextBatches);
      setConfirmation(reservation);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="va-dunu-forge"
      aria-labelledby="forge-heading"
      className="forge-stage"
    >
      {/* Forge Editorial Header + Live Batch Counter */}
      <div className="forge-stage-head">
        <div style={{ minWidth: 0 }}>
          <h2 id="forge-heading" className="section-heading" style={{ color: '#f6f6f2', fontSize: 'clamp(1.75rem, 3.6vw, 2.85rem)' }}>
            Va Dunu Forge: cookware built for Ghanaian heat
          </h2>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', color: '#f39a82', fontSize: 'var(--text-sm)', fontWeight: 600, marginTop: '0.45rem' }}>
            <Flame size={15} />
            Founding Batch #001 Pre-Order · Serialized Hardware
          </div>
          <p style={{ margin: '0.55rem 0 0', fontSize: 'var(--text-body)', color: 'var(--text-on-forest-muted)', maxWidth: '64ch' }}>
            West African cooking demands wider evaporation floors, thick thermal walls, concentric
            grinding clay, and flat anti-spin fire steel. Reserve a serialized Founding Batch #001
            allocation with a refundable deposit or priority full pre-order.
          </p>
        </div>

        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)' }}>
            {liveSync ? 'Live SQLite allocation registry' : 'Founding batch registry'}
          </div>
          <div className="tabular" style={{ fontFamily: 'var(--font-display)', fontSize: '1.35rem', fontWeight: 700, color: '#45b37c' }}>
            {remaining} of {totalAlloc} left in Batch #001
          </div>
        </div>
      </div>

      {/* Hardware Piece Selector Strip */}
      <div className="forge-sku-strip" role="tablist" aria-label="Va Dunu Forge hardware pieces">
        {FORGE_HARDWARE.map((item) => {
          const b = batches.find((x) => x.sku === item.sku);
          const isSelected = item.sku === piece.sku;
          return (
            <button
              key={item.sku}
              type="button"
              role="tab"
              aria-selected={isSelected}
              className={`forge-sku-tab ${isSelected ? 'active' : ''}`}
              onClick={() => handleSelectPiece(item)}
            >
              <span className="tabular" style={{ fontSize: '0.78rem', color: isSelected ? '#f39a82' : 'var(--text-on-forest-muted)', fontWeight: 700 }}>
                {item.code}
              </span>
              <span style={{ fontWeight: 600, fontSize: 'var(--text-sm)', color: '#f6f6f2' }}>
                {item.name.replace(/^FORGE \d+:\s*/i, '').split('(')[0].trim()}
              </span>
              <span className="tabular" style={{ fontSize: '0.8125rem', color: 'var(--text-on-forest-muted)' }}>
                {formatHubPrice(item.fullPriceUsd, hub)} · {b ? `${b.reserved_count}/${b.total_allocation}` : 'Batch #001'}
              </span>
            </button>
          );
        })}
      </div>

      {/* Main Split: Engineering Blueprint + Photo LEFT | Live Serialized Pre-Order Form RIGHT */}
      <div className="forge-split">
        <div style={{ display: 'grid', gap: '1.35rem', alignContent: 'start' }}>
          {/* Photo + Cross-Section Blueprint Toggle for FORGE 01 */}
          <div style={{ aspectRatio: '16 / 10', borderRadius: 'var(--radius-md)', overflow: 'hidden', border: '1px solid var(--border-on-forest)' }}>
            <img
              src={piece.image}
              alt={piece.name}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          </div>

          {/* Architectural Industrial Spec Blueprint (SVG Cross-Section for Dutch Oven / Thermal Geometry) */}
          <div className="forge-blueprint-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '0.65rem' }}>
              <span style={{ fontWeight: 600, fontSize: 'var(--text-sm)', color: '#f6f6f2' }}>
                {piece.sku === 'FORGE-01' ? 'FORGE 01 thermal cross-section' : `${piece.code} engineering profile`}
              </span>
              <span className="tabular" style={{ fontSize: '0.8125rem', color: '#45b37c' }}>
                {piece.shipWindow}
              </span>
            </div>

            {piece.sku === 'FORGE-01' && (
              <svg
                viewBox="0 0 540 156"
                role="img"
                aria-label="FORGE 01 Wide-Floor Jollof Dutch Oven cross-section showing 12.2 inch evaporation floor and steam-lock lid"
                style={{ width: '100%', height: 'auto', display: 'block', marginBottom: '0.85rem' }}
              >
                {/* Lid silhouette with self-basting condensation dome */}
                <path
                  d="M 110 44 Q 270 16 430 44 L 444 52 L 96 52 Z"
                  fill="rgba(246, 246, 242, 0.08)"
                  stroke="#f39a82"
                  strokeWidth="1.6"
                />
                {/* Brass serial knob */}
                <rect x="248" y="18" width="44" height="12" rx="3" fill="#c97a26" />
                {/* Wide-floor cast iron vessel body */}
                <path
                  d="M 112 56 L 124 122 Q 128 132 140 132 L 400 132 Q 412 132 416 122 L 428 56"
                  fill="rgba(246, 246, 242, 0.05)"
                  stroke="#f6f6f2"
                  strokeWidth="2.2"
                />
                {/* Wide helper handles */}
                <path d="M 112 66 L 82 66 Q 74 74 82 82 L 116 82" fill="none" stroke="#f6f6f2" strokeWidth="2" />
                <path d="M 428 66 L 458 66 Q 466 74 458 82 L 424 82" fill="none" stroke="#f6f6f2" strokeWidth="2" />
                {/* Engraved batch liquid fill line */}
                <line x1="132" y1="98" x2="408" y2="98" stroke="#45b37c" strokeWidth="1.2" strokeDasharray="5 4" />
                {/* Dimension lines */}
                <line x1="126" y1="146" x2="414" y2="146" stroke="#f39a82" strokeWidth="1.2" />
                <text x="270" y="142" textAnchor="middle" fill="#f39a82" fontSize="11.5" fontFamily="Plus Jakarta Sans, sans-serif">
                  12.2 in (31 cm) extra-wide tomato evaporation floor (+28% area)
                </text>
                <text x="270" y="92" textAnchor="middle" fill="#45b37c" fontSize="11" fontFamily="Plus Jakarta Sans, sans-serif">
                  Laser-etched 1.5 kg Golden Sella batch fill line
                </text>
                <text x="270" y="42" textAnchor="middle" fill="rgba(246, 246, 242, 0.85)" fontSize="10.5" fontFamily="Plus Jakarta Sans, sans-serif">
                  Recessed self-basting steam lock ring
                </text>
              </svg>
            )}

            <p style={{ margin: '0 0 1rem', fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)', lineHeight: 1.55 }}>
              {piece.whyItMatters}
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.75rem' }}>
              {piece.engineeringHighlights.map((spec) => (
                <div key={spec.label} style={{ borderTop: '1px solid var(--border-on-forest)', paddingTop: '0.55rem' }}>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-on-forest-muted)' }}>{spec.label}</div>
                  <div style={{ fontSize: 'var(--text-sm)', fontWeight: 600, color: '#f6f6f2', marginTop: '0.1rem' }}>
                    {spec.value}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Finish Selection, Batch Progress Bar & Live Backend Reservation Form */}
        <div className="forge-config-panel">
          <div>
            <h3 className="section-heading" style={{ color: '#f6f6f2', fontSize: '1.65rem' }}>
              {piece.name}
            </h3>
            <p style={{ margin: '0.35rem 0 0', fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)' }}>
              {piece.subtitle}
            </p>
          </div>

          {/* Batch Allocation Meter */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-sm)', marginBottom: '0.35rem' }}>
              <span style={{ color: 'var(--text-on-forest-muted)' }}>Founding Batch #001 progress</span>
              <strong className="tabular" style={{ color: '#f39a82' }}>
                {reservedCount} / {totalAlloc} reserved ({fillPct}%)
              </strong>
            </div>
            <div style={{ height: '7px', borderRadius: '999px', backgroundColor: 'rgba(246, 246, 242, 0.14)', overflow: 'hidden' }}>
              <div style={{ width: `${fillPct}%`, height: '100%', backgroundColor: '#d43e1c', transition: 'width 320ms var(--ease-out)' }} />
            </div>
          </div>

          {/* Finish Swatches */}
          <div>
            <div style={{ fontSize: 'var(--text-sm)', fontWeight: 600, marginBottom: '0.45rem', color: '#f6f6f2' }}>
              Finish: <span style={{ color: '#f39a82' }}>{selectedFinish}</span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem' }}>
              {piece.finishes.map((fin) => {
                const active = fin.name === selectedFinish;
                return (
                  <button
                    key={fin.name}
                    type="button"
                    className={`sensory-swatch-btn ${active ? 'active' : ''}`}
                    onClick={() => setSelectedFinish(fin.name)}
                  >
                    <span className="sensory-color-dot" style={{ backgroundColor: fin.hex }} />
                    <span>{fin.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Payment Plan Toggle: Refundable Deposit vs Full Founding Pre-Order */}
          <div style={{ display: 'grid', gap: '0.4rem' }}>
            <span style={{ fontSize: 'var(--text-sm)', fontWeight: 600, color: '#f6f6f2' }}>
              Pre-order tier ({hub.currencyCode})
            </span>
            <div className="launcher-mode-toggle" style={{ height: '46px' }}>
              <button
                type="button"
                className={paymentPlan === 'deposit' ? 'active' : ''}
                onClick={() => setPaymentPlan('deposit')}
              >
                Deposit ({formatHubPrice(piece.depositUsd, hub)})
              </button>
              <button
                type="button"
                className={paymentPlan === 'full' ? 'active' : ''}
                onClick={() => setPaymentPlan('full')}
              >
                Full ({formatHubPrice(piece.fullPriceUsd, hub)})
              </button>
            </div>
            <div style={{ fontSize: '0.8125rem', color: '#45b37c' }}>
              {piece.founderBonus}
            </div>
          </div>

          {confirmation ? (
            <div className="forge-certificate">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: '#45b37c', fontWeight: 700, fontSize: 'var(--text-sm)' }}>
                <ShieldCheck size={16} />
                {confirmation.persistedToBackend ? 'Reservation recorded' : 'Offline preview · reservation unconfirmed'}
              </div>
              <div className="tabular" style={{ fontFamily: 'var(--font-display)', fontSize: '1.45rem', fontWeight: 700, color: '#f6f6f2', marginTop: '0.35rem' }}>
                {confirmation.sku} · {confirmation.persistedToBackend ? 'Serial' : 'Example serial'} #{confirmation.serialNumber} / {confirmation.totalAllocation}
              </div>
              <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)', marginTop: '0.35rem', display: 'grid', gap: '0.2rem' }}>
                <span>Reservation ID: <strong className="tabular" style={{ color: '#f6f6f2' }}>{confirmation.id}</strong></span>
                <span>Finish: <strong style={{ color: '#f6f6f2' }}>{confirmation.finish}</strong> · {confirmation.shipWindow}</span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', marginTop: '1rem' }}>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() =>
                    onAddToCart({
                      productId: `${piece.sku}-${paymentPlan}`,
                      name: confirmation.persistedToBackend ? `${piece.name} (Serial #${confirmation.serialNumber})` : piece.name,
                      category: 'Cookware',
                      variantLabel: `${confirmation.finish} · ${paymentPlan === 'full' ? 'Full Founding Pre-Order' : 'Batch #001 Deposit'}`,
                      unitPriceUsd: activePriceUsd,
                      quantity: 1,
                      image: piece.image,
                    })
                  }
                >
                  <ShoppingBag size={15} /> {confirmation.persistedToBackend ? 'Add reservation to bag' : 'Add cookware to bag'}
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ borderColor: 'var(--border-on-forest)', color: '#f6f6f2' }}
                  onClick={() => setConfirmation(null)}
                >
                  Reserve another piece
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleReserve} style={{ display: 'grid', gap: '0.75rem', paddingTop: '0.5rem', borderTop: '1px solid var(--border-on-forest)' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.65rem' }}>
                <label style={{ display: 'grid', gap: '0.25rem', fontSize: '0.8125rem', color: 'var(--text-on-forest-muted)' }}>
                  Your name
                  <input
                    type="text"
                    className="forge-input"
                    placeholder="Kwame Boateng"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                  />
                </label>
                <label style={{ display: 'grid', gap: '0.25rem', fontSize: '0.8125rem', color: 'var(--text-on-forest-muted)' }}>
                  Delivery city ({hub.name})
                  <input
                    type="text"
                    className="forge-input"
                    placeholder={hub.cities[0]}
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                  />
                </label>
              </div>

              <label style={{ display: 'grid', gap: '0.25rem', fontSize: '0.8125rem', color: 'var(--text-on-forest-muted)' }}>
                Email for serial certificate &amp; dispatch updates
                <input
                  type="email"
                  required
                  className="forge-input"
                  placeholder="you@domain.com"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                />
              </label>

              {errorMsg && (
                <div style={{ fontSize: 'var(--text-sm)', color: '#f39a82' }}>{errorMsg}</div>
              )}

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', alignItems: 'center', marginTop: '0.25rem' }}>
                <button type="submit" className="btn-primary" disabled={submitting} style={{ flex: '1 1 220px' }}>
                  <Check size={16} />
                  {submitting
                    ? 'Assigning serial number...'
                    : `Reserve Batch #001 (${formatHubPrice(activePriceUsd, hub)})`}
                  <ArrowRight size={15} />
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
