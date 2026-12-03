import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { ArrowRight, Camera, Check, Package, QrCode, X } from 'lucide-react';
import { PRODUCT_BY_ID } from '../data/commerce';
import { RECIPE_BY_ID } from '../data/recipes';
import { verifyQrBatchCode } from '../services/api';
import { createLidScan, lidCode, lidScanMessage, type LidScanState } from '../../packages/core/src/services/lidVerification';
import type { GlobalHub } from '../types/cookbook';
import { playTimerChime } from '../utils/formatters';

interface BoxScannerModalProps {
  hub: GlobalHub;
  onClose: () => void;
  onLaunchBoxCook: (recipeId: string, guests: number) => void;
  onSelectKit?: (kitId: string) => void;
}

export function BoxScannerModal({ hub, onClose, onLaunchBoxCook, onSelectKit }: BoxScannerModalProps) {
  const [scanMode, setScanMode] = useState<'batch' | 'camera'>('batch');
  const [scan, setScan] = useState<LidScanState>({ status: 'idle' });
  const scanner = useMemo(() => createLidScan(verifyQrBatchCode, (state) => {
    if (state.status === 'verified') setGuests(state.batch.default_guests);
    setScan(state);
  }), []);
  const selectedBatch = scan.status === 'verified' ? scan.batch : undefined;
  const [manualInput, setManualInput] = useState('');
  const [guests, setGuests] = useState(6);
  const scanning = scan.status === 'checking';
  const [cameraStatus, setCameraStatus] = useState<string>('Point your phone or laptop camera at any Va Dunu Box Kit QR lid code.');
  const [cameraActive, setCameraActive] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => () => scanner.cancel(), [scanner]);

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
        setCameraStatus('Camera API unavailable in this browser context. Type your printed lid code instead.');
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
        if (cancelled) return;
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
            window.clearInterval(frameTimer);
            setManualInput(lidCode(decoded.data, true) || '');
            void scanner.submit(decoded.data, true);
            setScanMode('batch');
          }
        }, 180);
      } catch {
        if (cancelled) return;
        setCameraStatus('Camera not available. Switch to Lid code and enter it manually.');
        setCameraActive(false);
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      if (frameTimer) window.clearInterval(frameTimer);
      stopCamera();
    };
  }, [scanMode, stopCamera, scanner]);

  const product = selectedBatch ? PRODUCT_BY_ID[selectedBatch.product_id] : undefined;
  const recipe = selectedBatch ? RECIPE_BY_ID[selectedBatch.recipe_id] : undefined;
  const close = () => {
    scanner.cancel();
    stopCamera();
    onClose();
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Scan Va Dunu Box Kit QR code"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          close();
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
                Lid code
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={scanMode === 'camera'}
                className={`segmented-option ${scanMode === 'camera' ? 'active' : ''}`}
                style={{ padding: '0.35rem 0.75rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                onClick={() => {
                  if (scanMode === 'camera') return;
                  scanner.reset();
                  setScanMode('camera');
                }}
              >
                <Camera size={14} /> Live camera
              </button>
            </div>
            <button
              type="button"
              className="icon-control"
              onClick={close}
              aria-label="Close scanner"
            >
              <X size={17} />
            </button>
          </div>
        </div>

        <p className="meta-line" style={{ margin: '0.75rem 1rem 0' }}>Scanner preview. Live lid verification is not open.</p>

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
                    {scanning ? 'Checking lid code…' : selectedBatch?.code || 'Lid verification'}
                  </div>
                  <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)', marginTop: '0.2rem' }}>
                    {`Measures for ${hub.name}`} (
                    {hub.defaultUnit === 'metric' ? 'Metric' : 'U.S.'})
                  </div>
                </div>
              </div>
            )}

            {scanMode === 'batch' && <form onSubmit={(event) => {
              event.preventDefault();
              void scanner.submit(manualInput);
            }}>
              <label htmlFor="box-code-input" className="meta-line" style={{ display: 'block', marginBottom: '0.35rem' }}>
                Enter the printed lid code
              </label>
              <div style={{ display: 'flex', gap: '0.45rem' }}>
                <input
                  id="box-code-input"
                  type="text"
                  className="search-input"
                  style={{ paddingLeft: '0.85rem', flex: 1 }}
                  placeholder="VD-ABC-1234"
                  value={manualInput}
                  autoCapitalize="characters"
                  autoCorrect="off"
                  onChange={(e) => {
                    scanner.reset();
                    setManualInput(e.target.value);
                  }}
                />
                <button type="submit" className="btn-secondary" disabled={!manualInput.trim() || scanning} style={{ height: '42px' }}>
                  Verify
                </button>
              </div>
            </form>}
            <p className="meta-line" role="status" aria-live="polite">{lidScanMessage(scan)}</p>

          </div>

          {/* Right: Authenticated Provenance & 1-Click Express Cook Unlock */}
          <div style={{ display: 'grid', gap: '1.1rem', alignContent: 'start' }}>
            {selectedBatch && product && recipe && (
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
                    {selectedBatch.fresh_date}
                  </div>
                  <h3 className="section-heading" style={{ fontSize: '1.55rem', marginTop: '0.25rem' }}>
                    {product.name}
                  </h3>
                  <p className="meta-line" style={{ marginTop: '0.35rem', marginBottom: 0 }}>
                    {selectedBatch.origin_trace}
                  </p>
                </div>

                <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.85rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600, fontSize: 'var(--text-sm)', marginBottom: '0.45rem' }}>
                    <Package size={15} className="text-accent" /> Pouches inside this box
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
                      onLaunchBoxCook(recipe.id, guests);
                      close();
                    }}
                  >
                    <Check size={16} />
                    Start {recipe.kitMode?.expressMinutes || recipe.totalMinutes}-min guided cook
                    <ArrowRight size={16} />
                  </button>
                  {onSelectKit && (
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ width: '100%' }}
                      onClick={() => {
                        close();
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
