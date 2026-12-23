import assert from 'node:assert/strict';
import { test, afterEach } from 'node:test';
import { withBackup } from '../src/ai/utils/hedge.ts';
import './alias.mjs';

const { generatePitch } = await import('../src/ai/flows/pitch-generator.ts');
const { runVoiceSalesAgentTurn } = await import('../src/ai/flows/voice-sales-agent-flow.ts');
const { scoreCall } = await import('../src/ai/flows/call-scoring.ts');

const wait = <T>(ms: number, value: T) => new Promise<T>((r) => setTimeout(() => r(value), ms));

test('the backup is not asked when the first answer is quick', async () => {
  let asked = 0;
  assert.equal(await withBackup(() => wait(5, 'first'), async () => { asked++; return 'backup'; }, 40), 'first');
  await wait(60, null);
  assert.equal(asked, 0);
});

test('a stuck first request is overtaken, and a failed one is replaced at once', async () => {
  assert.equal(await withBackup(() => new Promise<string>(() => {}), () => wait(5, 'backup'), 20), 'backup');
  const start = Date.now();
  assert.equal(await withBackup(() => Promise.reject(new Error('503')), () => wait(5, 'backup'), 5000), 'backup');
  assert.ok(Date.now() - start < 1000);
});

test('a slow first answer still counts when the backup fails, and two failures are an error', async () => {
  assert.equal(await withBackup(() => wait(60, 'first'), () => Promise.reject(new Error('x')), 10), 'first');
  await assert.rejects(withBackup(() => Promise.reject(new Error('a')), () => Promise.reject(new Error('b')), 10), /b/);
});

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });
type Body = { contents: { parts: { text: string }[] }[]; generationConfig: { responseSchema?: { required: string[] } } };
function answerWith(reply: (body: Body, prompt: string) => object) {
  process.env.GOOGLE_API_KEY = 'test-key';
  const sent: { body: Body; prompt: string }[] = [];
  globalThis.fetch = (async (_url: unknown, init: { body: string }) => {
    const body = JSON.parse(init.body) as Body;
    const prompt = body.contents.flatMap((c) => c.parts).map((p) => p.text).join('\n');
    sent.push({ body, prompt });
    return Response.json({ candidates: [{ content: { role: 'model', parts: [{ text: JSON.stringify(reply(body, prompt)) }] }, finishReason: 'STOP' }] });
  }) as never;
  return sent;
}

test('the pitch joins two requests: the sections, and the full script', async () => {
  const words = 'Agent: Hello, this is Ravi from ET about your subscription today.';
  const sections = Object.fromEntries(['pitchTitle', 'warmIntroduction', 'personalizedHook', 'productExplanation', 'keyBenefitsAndBundles', 'discountOrDealExplanation', 'objectionHandlingPreviews', 'finalCallToAction', 'notesForAgent'].map((k) => [k, `${k} text`]));
  const sent = answerWith((_b, prompt) => (/Return ONLY 'fullPitchScript'/.test(prompt) ? { fullPitchScript: words, estimatedDuration: '3 minutes' } : sections));
  const pitch = await generatePitch({ product: 'ET', customerCohort: 'Expired Users', knowledgeBaseContext: 'Product Description: ET Prime has in-depth stories. '.repeat(3) } as never);
  assert.equal(sent.length, 2);
  assert.deepEqual(pitch, { ...sections, fullPitchScript: words, estimatedDuration: '3 minutes' });
});

const turn = (language: string) => runVoiceSalesAgentTurn({
  action: 'PROCESS_USER_RESPONSE', product: 'ET', productDisplayName: 'ET Prime', customerCohort: 'Expired Users',
  knowledgeBaseContext: 'Annual plan ₹2,499', conversationHistory: [], currentPitchState: null, currentUserInputText: 'price?', language,
} as never);

test('an English reply is written once; a Hindi reply also comes in Latin script', async () => {
  let sent = answerWith(() => ({ action: 'ANSWER_SALES_QUESTION', spokenResponse: 'It is ₹2,499 a year.' }));
  const en = await turn('en');
  assert.equal(en.currentAiSpokenText, 'It is ₹2,499 a year.');
  assert.equal(en.currentAiResponseText, en.currentAiSpokenText);
  assert.deepEqual(sent[0].body.generationConfig.responseSchema?.required, ['action', 'spokenResponse']);
  assert.doesNotMatch(sent[0].prompt, /romanizedResponse/);

  sent = answerWith(() => ({ action: 'ANSWER_SALES_QUESTION', spokenResponse: 'यह ₹2,499 है।', romanizedResponse: 'Yeh ₹2,499 hai.' }));
  const hi = await turn('hi');
  assert.equal(hi.currentAiSpokenText, 'यह ₹2,499 है।');
  assert.match(hi.currentAiResponseText ?? '', /^Yeh .*2,499 hai/);
  assert.match(sent[0].prompt, /romanizedResponse/);
});

test('call scoring asks for all parts at once, keeps rubric order, and grounds the evidence', async () => {
  let open = 0;
  let most = 0;
  process.env.GOOGLE_API_KEY = 'test-key';
  globalThis.fetch = (async (_url: unknown, init: { body: string }) => {
    most = Math.max(most, ++open);
    await wait(30, null);
    open--;
    const prompt = (JSON.parse(init.body) as Body).contents.flatMap((c) => c.parts).map((p) => p.text).join('\n');
    const names = [...prompt.matchAll(/^\d+\.\s+\*\*(.+?):\*\*/gm)].map((m) => m[1]);
    const reply = names.length
      ? { metricScores: names.map((metric) => ({ metric, score: 3, feedback: 'ok' })) }
      : {
          callDisposition: 'Follow-up Required', suggestedDisposition: 'Follow-up', conversionReadiness: 'Medium', summary: 's',
          strengths: ['a'], areasForImprovement: ['b'], redFlags: [], improvementSituations: [],
          evidence: [
            { timestamp: '00:05', speaker: 'AGENT', quote: 'the price is too high', context: 'key-moment', explanation: 'x' },
            { timestamp: '00:09', speaker: 'USER', quote: 'I never said this', context: 'weakness', explanation: 'x' },
          ],
        };
    return Response.json({ candidates: [{ content: { role: 'model', parts: [{ text: JSON.stringify(reply) }] }, finishReason: 'STOP' }] });
  }) as never;
  const r = await scoreCall({
    product: 'ET', agentName: 'Ravi',
    transcriptOverride: '[0 seconds - 9 seconds]\nAgent (Ravi): Hello, this is Ravi from ET.\n\n[45 seconds - 58 seconds]\nUser (Asha): The price is too high for me.',
  } as never);
  assert.equal(most, 5);
  assert.equal(r.metricScores.length, 75);
  assert.equal(r.metricScores[0].metric, 'Introduction Quality');
  assert.equal(r.metricScores[74].metric, 'Confirmation of Sale/Next Step');
  assert.deepEqual([r.overallScore, r.callCategorisation], [3, 'Average']);
  assert.deepEqual(r.evidence.map((e) => [e.quote, e.timestamp, e.speaker]), [['the price is too high', '00:45', 'USER']]);
});
