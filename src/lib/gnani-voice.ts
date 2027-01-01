/**
 * Native Gnani AI TTS + Voice Cloning client for AI-TeleSuite.
 *
 * Supports two native Gnani models on https://api.vachana.ai (header X-API-Key-ID):
 *  1) Timbre v3.0 (model: "timbre-v3.0") - studio-grade natural human voices
 *     speaking English (en-IN) and 10 Indian languages with consistent gender.
 *  2) Vachana VC v1 (model: "vachana-vc-v1") - Anchit's cloned voice using
 *     speaker_embedding from the ANCHIT_VOICE_CLONE GitHub organization secret.
 */

export interface GnaniSpeakerEmbedding {
  embedding: string;
  shape: number[];
  dtype: string;
}

export interface GnaniTimbreVoice {
  id: string;
  voice: string;
  gender: 'female' | 'male';
  label: string;
}

export const GNANI_TIMBRE_V3_VOICES: readonly GnaniTimbreVoice[] = [
  { id: 'gnani:v3:Sohini', voice: 'Sohini', gender: 'female', label: 'Sohini · Female (Clear & Composed · Gnani Timbre v3)' },
  { id: 'gnani:v3:Priyasharm', voice: 'Priyasharm', gender: 'female', label: 'Priyasharm · Female (Warm & Patient · Gnani Timbre v3)' },
  { id: 'gnani:v3:Sunaina', voice: 'Sunaina', gender: 'female', label: 'Sunaina · Female (Grounded & Natural · Gnani Timbre v3)' },
  { id: 'gnani:v3:Shivani', voice: 'Shivani', gender: 'female', label: 'Shivani · Female (Warm & Conversational · Gnani Timbre v3)' },
  { id: 'gnani:v3:Arko', voice: 'Arko', gender: 'male', label: 'Arko · Male (Authoritative & Natural · Gnani Timbre v3)' },
  { id: 'gnani:v3:Prakash', voice: 'Prakash', gender: 'male', label: 'Prakash · Male (Calm & Reassuring · Gnani Timbre v3)' },
  { id: 'gnani:v3:Mahendra', voice: 'Mahendra', gender: 'male', label: 'Mahendra · Male (Youthful & Energetic · Gnani Timbre v3)' },
  { id: 'gnani:v3:Vikramdasu', voice: 'Vikramdasu', gender: 'male', label: 'Vikramdasu · Male (Sales & Persuasive · Gnani Timbre v3)' },
];

export const GNANI_CLONE_VOICE_ID = 'gnani:anchit-clone';

const TIMBRE_V3_VOICE_SET = new Set(GNANI_TIMBRE_V3_VOICES.map((v) => v.voice));

export interface GnaniVoiceConfig {
  baseUrl: string;
  apiKey: string;
  speakerEmbedding: GnaniSpeakerEmbedding | null;
  referenceAudioUrl: string;
  container: 'wav' | 'mp3' | 'ogg' | 'raw' | 'mulaw';
  mime: string;
  sampleRate: number;
  bitrate: string;
  secretFormat: string;
  timbreReady: boolean;
  ready: boolean;
}

const DEFAULT_BASE_URL = 'https://api.vachana.ai';
const MAX_TEXT_CHARS = 2048;
const ALLOWED_SAMPLE_RATES = new Set([8000, 16000, 22050, 24000, 44100]);

const CONTAINER_MIME: Record<GnaniVoiceConfig['container'], string> = {
  wav: 'audio/wav',
  mp3: 'audio/mpeg',
  ogg: 'audio/ogg',
  raw: 'application/octet-stream',
  mulaw: 'audio/basic',
};

let cachedEmbedding: GnaniSpeakerEmbedding | null = null;
let cachedEmbeddingKey = '';
let inflightEmbedding: Promise<GnaniSpeakerEmbedding | null> | null = null;

function envAny(...names: string[]): string {
  for (const name of names) {
    const value = (process.env[name] || '').trim();
    if (value) return value;
  }
  return '';
}

function isValidEmbedding(obj: unknown): obj is GnaniSpeakerEmbedding {
  if (!obj || typeof obj !== 'object') return false;
  const candidate = obj as Record<string, unknown>;
  return (
    typeof candidate.embedding === 'string' &&
    candidate.embedding.length > 0 &&
    Array.isArray(candidate.shape) &&
    candidate.shape.length > 0 &&
    typeof candidate.dtype === 'string' &&
    candidate.dtype.length > 0
  );
}

export function extractGnaniEmbedding(parsed: unknown): GnaniSpeakerEmbedding | null {
  if (!parsed || typeof parsed !== 'object') return null;
  if (isValidEmbedding(parsed)) {
    return {
      embedding: parsed.embedding,
      shape: parsed.shape,
      dtype: parsed.dtype,
    };
  }
  const record = parsed as Record<string, unknown>;
  const data = record.data && typeof record.data === 'object' ? (record.data as Record<string, unknown>) : null;
  const nested =
    record.speaker_embedding ??
    record.speakerEmbedding ??
    record.voice_clone_embedding ??
    record.voiceCloneEmbedding ??
    data?.voice_clone_embedding ??
    data?.speaker_embedding;

  if (isValidEmbedding(nested)) {
    return {
      embedding: nested.embedding,
      shape: nested.shape,
      dtype: nested.dtype,
    };
  }
  return null;
}

