import { NextRequest, NextResponse } from 'next/server';
import { generateRebuttal } from '@/ai/flows/rebuttal-generator';
import { aiErrorResponse } from '@/lib/api/ai-error';
import { parseJson } from '@/lib/api/request';
import { requireAuthSession } from '@/lib/auth/require-auth';
import { loadVerifiedOffersContext } from '@/lib/crm/offers-server';
import { retrieveServerRagContext } from '@/lib/knowledge-base/server-rag';
import { resolveCanonicalProductName } from '@/lib/products/catalog';
import { rateLimiter, RATE_LIMITS } from '@/lib/rate-limiter';
import { GenerateRebuttalInputSchema } from '@/types';

export const maxDuration = 300;

export async function POST(request: NextRequest) {
  const auth = await requireAuthSession(request, 'agent');
  if (!auth.ok) return auth.response;
  const body = await parseJson(request, GenerateRebuttalInputSchema);
  if (!body.ok) return body.response;
  const limit = await rateLimiter.checkDistributed({
    identifier: 'rebuttal-generator:' + auth.auth.userId,
    ...RATE_LIMITS.LIGHT,
  });
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Rebuttal rate limit reached. Please try again later.' }, { status: 429 });
  }

  try {
    const product = resolveCanonicalProductName(body.data.product);
    const { userId } = auth.auth;
    const [serverRag, offers] = await Promise.all([
      retrieveServerRagContext({ userId, product, query: body.data.objection, maxChars: 8000 }).catch(() => ''),
      loadVerifiedOffersContext({ userId, product }).catch(() => ({ promptBlock: '' })),
    ]);
    const clientContext = body.data.knowledgeBaseContext;
    const knowledgeBaseContext = [
      offers.promptBlock && `[VERIFIED ACTIVE OFFERS & SCHEMES]\n${offers.promptBlock}`,
      serverRag,
      clientContext.startsWith('No ') ? '' : clientContext,
    ]
      .filter(Boolean)
      .join('\n\n');
    return NextResponse.json(await generateRebuttal({ ...body.data, product, knowledgeBaseContext }));
  } catch (error) {
    return aiErrorResponse(error, 'Rebuttal generation');
  }
}
