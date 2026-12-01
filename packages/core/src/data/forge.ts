export interface ForgeFinish {
  name: string;
  hex: string;
  note: string;
}

export interface ForgeReview {
  name: string;
  city: string;
  rating: number;
  title: string;
  quote: string;
  verified: boolean;
}

export type ForgeCategory = 'Cookware' | 'Prep' | 'Fire' | 'Tools' | 'Bundle';

export interface ForgeHardwarePiece {
  sku: 'FORGE-01' | 'FORGE-02' | 'FORGE-03' | 'FORGE-04' | 'FORGE-05' | 'FORGE-06' | 'FORGE-SUITE';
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
  // World-class commerce merchandising
  category: ForgeCategory;
  badge?: string;
  compareAtUsd?: number;
  gallery: string[];
  rating: number;
  reviewCount: number;
  inTheBox: string[];
  dimensions: string;
  care: string;
  warranty: string;
  reviews: ForgeReview[];
  pairsWith: ForgeHardwarePiece['sku'][];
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
    category: 'Cookware',
    badge: 'Bestseller',
    gallery: ['./images/dish-party-jollof.jpg', './images/hero-ghana-table.jpg', './images/dish-waakye.jpg'],
    rating: 4.9,
    reviewCount: 412,
    inTheBox: [
      '7.5 qt enameled cast-iron base',
      'Drip-ring steam-lock lid',
      'Brass serial medallion',
      'Silicone handle sleeves (pair)',
      'Jollof tempering field guide',
    ],
    dimensions: '12.2 in base · 14.6 in with handles · 5.8 kg',
    care: 'Hand wash warm, dry over low flame, wipe a few drops of oil on the rim. Never shock a hot pot with cold water.',
    warranty: 'Lifetime heirloom enamel warranty',
    reviews: [
      {
        name: 'Akosua B.',
        city: 'London',
        rating: 5,
        title: 'Finally, separate grains',
        quote: 'The wider floor changed my tomato base completely — the oil split in half the time and the rice never clumped.',
        verified: true,
      },
      {
        name: 'Marcus T.',
        city: 'Houston',
        rating: 5,
        title: 'Party-size, no scorching',
        quote: 'Cooked for 14 at a naming ceremony. Smoky bottom exactly where I wanted it and nowhere else.',
        verified: true,
      },
    ],
    pairsWith: ['FORGE-05', 'FORGE-06', 'FORGE-04'],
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
    category: 'Prep',
    badge: 'Artisan made',
    gallery: ['./images/dish-soups-fufu.jpg', './images/dish-shito-foundations.jpg', './images/dish-kontomire-ampesi.jpg'],
    rating: 4.8,
    reviewCount: 236,
    inTheBox: ['Ribbed Volta clay asanka', 'Turned hardwood tapoli pestle', 'Woven heat trivet', 'Kiln-mark provenance card'],
    dimensions: '9.5 in diameter · 3.4 in deep · 1.6 kg',
    care: 'Rinse with warm water and a soft brush. Air dry fully. No soap soaks, no dishwasher.',
    warranty: '2-year artisan craft guarantee',
    reviews: [
      { name: 'Efua M.', city: 'Toronto', rating: 5, title: 'Tastes like home', quote: 'My kpakpo shito finally has the right bright texture. The ridges do all the work.', verified: true },
      { name: 'Dan K.', city: 'Melbourne', rating: 4, title: 'Beautiful at the table', quote: 'Holds light soup hot for ages. Heavier than I expected, in a good way.', verified: true },
    ],
    pairsWith: ['FORGE-05', 'FORGE-06', 'FORGE-01'],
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
    category: 'Fire',
    gallery: ['./images/dish-banku-tilapia.jpg', './images/dish-chichinga-fire.jpg'],
    rating: 4.8,
    reviewCount: 189,
    inTheBox: ['2 hinged whole-fish baskets', '12 flat chichinga skewers', 'Raw / Cooked color-coded tongs', '1-second instant-read probe', 'Waxed canvas roll'],
    dimensions: 'Baskets 15 × 6.5 in · skewers 14 in',
    care: 'Dishwasher safe. Dry skewers before rolling into the canvas wrap.',
    warranty: '10-year stainless steel warranty',
    reviews: [
      { name: 'Kwame A.', city: 'Atlanta', rating: 5, title: 'One flip, perfect skin', quote: 'Tilapia skin stays on the fish, not the grate. Skewers really do not spin.', verified: true },
      { name: 'Sophie L.', city: 'Manchester', rating: 5, title: 'Summer essential', quote: 'The colour-coded tongs make hosting stress-free.', verified: true },
    ],
    pairsWith: ['FORGE-05', 'FORGE-06', 'FORGE-04'],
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
    category: 'Tools',
    gallery: ['./images/dish-fetri-akple.jpg', './images/dish-kelewele-street.jpg'],
    rating: 4.7,
    reviewCount: 158,
    inTheBox: ['16 in iroko banku ta paddle', 'Half-sheet crisping deck', 'Raised 304 airflow rack', 'Conditioning wax tin'],
    dimensions: 'Paddle 16 × 3.5 in · deck 18 × 13 in',
    care: 'Hand wash paddle, oil monthly with the wax tin. Rack and deck are dishwasher safe.',
    warranty: '5-year hardwood & steel warranty',
    reviews: [
      { name: 'Yaa O.', city: 'Accra', rating: 5, title: 'No more snapped spoons', quote: 'Banku turns glossy in minutes. The paddle has real backbone.', verified: true },
      { name: 'James R.', city: 'Dublin', rating: 4, title: 'Crispy kelewele every time', quote: 'The rack keeps plantain crisp for the whole table.', verified: true },
    ],
    pairsWith: ['FORGE-01', 'FORGE-06', 'FORGE-05'],
  },
  {
    sku: 'FORGE-05',
    code: 'FORGE 05',
    name: 'Volta Damascus Chef Knife (8 in)',
    subtitle: '67-layer hammered Damascus with a VG-10 core, brass bolster and contoured wenge handle.',
    fullPriceUsd: 148,
    depositUsd: 35,
    shipWindow: 'Ships Q2 2026',
    image: './images/forge-chef-knife.jpg',
    finishes: [
      { name: 'Wenge & Brass', hex: '#3B2A20', note: 'African wenge handle, satin brass bolster' },
      { name: 'Ebony & Blackened Brass', hex: '#1A1716', note: 'Dense ebony handle, oxidised brass' },
    ],
    engineeringHighlights: [
      { label: 'Steel', value: 'VG-10 core · 67-layer Damascus clad' },
      { label: 'Hardness', value: '60–61 HRC, 15° per-side edge' },
      { label: 'Profile', value: 'Rocking belly for chiffonade & mincing' },
      { label: 'Balance', value: 'Brass bolster balance point at the pinch grip' },
    ],
    whyItMatters:
      'Kontomire must be ribboned paper-thin without bruising, shallots diced fine for shito, and scotch bonnets seeded cleanly. A soft, thick blade crushes cell walls and bleeds flavour onto the board. FORGE 05 glides through leaf, onion and plantain with a single draw.',
    founderBonus: 'Laser-etched Founder serial on the spine + magnetic walnut edge guard.',
    linkedRecipeIds: ['VD-009', 'VD-025', 'VD-029'],
    category: 'Prep',
    badge: 'New',
    gallery: ['./images/forge-chef-knife.jpg', './images/forge-prep-duo.jpg', './images/dish-kontomire-ampesi.jpg'],
    rating: 4.9,
    reviewCount: 97,
    inTheBox: ['8 in Damascus chef knife', 'Magnetic walnut edge guard', 'Microfibre polishing cloth', 'Edge-care & honing card'],
    dimensions: 'Blade 8 in (203 mm) · overall 13.4 in · 215 g',
    care: 'Hand wash and dry immediately. Hone weekly, whetstone 2–3× a year. Never dishwasher.',
    warranty: 'Lifetime blade warranty + free first sharpening',
    reviews: [
      { name: 'Nana K.', city: 'New York', rating: 5, title: 'Kontomire ribbons in seconds', quote: 'Scary sharp and beautifully balanced. The brass bolster sits perfectly in my pinch grip.', verified: true },
      { name: 'Claire D.', city: 'Paris', rating: 5, title: 'A showpiece that works', quote: 'Shallots for shito, plantain for kelewele — it does everything and looks incredible on the board.', verified: true },
    ],
    pairsWith: ['FORGE-06', 'FORGE-01', 'FORGE-02'],
  },
  {
    sku: 'FORGE-06',
    code: 'FORGE 06',
    name: 'End-Grain Iroko & Walnut Cutting Board',
    subtitle: 'Thick end-grain checkerboard in West African iroko and walnut — kind to edges, built for generations.',
    fullPriceUsd: 128,
    depositUsd: 30,
    shipWindow: 'Ships Q2 2026',
    image: './images/forge-cutting-board.jpg',
    finishes: [
      { name: 'Iroko & Walnut Checker', hex: '#6B4A2E', note: 'Alternating golden iroko and dark walnut' },
      { name: 'Smoked Walnut', hex: '#3A2A1F', note: 'Single-species thermally darkened walnut' },
    ],
    engineeringHighlights: [
      { label: 'Construction', value: '2.25 in end-grain checkerboard' },
      { label: 'Edge care', value: 'Fibres part & close — blades stay sharp' },
      { label: 'Workflow', value: 'Deep juice groove + recessed side grips' },
      { label: 'Stability', value: 'Non-slip feet, kiln-dried to 7% moisture' },
    ],
    whyItMatters:
      'Glass and plastic boards dull a fine edge within weeks and slide when you rock-chop peppers. FORGE 06 is heavy enough to stay put, self-heals between cuts, and catches the juice from grilled tilapia and suya before it reaches the counter.',
    founderBonus: 'Branded Va Dunu Forge brass inlay + board butter tin.',
    linkedRecipeIds: ['VD-031', 'VD-025', 'VD-009'],
    category: 'Prep',
    badge: 'New',
    gallery: ['./images/forge-cutting-board.jpg', './images/forge-prep-duo.jpg', './images/dish-chichinga-fire.jpg'],
    rating: 4.9,
    reviewCount: 84,
    inTheBox: ['End-grain cutting board', 'Board butter (beeswax & mineral oil)', '4 non-slip feet (pre-fitted)', 'Care & oiling guide'],
    dimensions: '18 × 12 × 2.25 in · 4.3 kg',
    care: 'Wipe clean, stand to dry. Oil with board butter monthly. Never soak or dishwasher.',
    warranty: '10-year no-crack warranty',
    reviews: [
      { name: 'Tunde F.', city: 'Chicago', rating: 5, title: 'Heirloom quality', quote: 'Heavy, flat and gorgeous. It has not moved an inch while I chop.', verified: true },
      { name: 'Grace A.', city: 'Kumasi', rating: 5, title: 'The juice groove is genius', quote: 'Carved a whole grilled fish and nothing ran off the edge.', verified: true },
    ],
    pairsWith: ['FORGE-05', 'FORGE-03', 'FORGE-01'],
  },
  {
    sku: 'FORGE-SUITE',
    code: 'FORGE COMPLETE',
    name: 'Founding Chef 6-Piece Hardware Suite',
    subtitle: 'All six Va Dunu Forge pieces — oven, asanka, fire kit, paddle, knife & board — at 15% founder savings.',
    fullPriceUsd: 569,
    depositUsd: 135,
    shipWindow: 'Priority Q2/Q3 2026',
    image: './images/forge-prep-duo.jpg',
    finishes: [
      { name: 'Volta Forest Suite', hex: '#0D241C', note: 'Volta Forest Dutch Oven + Obsidian Asanka' },
      { name: 'Smoked Obsidian Suite', hex: '#1F2322', note: 'Full matte-black architectural suite' },
      { name: 'Accra Terracotta Suite', hex: '#9B3D24', note: 'Terracotta Dutch Oven + Raw Kpando Clay' },
    ],
    engineeringHighlights: [
      { label: 'Suite savings', value: 'Save $100 vs. $669 individual retail' },
      { label: 'Serialization', value: 'Matched Founder Edition #001 to #100' },
      { label: 'Lifetime cover', value: 'Heirloom cast-iron & steel warranty' },
      { label: 'Complimentary boxes', value: 'Party Jollof Box Kit + Black Shito included' },
    ],
    whyItMatters:
      'Outfits any home or certified partner kitchen globally with the exact thermal vessels, grinding clay, two-zone fire tools, dough hardware, and the knife-and-board prep station designed around Ghanaian technique.',
    founderBonus: 'Priority dispatch ahead of general release + 2 complimentary Va Dunu Box Kits.',
    linkedRecipeIds: ['VD-009', 'VD-015', 'VD-031', 'VD-025'],
    category: 'Bundle',
    badge: 'Save $100',
    compareAtUsd: 669,
    gallery: ['./images/forge-prep-duo.jpg', './images/hero-ghana-table.jpg', './images/dish-party-jollof.jpg', './images/dish-banku-tilapia.jpg'],
    rating: 5.0,
    reviewCount: 61,
    inTheBox: ['FORGE 01 Dutch Oven', 'FORGE 02 Asanka & Tapoli', 'FORGE 03 Fire & Fish Kit', 'FORGE 04 Banku Ta & Rack', 'FORGE 05 Damascus Chef Knife', 'FORGE 06 End-Grain Board', '2 complimentary Box Kits'],
    dimensions: 'Ships in 2 insulated parcels · ~22 kg total',
    care: 'Each piece ships with its own care card and conditioning kit.',
    warranty: 'Lifetime heirloom warranty across the suite',
    reviews: [
      { name: 'Abena & Chris', city: 'Sydney', rating: 5, title: 'Our whole kitchen, upgraded', quote: 'Matched serials, gorgeous packaging, and every piece earns its place. Worth every cent.', verified: true },
    ],
    pairsWith: ['FORGE-05', 'FORGE-06'],
  },
];

export const FORGE_FREE_SHIPPING_THRESHOLD_USD = 150;

export function forgePieceBySku(sku: string): ForgeHardwarePiece | undefined {
  return FORGE_HARDWARE.find((p) => p.sku === sku);
}

export function forgeSavingsUsd(piece: ForgeHardwarePiece): number {
  return piece.compareAtUsd ? piece.compareAtUsd - piece.fullPriceUsd : 0;
}
