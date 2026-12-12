import test from 'node:test';
import assert from 'node:assert/strict';
import { romanizeToEnglishScript } from '../src/lib/romanize.ts';
import { buildVoiceSalesOpeningPair } from '../src/lib/voice-sales-opening.ts';
import { getVoiceLanguage, getVoiceLanguageName, getVoiceLocale, getVoicePreviewText, resolveBrowserVoice } from '../src/lib/voice-profile.ts';
import { splitSpeechChunks } from '../src/lib/device-speech.ts';

test('romanizeToEnglishScript converts Hindi Devanagari into readable Roman script', () => {
  const hindi = 'नमस्ते Anchit, मैं Sana हूँ, एक एआई सहायक।';
  const roman = romanizeToEnglishScript(hindi);
  assert.doesNotMatch(roman, /[\u0900-\u097F]/);
  assert.match(roman, /Anchit/);
  assert.match(roman, /Sana/);
  assert.match(roman, /namaste/i);
});

test('romanizeToEnglishScript converts Tamil, Telugu, and Bengali into Roman script and keeps English unchanged', () => {
  const samples = [
    'வணக்கம், நான் சனா பேசுகிறேன்.',
    'నమస్కారం, నేను సనా మాట్లాడుతున్నాను.',
    'নমস্কার, আমি সানা বলছি।',
  ];
  for (const sample of samples) {
    const roman = romanizeToEnglishScript(sample);
    assert.ok(roman.length > 0);
    assert.doesNotMatch(roman, /[\u0900-\u0D7F]/);
  }

  const english = "Hi Anchit, I'm Sana calling about ET Prime.";
  assert.equal(romanizeToEnglishScript(english), english);
});

test('buildVoiceSalesOpeningPair keeps transcript in Roman script and spokenText in native script', () => {
  const hiPair = buildVoiceSalesOpeningPair({
    agentName: 'Sana',
    userName: 'Anchit',
    brandName: 'The Economic Times',
    productDisplayName: 'ET (ET Prime)',
    language: 'hi',
  });
  assert.doesNotMatch(hiPair.text, /[\u0900-\u097F]/);
  assert.match(hiPair.text, /^Namaste Anchit,/);
  assert.match(hiPair.spokenText, /^नमस्ते Anchit,/);

  for (const lang of ['ta', 'te', 'bn', 'mr']) {
    const pair = buildVoiceSalesOpeningPair({
      agentName: 'Sana',
      userName: 'Anchit',
      productDisplayName: 'ET Prime',
      language: lang,
    });
    assert.doesNotMatch(pair.text, /[\u0900-\u0D7F]/);
    assert.ok(pair.spokenText.length > 0);
  }
});

test('voice-profile supports all languages and localized previews', () => {
  assert.equal(getVoiceLanguage('browser:ta-IN:Lekha'), 'ta');
  assert.equal(getVoiceLanguageName('browser:ta-IN:Lekha'), 'Tamil');
  assert.equal(getVoiceLanguageName('browser:es-ES:Monica'), 'Spanish');
  assert.match(getVoicePreviewText('browser:ta-IN:Lekha'), /வணக்கம்/);
  assert.match(getVoicePreviewText('browser:es-ES:Monica'), /Hola/);
});

test('splitSpeechChunks splits Hindi sentences on Devanagari danda', () => {
  const longHindi = `${'यह पहला वाक्य है। '.repeat(8)}यह दूसरा वाक्य है।`;
  const chunks = splitSpeechChunks(longHindi, 120);
  assert.ok(chunks.length >= 2);
  assert.ok(chunks.every((c) => c.length <= 120));
});
