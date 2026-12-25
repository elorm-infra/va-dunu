export const GRAMS_PER_OZ = 28.3495;
export const GRAMS_PER_LB = 453.592;
export const ML_PER_TSP = 4.92892;
export const ML_PER_TBSP = 14.7868;
export const ML_PER_FL_OZ = 29.5735;
export const ML_PER_CUP = 236.588;
export const ML_PER_QUART = 946.353;

export const WEIGHT_TO_GRAMS: Record<string, number> = {
  g: 1,
  gram: 1,
  grams: 1,
  kg: 1000,
  kilogram: 1000,
  kilograms: 1000,
  oz: GRAMS_PER_OZ,
  ounce: GRAMS_PER_OZ,
  ounces: GRAMS_PER_OZ,
  lb: GRAMS_PER_LB,
  lbs: GRAMS_PER_LB,
  pound: GRAMS_PER_LB,
  pounds: GRAMS_PER_LB,
};

export const STANDARD_VOLUME_TO_ML: Record<string, number> = {
  ml: 1,
  milliliter: 1,
  milliliters: 1,
  l: 1000,
  liter: 1000,
  liters: 1000,
  tsp: ML_PER_TSP,
  teaspoon: ML_PER_TSP,
  teaspoons: ML_PER_TSP,
  tbsp: ML_PER_TBSP,
  tablespoon: ML_PER_TBSP,
  tablespoons: ML_PER_TBSP,
  'fl oz': ML_PER_FL_OZ,
  cup: ML_PER_CUP,
  cups: ML_PER_CUP,
  quart: ML_PER_QUART,
  quarts: ML_PER_QUART,
  qt: ML_PER_QUART,
};

export const RETAIL_VOLUME_TO_ML: Record<string, number> = {
  ...STANDARD_VOLUME_TO_ML,
  'packed cup': ML_PER_CUP,
  'packed cups': ML_PER_CUP,
};
