/**
 * Zero-dependency Gemini 3.8 Flash TTS / Flash-Lite TTS client.
 * Supports:
 *  - Prebuilt studio voices (Aoede, Kore, Sulafat, Vindemiatrix, etc.)
 *  - Custom Voice Design IDs (GEMINI_VOICE_ID) created via /v1beta/voices
 *  - Voice Replication (30s authorized speaker audio)
 *  - Automatic 24 kHz LINEAR16 PCM -> standard RIFF/WAV wrapping
 */

export const DEFAULT_TTS_MODEL = 'gemini-3.8-flash-tts';
export const DEFAULT_LIVE_TTS_MODEL = 'gemini-3.8-flash-lite-tts';
export const DEFAULT_VOICE_NAME = 'Aoede';
export const DEFAULT_TTS_TIMEOUT_MS = 30_000;

export const VA_DUNU_VOICE_DESIGN_PROMPT =
  'Warm, grounded Ghanaian woman in her late 30s from Accra speaking clear, natural Ghanaian-influenced English. Unhurried, encouraging, confident home-cook warmth—like a trusted auntie or chef friend standing beside you at the stove. Crisp pronunciation of West African culinary terms, soft natural pauses, never robotic or overly theatrical.';

export const VA_DUNU_VOICE_DESIGN_SAMPLE =
  'Va du nu — come and eat. Take your time with the tomato stew base until the oil rises cleanly to the edge of the pot, then fold in your seasoned rice for smoky Party Jollof.';

/**
 * Wraps raw 16-bit little-endian mono PCM bytes into a playable RIFF/WAV buffer.
 */
export function pcmToWavBuffer(pcmBytes, sampleRate = 24000, numChannels = 1, bitsPerSample = 16) {
  const pcm = Buffer.isBuffer(pcmBytes) ? pcmBytes : Buffer.from(pcmBytes);
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);

  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16); // PCM subchunk size
  header.writeUInt16LE(1, 20); // AudioFormat 1 = PCM
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(pcm.length, 40);

  return Buffer.concat([header, pcm]);
}

function extractSampleRate(mimeType = '') {
  const match = String(mimeType).match(/rate=(\d+)/i);
  return match ? Number(match[1]) : 24000;
}

/**
 * Synthesizes expressive speech via Gemini 3.8 Flash TTS / Flash-Lite TTS.
 * Separates literal transcript text from turn-level delivery style (`speechMetadata.style`)
 * so stage directions are never spoken aloud.
 * Returns { audioBuffer: Buffer, contentType: string, model: string }.
 */
export async function synthesizeGeminiSpeech({
  apiKey,
  text,
  style = 'warm, calm, encouraging home-cook guidance beside the stove',
  model = DEFAULT_TTS_MODEL,
  voiceName = DEFAULT_VOICE_NAME,
  voiceId = '',
  timeoutMs = DEFAULT_TTS_TIMEOUT_MS,
  fetchImpl = fetch,
}) {
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is required for Gemini 3.8 TTS.');
  }

  const trimmedText = String(text || '').trim();
  if (!trimmedText) {
    throw new Error('Text to synthesize cannot be empty.');
  }

  const effectiveTimeoutMs =
    Number.isFinite(timeoutMs) && timeoutMs > 0 ? Math.floor(timeoutMs) : DEFAULT_TTS_TIMEOUT_MS;

  const part = style
    ? { text: trimmedText, speechMetadata: { style } }
    : { text: trimmedText };
  const voiceRef = voiceId || voiceName || DEFAULT_VOICE_NAME;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const res = await fetchImpl(endpoint, {
    method: 'POST',
    signal: AbortSignal.timeout(effectiveTimeoutMs),
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      contents: [{ parts: [part] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            voice: voiceRef,
          },
        },
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini TTS request failed (${res.status}): ${errText.slice(0, 650)}`);
  }

  const json = await res.json();
  const parts = json?.candidates?.[0]?.content?.parts || [];
  const audioPart = parts.find((p) => p?.inlineData?.data);
  if (!audioPart?.inlineData?.data) {
    throw new Error('Gemini TTS response did not include inline audio data.');
  }

  const rawBuf = Buffer.from(audioPart.inlineData.data, 'base64');
  const mimeType = String(audioPart.inlineData.mimeType || 'audio/wav');
  const isAlreadyWav = rawBuf.length >= 12 && rawBuf.subarray(0, 4).toString('ascii') === 'RIFF';

  if (isAlreadyWav) {
    return { audioBuffer: rawBuf, contentType: 'audio/wav', model };
  }

  // If Gemini returned headerless PCM (audio/L16 or audio/pcm), wrap in a standard WAV container
  if (/pcm|l16/i.test(mimeType)) {
    const wavBuffer = pcmToWavBuffer(rawBuf, extractSampleRate(mimeType));
    return { audioBuffer: wavBuffer, contentType: 'audio/wav', model };
  }

  return { audioBuffer: rawBuf, contentType: mimeType, model };
}

/**
 * Creates a reusable custom Va Dunu brand voice via Gemini 3.8 Voice Design (POST /v1beta/voices).
 */
export async function designGeminiVoice({
  apiKey,
  prompt = VA_DUNU_VOICE_DESIGN_PROMPT,
  displayName = 'Va Dunu Accra Chef',
  gender = 'female',
  baseVoice = '',
  fetchImpl = fetch,
}) {
  if (!apiKey) throw new Error('GEMINI_API_KEY is required for Voice Design.');

  const promptedPayload = baseVoice
    ? { base_voice: baseVoice, input: prompt }
    : { input: prompt };

  const endpoint = 'https://generativelanguage.googleapis.com/v1beta/voices';
  const res = await fetchImpl(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      store: true,
      voice: {
        type: 'prompted',
        display_name: displayName,
        gender,
        prompted: promptedPayload,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini Voice Design failed (${res.status}): ${errText.slice(0, 300)}`);
  }

  const json = await res.json();
  const voiceId = json?.id || json?.name || json?.voice?.id || '';
  const sampleBase64 = json?.sample_audio?.data || json?.sampleAudio?.data || '';
  const sampleMime = String(json?.sample_audio?.mime_type || json?.sampleAudio?.mimeType || 'audio/wav');
  let sampleAudioBuffer = sampleBase64 ? Buffer.from(sampleBase64, 'base64') : null;
  if (
    sampleAudioBuffer &&
    sampleAudioBuffer.subarray(0, 4).toString('ascii') !== 'RIFF' &&
    /pcm|l16/i.test(sampleMime)
  ) {
    sampleAudioBuffer = pcmToWavBuffer(sampleAudioBuffer, extractSampleRate(sampleMime));
  }
  return { voiceId, sampleAudioBuffer, raw: json };
}
