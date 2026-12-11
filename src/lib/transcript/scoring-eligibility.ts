import type { ConversationTurn } from '@/types';

export type TranscriptScoringStatus =
  | 'scoreable'
  | 'greeting_only'
  | 'customer_only'
  | 'empty';

export interface TranscriptScoringAssessment {
  status: TranscriptScoringStatus;
  scoreable: boolean;
  agentTurnCount: number;
  customerTurnCount: number;
  systemTurnCount: number;
  normalizedTranscript: string;
  reason: string;
}

const TIMESTAMP_PREFIX_RE = /^(?:\[\s*\d{1,2}:\d{2}(?::\d{2})?(?:\s*[-–]\s*\d{1,2}:\d{2}(?::\d{2})?)?\s*\]|\[\s*\d+\s*(?:minute|minutes|second|seconds)[^\]]*\])\s*/i;
const SPEAKER_LINE_RE = /^(AGENT|AI|REP|REPRESENTATIVE|ADVISOR|COUNSELOR|USER|CUSTOMER|CALLER|PROSPECT|CLIENT|SYSTEM|IVR|HOLD)(?:\s*\(([^)\n]*)\))?\s*:\s*(.*)$/i;

function classifyRole(label: string): 'AGENT' | 'USER' | 'SYSTEM' {
  const upper = label.trim().toUpperCase();
  if (upper === 'AGENT' || upper === 'AI' || upper === 'REP' || upper === 'REPRESENTATIVE' || upper === 'ADVISOR' || upper === 'COUNSELOR') {
    return 'AGENT';
  }
  if (upper === 'SYSTEM' || upper === 'IVR' || upper === 'HOLD') {
    return 'SYSTEM';
  }
  return 'USER';
}

export function buildTranscriptFromTurns(turns?: ConversationTurn[] | null): string {
  if (!Array.isArray(turns) || turns.length === 0) return '';
  return turns
    .filter((turn) => !turn.isLive && typeof turn.text === 'string' && turn.text.trim().length > 0)
    .map((turn) => `${turn.speaker === 'AI' ? 'AGENT' : 'USER'}: ${turn.text.trim()}`)
    .join('\n');
}

/**
 * Normalizes speaker-labelled transcripts across formats and determines
 * whether the interaction is complete enough for quality scoring.
 */
export function assessTranscriptForScoring(
  transcript?: string | null,
  turns?: ConversationTurn[] | null
): TranscriptScoringAssessment {
  const rawSource = transcript?.trim() || buildTranscriptFromTurns(turns);
  if (!rawSource) {
    return {
      status: 'empty',
      scoreable: false,
      agentTurnCount: 0,
      customerTurnCount: 0,
      systemTurnCount: 0,
      normalizedTranscript: '',
      reason: 'No conversation transcript is available for scoring.',
    };
  }

  const normalizedLines: string[] = [];
  let agentTurnCount = 0;
  let customerTurnCount = 0;
  let systemTurnCount = 0;
  let currentRole: 'AGENT' | 'USER' | 'SYSTEM' | null = null;

  for (const rawLine of rawSource.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    // Strip leading timestamp range lines like [0 seconds - 5 seconds] or [14:51]
    const withoutTimestamp = trimmed.replace(TIMESTAMP_PREFIX_RE, '').trim();
    if (!withoutTimestamp) continue;

    const match = withoutTimestamp.match(SPEAKER_LINE_RE);
    if (match) {
      const [, rawLabel, profileInfo, body] = match;
      const role = classifyRole(rawLabel);
      const cleanBody = body.trim();
      const suffix = profileInfo?.trim() ? ` (${profileInfo.trim()})` : '';
      currentRole = role;

      if (!cleanBody) continue;
      if (role === 'AGENT') agentTurnCount += 1;
      else if (role === 'USER') customerTurnCount += 1;
      else systemTurnCount += 1;

      normalizedLines.push(`${role}${suffix}: ${cleanBody}`);
      continue;
    }

    // Continuation line for the previous speaker if already labelled
    if (currentRole) {
      normalizedLines.push(withoutTimestamp);
    }
  }

  const normalizedTranscript = normalizedLines.join('\n');

  if (agentTurnCount === 0 && customerTurnCount === 0) {
    return {
      status: 'empty',
      scoreable: false,
      agentTurnCount: 0,
      customerTurnCount: 0,
      systemTurnCount,
      normalizedTranscript: rawSource,
      reason: 'Transcript does not contain recognizable participant turns yet.',
    };
  }

  if (agentTurnCount > 0 && customerTurnCount === 0) {
    return {
      status: 'greeting_only',
      scoreable: false,
      agentTurnCount,
      customerTurnCount: 0,
      systemTurnCount,
      normalizedTranscript,
      reason: 'Incomplete interaction: only the agent greeting was captured with no customer response. At least one customer turn is required for scoring, and your transcript has been retained.',
    };
  }

  if (agentTurnCount === 0 && customerTurnCount > 0) {
    return {
      status: 'customer_only',
      scoreable: false,
      agentTurnCount: 0,
      customerTurnCount,
      systemTurnCount,
      normalizedTranscript,
      reason: 'Incomplete interaction: no agent response was captured. Both participants are required for quality scoring.',
    };
  }

  return {
    status: 'scoreable',
    scoreable: true,
    agentTurnCount,
    customerTurnCount,
    systemTurnCount,
    normalizedTranscript,
    reason: 'Scoreable two-way conversation.',
  };
}
