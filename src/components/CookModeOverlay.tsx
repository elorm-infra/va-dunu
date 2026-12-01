import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  Timer,
  Volume2,
  X,
} from 'lucide-react';
import type { Recipe } from '../types/cookbook';
import {
  formatScaledAmount,
  formatTimerSeconds,
  playTimerChime,
  speakPronunciation,
} from '../utils/formatters';

interface CookModeOverlayProps {
  recipe: Recipe;
  guests: number;
  unitSystem: 'us' | 'metric';
  prepMode: 'scratch' | 'kit';
  onStartTimer: (label: string, recipeTitle: string, minutes: number) => void;
  onClose: () => void;
}

interface SensorySwatch {
  id: string;
  label: string;
  color: string;
  status: string;
  guidance: string;
}

interface SensoryGaugeConfig {
  title: string;
  subtitle: string;
  swatches: SensorySwatch[];
}

function getSensoryGauge(recipe: Recipe): SensoryGaugeConfig {
  const text = `${recipe.title} ${recipe.part} ${recipe.descriptor}`.toLowerCase();

  if (text.includes('shito') && !text.includes('kpakpo')) {
    return {
      title: 'Shito caramelization curve',
      subtitle: 'Tap the color closest to your pot to calibrate heat and oil clarity.',
      swatches: [
        {
          id: 'blonde',
          label: 'Blonde onion',
          color: '#d4a35a',
          status: 'Keep frying (25+ min left)',
          guidance: 'Moisture is still evaporating. Stir frequently over medium heat before adding dried shrimp and herring.',
        },
        {
          id: 'amber',
          label: 'Deep amber',
          color: '#8f4419',
          status: 'Add aromatics & dried seafood',
          guidance: 'Onions are sweet and dry. Fold in tomato paste, ginger, and ground shrimp, then lower heat to prevent scorching.',
        },
        {
          id: 'mahogany',
          label: 'Mahogany gloss',
          color: '#3c180f',
          status: 'Target finish reached',
          guidance: 'Clear dark oil separates cleanly on top and aroma is savory, never bitter. Pull off heat immediately.',
        },
        {
          id: 'charred',
          label: 'Blackened / acrid',
          color: '#1b1110',
          status: 'Rescue needed',
          guidance: 'Heat was too high. Pour the top clean oil and upper layer into a fresh pan; never scrape scorched bottom crust.',
        },
      ],
    };
  }

  if (recipe.liveFire || text.includes('chichinga') || text.includes('grill') || text.includes('tilapia') || text.includes('snapper')) {
    return {
      title: 'Two-zone fire calibration',
      subtitle: 'Match your grill bed before placing skewers or whole fish.',
      swatches: [
        {
          id: 'sear',
          label: 'Direct coals (230°C / 450°F)',
          color: '#d43e1c',
          status: 'Sear & char crust',
          guidance: 'Hold hand 5 inches above grate for 2 seconds max. Use direct heat only for the initial 2 to 3 minutes per side.',
        },
        {
          id: 'indirect',
          label: 'Indirect zone (165°C / 325°F)',
          color: '#c97a26',
          status: 'Finish & baste safely',
          guidance: 'Move fish or chichinga here to cook through cleanly without burning peanut suya spice or tearing fish skin.',
        },
        {
          id: 'rest',
          label: 'Rest & oil-brush',
          color: '#2a8f63',
          status: 'Lock juices before slicing',
          guidance: 'Rest 5 minutes off flame, brush lightly with warm spice oil, and dust with fresh suya crumble before plating.',
        },
      ],
    };
  }

  if (text.includes('kelewele') || text.includes('plantain') || text.includes('tatale') || text.includes('red red')) {
    return {
      title: 'Plantain ripeness calibration',
      subtitle: 'Tap your plantain skin color to calibrate oil temperature and cut size.',
      swatches: [
        {
          id: 'green',
          label: 'Firm green',
          color: '#4c7a3b',
          status: 'Best for Ampesi or chips',
          guidance: 'Starchy and unsweet. Too firm for classic kelewele; simmer in salted water for ampesi or slice paper-thin for chips.',
        },
        {
          id: 'striped',
          label: 'Yellow with black tips',
          color: '#d89b1e',
          status: 'Ideal for Kelewele & Red Red',
          guidance: 'Sweet yet holds crisp cubed edges. Fry at 180°C (355°F) in small batches and drain on a wire rack, never paper towels.',
        },
        {
          id: 'spotted',
          label: 'Heavily black-spotted',
          color: '#5a3a18',
          status: 'Ultra-sweet / Tatale ready',
          guidance: 'Very soft and sugary. Lower oil temperature to 170°C (340°F) so sugars caramelize slowly without burning, or mash for Tatale.',
        },
      ],
    };
  }

  if (text.includes('banku') || text.includes('akple') || text.includes('fufu') || text.includes('tuo')) {
    return {
      title: 'Starch dough texture check',
      subtitle: 'Tap the pot texture to adjust water splashes and paddle pressure.',
      swatches: [
        {
          id: 'slurry',
          label: 'Thin milky slurry',
          color: '#e5dfd1',
          status: 'Dissolve lumps cold first',
          guidance: 'Whisk smooth before heat rises. Once thick bubbles appear, switch to a broad Banku Ta paddle.',
        },
        {
          id: 'lumpy',
          label: 'Thickening / uneven',
          color: '#cfc4ad',
          status: 'Press hard against pot wall',
          guidance: 'Lower burner to medium-low. Drive the flat blade firmly along the pot curve to iron out dry pockets.',
        },
        {
          id: 'glossy',
          label: 'Smooth, glossy & pulling clean',
          color: '#2a8f63',
          status: 'Target elasticity reached',
          guidance: 'Add a small splash of water, cover to steam 3 minutes, fold smooth one last time, and mold warm in a damp bowl.',
        },
      ],
    };
  }

  return {
    title: 'Tomato & oil-split reduction gauge',
    subtitle: 'Tap the color closest to your stew pot before adding rice or stock.',
    swatches: [
      {
        id: 'pale',
        label: 'Pale watery orange',
        color: '#df7847',
        status: 'Too raw (keep reducing)',
        guidance: 'Raw tomato water is still high. Adding rice now causes mushy, sour Jollof. Simmer uncovered 12 to 15 more minutes.',
      },
      {
        id: 'acidic',
        label: 'Bright tomato red',
        color: '#c43b24',
        status: 'Halfway reduced',
        guidance: 'Stir every 3 minutes so caramelized paste stays loose. Wait until glossy red oil separates around the pot rim.',
      },
      {
        id: 'brick',
        label: 'Deep brick oil-split',
        color: '#7d1e12',
        status: 'Target reduction reached',
        guidance: 'Sweet, smoky, zero metallic acidity, with shimmering red oil pooling cleanly. Fold in washed rice or finishing stock now.',
      },
      {
        id: 'sticking',
        label: 'Dark crust catching',
        color: '#34130f',
        status: 'Drop heat immediately',
        guidance: 'Add 2 tablespoons warm water or stock to deglaze gently without scraping burned black bits into the glossy base.',
      },
    ],
  };
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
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

  // Two-way voice co-pilot state
  const [micListening, setMicListening] = useState(false);
  const [lastVoiceLog, setLastVoiceLog] = useState<string>('Voice co-pilot ready. Say or tap "Next step", "Start timer", or "Pot rescue".');
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  // Embedded circular SVG step timer
  const currentStep = steps[stepIdx] || steps[0];
  const stepTimerTotal = (currentStep.timerMinutes || 0) * 60;
  const [localTimerSec, setLocalTimerSec] = useState<number>(stepTimerTotal);
  const [localTimerRunning, setLocalTimerRunning] = useState<boolean>(false);

  // Sensory calibration gauge
  const sensoryGauge = useMemo(() => getSensoryGauge(recipe), [recipe]);
  const [selectedSwatchId, setSelectedSwatchId] = useState<string>(
    sensoryGauge.swatches[Math.min(2, sensoryGauge.swatches.length - 1)].id
  );
  const activeSwatch =
    sensoryGauge.swatches.find((s) => s.id === selectedSwatchId) || sensoryGauge.swatches[0];

  const progressPct = ((stepIdx + 1) / steps.length) * 100;

  useEffect(() => {
    setLocalTimerSec((currentStep.timerMinutes || 0) * 60);
    setLocalTimerRunning(false);
  }, [stepIdx, currentStep.timerMinutes]);

  useEffect(() => {
    if (!localTimerRunning || localTimerSec <= 0) return;
    const id = window.setInterval(() => {
      setLocalTimerSec((prev) => {
        if (prev <= 1) {
          setLocalTimerRunning(false);
          playTimerChime();
          speakPronunciation(`Timer finished for ${currentStep.title}. Check your sensory cue.`);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [localTimerRunning, localTimerSec, currentStep.title]);

  const handleStartStepTimer = useCallback(() => {
    if (!currentStep.timerMinutes) return;
    setLocalTimerSec(currentStep.timerMinutes * 60);
    setLocalTimerRunning(true);
    onStartTimer(
      currentStep.timerLabel || currentStep.title,
      recipe.title,
      currentStep.timerMinutes
    );
  }, [currentStep, onStartTimer, recipe.title]);

  const executeVoiceCommand = useCallback(
    (rawCommand: string) => {
      const cmd = rawCommand.toLowerCase().trim();
      if (cmd.includes('next') || cmd.includes('forward')) {
        setStepIdx((i) => Math.min(steps.length - 1, i + 1));
        setLastVoiceLog(`Heard "${rawCommand}" -> Advanced to next step.`);
        return;
      }
      if (cmd.includes('previous') || cmd.includes('back')) {
        setStepIdx((i) => Math.max(0, i - 1));
        setLastVoiceLog(`Heard "${rawCommand}" -> Returned to previous step.`);
        return;
      }
      if (cmd.includes('timer') || cmd.includes('clock')) {
        if (currentStep.timerMinutes) {
          handleStartStepTimer();
          setLastVoiceLog(`Heard "${rawCommand}" -> Started ${currentStep.timerMinutes}-minute timer.`);
          speakPronunciation(`Starting ${currentStep.timerMinutes} minute timer for ${currentStep.title}.`);
        } else {
          setLastVoiceLog(`Heard "${rawCommand}" -> This step has no preset timer.`);
          speakPronunciation('This step has no preset timer.');
        }
        return;
      }
      if (cmd.includes('rescue') || cmd.includes('burn') || cmd.includes('help') || cmd.includes('soggy')) {
        setRescueOpen(true);
        const firstFix = recipe.failureModes[0];
        setLastVoiceLog(`Heard "${rawCommand}" -> Opened Pot Rescue matrix.`);
        if (firstFix) {
          speakPronunciation(`Pot rescue opened. ${firstFix.failure}: ${firstFix.countermeasure}`);
        }
        return;
      }
      if (cmd.includes('ingredient') || cmd.includes('how much')) {
        const previewList = recipe.ingredients
          .slice(0, 4)
          .map((ing) => {
            const qty =
              unitSystem === 'us'
                ? formatScaledAmount(ing.usAmount, ing.usUnit, scale)
                : formatScaledAmount(ing.metricAmount, ing.metricUnit, scale);
            return `${qty} ${ing.name}`;
          })
          .join(', ');
        setLastVoiceLog(`Heard "${rawCommand}" -> Read scaled quantities for ${guests} guests.`);
        speakPronunciation(`For ${guests} guests: ${previewList}.`);
        return;
      }
      if (cmd.includes('repeat') || cmd.includes('read')) {
        setLastVoiceLog(`Heard "${rawCommand}" -> Reading step ${stepIdx + 1} aloud.`);
        speakPronunciation(`Step ${stepIdx + 1}. ${currentStep.title}. ${currentStep.instruction}`);
        return;
      }
      setLastVoiceLog(`Heard "${rawCommand}" -> Try "Next step", "Start timer", "Read ingredients", or "Pot rescue".`);
    },
    [currentStep, guests, handleStartStepTimer, recipe.failureModes, recipe.ingredients, scale, stepIdx, steps.length, unitSystem]
  );

  const toggleMicrophone = () => {
    if (micListening) {
      recognitionRef.current?.stop();
      setMicListening(false);
      setLastVoiceLog('Microphone paused. Tap any quick command below anytime.');
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setLastVoiceLog('Live mic unavailable in this browser. Tap the instant voice-command triggers below.');
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = false;
      rec.lang = 'en-US';
      rec.onresult = (event) => {
        const last = event.results[event.results.length - 1];
        const transcript = last?.[0]?.transcript;
        if (transcript) {
          executeVoiceCommand(transcript);
        }
      };
      rec.onerror = () => {
        setMicListening(false);
        setLastVoiceLog('Mic permission skipped. Tap any instant voice-command trigger below.');
      };
      rec.onend = () => {
        setMicListening(false);
      };
      recognitionRef.current = rec;
      rec.start();
      setMicListening(true);
      setLastVoiceLog('Listening hands-free: say "Next step", "Start timer", "Repeat", or "Pot rescue".');
    } catch {
      setMicListening(false);
      setLastVoiceLog('Mic unavailable. Use the instant voice-command triggers below.');
    }
  };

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
      recognitionRef.current?.stop();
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

  // Circular SVG ring math
  const ringRadius = 42;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringProgress =
    stepTimerTotal > 0 ? Math.max(0, Math.min(1, localTimerSec / stepTimerTotal)) : 1;
  const ringOffset = ringCircumference * (1 - ringProgress);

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
            {wakeActive ? ' · Screen wake lock active' : ' · Arrow keys or voice navigate steps'}
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', alignItems: 'center' }}>
          <button
            type="button"
            className="btn-secondary"
            style={{
              borderColor: 'var(--border-on-forest)',
              color: micListening ? '#ffffff' : 'var(--text-on-forest)',
              backgroundColor: micListening ? 'var(--accent)' : 'transparent',
            }}
            onClick={toggleMicrophone}
          >
            {micListening ? <Mic size={15} /> : <MicOff size={15} />}
            {micListening ? 'Listening hands-free' : 'Hands-free mic'}
          </button>

          <button
            type="button"
            className="btn-secondary"
            style={{
              borderColor: 'var(--border-on-forest)',
              color: voiceAuto ? '#ffffff' : 'var(--text-on-forest)',
              backgroundColor: voiceAuto ? 'var(--bg-forest-elevated)' : 'transparent',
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
            {voiceAuto ? 'Auto-read on' : 'Read steps aloud'}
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

      {/* Hands-Free Voice Command Co-Pilot Bar */}
      <div className="voice-copilot-bar">
        <span style={{ fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)' }}>
          {lastVoiceLog}
        </span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
          {['Next step', 'Start timer', 'Read ingredients', 'Pot rescue', 'Repeat'].map((phrase) => (
            <button
              key={phrase}
              type="button"
              className="voice-trigger-btn"
              onClick={() => executeVoiceCommand(phrase)}
            >
              “{phrase}”
            </button>
          ))}
        </div>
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
              {[
                ...recipe.kitMode.includedInBox.map((x) => ({ label: x, tag: 'In box' })),
                ...recipe.kitMode.freshItemsNeeded.map((x) => ({ label: x, tag: 'Fresh' })),
              ].map((entry, idx) => (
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
              ))}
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
                  marginBottom: '1.5rem',
                  padding: '1.25rem',
                  borderRadius: 'var(--radius-md)',
                  backgroundColor: 'var(--bg-forest-elevated)',
                  border: '1px solid var(--border-on-forest)',
                }}
              >
                <div className="subheading" style={{ color: '#f39a82', marginBottom: '0.65rem' }}>
                  Instant pot rescue matrix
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

            <div className="cook-step-main-grid">
              <div>
                <div className="tabular" style={{ fontSize: 'var(--text-sm)', color: '#f39a82', marginBottom: '0.55rem', fontWeight: 600 }}>
                  Step {stepIdx + 1} of {steps.length}
                </div>
                <h2 className="section-heading" style={{ color: 'var(--text-on-forest)', marginBottom: '1.15rem' }}>
                  {currentStep.title}
                </h2>
                <p className="cook-step-text">{currentStep.instruction}</p>

                {currentStep.checkpoint && (
                  <div
                    style={{
                      marginTop: '1.35rem',
                      paddingLeft: '1rem',
                      borderLeft: '3px solid #45b37c',
                      fontSize: 'var(--text-body)',
                      color: 'var(--text-on-forest-muted)',
                    }}
                  >
                    <strong style={{ color: '#f6f6f2' }}>Sensory checkpoint:</strong> {currentStep.checkpoint}
                  </div>
                )}
              </div>

              {/* Embedded Live Circular SVG Step Timer Ring */}
              {currentStep.timerMinutes && (
                <div className="cook-ring-card">
                  <svg width="108" height="108" viewBox="0 0 108 108" aria-label="Step countdown timer">
                    <circle
                      cx="54"
                      cy="54"
                      r={ringRadius}
                      fill="none"
                      stroke="rgba(246, 246, 242, 0.14)"
                      strokeWidth="6"
                    />
                    <circle
                      cx="54"
                      cy="54"
                      r={ringRadius}
                      fill="none"
                      stroke={localTimerSec === 0 ? '#45b37c' : '#d43e1c'}
                      strokeWidth="6"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                      transform="rotate(-90 54 54)"
                      style={{ transition: 'stroke-dashoffset 280ms linear' }}
                    />
                    <text
                      x="54"
                      y="58"
                      textAnchor="middle"
                      fill="#f6f6f2"
                      fontSize="18"
                      fontWeight="700"
                      fontFamily="Plus Jakarta Sans, sans-serif"
                    >
                      {formatTimerSeconds(localTimerSec)}
                    </text>
                  </svg>

                  <div style={{ display: 'flex', gap: '0.45rem', marginTop: '0.5rem' }}>
                    <button
                      type="button"
                      className="btn-primary"
                      style={{ height: '36px', padding: '0 0.85rem', fontSize: 'var(--text-sm)' }}
                      onClick={() => {
                        if (!localTimerRunning && localTimerSec === stepTimerTotal) {
                          handleStartStepTimer();
                        } else {
                          setLocalTimerRunning((r) => !r);
                        }
                      }}
                    >
                      {localTimerRunning ? <Pause size={14} /> : <Play size={14} />}
                      {localTimerRunning ? 'Pause' : 'Start'}
                    </button>
                    <button
                      type="button"
                      className="icon-control"
                      style={{
                        height: '36px',
                        borderColor: 'var(--border-on-forest)',
                        color: 'var(--text-on-forest)',
                      }}
                      onClick={() => {
                        setLocalTimerRunning(false);
                        setLocalTimerSec(stepTimerTotal);
                      }}
                      aria-label="Reset step timer"
                    >
                      <RotateCcw size={14} />
                    </button>
                  </div>
                  <div style={{ fontSize: '0.8125rem', color: 'var(--text-on-forest-muted)', marginTop: '0.35rem', textAlign: 'center' }}>
                    <Timer size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: '0.25rem' }} />
                    {currentStep.timerLabel || `${currentStep.timerMinutes} min target`}
                  </div>
                </div>
              )}
            </div>

            {/* Interactive Ghanaian Visual Sensory Calibration Dial */}
            <div className="sensory-dial-panel">
              <div style={{ marginBottom: '0.75rem' }}>
                <div className="subheading" style={{ color: '#f6f6f2' }}>
                  {sensoryGauge.title}
                </div>
                <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)' }}>
                  {sensoryGauge.subtitle}
                </div>
              </div>

              <div className="sensory-swatch-row">
                {sensoryGauge.swatches.map((swatch) => {
                  const isActive = swatch.id === activeSwatch.id;
                  return (
                    <button
                      key={swatch.id}
                      type="button"
                      className={`sensory-swatch-btn ${isActive ? 'active' : ''}`}
                      onClick={() => setSelectedSwatchId(swatch.id)}
                    >
                      <span
                        className="sensory-color-dot"
                        style={{ backgroundColor: swatch.color }}
                      />
                      <span>{swatch.label}</span>
                    </button>
                  );
                })}
              </div>

              <div style={{ marginTop: '0.85rem', fontSize: 'var(--text-sm)', color: 'var(--text-on-forest)' }}>
                <strong style={{ color: '#45b37c' }}>{activeSwatch.status}:</strong>{' '}
                <span style={{ color: 'var(--text-on-forest-muted)' }}>{activeSwatch.guidance}</span>
              </div>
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
