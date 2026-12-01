import { useState } from 'react';
import { ArrowRight, Check, Package, QrCode, ShieldCheck, X } from 'lucide-react';
import { PRODUCT_BY_ID } from '../data/commerce';
import { RECIPE_BY_ID } from '../data/recipes';
import type { GlobalHub } from '../types/cookbook';

interface BoxScannerModalProps {
  hub: GlobalHub;
  onClose: () => void;
  onLaunchBoxCook: (recipeId: string, guests: number) => void;
}

interface BoxBatch {
  code: string;
  productId: string;
  recipeId: string;
  defaultGuests: number;
  originTrace: string;
  packedAtHub: string;
  freshDate: string;
  heatProfile: string;
}

const SAMPLE_BATCHES: BoxBatch[] = [
  {
    code: 'VD-JLF-2604',
    productId: 'KIT-JOLLOF',
    recipeId: 'VD-009',
    defaultGuests: 6,
    originTrace: 'Volta shallots, plum tomato reduction & aged Golden Sella basmati',
    packedAtHub: 'Ambient retort sealed · Ready for 45-min express cook',
    freshDate: 'Best through Aug 2027',
    heatProfile: 'House Medium Scotch Bonnet',
  },
  {
    code: 'VD-WKY-2611',
    productId: 'KIT-WAAKYE',
    recipeId: 'VD-010',
    defaultGuests: 6,
    originTrace: 'Northern Ghana sun-dried sorghum leaves, black-eyed peas & roasted cassava gari',
    packedAtHub: 'Ambient sealed · Ready for 50-min express cook',
    freshDate: 'Best through Nov 2027',
    heatProfile: 'House Medium + Mahogany Shito jar',
  },
  {
    code: 'VD-CHX-2619',
    productId: 'KIT-CHICHINGA',
    recipeId: 'VD-031',
    defaultGuests: 8,
    originTrace: 'Tamale roasted groundnut suya crust, smoked hwentia & ruby hibiscus concentrate',
    packedAtHub: 'Fire kit sealed · Ready for 30-min live grill',
    freshDate: 'Best through Jun 2027',
    heatProfile: 'Smoky Peanut-Ginger Medium',
  },
  {
    code: 'VD-BNK-2608',
    productId: 'KIT-BANKU',
    recipeId: 'VD-015',
    defaultGuests: 4,
    originTrace: '2:1 calibrated fermented corn-cassava flour & coastal kpakpo herb paste',
    packedAtHub: 'Ambient sealed · Saves 3 days fermentation',
    freshDate: 'Best through Sep 2027',
    heatProfile: 'Coastal Aromatic Mild-Medium',
  },
  {
    code: 'VD-RDR-2614',
    productId: 'KIT-REDRED',
    recipeId: 'VD-012',
    defaultGuests: 6,
    originTrace: 'Single-origin Volta Zomi red palm oil, quick-cook cowpeas & toasted gari',
    packedAtHub: '100% plant-based · Ready for 35-min express cook',
    freshDate: 'Best through Oct 2027',
    heatProfile: 'Warm Savory Mild',
  },
];

