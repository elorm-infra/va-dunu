import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Lock, Timer, X } from 'lucide-react';
import type { Recipe } from '../types/cookbook';
import { formatScaledAmount } from '../utils/formatters';

interface CookModeOverlayProps {
  recipe: Recipe;
  scale: number;
  unitSystem: 'us' | 'metric';
  onStartTimer: (label: string, recipeTitle: string, minutes: number) => void;
  onClose: () => void;
}

export function CookModeOverlay({
  recipe,
  scale,
  unitSystem,
  onStartTimer,
  onClose,
}: CookModeOverlayProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [checkedIngredients, setCheckedIngredients] = useState<Record<number, boolean>>({});
  const [wakeActive, setWakeActive] = useState(false);

  const currentStep = recipe.method[stepIdx];

  useEffect(() => {
    let sentinel: { release: () => Promise<void> } | null = null;
    const requestWakeLock = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
        };
        if (nav.wakeLock) {
          sentinel = await nav.wakeLock.request('screen');
          setWakeActive(true);
        }
      } catch {
        setWakeActive(false);
      }
    };
    requestWakeLock();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setStepIdx((i) => Math.min(i + 1, recipe.method.length - 1));
      if (e.key === 'ArrowLeft') setStepIdx((i) => Math.max(i - 1, 0));
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      sentinel?.release().catch(() => {});
    };
  }, [onClose, recipe.method.length]);

  const toggleIngredient = (idx: number) => {
    setCheckedIngredients((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  return (
    <div className="cook-mode-overlay" role="dialog" aria-modal="true" aria-label={`Cook mode for ${recipe.title}`}>
      <div className="cook-mode-header">
        <div>
          <div className="subheading" style={{ fontSize: '1.15rem' }}>
            {recipe.title}
          </div>
          <div className="meta-line tabular">
            Step {stepIdx + 1} of {recipe.method.length}
            {wakeActive ? ' · Screen wake lock active' : ' · Use left and right arrow keys'}
          </div>
        </div>

        <button type="button" className="btn-secondary" onClick={onClose}>
          <X size={16} />
          Exit cook mode
        </button>
      </div>

      <div className="cook-mode-body">
        <aside>
          <h2 className="subheading" style={{ marginBottom: '0.5rem', color: 'var(--accent)' }}>
            Mise en place ({scale}x)
          </h2>
          <p className="meta-line" style={{ marginTop: 0 }}>
            Tap items as they enter the pot.
          </p>
          <ul className="ingredient-list">
            {recipe.ingredients.map((ing, idx) => {
              const qty =
                unitSystem === 'us'
                  ? formatScaledAmount(ing.usAmount, ing.usUnit, scale)
                  : formatScaledAmount(ing.metricAmount, ing.metricUnit, scale);
              return (
                <li
                  key={ing.name}
                  className="ingredient-row"
                  style={{ opacity: checkedIngredients[idx] ? 0.42 : 1 }}
                >
                  <label style={{ display: 'flex', gap: '0.65rem', cursor: 'pointer', alignItems: 'flex-start' }}>
                    <input
                      type="checkbox"
                      checked={Boolean(checkedIngredients[idx])}
                      onChange={() => toggleIngredient(idx)}
                      style={{ marginTop: '0.28rem', accentColor: 'var(--accent)' }}
                    />
                    <span
                      style={{
                        fontSize: 'var(--text-sm)',
                        textDecoration: checkedIngredients[idx] ? 'line-through' : 'none',
                      }}
                    >
                      <strong className="tabular text-accent">{qty}</strong> {ing.name}
                      {ing.prep ? `, ${ing.prep}` : ''}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </aside>

        <div className="cook-step-display">
          <div>
            <div className="meta-line tabular" style={{ marginBottom: '0.75rem', color: 'var(--accent)' }}>
              Step {stepIdx + 1} of {recipe.method.length}
            </div>
            <h2 className="section-heading" style={{ marginBottom: '1.5rem' }}>
              {currentStep.title}
            </h2>
            <p className="cook-step-text">{currentStep.instruction}</p>

            {currentStep.checkpoint && (
              <div className="step-checkpoint" style={{ marginTop: '1.5rem', fontSize: 'var(--text-body)' }}>
                <strong>Sensory checkpoint:</strong> {currentStep.checkpoint}
              </div>
            )}

            {currentStep.timerMinutes && (
              <div style={{ marginTop: '1.75rem' }}>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() =>
                    onStartTimer(
                      currentStep.timerLabel || currentStep.title,
                      recipe.title,
                      currentStep.timerMinutes!
                    )
                  }
                >
                  <Timer size={18} />
                  Start {currentStep.timerMinutes}-minute timer
                </button>
              </div>
            )}
          </div>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '1rem',
              paddingTop: '1.5rem',
              borderTop: '1px solid var(--border-subtle)',
            }}
          >
            <button
              type="button"
              className="btn-secondary"
              disabled={stepIdx === 0}
              onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
              style={{ opacity: stepIdx === 0 ? 0.4 : 1 }}
            >
              <ChevronLeft size={16} />
              Previous step
            </button>

            <div className="meta-line" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
              <Lock size={14} />
              Taste at transitions
            </div>

            {stepIdx < recipe.method.length - 1 ? (
              <button
                type="button"
                className="btn-primary"
                onClick={() => setStepIdx((i) => Math.min(recipe.method.length - 1, i + 1))}
              >
                Next step
                <ChevronRight size={16} />
              </button>
            ) : (
              <button type="button" className="btn-primary" onClick={onClose}>
                Finish cooking
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
