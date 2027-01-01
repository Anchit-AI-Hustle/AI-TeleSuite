'use client';

import { localSpeechUrl } from './local-speech.ts';
import { getVoiceLocale, resolveBrowserVoice } from './voice-profile.ts';

export type SynthesisOrSpeakResult =
  | { mode: 'audio'; audioDataUri: string }
  | { mode: 'device' };

let activeCancel: (() => void) | null = null;
let activeUtterance: SpeechSynthesisUtterance | null = null;
let speechGeneration = 0;

// Cache provider availability so unavailable engines do not create a failing
// network roundtrip on every voice turn.
type TtsAvailability = {
  googleCloud: boolean;
  gnaniTimbre: boolean;
  gnaniVoiceClone: boolean;
  maya2Native: boolean;
  maya2NativeLocal: boolean;
  checkedAt: number;
};
let ttsAvailability: TtsAvailability | null = null;
const CLOUD_TTS_CACHE_TTL_MS = 5 * 60 * 1000;

export function resetCloudTtsCache(): void {
  ttsAvailability = null;
}

export async function getTtsAvailability(): Promise<{ googleCloud: boolean; gnaniTimbre: boolean; gnaniVoiceClone: boolean; maya2Native: boolean; maya2NativeLocal: boolean }> {
  const now = Date.now();
  if (ttsAvailability && now - ttsAvailability.checkedAt < CLOUD_TTS_CACHE_TTL_MS) {
    return {
      googleCloud: ttsAvailability.googleCloud,
      gnaniTimbre: ttsAvailability.gnaniTimbre,
      gnaniVoiceClone: ttsAvailability.gnaniVoiceClone,
      maya2Native: ttsAvailability.maya2Native,
      maya2NativeLocal: ttsAvailability.maya2NativeLocal,
    };
  }

  const local = localSpeechUrl();
  const [serverResult, localResult] = await Promise.allSettled([
    fetch('/api/tts', { method: 'GET', cache: 'no-store', signal: AbortSignal.timeout(5000) }),
    !local ? Promise.reject(new Error('no local speech model')) : fetch(`${local}/health`, { method: 'GET', cache: 'no-store', signal: AbortSignal.timeout(2000) }),
  ]);

  let googleCloud = false;
  let gnaniTimbre = false;
  let gnaniVoiceClone = false;
  let maya2NativeRemote = false;
  let maya2NativeLocal = false;

  if (serverResult.status === 'fulfilled' && serverResult.value.ok) {
    const data = (await serverResult.value.json().catch(() => null)) as {
      configured?: boolean;
      gnaniTimbreConfigured?: boolean;
      gnaniVoiceCloneConfigured?: boolean;
      maya2NativeConfigured?: boolean;
    } | null;
    googleCloud = Boolean(data?.configured);
    gnaniTimbre = Boolean(data?.gnaniTimbreConfigured);
    gnaniVoiceClone = Boolean(data?.gnaniVoiceCloneConfigured);
    maya2NativeRemote = Boolean(data?.maya2NativeConfigured);
  }

  if (localResult.status === 'fulfilled' && localResult.value.ok) {
    const localData = (await localResult.value.json().catch(() => null)) as {
      ok?: boolean;
      model?: string;
      runtime?: string;
    } | null;
    maya2NativeLocal = localData?.ok === true && localData.runtime === 'mlx-apple-silicon' && Boolean(localData.model && (localData.model === 'maya-research/maya2-native' || localData.model === 'theoracleguy/maya2-native-mlx-8bit'));
  }

  ttsAvailability = {
    googleCloud,
    gnaniTimbre,
    gnaniVoiceClone,
    maya2Native: maya2NativeLocal || maya2NativeRemote,
    maya2NativeLocal,
    checkedAt: now,
  };
  return {
    googleCloud: ttsAvailability.googleCloud,
    gnaniTimbre: ttsAvailability.gnaniTimbre,
    gnaniVoiceClone: ttsAvailability.gnaniVoiceClone,
    maya2Native: ttsAvailability.maya2Native,
    maya2NativeLocal: ttsAvailability.maya2NativeLocal,
  };
}

export async function isCloudTtsAvailable(): Promise<boolean> {
  return (await getTtsAvailability()).googleCloud;
}

