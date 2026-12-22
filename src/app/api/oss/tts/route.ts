import { NextRequest } from 'next/server';
import { readJsonObject } from '@/lib/api/request';
import { requireAuthSession } from '@/lib/auth/require-auth';

const DEFAULT_COQUI_ENDPOINT = process.env.COQUI_TTS_ENDPOINT || 'http://localhost:5002/api/tts';

export async function POST(req: NextRequest) {
  const auth = await requireAuthSession(req, 'agent');
  if (!auth.ok) return auth.response;
  const body = await readJsonObject(req);
  if (!body.ok) return body.response;
  try {
    const { text } = body.data;
    if (!text || typeof text !== 'string') {
      return new Response('Missing text field', { status: 400 });
    }

    const endpoint = DEFAULT_COQUI_ENDPOINT.replace(/\/$/, '');
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text, speaker_id: process.env.COQUI_TTS_SPEAKER || 'en_US-amy-low' }),
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Coqui TTS failed (${response.status}): ${err}`);
    }

    const audioArrayBuffer = await response.arrayBuffer();
    if (!audioArrayBuffer.byteLength) {
      throw new Error('Received empty audio response from Coqui');
    }

    return new Response(audioArrayBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'audio/wav',
        'Content-Length': String(audioArrayBuffer.byteLength),
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('oss/tts failed:', error instanceof Error ? error.message : error);
    return new Response('TTS_ERROR: The self-hosted speech server could not be reached.', { status: 503 });
  }
}

export async function GET(req: NextRequest) {
  const auth = await requireAuthSession(req, 'agent');
  if (!auth.ok) return auth.response;
  return Response.json({
    status: 'healthy',
    provider: 'coqui-tts',
    endpoint: DEFAULT_COQUI_ENDPOINT,
  });
}
