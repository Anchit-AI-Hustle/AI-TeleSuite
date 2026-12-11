import { NextRequest, NextResponse } from 'next/server';
import { generatePitch } from '@/ai/flows/pitch-generator';
import { GeneratePitchInputSchema } from '@/types';
import type { GeneratePitchInput, GeneratePitchOutput } from '@/types';
import { rateLimiter, RATE_LIMITS } from '@/lib/rate-limiter';
import { AI_MODELS } from '@/ai/config/models';

export const maxDuration = 300; // 5 minutes max

export async function POST(request: NextRequest) {
  try {
    const json = await request.json();
    const parsed = GeneratePitchInputSchema.safeParse(json);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid pitch input', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    if (!process.env.GOOGLE_API_KEY) {
      return NextResponse.json(
        {
          error: 'Google AI key not configured',
          details: 'Set GOOGLE_API_KEY before using pitch generation features.',
        },
        { status: 500 }
      );
    }

    const body: GeneratePitchInput = parsed.data;
    const responsePayload: GeneratePitchOutput = await generatePitch(body);

    const rateLimitCheck = rateLimiter.check({
      identifier: 'pitch-generator',
      ...RATE_LIMITS.MODERATE,
    });
    if (!rateLimitCheck.allowed) {
      console.warn('⚠️ Rate limit exceeded for pitch generator (post-execution).');
    }
    rateLimiter.incrementOnly({
      identifier: 'pitch-generator',
      ...RATE_LIMITS.MODERATE,
    });

    return NextResponse.json(responsePayload);
  } catch (error) {
    const err = error as Error;
    console.error('Pitch Generator API error:', {
      message: err.message,
      stack: err.stack,
      name: err.name,
    });

    return NextResponse.json(
      {
        error: 'Pitch generator failed',
        details: process.env.NODE_ENV === 'development' ? err.message : 'Internal server error',
      },
      { status: 500 }
    );
  }
}

export async function GET() {
  const stats = rateLimiter.getStats('pitch-generator', RATE_LIMITS.MODERATE.windowMs);
  return NextResponse.json({
    message: 'Pitch Generator API is running',
    status: 'healthy',
    model: AI_MODELS.COST_EFFICIENT,
    fallbackModel: AI_MODELS.MULTIMODAL_SECONDARY,
    maxDurationSeconds: maxDuration,
    callsThisHour: stats.count,
    googleApiKeyConfigured: Boolean(process.env.GOOGLE_API_KEY),
  });
}
