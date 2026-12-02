import { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { ArrowRight, Camera, Check, Package, QrCode, ShieldCheck, X } from 'lucide-react';
import { PRODUCT_BY_ID } from '../data/commerce';
import { RECIPE_BY_ID } from '../data/recipes';
import { verifyQrBatchCode } from '../services/api';
import type { GlobalHub } from '../types/cookbook';
import { playTimerChime } from '../utils/formatters';

interface BoxScannerModalProps {
  hub: GlobalHub;
  onClose: () => void;
  onLaunchBoxCook: (recipeId: string, guests: number) => void;
  onSelectKit?: (kitId: string) => void;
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
  verifiedByServer?: boolean;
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
  {
    code: 'VD-SUP-2622',
    productId: 'KIT-SOUPS',
    recipeId: 'VD-022',
    defaultGuests: 6,
    originTrace: 'Single-origin Ghanaian palm nut cream, stone-milled roasted groundnut paste & whole prekese pods',
    packedAtHub: 'Double-pot ambient box · Eliminates palm fruit pounding',
    freshDate: 'Best through Dec 2027',
    heatProfile: 'Rich Aromatic Mild + Scotch Bonnet Sachet',
  },
];

export function BoxScannerModal({ hub, onClose, onLaunchBoxCook, onSelectKit }: BoxScannerModalProps) {
  const [scanMode, setScanMode] = useState<'batch' | 'camera'>('batch');
  const [selectedBatch, setSelectedBatch] = useState<BoxBatch>(SAMPLE_BATCHES[0]);
  const [manualInput, setManualInput] = useState('');
  const [guests, setGuests] = useState(6);
  const [scanning, setScanning] = useState(false);
  const [cameraStatus, setCameraStatus] = useState<string>('Point your phone or laptop camera at any Va Dunu Box Kit QR lid code.');
  const [cameraActive, setCameraActive] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const authenticateCode = useCallback(async (rawCode: string) => {
    const extracted = rawCode.match(/VD-[A-Z]{3}-\d{4}/i)?.[0]?.toUpperCase() || rawCode.trim().toUpperCase();
    setScanning(true);
    setManualInput(extracted);

    const serverBatch = await verifyQrBatchCode(extracted);
    if (serverBatch) {
      setSelectedBatch({
        code: serverBatch.code,
        productId: serverBatch.product_id,
        recipeId: serverBatch.recipe_id,
        defaultGuests: serverBatch.default_guests,
        originTrace: serverBatch.origin_trace,
        packedAtHub: serverBatch.packed_at_hub,
        freshDate: serverBatch.fresh_date,
        heatProfile: serverBatch.heat_profile,
        verifiedByServer: true,
      });
      setGuests(serverBatch.default_guests);
      setScanning(false);
      return;
    }

    const fallback = SAMPLE_BATCHES.find((b) => b.code.toUpperCase() === extracted);
    if (fallback) {
      setSelectedBatch(fallback);
      setGuests(fallback.defaultGuests);
    }
    window.setTimeout(() => setScanning(false), 320);
  }, []);

  // Verify initial default batch live against backend on mount
  useEffect(() => {
    void authenticateCode(SAMPLE_BATCHES[0].code);
  }, [authenticateCode]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  // Native PWA Rear Camera + jsQR Frame Loop
  useEffect(() => {
    if (scanMode !== 'camera') {
      stopCamera();
      return;
    }

    let cancelled = false;
    let frameTimer: number | undefined;

    const startCamera = async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraStatus('Camera API unavailable in this browser context. Use a sample box or type your lid code.');
        return;
      }
      try {
        setCameraStatus('Requesting rear camera stream...');
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraActive(true);
        setCameraStatus('Live camera active. Hold Va Dunu Box Kit QR code inside the frame.');

        frameTimer = window.setInterval(() => {
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (!video || !canvas || video.readyState < 2) return;
          const w = video.videoWidth || 480;
          const h = video.videoHeight || 360;
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) return;
          ctx.drawImage(video, 0, 0, w, h);
          const imageData = ctx.getImageData(0, 0, w, h);
          const decoded = jsQR(imageData.data, w, h);
          if (decoded?.data) {
            playTimerChime();
            setCameraStatus(`QR decoded: ${decoded.data}`);
            void authenticateCode(decoded.data);
            setScanMode('batch');
          }
        }, 180);
      } catch {
        setCameraStatus('Camera permission denied or no camera attached. Switch back to Demo / Lid Code anytime.');
        setCameraActive(false);
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      if (frameTimer) window.clearInterval(frameTimer);
      stopCamera();
    };
  }, [scanMode, stopCamera, authenticateCode]);

  const product = PRODUCT_BY_ID[selectedBatch.productId];
  const recipe = RECIPE_BY_ID[selectedBatch.recipeId];

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Scan Va Dunu Box Kit QR code"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          stopCamera();
          onClose();
        }
      }}
    >
      <div className="modal-shell" style={{ maxWidth: '840px' }}>
        <div className="modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <QrCode size={18} className="text-accent" />
            <h2 className="subheading" style={{ fontSize: '1.15rem' }}>
              Scan Va Dunu box kit
            </h2>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <div className="segmented-control" role="tablist" aria-label="Scanner input mode">
              <button
                type="button"
                role="tab"
                aria-selected={scanMode === 'batch'}
                className={`segmented-option ${scanMode === 'batch' ? 'active' : ''}`}
                style={{ padding: '0.35rem 0.75rem' }}
                onClick={() => setScanMode('batch')}
              >
                Lid code / sample
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={scanMode === 'camera'}
                className={`segmented-option ${scanMode === 'camera' ? 'active' : ''}`}
                style={{ padding: '0.35rem 0.75rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                onClick={() => setScanMode('camera')}
              >
                <Camera size={14} /> Live camera
              </button>
            </div>
            <button
              type="button"
              className="icon-control"
              onClick={() => {
                stopCamera();
                onClose();
              }}
              aria-label="Close scanner"
            >
              <X size={17} />
            </button>
          </div>
        </div>

        <div className="modal-body-grid">
          {/* Left: Native PWA Camera Stream OR Lid Batch Selector */}
          <div style={{ display: 'grid', gap: '1rem', alignContent: 'start' }}>
            {scanMode === 'camera' ? (
              <div className="qr-viewfinder" style={{ padding: 0, minHeight: '240px', display: 'grid', placeItems: 'center' }}>
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  style={{
                    width: '100%',
                    height: '240px',
                    objectFit: 'cover',
                    display: cameraActive ? 'block' : 'none',
                  }}
                />
                <canvas ref={canvasRef} style={{ display: 'none' }} />
                {cameraActive && <div className="qr-scan-line scanning" />}
                {!cameraActive && (
                  <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-on-forest-muted)', fontSize: 'var(--text-sm)' }}>
                    <Camera size={34} style={{ color: '#f39a82', margin: '0 auto 0.65rem' }} />
                    <div>{cameraStatus}</div>
                  </div>
                )}
              </div>
            ) : (
              <div className="qr-viewfinder">
                <div className={`qr-scan-line ${scanning ? 'scanning' : ''}`} />
                <div style={{ position: 'relative', zIndex: 2, textAlign: 'center' }}>
                  <QrCode size={44} strokeWidth={1.4} style={{ color: '#f6f6f2', margin: '0 auto 0.65rem' }} />
                  <div className="tabular" style={{ fontWeight: 700, color: '#f6f6f2', fontSize: '1.05rem' }}>
                    {scanning ? 'Authenticating batch...' : selectedBatch.code}
                  </div>
                  <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)', marginTop: '0.2rem' }}>
                    {selectedBatch.verifiedByServer ? 'Live SQLite registry verified' : `Calibrated for ${hub.name}`} (
                    {hub.defaultUnit === 'metric' ? 'Metric' : 'U.S.'})
                  </div>
                </div>
              </div>
            )}

            <div>
              <label htmlFor="box-code-input" className="meta-line" style={{ display: 'block', marginBottom: '0.35rem' }}>
                Enter printed lid code or tap a sample box below
              </label>
              <div style={{ display: 'flex', gap: '0.45rem' }}>
                <input
                  id="box-code-input"
                  type="text"
                  className="search-input"
                  style={{ paddingLeft: '0.85rem', flex: 1 }}
                  placeholder="e.g. VD-JLF-2604"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                />
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ height: '42px' }}
                  onClick={() => void authenticateCode(manualInput)}
                >
                  Verify
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gap: '0.4rem' }}>
              {SAMPLE_BATCHES.map((batch) => {
                const prod = PRODUCT_BY_ID[batch.productId];
                const isSelected = batch.code === selectedBatch.code;
                return (
                  <button
                    key={batch.code}
                    type="button"
                    onClick={() => void authenticateCode(batch.code)}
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
                    <ShieldCheck size={15} />
                    {selectedBatch.verifiedByServer ? 'Server batch authenticated' : 'Batch authenticated'} · {selectedBatch.freshDate}
                  </div>
                  <h3 className="section-heading" style={{ fontSize: '1.55rem', marginTop: '0.25rem' }}>
                    {product.name}
                  </h3>
                  <p className="meta-line" style={{ marginTop: '0.35rem', marginBottom: 0 }}>
                    {selectedBatch.originTrace}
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

                <div style={{ display: 'grid', gap: '0.55rem' }}>
                  <button
                    type="button"
                    className="btn-primary"
                    style={{ width: '100%' }}
                    onClick={() => {
                      stopCamera();
                      onLaunchBoxCook(recipe.id, guests);
                      onClose();
                    }}
                  >
                    <Check size={16} />
                    Unlock {recipe.kitMode?.expressMinutes || recipe.totalMinutes}-min express cook OS
                    <ArrowRight size={16} />
                  </button>
                  {onSelectKit && (
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ width: '100%' }}
                      onClick={() => {
                        stopCamera();
                        onClose();
                        onSelectKit(product.id);
                      }}
                    >
                      <Package size={15} />
                      View full box unboxing &amp; reorder sizes
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
