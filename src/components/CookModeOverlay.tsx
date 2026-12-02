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
  configureVoiceEngine,
  formatScaledAmount,
  formatTimerSeconds,
  getNaturalWebVoices,
  getVoiceEngineStatus,
  loadVoiceManifest,
  playTimerChime,
  speakPronunciation,
  speakRecipeStep,
  stopSpeech,
  type VoiceOptionInfo,
} from '../utils/formatters';

import { SENSORY_GUIDES } from '../../packages/core/src/data/sensoryGuides';
import { recipeForTable } from '../data/recipes';
import { AcousticWaveform } from './MotionPrimitives';

interface CookModeOverlayProps {
  recipe: Recipe;
  guests: number;
  unitSystem: 'us' | 'metric';
  prepMode: 'scratch' | 'kit';
  onStartTimer: (label: string, recipeTitle: string, minutes: number) => void;
  onClose: () => void;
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
  recipe: baseRecipe,
  guests,
  unitSystem,
  prepMode,
  onStartTimer,
  onClose,
}: CookModeOverlayProps) {
  const recipe = useMemo(() => recipeForTable(baseRecipe, guests, unitSystem), [baseRecipe, guests, unitSystem]);
  const isKit = prepMode === 'kit' && Boolean(recipe.kitMode);
  const steps = isKit && recipe.kitMode ? recipe.kitMode.expressSteps : recipe.method;
  const scale = guests / recipe.baseServings;

  const [stepIdx, setStepIdx] = useState(0);
  const [stepDirection, setStepDirection] = useState<'next' | 'prev'>('next');
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({});
  const [wakeActive, setWakeActive] = useState(false);
  const [voiceAuto, setVoiceAuto] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [rescueOpen, setRescueOpen] = useState(false);

  const goToStep = useCallback(
    (delta: number) => {
      setStepDirection(delta >= 0 ? 'next' : 'prev');
      setStepIdx((i) => Math.max(0, Math.min(steps.length - 1, i + delta)));
    },
    [steps.length]
  );

  // Two-way voice co-pilot state
  const [micListening, setMicListening] = useState(false);
  const [lastVoiceLog, setLastVoiceLog] = useState<string>('Voice guide ready. Say or tap "Next step", "Start timer", or "Pot rescue".');
  const [voiceOptions, setVoiceOptions] = useState<VoiceOptionInfo[]>(() => getNaturalWebVoices());
  const [selectedVoiceUri, setSelectedVoiceUri] = useState<string>('');
  const [voiceStatusLabel, setVoiceStatusLabel] = useState<string>(() => getVoiceEngineStatus().label);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  // Embedded circular SVG step timer
  const currentStep = steps[stepIdx] || steps[0];
  const stepTimerTotal = (currentStep.timerMinutes || 0) * 60;
  const [localTimerSec, setLocalTimerSec] = useState<number>(stepTimerTotal);
  const [localTimerRunning, setLocalTimerRunning] = useState<boolean>(false);

  // Sensory calibration gauge
  const sensoryGauge = currentStep.sensoryGuide && SENSORY_GUIDES[currentStep.sensoryGuide];
  const [selection, setSelection] = useState<{ step: number; id: string } | null>(null);
  const activeSwatch = selection?.step === stepIdx
    ? sensoryGauge?.swatches.find(swatch => swatch.id === selection.id)
    : undefined;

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
        goToStep(1);
        setLastVoiceLog(`Heard "${rawCommand}" -> Advanced to next step.`);
        return;
      }
      if (cmd.includes('previous') || cmd.includes('back')) {
        goToStep(-1);
        setLastVoiceLog(`Heard "${rawCommand}" -> Returned to previous step.`);
        return;
      }
      if (cmd.includes('timer') || cmd.includes('clock')) {
        if (currentStep.timerMinutes) {
          handleStartStepTimer();
          setLastVoiceLog(`Heard "${rawCommand}" -> Started ${currentStep.timerMinutes}-minute timer.`);
          speakPronunciation(`Starting ${currentStep.timerMinutes} minute timer for ${currentStep.title}.`, {
            onStart: () => setIsSpeaking(true),
            onEnd: () => setIsSpeaking(false),
          });
        } else {
          setLastVoiceLog(`Heard "${rawCommand}" -> This step has no preset timer.`);
          speakPronunciation('This step has no preset timer.', {
            clipId: 'phrase-this-step-has-no-preset-timer',
            onStart: () => setIsSpeaking(true),
            onEnd: () => setIsSpeaking(false),
          });
        }
        return;
      }
      if (cmd.includes('rescue') || cmd.includes('burn') || cmd.includes('help') || cmd.includes('soggy')) {
        setRescueOpen(true);
        const firstFix = recipe.failureModes[0];
        setLastVoiceLog(`Heard "${rawCommand}" -> Opened Pot Rescue matrix.`);
        if (firstFix) {
          speakPronunciation(`Pot rescue opened. ${firstFix.failure}: ${firstFix.countermeasure}`, {
            onStart: () => setIsSpeaking(true),
            onEnd: () => setIsSpeaking(false),
          });
        }
        return;
      }
      if (cmd.includes('ingredient') || cmd.includes('how much')) {
        const previewList = isKit && recipe.kitMode ? recipe.kitMode.freshItemsNeeded.join(', ') : recipe.ingredients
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
        speakPronunciation(`For ${guests} guests: ${previewList}.`, {
          onStart: () => setIsSpeaking(true),
          onEnd: () => setIsSpeaking(false),
        });
        return;
      }
      if (cmd.includes('repeat') || cmd.includes('read')) {
        setLastVoiceLog(`Heard "${rawCommand}" -> Reading step ${stepIdx + 1} aloud.`);
        speakRecipeStep(recipe.id, isKit ? 'kit' : 'scratch', stepIdx, currentStep.title, currentStep.instruction, {
          onStart: () => setIsSpeaking(true),
          onEnd: () => setIsSpeaking(false),
        });
        return;
      }
      setLastVoiceLog(`Heard "${rawCommand}" -> Try "Next step", "Start timer", "Read ingredients", or "Pot rescue".`);
    },
    [currentStep, goToStep, guests, handleStartStepTimer, isKit, recipe.id, recipe.kitMode, recipe.failureModes, recipe.ingredients, scale, stepIdx, unitSystem]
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
      if (e.key === 'ArrowRight') goToStep(1);
      if (e.key === 'ArrowLeft') goToStep(-1);
    };
    const refreshVoices = () => {
      setVoiceOptions(getNaturalWebVoices());
      setVoiceStatusLabel(getVoiceEngineStatus().label);
    };
    void loadVoiceManifest().then(() => {
      setVoiceStatusLabel(getVoiceEngineStatus().label);
    });
    refreshVoices();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices);
    }

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.removeEventListener?.('voiceschanged', refreshVoices);
      }
      sentinel?.release().catch(() => {});
      recognitionRef.current?.stop();
      stopSpeech();
      setIsSpeaking(false);
    };
  }, [goToStep, onClose]);

  useEffect(() => {
    if (voiceAuto && currentStep) {
      speakRecipeStep(recipe.id, isKit ? 'kit' : 'scratch', stepIdx, currentStep.title, currentStep.instruction, {
        onStart: () => setIsSpeaking(true),
        onEnd: () => setIsSpeaking(false),
      });
    }
  }, [stepIdx, voiceAuto, currentStep, recipe.id, isKit]);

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
      aria-label={`Guided Cook Mode for ${recipe.title}`}
    >
      <div className="cook-mode-header">
        <div>
          <div className="subheading" style={{ color: 'var(--text-on-forest)', fontSize: '1.15rem' }}>
            {recipe.title} · {guests} {guests === 1 ? 'person' : 'people'} ({isKit ? 'Va Dunu Meal Kit' : 'From scratch'})
          </div>
          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)' }} className="tabular">
            Step {stepIdx + 1} of {steps.length}
            {wakeActive ? ' · Screen stays awake while you cook' : ' · Use arrow keys or voice to move between steps'}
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
            {micListening && <AcousticWaveform active color="#ffffff" label="Microphone listening" />}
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
                speakRecipeStep(recipe.id, isKit ? 'kit' : 'scratch', stepIdx, currentStep.title, currentStep.instruction, {
                  onStart: () => setIsSpeaking(true),
                  onEnd: () => setIsSpeaking(false),
                });
              } else {
                stopSpeech();
                setIsSpeaking(false);
              }
            }}
          >
            <Volume2 size={15} />
            {voiceAuto ? 'Auto-read on' : 'Read steps aloud'}
            {isSpeaking && <AcousticWaveform active color="#F39A82" label="Reading step aloud" />}
          </button>

          <button
            type="button"
            className={`btn-secondary cook-rescue-btn ${rescueOpen ? 'is-active' : ''}`}
            aria-pressed={rescueOpen}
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
            Exit cook mode
          </button>
        </div>
      </div>

      <div className="cook-progress-track">
        <div className="cook-progress-fill" style={{ width: `${progressPct}%` }} />
      </div>

      {/* Hands-Free Voice Command Bar */}
      <div className="voice-copilot-bar">
        <span style={{ fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)' }}>
          {lastVoiceLog}
        </span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', alignItems: 'center' }}>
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
          {voiceOptions.length > 0 && !voiceStatusLabel.includes('Studio') ? (
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                fontSize: '0.76rem',
                color: 'var(--text-on-forest-muted)',
              }}
            >
              <span className="sr-only">Choose reading voice</span>
              <select
                aria-label="Choose reading voice"
                value={selectedVoiceUri}
                onChange={(e) => {
                  const uri = e.target.value;
                  setSelectedVoiceUri(uri);
                  configureVoiceEngine({ preferredVoiceURI: uri });
                  setVoiceStatusLabel(getVoiceEngineStatus().label);
                  if (currentStep) {
                    speakRecipeStep(recipe.id, isKit ? 'kit' : 'scratch', stepIdx, currentStep.title, currentStep.instruction, {
                      preferredVoiceURI: uri || undefined,
                    });
                  }
                }}
                style={{
                  background: 'rgba(255,255,255,0.08)',
                  color: 'var(--text-on-forest)',
                  border: '1px solid var(--border-on-forest)',
                  borderRadius: '999px',
                  padding: '0.26rem 0.65rem',
                  fontSize: '0.76rem',
                  maxWidth: '175px',
                  cursor: 'pointer',
                }}
              >
                <option value="" style={{ color: '#0d241c' }}>
                  Best natural voice
                </option>
                {voiceOptions.map((v) => (
                  <option key={v.uri} value={v.uri} style={{ color: '#0d241c' }}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <span
              style={{
                fontSize: '0.75rem',
                color: '#8de2b5',
                border: '1px solid rgba(141, 226, 181, 0.35)',
                borderRadius: '999px',
                padding: '0.22rem 0.6rem',
                fontWeight: 600,
              }}
            >
              {voiceStatusLabel}
            </span>
          )}
        </div>
      </div>

      <div className="cook-mode-body">
        <aside>
          <h2 className="subheading" style={{ color: 'var(--text-on-forest)', marginBottom: '0.35rem' }}>
            {isKit ? 'Meal kit + fresh checklist' : `Scaled ingredients (${guests} guests)`}
          </h2>
          <p style={{ marginTop: 0, fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)' }}>
            Check off each ingredient as it hits the pot.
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
                  style={{ borderBottomColor: 'var(--border-on-forest)' }}
                >
                  <label style={{ display: 'flex', gap: '0.65rem', cursor: 'pointer', alignItems: 'flex-start' }}>
                    <input
                      type="checkbox"
                      checked={Boolean(checkedItems[idx])}
                      onChange={() => toggleItem(idx)}
                      style={{ marginTop: '0.28rem', accentColor: 'var(--accent)' }}
                    />
                    <span className={`cook-ing-text ${checkedItems[idx] ? 'is-checked' : ''}`} style={{ fontSize: 'var(--text-sm)' }}>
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
                    style={{ borderBottomColor: 'var(--border-on-forest)' }}
                  >
                    <label style={{ display: 'flex', gap: '0.65rem', cursor: 'pointer', alignItems: 'flex-start' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(checkedItems[idx])}
                        onChange={() => toggleItem(idx)}
                        style={{ marginTop: '0.28rem', accentColor: 'var(--accent)' }}
                      />
                      <span className={`cook-ing-text ${checkedItems[idx] ? 'is-checked' : ''}`} style={{ fontSize: 'var(--text-sm)' }}>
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

            <div
              key={`step-${stepIdx}-${isKit ? 'kit' : 'scratch'}`}
              className={`cook-step-main-grid cook-step-stage dir-${stepDirection}`}
            >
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
                  <div
                    className={`cook-timer-ring-wrap ${
                      localTimerSec === 0
                        ? 'is-complete'
                        : localTimerRunning && localTimerSec <= 10
                          ? 'is-urgent'
                          : localTimerRunning
                            ? 'is-running'
                            : ''
                    }`}
                  >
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
                        stroke={localTimerSec === 0 ? '#45b37c' : localTimerRunning && localTimerSec <= 10 ? '#f39a82' : '#d43e1c'}
                        strokeWidth="6"
                        strokeLinecap="round"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringOffset}
                        transform="rotate(-90 54 54)"
                        style={{ transition: 'stroke-dashoffset 280ms linear, stroke 240ms ease-out' }}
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
                  </div>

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
            {sensoryGauge && <div className="sensory-dial-panel">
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
                  const isActive = swatch.id === activeSwatch?.id;
                  return (
                    <button
                      key={swatch.id}
                      type="button"
                      className={`sensory-swatch-btn ${isActive ? 'active' : ''}`}
                      aria-pressed={isActive}
                      onClick={() => setSelection({ step: stepIdx, id: swatch.id })}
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

              {activeSwatch && <div aria-live="polite" style={{ marginTop: '0.85rem', fontSize: 'var(--text-sm)', color: 'var(--text-on-forest)' }}>
                <strong style={{ color: '#45b37c' }}>{activeSwatch.status}:</strong>{' '}
                <span style={{ color: 'var(--text-on-forest-muted)' }}>{activeSwatch.guidance}</span>
              </div>}
            </div>}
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
              onClick={() => goToStep(-1)}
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
                onClick={() => goToStep(1)}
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
