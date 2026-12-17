import type { ConversationTurn, ScoreCallOutput } from '../../types/index.ts';
import { assessTranscriptForScoring } from './scoring-eligibility.ts';

export interface VoiceCallReview {
  status: 'pending' | 'scored' | 'opening_only' | 'customer_only' | 'no_evidence' | 'retry';
  feedback: string;
  openingChecks?: Array<{ label: string; observed: boolean }>;
}

export const voiceCallReviewLabels: Record<VoiceCallReview['status'], string> = {
  pending: 'Scoring in progress',
  scored: 'Scored',
  opening_only: 'Opening assessed',
  customer_only: 'Customer audio only',
  no_evidence: 'No usable speech captured',
  retry: 'Scoring needs retry',
};

export function prepareVoiceCallReview(transcript: string | undefined, turns?: ConversationTurn[]) {
  const usableTurns = turns?.filter(turn => !turn.id.startsWith('error-'));
  const hasLegacyError = turns?.some(turn => turn.id.startsWith('error-'));
  const initial = assessTranscriptForScoring(hasLegacyError ? undefined : transcript, usableTurns);
  const assessment = initial.status === 'empty' && usableTurns?.length
    ? assessTranscriptForScoring(undefined, usableTurns)
    : initial;
  const review: VoiceCallReview = { status: 'pending', feedback: 'Reviewing the captured conversation for strengths and next steps.' };
  if (assessment.status === 'greeting_only') {
    const openingTurn = turns?.find(turn => turn.speaker === 'AI' && !turn.isLive && turn.text.trim());
    const opening = openingTurn?.text || assessment.normalizedTranscript.split('\n')[0];
    return { assessment, review: {
      status: 'opening_only',
      feedback: 'No customer reply was captured. Review the opening below. Discovery, objection handling, and outcome were unobserved. If the customer spoke, check microphone input and recognition language.',
      openingChecks: [
        { label: 'Identified itself as an AI assistant', observed: /\b(?:AI assistant|artificial intelligence assistant)\b|एआई सहायक/i.test(opening) },
        { label: 'Explained what the call was about', observed: /\b(?:calling about|help you with|regarding)\b|के बारे में/i.test(opening) },
        { label: 'Invited a customer response', observed: /[?？]/.test(opening) },
      ],
    } satisfies VoiceCallReview };
  }
  if (assessment.status === 'customer_only') {
    return { assessment, review: { status: 'customer_only', feedback: 'The customer’s speech was captured without an agent reply. Check the selected voice and playback before the next call.' } satisfies VoiceCallReview };
  }
  if (assessment.status === 'empty') {
    return { assessment, review: { status: 'no_evidence', feedback: 'There was no usable speech to score. Check microphone permission and the selected language, then try another call.' } satisfies VoiceCallReview };
  }
  return { assessment, review };
}

export async function scoreVoiceCall(transcript: string, context: {
  product: string;
  agentName?: string;
  brandUrl?: string;
  productContext?: string;
}): Promise<{ review: VoiceCallReview; score?: ScoreCallOutput }> {
  try {
    const response = await fetch('/api/call-scoring', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...context, transcriptOverride: transcript }),
      // The scoring route allows up to 180 seconds and evaluates a large rubric.
      // Keep the client timeout below the server limit rather than aborting at 45s.
      signal: AbortSignal.timeout(165000),
    });
    if (!response.ok) {
      const failure = await response.json().catch(() => ({})) as { error?: string; details?: unknown; code?: string };
      const feedback = response.status === 429
        ? 'The scoring limit was reached. Retry later from the call review or conversation history.'
        : response.status === 401
          ? 'Your session has expired. Sign in again before retrying call scoring.'
          : response.status === 422
            ? failure.error || 'The transcript is not yet complete enough to score.'
            : failure.error || 'The scoring provider failed. Check model configuration and retry from call history.';
      return { review: { status: 'retry', feedback } };
    }
    const score = await response.json() as ScoreCallOutput;
    if (!Number.isFinite(score.overallScore)) throw new Error('No score returned');
    const nextStep = score.areasForImprovement?.[0] || score.summary || 'Review the detailed scoring report for feedback.';
    return { score, review: { status: 'scored', feedback: nextStep } };
  } catch {
    return { review: { status: 'retry', feedback: 'The score could not be generated. Retry from the call review or conversation history.' } };
  }
}
