/**
 * Lightweight shared configuration state for the Va Dunu Voice Engine.
 * Kept separate from voiceEngine.ts so startup shell and API health checks
 * can configure endpoints without bundling speech playback and phonetic tables
 * into the initial web entry chunk.
 */

const DEFAULT_LIVE_TTS_TIMEOUT_MS = 8000;
const DEFAULT_MAX_LIVE_BLOB_CACHE = 24;

export type VoiceAuthTokenProvider = () => string | null | undefined | Promise<string | null | undefined>;

export interface VoiceEngineConfigOptions {
  audioBaseUrl?: string;
  apiBaseUrl?: string;
  liveTtsEnabled?: boolean;
  liveTtsTimeoutMs?: number;
  maxLiveBlobCacheSize?: number;
  liveTtsAuthRequired?: boolean;
  authToken?: string | null;
  getAuthToken?: VoiceAuthTokenProvider | null;
  preferredVoiceURI?: string;
}

export interface VoiceEngineConfigState {
  audioBaseUrl: string;
  apiBaseUrl: string;
  liveTtsEnabled: boolean;
  liveTtsTimeoutMs: number;
  maxLiveBlobCacheSize: number;
  liveTtsAuthRequired: boolean;
  authTokenProvider: VoiceAuthTokenProvider | null;
  preferredVoiceURI: string | undefined;
}

const state: VoiceEngineConfigState = {
  audioBaseUrl: './audio',
  apiBaseUrl: '/api',
  liveTtsEnabled: false,
  liveTtsTimeoutMs: DEFAULT_LIVE_TTS_TIMEOUT_MS,
  maxLiveBlobCacheSize: DEFAULT_MAX_LIVE_BLOB_CACHE,
  liveTtsAuthRequired: true,
  authTokenProvider: null,
  preferredVoiceURI: undefined,
};

let trimLiveBlobCache: (() => void) | null = null;

export function registerLiveBlobCacheTrimmer(trimmer: () => void): void {
  trimLiveBlobCache = trimmer;
}

export function getVoiceEngineConfig(): Readonly<VoiceEngineConfigState> {
  return state;
}

export function setVoicePreferredURI(uri: string | undefined): void {
  state.preferredVoiceURI = uri;
}

export function configureVoiceEngine(options: VoiceEngineConfigOptions): void {
  if (options.audioBaseUrl !== undefined) {
    state.audioBaseUrl = options.audioBaseUrl.replace(/\/$/, '');
  }
  if (options.apiBaseUrl !== undefined) {
    state.apiBaseUrl = options.apiBaseUrl.replace(/\/$/, '');
  }
  if (options.liveTtsEnabled !== undefined) {
    state.liveTtsEnabled = options.liveTtsEnabled;
  }
  if (options.liveTtsTimeoutMs !== undefined && options.liveTtsTimeoutMs > 0) {
    state.liveTtsTimeoutMs = options.liveTtsTimeoutMs;
  }
  if (options.maxLiveBlobCacheSize !== undefined && options.maxLiveBlobCacheSize >= 1) {
    state.maxLiveBlobCacheSize = Math.floor(options.maxLiveBlobCacheSize);
    trimLiveBlobCache?.();
  }
  if (options.liveTtsAuthRequired !== undefined) {
    state.liveTtsAuthRequired = options.liveTtsAuthRequired;
  }
  if (options.authToken !== undefined) {
    const trimmed = options.authToken ? options.authToken.trim() : '';
    state.authTokenProvider = trimmed ? () => trimmed : null;
  }
  if (options.getAuthToken !== undefined) {
    state.authTokenProvider = options.getAuthToken ?? null;
  }
  if (options.preferredVoiceURI !== undefined) {
    state.preferredVoiceURI = options.preferredVoiceURI || undefined;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        if (state.preferredVoiceURI) {
          window.localStorage.setItem('va_dunu_preferred_voice', state.preferredVoiceURI);
        } else {
          window.localStorage.removeItem('va_dunu_preferred_voice');
        }
      }
    } catch {
      // Ignore storage access restrictions
    }
  }
}
