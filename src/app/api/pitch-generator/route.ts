import { NextRequest, NextResponse } from 'next/server';
import { generatePitch } from '@/ai/flows/pitch-generator';
import { GeneratePitchInputSchema } from '@/types';
import type { GeneratePitchInput, GeneratePitchOutput } from '@/types';
import { rateLimiter, RATE_LIMITS } from '@/lib/rate-limiter';
import { AI_MODELS } from '@/ai/config/models';
import { requireAuthSession } from '@/lib/auth/require-auth';
import { retrieveServerRagContext } from '@/lib/knowledge-base/server-rag';
import { loadVerifiedOffersContext } from '@/lib/crm/offers-server';
import { resolveCanonicalProductName } from '@/lib/products/catalog';

export const maxDuration = 300;

export async function POST(request: NextRequest) {
  const auth = await requireAuthSession(request, 'agent');
  if (!auth.ok) return auth.response;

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

    const limitResult = await rateLimiter.checkDistributed({
      identifier: 'pitch-generator:' + auth.auth.userId,
      ...RATE_LIMITS.MODERATE,
    });
    if (!limitResult.allowed) {
      return NextResponse.json(
        { error: 'Pitch generator rate limit reached. Retry later.' },
        { status: 429 }
      );
    }

    const body: GeneratePitchInput = {
      ...parsed.data,
      product: resolveCanonicalProductName(parsed.data.product),
    };
    const segment: 'B2B' | 'B2C' = /corporate|business owner|executive|institutional|b2b/i.test(
      body.customerCohort || ''
    )
      ? 'B2B'
      : 'B2C';
    const [serverRag, offersCtx] = await Promise.all([
      retrieveServerRagContext({
        userId: auth.auth.userId,
        product: body.product,
        customerCohort: body.customerCohort,
        query: `${body.salesPlan || ''} ${body.offer || ''} ${body.customerCohort || ''} pitch benefits`,
        maxChars: 8000,
      }).catch(() => ''),
      loadVerifiedOffersContext({
        userId: auth.auth.userId,
        product: body.product,
        segment,
        cohort: body.customerCohort,
      }).catch(() => ({ approvedOffers: [], promptBlock: '' })),
    ]);
    const kbParts = [
      offersCtx.promptBlock ? `[VERIFIED ACTIVE ${segment} OFFERS & SCHEMES]\n${offersCtx.promptBlock}` : '',
      serverRag,
      body.knowledgeBaseContext && !body.knowledgeBaseContext.startsWith('No ')
        ? body.knowledgeBaseContext
        : '',
    ].filter(Boolean);
    if (kbParts.length > 0) {
      body.knowledgeBaseContext = kbParts.join('\n\n');
    }

    const responsePayload: GeneratePitchOutput = await generatePitch(body);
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

export async function GET(request: NextRequest) {
  const auth = await requireAuthSession(request, 'agent');
  if (!auth.ok) return auth.response;
  const stats = await rateLimiter.getDistributedStats('pitch-generator:' + auth.auth.userId, RATE_LIMITS.MODERATE.windowMs);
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
