import { useCallback, useEffect } from 'react';
import { Platform } from 'react-native';
import * as Speech from 'expo-speech';
import {
  normalizeForSpeech,
  pickBestWebVoice,
  speakPronunciation,
  speakRecipeStep,
  stopSpeech,
  type SpeakOptions,
} from '@va-dunu/core';

export interface MobileSpeakOptions {
  rate?: number;
  pitch?: number;
  pronunciationHint?: string;
  clipId?: string;
  isShortPhrase?: boolean;
  interrupt?: boolean;
  onEnd?: () => void;
}

export interface MobileSpeakStepOptions {
  rate?: number;
  pitch?: number;
  onEnd?: () => void;
}

let cachedNativeVoice: string | undefined;
let voiceLookupDone = false;
let voiceLookupPromise: Promise<string | undefined> | null = null;

function safeStopNativeSpeech(): void {
  try {
    void Promise.resolve(Speech.stop()).catch(() => {});
  } catch {
    // Ignore native speech stop errors
  }
}

function resolveBestNativeVoice(): Promise<string | undefined> {
  if (voiceLookupDone) {
    return Promise.resolve(cachedNativeVoice);
  }
  if (voiceLookupPromise) {
    return voiceLookupPromise;
  }
  voiceLookupPromise = Promise.resolve()
    .then(() => Speech.getAvailableVoicesAsync())
    .then((voices) => {
      const rankedInput = voices.map((v) => ({
        name: `${v.name || ''} ${v.quality === Speech.VoiceQuality?.Enhanced ? 'Enhanced' : ''}`.trim(),
        lang: v.language || 'en-US',
        voiceURI: v.identifier,
      }));
      const chosen = pickBestWebVoice(rankedInput);
      cachedNativeVoice = chosen?.voiceURI;
      voiceLookupDone = true;
      return cachedNativeVoice;
    })
    .catch(() => {
      voiceLookupPromise = null;
      return undefined;
    });
  return voiceLookupPromise;
}

export function resetMobileSpeechVoiceCache(): void {
  cachedNativeVoice = undefined;
  voiceLookupDone = false;
  voiceLookupPromise = null;
}

export function useMobileSpeech() {
  useEffect(() => {
    if (Platform.OS === 'web') return;
    void resolveBestNativeVoice();
  }, []);

  const stop = useCallback(() => {
    stopSpeech();
    safeStopNativeSpeech();
  }, []);

  useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  const speak = useCallback((text: string, options: MobileSpeakOptions = {}) => {
    if (Platform.OS === 'web') {
      const webOptions: SpeakOptions = {};
      if (options.clipId !== undefined) webOptions.clipId = options.clipId;
      if (options.pronunciationHint !== undefined) webOptions.pronunciationHint = options.pronunciationHint;
      if (options.isShortPhrase !== undefined) webOptions.isShortPhrase = options.isShortPhrase;
      if (options.onEnd !== undefined) webOptions.onEnd = options.onEnd;
      if (Object.keys(webOptions).length > 0) {
        speakPronunciation(text, webOptions);
      } else {
        speakPronunciation(text);
      }
      return;
    }

    if (options.interrupt ?? true) {
      safeStopNativeSpeech();
    }

    const speechOptions: Speech.SpeechOptions = {
      voice: cachedNativeVoice,
    };
    if (options.rate !== undefined) speechOptions.rate = options.rate;
    if (options.pitch !== undefined) speechOptions.pitch = options.pitch;
    if (options.onEnd) {
      speechOptions.onDone = options.onEnd;
      speechOptions.onStopped = options.onEnd;
      speechOptions.onError = options.onEnd;
    }

    Speech.speak(normalizeForSpeech(text, options.pronunciationHint), speechOptions);
  }, []);

  const speakStep = useCallback(
    (
      recipeId: string,
      mode: 'scratch' | 'kit',
      stepIndex: number,
      stepTitle: string,
      stepInstruction: string,
      options: MobileSpeakStepOptions = {}
    ) => {
      if (Platform.OS === 'web') {
        if (options.onEnd) {
          speakRecipeStep(recipeId, mode, stepIndex, stepTitle, stepInstruction, {
            onEnd: options.onEnd,
          });
        } else {
          speakRecipeStep(recipeId, mode, stepIndex, stepTitle, stepInstruction);
        }
        return;
      }

      safeStopNativeSpeech();
      const spoken = normalizeForSpeech(`Step ${stepIndex + 1}. ${stepTitle}. ${stepInstruction}`);
      const speechOptions: Speech.SpeechOptions = {
        rate: options.rate ?? 0.98,
        pitch: options.pitch ?? 1.0,
        voice: cachedNativeVoice,
      };
      if (options.onEnd) {
        speechOptions.onDone = options.onEnd;
        speechOptions.onStopped = options.onEnd;
        speechOptions.onError = options.onEnd;
      }

      Speech.speak(spoken, speechOptions);
    },
    []
  );

  return { speak, speakStep, stop };
}
