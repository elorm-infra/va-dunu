import type { GlobalHub, GlobalHubId } from '../types/cookbook';

export const GLOBAL_HUBS: GlobalHub[] = [
  {
    id: 'us',
    name: 'United States',
    country: 'United States',
    cities: ['Washington DC', 'Atlanta', 'New York', 'Houston', 'Chicago'],
    currencyCode: 'USD',
    currencySymbol: '$',
    fxRateFromUsd: 1,
    defaultUnit: 'us',
    shippingFlatUsd: 8,
    freeShippingUsd: 75,
    leadTimeLabel: '2-day regional courier',
    localGrocersNote:
      'Fresh produce via standard supermarkets; specialty roots via international markets or Va Dunu Direct.',
    partnerCount: 18,
    bulkHubStatus: 'Live hub',
  },
  {
    id: 'au',
    name: 'Australia',
    country: 'Australia',
    cities: ['Sydney', 'Melbourne', 'Brisbane', 'Perth'],
    currencyCode: 'AUD',
    currencySymbol: 'A$',
    fxRateFromUsd: 1.54,
    defaultUnit: 'metric',
    shippingFlatUsd: 9,
    freeShippingUsd: 85,
    leadTimeLabel: 'Next-day metro hub dispatch',
    localGrocersNote:
      'Fresh ingredients tailored for Woolworths, Coles, and local African grocers; Va Dunu supplies shelf-stable bases via Sydney & Melbourne partners.',
    partnerCount: 7,
    bulkHubStatus: 'Partner network',
  },
  {
    id: 'uk',
    name: 'United Kingdom',
    country: 'United Kingdom',
    cities: ['London', 'Manchester', 'Birmingham', 'Bristol'],
    currencyCode: 'GBP',
    currencySymbol: '£',
    fxRateFromUsd: 0.79,
    defaultUnit: 'metric',
    shippingFlatUsd: 7,
    freeShippingUsd: 65,
    leadTimeLabel: 'Next-day UK dispatch',
    localGrocersNote:
      'Calibrated for Tesco, Sainsbury’s, and London Afro-Caribbean markets alongside Va Dunu UK fulfillment.',
    partnerCount: 14,
    bulkHubStatus: 'Live hub',
  },
  {
    id: 'ca',
    name: 'Canada',
    country: 'Canada',
    cities: ['Toronto', 'Ottawa', 'Calgary', 'Vancouver'],
    currencyCode: 'CAD',
    currencySymbol: 'C$',
    fxRateFromUsd: 1.38,
    defaultUnit: 'metric',
    shippingFlatUsd: 9,
    freeShippingUsd: 80,
    leadTimeLabel: '2-day Canadian hub',
    localGrocersNote: 'Paired with GTA and national grocers plus shelf-stable pantry fulfillment.',
    partnerCount: 9,
    bulkHubStatus: 'Partner network',
  },
  {
    id: 'eu',
    name: 'European Union',
    country: 'European Union',
    cities: ['Berlin', 'Amsterdam', 'Paris', 'Dublin'],
    currencyCode: 'EUR',
    currencySymbol: '€',
    fxRateFromUsd: 0.92,
    defaultUnit: 'metric',
    shippingFlatUsd: 9,
    freeShippingUsd: 80,
    leadTimeLabel: '2 to 3 day EU corridor',
    localGrocersNote: 'Metric recipes paired with fresh grocers across Rotterdam, Berlin, and European cities.',
    partnerCount: 6,
    bulkHubStatus: 'Expansion ready',
  },
  {
    id: 'gh',
    name: 'Ghana',
    country: 'Ghana',
    cities: ['Accra', 'Kumasi', 'Takoradi', 'Ho', 'Tamale'],
    currencyCode: 'GHS',
    currencySymbol: 'GH₵',
    fxRateFromUsd: 14.5,
    defaultUnit: 'metric',
    shippingFlatUsd: 4,
    freeShippingUsd: 45,
    leadTimeLabel: 'Same-day Accra & Kumasi courier',
    localGrocersNote:
      'Direct origin sourcing for prekese, hwentia, zomi palm oil, Pona yam, and kpakpo shito.',
    partnerCount: 22,
    bulkHubStatus: 'Live hub',
  },
];

export const HUB_BY_ID: Record<GlobalHubId, GlobalHub> = Object.fromEntries(
  GLOBAL_HUBS.map((h) => [h.id, h])
) as Record<GlobalHubId, GlobalHub>;

export function formatHubPrice(usdAmount: number, hub: GlobalHub): string {
  const converted = Math.round(usdAmount * hub.fxRateFromUsd);
  return `${hub.currencySymbol}${converted.toLocaleString()}`;
}

export function formatHubExactPrice(usdAmount: number, hub: GlobalHub): string {
  const converted = usdAmount * hub.fxRateFromUsd;
  if (hub.id === 'gh') {
    return `${hub.currencySymbol}${Math.round(converted).toLocaleString()}`;
  }
  return `${hub.currencySymbol}${converted.toFixed(2)}`;
}
