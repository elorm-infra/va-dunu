import type { ImageSourcePropType } from 'react-native';

// Static bundled local photography map for offline-ready native iOS & Android rendering
const IMAGE_MAP: Record<string, ImageSourcePropType> = {
  'hero-ghana-table.jpg': require('../../assets/dishes/hero-ghana-table.jpg'),
  'dish-party-jollof.jpg': require('../../assets/dishes/dish-party-jollof.jpg'),
  'dish-waakye.jpg': require('../../assets/dishes/dish-waakye.jpg'),
  'dish-banku-tilapia.jpg': require('../../assets/dishes/dish-banku-tilapia.jpg'),
  'dish-red-red.jpg': require('../../assets/dishes/dish-red-red.jpg'),
  'dish-soups-fufu.jpg': require('../../assets/dishes/dish-soups-fufu.jpg'),
  'dish-fetri-akple.jpg': require('../../assets/dishes/dish-fetri-akple.jpg'),
  'dish-kontomire-ampesi.jpg': require('../../assets/dishes/dish-kontomire-ampesi.jpg'),
  'dish-chichinga-fire.jpg': require('../../assets/dishes/dish-chichinga-fire.jpg'),
  'dish-kelewele-street.jpg': require('../../assets/dishes/dish-kelewele-street.jpg'),
  'dish-sobolo-bar.jpg': require('../../assets/dishes/dish-sobolo-bar.jpg'),
  'dish-shito-foundations.jpg': require('../../assets/dishes/dish-shito-foundations.jpg'),
  'dish-black-shito.jpg': require('../../assets/dishes/dish-black-shito.jpg'),
  'dish-tomato-stew-base.jpg': require('../../assets/dishes/dish-tomato-stew-base.jpg'),
  'dish-bofrot-nkatie.jpg': require('../../assets/dishes/dish-bofrot-nkatie.jpg'),
  'forge-chef-knife.jpg': require('../../assets/dishes/forge-chef-knife.jpg'),
  'forge-cutting-board.jpg': require('../../assets/dishes/forge-cutting-board.jpg'),
  'forge-prep-duo.jpg': require('../../assets/dishes/forge-prep-duo.jpg'),
};

export function resolveDishImage(webPath?: string): ImageSourcePropType {
  if (!webPath) return IMAGE_MAP['hero-ghana-table.jpg'];
  const file = webPath.split('/').pop() || 'hero-ghana-table.jpg';
  return IMAGE_MAP[file] || IMAGE_MAP['hero-ghana-table.jpg'];
}
