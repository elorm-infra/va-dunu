import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  Flame,
  Minus,
  Package,
  Plus,
  ShieldCheck,
  ShoppingBag,
} from 'lucide-react';
import { formatHubPrice } from '../data/commerce';
import {
  FORGE_HARDWARE,
  type ForgeHardwarePiece,
} from '../data/forge';
import {
  submitForgePreorder,
  type ForgeReservationResult,
} from '../services/api';
import type { CartItem, GlobalHub } from '../types/cookbook';

interface ForgePreorderShowcaseProps {
  hub: GlobalHub;
  initialSku?: string;
  onAddToCart: (item: Omit<CartItem, 'id'>) => void;
}

export function ForgePreorderShowcase({ hub, initialSku, onAddToCart }: ForgePreorderShowcaseProps) {
  const initialPiece =
    FORGE_HARDWARE.find((p) => p.sku === initialSku) || FORGE_HARDWARE[0];
  const [selectedSku, setSelectedSku] = useState<ForgeHardwarePiece['sku']>(initialPiece.sku);
  const [selectedFinish, setSelectedFinish] = useState<string>(initialPiece.finishes[0].name);
  const [galleryIndex, setGalleryIndex] = useState<number>(0);
  const [paymentPlan, setPaymentPlan] = useState<'deposit' | 'full'>('deposit');
  const [quantity, setQuantity] = useState<number>(1);
  const [bagAddedToast, setBagAddedToast] = useState<boolean>(false);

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

  const piece = FORGE_HARDWARE.find((p) => p.sku === selectedSku) || FORGE_HARDWARE[0];
  const knife = FORGE_HARDWARE.find((p) => p.sku === 'FORGE-05');
  const board = FORGE_HARDWARE.find((p) => p.sku === 'FORGE-06');
  const activeUnitUsd = paymentPlan === 'full' ? piece.fullPriceUsd : piece.depositUsd;
  const lineTotalUsd = activeUnitUsd * quantity;
  const activePhoto = piece.gallery[galleryIndex] || piece.image;

  const handleSelectPiece = (next: ForgeHardwarePiece) => {
    setSelectedSku(next.sku);
    setSelectedFinish(next.finishes[0].name);
    setGalleryIndex(0);
    setQuantity(1);
    setConfirmation(null);
    setErrorMsg(null);
    setBagAddedToast(false);
  };

  const handleQuickAddToBag = () => {
    onAddToCart({
      productId: `${piece.sku}-${paymentPlan}`,
      name: `${piece.code} · ${piece.name}`,
      category: 'Cookware',
      variantLabel: `${selectedFinish} · ${paymentPlan === 'full' ? 'Full Founding Pre-Order' : 'Batch #001 Deposit'}`,
      unitPriceUsd: activeUnitUsd,
      quantity,
      image: piece.image,
    });
    setBagAddedToast(true);
    setTimeout(() => setBagAddedToast(false), 2200);
  };

  const handleReserve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerEmail.trim() || !customerEmail.includes('@')) {
      setErrorMsg('Enter a valid email address.');
      return;
    }
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const { reservation } = await submitForgePreorder({
        sku: piece.sku,
        finish: selectedFinish,
        paymentPlan,
        hubId: hub.id,
        currencyCode: hub.currencyCode,
        customerName: customerName.trim() || 'Founding Member',
        customerEmail: customerEmail.trim(),
        city: city.trim() || hub.name,
      });
      setConfirmation(reservation);
    } catch {
      window.alert('Va Dunu is in preview. This action is not available yet; nothing was submitted or charged.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="va-dunu-forge" aria-labelledby="forge-heading" className="forge-stage">
      {/* Forge collection */}
      <div className="forge-stage-head">
        <div style={{ minWidth: 0 }}>
          <h2 id="forge-heading" className="section-heading" style={{ color: '#f6f6f2', fontSize: 'clamp(1.75rem, 3.6vw, 2.85rem)' }}>
            Va Dunu Forge: cookware &amp; prep tools built for Ghanaian heat
          </h2>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', color: '#f39a82', fontSize: 'var(--text-sm)', fontWeight: 600, marginTop: '0.45rem' }}>
            <Flame size={15} />
            Founding Batch #001 · 6 Heirloom Pieces + Founder Suite
          </div>
          <p style={{ margin: '0.55rem 0 0', fontSize: 'var(--text-body)', color: 'var(--text-on-forest-muted)', maxWidth: '66ch' }}>
            Wider evaporation floors, Volta clay shear ridges, flat anti-spin skewers, hammered VG-10 Damascus steel,
            and 2.25-inch end-grain iroko boards. Product details and availability are subject to confirmation.
            Live checkout and reservations are not available in this preview.
          </p>
        </div>

      </div>

      {/* Cookware Piece Selector Strip */}
      <div className="forge-sku-strip" role="tablist" aria-label="Va Dunu Forge cookware pieces">
        {FORGE_HARDWARE.map((item) => {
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
              <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem', width: '100%' }}>
                <span className="tabular" style={{ fontSize: '0.78rem', color: isSelected ? '#f39a82' : 'var(--text-on-forest-muted)', fontWeight: 700 }}>
                  {item.code}
                </span>

              </span>
              <span style={{ fontWeight: 600, fontSize: 'var(--text-sm)', color: '#f6f6f2' }}>
                {item.name.replace(/^FORGE \d+:\s*/i, '').split('(')[0].trim()}
              </span>
              <span className="tabular" style={{ fontSize: '0.8125rem', color: 'var(--text-on-forest-muted)' }}>
                {formatHubPrice(item.fullPriceUsd, hub)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Main Split: Gallery + Engineering LEFT | E-Commerce Configurator + Serial Form RIGHT */}
      <div className="forge-split">
        <div style={{ display: 'grid', gap: '1.25rem', alignContent: 'start' }}>
          {/* Main Gallery Image + Thumbnails */}
          <div style={{ display: 'grid', gap: '0.65rem' }}>
            <div style={{ position: 'relative', aspectRatio: '16 / 10', borderRadius: 'var(--radius-md)', overflow: 'hidden', border: '1px solid var(--border-on-forest)' }}>
              <img
                key={`${piece.sku}-${selectedFinish}-${galleryIndex}`}
                src={activePhoto}
                alt={piece.name}
                className="forge-photo-wipe"
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />

            </div>

            {piece.gallery.length > 1 && (
              <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
                {piece.gallery.map((src, i) => (
                  <button
                    key={`${piece.sku}-thumb-${i}`}
                    type="button"
                    aria-label={`View photo ${i + 1} of ${piece.name}`}
                    onClick={() => setGalleryIndex(i)}
                    style={{
                      width: '78px',
                      height: '54px',
                      padding: 0,
                      borderRadius: '8px',
                      overflow: 'hidden',
                      cursor: 'pointer',
                      border: i === galleryIndex ? '2px solid #f39a82' : '1px solid var(--border-on-forest)',
                      opacity: i === galleryIndex ? 1 : 0.65,
                      background: 'transparent',
                    }}
                  >
                    <img src={src} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Architectural Spec Blueprint + What's in the Box */}
          <div className="forge-blueprint-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '0.65rem' }}>
              <span style={{ fontWeight: 600, fontSize: 'var(--text-sm)', color: '#f6f6f2' }}>
                {piece.sku === 'FORGE-01' ? 'FORGE 01 thermal cross-section' : `${piece.code} engineering profile`}
              </span>
              <span className="tabular" style={{ fontSize: '0.8125rem', color: '#45b37c' }}>
                Planned: {piece.shipWindow}
              </span>
            </div>

            {piece.sku === 'FORGE-01' && (
              <svg
                viewBox="0 0 540 156"
                role="img"
                aria-label="FORGE 01 Wide-Floor Jollof Dutch Oven cross-section showing 12.2 inch evaporation floor and steam-lock lid"
                style={{ width: '100%', height: 'auto', display: 'block', marginBottom: '0.85rem' }}
              >
                <path d="M 110 44 Q 270 16 430 44 L 444 52 L 96 52 Z" fill="rgba(246, 246, 242, 0.08)" stroke="#f39a82" strokeWidth="1.6" />
                <rect x="248" y="18" width="44" height="12" rx="3" fill="#c97a26" />
                <path d="M 112 56 L 124 122 Q 128 132 140 132 L 400 132 Q 412 132 416 122 L 428 56" fill="rgba(246, 246, 242, 0.05)" stroke="#f6f6f2" strokeWidth="2.2" />
                <path d="M 112 66 L 82 66 Q 74 74 82 82 L 116 82" fill="none" stroke="#f6f6f2" strokeWidth="2" />
                <path d="M 428 66 L 458 66 Q 466 74 458 82 L 424 82" fill="none" stroke="#f6f6f2" strokeWidth="2" />
                <line x1="132" y1="98" x2="408" y2="98" stroke="#45b37c" strokeWidth="1.2" strokeDasharray="5 4" />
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

            <div style={{ marginTop: '1rem', paddingTop: '0.85rem', borderTop: '1px solid var(--border-on-forest)', display: 'grid', gap: '0.45rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: 'var(--text-sm)', fontWeight: 600, color: '#f6f6f2' }}>
                <Package size={15} color="#f39a82" />
                What&apos;s in the box · <span style={{ fontWeight: 400, color: 'var(--text-on-forest-muted)' }}>{piece.dimensions}</span>
              </div>
              <ul style={{ margin: 0, paddingLeft: '1.1rem', display: 'grid', gap: '0.25rem', fontSize: '0.84rem', color: 'var(--text-on-forest-muted)' }}>
                {piece.inTheBox.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <div style={{ fontSize: '0.82rem', color: '#45b37c', marginTop: '0.2rem' }}>
                Proposed warranty: {piece.warranty} · {piece.care}
              </div>
            </div>
          </div>

        </div>

        {/* Right: Pricing, Finish, Qty, Direct Bag CTA & Serialized Pre-Order Form */}
        <div className="forge-config-panel">
          <div>
            <h3 className="section-heading" style={{ color: '#f6f6f2', fontSize: '1.65rem' }}>
              {piece.name}
            </h3>

            <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.65rem', marginTop: '0.45rem' }}>
              <span className="tabular" style={{ fontFamily: 'var(--font-display)', fontSize: '1.75rem', fontWeight: 700, color: '#f6f6f2' }}>
                {formatHubPrice(piece.fullPriceUsd, hub)}
              </span>

            </div>

            <p style={{ margin: '0.4rem 0 0', fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)' }}>
              {piece.subtitle}
            </p>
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

          {/* Payment Plan + Quantity */}
          <div style={{ display: 'grid', gap: '0.65rem' }}>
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

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', border: '1px solid var(--border-on-forest)', borderRadius: '8px', padding: '0.2rem' }}>
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  style={{ width: '32px', height: '32px', display: 'grid', placeItems: 'center', background: 'transparent', border: 'none', color: '#f6f6f2', cursor: 'pointer' }}
                >
                  <Minus size={14} />
                </button>
                <span className="tabular" style={{ minWidth: '24px', textAlign: 'center', fontWeight: 700, color: '#f6f6f2' }}>
                  {quantity}
                </span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  onClick={() => setQuantity((q) => Math.min(6, q + 1))}
                  style={{ width: '32px', height: '32px', display: 'grid', placeItems: 'center', background: 'transparent', border: 'none', color: '#f6f6f2', cursor: 'pointer' }}
                >
                  <Plus size={14} />
                </button>
              </div>

              <button type="button" className="btn-primary" style={{ flex: '1 1 200px' }} onClick={handleQuickAddToBag}>
                <ShoppingBag size={16} />
                {bagAddedToast
                  ? 'Added to bag!'
                  : `Add to bag · ${formatHubPrice(lineTotalUsd, hub)}`}
              </button>
            </div>

            <div style={{ fontSize: '0.8125rem', color: '#45b37c' }}>
              Planned founding edition extras: {piece.founderBonus}
            </div>
          </div>

          {/* Direct Serial Certificate Reservation */}
          {confirmation ? (
            <div className="forge-certificate forge-cert-sheen">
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
                      unitPriceUsd: activeUnitUsd,
                      quantity,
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
            <form onSubmit={handleReserve} style={{ display: 'grid', gap: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid var(--border-on-forest)' }}>
              <div style={{ fontSize: '0.84rem', fontWeight: 600, color: '#f6f6f2' }}>
                Reservation preview · No payment is collected
              </div>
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
                Email for reservation preview
                <input
                  type="email"
                  required
                  className="forge-input"
                  placeholder="you@domain.com"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                />
              </label>

              {errorMsg && <div style={{ fontSize: 'var(--text-sm)', color: '#f39a82' }}>{errorMsg}</div>}

              <button type="submit" className="btn-secondary" disabled={submitting} style={{ borderColor: '#f39a82', color: '#f6f6f2' }}>
                <Check size={16} />
                {submitting
                  ? 'Checking availability…'
                  : `Preview reservation (${formatHubPrice(activeUnitUsd, hub)})`}
                <ArrowRight size={15} />
              </button>
            </form>
          )}

          {/* Prep Station Duo Cross-Sell Banner */}
          {knife && board && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.85rem',
                padding: '0.85rem',
                borderRadius: 'var(--radius-md)',
                backgroundColor: 'rgba(212, 62, 28, 0.12)',
                border: '1px solid rgba(243, 154, 130, 0.35)',
                flexWrap: 'wrap',
              }}
            >
              <img
                src="./images/forge-prep-duo.jpg"
                alt="Prep Station Duo: Damascus chef knife and end-grain iroko cutting board"
                style={{ width: '68px', height: '68px', borderRadius: '8px', objectFit: 'cover' }}
              />
              <div style={{ flex: '1 1 170px', minWidth: 0 }}>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#f39a82' }}>
                  Cookware bundle
                </div>
                <div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#f6f6f2' }}>
                  The Prep Station Duo (Knife + Board)
                </div>
                <div className="tabular" style={{ fontSize: '0.82rem', color: 'var(--text-on-forest-muted)' }}>
                  {formatHubPrice(knife.fullPriceUsd + board.fullPriceUsd - 36, hub)}
                  · {formatHubPrice(knife.depositUsd + board.depositUsd, hub)} deposit
                </div>
              </div>
              <button
                type="button"
                className="btn-primary"
                style={{ padding: '0.55rem 0.95rem', fontSize: '0.84rem' }}
                onClick={() =>
                  onAddToCart({
                    productId: 'FORGE-PREP-DUO-deposit',
                    name: 'Prep Station Duo · FORGE 05 + 06',
                    category: 'Cookware',
                    variantLabel: 'Wenge & Brass · Iroko & Walnut · Deposit',
                    unitPriceUsd: knife.depositUsd + board.depositUsd,
                    quantity: 1,
                    image: './images/forge-prep-duo.jpg',
                  })
                }
              >
                Add Duo deposit to bag
              </button>
            </div>
          )}

        </div>
      </div>
    </section>
  );
}