export function splitSpeechChunks(text: string, maxLen = 180): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxLen) return [cleaned];

  const sentences = cleaned.match(/[^.!?\u0964\u0965\u3002\uff01\uff1f\n]+(?:[.!?\u0964\u0965\u3002\uff01\uff1f\n]+|$)/g) || [cleaned];
  const chunks: string[] = [];
  let current = '';

  const pushLongPart = (part: string) => {
    const words = part.trim().split(' ');
    let line = '';
    for (const word of words) {
      if (!line) {
        line = word;
      } else if (line.length + 1 + word.length <= maxLen) {
        line += ' ' + word;
      } else {
        chunks.push(line);
        line = word;
      }
    }
    if (line) chunks.push(line);
  };

  for (const rawSentence of sentences) {
    const sentence = rawSentence.trim();
    if (!sentence) continue;
    if (sentence.length > maxLen) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      pushLongPart(sentence);
      continue;
    }
    if (!current) {
      current = sentence;
    } else if (current.length + 1 + sentence.length <= maxLen) {
      current += ' ' + sentence;
    } else {
      chunks.push(current);
      current = sentence;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export async function ensureVoicesLoaded(
  synth: SpeechSynthesis,
  timeoutMs = 1200
): Promise<SpeechSynthesisVoice[]> {
  const immediate = synth.getVoices();
  if (immediate.length > 0) return immediate;

  return new Promise<SpeechSynthesisVoice[]>((resolve) => {
    let settled = false;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let timeoutTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (pollTimer) clearInterval(pollTimer);
      if (timeoutTimer) clearTimeout(timeoutTimer);
      if (typeof synth.removeEventListener === 'function') {
        synth.removeEventListener('voiceschanged', onVoicesChanged);
      }
    };

    const finish = (voices: SpeechSynthesisVoice[]) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(voices);
    };

    const onVoicesChanged = () => {
      const loaded = synth.getVoices();
      if (loaded.length > 0) finish(loaded);
    };

    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', onVoicesChanged);
    }

    pollTimer = setInterval(() => {
      const loaded = synth.getVoices();
      if (loaded.length > 0) finish(loaded);
    }, 60);

    timeoutTimer = setTimeout(() => {
      finish(synth.getVoices());
    }, timeoutMs);
  });
}

/**
 * Call synchronously inside a click/tap handler before async work so
 * browsers begin loading device voices and register user activation.
 */
export function warmUpDeviceSpeech(): void {
  if (typeof window === 'undefined' || !window.speechSynthesis) return;
  try {
    const synth = window.speechSynthesis;
    synth.getVoices();
    if (synth.paused) {
      synth.resume();
    }
    // Speak a silent prime utterance synchronously inside the click handler
    // so Chromium/Safari preserves user activation across async LLM calls.
    if (!synth.speaking && !synth.pending && typeof SpeechSynthesisUtterance !== 'undefined') {
      const prime = new SpeechSynthesisUtterance(' ');
      prime.volume = 0;
      prime.rate = 10;
      synth.speak(prime);
    }
  } catch {
    // Ignore browser warmup failures
  }
}

export function cancelDeviceSpeech(): void {
  speechGeneration += 1;
  const cancel = activeCancel;
  activeCancel = null;
  activeUtterance = null;
  cancel?.();
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    try {
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // Ignore cancel errors
    }
  }
}

