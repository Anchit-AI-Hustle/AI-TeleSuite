import { NextRequest } from 'next/server';
import { SESSION_COOKIE, sessionSecret, verifySessionToken } from '@/lib/auth/session';
import { rateLimiter, RATE_LIMITS } from '@/lib/rate-limiter';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 180;

const LANGUAGES = new Set(['as', 'bn', 'en', 'gu', 'hi', 'kn', 'ml', 'mr', 'or', 'pa', 'ta', 'te']);

const fail = (message: string, status: number) =>
  new Response('TTS_ERROR: ' + message, {
    status,
    headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain' },
  });

function getStreamEndpoint(): URL | null {
  if (process.env.MAYA_TTS_ENABLED !== 'true' || !process.env.MAYA_TTS_API_KEY || !process.env.MAYA_TTS_API_URL) return null;
  try {
    const endpoint = new URL(process.env.MAYA_TTS_API_URL);
    if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || (endpoint.port && endpoint.port !== '443')) return null;
    endpoint.pathname = endpoint.pathname.replace(/\/v1\/audio\/speech\/?$/, '/v1/audio/speech/stream');
    if (!endpoint.pathname.endsWith('/v1/audio/speech/stream')) {
      endpoint.pathname = endpoint.pathname.replace(/\/$/, '') + '/v1/audio/speech/stream';
    }
    endpoint.search = '';
    endpoint.hash = '';
    return endpoint;
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  const owner = await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value, sessionSecret());
  if (!owner) return fail('Sign in required', 401);
  if (req.headers.get('origin') !== req.nextUrl.origin) return fail('Invalid origin', 403);

  const body = (await req.json().catch(() => null)) as {
    text?: unknown;
    voiceName?: unknown;
    languageCode?: unknown;
  } | null;
  const text = typeof body?.text === 'string' ? body.text : '';
  const voiceName = typeof body?.voiceName === 'string' ? body.voiceName : '';
  if (!text.trim() || new TextEncoder().encode(text).length > 5000) {
    return fail('Speech text must contain 1–5000 UTF-8 bytes', 400);
  }
  if (!voiceName.startsWith('maya2:')) return fail('Streaming route only supports an explicitly selected Maya 2 Native voice.', 400);
  const language = voiceName.split(':')[1]?.toLowerCase() || '';
  if (!LANGUAGES.has(language)) return fail('Unsupported Maya 2 Native language profile.', 400);

  const endpoint = getStreamEndpoint();
  if (!endpoint) return fail('Maya 2 Native streaming is not configured.', 503);

  const quota = await rateLimiter.checkDistributed({
    identifier: 'tts-stream:' + owner,
    ...RATE_LIMITS.MODERATE,
  });
  if (!quota.allowed) return fail('Speech generation rate limit reached', 429);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + process.env.MAYA_TTS_API_KEY!,
      },
      body: JSON.stringify({
        input: text,
        language,
        voice: voiceName.split(':')[2] || process.env.MAYA_TTS_DEFAULT_VOICE || 'Ahana',
        response_format: 'wav',
        normalize: true,
      }),
      signal: AbortSignal.timeout(90000),
      redirect: 'error',
    });
    if (!response.ok || !response.body) {
      return fail('Maya 2 Native streaming synthesis failed. Check the model service and GPU capacity.', 502);
    }
    return new Response(response.body, {
      headers: {
        'Content-Type': 'audio/pcm',
        'Cache-Control': 'no-store',
        'X-TTS-Provider': 'maya2-native',
        'X-TTS-Language': language,
        'X-Audio-Sample-Rate': response.headers.get('X-Audio-Sample-Rate') || '24000',
        'X-Audio-Channels': response.headers.get('X-Audio-Channels') || '1',
        'X-Audio-Sample-Format': response.headers.get('X-Audio-Sample-Format') || 's16le',
      },
    });
  } catch {
    return fail('Maya 2 Native stream timed out or is unreachable.', 503);
  }
}
