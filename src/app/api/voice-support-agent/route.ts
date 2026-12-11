import { NextRequest, NextResponse } from 'next/server';
import { runVoiceSupportAgentQuery } from '@/ai/flows/voice-support-agent-flow';
import { rateLimiter, RATE_LIMITS } from '@/lib/rate-limiter';
import { requireAuthSession } from '@/lib/auth/require-auth';

export const maxDuration = 300;

export async function POST(request: NextRequest) {
  const auth = await requireAuthSession(request, 'agent');
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const limitResult = await rateLimiter.checkDistributed({
      identifier: 'voice-support:' + auth.auth.userId,
      maxRequests: Math.max(RATE_LIMITS.MODERATE.maxRequests, 120),
      windowMs: RATE_LIMITS.MODERATE.windowMs,
    });
    if (!limitResult.allowed) {
      return NextResponse.json({ error: 'Voice support agent rate limit reached. Retry shortly.' }, { status: 429 });
    }

    const result = await runVoiceSupportAgentQuery(body);
    return NextResponse.json(result);
  } catch (error) {
    console.error('Voice support agent error:', error);
    return NextResponse.json(
      { error: 'Failed to run voice support agent' },
      { status: 500 }
    );
  }
}
