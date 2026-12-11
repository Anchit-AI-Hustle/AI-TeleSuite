export type OutreachChannel = 'call' | 'whatsapp' | 'email' | 'sms';

export interface ConsentProfile {
  consent: boolean;
  stage?: string;
  channelPreferences?: Partial<Record<OutreachChannel, boolean>>;
  doNotContact?: boolean;
  recentContactsLast24h?: number;
  maxContactsPer24h?: number;
}

export interface EligibilityCheckResult {
  allowed: boolean;
  reasons: string[];
  checkedAt: string;
}

/**
 * Checks whether current time (or provided UTC ms) falls within permitted
 * commercial telecalling hours in IST (09:00 to 21:00 IST).
 */
export function isWithinCallingWindowIst(nowMs: number = Date.now()): boolean {
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const istDate = new Date(nowMs + istOffsetMs);
  const hour = istDate.getUTCHours();
  return hour >= 9 && hour < 21;
}

/**
 * Centralized consent, DNC, calling-window, and frequency-cap gate
 * evaluated before queue assignment, call initiation, or message dispatch.
 */
export function evaluateOutreachEligibility(params: {
  channel: OutreachChannel;
  profile: ConsentProfile;
  nowMs?: number;
  enforceCallingWindow?: boolean;
}): EligibilityCheckResult {
  const { channel, profile, nowMs = Date.now(), enforceCallingWindow = true } = params;
  const reasons: string[] = [];

  if (profile.doNotContact || profile.stage === 'opted-out') {
    reasons.push('Customer is marked Do Not Contact or opted-out.');
  }

  if (!profile.consent) {
    reasons.push('Active customer outreach consent is missing.');
  }

  if (
    profile.channelPreferences &&
    profile.channelPreferences[channel] === false
  ) {
    reasons.push(`Customer has opted out of ${channel} communications.`);
  }

  const maxPer24h = profile.maxContactsPer24h ?? 3;
  const recent24h = profile.recentContactsLast24h ?? 0;
  if (recent24h >= maxPer24h) {
    reasons.push(`24-hour frequency cap reached (${recent24h}/${maxPer24h}).`);
  }

  if (channel === 'call' && enforceCallingWindow && !isWithinCallingWindowIst(nowMs)) {
    reasons.push('Outside permitted calling window (09:00–21:00 IST).');
  }

  return {
    allowed: reasons.length === 0,
    reasons,
    checkedAt: new Date(nowMs).toISOString(),
  };
}
