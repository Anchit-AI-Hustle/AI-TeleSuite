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

export interface ChannelContractResult {
  channel: 'whatsapp' | 'email' | 'sms';
  characterCount: number;
  smsSegments: number;
  encoding: 'gsm7' | 'ucs2' | 'utf8';
  withinRecommendedLimit: boolean;
  warnings: string[];
  htmlFallback?: string;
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
 * Computes channel-specific delivery contract metadata:
 * - SMS GSM-7 (160/153) vs UCS-2 (70/67) segment count
 * - WhatsApp concise length guard (<= 1024 chars)
 * - Email HTML fallback wrapper alongside plain text
 */
export function computeChannelContract(params: {
  channel: 'whatsapp' | 'email' | 'sms';
  subject?: string;
  body: string;
}): ChannelContractResult {
  const { channel, subject = '', body } = params;
  const warnings: string[] = [];
  const characterCount = body.length;

  if (channel === 'sms') {
    const isAsciiGsm = Array.from(body).every((character) => character.charCodeAt(0) <= 0x7f);
    const singleLimit = isAsciiGsm ? 160 : 70;
    const multiLimit = isAsciiGsm ? 153 : 67;
    const smsSegments =
      characterCount <= singleLimit ? 1 : Math.ceil(characterCount / multiLimit);
    if (smsSegments > 1) {
      warnings.push(
        `SMS spans ${smsSegments} segments (${characterCount} chars, ${isAsciiGsm ? 'GSM-7' : 'Unicode'}).`
      );
    }
    return {
      channel,
      characterCount,
      smsSegments,
      encoding: isAsciiGsm ? 'gsm7' : 'ucs2',
      withinRecommendedLimit: smsSegments <= 2,
      warnings,
    };
  }

  if (channel === 'whatsapp') {
    const withinRecommendedLimit = characterCount <= 1024;
    if (!withinRecommendedLimit) {
      warnings.push(`WhatsApp message exceeds 1024 characters (${characterCount}).`);
    }
    return {
      channel,
      characterCount,
      smsSegments: 0,
      encoding: 'utf8',
      withinRecommendedLimit,
      warnings,
    };
  }

  // Email: generate safe HTML fallback
  const esc = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  const htmlFallback = `<!DOCTYPE html><html><body style="font-family:sans-serif;line-height:1.5;color:#1e293b;">${
    subject ? `<h2 style="margin:0 0 12px;">${esc(subject)}</h2>` : ''
  }<p>${esc(body).replace(/\n/g, '<br/>')}</p></body></html>`;

  if (!subject.trim()) {
    warnings.push('Email subject is empty.');
  }

  return {
    channel: 'email',
    characterCount,
    smsSegments: 0,
    encoding: 'utf8',
    withinRecommendedLimit: characterCount <= 4000 && subject.trim().length > 0,
    warnings,
    htmlFallback,
  };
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
