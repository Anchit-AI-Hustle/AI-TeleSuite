'use client';

export interface SpeechVoiceLike {
  name: string;
  lang: string;
  localService: boolean;
  default?: boolean;
}

export type SynthesisOrSpeakResult =
  | { mode: 'audio'; audioDataUri: string }
  | { mode: 'device' };

let activeCancel: (() => void) | null = null;
let activeUtterance: SpeechSynthesisUtterance | null = null;
let speechGeneration = 0;

// Memoized cloud TTS availability so calls don't waste a 503 roundtrip on every turn
let cloudTtsAvailability: { available: boolean; checkedAt: number } | null = null;
const CLOUD_TTS_CACHE_TTL_MS = 5 * 60 * 1000;

export function resetCloudTtsCache(): void {
  cloudTtsAvailability = null;
}

export async function isCloudTtsAvailable(): Promise<boolean> {
  const now = Date.now();
  if (cloudTtsAvailability && now - cloudTtsAvailability.checkedAt < CLOUD_TTS_CACHE_TTL_MS) {
    return cloudTtsAvailability.available;
  }
  try {
    const res = await fetch('/api/tts', { method: 'GET', cache: 'no-store' });
    if (!res.ok) {
      cloudTtsAvailability = { available: false, checkedAt: now };
      return false;
    }
    const data = (await res.json().catch(() => null)) as { configured?: boolean } | null;
    const configured = Boolean(data?.configured);
    cloudTtsAvailability = { available: configured, checkedAt: now };
    return configured;
  } catch {
    cloudTtsAvailability = { available: false, checkedAt: now };
    return false;
  }
}

export function parseLocaleFromProfile(profile: string): string {
  const normalized = (profile || '').replace(/_/g, '-');
  const match = normalized.match(/^[a-z]{2}-[A-Z]{2}/i);
  if (!match) return 'en-IN';
  const [lang, region] = match[0].split('-');
  return `${lang.toLowerCase()}-${region.toUpperCase()}`;
}

function inferGenderHint(profile: string): 'female' | 'male' | null {
  const upper = (profile || '').toUpperCase();
  if (/-WAVENET-[ADF]$/.test(upper) || /NEERJA|SONIA|ARIA|FEMALE/.test(upper)) return 'female';
  if (/-WAVENET-[BC]$/.test(upper) || /PRABHAT|MADHUR|MALE/.test(upper)) return 'male';
  return null;
}

export function selectCompatibleVoice<T extends SpeechVoiceLike>(
  voices: readonly T[],
  profile: string
): T | null {
  if (!voices || voices.length === 0) return null;

  const targetLocale = parseLocaleFromProfile(profile).toLowerCase();
  const targetLang = targetLocale.slice(0, 2);
  const genderHint = inferGenderHint(profile);

  const femaleHints = /\b(female|samantha|veena|lekha|neerja|heera|kalpana|swara|aria|sonia|zira|victoria|karen|tessa|fiona|moira|kathy|alice|google uk english female)\b/i;
  const maleHints = /\b(male|rishi|prabhat|madhur|daniel|alex|david|mark|aaron|oliver|fred|google uk english male)\b/i;

  let bestVoice: T | null = null;
  let bestScore = -1;

  for (const voice of voices) {
    const voiceLang = (voice.lang || '').replace(/_/g, '-').toLowerCase();
    const voiceBase = voiceLang.slice(0, 2);
    let score = 0;

    if (voiceLang === targetLocale) {
      score += 120;
    } else if (voiceBase === targetLang) {
      if (targetLocale === 'en-in') {
        if (voiceLang === 'en-gb') score += 75;
        else if (voiceLang === 'en-au') score += 70;
        else if (voiceLang === 'en-us') score += 65;
        else score += 55;
      } else {
        score += 75;
      }
    } else if (targetLang === 'hi' && voiceLang === 'en-in') {
      // Indian English voices handle Romanized Hindi/Hinglish much better than failing silently
      score += 35;
    } else if (voiceLang.startsWith('en')) {
      score += 15;
    } else {
      score += 5;
    }

    if (voice.localService) score += 15;
    if (voice.default) score += 6;
    if (/natural|enhanced|premium|siri/i.test(voice.name)) score += 4;

    if (genderHint === 'female' && femaleHints.test(voice.name)) score += 10;
    if (genderHint === 'male' && maleHints.test(voice.name)) score += 10;

    if (score > bestScore) {
      bestScore = score;
      bestVoice = voice;
    }
  }

  return bestVoice;
}

export function splitSpeechChunks(text: string, maxLen = 180): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxLen) return [cleaned];

  const sentences = cleaned.match(/[^.!?\n]+(?:[.!?\n]+|$)/g) || [cleaned];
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
    utterance.rate = 0.98;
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

  const lang = parseLocaleFromProfile(profile);
  const voices = await ensureVoicesLoaded(synth);
  if (generation !== speechGeneration) {
    throw new DOMException('Speech cancelled', 'AbortError');
  }

  const voice = selectCompatibleVoice(voices, profile);
  const chunks = splitSpeechChunks(text);

  for (const chunk of chunks) {
    if (generation !== speechGeneration) {
      throw new DOMException('Speech cancelled', 'AbortError');
    }
    await speakChunk(synth, chunk, lang, voice, generation);
  }
}

export async function synthesizeOrSpeak(
  request: { text: string; voice: string },
  synthesize: (r: { text: string; voice: string }) => Promise<{ audioDataUri: string }>
): Promise<SynthesisOrSpeakResult> {
  const generationAtRequest = speechGeneration;
  const cloudEnabled = await isCloudTtsAvailable();
  if (generationAtRequest !== speechGeneration) throw new DOMException('Speech cancelled','AbortError');
  if (cloudEnabled) {
    try {
      const result = await synthesize(request);
      if (generationAtRequest !== speechGeneration) throw new DOMException('Speech cancelled','AbortError');
      return { mode: 'audio', audioDataUri: result.audioDataUri };
    } catch (e) {
      if (e instanceof Error && (e.name === 'AbortError' || /cancel/i.test(e.message))) {
        throw e;
      }
      // If cloud TTS is unconfigured/503, avoid hitting /api/tts on subsequent turns
      if (e instanceof Error && /not configured|503/i.test(e.message)) {
        cloudTtsAvailability = { available: false, checkedAt: Date.now() };
      }
    }
  }

  if (generationAtRequest !== speechGeneration) throw new DOMException('Speech cancelled','AbortError');
  await speakOnDevice(request.text, request.voice);
  return { mode: 'device' };
}
