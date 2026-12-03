export interface ForgeFinish {
  name: string;
  hex: string;
  note: string;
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
  gallery: string[];
  inTheBox: string[];
  dimensions: string;
  care: string;
  warranty: string;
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
    shipWindow: 'Ships Q2 2027',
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
      'The wide base gives tomato reduction more surface area and leaves room to spread the rice.',
    founderBonus: 'Includes brass serial medallion + complimentary Party Jollof Box Kit on full pre-order.',
    linkedRecipeIds: ['VD-009', 'VD-003', 'VD-001'],
    category: 'Cookware',
    gallery: ['./images/dish-party-jollof.jpg', './images/hero-ghana-table.jpg', './images/dish-waakye.jpg'],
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
    pairsWith: ['FORGE-05', 'FORGE-06', 'FORGE-04'],
  },
  {
    sku: 'FORGE-02',
    code: 'FORGE 02',
    name: 'Kpando Ribbed Asanka & Tapoli Vessel',
    subtitle: 'Hand-thrown Volta volcanic clay mortar & serving vessel crafted with Ghanaian artisans.',
    fullPriceUsd: 68,
    depositUsd: 20,
    shipWindow: 'Ships Q2 2027',
    image: './images/dish-soups-fufu.jpg',
    finishes: [
      { name: 'Kiln-Fired Obsidian', hex: '#262220', note: 'Smoked dark Volta reduction firing' },
      { name: 'Raw Kpando Terracotta', hex: '#8F4D34', note: 'Unbleached iron-rich earthen clay' },
    ],
    engineeringHighlights: [
      { label: 'Origin craft', value: 'Thrown in Kpando, Volta Region' },
      { label: 'Grinding profile', value: 'Concentric 3 mm shear-ridge ribs' },
      { label: 'Pestle', value: 'Turned solid West African hardwood' },
      { label: 'Thermal retention', value: 'Thick clay serving vessel' },
    ],
    whyItMatters:
      'Concentric clay ridges and a hardwood pestle are designed for hand-grinding peppers, ginger and shallots in the serving vessel.',
    founderBonus: 'Stamped with Kpando cooperative kiln mark + woven heat trivet.',
    linkedRecipeIds: ['VD-004', 'VD-022', 'VD-025'],
    category: 'Prep',
    gallery: ['./images/dish-soups-fufu.jpg', './images/dish-shito-foundations.jpg', './images/dish-kontomire-ampesi.jpg'],
    inTheBox: ['Ribbed Volta clay asanka', 'Turned hardwood tapoli pestle', 'Woven heat trivet', 'Kiln-mark provenance card'],
    dimensions: '9.5 in diameter · 3.4 in deep · 1.6 kg',
    care: 'Rinse with warm water and a soft brush. Air dry fully. No soap soaks, no dishwasher.',
    warranty: '2-year artisan craft guarantee',
    pairsWith: ['FORGE-05', 'FORGE-06', 'FORGE-01'],
  },
  {
    sku: 'FORGE-03',
    code: 'FORGE 03',
    name: 'Two-Zone Fire & Whole-Fish Grill Kit',
    subtitle: 'Commercial 304 stainless grilling baskets, anti-spin chichinga skewers, and instant probe.',
    fullPriceUsd: 94,
    depositUsd: 25,
    shipWindow: 'Ships Q2 2027',
    image: './images/dish-banku-tilapia.jpg',
    finishes: [
      { name: 'Brushed 304 Stainless', hex: '#8F9895', note: 'Marine-grade heavy-gauge steel' },
      { name: 'Blackened Steel Edition', hex: '#282E2C', note: 'High-heat anodized handles' },
    ],
    engineeringHighlights: [
      { label: 'Fish baskets', value: '2 hinged locks for 2.5 lb tilapia/snapper' },
      { label: 'Chichinga skewers', value: '12 flat 10 mm blades' },
      { label: 'Food safety', value: 'Color-coded Raw/Cooked tongs + 1s probe' },
      { label: 'Cleanliness', value: 'Dishwasher safe · canvas roll included' },
    ],
    whyItMatters:
      'Hinged baskets hold whole fish for turning, and flat skewers are designed to limit spinning. Separate tongs help keep raw and cooked food apart.',
    founderBonus: 'Includes waxed canvas roll + Chichinga Spice Crust tin.',
    linkedRecipeIds: ['VD-031', 'VD-032', 'VD-033'],
    category: 'Fire',
    gallery: ['./images/dish-banku-tilapia.jpg', './images/dish-chichinga-fire.jpg'],
    inTheBox: ['2 hinged whole-fish baskets', '12 flat chichinga skewers', 'Raw / Cooked color-coded tongs', '1-second instant-read probe', 'Waxed canvas roll'],
    dimensions: 'Baskets 15 × 6.5 in · skewers 14 in',
    care: 'Dishwasher safe. Dry skewers before rolling into the canvas wrap.',
    warranty: '10-year stainless steel warranty',
    pairsWith: ['FORGE-05', 'FORGE-06', 'FORGE-04'],
  },
  {
    sku: 'FORGE-04',
    code: 'FORGE 04',
    name: 'Banku Ta Hardwood Paddle & Crisp-Fry Rack',
    subtitle: 'Broad beveled driving paddle paired with a commercial airflow plantain crisping deck.',
    fullPriceUsd: 46,
    depositUsd: 15,
    shipWindow: 'Ships Q2 2027',
    image: './images/dish-fetri-akple.jpg',
    finishes: [
      { name: 'Oiled Iroko Hardwood', hex: '#6E482A', note: 'Food-safe beeswax & mineral finish' },
    ],
    engineeringHighlights: [
      { label: 'Paddle geometry', value: '16 in broad beveled dough-driving edge' },
      { label: 'Crisping deck', value: 'Commercial half-sheet + raised 304 rack' },
      { label: 'Torque', value: 'Thick spine for dense banku & akple' },
      { label: 'Texture', value: 'Raised rack for airflow' },
    ],
    whyItMatters:
      'A broad beveled paddle is designed for stirring thick banku and akple. The raised rack lets air circulate around fried plantain.',
    founderBonus: 'Laser-etched Va Dunu Forge handle mark + conditioning wax tin.',
    linkedRecipeIds: ['VD-015', 'VD-016', 'VD-029'],
    category: 'Tools',
    gallery: ['./images/dish-fetri-akple.jpg', './images/dish-kelewele-street.jpg'],
    inTheBox: ['16 in iroko banku ta paddle', 'Half-sheet crisping deck', 'Raised 304 airflow rack', 'Conditioning wax tin'],
    dimensions: 'Paddle 16 × 3.5 in · deck 18 × 13 in',
    care: 'Hand wash paddle, oil monthly with the wax tin. Rack and deck are dishwasher safe.',
    warranty: '5-year hardwood & steel warranty',
    pairsWith: ['FORGE-01', 'FORGE-06', 'FORGE-05'],
  },
  {
    sku: 'FORGE-05',
    code: 'FORGE 05',
    name: 'Volta Damascus Chef Knife (8 in)',
    subtitle: '67-layer hammered Damascus with a VG-10 core, brass bolster and contoured wenge handle.',
    fullPriceUsd: 148,
    depositUsd: 35,
    shipWindow: 'Ships Q2 2027',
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
      'A curved 8-inch blade is designed for rocking through herbs and greens and mincing shallots and peppers.',
    founderBonus: 'Laser-etched Founder serial on the spine + magnetic walnut edge guard.',
    linkedRecipeIds: ['VD-009', 'VD-025', 'VD-029'],
    category: 'Prep',
    gallery: ['./images/forge-chef-knife.jpg', './images/forge-prep-duo.jpg', './images/dish-kontomire-ampesi.jpg'],
    inTheBox: ['8 in Damascus chef knife', 'Magnetic walnut edge guard', 'Microfibre polishing cloth', 'Edge-care & honing card'],
    dimensions: 'Blade 8 in (203 mm) · overall 13.4 in · 215 g',
    care: 'Hand wash and dry immediately. Hone weekly, whetstone 2–3× a year. Never dishwasher.',
    warranty: 'Lifetime blade warranty + free first sharpening',
    pairsWith: ['FORGE-06', 'FORGE-01', 'FORGE-02'],
  },
  {
    sku: 'FORGE-06',
    code: 'FORGE 06',
    name: 'End-Grain Iroko & Walnut Cutting Board',
    subtitle: 'Thick end-grain checkerboard in West African iroko and walnut.',
    fullPriceUsd: 128,
    depositUsd: 30,
    shipWindow: 'Ships Q2 2027',
    image: './images/forge-cutting-board.jpg',
    finishes: [
      { name: 'Iroko & Walnut Checker', hex: '#6B4A2E', note: 'Alternating golden iroko and dark walnut' },
      { name: 'Smoked Walnut', hex: '#3A2A1F', note: 'Single-species thermally darkened walnut' },
    ],
    engineeringHighlights: [
      { label: 'Construction', value: '2.25 in end-grain checkerboard' },
      { label: 'Edge care', value: 'End-grain wood cutting surface' },
      { label: 'Workflow', value: 'Deep juice groove + recessed side grips' },
      { label: 'Stability', value: 'Non-slip feet, kiln-dried to 7% moisture' },
    ],
    whyItMatters:
      'An end-grain work surface, side grips and a juice groove are designed for chopping and carving.',
    founderBonus: 'Branded Va Dunu Forge brass inlay + board butter tin.',
    linkedRecipeIds: ['VD-031', 'VD-025', 'VD-009'],
    category: 'Prep',
    gallery: ['./images/forge-cutting-board.jpg', './images/forge-prep-duo.jpg', './images/dish-chichinga-fire.jpg'],
    inTheBox: ['End-grain cutting board', 'Board butter (beeswax & mineral oil)', '4 non-slip feet (pre-fitted)', 'Care & oiling guide'],
    dimensions: '18 × 12 × 2.25 in · 4.3 kg',
    care: 'Wipe clean, stand to dry. Oil with board butter monthly. Never soak or dishwasher.',
    warranty: '10-year no-crack warranty',
    pairsWith: ['FORGE-05', 'FORGE-03', 'FORGE-01'],
  },
  {
    sku: 'FORGE-SUITE',
    code: 'FORGE COMPLETE',
    name: 'Founding Chef 6-Piece Cookware Suite',
    subtitle: 'All six Va Dunu Forge pieces — oven, asanka, fire kit, paddle, knife & board.',
    fullPriceUsd: 569,
    depositUsd: 135,
    shipWindow: 'Priority Q2 2027',
    image: './images/forge-prep-duo.jpg',
    finishes: [
      { name: 'Volta Forest Suite', hex: '#0D241C', note: 'Volta Forest Dutch Oven + Obsidian Asanka' },
      { name: 'Smoked Obsidian Suite', hex: '#1F2322', note: 'Full matte-black heirloom suite' },
      { name: 'Accra Terracotta Suite', hex: '#9B3D24', note: 'Terracotta Dutch Oven + Raw Kpando Clay' },
    ],
    engineeringHighlights: [
      { label: 'Complimentary boxes', value: 'Party Jollof Box Kit + Black Shito included' },
    ],
    whyItMatters:
      'The suite brings together cookware, grinding, grilling and prep tools designed around Ghanaian cooking techniques.',
    founderBonus: 'Includes 2 complimentary Va Dunu Box Kits.',
    linkedRecipeIds: ['VD-009', 'VD-015', 'VD-031', 'VD-025'],
    category: 'Bundle',
    gallery: ['./images/forge-prep-duo.jpg', './images/hero-ghana-table.jpg', './images/dish-party-jollof.jpg', './images/dish-banku-tilapia.jpg'],
    inTheBox: ['FORGE 01 Dutch Oven', 'FORGE 02 Asanka & Tapoli', 'FORGE 03 Fire & Fish Kit', 'FORGE 04 Banku Ta & Rack', 'FORGE 05 Damascus Chef Knife', 'FORGE 06 End-Grain Board', '2 complimentary Box Kits'],
    dimensions: 'Ships in 2 insulated parcels · ~22 kg total',
    care: 'Each piece ships with its own care card and conditioning kit.',
    warranty: 'Lifetime heirloom warranty across the suite',
    pairsWith: ['FORGE-05', 'FORGE-06'],
  },
];

export const FORGE_FREE_SHIPPING_THRESHOLD_USD = 150;

export function forgePieceBySku(sku: string): ForgeHardwarePiece | undefined {
  return FORGE_HARDWARE.find((p) => p.sku === sku);
}
