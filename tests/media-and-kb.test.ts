import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeAudioMimeType,
  isSupportedAudioFile,
  parseDataUri,
  resolveGeminiAudioReference,
  INLINE_MEDIA_SIZE_LIMIT_BYTES,
} from '../src/ai/utils/media.ts';
import {
  DEFAULT_KNOWLEDGE_BASE,
  mergeWithDefaultKnowledgeBase,
} from '../src/lib/knowledge-base/defaults.ts';
import { DEFAULT_PRODUCT_NAMES } from '../src/lib/products/catalog.ts';

describe('Audio & MP4 Container Format Support', () => {
  it('accepts browser-reported video/mp4 and strips codec parameters', () => {
    assert.equal(normalizeAudioMimeType('video/mp4', 'call.mp4'), 'video/mp4');
    assert.equal(
      normalizeAudioMimeType('audio/webm;codecs=opus', 'recording.webm'),
      'audio/webm'
    );
    assert.equal(normalizeAudioMimeType('audio/x-m4a', 'call.m4a'), 'audio/mp4');
    assert.equal(normalizeAudioMimeType('audio/mp3', 'call.mp3'), 'audio/mpeg');
    assert.equal(
      normalizeAudioMimeType('application/octet-stream', 'call-recording.mp4'),
      'video/mp4'
    );
  });

  it('validates all supported audio and container extensions', () => {
    const supported = [
      ['video/mp4', 'call.mp4'],
      ['audio/mp4', 'call.m4a'],
      ['audio/mpeg', 'call.mp3'],
      ['audio/wav', 'call.wav'],
      ['audio/webm;codecs=opus', 'call.webm'],
      ['audio/flac', 'call.flac'],
      ['audio/ogg', 'call.ogg'],
      ['audio/aac', 'call.aac'],
      ['audio/opus', 'call.opus'],
      ['audio/amr', 'call.amr'],
      ['video/3gpp', 'call.3gp'],
      ['video/quicktime', 'call.mov'],
    ];

    for (const [mime, name] of supported) {
      assert.equal(
        isSupportedAudioFile(mime, name),
        true,
        `Expected ${mime} (${name}) to be supported`
      );
    }

    assert.equal(isSupportedAudioFile('text/plain', 'notes.txt'), false);
    assert.equal(isSupportedAudioFile('application/pdf', 'deck.pdf'), false);
  });

  it('parses data:video/mp4 and data:audio/webm;codecs=opus URIs cleanly', () => {
    const sampleBase64 = Buffer.from('mock-mp4-audio-payload').toString('base64');
    const mp4Parsed = parseDataUri(`data:video/mp4;base64,${sampleBase64}`, 'call.mp4');
    assert.equal(mp4Parsed.mimeType, 'video/mp4');
    assert.ok(mp4Parsed.sizeInBytes > 0);

    const opusParsed = parseDataUri(
      `data:audio/webm;codecs=opus;base64,${sampleBase64}`,
      'voice.webm'
    );
    assert.equal(opusParsed.mimeType, 'audio/webm');
  });
});

describe('Knowledge Base & Training Material Completeness', () => {
  it('provides Product Description and Training Material for all 8 default products', () => {
    for (const productName of DEFAULT_PRODUCT_NAMES) {
      const entries = DEFAULT_KNOWLEDGE_BASE.filter((e) => e.product === productName);
      assert.ok(
        entries.some((e) => e.category === 'Product Description'),
        `Missing Product Description KB entry for ${productName}`
      );
      assert.ok(
        entries.some((e) => e.category === 'Training Material'),
        `Missing Training Material entry for ${productName}`
      );
      if (productName !== 'General') {
        assert.ok(
          entries.some((e) => e.category === 'Pitch'),
          `Missing Pitch KB entry for ${productName}`
        );
        assert.ok(
          entries.some((e) => e.category === 'Pricing'),
          `Missing Pricing KB entry for ${productName}`
        );
        assert.ok(
          entries.some((e) => e.category === 'Rebuttals'),
          `Missing Rebuttals KB entry for ${productName}`
        );
      }
    }
  });

  it('merges custom KB entries without losing any default product entries', () => {
    const merged = mergeWithDefaultKnowledgeBase([
      {
        id: 'custom-1',
        name: 'Custom Q4 Offer',
        type: 'text/plain',
        size: 20,
        product: 'ET',
        category: 'Pricing',
        uploadDate: '2026-12-10T00:00:00.000Z',
        textContent: 'Special Q4 corporate offer',
        isTextEntry: true,
      },
    ]);
    assert.equal(merged.length, DEFAULT_KNOWLEDGE_BASE.length + 1);
    assert.ok(merged.some((e) => e.id === 'custom-1'));
  });
});

import { validateProductOffers } from '../src/lib/products/catalog.ts';
import {
  redactSensitiveData,
  computeClosedLoopMetrics,
} from '../src/lib/crm/intelligence.ts';

