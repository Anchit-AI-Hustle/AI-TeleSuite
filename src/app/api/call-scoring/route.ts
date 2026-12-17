import { NextRequest, NextResponse } from 'next/server';
import { scoreCall } from '@/ai/flows/call-scoring';
import { ScoreCallInputSchema, ScoreCallOutput } from '@/types';
import { rateLimiter, RATE_LIMITS } from '@/lib/rate-limiter';
import { AI_MODELS } from '@/ai/config/models';
import { requireAuthSession } from '@/lib/auth/require-auth';
import { assessTranscriptForScoring } from '@/lib/transcript/scoring-eligibility';

export const maxDuration = 180;

export async function POST(request: NextRequest) {
  const auth = await requireAuthSession(request,'agent');
  if (!auth.ok) return auth.response;
  try {
    // Accept request and process call scoring first
    const rawBody = await request.json();
    const parsed = ScoreCallInputSchema.safeParse(rawBody);

    if (!parsed.success) {
      console.error('Call scoring input validation failed:', parsed.error.flatten());
      return NextResponse.json(
        {
          error: 'Invalid call scoring input',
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
          details: 'Set GOOGLE_API_KEY before using call scoring features.',
        },
        { status: 500 }
      );
    }

    const scoringInput = { ...parsed.data };
    if (scoringInput.transcriptOverride) {
      const assessment = assessTranscriptForScoring(scoringInput.transcriptOverride);
      if (!assessment.scoreable) {
        return NextResponse.json(
          {
            error: assessment.reason,
            code: 'INCOMPLETE_INTERACTION',
            status: assessment.status,
          },
          { status: 422 }
        );
      }
      scoringInput.transcriptOverride = assessment.normalizedTranscript;
    }

    const hourlyLimit = await rateLimiter.checkDistributed({
      identifier: 'call-scoring-hourly:' + auth.auth.userId,
      ...RATE_LIMITS.CALL_SCORING,
    });
    if (!hourlyLimit.allowed) {
      return NextResponse.json({
        error: 'Call scoring hourly safety limit reached. The call remains available for retry.',
        retryAt: hourlyLimit.resetAt.toISOString(),
      }, { status: 429 });
    }
    const dailyLimit = await rateLimiter.checkDistributed({
      identifier: 'call-scoring-daily:' + auth.auth.userId,
      ...RATE_LIMITS.CALL_SCORING_DAILY,
    });
    if (!dailyLimit.allowed) {
      return NextResponse.json({
        error: 'Daily call-scoring safety limit reached. The call remains available for retry.',
        retryAt: dailyLimit.resetAt.toISOString(),
      }, { status: 429 });
    }
    const result: ScoreCallOutput = await scoreCall(scoringInput);

    return NextResponse.json(result);
  } catch (error) {
    const err = error as Error;
    console.error('Call Scoring API error:', {
      message: err.message,
      stack: err.stack,
      name: err.name,
    });

    return NextResponse.json(
      {
        error: 'Call scoring failed',
        details:
          process.env.NODE_ENV === 'development'
            ? { message: err.message, stack: err.stack, name: err.name }
            : 'Internal server error',
      },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  const auth = await requireAuthSession(request, 'agent');
  if (!auth.ok) return auth.response;
  const stats = await rateLimiter.getDistributedStats('call-scoring:' + auth.auth.userId, RATE_LIMITS.EXPENSIVE.windowMs);
  const remaining = Math.max(0, RATE_LIMITS.EXPENSIVE.maxRequests - stats.count);
  
  return NextResponse.json({
    message: 'Call scoring API is running',
    status: 'healthy',
    model: AI_MODELS.MULTIMODAL_PRIMARY,
    fallbackModel: AI_MODELS.MULTIMODAL_SECONDARY,
    maxDurationSeconds: maxDuration,
    rateLimit: {
      maxPerHour: RATE_LIMITS.EXPENSIVE.maxRequests,
      callsThisHour: stats.count,
      remaining: remaining,
    },
    googleApiKeyConfigured: Boolean(process.env.GOOGLE_API_KEY),
    costOptimization: {
      usingFreeTier: true,
      dailyFreeLimit: 1500,
      estimatedMonthlyCost: '$0 (within free tier)',
    },
  });
}
