import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveGnaniVoiceConfig,
  parseGnaniTimbreVoice,
  synthesizeGnaniTimbre,
  synthesizeGnaniVoiceClone,
  resetGnaniVoiceCache,
} from '../src/lib/gnani-voice.ts';
import { getVoiceLocale, inferVoiceGender } from '../src/lib/voice-profile.ts';

const FAKE_EMBEDDING = {
  embedding: 'QUJDREVGR0hJSktMTU5PUA==',
  shape: [1, 768],
  dtype: 'torch.bfloat16',
};

function withEnv<T>(vars: Record<string, string | undefined>, fn: () => T): T {
  const saved: Record<string, string | undefined> = {};
  for (const key of Object.keys(vars)) {
    saved[key] = process.env[key];
    if (vars[key] === undefined) delete process.env[key];
    else process.env[key] = vars[key];
  }
  resetGnaniVoiceCache();
  try {
    return fn();
  } finally {
    for (const key of Object.keys(vars)) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
    resetGnaniVoiceCache();
  }
}

test('voice-profile recognizes gnani Timbre v3 gender and gnani:anchit-clone', () => {
  assert.equal(getVoiceLocale('gnani:anchit-clone'), 'en-IN');
  assert.equal(inferVoiceGender('gnani:anchit-clone'), 'male');
  assert.equal(inferVoiceGender('gnani:v3:Sohini'), 'female');
  assert.equal(inferVoiceGender('gnani:v3:Priyasharm'), 'female');
  assert.equal(inferVoiceGender('gnani:v3:Arko'), 'male');
  assert.equal(inferVoiceGender('gnani:v3:Prakash'), 'male');
  assert.equal(parseGnaniTimbreVoice('gnani:v3:Sohini'), 'Sohini');
  assert.equal(parseGnaniTimbreVoice('gnani:anchit-clone'), null);
});

test('resolveGnaniVoiceConfig parses ANCHIT_VOICE_CLONE JSON bundle and base64 bundle', () => {
  withEnv({
    ANCHIT_VOICE_CLONE: JSON.stringify({ api_key: 'gnani-key', speaker_embedding: FAKE_EMBEDDING }),
    GNANI_API_KEY: undefined,
  }, () => {
    const cfg = resolveGnaniVoiceConfig();
    assert.equal(cfg.timbreReady, true);
    assert.equal(cfg.ready, true);
    assert.equal(cfg.apiKey, 'gnani-key');
    assert.deepEqual(cfg.speakerEmbedding, FAKE_EMBEDDING);
    assert.equal(cfg.secretFormat, 'bundle_json');
  });

  const b64 = Buffer.from(JSON.stringify({ apiKey: 'gnani-b64', voice_clone_embedding: FAKE_EMBEDDING })).toString('base64');
  withEnv({
    ANCHIT_VOICE_CLONE: b64,
    GNANI_API_KEY: undefined,
  }, () => {
    const cfg = resolveGnaniVoiceConfig();
    assert.equal(cfg.timbreReady, true);
    assert.equal(cfg.ready, true);
    assert.equal(cfg.apiKey, 'gnani-b64');
    assert.deepEqual(cfg.speakerEmbedding, FAKE_EMBEDDING);
  });
});

test('synthesizeGnaniTimbre sends native timbre-v3.0 payload for human-sounding gendered voice', async () => {
  const originalFetch = globalThis.fetch;
  let capturedBody: Record<string, unknown> = {};
  try {
    globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
      capturedBody = JSON.parse(String(init?.body || '{}'));
      return new Response(Buffer.from('RIFF....WAVE'), {
        status: 200,
        headers: { 'content-type': 'audio/wav' },
      });
    }) as typeof fetch;

    const result = await withEnv({
      ANCHIT_VOICE_CLONE: 'gnani-timbre-key',
      GNANI_API_KEY: undefined,
    }, () => synthesizeGnaniTimbre('Namaste, welcome to ET Prime.', 'Sohini', 'en-IN'));

    assert.ok(result);
    assert.equal(result.model, 'timbre-v3.0');
    assert.equal(result.voice, 'Sohini');
    assert.equal(capturedBody.model, 'timbre-v3.0');
    assert.equal(capturedBody.voice, 'Sohini');
    assert.equal(capturedBody.language, 'en-IN');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('synthesizeGnaniVoiceClone sends native vachana-vc-v1 payload to api.vachana.ai', async () => {
  const originalFetch = globalThis.fetch;
  let capturedUrl = '';
  let capturedHeaders: Record<string, string> = {};
  let capturedBody: Record<string, unknown> = {};

  try {
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      capturedUrl = String(input);
      capturedHeaders = (init?.headers || {}) as Record<string, string>;
      capturedBody = JSON.parse(String(init?.body || '{}'));
      return new Response(Buffer.from('RIFF....WAVE'), {
        status: 200,
        headers: { 'content-type': 'audio/wav' },
      });
    }) as typeof fetch;

    const result = await withEnv({
      ANCHIT_VOICE_CLONE: JSON.stringify({ api_key: 'gnani-secret', speaker_embedding: FAKE_EMBEDDING }),
      GNANI_API_KEY: undefined,
    }, () => synthesizeGnaniVoiceClone('Hello from Anchit voice clone.'));

    assert.ok(result);
    assert.equal(result.model, 'vachana-vc-v1');
    assert.equal(capturedUrl, 'https://api.vachana.ai/api/v1/tts/inference');
    assert.equal(capturedHeaders['X-API-Key-ID'], 'gnani-secret');
    assert.equal(capturedBody.model, 'vachana-vc-v1');
    assert.deepEqual(capturedBody.speaker_embedding, FAKE_EMBEDDING);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
