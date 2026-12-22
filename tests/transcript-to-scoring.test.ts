import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatTranscriptSegments } from '../src/lib/transcript-utils.ts';
import { assessTranscriptForScoring } from '../src/lib/transcript/scoring-eligibility.ts';

const call = (agent: string, user: string, system = 'Call Ringing') => ({
  callMeta: { sampleRateHz: null, durationSeconds: null },
  segments: [
    { startSeconds: 0, endSeconds: 4, speaker: 'SYSTEM', speakerProfile: system, text: 'Ring ring' },
    { startSeconds: 4, endSeconds: 12, speaker: 'AGENT', speakerProfile: agent, text: 'Hello, I am calling from ET about your renewal.' },
    { startSeconds: 12, endSeconds: 65, speaker: 'USER', speakerProfile: user, text: 'The price is too high for me, call me next week.' },
    { startSeconds: 65, endSeconds: 70, speaker: 'AGENT', speakerProfile: agent, text: 'Sure, I will call on Monday and explain the plan.' },
  ],
  summary: { overview: 'o', keyPoints: [], actions: [] },
}) as unknown as Parameters<typeof formatTranscriptSegments>[0];

test('every way the transcriber may name a speaker still counts for the right side of the call', () => {
  for (const [agent, user] of [
    ['Agent (Riya)', 'User (Mr Sharma)'],
    ['Agent 1', 'User Primary'],
    ['Riya', 'Mr Sharma'],
    ['Pre-Call - Agent Riya', 'Customer - Mr Sharma (father)'],
    ['', ''],
  ]) {
    const result = assessTranscriptForScoring(formatTranscriptSegments(call(agent, user)));
    assert.deepEqual([result.agentTurnCount, result.customerTurnCount, result.systemTurnCount], [2, 1, 1], `${agent} / ${user}`);
  }
  const text = formatTranscriptSegments(call('Agent (Riya)', 'Mr Sharma'));
  assert.match(text, /^Agent \(Riya\): Hello/m);
  assert.match(text, /^User \(Mr Sharma\): The price/m);
  assert.match(text, /^System \(Call Ringing\): Ring/m);
});
