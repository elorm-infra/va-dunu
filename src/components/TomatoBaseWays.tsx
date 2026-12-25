import { ArrowRight } from 'lucide-react';
import { TOMATO_BASE_JUMP, TOMATO_BASE_WAYS } from '../data/tomatoBaseWays';
import { designFoundations } from '../../packages/core/src/design/tokens';

export function TomatoBaseWays() {
  return (
    <section className="pantry-base-story" aria-labelledby="pantry-base-story-heading">
      <header>
        <p className="shop-edit-eyebrow">The Pantry Behind the Plate / 01</p>
        <h2 id="pantry-base-story-heading">One base, three ways.</h2>
        <p>Make the long-fried tomato base once. Where it goes next is what makes each dish its own.</p>
        <a href="#/recipe/VD-003">Make the tomato stew base <ArrowRight size={designFoundations.icon.size.md} aria-hidden="true" /></a>
      </header>
      <ol>
        {Object.entries(TOMATO_BASE_WAYS).map(([id, way], index) => (
          <li key={id}>
            <span className="shop-edit-eyebrow" aria-hidden="true">0{index + 1}</span>
            <h3>{way.label}</h3>
            <dl>
              <dt>Prep ahead</dt><dd>{way.prep}</dd>
              <dt>Add when cooking</dt><dd>{way.fresh}</dd>
              <dt>Keep what makes it</dt><dd>{way.character}</dd>
            </dl>
            <a href={`#/recipe/${id}/${TOMATO_BASE_JUMP}`}>See the step in {way.label} <ArrowRight size={designFoundations.icon.size.md} aria-hidden="true" /></a>
          </li>
        ))}
      </ol>
    </section>
  );
}
