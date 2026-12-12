import { test } from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { extractJson, coerceJsonForSchema } from '../src/ai/genkit.ts';
import {
  parseLocaleFromProfile,
  selectCompatibleVoice,
  splitSpeechChunks,
  warmUpDeviceSpeech,
  synthesizeOrSpeak,
  resetCloudTtsCache,
} from '../src/lib/device-speech.ts';

test('extractJson handles markdown code fences and surrounding prose', () => {
  const fenced = '```json\n{"pitchTitle":"ET Prime","warmIntroduction":"Hello!"}\n```';
  assert.deepEqual(extractJson(fenced), {
    pitchTitle: 'ET Prime',
    warmIntroduction: 'Hello!',
  });

  const withProse = 'Here is the JSON:\n{"action":"CONTINUE_PITCH","spokenResponse":"Hi there."}';
  assert.deepEqual(extractJson(withProse), {
    action: 'CONTINUE_PITCH',
    spokenResponse: 'Hi there.',
  });
});

test('coerceJsonForSchema unwraps single-element arrays and wrapper objects', () => {
  const schema = z.object({
    pitchTitle: z.string(),
    warmIntroduction: z.string(),
  });

  const wrappedArray = [{ pitchTitle: 'Title', warmIntroduction: 'Hi' }];
  assert.deepEqual(coerceJsonForSchema(wrappedArray, schema), {
    pitchTitle: 'Title',
    warmIntroduction: 'Hi',
  });

  const wrappedObj = { result: { pitchTitle: 'Title', warmIntroduction: 'Hi' } };
  assert.deepEqual(coerceJsonForSchema(wrappedObj, schema), {
    pitchTitle: 'Title',
    warmIntroduction: 'Hi',
  });
});

test('device-speech locale parsing, voice selection, and chunk splitting work cleanly', () => {
  assert.equal(parseLocaleFromProfile('en-IN-Wavenet-A'), 'en-IN');
  assert.equal(parseLocaleFromProfile('hi_IN_Wavenet_B'), 'hi-IN');

  const voices = [
    { name: 'Daniel', lang: 'en-GB', localService: true },
    { name: 'Rishi', lang: 'en-IN', localService: true },
    { name: 'Veena', lang: 'en-IN', localService: true },
  ];
  const selected = selectCompatibleVoice(voices, 'en-IN-Wavenet-A');
  assert.equal(selected?.name, 'Veena');

  const chunks = splitSpeechChunks('First sentence. Second sentence is a bit longer to test splitting cleanly.', 30);
  assert.ok(chunks.length >= 2);
  assert.ok(chunks.every((c) => c.length <= 30));
});

test('warmUpDeviceSpeech does not throw outside browser and synthesizeOrSpeak falls back cleanly when cloud TTS is unavailable', async () => {
  assert.doesNotThrow(() => warmUpDeviceSpeech());
  resetCloudTtsCache();

  // Mock fetch returning 503 for /api/tts GET and minimal window.speechSynthesis
  const originalFetch = globalThis.fetch;
  const originalWindow = (globalThis as { window?: unknown }).window;
  const originalUtterance = (globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance;

  try {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ configured: false }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }));

    class MockUtterance {
      text: string;
      lang = '';
      rate = 1;
      pitch = 1;
      volume = 1;
      voice: unknown = null;
      onstart: (() => void) | null = null;
      onend: (() => void) | null = null;
      onerror: ((e: { error?: string }) => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }

    (globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance = MockUtterance;
    (globalThis as { window?: unknown }).window = {
      speechSynthesis: {
        speaking: false,
        pending: false,
        paused: false,
        getVoices: () => [{ name: 'Veena', lang: 'en-IN', localService: true }],
        resume: () => {},
        cancel: () => {},
        speak: (u: MockUtterance) => {
          setTimeout(() => {
            u.onstart?.();
            u.onend?.();
          }, 5);
        },
      },
    };

    const result = await synthesizeOrSpeak(
      { text: 'Hello Anchit, welcome to ET Prime.', voice: 'en-IN-Wavenet-A' },
      async () => {
        throw new Error('Should not call cloud synthesize when unconfigured');
      }
    );
    assert.deepEqual(result, { mode: 'device' });
  } finally {
    globalThis.fetch = originalFetch;
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
    if (originalUtterance === undefined) {
      delete (globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance;
    } else {
      (globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance = originalUtterance;
    }
  }
});
