interface SensorySwatch {
  id: string;
  label: string;
  color: string;
  status: string;
  guidance: string;
}

interface SensoryGaugeConfig {
  title: string;
  subtitle: string;
  swatches: SensorySwatch[];
}

export type SensoryGuideId = 'shito' | 'fire' | 'plantain' | 'dough' | 'tomato' | 'sobolo';

export const SENSORY_GUIDES: Record<SensoryGuideId, SensoryGaugeConfig> = {
  shito: {
    title: 'Shito caramelization curve',
    subtitle: 'Tap the color closest to your pot to calibrate heat and oil clarity.',
    swatches: [
      {
        id: 'blonde',
        label: 'Blonde onion',
        color: '#d4a35a',
        status: 'Keep frying (25+ min left)',
        guidance: 'Moisture is still evaporating. Stir frequently over medium heat before adding dried shrimp and herring.',
      },
      {
        id: 'amber',
        label: 'Deep amber',
        color: '#8f4419',
        status: 'Add aromatics & dried seafood',
        guidance: 'Onions are sweet and dry. Fold in tomato paste, ginger, and ground shrimp, then lower heat to prevent scorching.',
      },
      {
        id: 'mahogany',
        label: 'Mahogany gloss',
        color: '#3c180f',
        status: 'Target finish reached',
        guidance: 'Clear dark oil separates cleanly on top and aroma is savory, never bitter. Pull off heat immediately.',
      },
      {
        id: 'charred',
        label: 'Blackened / acrid',
        color: '#1b1110',
        status: 'Rescue needed',
        guidance: 'Heat was too high. Pour the top clean oil and upper layer into a fresh pan; never scrape scorched bottom crust.',
      },
    ],
  },
  fire: {
    title: 'Two-zone fire calibration',
    subtitle: 'Match your grill bed before placing skewers or whole fish.',
    swatches: [
      {
        id: 'sear',
        label: 'Direct coals (230°C / 450°F)',
        color: '#d43e1c',
        status: 'Sear & char crust',
        guidance: 'Use the hotter side to develop the crust. Move the food to the cooler side if the spice coating darkens too quickly.',
      },
      {
        id: 'indirect',
        label: 'Indirect zone (165°C / 325°F)',
        color: '#c97a26',
        status: 'Finish & baste safely',
        guidance: 'Move fish or chichinga here to cook through cleanly without burning peanut suya spice or tearing fish skin.',
      },
      {
        id: 'rest',
        label: 'Rest & oil-brush',
        color: '#2a8f63',
        status: 'Lock juices before slicing',
        guidance: 'Rest 5 minutes off flame, brush lightly with warm spice oil, and dust with fresh suya crumble before plating.',
      },
    ],
  },
  plantain: {
    title: 'Plantain ripeness calibration',
    subtitle: 'Tap your plantain skin color to calibrate oil temperature and cut size.',
    swatches: [
      {
        id: 'green',
        label: 'Firm green',
        color: '#4c7a3b',
        status: 'Best for Ampesi or chips',
        guidance: 'Starchy and unsweet. Too firm for classic kelewele; simmer in salted water for ampesi or slice paper-thin for chips.',
      },
      {
        id: 'striped',
        label: 'Yellow with black tips',
        color: '#d89b1e',
        status: 'Ideal for Kelewele & Red Red',
        guidance: 'Sweet yet holds crisp cubed edges. Fry at 180°C (355°F) in small batches and drain on a wire rack, never paper towels.',
      },
      {
        id: 'spotted',
        label: 'Heavily black-spotted',
        color: '#5a3a18',
        status: 'Ultra-sweet / Tatale ready',
        guidance: 'Very soft and sugary. Lower oil temperature to 170°C (340°F) so sugars caramelize slowly without burning, or mash for Tatale.',
      },
    ],
  },
  dough: {
    title: 'Starch dough texture check',
    subtitle: 'Tap the pot texture to adjust water splashes and paddle pressure.',
    swatches: [
      {
        id: 'slurry',
        label: 'Thin milky slurry',
        color: '#e5dfd1',
        status: 'Dissolve lumps cold first',
        guidance: 'Whisk smooth before heat rises. Once thick bubbles appear, switch to a broad Banku Ta paddle.',
      },
      {
        id: 'lumpy',
        label: 'Thickening / uneven',
        color: '#cfc4ad',
        status: 'Press hard against pot wall',
        guidance: 'Lower burner to medium-low. Drive the flat blade firmly along the pot curve to iron out dry pockets.',
      },
      {
        id: 'glossy',
        label: 'Smooth, glossy & pulling clean',
        color: '#2a8f63',
        status: 'Target elasticity reached',
        guidance: 'Add a small splash of water, cover to steam 3 minutes, fold smooth one last time, and mold warm in a damp bowl.',
      },
    ],
  },
  tomato: {
    title: 'Tomato & oil-split reduction gauge',
    subtitle: 'Look at the surface and edges of the stew. Which looks closest?',
    swatches: [
      {
        id: 'pale',
        label: 'Pale watery orange',
        color: '#df7847',
        status: 'Too raw (keep reducing)',
        guidance: 'Raw tomato water is still high. Keep simmering uncovered, stirring occasionally. Check again when the water has cooked off and the oil begins to show.',
      },
      {
        id: 'acidic',
        label: 'Bright tomato red',
        color: '#c43b24',
        status: 'Halfway reduced',
        guidance: 'Stir every 3 minutes so caramelized paste stays loose. Wait until glossy red oil separates around the pot rim.',
      },
      {
        id: 'brick',
        label: 'Deep brick oil-split',
        color: '#7d1e12',
        status: 'Base is ready',
        guidance: 'Sweet, smoky, zero metallic acidity, with shimmering red oil pooling cleanly. The base is ready for the next step in this recipe.',
      },
      {
        id: 'sticking',
        label: 'Dark crust catching',
        color: '#34130f',
        status: 'Drop heat immediately',
        guidance: 'Add 2 tablespoons warm water or stock to deglaze gently without scraping burned black bits into the glossy base.',
      },
    ],
  },
  sobolo: {
    title: 'Taste the chilled sobolo',
    subtitle: 'Take a sip before adding ice. What do you taste?',
    swatches: [
      { id: 'strong', label: 'Too concentrated', color: '#761b39', status: 'Dilute gradually', guidance: 'Stir in a little chilled water and taste again.' },
      { id: 'flat', label: 'Needs brightness', color: '#a32e4d', status: 'Adjust the lime', guidance: 'Add a squeeze of lime, stir and taste cold.' },
      { id: 'balanced', label: 'Tart with a ginger finish', color: '#ba3150', status: 'Ready to pour', guidance: 'Keep the pitcher chilled and add ice to the glasses at service.' },
    ],
  },
};
