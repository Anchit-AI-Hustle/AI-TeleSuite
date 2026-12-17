import test from 'node:test';
import assert from 'node:assert/strict';
import { isDeviceVoiceProfile } from '../src/lib/device-speech.ts';

test('browser voice profiles remain device voices', () => {
  assert.equal(isDeviceVoiceProfile('browser:en-IN:voice-uri'), true);
});

test('portable locale profiles remain device voices', () => {
  assert.equal(isDeviceVoiceProfile('locale:hi-IN'), true);
  assert.equal(isDeviceVoiceProfile('locale:en-IN:female'), true);
});

test('named cloud profiles are not mistaken for device voices', () => {
  assert.equal(isDeviceVoiceProfile('en-IN-Wavenet-A'), false);
  assert.equal(isDeviceVoiceProfile('en-US-Neural2-C'), false);
});
