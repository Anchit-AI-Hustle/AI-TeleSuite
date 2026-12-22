import { NextRequest, NextResponse } from 'next/server';
import { transcribeAudio } from '@/ai/flows/transcription-flow';
import { TranscriptionInputSchema, TranscriptionOutput } from '@/types';
import { aiErrorResponse } from '@/lib/api/ai-error';
import { readJson } from '@/lib/api/request';
import { rateLimiter, RATE_LIMITS } from '@/lib/rate-limiter';
import { AI_MODELS } from '@/ai/config/models';
import { requireAuthSession } from '@/lib/auth/require-auth';

// Scoring a recording transcribes it first, so a lower limit here would also be
// the limit on scoring.
const CONFIGURED_LIMIT = parseInt(process.env.TRANSCRIPTION_CALLS_PER_HOUR || process.env.MAX_EXPENSIVE_CALLS_PER_HOUR || '', 10);
const TRANSCRIPTION_LIMIT = CONFIGURED_LIMIT > 0 ? CONFIGURED_LIMIT : RATE_LIMITS.CALL_SCORING.maxRequests;
const TRANSCRIPTION_WINDOW_MS = RATE_LIMITS.EXPENSIVE.windowMs;

export const maxDuration = 180;

export async function POST(request: NextRequest) {
  const auth = await requireAuthSession(request, 'agent');
  if (!auth.ok) return auth.response;

  const rawBody = await readJson(request);
  if (!rawBody.ok) return rawBody.response;

  try {
    const parsed = TranscriptionInputSchema.safeParse(rawBody.data);

    if (!parsed.success) {
      console.error('Transcription input validation failed:', parsed.error.flatten());
      return NextResponse.json(
        {
          error: 'Invalid transcription input',
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    if (!process.env.GOOGLE_API_KEY) {
      console.error('GOOGLE_API_KEY missing in environment');
      return NextResponse.json(
        {
          error: 'Google AI key not configured',
          details: 'Set GOOGLE_API_KEY before using transcription features.',
        },
        { status: 500 }
      );
    }

    const limitResult = await rateLimiter.checkDistributed({
      identifier: 'transcription:' + auth.auth.userId,
      maxRequests: TRANSCRIPTION_LIMIT,
      windowMs: TRANSCRIPTION_WINDOW_MS,
    });
    if (!limitResult.allowed) {
      return NextResponse.json(
        { error: 'Transcription rate limit reached. Retry later.' },
        { status: 429 }
      );
    }

    const result: TranscriptionOutput = await transcribeAudio(parsed.data);
    return NextResponse.json(result);
  } catch (error) {
    return aiErrorResponse(error, 'Transcription');
  }
}

export async function GET(request: NextRequest) {
  const auth = await requireAuthSession(request, 'agent');
  if (!auth.ok) return auth.response;
  const stats = await rateLimiter.getDistributedStats('transcription:' + auth.auth.userId, TRANSCRIPTION_WINDOW_MS);
  const remaining = Math.max(0, TRANSCRIPTION_LIMIT - stats.count);

  return NextResponse.json({
    message: 'Transcription API is running',
    status: 'healthy',
    model: AI_MODELS.MULTIMODAL_PRIMARY,
    fallbackModel: AI_MODELS.MULTIMODAL_SECONDARY,
    maxDurationSeconds: maxDuration,
    rateLimit: {
      maxPerHour: TRANSCRIPTION_LIMIT,
      callsThisHour: stats.count,
      remaining,
    },
    googleApiKeyConfigured: Boolean(process.env.GOOGLE_API_KEY),
    costOptimization: {
      usingFreeTier: true,
      dailyFreeLimit: 1500,
      estimatedMonthlyCost: '$0 (within free tier)',
    },
  });
}
