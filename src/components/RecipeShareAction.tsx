import { useEffect, useId, useRef, useState } from 'react';
import { Share2 } from 'lucide-react';
import './RecipeShareAction.css';
import { designFoundations, formatRecipeShareTitle } from '@va-dunu/core';
import { FormField } from './ui/FormField';
import { StatusNotice } from './ui/StatusNotice';

const publicRecipePreviews: Readonly<Partial<Record<string, string>>> = {
  'VD-009': 'party-jollof',
  'VD-023': 'light-soup',
};

type ShareFeedback = 'idle' | 'copied' | 'manual';

export function RecipeShareAction({ id, title }: { id: string; title: string }) {
  const [feedback, setFeedback] = useState<ShareFeedback>('idle');
  const trigger = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const isSharing = useRef(false);
  const fieldId = useId();
  const preview = publicRecipePreviews[id];
  const canonical = preview
    ? `https://theghanatable.com/r/${preview}.html`
    : `https://theghanatable.com/#/recipe/${encodeURIComponent(id)}`;

  useEffect(() => {
    if (feedback !== 'manual') return;
    field.current?.focus();
    field.current?.select();
  }, [feedback]);

  async function share() {
    if (isSharing.current) return;
    if (feedback === 'manual') {
      field.current?.focus();
      field.current?.select();
      return;
    }
    isSharing.current = true;
    setFeedback('idle');
    try {
      if (typeof navigator.share === 'function') {
        try {
          await navigator.share({ title: formatRecipeShareTitle(title), url: canonical });
        } catch (error) {
          // A deliberate dismissal should not write to the clipboard or show an error.
          if (!(error instanceof DOMException && error.name === 'AbortError')) setFeedback('manual');
        }
        return;
      }
      try {
        await navigator.clipboard.writeText(canonical);
        setFeedback('copied');
      } catch {
        setFeedback('manual');
      }
    } finally {
      isSharing.current = false;
    }
  }

  function closeFallback() {
    setFeedback('idle');
    trigger.current?.focus();
  }

  return (
    <div className="recipe-share-action">
      <button ref={trigger} type="button" className="recipe-opening-utility recipe-opening-share" aria-label="Share recipe" onClick={() => void share()}>
        <Share2 size={designFoundations.icon.size.md} aria-hidden="true" />
        Share
      </button>
      {feedback === 'copied' && (
        <StatusNotice tone="success" compact role="status" className="recipe-share-status">
          Recipe link copied.
        </StatusNotice>
      )}
      {feedback === 'manual' && (
        <div className="recipe-share-fallback">
          <FormField label="Recipe link" id={fieldId} helper="Copy this link to share the recipe.">
            <input
              ref={field}
              type="text"
              readOnly
              value={canonical}
              onFocus={event => event.currentTarget.select()}
              onKeyDown={event => {
                if (event.key !== 'Escape') return;
                event.stopPropagation();
                closeFallback();
              }}
            />
          </FormField>
          <button type="button" className="recipe-share-close" onClick={closeFallback}>Done</button>
        </div>
      )}
    </div>
  );
}
