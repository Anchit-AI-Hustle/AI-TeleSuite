import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildVoiceSalesOpening, getVoiceSalesLanguage } from '../src/lib/voice-sales-opening.ts';

const call = { agentName: 'Sana', userName: 'Anchit', brandName: 'Economic Times', productDisplayName: 'ET Prime' };

test('voice sales opens without a pitch and asks for permission', () => {
  assert.equal(
    buildVoiceSalesOpening(call),
    "Hi Anchit, I'm Sana, an AI assistant with Economic Times. I'm calling about ET Prime. Is now a good time to talk?",
  );
});

test('voice sales uses Hindi for a Hindi voice', () => {
  assert.equal(getVoiceSalesLanguage('en-IN-Wavenet-A'), 'en');
  const language = getVoiceSalesLanguage('hi-IN-Wavenet-A');
  assert.equal(language, 'hi');
  assert.match(buildVoiceSalesOpening({ ...call, language }), /^नमस्ते Anchit,.*एआई सहायक.*ET Prime.*बात कर सकते हैं\?$/);
});

test('voice sales handles blank names and repeated brand names naturally', () => {
  assert.equal(
    buildVoiceSalesOpening({ productDisplayName: 'ET Prime', brandName: ' et prime ', agentName: ' ', userName: ' ' }),
    "Hi, I'm an AI assistant. I'm calling about ET Prime. Is now a good time to talk?",
  );
});
