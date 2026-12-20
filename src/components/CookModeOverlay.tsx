import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import './CookModeOverlay.css';
import {
  AlertTriangle,
  BellRing,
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
import {
  formatTimerRemainingForSpeech,
  nextWebTimerBoundaryMs,
  webTimerDisplaySeconds,
  type WebKitchenTimer,
} from '../utils/cookTimers';
import type { Recipe } from '../types/cookbook';
import {
  NO_PRESET_TIMER_CUE,
  configureVoiceEngine,
  formatScaledAmount,
  formatTimerSeconds,
  getNaturalWebVoices,
  getVoiceEngineStatus,
  loadVoiceManifest,
  makePhraseClipId,
  makeStepClipId,
  speakPronunciation,
  speakRecipeStep,
  splitLeadingQuantity,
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
  sessionKey: string;
  stepIndex: number;
  checkedIndices: number[];
  onProgressChange: (stepIndex: number, checkedIndices: number[]) => void;
  timers: WebKitchenTimer[];
  onStartTimer: (timerId: string, label: string, minutes: number) => void;
  onToggleTimer: (timerId: string) => void;
  onResetTimer: (timerId: string) => void;
  onComplete: () => void;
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
  sessionKey,
  stepIndex,
  checkedIndices,
  onProgressChange,
  timers,
  onStartTimer,
  onToggleTimer,
  onResetTimer,
  onComplete,
  onClose,
}: CookModeOverlayProps) {
  const recipe = useMemo(() => recipeForTable(baseRecipe, guests, unitSystem), [baseRecipe, guests, unitSystem]);
  const isKit = prepMode === 'kit' && Boolean(recipe.kitMode);
  const steps = isKit && recipe.kitMode ? recipe.kitMode.expressSteps : recipe.method;
  const scale = guests / recipe.baseServings;

  const stepIdx = Math.max(0, Math.min(steps.length - 1, stepIndex));
  const [stepDirection, setStepDirection] = useState<'next' | 'prev'>('next');
  const checkedItems = useMemo(() => new Set(checkedIndices), [checkedIndices]);
  const [wakeActive, setWakeActive] = useState(false);
  const [voiceAuto, setVoiceAuto] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [rescueOpen, setRescueOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const stepTitleRef = useRef<HTMLHeadingElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const rescueButtonRef = useRef<HTMLButtonElement>(null);
  const rescueTitleRef = useRef<HTMLHeadingElement>(null);
  const lastStepRef = useRef(0);
  const recipeLabelId = useId();
  const rescueId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const opener = document.activeElement;
    dialog.showModal();
    stepTitleRef.current?.focus({ preventScroll: true });
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    if (lastStepRef.current === stepIdx) return;
    lastStepRef.current = stepIdx;
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
    if (!rescueOpen) stepTitleRef.current?.focus({ preventScroll: true });
  }, [stepIdx, rescueOpen]);

  useEffect(() => {
    if (rescueOpen) {
      rescueTitleRef.current?.focus({ preventScroll: true });
      if (bodyRef.current) bodyRef.current.scrollTop = 0;
    }
  }, [rescueOpen]);

  function toggleRescue() {
    if (rescueOpen) rescueButtonRef.current?.focus({ preventScroll: true });
    setRescueOpen(!rescueOpen);
  }


  const goToStep = useCallback(
    (delta: number) => {
      const nextIndex = Math.max(0, Math.min(steps.length - 1, stepIdx + delta));
      if (nextIndex === stepIdx) return;
      setStepDirection(delta >= 0 ? 'next' : 'prev');
      onProgressChange(nextIndex, checkedIndices);
    },
    [checkedIndices, onProgressChange, stepIdx, steps.length]
  );

  function handleDialogKeys(event: ReactKeyboardEvent<HTMLDialogElement>) {
    // Keep the app's global palette from opening behind the native cook dialog.
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (event.key === 'Tab') {
      const focusable = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
        'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], summary, [tabindex="0"]'
      )).filter((element) => element.tabIndex >= 0 && element.getClientRects().length > 0);
      const index = focusable.findIndex((element) => element === document.activeElement);
      // Preserve the native DOM tab order after a programmatically focused heading.
      const active = document.activeElement;
      if (index < 0 && active && event.currentTarget.contains(active) && active !== event.currentTarget) {
        const preceding = focusable.filter((element) =>
          Boolean(active.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_PRECEDING)
        );
        const next = event.shiftKey ? preceding.at(-1) ?? focusable.at(-1) : focusable[preceding.length] ?? focusable[0];
        if (next) {
          event.preventDefault();
          next.focus();
        }
      } else if (index < 0 || (event.shiftKey ? index === 0 : index === focusable.length - 1)) {
        event.preventDefault();
        (event.shiftKey ? focusable.at(-1) : focusable[0])?.focus();
      }
      return;
    }
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    if (rescueOpen || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest('input, select, textarea, summary, [contenteditable]')) return;
    event.preventDefault();
    goToStep(event.key === 'ArrowRight' ? 1 : -1);
  }

  // Two-way voice co-pilot state
  const [micListening, setMicListening] = useState(false);
  const [lastVoiceLog, setLastVoiceLog] = useState<string>('Voice guide ready. Say or tap "Next step", "Start timer", or "Pot rescue".');
  const [voiceOptions, setVoiceOptions] = useState<VoiceOptionInfo[]>(() => getNaturalWebVoices());
  const [selectedVoiceUri, setSelectedVoiceUri] = useState<string>('');
  const [voiceRefreshTick, setVoiceRefreshTick] = useState(0);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const lastAutoSpoken = useRef('');

  // Embedded circular SVG step timer
  const currentStep = steps[stepIdx] || steps[0];
  const activeStepClipId = makeStepClipId(recipe.id, isKit ? 'kit' : 'scratch', stepIdx);
  const voiceStatus = useMemo(() => {
    void voiceRefreshTick;
    return getVoiceEngineStatus(activeStepClipId);
  }, [activeStepClipId, voiceRefreshTick]);
  const voiceStatusLabel = voiceStatus.label;
  const stepTimerTotal = (currentStep.timerMinutes || 0) * 60;
  const stepTimerId = `${sessionKey}:step:${stepIdx}`;
  const stepTimer = timers.find((timer) => timer.id === stepTimerId);
  const stepTimerRunning = Boolean(stepTimer?.running);
  const stepTimerDone = Boolean(stepTimer?.completed);
  const canResumeStepTimer = Boolean(stepTimer && !stepTimer.completed);
  const stepTimerMinutes = currentStep.timerMinutes;
  const stepTimerLabel = currentStep.timerLabel || currentStep.title;

  // Sensory calibration gauge
  const sensoryGauge = currentStep.sensoryGuide && SENSORY_GUIDES[currentStep.sensoryGuide];
  const [selection, setSelection] = useState<{ step: number; id: string } | null>(null);
  const activeSwatch = selection?.step === stepIdx
    ? sensoryGauge?.swatches.find(swatch => swatch.id === selection.id)
    : undefined;

  const progressPct = ((stepIdx + 1) / steps.length) * 100;

  const handleStartStepTimer = useCallback(() => {
    if (!stepTimerMinutes || stepTimerRunning) return;
    if (canResumeStepTimer) {
      onToggleTimer(stepTimerId);
    } else {
      onStartTimer(stepTimerId, stepTimerLabel, stepTimerMinutes);
    }
  }, [canResumeStepTimer, onStartTimer, onToggleTimer, stepTimerId, stepTimerLabel, stepTimerMinutes, stepTimerRunning]);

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
        if (stepTimerRunning) {
          setLastVoiceLog(`Heard "${rawCommand}" -> This step’s timer is already running.`);
        } else if (currentStep.timerMinutes) {
          handleStartStepTimer();
          setLastVoiceLog(`Heard "${rawCommand}" -> Started ${currentStep.timerMinutes}-minute timer.`);
          speakPronunciation(`Starting ${currentStep.timerMinutes} minute timer for ${currentStep.title}.`, {
            onStart: () => setIsSpeaking(true),
            onEnd: () => setIsSpeaking(false),
          });
        } else {
          setLastVoiceLog(`Heard "${rawCommand}" -> ${NO_PRESET_TIMER_CUE}`);
          speakPronunciation(NO_PRESET_TIMER_CUE, {
            clipId: makePhraseClipId(NO_PRESET_TIMER_CUE),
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
    [currentStep, goToStep, guests, handleStartStepTimer, isKit, recipe.id, recipe.kitMode, recipe.failureModes, recipe.ingredients, scale, stepIdx, stepTimerRunning, unitSystem]
  );

  const voiceCommandRef = useRef(executeVoiceCommand);
  useEffect(() => {
    voiceCommandRef.current = executeVoiceCommand;
  }, [executeVoiceCommand]);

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
          voiceCommandRef.current(transcript);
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
    let disposed = false;
    const requestWake = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
        };
        if (nav.wakeLock) {
          const acquired = await nav.wakeLock.request('screen');
          if (disposed) {
            void acquired.release().catch(() => {});
            return;
          }
          sentinel = acquired;
          setWakeActive(true);
        }
      } catch {
        if (!disposed) setWakeActive(false);
      }
    };
    requestWake();

    const refreshVoices = () => {
      setVoiceOptions(getNaturalWebVoices());
      setVoiceRefreshTick((tick) => tick + 1);
    };
    void loadVoiceManifest().then(() => {
      if (!disposed) setVoiceRefreshTick((tick) => tick + 1);
    });
    refreshVoices();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices);
    }

    return () => {
      disposed = true;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.removeEventListener?.('voiceschanged', refreshVoices);
      }
      sentinel?.release().catch(() => {});
      recognitionRef.current?.stop();
      stopSpeech();
      setIsSpeaking(false);
    };
  }, []);

  const readStepAutomatically = useCallback(() => {
    const key = `${recipe.id}:${isKit ? 'kit' : 'scratch'}:${stepIdx}`;
    if (lastAutoSpoken.current === key) return;
    lastAutoSpoken.current = key;
    speakRecipeStep(recipe.id, isKit ? 'kit' : 'scratch', stepIdx, currentStep.title, currentStep.instruction, {
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
    });
  }, [stepIdx, currentStep, recipe.id, isKit]);

  useEffect(() => {
    if (voiceAuto) readStepAutomatically();
  }, [voiceAuto, readStepAutomatically]);

  const toggleItem = (idx: number) => {
    onProgressChange(stepIdx, checkedItems.has(idx) ? checkedIndices.filter((item) => item !== idx) : [...checkedIndices, idx]);
  };

  return (
    <dialog
      ref={dialogRef}
      className="cook-mode-overlay cook-step-first"
      aria-labelledby={recipeLabelId}
      onKeyDown={handleDialogKeys}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <header className="cook-mode-header">
        <div className="cook-header-recipe">
          <div id={recipeLabelId} className="cook-recipe-label">{recipe.title}</div>
          <div className="cook-header-detail">
            {guests} {guests === 1 ? 'person' : 'people'} · {isKit ? 'Meal kit' : 'From scratch'}
            {wakeActive && ' · Screen awake'}
          </div>
        </div>
        <div className="cook-header-actions">
          <button
            ref={rescueButtonRef}
            type="button"
            className="cook-action-secondary cook-rescue-btn"
            aria-expanded={rescueOpen}
            aria-controls={rescueId}
            onClick={toggleRescue}
          >
            <AlertTriangle size={17} aria-hidden="true" />
            Pot rescue
          </button>
          <button type="button" className="cook-action-secondary cook-exit-btn" aria-label="Exit cook mode" onClick={onClose}>
            <X size={22} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="cook-progress-track" aria-hidden="true">
        <div className="cook-progress-fill" style={{ width: `${progressPct}%` }} />
      </div>

      <div ref={bodyRef} className="cook-step-scroll">
        <main className="cook-step-main">
          <section id={rescueId} className="cook-rescue-panel" hidden={!rescueOpen}>
            <div className="cook-rescue-heading">
              <h2 ref={rescueTitleRef} tabIndex={-1}>Pot rescue</h2>
              <button type="button" className="cook-action-secondary" onClick={toggleRescue}>Close rescue</button>
            </div>
            {recipe.failureModes.length ? (
              <ul>
                {recipe.failureModes.map((fm) => (
                  <li key={fm.failure}><strong>{fm.failure}:</strong> {fm.countermeasure}</li>
                ))}
              </ul>
            ) : <p>No rescue tips are available for this dish.</p>}
          </section>
          <div className="cook-step-index tabular" id={`${recipeLabelId}-step`}>Step {stepIdx + 1} of {steps.length}</div>
          <h2 className="cook-step-title" ref={stepTitleRef} tabIndex={-1} aria-describedby={`${recipeLabelId}-step`}>
            {currentStep.title}
          </h2>
          <div key={`step-${stepIdx}-${isKit ? 'kit' : 'scratch'}`} className={`cook-step-stage dir-${stepDirection}`}>
            <p className="cook-step-text">{currentStep.instruction}</p>
            {currentStep.checkpoint && (
              <p className="cook-checkpoint"><strong>Sensory checkpoint:</strong> {currentStep.checkpoint}</p>
            )}
            {Boolean(currentStep.timerMinutes) && (
              <CookStepTimer
                key={stepTimerId}
                stepTimer={stepTimer}
                stepTimerId={stepTimerId}
                stepTimerTotal={stepTimerTotal}
                timerCaption={currentStep.timerLabel || `${currentStep.timerMinutes} min target`}
                onStartStepTimer={handleStartStepTimer}
                onToggleTimer={onToggleTimer}
                onResetTimer={onResetTimer}
              />
            )}
          </div>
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

          <div className="cook-extras">
            <details className="cook-extra">
              <summary>{isKit ? 'Meal kit checklist' : 'Ingredients checklist'}</summary>
              <div className="cook-extra-content">
                  <h2 className="subheading" style={{ color: 'var(--text-on-forest)', marginBottom: '0.35rem' }}>
                    {isKit ? 'Meal kit + fresh checklist' : <>Scaled ingredients (<span className="measure-inline-subtle-on-forest">{guests} guests</span>)</>}
                  </h2>
                  <p style={{ marginTop: 0, fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)' }}>
                    Check off each ingredient as it hits the pot.
                  </p>

                  {isKit && recipe.kitMode ? (
                    <ul className="ingredient-list">
                      {[
                        ...recipe.kitMode.includedInBox.map((x) => ({ label: x, tag: 'In box' })),
                        ...recipe.kitMode.freshItemsNeeded.map((x) => ({ label: x, tag: 'Fresh' })),
                      ].map((entry, idx) => {
                        const { quantity, rest } = splitLeadingQuantity(entry.label);
                        return (
                          <li
                            key={entry.label}
                            className="ingredient-row"
                            style={{ borderBottomColor: 'var(--border-on-forest)' }}
                          >
                            <label className="cook-check-label">
                              <input
                                type="checkbox"
                                checked={Boolean(checkedItems.has(idx))}
                                onChange={() => toggleItem(idx)}
                                style={{ marginTop: '0.28rem', accentColor: 'var(--accent)' }}
                              />
                              <span className={`cook-ing-text ${checkedItems.has(idx) ? 'is-checked' : ''}`} style={{ fontSize: 'var(--text-sm)' }}>
                                <strong style={{ color: 'var(--measure-ink-on-forest)' }}>{entry.tag}:</strong>{' '}
                                {quantity ? <><strong className="cook-ing-qty tabular">{quantity}</strong> {rest}</> : entry.label}
                              </span>
                            </label>
                          </li>
                        );
                      })}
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
                            <label className="cook-check-label">
                              <input
                                type="checkbox"
                                checked={Boolean(checkedItems.has(idx))}
                                onChange={() => toggleItem(idx)}
                                style={{ marginTop: '0.28rem', accentColor: 'var(--accent)' }}
                              />
                              <span className={`cook-ing-text ${checkedItems.has(idx) ? 'is-checked' : ''}`} style={{ fontSize: 'var(--text-sm)' }}>
                                <strong className="cook-ing-qty tabular">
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
              </div>
            </details>
            <details className="cook-extra">
              <summary>Voice & hands-free controls</summary>
              <div className="cook-extra-content">
                <div className="cook-voice-actions">
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{
                      borderColor: 'var(--border-on-forest)',
                      color: micListening ? '#ffffff' : 'var(--text-on-forest)',
                      backgroundColor: micListening ? 'var(--accent)' : 'transparent',
                    }}
                    aria-pressed={micListening}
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
                    aria-pressed={voiceAuto}
                    onClick={() => {
                      const next = !voiceAuto;
                      setVoiceAuto(next);
                      if (next) {
                        // Start playback during the tap so browsers grant audio activation.
                        readStepAutomatically();
                      } else {
                        lastAutoSpoken.current = '';
                        stopSpeech();
                        setIsSpeaking(false);
                      }
                    }}
                  >
                    <Volume2 size={15} />
                    {voiceAuto ? 'Auto-read on' : 'Read steps aloud'}
                    {isSpeaking && <AcousticWaveform active color="#F39A82" label="Reading step aloud" />}
                  </button>

                </div>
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
                    {voiceOptions.length > 0 && voiceStatus.mode !== 'gemini-pack' ? (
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
                            setVoiceRefreshTick((tick) => tick + 1);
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
              </div>
            </details>
          </div>
        </main>
      </div>

      <footer className="cook-step-footer">
        <div className="cook-timer-finish-region" role="status" aria-atomic="true">
          {stepTimerDone && (
            <div className="cook-timer-finish" key={stepTimerId}>
              <BellRing size={18} aria-hidden="true" />
              <span><strong>Timer done.</strong> Check the food before moving on.</span>
            </div>
          )}
        </div>
        <nav aria-label="Cook steps" className="cook-step-navigation">
          <button
            type="button"
            className="cook-action-secondary"
            disabled={stepIdx === 0}
            onClick={() => goToStep(-1)}
          >
            <ChevronLeft size={18} aria-hidden="true" />
            Back
          </button>
          {stepIdx < steps.length - 1 ? (
            <button type="button" className="btn-primary" onClick={() => goToStep(1)}>
              Next step <ChevronRight size={18} aria-hidden="true" />
            </button>
          ) : (
            <button type="button" className="btn-primary" onClick={onComplete}>Complete dish</button>
          )}
        </nav>
      </footer>
    </dialog>
  );
}

interface CookStepTimerProps {
  stepTimer: WebKitchenTimer | undefined;
  stepTimerId: string;
  stepTimerTotal: number;
  timerCaption: string;
  onStartStepTimer: () => void;
  onToggleTimer: (timerId: string) => void;
  onResetTimer: (timerId: string) => void;
}

export function CookStepTimer({
  stepTimer,
  stepTimerId,
  stepTimerTotal,
  timerCaption,
  onStartStepTimer,
  onToggleTimer,
  onResetTimer,
}: CookStepTimerProps) {
  const [now, setNow] = useState(Date.now);
  const stepTimerRunning = Boolean(stepTimer?.running && !stepTimer.completed && stepTimer.deadlineAt !== null);
  const stepTimerDone = Boolean(stepTimer?.completed);
  const canResumeStepTimer = Boolean(stepTimer && !stepTimer.completed);

  useEffect(() => {
    if (!stepTimer || !stepTimerRunning) return;
    let timeoutId: number | undefined;
    const active = [stepTimer];
    const schedule = () => {
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      const delay = nextWebTimerBoundaryMs(active, Date.now());
      if (delay === null) return;
      timeoutId = window.setTimeout(() => {
        setNow(Date.now());
        schedule();
      }, delay);
    };
    const resync = () => {
      setNow(Date.now());
      schedule();
    };
    schedule();
    window.addEventListener('pageshow', resync);
    window.addEventListener('focus', resync);
    document.addEventListener('visibilitychange', resync);
    return () => {
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      window.removeEventListener('pageshow', resync);
      window.removeEventListener('focus', resync);
      document.removeEventListener('visibilitychange', resync);
    };
  }, [stepTimer, stepTimerRunning]);

  const stepTimerSec = stepTimer ? webTimerDisplaySeconds(stepTimer, now) : stepTimerTotal;
  const timerState = stepTimerDone ? 'Done' : stepTimerRunning ? 'Running' : stepTimer ? 'Paused' : 'Ready';

  // Circular SVG ring math
  const ringRadius = 42;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringProgress =
    stepTimerTotal > 0 ? Math.max(0, Math.min(1, stepTimerSec / stepTimerTotal)) : 1;
  const ringOffset = ringCircumference * (1 - ringProgress);

  return (
    <div className="cook-ring-card" data-step-timer-state={timerState.toLowerCase()}>
      <div
        className={`cook-timer-ring-wrap ${
          stepTimerSec === 0
            ? 'is-complete'
            : stepTimerRunning && stepTimerSec <= 10
              ? 'is-urgent'
              : stepTimerRunning
                ? 'is-running'
                : ''
        }`}
      >
        <svg width="108" height="108" viewBox="0 0 108 108" role="timer" aria-live="off" aria-label={`Step countdown timer: ${formatTimerRemainingForSpeech(stepTimerSec)}`}>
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
            stroke="currentColor"
            className="cook-step-timer-progress"
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={ringCircumference}
            strokeDashoffset={ringOffset}
            transform="rotate(-90 54 54)"
          />
          <text
            aria-hidden="true"
            x="54"
            y="58"
            textAnchor="middle"
            fill="var(--text-on-forest)"
            fontSize="24"
            fontWeight="700"
            fontFamily="Plus Jakarta Sans, sans-serif"
          >
            {formatTimerSeconds(stepTimerSec)}
          </text>
        </svg>
      </div>

      <span className="cook-step-timer-state">{timerState}</span>
      <div style={{ display: 'flex', gap: '0.45rem', marginTop: '0.5rem' }}>
        <button
          type="button"
          className="cook-action-secondary cook-timer-action"
          onClick={() => {
            if (stepTimerRunning) onToggleTimer(stepTimerId);
            else onStartStepTimer();
          }}
        >
          {stepTimerRunning ? <Pause size={14} /> : <Play size={14} />}
          {stepTimerRunning ? 'Pause timer' : canResumeStepTimer && stepTimerSec < stepTimerTotal ? 'Resume timer' : stepTimerDone ? 'Start timer again' : 'Start timer'}
        </button>
        <button
          type="button"
          className="icon-control"
          style={{
            borderColor: 'var(--border-on-forest)',
            color: 'var(--text-on-forest)',
          }}
          disabled={!stepTimer}
          onClick={() => onResetTimer(stepTimerId)}
          aria-label="Reset step timer"
        >
          <RotateCcw size={14} />
        </button>
      </div>
      <div style={{ fontSize: '0.8125rem', color: 'var(--text-on-forest-muted)', marginTop: '0.35rem', textAlign: 'center' }}>
        <Timer size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: '0.25rem' }} />
        {timerCaption}
      </div>
    </div>
  );
}
