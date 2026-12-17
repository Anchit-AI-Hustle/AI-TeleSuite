import test from 'node:test';
import assert from 'node:assert/strict';
import { audioExtensionFromDataUri } from '../src/lib/audio-file.ts';

test('recording extension matches the captured WebM container', () => {
  assert.equal(audioExtensionFromDataUri('data:audio/webm;codecs=opus;base64,AA=='), 'webm');
});

test('recording extension matches MP4, MP3 and WAV containers', () => {
  assert.equal(audioExtensionFromDataUri('data:audio/mp4;base64,AA=='), 'm4a');
  assert.equal(audioExtensionFromDataUri('data:audio/mpeg;base64,AA=='), 'mp3');
  assert.equal(audioExtensionFromDataUri('data:audio/wav;base64,AA=='), 'wav');
});

test('unknown or malformed media types do not get mislabeled as WAV', () => {
  assert.equal(audioExtensionFromDataUri('data:application/octet-stream;base64,AA=='), 'audio');
  assert.equal(audioExtensionFromDataUri('not-a-data-uri'), 'audio');
});