export function BoxScannerModal({ hub, onClose, onLaunchBoxCook }: BoxScannerModalProps) {
  const [selectedCode, setSelectedCode] = useState<string>(SAMPLE_BATCHES[0].code);
  const [manualInput, setManualInput] = useState('');
  const [guests, setGuests] = useState(6);
  const [scanning, setScanning] = useState(false);

  const activeBatch =
    SAMPLE_BATCHES.find(
      (b) =>
        b.code.toLowerCase() === manualInput.trim().toLowerCase() || b.code === selectedCode
    ) || SAMPLE_BATCHES[0];

  const product = PRODUCT_BY_ID[activeBatch.productId];
  const recipe = RECIPE_BY_ID[activeBatch.recipeId];

  const triggerSimulatedScan = (batch: BoxBatch) => {
    setScanning(true);
    setSelectedCode(batch.code);
    setManualInput(batch.code);
    setGuests(batch.defaultGuests);
    window.setTimeout(() => setScanning(false), 450);
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Scan Va Dunu Box Kit QR code"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-shell" style={{ maxWidth: '820px' }}>
        <div className="modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <QrCode size={18} className="text-accent" />
            <h2 className="subheading" style={{ fontSize: '1.15rem' }}>
              Scan Va Dunu box kit
            </h2>
          </div>
          <button type="button" className="icon-control" onClick={onClose} aria-label="Close scanner">
            <X size={17} />
          </button>
        </div>

        <div className="modal-body-grid">
          {/* Left: Viewfinder & Batch Code Selector */}
          <div style={{ display: 'grid', gap: '1rem', alignContent: 'start' }}>
            <div className="qr-viewfinder">
              <div className={`qr-scan-line ${scanning ? 'scanning' : ''}`} />
              <div style={{ position: 'relative', zIndex: 2, textAlign: 'center' }}>
                <QrCode size={44} strokeWidth={1.4} style={{ color: '#f6f6f2', margin: '0 auto 0.65rem' }} />
                <div className="tabular" style={{ fontWeight: 700, color: '#f6f6f2', fontSize: '1.05rem' }}>
                  {scanning ? 'Authenticating batch...' : activeBatch.code}
                </div>
                <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)', marginTop: '0.2rem' }}>
                  Verified for {hub.name} ({hub.defaultUnit === 'metric' ? 'Metric' : 'U.S.'})
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="box-code-input" className="meta-line" style={{ display: 'block', marginBottom: '0.35rem' }}>
                Enter printed lid code or tap a sample box below
              </label>
              <input
                id="box-code-input"
                type="text"
                className="search-input"
                style={{ paddingLeft: '0.85rem' }}
                placeholder="e.g. VD-JLF-2604"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
              />
            </div>

            <div style={{ display: 'grid', gap: '0.4rem' }}>
              {SAMPLE_BATCHES.map((batch) => {
                const prod = PRODUCT_BY_ID[batch.productId];
                const isSelected = batch.code === activeBatch.code;
                return (
                  <button
                    key={batch.code}
                    type="button"
                    onClick={() => triggerSimulatedScan(batch)}
                    className={`batch-pick-row ${isSelected ? 'active' : ''}`}
                  >
                    <span className="tabular" style={{ fontWeight: 700, whiteSpace: 'nowrap', flexShrink: 0 }}>
                      {batch.code}
                    </span>
                    <span style={{ fontSize: 'var(--text-sm)', opacity: 0.85, textAlign: 'right' }}>
                      {prod?.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Authenticated Provenance & 1-Click Express Cook Unlock */}
          <div style={{ display: 'grid', gap: '1.1rem', alignContent: 'start' }}>
            {product && recipe && (
              <>
                <div style={{ aspectRatio: '16 / 9', borderRadius: 'var(--radius-sm)', overflow: 'hidden' }}>
                  <img
                    src={product.image}
                    alt={product.name}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                </div>

                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: 'var(--state-fresh)', fontSize: 'var(--text-sm)', fontWeight: 600 }}>
                    <ShieldCheck size={15} /> Batch authenticated · {activeBatch.freshDate}
                  </div>
                  <h3 className="section-heading" style={{ fontSize: '1.55rem', marginTop: '0.25rem' }}>
                    {product.name}
                  </h3>
                  <p className="meta-line" style={{ marginTop: '0.35rem', marginBottom: 0 }}>
                    {activeBatch.originTrace}
                  </p>
                </div>

                <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.85rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600, fontSize: 'var(--text-sm)', marginBottom: '0.45rem' }}>
                    <Package size={15} className="text-accent" /> Pouches verified in this box
                  </div>
                  <ul style={{ margin: 0, paddingLeft: '1.1rem', display: 'grid', gap: '0.25rem', fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
                    {product.whatsInside.slice(0, 4).map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', paddingTop: '0.5rem' }}>
                  <span style={{ fontSize: 'var(--text-sm)', fontWeight: 600 }}>People cooking for</span>
                  <div className="segmented-control">
                    <button
                      type="button"
                      className="segmented-option"
                      onClick={() => setGuests((g) => Math.max(2, g - 2))}
                    >
                      -
                    </button>
                    <span className="tabular" style={{ padding: '0.45rem 0.9rem', fontSize: 'var(--text-sm)', fontWeight: 700 }}>
                      {guests} guests
                    </span>
                    <button
                      type="button"
                      className="segmented-option"
                      onClick={() => setGuests((g) => Math.min(24, g + 2))}
                    >
                      +
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  className="btn-primary"
                  style={{ width: '100%' }}
                  onClick={() => {
                    onLaunchBoxCook(recipe.id, guests);
                    onClose();
                  }}
                >
                  <Check size={16} />
                  Unlock {recipe.kitMode?.expressMinutes || recipe.totalMinutes}-min express cook OS
                  <ArrowRight size={16} />
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
