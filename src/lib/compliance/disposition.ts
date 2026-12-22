/** Agents, dialers and the AI all spell this differently; every spelling must suppress the contact. */
export function isDoNotCall(disposition: string): boolean {
  return /\bdnc\b|do[\s_-]*not[\s_-]*(?:call|contact)/i.test(disposition);
}

const FOLLOW_UP = new Set(['callback requested', 'follow-up required', 'interested']);

export function isFollowUp(disposition: string): boolean {
  return FOLLOW_UP.has(disposition.trim().toLowerCase());
}

// Text the system writes while a call is in progress, as opposed to an outcome
// somebody recorded.
const PLACEHOLDER = /^(?:|completed|recording ingested|dialer accepted|exotel .*|softphone handoff initiated|dialer request (?:initiated|failed)|hangup requested by agent)$/i;

/**
 * The outcome to keep when a provider event arrives. The closing event often
 * lands after the agent's wrap-up and carries only a hangup cause, which must
 * not replace what the agent recorded.
 */
export function resolveDisposition(recorded: string, reported: string, fallback: string): string {
  if (reported) return reported;
  return PLACEHOLDER.test(recorded.trim()) ? fallback : recorded;
}

const FINISHED = new Set(['completed', 'missed', 'no-answer', 'busy', 'failed']);

/** Provider events can arrive out of order: a finished call never goes back to ringing. */
export function resolveCallStatus(recorded: string, reported: string): string {
  if (FINISHED.has(reported)) return reported;
  return FINISHED.has(recorded) || recorded === 'ending' ? recorded : reported;
}
