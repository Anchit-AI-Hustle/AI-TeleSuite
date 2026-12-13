import { NextRequest, NextResponse } from 'next/server';
import { runVoiceSalesAgentTurn } from '@/ai/flows/voice-sales-agent-flow';
import { rateLimiter, RATE_LIMITS } from '@/lib/rate-limiter';
import { requireAuthSession } from '@/lib/auth/require-auth';
import { retrieveServerRagContext } from '@/lib/knowledge-base/server-rag';

export const maxDuration = 300;

export async function POST(request: NextRequest) {
  const auth = await requireAuthSession(request, 'agent');
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const limitResult = await rateLimiter.checkDistributed({
      identifier: 'voice-sales:' + auth.auth.userId,
      maxRequests: Math.max(RATE_LIMITS.MODERATE.maxRequests, 120),
      windowMs: RATE_LIMITS.MODERATE.windowMs,
    });
    if (!limitResult.allowed) {
      return NextResponse.json({ error: 'Voice sales agent rate limit reached. Retry shortly.' }, { status: 429 });
    }

    if (body && typeof body.product === 'string' && body.product.trim()) {
      const serverRag = await retrieveServerRagContext({
        userId: auth.auth.userId,
        product: body.product,
        productDisplayName: typeof body.productDisplayName === 'string' ? body.productDisplayName : undefined,
        brandName: typeof body.brandName === 'string' ? body.brandName : undefined,
        customerCohort: typeof body.customerCohort === 'string' ? body.customerCohort : undefined,
        query: typeof body.currentUserInputText === 'string' ? body.currentUserInputText : '',
        maxChars: 9000,
      }).catch(() => '');
      if (serverRag) {
        const clientKb = typeof body.knowledgeBaseContext === 'string' ? body.knowledgeBaseContext.trim() : '';
        body.knowledgeBaseContext =
          !clientKb || clientKb.startsWith('No ')
            ? serverRag
            : `${serverRag}\n\n${clientKb}`;
      }
    }

    const result = await runVoiceSalesAgentTurn(body);
    return NextResponse.json(result);
  } catch (error) {
    console.error('Voice sales agent error:', error);
    return NextResponse.json(
      { error: 'Failed to run voice sales agent' },
      { status: 500 }
    );
  }
}
