import assert from 'node:assert/strict';
import { test } from 'node:test';
import { computeChannelContract } from '../src/lib/compliance/consent-service.ts';
import { validateExternalDbUrl } from '../src/lib/crm/db-connector.ts';
import { localSpeechUrl } from '../src/lib/local-speech.ts';

const sms = (body: string) => computeChannelContract({ channel: 'sms', body });

test('SMS length follows GSM-7, not ASCII', () => {
  assert.equal(sms('é'.repeat(160)).encoding, 'gsm7');
  assert.equal(sms('é'.repeat(160)).smsSegments, 1);
  assert.equal(sms('€'.repeat(80)).smsSegments, 1, 'extension characters take two places');
  assert.equal(sms('€'.repeat(81)).smsSegments, 2);
  assert.equal(sms('`').encoding, 'ucs2', 'ASCII, but not in GSM-7');
  assert.equal(sms('₹'.repeat(70)).smsSegments, 1);
  assert.equal(sms('₹'.repeat(71)).smsSegments, 2);
});

test('external database links refuse every private address form', () => {
  for (const host of ['localhost', '127.0.0.1', '10.1.2.3', '[::1]', '[fd00::1]', '[::ffff:10.0.0.1]', 'db.internal']) {
    assert.equal(validateExternalDbUrl(`https://${host}/x`, 'rest_json').ok, false, host);
  }
  assert.equal(validateExternalDbUrl('https://api.example.com/x', 'rest_json').ok, true);
});

test('only a developer machine is asked for a local speech model', () => {
  assert.equal(localSpeechUrl('localhost'), 'http://127.0.0.1:8000');
  assert.equal(localSpeechUrl('ai-tele-suite.anchit-tandon.com'), null);
  assert.equal(localSpeechUrl(undefined), null);
});
