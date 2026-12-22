import { NextRequest, NextResponse } from 'next/server';
import { runVoiceSupportAgentQuery } from '@/ai/flows/voice-support-agent-flow';
import { aiErrorResponse } from '@/lib/api/ai-error';
import { readJsonObject, validate } from '@/lib/api/request';
import { VoiceSupportAgentFlowInputSchema } from '@/types';
import { rateLimiter, RATE_LIMITS } from '@/lib/rate-limiter';
import { requireAuthSession } from '@/lib/auth/require-auth';
import { retrieveServerRagContext } from '@/lib/knowledge-base/server-rag';
import { loadVerifiedOffersContext } from '@/lib/crm/offers-server';
import { resolveCanonicalProductName } from '@/lib/products/catalog';

export const maxDuration = 300;

export async function POST(request: NextRequest) {
  const auth = await requireAuthSession(request, 'agent');
  if (!auth.ok) return auth.response;

  const parsed = await readJsonObject(request);
  if (!parsed.ok) return parsed.response;
  const body = parsed.data;

  try {
    const limitResult = await rateLimiter.checkDistributed({
      identifier: 'voice-support:' + auth.auth.userId,
      maxRequests: Math.max(RATE_LIMITS.MODERATE.maxRequests, 120),
      windowMs: RATE_LIMITS.MODERATE.windowMs,
    });
    if (!limitResult.allowed) {
      return NextResponse.json({ error: 'Voice support agent rate limit reached. Retry shortly.' }, { status: 429 });
    }

    if (typeof body.product === 'string' && body.product.trim()) {
      const canonicalProduct = resolveCanonicalProductName(body.product);
      body.product = canonicalProduct;
      const callingMode: 'B2B' | 'B2C' | undefined =
        body.callingMode === 'B2B' || body.callingMode === 'B2C' ? body.callingMode : undefined;

      const [serverRag, offersCtx] = await Promise.all([
        retrieveServerRagContext({
          userId: auth.auth.userId,
          product: canonicalProduct,
          query: typeof body.userQuery === 'string' ? body.userQuery : '',
          maxChars: 8000,
        }).catch(() => ''),
        loadVerifiedOffersContext({
          userId: auth.auth.userId,
          product: canonicalProduct,
          segment: callingMode,
        }).catch(() => ({ approvedOffers: [], promptBlock: '' })),
      ]);

      const clientKb = typeof body.knowledgeBaseContext === 'string' ? body.knowledgeBaseContext.trim() : '';
      const combinedParts = [
        offersCtx.promptBlock ? `[VERIFIED PLANS & OFFERS REFERENCE]\n${offersCtx.promptBlock}` : '',
        serverRag,
        clientKb && !clientKb.startsWith('No ') ? clientKb : '',
      ].filter(Boolean);
      if (combinedParts.length > 0) {
        body.knowledgeBaseContext = combinedParts.join('\n\n');
      }
    }

    const input = validate(VoiceSupportAgentFlowInputSchema, body);
    if (!input.ok) return input.response;
    return NextResponse.json(await runVoiceSupportAgentQuery(input.data));
  } catch (error) {
    return aiErrorResponse(error, 'Voice support agent');
  }
}
