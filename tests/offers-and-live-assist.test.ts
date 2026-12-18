import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_OFFER_SCHEMES,
  getVerifiedOffersForContext,
  mergeOffersWithDefaults,
  formatVerifiedOffersForPrompt,
  type OfferScheme,
} from '../src/lib/crm/offers.ts';
import { analyzeLiveTranscriptSignals } from '../src/lib/crm/live-assist.ts';
import { buildTeamCoachingGuide } from '../src/lib/crm/team-coaching.ts';

describe('Verified B2B & B2C Offers Engine', () => {
  it('filters offers strictly by canonical product, segment, seat slab, and expiry', () => {
    const customOffers: OfferScheme[] = [
      {
        id: 'expired-et',
        product: 'ET',
        code: 'ET-EXPIRED',
        title: 'Old Expired Promo',
        segment: 'B2C',
        planTier: '1-Year',
        discountSummary: 'Expired promo',
        cohortEligibility: [],
        validTo: '2025-01-01',
        scriptTalkingPoint: 'Expired',
        terms: 'Expired',
        active: true,
      },
      {
        id: 'inactive-et',
        product: 'ET',
        code: 'ET-INACTIVE',
        title: 'Inactive Promo',
        segment: 'B2C',
        planTier: '1-Year',
        discountSummary: 'Inactive promo',
        cohortEligibility: [],
        scriptTalkingPoint: 'Inactive',
        terms: 'Inactive',
        active: false,
      },
    ];
    const all = mergeOffersWithDefaults(customOffers);
    const now = Date.parse('2026-12-18T00:00:00Z');

    // B2C ET should exclude B2B corporate slab, expired, and inactive offers
    const b2c = getVerifiedOffersForContext({
      offers: all,
      product: 'ET',
      segment: 'B2C',
      cohort: 'Payment Dropoff',
      nowMs: now,
    });
    assert.ok(b2c.approvedOffers.length >= 1);
    assert.ok(b2c.approvedOffers.every((o) => o.segment !== 'B2B'));
    assert.ok(!b2c.approvedOffers.some((o) => o.code === 'ET-EXPIRED' || o.code === 'ET-INACTIVE'));
    assert.ok(b2c.blockedOffers.some((b) => b.offer.code === 'ET-EXPIRED'));

    // B2B ET with 25 seats matches corporate licensing; 2 seats is blocked by minSeats=5
    const b2bLarge = getVerifiedOffersForContext({
      offers: all,
      product: 'ET',
      segment: 'B2B',
      seats: 25,
      nowMs: now,
    });
    assert.ok(b2bLarge.approvedOffers.some((o) => o.code === 'ET-B2B-CORP'));

    const b2bTooSmall = getVerifiedOffersForContext({
      offers: all,
      product: 'ET',
      segment: 'B2B',
      seats: 2,
      nowMs: now,
    });
    assert.ok(!b2bTooSmall.approvedOffers.some((o) => o.code === 'ET-B2B-CORP'));
    assert.ok(b2bTooSmall.blockedOffers.some((b) => b.offer.code === 'ET-B2B-CORP'));

    // Legacy timeshealth-yoga alias resolves cleanly to timeshealth offers
    const yogaAlias = getVerifiedOffersForContext({
      offers: DEFAULT_OFFER_SCHEMES,
      product: 'timeshealth-yoga',
      segment: 'B2C',
      nowMs: now,
    });
    assert.ok(yogaAlias.approvedOffers.some((o) => o.code === 'TH-YOGA-BUNDLE'));
    assert.match(formatVerifiedOffersForPrompt(yogaAlias.approvedOffers), /TH-YOGA-BUNDLE/);
  });
});

describe('Live Agent Assist Signal & Compliance Analyzer', () => {
  it('tracks script stages, detects objections, and flags compliance risks & high talk ratio', () => {
    const transcript = [
      'Agent: Hello, calling from ET Prime. Is now a good time for a quick minute?',
      'Agent: What are you looking to track with Stock Reports Plus and our annual corporate seat plan with GST invoice? I can also guarantee 100% profit on your stocks if you join right now and let me keep explaining every single feature we have in detail across multiple sectors.',
      'Customer: Price is too high right now, please send details on WhatsApp.',
    ].join('\n');

    const signals = analyzeLiveTranscriptSignals(transcript, 'B2B', 'ET (ET Prime)');
    assert.ok(signals.adherencePct >= 66);
    assert.ok(signals.detectedObjections.some((o) => o.type === 'price'));
    assert.ok(signals.detectedObjections.some((o) => o.type === 'send_info'));
    assert.ok(signals.complianceAlerts.some((a) => /Never guarantee investment/i.test(a)));
    assert.ok(signals.agentTalkRatioPct !== null && signals.agentTalkRatioPct > 70);
    assert.ok(signals.complianceAlerts.some((a) => /Talk Ratio Alert/i.test(a)));
  });
});

describe('AI Calling Team Efficiency & Coaching Guide', () => {
  it('classifies agents into performance tiers with actionable coaching suggestions', () => {
    const cards = buildTeamCoachingGuide([
      {
        agentName: 'Riya',
        totalCalls: 40,
        connectedCalls: 24,
        connectRatePct: 60,
        avgDurationSeconds: 185,
        salesClosed: 8,
        followUps: 6,
        scoredCalls: 10,
        avgAiScore: 4.5,
      },
      {
        agentName: 'Vikram',
        totalCalls: 30,
        connectedCalls: 8,
        connectRatePct: 27,
        avgDurationSeconds: 32,
        salesClosed: 0,
        followUps: 4,
        scoredCalls: 5,
        avgAiScore: 2.9,
      },
      {
        agentName: 'NewJoiner',
        totalCalls: 1,
        connectedCalls: 1,
        connectRatePct: 100,
        avgDurationSeconds: 90,
        salesClosed: 0,
        followUps: 0,
        scoredCalls: 0,
        avgAiScore: null,
      },
    ]);

    assert.equal(cards[0].efficiencyTier, 'Top Performer');
    assert.equal(cards[1].efficiencyTier, 'Needs Coaching');
    assert.ok(cards[1].actionableSuggestions.length >= 3);
    assert.equal(cards[2].efficiencyTier, 'Insufficient Data');
  });
});
