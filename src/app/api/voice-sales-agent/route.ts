import { NextRequest, NextResponse } from 'next/server';
import { runVoiceSalesAgentTurn } from '@/ai/flows/voice-sales-agent-flow';
import { aiErrorResponse } from '@/lib/api/ai-error';
import { readJsonObject, validate } from '@/lib/api/request';
import { VoiceSalesAgentFlowInputSchema } from '@/types';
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
      identifier: 'voice-sales:' + auth.auth.userId,
      maxRequests: Math.max(RATE_LIMITS.MODERATE.maxRequests, 120),
      windowMs: RATE_LIMITS.MODERATE.windowMs,
    });
    if (!limitResult.allowed) {
      return NextResponse.json({ error: 'Voice sales agent rate limit reached. Retry shortly.' }, { status: 429 });
    }

    if (typeof body.product === 'string' && body.product.trim()) {
      const canonicalProduct = resolveCanonicalProductName(body.product);
      body.product = canonicalProduct;
      const callingMode: 'B2B' | 'B2C' =
        body.callingMode === 'B2B' ||
        /corporate|business owner|executive|institutional|b2b/i.test(String(body.customerCohort || ''))
          ? 'B2B'
          : 'B2C';

      const [serverRag, offersCtx] = await Promise.all([
        retrieveServerRagContext({
          userId: auth.auth.userId,
          product: canonicalProduct,
          productDisplayName: typeof body.productDisplayName === 'string' ? body.productDisplayName : undefined,
          brandName: typeof body.brandName === 'string' ? body.brandName : undefined,
          customerCohort: typeof body.customerCohort === 'string' ? body.customerCohort : undefined,
          query: typeof body.currentUserInputText === 'string' ? body.currentUserInputText : '',
          maxChars: 8000,
        }).catch(() => ''),
        loadVerifiedOffersContext({
          userId: auth.auth.userId,
          product: canonicalProduct,
          segment: callingMode,
          cohort: typeof body.customerCohort === 'string' ? body.customerCohort : undefined,
        }).catch(() => ({ approvedOffers: [], promptBlock: '' })),
      ]);

      const modeBlock = `[CALLING SEGMENT: ${callingMode}]\n${
        callingMode === 'B2B'
          ? 'B2B Consultative Rules: Qualify team/seat count, decision-maker, and GST invoice requirement; position corporate seat slabs & formal proposal.'
          : 'B2C Velocity Rules: Lead with relevant everyday benefit, resolve dropoff/objection concisely, and guide toward verified checkout link.'
      }\n[VERIFIED ACTIVE ${callingMode} OFFERS & SCHEMES]\n${offersCtx.promptBlock}`;

      const clientKb = typeof body.knowledgeBaseContext === 'string' ? body.knowledgeBaseContext.trim() : '';
      const combinedParts = [
        modeBlock,
        serverRag,
        clientKb && !clientKb.startsWith('No ') ? clientKb : '',
      ].filter(Boolean);
      if (combinedParts.length > 0) {
        body.knowledgeBaseContext = combinedParts.join('\n\n');
      }
    }

    const input = validate(VoiceSalesAgentFlowInputSchema, body);
    if (!input.ok) return input.response;
    return NextResponse.json(await runVoiceSalesAgentTurn(input.data));
  } catch (error) {
    return aiErrorResponse(error, 'Voice sales agent');
  }
}