describe('Sales Intelligence Layer Safeguards', () => {
  it('blocks expired and conflicting product offers while preserving valid offers', () => {
    const product = {
      name: 'ET',
      displayName: 'ET (ET Prime)',
      description: 'Test',
      eligibleOffers: [
        {
          code: 'ET-ACTIVE',
          title: 'Active Renewal',
          eligibility: 'Expired Users',
          discountSummary: '20% off',
        },
        {
          code: 'ET-EXPIRED',
          title: 'Old Offer',
          eligibility: 'New',
          discountSummary: '50% off',
          expiresAt: '2020-01-01T00:00:00.000Z',
        },
        {
          code: 'ET-CONFLICT',
          title: 'Conflicting Offer',
          eligibility: 'Renewal',
          discountSummary: '30% off',
          conflictsWith: ['ET-ACTIVE'],
        },
      ],
    };

    const res = validateProductOffers(product, Date.parse('2026-12-11T00:00:00.000Z'));
    assert.equal(res.approvedOffers.length, 1);
    assert.equal(res.approvedOffers[0].code, 'ET-ACTIVE');
    assert.equal(res.blockedOffers.length, 2);
    assert.ok(res.blockedOffers.some((b) => b.code === 'ET-EXPIRED'));
    assert.ok(res.blockedOffers.some((b) => b.code === 'ET-CONFLICT'));
  });

  it('redacts sensitive PII and computes closed-loop incremental contribution using consented leads only', () => {
    const redacted = redactSensitiveData('Card 4111 2222 3333 4444 OTP: 981234 PAN ABCDE1234F');
    assert.ok(!redacted.includes('4111'));
    assert.ok(!redacted.includes('981234'));
    assert.ok(!redacted.includes('ABCDE1234F'));

    const metrics = computeClosedLoopMetrics({
      leads: [
        { id: 'l1', name: 'A', phone: '+919811111111', product: 'ET', source: 'Web', consent: true, stage: 'won', notes: '' },
        { id: 'l2', name: 'B', phone: '+919822222222', product: 'ET', source: 'Web', consent: false, stage: 'new', notes: '' },
      ],
      events: [
        { kind: 'order', lead_id: 'l1', detail: { amount: 2499 } },
        { kind: 'renewal', lead_id: 'l1', detail: { amount: 1999 } },
        { kind: 'refund', lead_id: 'l1', detail: { amount: 500 } },
        { kind: 'order', lead_id: 'l2', detail: { amount: 9999 } },
      ],
      jobs: [
        { overall_score: 8.5, analysis_json: { needsQaReview: false } },
        { overall_score: 5.0, analysis_json: { needsQaReview: true } },
      ],
    });

    assert.equal(metrics.consentedLeadsCount, 1);
    assert.equal(metrics.conversionRatePct, 100);
    assert.equal(metrics.netIncrementalContribution, 3998);
    assert.equal(metrics.qaCalibration.totalScored, 2);
    assert.equal(metrics.qaCalibration.needsReviewCount, 1);
  });
});

describe('Recording links and large recordings', () => {
  const realFetch = globalThis.fetch;
  const wav = Buffer.concat([Buffer.from('RIFF\0\0\0\0WAVEfmt '), Buffer.alloc(64)]);

  it('sends a linked recording with its real type, even when the host calls it octet-stream', async () => {
    globalThis.fetch = (() =>
      Promise.resolve(new Response(wav, { headers: { 'content-type': 'application/octet-stream' } }))) as typeof fetch;
    try {
      const ref = await resolveGeminiAudioReference('https://cdn.example.com/recording?id=7');
      assert.equal(ref.contentType, 'audio/wav');
      assert.equal(ref.url, `data:audio/wav;base64,${wav.toString('base64')}`);
    } finally { globalThis.fetch = realFetch; }
  });

  it('refuses a web page posing as a recording, and private addresses', async () => {
    globalThis.fetch = (() =>
      Promise.resolve(new Response('<html>sign in</html>', { headers: { 'content-type': 'text/html' } }))) as typeof fetch;
    try {
      await assert.rejects(resolveGeminiAudioReference('https://cdn.example.com/a'), /did not return an audio file/);
      await assert.rejects(resolveGeminiAudioReference('https://127.0.0.1/a.mp3'), /public https/);
    } finally { globalThis.fetch = realFetch; }
  });

  it('uploads large audio with the documented resumable protocol', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    process.env.GOOGLE_API_KEY = 'test-key';
    globalThis.fetch = ((url: string, init?: RequestInit) => {
      calls.push({ url, init });
      if (calls.length === 1) return Promise.resolve(new Response('', { headers: { 'x-goog-upload-url': 'https://up.example/1' } }));
      if (calls.length === 2) return Promise.resolve(Response.json({ file: { uri: 'https://files.example/v1beta/files/a', name: 'files/a' } }));
      return Promise.resolve(Response.json({ name: 'files/a', state: 'ACTIVE' }));
    }) as typeof fetch;
    try {
      const ref = await resolveGeminiAudioReference(`data:audio/wav;base64,${wav.toString('base64')}`, { inlineSizeLimitBytes: 10 });
      assert.deepEqual(ref, { url: 'https://files.example/v1beta/files/a', contentType: 'audio/wav' });
      const start = new Headers(calls[0].init?.headers);
      assert.equal(start.get('x-goog-upload-command'), 'start');
      assert.equal(start.get('x-goog-upload-header-content-type'), 'audio/wav');
      assert.equal(start.get('x-goog-upload-header-content-length'), String(wav.length));
      const send = new Headers(calls[1].init?.headers);
      assert.equal(calls[1].url, 'https://up.example/1');
      assert.equal(send.get('x-goog-upload-command'), 'upload, finalize');
      assert.equal(send.get('x-goog-upload-offset'), '0');
    } finally { globalThis.fetch = realFetch; delete process.env.GOOGLE_API_KEY; }
  });

  it('keeps inline audio under the 20 MB request cap after base64', () => {
    assert.ok((INLINE_MEDIA_SIZE_LIMIT_BYTES * 4) / 3 < 19 * 1024 * 1024);
  });
});
