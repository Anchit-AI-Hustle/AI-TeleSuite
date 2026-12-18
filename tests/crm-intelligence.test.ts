import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_PRODUCTS,
  mergeWithDefaultProducts,
  findDuplicateProduct,
  getCrossSellRecommendations,
} from '../src/lib/products/catalog.ts';
import {
  scoreLeadPriority,
  detectOperationalAnomalies,
  type CrmLeadRecord,
} from '../src/lib/crm/intelligence.ts';
import {
  extractGoogleDriveFolderId,
  buildDriveDownloadUrl,
  parseDialerFeedPayload,
} from '../src/lib/automation/drive-parser.ts';

describe('Product Intelligence & Cross-Sell Catalog', () => {
  it('merges custom products while preserving all default verticals', () => {
    const merged = mergeWithDefaultProducts([
      {
        name: 'ET',
        displayName: 'ET Prime Custom',
        description: 'Custom ET description',
        customerCohorts: ['Custom Cohort'],
      },
      {
        name: 'CustomVertical',
        displayName: 'Custom Vertical',
        description: 'New vertical',
      },
    ]);

    const et = merged.find((p) => p.name === 'ET');
    assert.ok(et);
    assert.equal(et.displayName, 'ET Prime Custom');
    assert.deepEqual(et.customerCohorts, ['Custom Cohort']);
    assert.ok(merged.some((p) => p.name === 'timeshealth'));
    assert.ok(!merged.some((p) => p.name === 'timeshealth-yoga'));
    assert.ok(merged.some((p) => p.name === 'parwah'));
    assert.ok(merged.some((p) => p.name === 'CustomVertical'));
  });

  it('enforces strictly unique products and migrates legacy Yoga by TimesHealth+ alias into Times Health+', () => {
    const merged = mergeWithDefaultProducts([
      {
        name: 'timeshealth-yoga',
        displayName: 'Yoga by TimesHealth+',
        description: 'Legacy yoga record',
        salesPlans: ['Legacy Yoga Plan'],
      },
      {
        name: 'et',
        displayName: 'ET (ET Prime)',
        description: 'Case duplicate',
      },
      {
        name: 'times-health+',
        displayName: 'Times Health+',
        description: 'Display name duplicate',
      },
      {
        name: 'custom-one',
        displayName: 'Custom Brand',
        description: 'First custom',
      },
      {
        name: 'custom-one-dup',
        displayName: 'custom brand',
        description: 'Duplicate displayName custom',
      },
    ]);

    const names = merged.map((p) => p.name.toLowerCase());
    assert.equal(new Set(names).size, names.length, 'Product names must be unique');
    const displayNames = merged.map((p) => p.displayName.trim().toLowerCase());
    assert.equal(new Set(displayNames).size, displayNames.length, 'Display names must be unique');
    assert.ok(!merged.some((p) => p.name === 'timeshealth-yoga'));
    const timesHealth = merged.find((p) => p.name === 'timeshealth');
    assert.ok(timesHealth);
    assert.ok(timesHealth.salesPlans?.includes('Legacy Yoga Plan'));
    assert.equal(merged.filter((p) => p.displayName.toLowerCase() === 'custom brand').length, 1);

    // Duplicate detection on add/edit
    assert.ok(findDuplicateProduct(merged, { displayName: 'Times Health+' }));
    assert.ok(findDuplicateProduct(merged, { displayName: 'Yoga by TimesHealth+' }));
    assert.ok(findDuplicateProduct(merged, { displayName: 'et (et prime)' }));
    assert.equal(findDuplicateProduct(merged, { displayName: 'Times Health+' }, 'timeshealth'), undefined);
    assert.equal(findDuplicateProduct(merged, { displayName: 'Brand New Offering' }), undefined);
  });

  it('recommends cross-sells with trigger signal matching and enforces suppression rules', () => {
    const recs = getCrossSellRecommendations('ET', {
      consent: true,
      stage: 'qualified',
      notes: 'Interested in corporate marathon running and fitness',
    });
    assert.ok(recs.length >= 1);
    const marathonRec = recs.find((r) => r.targetProduct === 'times-marathon');
    assert.ok(marathonRec);
    assert.equal(marathonRec.suppressed, false);
    assert.ok(marathonRec.matchedSignals.includes('marathon'));

    // Suppress when opted out
    const suppressedOptOut = getCrossSellRecommendations('ET', {
      consent: false,
      stage: 'opted-out',
    });
    assert.ok(suppressedOptOut.every((r) => r.suppressed));

    // Suppress when unresolved support issue exists
    const suppressedSupport = getCrossSellRecommendations('ET', {
      consent: true,
      hasUnresolvedSupportIssue: true,
    });
    assert.ok(suppressedSupport.every((r) => r.suppressed));

    // Suppress specific product if customer already holds it
    const suppressedOwned = getCrossSellRecommendations('ET', {
      consent: true,
      existingProducts: ['timeshealth'],
    });
    const thRec = suppressedOwned.find((r) => r.targetProduct === 'timeshealth');
    assert.equal(thRec?.suppressed, true);
  });
});

