import { useEffect, useId, useRef, useState } from 'react';
import { ArrowUpRight, Search } from 'lucide-react';
import { designFoundations, TECHNIQUE_GUIDES } from '@va-dunu/core';
import { RECIPE_SUMMARY_BY_ID } from '../data/recipeSummaries';
import type { TechniqueGuide } from '@va-dunu/core';
import { ContextualDisclosure } from './ContextualDisclosure';
import { ToggleGroup } from './ToggleGroup';
import { EmptyState } from './EmptyState';
import { FormField } from './ui/FormField';
import './PantryTechniques.css';

const categories = [
  'All techniques',
  'Aromatics & Stew',
  'Starches & Frying',
  'Heat & Fire',
  'Hosting & Safety',
] as const satisfies readonly ('All techniques' | TechniqueGuide['category'])[];

function searchWords(text: string) {
  return text.normalize('NFKD').replace(/\p{Mark}/gu, '').toLowerCase().split(/[^\p{Letter}\p{Number}]+/u).filter(Boolean);
}

function TechniqueCard({ guide }: { guide: TechniqueGuide }) {
  const headingId = useId();

  return (
    <article className="pantry-technique" aria-labelledby={headingId}>
      <div className="pantry-technique-title">
        <p className="pantry-techniques-kicker">{guide.category}</p>
        <h2 id={headingId}>{guide.title}</h2>
        <p className="pantry-technique-description">{guide.summary}</p>
      </div>

      <div className="pantry-technique-cue">
        <p className="pantry-techniques-kicker">{guide.category === 'Hosting & Safety' ? 'What it looks like' : 'What to look for'}</p>
        <p>{guide.sensoryCue}</p>
      </div>

      <ContextualDisclosure
        className="pantry-technique-steps"
        summary={<>How to do it <span>{guide.steps.length} steps</span></>}
        context={guide.title}
      >
        <ol>
          {guide.steps.map((step) => <li key={step}>{step}</li>)}
        </ol>
        <p className="pantry-technique-mistake"><strong>Common mistake</strong> {guide.commonMistake}</p>
        {guide.relatedRecipeIds.length > 0 && (
          <div className="pantry-technique-recipes">
            <p className="pantry-techniques-kicker">Try it in a recipe</p>
            <ul>
              {guide.relatedRecipeIds.map((id) => {
                const recipe = RECIPE_SUMMARY_BY_ID[id];
                if (!recipe) return null;
                return <li key={id}><a href={`#/recipe/${encodeURIComponent(id)}`}>{recipe.title} <ArrowUpRight size={designFoundations.icon.size.md} aria-hidden="true" /></a></li>;
              })}
            </ul>
          </div>
        )}
      </ContextualDisclosure>
    </article>
  );
}

interface PantryTechniquesProps {
  targetQuery?: string;
  targetNonce?: number;
  onConsumeTarget?: (nonce: number) => void;
}

export function PantryTechniques({ targetQuery, targetNonce, onConsumeTarget }: PantryTechniquesProps = {}) {
  const [appliedTargetNonce, setAppliedTargetNonce] = useState<number | undefined>(() => targetNonce);
  const [query, setQuery] = useState(targetQuery ?? '');
  const [category, setCategory] = useState<(typeof categories)[number]>('All techniques');
  const inputId = useId();
  const headingId = useId();
  const input = useRef<HTMLInputElement>(null);

  if (targetQuery !== undefined && targetNonce !== undefined && targetNonce !== appliedTargetNonce) {
    setAppliedTargetNonce(targetNonce);
    setQuery(targetQuery);
    setCategory('All techniques');
  }

  useEffect(() => {
    if (targetQuery === undefined || targetNonce === undefined) return;
    const frame = requestAnimationFrame(() => {
      input.current?.focus({ preventScroll: true });
      const firstCard = document.querySelector<HTMLElement>('.pantry-technique');
      firstCard?.scrollIntoView({ block: 'center' });
      onConsumeTarget?.(targetNonce);
    });
    return () => cancelAnimationFrame(frame);
  }, [targetQuery, targetNonce, onConsumeTarget]);

  const words = searchWords(query);

  const guides = TECHNIQUE_GUIDES.filter((guide) => {
    if (category !== 'All techniques' && guide.category !== category) return false;
    if (!words.length) return true;
    const haystack = searchWords([
      guide.title, guide.category, guide.summary, guide.sensoryCue, guide.commonMistake, ...guide.steps,
      ...guide.relatedRecipeIds.map((id) => RECIPE_SUMMARY_BY_ID[id]?.title ?? ''),
    ].join(' ')).join(' ');
    return words.every((word) => haystack.includes(word));
  });

  return (
    <section className="pantry-techniques" aria-labelledby={headingId}>
      <header className="pantry-techniques-head">
        <div>
          <p className="pantry-techniques-kicker">At the stove</p>
          <h1 id={headingId}>Kitchen techniques</h1>
          <p>Learn what to look, listen, and smell for as you cook.</p>
        </div>
        <FormField
          id={inputId}
          label="Find a technique"
          density="compact"
          leadingIcon={<Search size={designFoundations.icon.size.lg} aria-hidden="true" />}
          className="pantry-techniques-search"
        >
          <input
            id={inputId}
            ref={input}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Try tomato paste or jollof"
          />
        </FormField>
      </header>

      <ToggleGroup
        className="pantry-techniques-filters"
        activeClassName=""
        ariaLabel="Filter techniques by category"
        value={category}
        onChange={setCategory}
        options={categories.map((value) => ({ value, label: value }))}
      />

      <p className="pantry-techniques-count" role="status">
        {guides.length} {guides.length === 1 ? 'technique' : 'techniques'}
      </p>
      {guides.length ? (
        <div className="pantry-technique-list">{guides.map((guide) => <TechniqueCard key={guide.id} guide={guide} />)}</div>
      ) : (
        <EmptyState
          variant="card"
          headingLevel="h2"
          icon={<Search size={designFoundations.icon.size.md} aria-hidden="true" />}
          title="No techniques match"
          body="Try a dish, ingredient, or shorter search."
          action={{
            label: 'Clear search and filters',
            onClick: () => {
              setQuery('');
              setCategory('All techniques');
              input.current?.focus();
            },
          }}
        />
      )}
    </section>
  );
}
