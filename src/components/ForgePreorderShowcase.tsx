import { FirstScreenJump } from './FirstScreenJump';
import { useEffect, useState } from 'react';
import { ArrowRight, Bookmark, BookmarkCheck } from 'lucide-react';
import { FORGE_HARDWARE, forgePieceBySku } from '../data/forge';
import './ForgePreorderShowcase.css';

const FIRST_POT_SKU = 'FORGE-01';
const SAVED_BATCH_KEY = 'va-dunu:forge:wide-floor-pot:first-batch';
type OtherForgeSku = Exclude<(typeof FORGE_HARDWARE)[number]['sku'], 'FORGE-01'>;
const archiveNotes: Record<OtherForgeSku, string> = {
  'FORGE-02': 'A ribbed vessel for grinding and mixing by hand.',
  'FORGE-03': 'An earlier take on grilling whole fish and skewers.',
  'FORGE-04': 'One concept for stirring banku and resting fried plantain.',
  'FORGE-05': 'An earlier knife concept for everyday prep.',
  'FORGE-06': 'An earlier cutting board concept for the prep station.',
  'FORGE-SUITE': 'An earlier collection proposal, not a current bundle.',
};

function ConceptArchive() {
  return (
    <section className="forge-archive-index" aria-labelledby="forge-archive-heading">
      <header>
        <p className="forge-pot-kicker">From the design archive</p>
        <h2 id="forge-archive-heading">Earlier Forge concepts</h2>
        <p>Explore what we’ve considered. These are not in the current preview and aren’t available to order.</p>
      </header>
      <ul>
        {FORGE_HARDWARE.filter(({ sku }) => sku !== FIRST_POT_SKU).map(({ code, name, sku }) => (
          <li key={sku}>
            <a href={`#/shop/${sku}`}>
              <span className="forge-archive-code">{code}</span>
              <strong>{name}</strong>
              <ArrowRight size={17} aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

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
        Bookmark this concept
      </button>
      <p id="forge-save-description">A bookmark on this device, separate from your preview bag. No waitlist, reservation, or payment.</p>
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
  if (legacyPiece && legacyPiece.sku !== FIRST_POT_SKU) {
    return (
      <section id="va-dunu-forge" aria-labelledby="forge-heading" className="forge-pot-page forge-pot-archive">
        <p className="forge-pot-kicker">{legacyPiece.code} · Archived Forge concept</p>
        <h1 id="forge-heading">{legacyPiece.name}</h1>
        <p>{archiveNotes[legacyPiece.sku]}</p>
        <p>This earlier concept is not part of the current preview and is not available to order.</p>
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
  return (
    <section id="va-dunu-forge" aria-labelledby="forge-heading" className="forge-pot-page">
      <div className="forge-pot-hero">
        <div className="forge-pot-story">
          <p className="forge-pot-kicker">Va Dunu Forge <span aria-hidden="true">/</span> Concept 01</p>
          <h1 id="forge-heading">A wider pot for party jollof</h1>
          <p className="forge-pot-lede">A cookware design in development, not yet for sale.</p>
          <p className="forge-pot-intent">
            The Wide-Floor Jollof Dutch Oven is designed to give the tomato base more room to reduce
            before the rice goes in.
          </p>
          <FirstScreenJump target="forge-pot-proposed">See the proposed design</FirstScreenJump>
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
          <FirstBatchSave />
        </div>
      </div>

      <div className="forge-pot-details">
        <section aria-labelledby="forge-pot-proposed">
          <h2 id="forge-pot-proposed" tabIndex={-1} className="first-screen-target">The proposed design</h2>
          <p>The broad base is the design focus. We haven’t confirmed final dimensions, materials, or capacity.</p>
        </section>
        <section aria-labelledby="forge-pot-stage">
          <h2 id="forge-pot-stage">Where it stands</h2>
          <p>
            This is a design preview, not a tested performance claim. Pricing and availability
            aren’t confirmed. Preorders and live lid verification are not open.
          </p>
        </section>
      </div>

      <ConceptArchive />
    </section>
  );
}
