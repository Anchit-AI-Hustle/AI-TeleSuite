import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectAudioDataUri, MAX_RECORDING_BYTES } from '../src/lib/recording-data.ts';

test('validates WebM audio data URIs and extracts MIME type and size', () => {
  const info = inspectAudioDataUri('data:audio/webm;codecs=opus;base64,AAAA');
  assert.deepEqual(info, { mimeType: 'audio/webm', byteSize: 3 });
});

test('rejects non-audio, malformed and non-base64 data URIs', () => {
  assert.equal(inspectAudioDataUri('data:image/png;base64,AAAA'), null);
  assert.equal(inspectAudioDataUri('data:audio/webm,plain-text'), null);
  assert.equal(inspectAudioDataUri('not-a-data-uri'), null);
});

test('declares a bounded recording payload size', () => {
  assert.equal(MAX_RECORDING_BYTES, 18 * 1024 * 1024);
});
