import { designFoundations } from '@va-dunu/core';
import { FirstScreenJump } from './FirstScreenJump';
import { DishImage } from './DishImage';
import { SrOnlyContext } from './SrOnlyContext';
import { ArrowRight, ShoppingBag } from 'lucide-react';
import { formatHubPrice, PANTRY_BASES } from '@va-dunu/core';
import { RECIPE_SUMMARY_BY_ID } from '../data/recipeSummaries';
import type { CartItem, GlobalHub } from '@va-dunu/core';
import { useActionToast } from '../utils/useActionToast';
import './ShopPantryBases.css';

const pantryEdit = {
  'PANTRY-STEW': {
    role: 'Simmer',
    title: 'Tomato Stew Base',
    size: '32 oz (4 cups)',
    use: 'Start a pot of jollof or stir into gari for Gari Foto. Tomato, onion, ginger and Scotch bonnet give the base its body.',
    recipes: ['VD-009', 'VD-014'],
  },
  'PANTRY-SHITO': {
    role: 'Spoon',
    title: 'Black Shito',
    size: '12 oz jar',
    use: 'Spoon this dark, savory pepper sauce alongside Waakye or Jollof. Dried shrimp and smoked herring are part of the proposed recipe.',
    recipes: ['VD-010', 'VD-009'],
  },
  'PANTRY-ZOMI': {
    role: 'Finish',
    title: 'Spiced Zomi Oil',
    size: '500 ml bottle',
    use: 'Use spiced red palm oil to bring color and depth to Red Red or Kontomire.',
    recipes: ['VD-012', 'VD-027'],
  },
  'PANTRY-SOBOLO': {
    role: 'Pour',
    title: 'Ruby Sobolo Concentrate',
    size: '750 ml bottle',
    use: 'Mix one part hibiscus and ginger concentrate with one part chilled still or sparkling water.',
    recipes: ['VD-035', 'VD-008'],
  },
  'PANTRY-SPICEVAULT': {
    role: 'Season',
    title: 'Ghana Botanical Spice Set',
    size: '4 tins · 240 g total',
    use: 'Perfume Palm-Nut Soup with prekese, or explore the set’s hwentia, grains of paradise and dawadawa in the linked recipes.',
    recipes: ['VD-025', 'VD-033'],
  },
} as const;

interface ShopPantryBasesProps {
  hub: GlobalHub;
  onAddToCart: (item: Omit<CartItem, 'id'>) => void;
  onOpenDrawerTab?: (tab: 'cart' | 'market') => void;
}

export function ShopPantryBases({ hub, onAddToCart, onOpenDrawerTab }: ShopPantryBasesProps) {
  const { showToast } = useActionToast();
  const collection = Object.entries(pantryEdit).flatMap(([id, copy]) => {
    const product = PANTRY_BASES.find((base) => base.id === id);
    return product ? [{ product, copy }] : [];
  });

  return (
    <section className="pantry-bases-edit" aria-labelledby="pantry-bases-heading">
      <header className="pantry-bases-edit-lead">
        <p className="pantry-bases-kicker">Va Dunu Shop · Preview</p>
        <h1 id="pantry-bases-heading">The Ghanaian pantry shelf.</h1>
        <p>Five foundations for the pot, plate, and glass. Explore the concepts or cook from the recipes today. Ordering isn’t open.</p>
          <FirstScreenJump target="pantry-bases-shelf-heading">Browse the shelf</FirstScreenJump>
      </header>

      <div className="pantry-bases-edit-shelf-head">
        <div>
          <h2 id="pantry-bases-shelf-heading" tabIndex={-1} className="first-screen-target">Pantry bases</h2>
          <p>Photos show serving ideas, not product packaging.</p>
        </div>
        <p className="pantry-bases-kicker">{collection.length} concepts</p>
      </div>

      <div className="pantry-bases-edit-grid">
        {collection.map(({ product, copy }) => (
          <article className="pantry-bases-edit-card" key={product.id} aria-labelledby={`pantry-base-${product.id}`}>
            <DishImage src={product.image} alt="" variant="card" loading="lazy" width={600} height={360} />
            <div className="pantry-bases-edit-body">
              <div className="pantry-bases-edit-copy">
                <p className="pantry-bases-kicker">{copy.role}</p>
                <h3 id={`pantry-base-${product.id}`}>{copy.title}</h3>
                <p className="pantry-bases-edit-use">{copy.use}</p>
                <div className="pantry-bases-edit-recipes">
                  {copy.recipes.map((id) => {
                    const recipe = product.linkedRecipeIds.includes(id) ? RECIPE_SUMMARY_BY_ID[id] : undefined;
                    return recipe ? <a href={`#/recipe/${id}`} key={id}>{recipe.title}<ArrowRight size={designFoundations.icon.size.sm} aria-hidden="true" /></a> : null;
                  })}
                </div>
              </div>
              <div className="pantry-bases-edit-spec">
                <span className="pantry-bases-edit-size">{copy.size}</span>
                <span>Example <strong>{formatHubPrice(product.priceUsd, hub)}</strong></span>
              </div>
              <button
                type="button"
                className="btn-secondary pantry-bases-edit-save"
                onClick={() => {
                  onAddToCart({
                    productId: product.id,
                    name: copy.title,
                    category: product.category,
                    variantLabel: product.servingsOrSize,
                    unitPriceUsd: product.priceUsd,
                    quantity: 1,
                    image: product.image,
                  });
                  showToast({
                    message: `${copy.title} saved to preview bag.`,
                    action: onOpenDrawerTab
                      ? { label: 'View preview bag', onClick: () => onOpenDrawerTab('cart') }
                      : undefined,
                  });
                }}
              >
                <ShoppingBag size={designFoundations.icon.size.md} aria-hidden="true" />
                Save to preview bag<SrOnlyContext context={copy.title} separator=": " />
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