function tryParseJsonOrBase64(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }
  if (/^[A-Za-z0-9+/=_-]{16,}$/.test(trimmed)) {
    try {
      const normalized = trimmed.replace(/-/g, '+').replace(/_/g, '/');
      const decoded = Buffer.from(normalized, 'base64').toString('utf8').trim();
      if (decoded.startsWith('{')) {
        const parsed = JSON.parse(decoded);
        return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
      }
    } catch {
      return null;
    }
  }
  return null;
}

export function resolveGnaniVoiceConfig(): GnaniVoiceConfig {
  const rawSecret = envAny('ANCHIT_VOICE_CLONE');
  const explicitKey = envAny('GNANI_API_KEY', 'GNANI_VACHANA_API_KEY', 'VACHANA_API_KEY');
  const explicitEmbeddingRaw = envAny('GNANI_SPEAKER_EMBEDDING', 'ANCHIT_VOICE_EMBEDDING');

  let apiKey = explicitKey;
  let speakerEmbedding: GnaniSpeakerEmbedding | null = null;
  let referenceAudioUrl = envAny('GNANI_REFERENCE_AUDIO_URL');
  let secretFormat = 'unset';

  if (rawSecret) {
    const parsed = tryParseJsonOrBase64(rawSecret);
    if (parsed) {
      const fromJsonKey = String(
        parsed.api_key ??
        parsed.apiKey ??
        parsed.gnani_api_key ??
        parsed.gnaniApiKey ??
        parsed.x_api_key_id ??
        parsed.key ??
        parsed.token ??
        ''
      ).trim();
      if (fromJsonKey && !apiKey) apiKey = fromJsonKey;
      const emb = extractGnaniEmbedding(parsed);
      if (emb) speakerEmbedding = emb;
      if (typeof parsed.reference_audio_url === 'string' && parsed.reference_audio_url.trim()) {
        referenceAudioUrl = parsed.reference_audio_url.trim();
      }
      secretFormat = fromJsonKey && emb
        ? 'bundle_json'
        : emb
          ? 'embedding_json'
          : fromJsonKey
            ? 'api_key_json'
            : 'json_unknown';
    } else if (!apiKey) {
      apiKey = rawSecret;
      secretFormat = 'api_key_string';
    } else {
      secretFormat = 'opaque_string';
    }
  }

  if (!speakerEmbedding && explicitEmbeddingRaw) {
    const parsedEmb = tryParseJsonOrBase64(explicitEmbeddingRaw);
    const emb = extractGnaniEmbedding(parsedEmb);
    if (emb) speakerEmbedding = emb;
  }

  const rawContainer = (envAny('GNANI_AUDIO_CONTAINER') || 'wav').toLowerCase() as GnaniVoiceConfig['container'];
  const container: GnaniVoiceConfig['container'] = rawContainer in CONTAINER_MIME ? rawContainer : 'wav';
  const requestedRate = Number(envAny('GNANI_SAMPLE_RATE') || '44100');
  const sampleRate = ALLOWED_SAMPLE_RATES.has(requestedRate) ? requestedRate : 44100;
  const bitrate = envAny('GNANI_MP3_BITRATE') || '128k';
  const baseUrl = (envAny('GNANI_API_BASE_URL') || DEFAULT_BASE_URL).replace(/\/$/, '');

  const timbreReady = Boolean(apiKey);
  const hasEmbeddingSource = Boolean(speakerEmbedding || referenceAudioUrl);
  const ready = Boolean(apiKey && hasEmbeddingSource);

  return {
    baseUrl,
    apiKey,
    speakerEmbedding,
    referenceAudioUrl,
    container,
    mime: CONTAINER_MIME[container],
    sampleRate,
    bitrate,
    secretFormat,
    timbreReady,
    ready,
  };
}

export function isGnaniTimbreConfigured(): boolean {
  return resolveGnaniVoiceConfig().timbreReady;
}

export function isGnaniVoiceCloneConfigured(): boolean {
  return resolveGnaniVoiceConfig().ready;
}

export function parseGnaniTimbreVoice(profile: string): string | null {
  if (!profile.startsWith('gnani:v3:')) return null;
  const name = profile.slice('gnani:v3:'.length).trim();
  return TIMBRE_V3_VOICE_SET.has(name) ? name : null;
}

