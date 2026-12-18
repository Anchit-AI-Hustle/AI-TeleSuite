import { NextRequest } from 'next/server';
import { SESSION_COOKIE, sessionSecret, verifySessionToken } from '@/lib/auth/session';
import { rateLimiter, RATE_LIMITS } from '@/lib/rate-limiter';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const fail = (message: string, status: number) =>
  new Response('TTS_ERROR: ' + message, {
    status,
    headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain' },
  });

const GOOGLE_CLOUD_VOICE_RE = /^[a-z]{2,3}-[A-Z]{2}-(?:Wavenet|Neural2|Standard|Chirp3-HD|Polyglot)-[A-Za-z0-9-]+$/;
const BCP47_RE = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/i;
const MAYA2_LANGUAGES = new Set(['as', 'bn', 'en', 'gu', 'hi', 'kn', 'ml', 'mr', 'or', 'pa', 'ta', 'te']);

function getMaya2Endpoint(): URL | null {
  if (process.env.MAYA_TTS_ENABLED !== 'true' || !process.env.MAYA_TTS_API_KEY || !process.env.MAYA_TTS_API_URL) return null;
  try {
    const endpoint = new URL(process.env.MAYA_TTS_API_URL);
    if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || (endpoint.port && endpoint.port !== '443')) return null;
    return endpoint;
  } catch {
    return null;
  }
}

async function checkMaya2Health(): Promise<boolean> {
  const endpoint = getMaya2Endpoint();
  if (!endpoint) return false;
  try {
    const healthPath = endpoint.pathname.replace(/\/v1\/audio\/speech\/?$/, '/health') || '/health';
    const healthUrl = new URL(healthPath, endpoint.origin);
    const response = await fetch(healthUrl, { cache: 'no-store', signal: AbortSignal.timeout(2500) });
    if (!response.ok) return false;
    const data = (await response.json().catch(() => null)) as { ok?: boolean; model?: string } | null;
    return data?.ok === true && data.model === 'maya-research/maya2-native';
  } catch {
    return false;
  }
}

function resolveLocaleFromVoice(voice: string, explicitLanguageCode?: unknown): string | null {
  if (typeof explicitLanguageCode === 'string' && BCP47_RE.test(explicitLanguageCode.trim())) {
    return explicitLanguageCode.trim().replace(/_/g, '-');
  }
  if (GOOGLE_CLOUD_VOICE_RE.test(voice)) {
    return voice.split('-').slice(0, 2).join('-');
  }
  if (voice.startsWith('locale:')) {
    const locale = (voice.slice('locale:'.length).split(':')[0] || '').trim().replace(/_/g, '-');
    return BCP47_RE.test(locale) ? locale : null;
  }
  if (voice.startsWith('browser:')) {
    const locale = (voice.slice('browser:'.length).split(':')[0] || '').trim().replace(/_/g, '-');
    return BCP47_RE.test(locale) ? locale : null;
  }
  return null;
}

