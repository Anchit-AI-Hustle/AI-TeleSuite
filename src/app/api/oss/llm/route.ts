import { NextRequest, NextResponse } from 'next/server';
import { readJsonObject } from '@/lib/api/request';
import { requireAuthSession } from '@/lib/auth/require-auth';

const DEFAULT_OLLAMA_ENDPOINT = process.env.OLLAMA_ENDPOINT || 'http://localhost:11434';
const DEFAULT_OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'llama2';

export async function POST(req: NextRequest) {
  const auth = await requireAuthSession(req, 'agent');
  if (!auth.ok) return auth.response;
  const body = await readJsonObject(req);
  if (!body.ok) return body.response;
  try {
    const { prompt, temperature = 0.7 } = body.data;
    if (!prompt || typeof prompt !== 'string') {
      return NextResponse.json({ error: 'Missing prompt string' }, { status: 400 });
    }

    const response = await fetch(`${DEFAULT_OLLAMA_ENDPOINT.replace(/\/$/, '')}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: DEFAULT_OLLAMA_MODEL,
        prompt,
        stream: false,
        options: { temperature, top_p: 0.95 },
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`Ollama error ${response.status}: ${errorBody}`);
    }

    const data = await response.json();
    return NextResponse.json({ text: data?.response ?? '' });
  } catch (error) {
    console.error('oss/llm failed:', error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: 'The self-hosted model server could not be reached. Use the standard version, or start that server.' },
      { status: 503 }
    );
  }
}
