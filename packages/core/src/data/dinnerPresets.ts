export interface DinnerDishSelection {
  recipeId: string;
  mode: 'kit' | 'scratch';
  /** Optional meal-slot inputs. Standalone Clock retains the default guest count. */
  slotKey?: string;
  portions?: number;
  finishMinutesBeforeServe?: number;
}

export interface DinnerPreset {
  id: string;
  name: string;
  tagline: string;
  defaultGuests: number;
  dishes: DinnerDishSelection[];
}

export const DINNER_PRESETS: DinnerPreset[] = [
  {
    id: 'friday-jollof-fire',
    name: 'Friday Party Jollof & Fire Table',
    tagline: 'Party Jollof, charred Chichinga skewers, crisp Kelewele, and chilled Ruby Sobolo hitting the table together.',
    defaultGuests: 8,
    dishes: [
      { recipeId: 'VD-009', mode: 'scratch' },
      { recipeId: 'VD-031', mode: 'scratch' },
      { recipeId: 'VD-029', mode: 'scratch' },
      { recipeId: 'VD-035', mode: 'scratch' },
    ],
  },
  {
    id: 'coastal-banku-night',
    name: 'Coastal Banku & Grilled Tilapia',
    tagline: 'Silky lump-free Banku, whole herb-stuffed grilled tilapia, kpakpo shito, and Ruby Sobolo.',
    defaultGuests: 6,
    dishes: [
      { recipeId: 'VD-015', mode: 'kit' },
      { recipeId: 'VD-032', mode: 'kit' },
      { recipeId: 'VD-004', mode: 'scratch' },
    ],
  },
  {
    id: 'sunday-palm-fufu',
    name: 'Sunday Palm-Nut Soup & Fufu Table',
    tagline: 'Velvety Abenkwan palm-nut soup steeped with prekese, smooth plantain fufu, and roasted kelewele bites.',
    defaultGuests: 8,
    dishes: [
      { recipeId: 'VD-025', mode: 'kit' },
      { recipeId: 'VD-018', mode: 'kit' },
      { recipeId: 'VD-029', mode: 'scratch' },
    ],
  },
  {
    id: 'weeknight-gob3',
    name: 'Weeknight Red Red (Gob3) Express',
    tagline: '35-minute Zomi black-eyed pea stew, sweet fried plantain, toasted gari, and pineapple ginger sobolo.',
    defaultGuests: 4,
    dishes: [
      { recipeId: 'VD-012', mode: 'kit' },
      { recipeId: 'VD-035', mode: 'kit' },
    ],
  },
];
