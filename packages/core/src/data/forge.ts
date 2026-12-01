export interface ForgeFinish {
  name: string;
  hex: string;
  note: string;
}

export interface ForgeHardwarePiece {
  sku: 'FORGE-01' | 'FORGE-02' | 'FORGE-03' | 'FORGE-04' | 'FORGE-SUITE';
  code: string;
  name: string;
  subtitle: string;
  fullPriceUsd: number;
  depositUsd: number;
  shipWindow: string;
  image: string;
  finishes: ForgeFinish[];
  engineeringHighlights: { label: string; value: string }[];
  whyItMatters: string;
  founderBonus: string;
  linkedRecipeIds: string[];
}

export const FORGE_HARDWARE: ForgeHardwarePiece[] = [
  {
    sku: 'FORGE-01',
    code: 'FORGE 01',
    name: 'Wide-Floor Jollof Dutch Oven (7.5 qt)',
    subtitle: 'Enameled cast iron re-proportioned for tomato reduction and separate-grain Jollof.',
    fullPriceUsd: 185,
    depositUsd: 45,
    shipWindow: 'Ships Q3 2026',
    image: './images/dish-party-jollof.jpg',
    finishes: [
      { name: 'Volta Forest Matte', hex: '#0D241C', note: 'Signature satin botanical enamel' },
      { name: 'Smoked Obsidian', hex: '#1F2322', note: 'Matte cast-iron charcoal exterior' },
      { name: 'Accra Terracotta', hex: '#9B3D24', note: 'Kiln-fired warm iron oxide glaze' },
    ],
    engineeringHighlights: [
      { label: 'Evaporation floor', value: '12.2 in (31 cm) wide base' },
      { label: 'Thermal mass', value: '5.8 kg heavy cast iron wall' },
      { label: 'Steam geometry', value: 'Recessed drip-ring steam lock lid' },
      { label: 'Heat compatibility', value: 'Induction, gas, oven & coals to 260°C' },
    ],
    whyItMatters:
      'Standard narrow Dutch ovens trap tomato water and scorch paste before onions caramelize. FORGE 01 expands the base diameter by 28% so tomato stew reaches deep brick oil-split cleanly and holds up to 1.5 kg of Golden Sella rice without clumping.',
    founderBonus: 'Includes brass serial medallion + complimentary Party Jollof Box Kit on full pre-order.',
    linkedRecipeIds: ['VD-009', 'VD-003', 'VD-001'],
  },
  {
    sku: 'FORGE-02',
    code: 'FORGE 02',
    name: 'Kpando Ribbed Asanka & Tapoli Vessel',
    subtitle: 'Hand-thrown Volta volcanic clay mortar & serving vessel crafted with Ghanaian artisans.',
    fullPriceUsd: 68,
    depositUsd: 20,
    shipWindow: 'Ships Q2 2026',
    image: './images/dish-soups-fufu.jpg',
    finishes: [
      { name: 'Kiln-Fired Obsidian', hex: '#262220', note: 'Smoked dark Volta reduction firing' },
      { name: 'Raw Kpando Terracotta', hex: '#8F4D34', note: 'Unbleached iron-rich earthen clay' },
    ],
    engineeringHighlights: [
      { label: 'Origin craft', value: 'Thrown in Kpando, Volta Region' },
      { label: 'Grinding profile', value: 'Concentric 3 mm shear-ridge ribs' },
      { label: 'Pestle', value: 'Turned solid West African hardwood' },
      { label: 'Thermal retention', value: 'Keeps soups & etor hot 40+ min at table' },
    ],
    whyItMatters:
      'Blenders aerate kpakpo shito and turn raw peppers pale and foamy. The deep concentric clay ridges shear green chiles, ginger, and shallots cleanly while releasing essential oils directly into the serving vessel.',
    founderBonus: 'Stamped with Kpando cooperative kiln mark + woven heat trivet.',
    linkedRecipeIds: ['VD-004', 'VD-022', 'VD-025'],
  },
  {
    sku: 'FORGE-03',
    code: 'FORGE 03',
    name: 'Two-Zone Fire & Whole-Fish Hardware Kit',
    subtitle: 'Commercial 304 stainless grilling baskets, anti-spin chichinga skewers, and instant probe.',
    fullPriceUsd: 94,
    depositUsd: 25,
    shipWindow: 'Ships Q2 2026',
    image: './images/dish-banku-tilapia.jpg',
    finishes: [
      { name: 'Brushed 304 Stainless', hex: '#8F9895', note: 'Marine-grade heavy-gauge steel' },
      { name: 'Blackened Steel Edition', hex: '#282E2C', note: 'High-heat anodized handles' },
    ],
    engineeringHighlights: [
      { label: 'Fish baskets', value: '2 hinged locks for 2.5 lb tilapia/snapper' },
      { label: 'Chichinga skewers', value: '12 flat 10 mm blades (zero spin)' },
      { label: 'Food safety', value: 'Color-coded Raw/Cooked tongs + 1s probe' },
      { label: 'Cleanliness', value: 'Dishwasher safe · canvas roll included' },
    ],
    whyItMatters:
      'Whole tilapia skin tears on open grates and round bamboo skewers spin meat uncontrollably. FORGE 03 locks whole fish cleanly for one-turn flipping and enforces zero raw-to-cooked cross-contamination.',
    founderBonus: 'Includes waxed canvas roll + Chichinga Spice Crust tin.',
    linkedRecipeIds: ['VD-031', 'VD-032', 'VD-033'],
  },
  {
    sku: 'FORGE-04',
    code: 'FORGE 04',
    name: 'Banku Ta Hardwood Paddle & Crisp-Fry Rack',
    subtitle: 'Broad beveled driving paddle paired with a commercial airflow plantain crisping deck.',
    fullPriceUsd: 46,
    depositUsd: 15,
    shipWindow: 'Ships Q2 2026',
    image: './images/dish-fetri-akple.jpg',
    finishes: [
      { name: 'Oiled Iroko Hardwood', hex: '#6E482A', note: 'Food-safe beeswax & mineral finish' },
    ],
    engineeringHighlights: [
      { label: 'Paddle geometry', value: '16 in broad beveled dough-driving edge' },
      { label: 'Crisping deck', value: 'Commercial half-sheet + raised 304 rack' },
      { label: 'Torque', value: 'Zero-flex spine for dense banku & akple' },
      { label: 'Texture', value: '360° airflow stops soggy kelewele' },
    ],
    whyItMatters:
      'Thin spoons snap in thick fermented corn dough, and paper towels steam hot kelewele soft within 90 seconds. FORGE 04 irons banku glossy against the pot wall and drains fried plantain crisp on all sides.',
    founderBonus: 'Laser-etched Va Dunu Forge handle mark + conditioning wax tin.',
    linkedRecipeIds: ['VD-015', 'VD-016', 'VD-029'],
  },
  {
    sku: 'FORGE-SUITE',
    code: 'FORGE COMPLETE',
    name: 'Founding Chef 4-Piece Hardware Suite',
    subtitle: 'All four Va Dunu Forge architectural pieces at 15% founder savings, matched serial numbers.',
    fullPriceUsd: 334,
    depositUsd: 85,
    shipWindow: 'Priority Q2/Q3 2026',
    image: './images/hero-ghana-table.jpg',
    finishes: [
      { name: 'Volta Forest Suite', hex: '#0D241C', note: 'Volta Forest Dutch Oven + Obsidian Asanka' },
      { name: 'Smoked Obsidian Suite', hex: '#1F2322', note: 'Full matte-black architectural suite' },
      { name: 'Accra Terracotta Suite', hex: '#9B3D24', note: 'Terracotta Dutch Oven + Raw Kpando Clay' },
    ],
    engineeringHighlights: [
      { label: 'Suite savings', value: 'Save $59 (15% off individual retail)' },
      { label: 'Serialization', value: 'Matched Founder Edition #001 to #100' },
      { label: 'Lifetime cover', value: 'Heirloom cast-iron & steel warranty' },
      { label: 'Complimentary boxes', value: 'Party Jollof Box Kit + Black Shito included' },
    ],
    whyItMatters:
      'Outfits any home or certified partner kitchen globally with the exact thermal vessels, grinding clay, two-zone fire tools, and dough hardware designed around Ghanaian technique.',
    founderBonus: 'Priority dispatch ahead of general release + 2 complimentary Va Dunu Box Kits.',
    linkedRecipeIds: ['VD-009', 'VD-015', 'VD-031', 'VD-025'],
  },
];
