// Fixed synthetic examples only. Contains no user or production data.
const fixtureLine = (name, quantity, unit, marketSection, options = {}) => ({
  name, quantity, unit, displayAmount: quantity === null ? 'Check amount' : `${quantity} ${unit}`,
  marketSection, sourceLabel: 'Synthetic rehearsal', ...options,
});
export const instacartSyntheticFixtures = new Map([
  ['party-jollof', { title: 'Party Jollof', lines: [
    fixtureLine('Long-grain rice', 2, 'cups', 'Supermarket Pantry'),
    fixtureLine('Tomatoes', 4, 'each', 'Produce'),
    fixtureLine('Water', 1, 'liter', 'Supermarket Pantry'),
  ] }],
  ['light-soup', { title: 'Goat Light Soup', lines: [
    fixtureLine('Goat', 850, 'gram', 'Butcher & Fishmonger'),
    fixtureLine('Tomatoes', 4, 'each', 'Produce'),
    fixtureLine('Prekese', 1, 'each', 'African & International Grocer'),
  ] }],
  ['groundnut-stew', { title: 'Groundnut Stew', lines: [
    fixtureLine('Unsweetened peanut butter', 1, 'cup', 'Supermarket Pantry'),
    fixtureLine('Onion', 1, 'each', 'Produce'),
    fixtureLine('Salt', null, '', 'Supermarket Pantry', { quantityNeedsReview: true }),
  ] }],
]);
export function getInstacartSyntheticFixture(id) {
  const fixture = instacartSyntheticFixtures.get(id);
  return fixture?.lines.map(row => ({ ...row }));
}
