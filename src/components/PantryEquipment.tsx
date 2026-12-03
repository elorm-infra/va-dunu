import { useState } from 'react';
import { KITCHEN_EQUIPMENT, resolveEquipmentAffiliateUrl, type EquipmentAffiliateOffer } from '../data/principles';
import { FORGE_HARDWARE } from '../../packages/core/src/data/forge';
import './PantryEquipment.css';

const filters = ['All tools', 'Prep', 'Batch cooking', 'Live fire'] as const;
type GearFilter = typeof filters[number];

const edit: Record<string, { group: Exclude<GearFilter, 'All tools'>; title: string; cue: string }> = {
  'EQ-05': { group: 'Prep', title: 'Vitamix 5200', cue: 'Blend ginger, peppers and onions into a smooth seasoning base without thinning it more than you need to.' },
  'EQ-06': { group: 'Batch cooking', title: 'Instant Pot Duo Plus, 6 qt', cue: 'A hands-off option for black-eyed peas, soup stock and braising goat.' },
  'EQ-07': { group: 'Live fire', title: 'Weber Master-Touch, 22 in', cue: 'Room for direct and indirect heat when grilling whole tilapia or chichinga.' },
  'EQ-08': { group: 'Live fire', title: 'ThermoWorks Thermapen ONE', cue: 'Check the center of grilled fish or chicken without guessing from the outside.' },
  'EQ-09': { group: 'Prep', title: 'OXO Good Grips scale, 11 lb', cue: 'Weigh rice and measure ingredients consistently when scaling a recipe for guests.' },
  'EQ-10': { group: 'Prep', title: 'OXO Good Grips fine-mesh strainer, 8 in', cue: 'Strain hibiscus and ginger from sobolo, or rinse rice without losing grains.' },
};
const forge = KITCHEN_EQUIPMENT.flatMap((item) => {
  const concept = item.forgeSku && FORGE_HARDWARE.find((piece) => piece.sku === item.forgeSku);
  return concept ? [concept] : [];
});
const gear = KITCHEN_EQUIPMENT.flatMap((item) => {
  const details = edit[item.id];
  return item.monetization === 'affiliate' && details && item.affiliateOffers?.length
    ? [{ ...details, id: item.id, slot: item.slot, offers: item.affiliateOffers }]
    : [];
});
const amazonTag = import.meta.env.VITE_AMAZON_AFFILIATE_TAG || 'vadunu-20';

function RetailerLink({ offer, product }: { offer: EquipmentAffiliateOffer; product?: string }) {
  const retailer = offer.retailer === 'Amazon Kitchen' ? 'Amazon' : offer.retailer;
  const url = new URL(offer.url);
  const search = url.pathname === '/s' || url.pathname.includes('/search/');
  const label = search ? `Search ${retailer}` : `View at ${retailer}`;
  return (
    <a
      href={resolveEquipmentAffiliateUrl(offer.url, amazonTag)}
      target="_blank"
      rel="sponsored noopener noreferrer"
      className="gear-retailer"
    >
      {label}{product && <span className="sr-only"> for {product}</span>}
      <span className="gear-link-note">Paid link</span>
      <span aria-hidden="true">↗</span><span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

export function PantryEquipment({ onOpenForgeShop }: { onOpenForgeShop?: (sku?: string) => void }) {
  const [filter, setFilter] = useState<GearFilter>('All tools');
  const shown = gear.filter((item) => filter === 'All tools' || item.group === filter);
  return (
    <section className="pantry-equipment" aria-labelledby="gear-title">
      <div className="gear-lead">
        <p className="gear-kicker">Va Dunu / Equipment</p>
        <h1 id="gear-title">Tools that earn their place.</h1>
        <p>Start with the job, not the brand.</p>
      </div>

      <section aria-labelledby="retail-gear-title">
        <div className="gear-section-head">
          <h2 id="retail-gear-title">The kitchen edit</h2>
          <p>Check price and availability with the retailer. We may earn a commission on purchases through paid links.</p>
        </div>
        <div className="gear-toolbar">
          <div role="group" aria-label="Filter equipment by cooking task" className="gear-filters">
            {filters.map((name) => (
              <button type="button" key={name} aria-pressed={filter === name} onClick={() => setFilter(name)}>
                {name}
              </button>
            ))}
          </div>
          <p className="gear-count" role="status">{shown.length} {shown.length === 1 ? 'tool' : 'tools'}</p>
        </div>
        <div className="gear-grid">
          {shown.map(({ id, group, slot, title, cue, offers }) => (
            <article className="gear-card" key={id}>
              <div className="gear-card-copy">
                <p className="gear-kicker">{group} <span aria-hidden="true">/</span> {slot}</p>
                <h3>{title}</h3>
                <p>{cue}</p>
              </div>
              <RetailerLink offer={offers[0]} product={title} />
              {offers.length > 1 && (
                <details className="gear-alternatives">
                  <summary>Another place to look</summary>
                  {offers.slice(1).map((offer) => <RetailerLink key={offer.retailer} offer={offer} />)}
                </details>
              )}
            </article>
          ))}
        </div>
      </section>

      <section className="gear-forge" aria-labelledby="gear-forge-title">
        <div className="gear-section-head">
          <p className="gear-kicker">Concept collection</p>
          <h2 id="gear-forge-title">Va Dunu Forge</h2>
          <p>Cookware we’re designing around Ghanaian cooking. These are previews, not products available to order.</p>
        </div>
        <div className="gear-forge-list">
          {forge.map(({ sku, code, name }) => (
            <article className="gear-forge-item" key={sku}>
              <p className="gear-kicker">{code}</p>
              <h3>{name}</h3>
              <a
                href={`#/shop/${sku}`}
                onClick={(event) => {
                  if (!onOpenForgeShop || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  onOpenForgeShop(sku);
                }}
              >
                View concept<span className="sr-only">: {name}</span> <span aria-hidden="true">→</span>
              </a>
            </article>
          ))}
        </div>
      </section>
    </section>
  );
}