async function getSpeakerEmbedding(cfg: GnaniVoiceConfig): Promise<GnaniSpeakerEmbedding | null> {
  if (cfg.speakerEmbedding) return cfg.speakerEmbedding;
  if (cachedEmbedding && cachedEmbeddingKey === cfg.apiKey) return cachedEmbedding;
  if (inflightEmbedding) return inflightEmbedding;

  inflightEmbedding = (async () => {
    if (!cfg.referenceAudioUrl) return null;
    const refResponse = await fetch(cfg.referenceAudioUrl, {
      method: 'GET',
      signal: AbortSignal.timeout(15000),
    });
    if (!refResponse.ok) return null;
    const audioBuf = await refResponse.arrayBuffer();
    if (!audioBuf.byteLength) return null;

    const ct = refResponse.headers.get('content-type') || 'audio/wav';
    const isMp3 = ct.includes('mpeg') || /\.mp3(\?|$)/i.test(cfg.referenceAudioUrl);
    const form = new FormData();
    form.append(
      'audio_file',
      new Blob([audioBuf], { type: isMp3 ? 'audio/mpeg' : 'audio/wav' }),
      isMp3 ? 'reference.mp3' : 'reference.wav'
    );

    const embResponse = await fetch(`${cfg.baseUrl}/api/v1/tts/voice-clone/embeddings`, {
      method: 'POST',
      headers: { 'X-API-Key-ID': cfg.apiKey },
      body: form,
      signal: AbortSignal.timeout(30000),
    });
    if (!embResponse.ok) return null;
    const json = await embResponse.json().catch(() => null);
    const emb = extractGnaniEmbedding(json);
    if (!emb) return null;
    cachedEmbedding = emb;
    cachedEmbeddingKey = cfg.apiKey;
    return emb;
  })();

  try {
    return await inflightEmbedding;
  } finally {
    inflightEmbedding = null;
  }
}

export async function synthesizeGnaniTimbre(
  text: string,
  voiceName: string,
  language = 'en-IN'
): Promise<{
  audioBytes: Uint8Array;
  contentType: string;
  model: 'timbre-v3.0';
  voice: string;
} | null> {
  const cfg = resolveGnaniVoiceConfig();
  if (!cfg.timbreReady) return null;

  const voice = TIMBRE_V3_VOICE_SET.has(voiceName) ? voiceName : 'Sohini';
  const cleaned = text.replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT_CHARS);
  if (!cleaned) return null;

  const audioConfig: Record<string, string | number> = {
    sample_rate: cfg.container === 'mulaw' ? 8000 : 48000,
    container: cfg.container,
  };
  if (cfg.container === 'wav' || cfg.container === 'raw') {
    audioConfig.encoding = 'linear_pcm';
  } else if (cfg.container === 'mp3') {
    audioConfig.bitrate = cfg.bitrate;
  }

  const response = await fetch(`${cfg.baseUrl}/api/v1/tts/inference`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key-ID': cfg.apiKey,
    },
    body: JSON.stringify({
      text: cleaned,
      voice,
      model: 'timbre-v3.0',
      language: language || 'auto',
      audio_config: audioConfig,
    }),
    signal: AbortSignal.timeout(25000),
  });

  if (!response.ok) return null;
  const audioBytes = new Uint8Array(await response.arrayBuffer());
  if (!audioBytes.byteLength) return null;

  return {
    audioBytes,
    contentType: response.headers.get('content-type') || cfg.mime,
    model: 'timbre-v3.0',
    voice,
  };
}

export async function synthesizeGnaniVoiceClone(text: string): Promise<{
  audioBytes: Uint8Array;
  contentType: string;
  model: 'vachana-vc-v1';
} | null> {
  const cfg = resolveGnaniVoiceConfig();
  if (!cfg.ready) return null;

  const cleaned = text.replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT_CHARS);
  if (!cleaned) return null;

  const speakerEmbedding = await getSpeakerEmbedding(cfg);
  if (!speakerEmbedding) return null;

  const audioConfig: Record<string, string | number> = {
    sample_rate: cfg.container === 'mulaw' ? 8000 : cfg.sampleRate,
    container: cfg.container,
  };
  if (cfg.container === 'wav' || cfg.container === 'raw') {
    audioConfig.encoding = 'linear_pcm';
  } else if (cfg.container === 'mp3') {
    audioConfig.bitrate = cfg.bitrate;
  }

  const response = await fetch(`${cfg.baseUrl}/api/v1/tts/inference`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key-ID': cfg.apiKey,
    },
    body: JSON.stringify({
      text: cleaned,
      model: 'vachana-vc-v1',
      audio_config: audioConfig,
      speaker_embedding: speakerEmbedding,
    }),
    signal: AbortSignal.timeout(25000),
  });

  if (!response.ok) return null;
  const audioBytes = new Uint8Array(await response.arrayBuffer());
  if (!audioBytes.byteLength) return null;

  return {
    audioBytes,
    contentType: response.headers.get('content-type') || cfg.mime,
    model: 'vachana-vc-v1',
  };
}

export function resetGnaniVoiceCache(): void {
  cachedEmbedding = null;
  cachedEmbeddingKey = '';
  inflightEmbedding = null;
}
