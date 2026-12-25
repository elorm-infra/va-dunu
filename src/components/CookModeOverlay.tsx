import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from 'react';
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
} from '@va-dunu/core';
import type { Recipe } from '@va-dunu/core';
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
} from '@va-dunu/core';

import { SENSORY_GUIDES } from '../../packages/core/src/data/sensoryGuides';
import { getRecipeStepSegments, recipeForTable } from '../data/recipes';
import type { StatusPoliteness } from '../utils/statusAnnouncer';
import { useStatusAnnouncer } from '../utils/useStatusAnnouncer';
import { LiveStatusRegion } from './LiveStatusRegion';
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

interface SpeechRecognitionErrorEventLike {
  error?: string;
  message?: string;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  abort?: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
}

interface WakeLockSentinelLike {
  released?: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: 'release', listener: () => void) => void;
  removeEventListener?: (type: 'release', listener: () => void) => void;
}

const MAX_CONSECUTIVE_NO_SPEECH_RESTARTS = 3;

function describeSpeechRecognitionError(code?: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission was denied. Allow mic access in browser settings or tap a quick command below.';
    case 'no-speech':
      return 'No speech detected. Speak closer to the mic or tap any quick command below.';
    case 'audio-capture':
      return 'No working microphone was detected. Check your mic input or tap a quick command below.';
    case 'network':
      return 'Voice recognition lost its network connection. Check your connection or tap a quick command below.';
    case 'aborted':
      return 'Voice listening was interrupted. Tap "Hands-free mic" to resume or use a quick command below.';
    default:
      return 'Voice recognition stopped unexpectedly. Tap "Hands-free mic" to retry or use a quick command below.';
  }
}

interface CookModeOverlayContentProps extends CookModeOverlayProps {
  recipeLabelId: string;
  stepTitleRef: RefObject<HTMLHeadingElement | null>;
  dialogKeyDownRef: RefObject<(event: ReactKeyboardEvent<HTMLDialogElement>) => void>;
}

export function CookModeOverlay(props: CookModeOverlayProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const stepTitleRef = useRef<HTMLHeadingElement>(null);
  const recipeLabelId = useId();
  const dialogKeyDownRef = useRef<(event: ReactKeyboardEvent<HTMLDialogElement>) => void>(() => {});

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

  return (
    <dialog
      ref={dialogRef}
      className="cook-mode-overlay cook-step-first"
      aria-labelledby={recipeLabelId}
      onKeyDown={(event) => dialogKeyDownRef.current(event)}
      onCancel={(event) => {
        event.preventDefault();
        props.onClose();
      }}
    >
      <LiveStatusRegion>
        <CookModeOverlayContent
          {...props}
          recipeLabelId={recipeLabelId}
          stepTitleRef={stepTitleRef}
          dialogKeyDownRef={dialogKeyDownRef}
        />
      </LiveStatusRegion>
    </dialog>
  );
}

