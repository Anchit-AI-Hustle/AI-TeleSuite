import assert from 'node:assert/strict';
import { test } from 'node:test';
import { METRIC_GROUPS, NARRATIVE_PROMPT } from '../src/ai/prompts/call-scoring-rubric.ts';
import { groundEvidence } from '../src/lib/evidence.ts';
import { formatTranscriptSegments } from '../src/lib/transcript-utils.ts';
import { ai } from '../src/ai/genkit.ts';

test('the groups cover all 75 metrics once each', () => {
  const numbers = METRIC_GROUPS.flatMap((g) => [...g.prompt.matchAll(/^(\d+)\.\s+\*\*/gm)].map((m) => Number(m[1])));
  assert.deepEqual(numbers, Array.from({ length: 75 }, (_, i) => i + 1));
  assert.equal(METRIC_GROUPS.reduce((n, g) => n + g.count, 0), 75);
});

test('the narrative asks for everything else, and not for the totals worked out in code', () => {
  for (const f of ['callDisposition', 'suggestedDisposition', 'conversionReadiness', 'summary', 'strengths', 'areasForImprovement', 'redFlags', 'evidence', 'improvementSituations'])
    assert.match(NARRATIVE_PROMPT, new RegExp(`\\*\\*${f}`), f);
  assert.doesNotMatch(NARRATIVE_PROMPT, /overallScore|callCategorisation|metricScores/);
});

const transcript = formatTranscriptSegments({
  callMeta: { sampleRateHz: null, durationSeconds: 80 },
  segments: [
    { startSeconds: 0, endSeconds: 9, speaker: 'AGENT', speakerProfile: 'Agent (Ravi)', text: 'Hello, this is Ravi from ET.' },
    { startSeconds: 45, endSeconds: 60, speaker: 'USER', speakerProfile: 'User (Asha)', text: "The price is too high for me right now, but don't worry." },
    { startSeconds: 65, endSeconds: 75, speaker: 'AGENT', speakerProfile: 'Agent (Ravi)', text: 'Sure, I will call you on Monday.' },
  ],
  summary: { overview: '', keyPoints: [], actions: [] },
} as never);
const quote = (q: string) => ({ quote: q, timestamp: '00:10', speaker: 'AGENT' as const });

test('evidence takes its time and speaker from the transcript, not from the model', () => {
  const [a, b, c] = groundEvidence([quote('the price is too high'), quote('I will call you on Monday'), quote('Hello… this is Ravi')], transcript);
  assert.deepEqual([a.timestamp, a.speaker], ['00:45', 'USER']);
  assert.deepEqual([b.timestamp, b.speaker], ['01:05', 'AGENT']);
  assert.equal(c.timestamp, '00:00');
});

test('a quote that nobody said is left out', () => {
  assert.deepEqual(groundEvidence([quote('I will take the annual plan'), quote('ice is too')], transcript), []);
});

test('same-line labels, clock times and transcripts without times all work', () => {
  assert.equal(groundEvidence([quote('yes tell me')], '[1:05 - 1:10] USER (Asha): Yes, tell me.')[0].timestamp, '01:05');
  const [x] = groundEvidence([quote('नमस्ते आशा')], 'USER (Profile: USER): hi\nAGENT (Profile: AGENT): नमस्ते आशा जी');
  assert.deepEqual([x.timestamp, x.speaker], ['Not available', 'AGENT']);
});

test('the thinking level is sent, and dropped for a model that refuses it', async () => {
  const realFetch = globalThis.fetch;
  const sent: unknown[] = [];
  process.env.GOOGLE_API_KEY = 'test-key';
  globalThis.fetch = (async (_url: unknown, init: { body: string }) => {
    const level = JSON.parse(init.body).generationConfig.thinkingConfig?.thinkingLevel;
    sent.push(level);
    if (level === 'minimal') return Response.json({ error: { code: 400, message: 'Thinking level MINIMAL is not supported for this model.' } }, { status: 400 });
    return Response.json({ candidates: [{ content: { role: 'model', parts: [{ text: 'hi' }] }, finishReason: 'STOP' }] });
  }) as never;
  try {
    assert.equal((await ai.generate({ model: 'm', prompt: 'x', config: { thinking: 'low' } })).output, 'hi');
    assert.equal((await ai.generate({ model: 'm', prompt: 'x', config: { thinking: 'minimal' } })).output, 'hi');
    assert.deepEqual(sent, ['low', 'minimal', undefined]);
  } finally {
    globalThis.fetch = realFetch;
  }
});
