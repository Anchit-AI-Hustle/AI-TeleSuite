import { NextRequest, NextResponse } from 'next/server';
import { analyzeCallBatch, generateOptimizedPitches } from '@/ai/flows/combined-call-scoring-analysis';
import { aiErrorResponse } from '@/lib/api/ai-error';
import { readJsonObject, validate } from '@/lib/api/request';
import { requireAuthSession } from '@/lib/auth/require-auth';
import { rateLimiter, RATE_LIMITS } from '@/lib/rate-limiter';
import { CombinedCallAnalysisInputSchema, OptimizedPitchGenerationInputSchema } from '@/types';

export const maxDuration = 300;

/** Takes `callReports` (analyse a batch) or `analysisReport` (write pitches from one). */
export async function POST(request: NextRequest) {
  const auth = await requireAuthSession(request, 'agent');
  if (!auth.ok) return auth.response;
  const body = await readJsonObject(request);
  if (!body.ok) return body.response;

  const batch = body.data.callReports ? validate(CombinedCallAnalysisInputSchema, body.data) : null;
  if (batch && !batch.ok) return batch.response;
  const pitches = batch ? null : validate(OptimizedPitchGenerationInputSchema, body.data);
  if (pitches && !pitches.ok) return pitches.response;

  const limit = await rateLimiter.checkDistributed({
    identifier: 'combined-call-analysis:' + auth.auth.userId,
    ...RATE_LIMITS.MODERATE,
  });
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Combined analysis rate limit reached. Please try again later.' }, { status: 429 });
  }
  try {
    return NextResponse.json(
      batch ? await analyzeCallBatch(batch.data) : await generateOptimizedPitches(pitches!.data)
    );
  } catch (error) {
    return aiErrorResponse(error, 'Combined call analysis');
  }
}