function speakChunk(
  synth: SpeechSynthesis,
  chunk: string,
  lang: string,
  voice: SpeechSynthesisVoice | null,
  generation: number
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (generation !== speechGeneration) {
      reject(new DOMException('Speech cancelled', 'AbortError'));
      return;
    }

    const utterance = new SpeechSynthesisUtterance(chunk);
    utterance.lang = voice?.lang || lang;
    utterance.rate = 0.92;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;
    if (voice) {
      utterance.voice = voice;
    }

    activeUtterance = utterance;
    let done = false;
    let started = false;
    let startWatchdog: ReturnType<typeof setTimeout> | null = null;
    let startHardTimeout: ReturnType<typeof setTimeout> | null = null;
    let maxDurationTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (startWatchdog) clearTimeout(startWatchdog);
      if (startHardTimeout) clearTimeout(startHardTimeout);
      if (maxDurationTimer) clearTimeout(maxDurationTimer);
      if (activeCancel === cancel) activeCancel = null;
      if (activeUtterance === utterance) activeUtterance = null;
      utterance.onstart = null;
      utterance.onend = null;
      utterance.onerror = null;
    };

    const finish = (error?: Error) => {
      if (done) return;
      done = true;
      cleanup();
      if (error) reject(error);
      else resolve();
    };

    const cancel = () => finish(new DOMException('Speech cancelled', 'AbortError'));
    activeCancel = cancel;

    utterance.onstart = () => {
      started = true;
      if (startWatchdog) clearTimeout(startWatchdog);
      if (startHardTimeout) clearTimeout(startHardTimeout);
    };

    utterance.onend = () => finish();

    utterance.onerror = (event) => {
      const code = event?.error || 'unknown';
      if (code === 'canceled' || code === 'interrupted') {
        finish(new DOMException('Speech cancelled', 'AbortError'));
        return;
      }
      finish(new Error(`Device speech failed: ${code}`));
    };

    // Guard against Chromium/Safari silent swallow or blocked speech
    startWatchdog = setTimeout(() => {
      if (done || started || synth.speaking) return;
      try {
        synth.resume();
      } catch {
        // Ignore resume errors
      }
    }, 1500);

    startHardTimeout = setTimeout(() => {
      if (done || started || synth.speaking) return;
      try {
        synth.cancel();
      } catch {
        // Ignore
      }
      finish(new Error('Device speech did not start. Check browser sound/permissions or enable Cloud TTS.'));
    }, 4500);

    maxDurationTimer = setTimeout(() => {
      try {
        synth.cancel();
      } catch {
        // Ignore
      }
      finish(new Error('Device speech timed out'));
    }, Math.max(12000, Math.min(45000, chunk.length * 160)));

    try {
      if (synth.paused) {
        synth.resume();
      }
      synth.speak(utterance);
    } catch (err) {
      finish(err instanceof Error ? err : new Error('Device speech failed'));
    }
  });
}

export async function speakOnDevice(text: string, profile: string): Promise<void> {
  if (typeof window === 'undefined' || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') {
    throw new Error('Device speech is unavailable in this browser.');
  }
  if (!text.trim()) return;

  const synth = window.speechSynthesis;
  const hadActiveSpeech = synth.speaking || synth.pending;

  cancelDeviceSpeech();
  const generation = speechGeneration;

  // Yield a brief tick after cancel() to avoid Chromium's cancel+speak same-tick swallow bug
  if (hadActiveSpeech) {
    await new Promise((r) => setTimeout(r, 60));
    if (generation !== speechGeneration) {
      throw new DOMException('Speech cancelled', 'AbortError');
    }
  }

  const voices = await ensureVoicesLoaded(synth);
  if (generation !== speechGeneration) {
    throw new DOMException('Speech cancelled', 'AbortError');
  }

  const voice = resolveBrowserVoice(voices, profile);
  const lang = voice?.lang || getVoiceLocale(profile);
  const chunks = splitSpeechChunks(text);

  for (const chunk of chunks) {
    if (generation !== speechGeneration) {
      throw new DOMException('Speech cancelled', 'AbortError');
    }
    await speakChunk(synth, chunk, lang, voice ?? null, generation);
  }
}

export function isDeviceVoiceProfile(profile: string): boolean {
  return profile.startsWith('browser:') || profile.startsWith('locale:');
}

export async function synthesizeOrSpeak(
  request: { text: string; voice: string; preferRecordableAudio?: boolean },
  synthesize: (r: { text: string; voice: string; languageCode?: string }) => Promise<{ audioDataUri: string }>
): Promise<SynthesisOrSpeakResult> {
  const isDeviceProfile = isDeviceVoiceProfile(request.voice);
  // A browser/locale voice ID is an explicit user choice. Never silently replace
  // it with a generic server voice just because the server fallback responds.
  // Device speech is marked as microphone-only in the call recorder.
  if (isDeviceProfile) {
    await speakOnDevice(request.text, request.voice);
    return { mode: 'device' };
  }

  const generationAtRequest = speechGeneration;
  try {
    const result = await synthesize({
      text: request.text,
      voice: request.voice,
      languageCode: getVoiceLocale(request.voice),
    });
    if (generationAtRequest !== speechGeneration) throw new DOMException('Speech cancelled', 'AbortError');
    return { mode: 'audio', audioDataUri: result.audioDataUri };
  } catch (error) {
    if (generationAtRequest !== speechGeneration || (error instanceof Error && /abort|cancel/i.test(error.message))) {
      throw new DOMException('Speech cancelled', 'AbortError');
    }
    if (isDeviceProfile) {
      await speakOnDevice(request.text, request.voice);
      return { mode: 'device' };
    }
    throw new Error('The selected cloud voice is unavailable. Choose a browser voice or try again.');
  }
}
