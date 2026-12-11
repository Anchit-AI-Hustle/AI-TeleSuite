import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeChannelContract,
  evaluateOutreachEligibility,
  isWithinCallingWindowIst,
} from '../src/lib/compliance/consent-service.ts';

describe('Centralized Consent & Outreach Eligibility Service', () => {
  it('enforces IST calling window (09:00-21:00 IST)', () => {
    // 2026-12-11T05:30:00Z = 11:00 IST (allowed)
    assert.equal(isWithinCallingWindowIst(Date.parse('2026-12-11T05:30:00.000Z')), true);
    // 2026-12-11T17:30:00Z = 23:00 IST (blocked)
    assert.equal(isWithinCallingWindowIst(Date.parse('2026-12-11T17:30:00.000Z')), false);
  });

  it('blocks opted-out, non-consented, channel-opted-out, and frequency-capped outreach', () => {
    const allowed = evaluateOutreachEligibility({
      channel: 'whatsapp',
      profile: { consent: true, stage: 'qualified', recentContactsLast24h: 1 },
      nowMs: Date.parse('2026-12-11T05:30:00.000Z'),
    });
    assert.equal(allowed.allowed, true);

    const optOut = evaluateOutreachEligibility({
      channel: 'whatsapp',
      profile: { consent: true, stage: 'opted-out', recentContactsLast24h: 0 },
    });
    assert.equal(optOut.allowed, false);

    const channelBlocked = evaluateOutreachEligibility({
      channel: 'email',
      profile: {
        consent: true,
        stage: 'new',
        channelPreferences: { email: false },
      },
    });
    assert.equal(channelBlocked.allowed, false);

    const capped = evaluateOutreachEligibility({
      channel: 'whatsapp',
      profile: {
        consent: true,
        stage: 'new',
        recentContactsLast24h: 3,
        maxContactsPer24h: 3,
      },
    });
    assert.equal(capped.allowed, false);
  });

  it('computes SMS segments, WhatsApp limits, and Email HTML fallback cleanly', () => {
    const smsSingle = computeChannelContract({
      channel: 'sms',
      body: 'Hi! Your ET Prime renewal link is ready.',
    });
    assert.equal(smsSingle.smsSegments, 1);
    assert.equal(smsSingle.encoding, 'gsm7');
    assert.equal(smsSingle.withinRecommendedLimit, true);

    const smsUnicodeMulti = computeChannelContract({
      channel: 'sms',
      body: 'नमस्ते! '.repeat(20),
    });
    assert.equal(smsUnicodeMulti.encoding, 'ucs2');
    assert.ok(smsUnicodeMulti.smsSegments >= 2);

    const email = computeChannelContract({
      channel: 'email',
      subject: 'Your ET Prime Recap',
      body: 'Line 1\nLine 2',
    });
    assert.equal(email.withinRecommendedLimit, true);
    assert.ok(email.htmlFallback?.includes('Your ET Prime Recap'));
    assert.ok(email.htmlFallback?.includes('<br/>'));
  });
});
