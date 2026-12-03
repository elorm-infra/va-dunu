import { useEffect, useState } from 'react';
import { ArrowRight, Bookmark, BookmarkCheck } from 'lucide-react';
import { forgePieceBySku } from '../data/forge';
import './ForgePreorderShowcase.css';

const FIRST_POT_SKU = 'FORGE-01';
const SAVED_BATCH_KEY = 'va-dunu:forge:wide-floor-pot:first-batch';
const usd = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', maximumFractionDigits: 0,
});

function readSavedBatch() {
  try {
    return window.localStorage.getItem(SAVED_BATCH_KEY) === 'saved';
  } catch {
    return false;
  }
}

function FirstBatchSave() {
  const [saved, setSaved] = useState(readSavedBatch);
  const [storageError, setStorageError] = useState(false);

  useEffect(() => {
    const update = (event: StorageEvent) => {
      if (event.key === SAVED_BATCH_KEY || event.key === null) setSaved(readSavedBatch());
    };
    window.addEventListener('storage', update);
    return () => window.removeEventListener('storage', update);
  }, []);

  return (
    <div className="forge-pot-action">
      <button
        type="button"
        className="forge-pot-save"
        aria-pressed={saved}
        aria-describedby="forge-save-description"
        onClick={() => {
          try {
            const next = !readSavedBatch();
            if (next) window.localStorage.setItem(SAVED_BATCH_KEY, 'saved');
            else window.localStorage.removeItem(SAVED_BATCH_KEY);
            setSaved(next);
            setStorageError(false);
          } catch {
            setStorageError(true);
          }
        }}
      >
        {saved ? <BookmarkCheck size={18} aria-hidden="true" /> : <Bookmark size={18} aria-hidden="true" />}
        Save first batch on this device
      </button>
      <p id="forge-save-description">A bookmark in this browser only. No waitlist, reservation, or payment.</p>
      <p className="forge-pot-save-status" role="status">
        {storageError
          ? 'Could not update your bookmark. Storage may be unavailable in this browser.'
          : saved ? 'Bookmarked in this browser. Select again to remove.' : ''}
      </p>
    </div>
  );
}

export function ForgePreorderShowcase({ initialSku }: { initialSku?: string }) {
  const legacyPiece = initialSku && initialSku !== FIRST_POT_SKU ? forgePieceBySku(initialSku) : undefined;
  if (legacyPiece) {
    return (
      <section id="va-dunu-forge" aria-labelledby="forge-heading" className="forge-pot-page forge-pot-archive">
        <p className="forge-pot-kicker">{legacyPiece.code} · Archived Forge concept</p>
        <h1 id="forge-heading">{legacyPiece.name}</h1>
        <p>This earlier concept is not part of the first-batch preview and is not available to order.</p>
        <a href="#/shop/forge" className="forge-pot-return">
          See the first Forge concept <ArrowRight size={17} aria-hidden="true" />
        </a>
      </section>
    );
  }

  const pot = forgePieceBySku(FIRST_POT_SKU);
  if (!pot) {
    return <section id="va-dunu-forge" className="forge-pot-page"><h1>Forge preview unavailable</h1></section>;
  }
  const finish = pot.finishes.find(({ name }) => name === 'Volta Forest Matte');
  const base = pot.engineeringHighlights.find(({ label }) => label === 'Evaporation floor');
  return (
    <section id="va-dunu-forge" aria-labelledby="forge-heading" className="forge-pot-page">
      <div className="forge-pot-hero">
        <div className="forge-pot-story">
          <p className="forge-pot-kicker">Forge 01 <span aria-hidden="true">/</span> First-batch concept</p>
          <h1 id="forge-heading">A wider pot for party jollof</h1>
          <p className="forge-pot-lede">Built for the part of jollof you can’t rush.</p>
          <p className="forge-pot-intent">
            The Wide-Floor Jollof Dutch Oven is designed to give the tomato base more room to reduce
            before the rice goes in.
          </p>
        </div>

        <figure className="forge-pot-figure">
          <div className="forge-pot-canvas">
            <img
              src="./images/forge-jollof-pot-concept.svg"
              alt="Illustration of a wide, low forest-green pot with two loop handles and a brass-colored lid knob."
              width="760"
              height="560"
              fetchPriority="high"
            />
          </div>
          <figcaption>
            <span>Concept illustration, not a prototype photo</span>
            {finish && <span>Proposed finish: {finish.name}</span>}
          </figcaption>
        </figure>

        <div className="forge-pot-offer">
          <p className="forge-pot-price"><strong>{usd.format(pot.fullPriceUsd)} USD</strong> <span>Planned price</span></p>
          <FirstBatchSave />
        </div>
      </div>

      <div className="forge-pot-details">
        <section aria-labelledby="forge-pot-proposed">
          <h2 id="forge-pot-proposed">The proposed design</h2>
          <dl>
            <div><dt>Pot</dt><dd>{pot.name}</dd></div>
            {base && <div><dt>Base</dt><dd>{base.value}</dd></div>}
          </dl>
        </section>
        <section aria-labelledby="forge-pot-stage">
          <h2 id="forge-pot-stage">Where it stands</h2>
          <p>
            This is a design preview, not a tested performance claim. Final specifications,
            price and availability aren’t confirmed. Preorders are not open.
          </p>
        </section>
      </div>
    </section>
  );
}
