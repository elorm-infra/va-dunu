import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Timer,
  Volume2,
  X,
} from 'lucide-react';
import type { Recipe } from '../types/cookbook';
import { formatScaledAmount, speakPronunciation } from '../utils/formatters';

interface CookModeOverlayProps {
  recipe: Recipe;
  guests: number;
  unitSystem: 'us' | 'metric';
  prepMode: 'scratch' | 'kit';
  onStartTimer: (label: string, recipeTitle: string, minutes: number) => void;
  onClose: () => void;
}

export function CookModeOverlay({
  recipe,
  guests,
  unitSystem,
  prepMode,
  onStartTimer,
  onClose,
}: CookModeOverlayProps) {
  const isKit = prepMode === 'kit' && Boolean(recipe.kitMode);
  const steps = isKit && recipe.kitMode ? recipe.kitMode.expressSteps : recipe.method;
  const scale = guests / recipe.baseServings;

  const [stepIdx, setStepIdx] = useState(0);
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({});
  const [wakeActive, setWakeActive] = useState(false);
  const [voiceAuto, setVoiceAuto] = useState(false);
  const [rescueOpen, setRescueOpen] = useState(false);

  const currentStep = steps[stepIdx] || steps[0];
  const progressPct = ((stepIdx + 1) / steps.length) * 100;

  useEffect(() => {
    let sentinel: { release: () => Promise<void> } | null = null;
    const requestWake = async () => {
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
    requestWake();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setStepIdx((i) => Math.min(i + 1, steps.length - 1));
      if (e.key === 'ArrowLeft') setStepIdx((i) => Math.max(i - 1, 0));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      sentinel?.release().catch(() => {});
      window.speechSynthesis?.cancel();
    };
  }, [onClose, steps.length]);

  useEffect(() => {
    if (voiceAuto && currentStep) {
      speakPronunciation(`Step ${stepIdx + 1}. ${currentStep.title}. ${currentStep.instruction}`);
    }
  }, [stepIdx, voiceAuto, currentStep]);

  const toggleItem = (idx: number) => {
    setCheckedItems((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  return (
    <div
      className="cook-mode-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`Guided Cook OS for ${recipe.title}`}
    >
      <div className="cook-mode-header">
        <div>
          <div className="subheading" style={{ color: 'var(--text-on-forest)', fontSize: '1.15rem' }}>
            {recipe.title} · {guests} {guests === 1 ? 'person' : 'people'} ({isKit ? 'Va Dunu Box Kit' : 'From scratch'})
          </div>
          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)' }} className="tabular">
            Step {stepIdx + 1} of {steps.length}
            {wakeActive ? ' · Screen wake lock active' : ' · Arrow keys navigate steps'}
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center' }}>
          <button
            type="button"
            className="btn-secondary"
            style={{
              borderColor: 'var(--border-on-forest)',
              color: voiceAuto ? '#ffffff' : 'var(--text-on-forest)',
              backgroundColor: voiceAuto ? 'var(--accent)' : 'transparent',
            }}
            onClick={() => {
              const next = !voiceAuto;
              setVoiceAuto(next);
              if (next && currentStep) {
                speakPronunciation(`Step ${stepIdx + 1}. ${currentStep.title}. ${currentStep.instruction}`);
              } else {
                window.speechSynthesis?.cancel();
              }
            }}
          >
            <Volume2 size={15} />
            {voiceAuto ? 'Voice guide on' : 'Read steps aloud'}
          </button>

          <button
            type="button"
            className="btn-secondary"
            style={{ borderColor: 'var(--border-on-forest)', color: 'var(--text-on-forest)' }}
            onClick={() => setRescueOpen((open) => !open)}
          >
            <AlertTriangle size={15} />
            {rescueOpen ? 'Hide rescue' : 'Pot rescue'}
          </button>

          <button
            type="button"
            className="btn-secondary"
            style={{ borderColor: 'var(--border-on-forest)', color: 'var(--text-on-forest)' }}
            onClick={onClose}
          >
            <X size={16} />
            Exit cook OS
          </button>
        </div>
      </div>

      <div className="cook-progress-track">
        <div className="cook-progress-fill" style={{ width: `${progressPct}%` }} />
      </div>

      <div className="cook-mode-body">
        <aside>
          <h2 className="subheading" style={{ color: 'var(--text-on-forest)', marginBottom: '0.35rem' }}>
            {isKit ? 'Box kit + fresh checklist' : `Scaled ingredients (${guests} guests)`}
          </h2>
          <p style={{ marginTop: 0, fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)' }}>
            Tap off each component as it hits the pot.
          </p>

          {isKit && recipe.kitMode ? (
            <ul className="ingredient-list">
              {[...recipe.kitMode.includedInBox.map((x) => ({ label: x, tag: 'In box' })), ...recipe.kitMode.freshItemsNeeded.map((x) => ({ label: x, tag: 'Fresh' }))].map(
                (entry, idx) => (
                  <li
                    key={entry.label}
                    className="ingredient-row"
                    style={{ borderBottomColor: 'var(--border-on-forest)', opacity: checkedItems[idx] ? 0.42 : 1 }}
                  >
                    <label style={{ display: 'flex', gap: '0.65rem', cursor: 'pointer', alignItems: 'flex-start' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(checkedItems[idx])}
                        onChange={() => toggleItem(idx)}
                        style={{ marginTop: '0.28rem', accentColor: 'var(--accent)' }}
                      />
                      <span style={{ fontSize: 'var(--text-sm)', textDecoration: checkedItems[idx] ? 'line-through' : 'none' }}>
                        <strong style={{ color: '#f39a82' }}>{entry.tag}:</strong> {entry.label}
                      </span>
                    </label>
                  </li>
                )
              )}
            </ul>
          ) : (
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
                    style={{ borderBottomColor: 'var(--border-on-forest)', opacity: checkedItems[idx] ? 0.42 : 1 }}
                  >
                    <label style={{ display: 'flex', gap: '0.65rem', cursor: 'pointer', alignItems: 'flex-start' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(checkedItems[idx])}
                        onChange={() => toggleItem(idx)}
                        style={{ marginTop: '0.28rem', accentColor: 'var(--accent)' }}
                      />
                      <span style={{ fontSize: 'var(--text-sm)', textDecoration: checkedItems[idx] ? 'line-through' : 'none' }}>
                        <strong className="tabular" style={{ color: '#f39a82' }}>
                          {qty}
                        </strong>{' '}
                        {ing.name}
                        {ing.prep ? `, ${ing.prep}` : ''}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        <div className="cook-step-display">
          <div>
            {rescueOpen && (
              <div
                style={{
                  marginBottom: '1.75rem',
                  padding: '1.25rem',
                  borderRadius: 'var(--radius-md)',
                  backgroundColor: 'var(--bg-forest-elevated)',
                  border: '1px solid var(--border-on-forest)',
                }}
              >
                <div className="subheading" style={{ color: '#f39a82', marginBottom: '0.65rem' }}>
                  Instant recovery matrix
                </div>
                <div style={{ display: 'grid', gap: '0.6rem', fontSize: 'var(--text-sm)' }}>
                  {recipe.failureModes.map((fm) => (
                    <div key={fm.failure}>
                      <strong>{fm.failure}:</strong> {fm.countermeasure}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="tabular" style={{ fontSize: 'var(--text-sm)', color: '#f39a82', marginBottom: '0.65rem', fontWeight: 600 }}>
              Step {stepIdx + 1} of {steps.length}
            </div>
            <h2 className="section-heading" style={{ color: 'var(--text-on-forest)', marginBottom: '1.35rem' }}>
              {currentStep.title}
            </h2>
            <p className="cook-step-text">{currentStep.instruction}</p>

            {currentStep.checkpoint && (
              <div
                style={{
                  marginTop: '1.5rem',
                  paddingLeft: '1rem',
                  borderLeft: '3px solid #45b37c',
                  fontSize: 'var(--text-body)',
                  color: 'var(--text-on-forest-muted)',
                }}
              >
                <strong style={{ color: '#f6f6f2' }}>Sensory checkpoint:</strong> {currentStep.checkpoint}
              </div>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.85rem', marginTop: '1.75rem' }}>
              {currentStep.timerMinutes && (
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
              )}
              <button
                type="button"
                className="btn-secondary"
                style={{ borderColor: 'var(--border-on-forest)', color: 'var(--text-on-forest)' }}
                onClick={() =>
                  speakPronunciation(`Step ${stepIdx + 1}. ${currentStep.title}. ${currentStep.instruction}`)
                }
              >
                <Volume2 size={15} />
                Speak this step
              </button>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '1rem',
              paddingTop: '1.5rem',
              borderTop: '1px solid var(--border-on-forest)',
            }}
          >
            <button
              type="button"
              className="btn-secondary"
              disabled={stepIdx === 0}
              onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
              style={{
                borderColor: 'var(--border-on-forest)',
                color: 'var(--text-on-forest)',
                opacity: stepIdx === 0 ? 0.35 : 1,
              }}
            >
              <ChevronLeft size={16} />
              Previous step
            </button>

            <span style={{ fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)' }}>
              Confirm color and aroma before advancing
            </span>

            {stepIdx < steps.length - 1 ? (
              <button
                type="button"
                className="btn-primary"
                onClick={() => setStepIdx((i) => Math.min(steps.length - 1, i + 1))}
              >
                Next step
                <ChevronRight size={16} />
              </button>
            ) : (
              <button type="button" className="btn-primary" onClick={onClose}>
                Complete dish
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