describe('CRM Lead Priority Scoring & Anomaly Detection', () => {
  const now = Date.parse('2026-12-10T12:00:00Z');

  it('suppresses non-consented or opted-out leads', () => {
    const lead: CrmLeadRecord = {
      id: 'l1',
      name: 'Rohan Sharma',
      phone: '+919876543210',
      product: 'ET',
      source: 'web',
      consent: false,
      stage: 'opted-out',
      notes: '',
      details: { cohort: 'Payment Dropoff' },
    };
    const res = scoreLeadPriority(lead, now);
    assert.equal(res.score, 0);
    assert.equal(res.tier, 'Suppressed');
    assert.equal(res.recommendedQueue, 'DNC / Consent Required');
  });

  it('prioritizes Payment Dropoff + overdue follow-up as Hot in Payment Recovery', () => {
    const lead: CrmLeadRecord = {
      id: 'l2',
      name: 'Anita Verma',
      phone: '+919876543211',
      product: 'ET',
      source: 'checkout',
      consent: true,
      stage: 'qualified',
      notes: 'Dropped at payment page',
      updated_at: '2026-12-10T10:00:00Z',
      details: {
        cohort: 'Payment Dropoff',
        followUpAt: '2026-12-10T09:00:00Z',
        email: 'anita@example.com',
        city: 'Mumbai',
        language: 'English',
        plan: '1-Year',
        profession: 'Director',
      },
    };
    const res = scoreLeadPriority(lead, now);
    assert.equal(res.tier, 'Hot');
    assert.ok(res.score >= 85);
    assert.equal(res.recommendedQueue, 'Payment Recovery');
  });

  it('detects wrong leads, missing fields, consent mismatches, overdue follow-ups, and dialer stagnation', () => {
    const leads: CrmLeadRecord[] = [
      {
        id: 'bad-1',
        name: 'test',
        phone: '123',
        product: 'ET',
        source: 'import',
        consent: true,
        stage: 'new',
        notes: '',
        details: { email: 'not-an-email' },
      },
      {
        id: 'missing-1',
        name: 'Priya Nair',
        phone: '+919811112222',
        product: 'TOI',
        source: 'web',
        consent: true,
        stage: 'contacted',
        notes: '',
        details: {},
      },
      {
        id: 'consent-1',
        name: 'Vikram Rao',
        phone: '+919822223333',
        product: 'timeshealth',
        source: 'web',
        consent: false,
        stage: 'qualified',
        notes: '',
        details: { cohort: 'Renewal', city: 'Delhi', followUpAt: '2026-12-09T10:00:00Z' },
      },
    ];

    const anomalies = detectOperationalAnomalies({
      leads,
      recentCallCount24h: 0,
      failedIngestionJobs24h: 2,
      lastCallAt: null,
      stagnationHoursThreshold: 24,
      nowMs: now,
    });

    const categories = new Set(anomalies.map((a) => a.category));
    assert.ok(categories.has('wrong_lead'));
    assert.ok(categories.has('missing_lead_info'));
    assert.ok(categories.has('consent_mismatch'));
    assert.ok(categories.has('overdue_followup'));
    assert.ok(categories.has('dialer_stagnation'));
    assert.ok(categories.has('ingestion_failure'));
  });
});

describe('Drive Folder & Dialer Feed Parser', () => {
  it('extracts Google Drive folder IDs from URLs and raw IDs', () => {
    assert.equal(
      extractGoogleDriveFolderId('https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz?usp=sharing'),
      '1AbCdEfGhIjKlMnOpQrStUvWxYz'
    );
    assert.equal(
      extractGoogleDriveFolderId('https://drive.google.com/open?id=1AbCdEfGhIjKlMnOpQrStUvWxYz'),
      '1AbCdEfGhIjKlMnOpQrStUvWxYz'
    );
    assert.equal(
      extractGoogleDriveFolderId('1AbCdEfGhIjKlMnOpQrStUvWxYz'),
      '1AbCdEfGhIjKlMnOpQrStUvWxYz'
    );
    assert.equal(extractGoogleDriveFolderId('not a valid id'), null);
    assert.equal(
      buildDriveDownloadUrl('file123'),
      'https://drive.google.com/uc?export=download&id=file123'
    );
  });

  it('parses dialer JSON payloads across common field conventions', () => {
    const parsed = parseDialerFeedPayload({
      calls: [
        {
          call_id: 'c-101',
          recording_url: 'https://cdn.dialer.local/calls/c-101.mp3',
          customerNumber: '+919876543210',
          agent: 'Riya',
          fileName: 'call_101.mp3',
        },
        {
          id: 'c-102',
          audioUrl: 'invalid-url',
        },
      ],
    });

    assert.equal(parsed.length, 1);
    assert.equal(parsed[0].externalFileId, 'c-101');
    assert.equal(parsed[0].callerPhone, '+919876543210');
    assert.equal(parsed[0].agentName, 'Riya');
  });

  it('includes all unique configured verticals in DEFAULT_PRODUCTS', () => {
    const names = new Set(DEFAULT_PRODUCTS.map((p) => p.name));
    assert.equal(names.size, DEFAULT_PRODUCTS.length);
    for (const expected of [
      'ET',
      'TOI',
      'timeshealth',
      'times-marathon',
      'parwah',
      'loosenup',
      'General',
    ]) {
      assert.ok(names.has(expected), `Missing default product: ${expected}`);
    }
    assert.ok(!names.has('timeshealth-yoga'), 'timeshealth-yoga should be consolidated into timeshealth');
  });
});


import { test as regressionTest } from "node:test";
regressionTest("pitch form can retrieve cross-sell suggestions without customer context", () => {
  const suggestions = getCrossSellRecommendations("ET");
  assert.ok(Array.isArray(suggestions));
  assert.ok(suggestions.length > 0);
});
