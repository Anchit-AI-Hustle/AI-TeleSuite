import assert from 'node:assert/strict';
import { test } from 'node:test';
import { browserVoiceId, findBrowserVoice, getVoiceLanguage, getVoiceLocale, getVoicePreviewText } from '../src/lib/voice-profile.ts';
import { prepareVoiceCallReview } from '../src/lib/transcript/voice-call-review.ts';

test('browser voices sharing a language and name are selected by identity', () => {
  const first = { voiceURI: 'provider:first', name: 'Hindi voice', lang: 'hi-IN', localService: true };
  const second = { ...first, voiceURI: 'provider:second' };
  const selected = browserVoiceId(second);
  assert.equal(findBrowserVoice([first, second], selected), second);
  assert.equal(findBrowserVoice([first], selected), undefined);
  assert.equal(getVoiceLocale(selected), 'hi-IN');
  assert.equal(getVoiceLanguage(selected), 'hi');
  assert.match(getVoicePreviewText(selected), /नमस्ते/);
  assert.equal(getVoiceLocale('en-US-Wavenet-D'), 'en-US');
});

test('opening-only calls score observed opening checks without a full-call score', () => {
  const { assessment, review } = prepareVoiceCallReview(
    "AGENT: Hi, I'm an AI assistant calling about ET Prime. Is now a good time to talk?",
  );
  assert.equal(assessment.customerTurnCount, 0);
  assert.equal(review.status, 'opening_only');
  assert.equal(review.openingChecks?.filter(check => check.observed).length, 3);
  assert.match(review.feedback, /unobserved/);
  assert.ok(!('overallScore' in review));
});

test('opening checks do not award unobserved behaviours', () => {
  const { review } = prepareVoiceCallReview('AGENT: Hello.');
  assert.equal(review.openingChecks?.filter(check => check.observed).length, 0);
});

test('two-way, customer-only and empty captures get distinct feedback', () => {
  assert.equal(prepareVoiceCallReview('AGENT: Hello.\nUSER: Please help.').review.status, 'pending');
  assert.equal(prepareVoiceCallReview('USER: Hello?').review.status, 'customer_only');
  assert.equal(prepareVoiceCallReview('SYSTEM: Hold music').review.status, 'no_evidence');
  assert.equal(prepareVoiceCallReview(undefined).review.status, 'no_evidence');
  assert.equal(prepareVoiceCallReview('Malformed export', [{ id: '1', speaker: 'AI', text: 'Hi!', timestamp: '' }]).review.status, 'opening_only');
});