function CookModeOverlayContent({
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
  recipeLabelId,
  stepTitleRef,
  dialogKeyDownRef,
}: CookModeOverlayContentProps) {
  const isKit = prepMode === 'kit' && Boolean(baseRecipe.kitMode);
  const kitBoxes =
    isKit && baseRecipe.kitMode
      ? Math.max(1, Math.min(6, Math.round(guests / baseRecipe.kitMode.baseBoxServings)))
      : undefined;
  const recipe = useMemo(
    () => recipeForTable(baseRecipe, guests, unitSystem, kitBoxes),
    [baseRecipe, guests, unitSystem, kitBoxes]
  );
  const steps = isKit && recipe.kitMode ? recipe.kitMode.expressSteps : recipe.method;
  const scale = guests / recipe.baseServings;

  const stepIdx = Math.max(0, Math.min(steps.length - 1, stepIndex));
  const [stepDirection, setStepDirection] = useState<'next' | 'prev'>('next');
  const checkedItems = useMemo(() => new Set(checkedIndices), [checkedIndices]);
  const [wakeActive, setWakeActive] = useState(false);
  const [voiceAuto, setVoiceAuto] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [rescueOpen, setRescueOpen] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const rescueButtonRef = useRef<HTMLButtonElement>(null);
  const rescueTitleRef = useRef<HTMLHeadingElement>(null);
  const lastStepRef = useRef(0);
  const rescueId = useId();
  const { announce } = useStatusAnnouncer();

  useEffect(() => {
    if (lastStepRef.current === stepIdx) return;
    lastStepRef.current = stepIdx;
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
    if (!rescueOpen) stepTitleRef.current?.focus({ preventScroll: true });
  }, [stepIdx, rescueOpen, stepTitleRef]);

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

  const handleDialogKeys = useCallback(
    (event: ReactKeyboardEvent<HTMLDialogElement>) => {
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
    },
    [goToStep, rescueOpen]
  );

  useEffect(() => {
    dialogKeyDownRef.current = handleDialogKeys;
  }, [dialogKeyDownRef, handleDialogKeys]);

  // Two-way voice co-pilot state
  const [micListening, setMicListening] = useState(false);
  const [voiceLog, setVoiceLog] = useState<{ text: string; seq: number }>({
    text: 'Voice guide ready. Say or tap "Next step", "Start timer", or "Pot rescue".',
    seq: 0,
  });
  const updateVoiceLog = useCallback(
    (text: string, options?: { politeness?: StatusPoliteness }) => {
      setVoiceLog((prev) => ({ text, seq: prev.seq + 1 }));
      announce(text, { politeness: options?.politeness ?? 'polite' });
    },
    [announce]
  );
  const [voiceOptions, setVoiceOptions] = useState<VoiceOptionInfo[]>(() => getNaturalWebVoices());
  const [selectedVoiceUri, setSelectedVoiceUri] = useState<string>('');
  const [voiceRefreshTick, setVoiceRefreshTick] = useState(0);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const userWantsMicRef = useRef(false);
  const pausedForSpeechRef = useRef(false);
  const micErrorOccurredRef = useRef<string | null>(null);
  const noSpeechCountRef = useRef(0);
  const restartTimeoutRef = useRef<number | null>(null);
  const speechSeqRef = useRef(0);
  const isSpeakingRef = useRef(false);
  const unmountedRef = useRef(false);
  const lastAutoSpoken = useRef('');

  const clearMicRestartTimer = useCallback(() => {
    if (restartTimeoutRef.current !== null) {
      window.clearTimeout(restartTimeoutRef.current);
      restartTimeoutRef.current = null;
    }
  }, []);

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

  const voiceCommandRef = useRef<(rawCommand: string) => void>(() => {});

  const startRecognitionSession = useCallback(
    function startSession(options?: { preserveLog?: boolean }): boolean {
      if (unmountedRef.current || !userWantsMicRef.current || pausedForSpeechRef.current) return false;
      clearMicRestartTimer();

      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionInstance;
        webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
      };
      const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

      if (!SpeechRec) {
        userWantsMicRef.current = false;
        setMicListening(false);
        updateVoiceLog('Live mic unavailable in this browser. Tap the instant voice-command triggers below.', {
          politeness: 'assertive',
        });
        return false;
      }

      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore stop errors on stale instance
        }
        recognitionRef.current = null;
      }

      try {
        const rec = new SpeechRec();
        rec.continuous = true;
        rec.interimResults = false;
        rec.lang = 'en-US';
        micErrorOccurredRef.current = null;

        rec.onresult = (event) => {
          if (unmountedRef.current || pausedForSpeechRef.current) return;
          const last = event.results[event.results.length - 1];
          const transcript = last?.[0]?.transcript;
          if (transcript) {
            noSpeechCountRef.current = 0;
            voiceCommandRef.current(transcript);
          }
        };

        rec.onerror = (event) => {
          if (unmountedRef.current || recognitionRef.current !== rec) return;
          const code = event?.error || '';
          if (pausedForSpeechRef.current && (code === 'aborted' || code === 'no-speech')) {
            return;
          }
          micErrorOccurredRef.current = code || 'unknown';
          updateVoiceLog(describeSpeechRecognitionError(code), {
            politeness: code === 'no-speech' ? 'polite' : 'assertive',
          });
          if (code === 'no-speech') {
            noSpeechCountRef.current += 1;
            if (noSpeechCountRef.current > MAX_CONSECUTIVE_NO_SPEECH_RESTARTS) {
              userWantsMicRef.current = false;
              pausedForSpeechRef.current = false;
              setMicListening(false);
            }
            return;
          }
          userWantsMicRef.current = false;
          pausedForSpeechRef.current = false;
          setMicListening(false);
        };

        rec.onend = () => {
          if (unmountedRef.current || recognitionRef.current !== rec) return;
          recognitionRef.current = null;
          if (pausedForSpeechRef.current) {
            return;
          }
          if (!userWantsMicRef.current) {
            setMicListening(false);
            return;
          }
          const lastErr = micErrorOccurredRef.current;
          const retryDelay = lastErr === 'no-speech' ? 250 : 150;
          restartTimeoutRef.current = window.setTimeout(() => {
            restartTimeoutRef.current = null;
            if (unmountedRef.current || !userWantsMicRef.current || pausedForSpeechRef.current) return;
            const restarted = startSession({ preserveLog: true });
            if (!restarted) {
              updateVoiceLog('Voice listening paused. Tap "Hands-free mic" to resume or use a quick command below.');
            }
          }, retryDelay);
        };

        recognitionRef.current = rec;
        rec.start();
        setMicListening(true);
        if (!options?.preserveLog) {
          updateVoiceLog('Listening hands-free. Mic pauses automatically while reading.');
        }
        return true;
      } catch {
        recognitionRef.current = null;
        userWantsMicRef.current = false;
        pausedForSpeechRef.current = false;
        setMicListening(false);
        updateVoiceLog('Mic unavailable. Use the instant voice-command triggers below.', {
          politeness: 'assertive',
        });
        return false;
      }
    },
    [clearMicRestartTimer, updateVoiceLog]
  );

  const speakWithMicCoordination = useCallback(
    (startSpeech: (callbacks: { onStart: () => void; onEnd: () => void }) => void) => {
      speechSeqRef.current += 1;
      const seq = speechSeqRef.current;

      if (userWantsMicRef.current || recognitionRef.current) {
        pausedForSpeechRef.current = true;
        clearMicRestartTimer();
        if (recognitionRef.current) {
          const activeRec = recognitionRef.current;
          recognitionRef.current = null;
          try {
            activeRec.stop();
          } catch {
            // Ignore stop errors
          }
        }
      }

      startSpeech({
        onStart: () => {
          if (unmountedRef.current || speechSeqRef.current !== seq) return;
          isSpeakingRef.current = true;
          setIsSpeaking(true);
        },
        onEnd: () => {
          if (unmountedRef.current || speechSeqRef.current !== seq) return;
          isSpeakingRef.current = false;
          setIsSpeaking(false);
          if (pausedForSpeechRef.current) {
            pausedForSpeechRef.current = false;
            if (userWantsMicRef.current) {
              startRecognitionSession({ preserveLog: true });
            }
          }
        },
      });
    },
    [clearMicRestartTimer, startRecognitionSession]
  );

  const executeVoiceCommand = useCallback(
    (rawCommand: string) => {
      const cmd = rawCommand.toLowerCase().trim();
      if (cmd.includes('next') || cmd.includes('forward')) {
        goToStep(1);
        updateVoiceLog(`Heard "${rawCommand}" -> Advanced to next step.`);
        return;
      }
      if (cmd.includes('previous') || cmd.includes('back')) {
        goToStep(-1);
        updateVoiceLog(`Heard "${rawCommand}" -> Returned to previous step.`);
        return;
      }
      if (cmd.includes('timer') || cmd.includes('clock')) {
        if (stepTimerRunning) {
          updateVoiceLog(`Heard "${rawCommand}" -> This step’s timer is already running.`);
        } else if (currentStep.timerMinutes) {
          handleStartStepTimer();
          updateVoiceLog(`Heard "${rawCommand}" -> Started ${currentStep.timerMinutes}-minute timer.`);
          speakWithMicCoordination(({ onStart, onEnd }) =>
            speakPronunciation(`Starting ${currentStep.timerMinutes} minute timer for ${currentStep.title}.`, {
              onStart,
              onEnd,
            })
          );
        } else {
          updateVoiceLog(`Heard "${rawCommand}" -> ${NO_PRESET_TIMER_CUE}`);
          speakWithMicCoordination(({ onStart, onEnd }) =>
            speakPronunciation(NO_PRESET_TIMER_CUE, {
              clipId: makePhraseClipId(NO_PRESET_TIMER_CUE),
              onStart,
              onEnd,
            })
          );
        }
        return;
      }
      if (cmd.includes('rescue') || cmd.includes('burn') || cmd.includes('help') || cmd.includes('soggy')) {
        setRescueOpen(true);
        const firstFix = recipe.failureModes[0];
        updateVoiceLog(`Heard "${rawCommand}" -> Opened Pot Rescue matrix.`);
        if (firstFix) {
          speakWithMicCoordination(({ onStart, onEnd }) =>
            speakPronunciation(`Pot rescue opened. ${firstFix.failure}: ${firstFix.countermeasure}`, {
              onStart,
              onEnd,
            })
          );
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
        updateVoiceLog(`Heard "${rawCommand}" -> Read scaled quantities for ${guests} guests.`);
        speakWithMicCoordination(({ onStart, onEnd }) =>
          speakPronunciation(`For ${guests} guests: ${previewList}.`, {
            onStart,
            onEnd,
          })
        );
        return;
      }
      if (cmd.includes('repeat') || cmd.includes('read')) {
        updateVoiceLog(`Heard "${rawCommand}" -> Reading step ${stepIdx + 1} aloud.`);
        speakWithMicCoordination(({ onStart, onEnd }) =>
          speakRecipeStep(recipe.id, isKit ? 'kit' : 'scratch', stepIdx, currentStep.title, currentStep.instruction, {
            onStart,
            onEnd,
          })
        );
        return;
      }
      updateVoiceLog(`Heard "${rawCommand}" -> Try "Next step", "Start timer", "Read ingredients", or "Pot rescue".`);
    },
    [currentStep, goToStep, guests, handleStartStepTimer, isKit, recipe.id, recipe.kitMode, recipe.failureModes, recipe.ingredients, scale, speakWithMicCoordination, stepIdx, stepTimerRunning, unitSystem, updateVoiceLog]
  );

  useEffect(() => {
    voiceCommandRef.current = executeVoiceCommand;
  }, [executeVoiceCommand]);

  const toggleMicrophone = () => {
    if (micListening || userWantsMicRef.current) {
      userWantsMicRef.current = false;
      pausedForSpeechRef.current = false;
      noSpeechCountRef.current = 0;
      clearMicRestartTimer();
      const activeRec = recognitionRef.current;
      recognitionRef.current = null;
      try {
        activeRec?.stop();
      } catch {
        // Ignore stop errors
      }
      setMicListening(false);
      updateVoiceLog('Microphone paused. Tap any quick command below anytime.');
      return;
    }

    userWantsMicRef.current = true;
    noSpeechCountRef.current = 0;

    if (isSpeakingRef.current) {
      pausedForSpeechRef.current = true;
      setMicListening(true);
      updateVoiceLog('Listening hands-free. Mic pauses automatically while reading.');
      return;
    }

    startRecognitionSession();
  };

  useEffect(() => {
    unmountedRef.current = false;
    let sentinel: WakeLockSentinelLike | null = null;
    let sentinelReleaseHandler: (() => void) | null = null;
    let requestingWake = false;
    let disposed = false;

    const detachSentinel = () => {
      if (sentinel && sentinelReleaseHandler) {
        sentinel.removeEventListener?.('release', sentinelReleaseHandler);
      }
      sentinelReleaseHandler = null;
    };

    const isPageHidden = () => document.visibilityState === 'hidden';

    const requestWake = async () => {
      if (disposed || requestingWake || isPageHidden()) return;
      if (sentinel && !sentinel.released) return;
      requestingWake = true;
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
        };
        if (!nav.wakeLock) {
          if (!disposed) setWakeActive(false);
          return;
        }
        const acquired = await nav.wakeLock.request('screen');
        if (disposed || isPageHidden()) {
          void acquired.release().catch(() => {});
          if (!disposed) setWakeActive(false);
          return;
        }
        detachSentinel();
        const handleRelease = () => {
          if (sentinel === acquired) {
            sentinel = null;
            sentinelReleaseHandler = null;
          }
          if (!disposed) setWakeActive(false);
        };
        sentinel = acquired;
        sentinelReleaseHandler = handleRelease;
        acquired.addEventListener?.('release', handleRelease);
        setWakeActive(true);
      } catch {
        if (!disposed) setWakeActive(false);
      } finally {
        requestingWake = false;
      }
    };

    const handleVisibilityChange = () => {
      if (disposed) return;
      if (document.visibilityState === 'visible') {
        void requestWake();
      }
    };

    void requestWake();
    document.addEventListener('visibilitychange', handleVisibilityChange);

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
      unmountedRef.current = true;
      userWantsMicRef.current = false;
      pausedForSpeechRef.current = false;
      isSpeakingRef.current = false;
      clearMicRestartTimer();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.removeEventListener?.('voiceschanged', refreshVoices);
      }
      detachSentinel();
      const activeSentinel = sentinel;
      sentinel = null;
      activeSentinel?.release().catch(() => {});
      const activeRec = recognitionRef.current;
      recognitionRef.current = null;
      try {
        activeRec?.stop();
      } catch {
        // Ignore stop errors on cleanup
      }
      stopSpeech();
      setIsSpeaking(false);
    };
  }, [clearMicRestartTimer]);

  const readStepAutomatically = useCallback(() => {
    const key = `${recipe.id}:${isKit ? 'kit' : 'scratch'}:${stepIdx}`;
    if (lastAutoSpoken.current === key) return;
    lastAutoSpoken.current = key;
    speakWithMicCoordination(({ onStart, onEnd }) =>
      speakRecipeStep(recipe.id, isKit ? 'kit' : 'scratch', stepIdx, currentStep.title, currentStep.instruction, {
        onStart,
        onEnd,
      })
    );
  }, [stepIdx, currentStep, recipe.id, isKit, speakWithMicCoordination]);

  useEffect(() => {
    if (voiceAuto) readStepAutomatically();
  }, [voiceAuto, readStepAutomatically]);

  const toggleItem = (idx: number) => {
    onProgressChange(stepIdx, checkedItems.has(idx) ? checkedIndices.filter((item) => item !== idx) : [...checkedIndices, idx]);
  };

  return (
    <>
      <header className="cook-mode-header">
        <div className="cook-header-recipe">
          <div id={recipeLabelId} className="cook-recipe-label">{recipe.title}</div>
          <div className="cook-header-detail">
            {isKit && kitBoxes ? `${kitBoxes} ${kitBoxes === 1 ? 'box' : 'boxes'} · ` : ''}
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
        <div className="cook-step-main">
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
            <p className="cook-step-text">
              {getRecipeStepSegments(
                baseRecipe,
                stepIdx,
                isKit ? 'kit' : 'scratch',
                guests,
                unitSystem,
                kitBoxes
              ).map((segment, segIdx) =>
                segment.isScaledAmount ? (
                  <span key={segIdx} className="cook-step-scaled-qty">
                    {segment.text}
                  </span>
                ) : (
                  segment.text
                )
              )}
            </p>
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
              <div className="subheading" style={{ color: 'var(--text-on-forest)' }}>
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

            <div role="status" aria-live="polite" aria-atomic="true">
              {activeSwatch && (
                <div style={{ marginTop: '0.85rem', fontSize: 'var(--text-sm)', color: 'var(--text-on-forest)' }}>
                  <strong style={{ color: 'var(--fresh-on-forest)' }}>{activeSwatch.status}:</strong>{' '}
                  <span style={{ color: 'var(--text-on-forest-muted)' }}>{activeSwatch.guidance}</span>
                </div>
              )}
            </div>
            </div>}

          <div className="cook-extras">
            <details className="cook-extra">
              <summary>{isKit ? 'Meal kit checklist' : 'Ingredients checklist'}</summary>
              <div className="cook-extra-content">
                  <h2 className="subheading" style={{ color: 'var(--text-on-forest)', marginBottom: '0.35rem' }}>
                    {isKit ? (
                      <>
                        Meal kit + fresh checklist
                        {kitBoxes ? (
                          <> (<span className="measure-inline-subtle-on-forest">{kitBoxes} {kitBoxes === 1 ? 'box' : 'boxes'} · {guests} guests</span>)</>
                        ) : null}
                      </>
                    ) : (
                      <>Scaled ingredients (<span className="measure-inline-subtle-on-forest">{guests} guests</span>)</>
                    )}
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
            <details
              className="cook-extra"
              onToggle={(event) => {
                const details = event.currentTarget;
                if (!details.open) return;
                const reducedMotion =
                  typeof window !== 'undefined' &&
                  typeof window.matchMedia === 'function' &&
                  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                const behavior: ScrollBehavior = reducedMotion ? 'auto' : 'smooth';
                window.requestAnimationFrame(() => {
                  const scrollContainer = bodyRef.current;
                  if (!scrollContainer) {
                    details.scrollIntoView({ block: 'nearest', behavior });
                    return;
                  }
                  const containerRect = scrollContainer.getBoundingClientRect();
                  const detailsRect = details.getBoundingClientRect();
                  if (detailsRect.bottom > containerRect.bottom || detailsRect.top < containerRect.top) {
                    const desiredTop =
                      scrollContainer.scrollTop + (detailsRect.bottom - containerRect.bottom) + 24;
                    const maxTopForSummary =
                      scrollContainer.scrollTop + (detailsRect.top - containerRect.top) - 12;
                    const targetTop = Math.max(0, Math.min(desiredTop, maxTopForSummary));
                    scrollContainer.scrollTo({ top: targetTop, behavior });
                  }
                });
              }}
            >
              <summary>Voice & hands-free controls</summary>
              <div className="cook-extra-content">
                <div className="cook-voice-actions">
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{
                      borderColor: 'var(--border-on-forest)',
                      color: micListening ? 'var(--accent-ink)' : 'var(--text-on-forest)',
                      backgroundColor: micListening ? 'var(--accent)' : 'transparent',
                    }}
                    aria-pressed={micListening}
                    onClick={toggleMicrophone}
                  >
                    {micListening ? <Mic size={15} /> : <MicOff size={15} />}
                    <span className="cook-voice-btn-label">{micListening ? 'Listening hands-free' : 'Hands-free mic'}</span>
                    {micListening && <AcousticWaveform active color="var(--accent-ink)" label="Microphone listening" />}
                  </button>

                  <button
                    type="button"
                    className="btn-secondary"
                    style={{
                      borderColor: 'var(--border-on-forest)',
                      color: 'var(--text-on-forest)',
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
                        speechSeqRef.current += 1;
                        stopSpeech();
                        isSpeakingRef.current = false;
                        setIsSpeaking(false);
                        if (pausedForSpeechRef.current) {
                          pausedForSpeechRef.current = false;
                          if (userWantsMicRef.current) {
                            startRecognitionSession({ preserveLog: true });
                          }
                        }
                      }
                    }}
                  >
                    <Volume2 size={15} />
                    <span className="cook-voice-btn-label">{voiceAuto ? 'Auto-read on' : 'Read steps aloud'}</span>
                    {isSpeaking && <AcousticWaveform active color="var(--accent-on-forest)" label="Reading step aloud" />}
                  </button>

                </div>
                <div className="voice-copilot-bar">
                  <div
                    data-voice-log=""
                    style={{ fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)' }}
                  >
                    <span key={voiceLog.seq}>{voiceLog.text}</span>
                  </div>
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
                          fontSize: 'var(--text-caption)',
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
                              speakWithMicCoordination(({ onStart, onEnd }) =>
                                speakRecipeStep(recipe.id, isKit ? 'kit' : 'scratch', stepIdx, currentStep.title, currentStep.instruction, {
                                  preferredVoiceURI: uri || undefined,
                                  onStart,
                                  onEnd,
                                })
                              );
                            }
                          }}
                          style={{
                            background: 'var(--surface-on-forest)',
                            color: 'var(--text-on-forest)',
                            border: '1px solid var(--border-on-forest)',
                            borderRadius: '999px',
                            padding: '0.26rem 0.65rem',
                            fontSize: 'var(--text-caption)',
                            maxWidth: '175px',
                            cursor: 'pointer',
                          }}
                        >
                          <option value="" style={{ color: 'var(--text-primary)', backgroundColor: 'var(--bg-surface)' }}>
                            Best natural voice
                          </option>
                          {voiceOptions.map((v) => (
                            <option key={v.uri} value={v.uri} style={{ color: 'var(--text-primary)', backgroundColor: 'var(--bg-surface)' }}>
                              {v.name} ({v.lang})
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : (
                      <span
                        style={{
                          fontSize: 'var(--text-caption)',
                          color: 'var(--fresh-on-forest)',
                          border: '1px solid var(--fresh-on-forest)',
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
        </div>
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
    </>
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
  const [timerResetNotice, setTimerResetNotice] = useState<{ stepId: string; seq: number } | null>(null);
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
          onClick={() => {
            onResetTimer(stepTimerId);
            setTimerResetNotice((prev) => ({ stepId: stepTimerId, seq: (prev?.seq ?? 0) + 1 }));
          }}
          aria-label="Reset step timer"
        >
          <RotateCcw size={14} />
        </button>
      </div>
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {timerResetNotice?.stepId === stepTimerId && (
          <span key={timerResetNotice.seq}>Step timer reset.</span>
        )}
      </div>
      <div style={{ fontSize: '0.8125rem', color: 'var(--text-on-forest-muted)', marginTop: '0.35rem', textAlign: 'center' }}>
        <Timer size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: '0.25rem' }} />
        {timerCaption}
      </div>
    </div>
  );
}
