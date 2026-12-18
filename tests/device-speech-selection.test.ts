import test from 'node:test';
import assert from 'node:assert/strict';
import { isDeviceVoiceProfile } from '../src/lib/device-speech.ts';
import { getVoiceLocale, getVoiceLanguage, getVoicePreviewText, inferVoiceGender } from '../src/lib/voice-profile.ts';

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

test('Maya2 profiles use the server-side local model rather than browser speech', () => {
  assert.equal(isDeviceVoiceProfile('maya2:hi'), false);
  assert.equal(getVoiceLocale('maya2:ta:Ahana'), 'ta');
  assert.equal(getVoiceLanguage('maya2:ta:Ahana'), 'ta');
  assert.equal(inferVoiceGender('maya2:hi:Ahana'), 'female');
  assert.equal(inferVoiceGender('maya2:hi:Siddhant'), 'male');
  assert.match(getVoicePreviewText('maya2:hi'), /नमस्ते/);
});
