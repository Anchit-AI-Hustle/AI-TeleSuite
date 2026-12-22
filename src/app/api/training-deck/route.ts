import { NextRequest, NextResponse } from 'next/server';
import { generateTrainingDeck } from '@/ai/flows/training-deck-generator';
import { GenerateTrainingDeckInputSchema } from '@/types';
import { aiErrorResponse } from '@/lib/api/ai-error';
import { parseJson } from '@/lib/api/request';
import { requireAuthSession } from '@/lib/auth/require-auth';
import { rateLimiter, RATE_LIMITS } from '@/lib/rate-limiter';

export const maxDuration = 300;

export async function POST(request: NextRequest) {
  const auth = await requireAuthSession(request, 'agent');
  if (!auth.ok) return auth.response;
  const body = await parseJson(request, GenerateTrainingDeckInputSchema);
  if (!body.ok) return body.response;
  const limit = await rateLimiter.checkDistributed({
    identifier: 'training-deck:' + auth.auth.userId,
    ...RATE_LIMITS.MODERATE,
  });
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Training material rate limit reached. Please try again later.' }, { status: 429 });
  }
  try {
    return NextResponse.json(await generateTrainingDeck(body.data));
  } catch (error) {
    return aiErrorResponse(error, 'Training material');
  }
}