export async function POST(req: NextRequest) {
  const owner = await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value, sessionSecret());
  if (!owner) return fail('Sign in required', 401);
  if (req.headers.get('origin') !== req.nextUrl.origin) return fail('Invalid origin', 403);

  const body = (await req.json().catch(() => null)) as {
    text?: unknown;
    voiceName?: unknown;
    languageCode?: unknown;
    speakingRate?: unknown;
    pitch?: unknown;
  } | null;

  const text = typeof body?.text === 'string' ? body.text : '';
  if (!text.trim() || new TextEncoder().encode(text).length > 5000) {
    return fail('Speech text must contain 1–5000 UTF-8 bytes', 400);
  }

  const voice = typeof body?.voiceName === 'string' ? body.voiceName : 'en-IN-Wavenet-A';
  const isMaya2Voice = voice.startsWith('maya2:');
  const languageCode = isMaya2Voice
    ? (voice.split(':')[1] || '').toLowerCase()
    : resolveLocaleFromVoice(voice, body?.languageCode);
  if (!languageCode || (isMaya2Voice && !MAYA2_LANGUAGES.has(languageCode))) return fail('Unsupported voice profile', 400);

  const speakingRate = Number(body?.speakingRate ?? 1);
  const pitch = Number(body?.pitch ?? 0);
  if (!Number.isFinite(speakingRate) || speakingRate < 0.25 || speakingRate > 4 ||
      !Number.isFinite(pitch) || Math.abs(pitch) > 20) {
    return fail('Invalid speech rate or pitch', 400);
  }

  const quota = await rateLimiter.checkDistributed({
    identifier: 'tts:' + owner,
    ...RATE_LIMITS.MODERATE,
  });
  if (!quota.allowed) return fail('Speech generation rate limit reached', 429);

  if (isMaya2Voice) {
    const endpoint = getMaya2Endpoint();
    if (!endpoint) return fail('Maya 2 Native is not configured. Start the self-hosted GPU service and configure MAYA_TTS_API_URL and MAYA_TTS_API_KEY.', 503);
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + process.env.MAYA_TTS_API_KEY!,
        },
        body: JSON.stringify({
          input: text,
          language: languageCode,
          voice: voice.split(':')[2] || process.env.MAYA_TTS_DEFAULT_VOICE || 'Ahana',
          response_format: 'wav',
          normalize: true,
        }),
        signal: AbortSignal.timeout(45000),
        redirect: 'error',
      });
      if (!response.ok) {
        console.error('Maya 2 Native TTS failed:', { status: response.status, languageCode });
        return fail('The self-hosted Maya 2 Native model could not synthesize this request. Check model health, GPU memory and voice-language quality.', 502);
      }
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.startsWith('audio/')) return fail('Maya 2 Native returned a non-audio response.', 502);
      const audioBytes = new Uint8Array(await response.arrayBuffer());
      if (!audioBytes.byteLength) return fail('Maya 2 Native returned empty audio.', 502);
      return new Response(audioBytes, {
        headers: {
          'Content-Type': contentType,
          'Cache-Control': 'no-store',
          'X-TTS-Provider': 'maya2-native',
          'X-TTS-Language': languageCode,
        },
      });
    } catch {
      return fail('Maya 2 Native is unreachable or timed out. Check the private model endpoint and GPU service.', 503);
    }
  }

  // Browser and portable locale profiles are spoken on-device. Named Google
  // Cloud profiles reach this endpoint only when that provider is configured.
  const configured =
    process.env.TTS_GOOGLE_ENABLED === 'true' &&
    !!process.env.GOOGLE_TTS_API_KEY &&
    GOOGLE_CLOUD_VOICE_RE.test(voice);
  if (!configured) {
    return fail('Cloud TTS is not configured for this voice. Select a browser voice for device speech.', 503);
  }

  try {
    const response = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': process.env.GOOGLE_TTS_API_KEY!,
      },
      body: JSON.stringify({
        input: { text },
        voice: { languageCode, name: voice },
        audioConfig: { audioEncoding: 'MP3', speakingRate, pitch },
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      console.error('Google Cloud TTS failed:', { status: response.status });
      return fail('Configured cloud voice could not synthesize audio. Check provider availability, permissions and quota.', 502);
    }

    const result = (await response.json()) as { audioContent?: string };
    if (!result.audioContent) return fail('Cloud TTS returned no audio content.', 502);

    const audioBytes = Uint8Array.from(atob(result.audioContent), (character) => character.charCodeAt(0));
    return new Response(audioBytes, {
      headers: {
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'no-store',
        'X-TTS-Provider': 'google-cloud',
      },
    });
  } catch {
    return fail('Cloud TTS request timed out or the provider is unavailable. Select a browser voice or retry.', 503);
  }
}

export async function GET(req: NextRequest) {
  const owner = await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value, sessionSecret());
  if (!owner) return fail('Sign in required', 401);

  const configured =
    process.env.TTS_GOOGLE_ENABLED === 'true' &&
    !!process.env.GOOGLE_TTS_API_KEY;
  const maya2NativeConfigured = await checkMaya2Health();

  return Response.json({
    configured,
    maya2NativeConfigured,
    recordableFallbackAvailable: configured || maya2NativeConfigured,
    deviceSpeechFallbackAvailable: true,
    mode: maya2NativeConfigured && configured ? 'hybrid-local-and-cloud'
      : maya2NativeConfigured ? 'maya2-native-local'
      : configured ? 'google-cloud-http'
      : 'browser-device',
    inferenceVerified: maya2NativeConfigured,
  });
}
