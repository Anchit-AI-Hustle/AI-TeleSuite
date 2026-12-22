import assert from 'node:assert/strict';
import { test } from 'node:test';
import { z } from 'zod';
import { applyBatchFacts } from '../src/ai/utils/batch-facts.ts';
import { describeSchema, schemaInstruction } from '../src/ai/utils/schema-prompt.ts';
import { renderTemplate } from '../src/ai/utils/template.ts';
import { describeAiError, UserFacingError } from '../src/lib/api/ai-error.ts';

test('a prompt that lists source items sees them', () => {
  const template = '{{#if items.length}}{{#each items}}[{{name}}]{{#if text}}={{{text}}}{{else}}=none{{/if}}{{/each}}{{else}}NO SOURCES{{/if}}';
  assert.equal(renderTemplate(template, { items: [{ name: 'a', text: 'x' }, { name: 'b' }] }), '[a]=x[b]=none');
  assert.equal(renderTemplate(template, { items: [] }), 'NO SOURCES');
});

test('text a customer typed is printed, never read as template syntax', () => {
  const typed = "$& $1 {{secret}} {{/if}} {{#each items}}";
  assert.equal(renderTemplate('{{#if q}}{{{q}}}{{/if}}!', { q: typed, secret: 'leak' }), `${typed}!`);
});

test('nested loops, @index, this and object values', () => {
  assert.equal(
    renderTemplate('{{#each rows}}{{@index}}:{{#each tags}}{{this}};{{/each}}{{/each}}{{o}}{{missing.deep}}', {
      rows: [{ tags: ['p', 'q'] }, { tags: ['r'] }],
      o: { a: 1 },
    }),
    '0:p;q;1:r;{"a":1}'
  );
  assert.equal(renderTemplate('{{constructor}}', {}), '');
});

test('an unbalanced template fails instead of sending half a prompt', () => {
  assert.throws(() => renderTemplate('{{#if a}}x', { a: 1 }), /not closed/);
  assert.throws(() => renderTemplate('x{{/if}}', {}), /unexpected/);
});

test('the model is told the exact field names, types and limits', () => {
  const schema = z.object({
    title: z.string().min(3).describe('Short title'),
    score: z.number().int().min(1).max(5),
    tags: z.array(z.enum(['a', 'b'])).max(4).optional(),
    note: z.string().nullable().default(null),
  });
  assert.deepEqual(describeSchema(schema), {
    type: 'object',
    properties: {
      title: { description: 'Short title', type: 'string', minLength: 3 },
      score: { type: 'integer', minimum: 1, maximum: 5 },
      tags: { type: 'array', maxItems: 4, items: { type: 'string', enum: ['a', 'b'] } },
      note: { type: 'string', nullable: true },
    },
    required: ['title', 'score'],
  });
  assert.match(schemaInstruction(schema), /"title"/);
});

test('batch averages come from the reports, not from the model', () => {
  const call = (fileName: string, overallScore: number, score: number, callCategorisation = 'Good') => ({
    fileName,
    scoreOutput: { overallScore, callCategorisation, metricScores: [{ metric: 'Opening', score, feedback: '' }] },
  });
  const report = {
    reportTitle: 't', productFocus: 'wrong', numberOfCallsAnalyzed: 99, averageOverallScore: 5,
    metricPerformanceSummary: [{ metricName: 'opening ', averageScore: 5, performanceAssessment: '' }, { metricName: 'Invented', averageScore: 4 }],
    individualCallHighlights: [{ fileName: 'a', overallScore: 1, briefSummary: '' }, { fileName: 'ghost', overallScore: 5, briefSummary: '' }],
  };
  const input = { product: 'ET', callReports: [call('a', 4, 4), call('b', 3, 1), call('c', 0, 0, 'Error')] };
  const out = applyBatchFacts(report as never, input as never);
  assert.equal(out.productFocus, 'ET');
  assert.equal(out.numberOfCallsAnalyzed, 3);
  assert.equal(out.averageOverallScore, 3.5);
  assert.equal(out.metricPerformanceSummary[0].averageScore, 2.5);
  assert.equal(out.metricPerformanceSummary[1].averageScore, undefined);
  assert.deepEqual(out.individualCallHighlights?.map((h) => [h.fileName, h.overallScore]), [['a', 4]]);
});

test('AI failures become an honest status and a message without internals', () => {
  assert.deepEqual(describeAiError(new UserFacingError('Add documents')), { status: 422, message: 'Add documents' });
  assert.equal(describeAiError(new Error('[429 Too Many Requests] quota')).status, 429);
  assert.match(describeAiError(new Error('429')).message, /rate limit/);
  assert.equal(describeAiError(new Error('API key not valid: AIza123')).status, 503);
  assert.doesNotMatch(describeAiError(new Error('API key not valid: AIza123')).message, /AIza/);
  assert.equal(describeAiError(new Error('[503 Service Unavailable] overloaded')).status, 503);
  assert.equal(describeAiError(new Error('Unexpected token')).status, 502);
});

test('only provider hiccups are retried, and only a few times', async () => {
  const { RetryManager, isTransientError } = await import('../src/ai/utils/retry-manager.ts');
  assert.equal(isTransientError(new Error('[503 Service Unavailable] The model is overloaded')), true);
  for (const m of ['Required field business', 'connection building score missing', 'Expected 5000 characters']) {
    assert.equal(isTransientError(new Error(m)), false, m);
  }
  let n = 0;
  await assert.rejects(new RetryManager(3, 1).execute(async () => { n++; throw new Error('503'); }));
  assert.equal(n, 3);
  n = 0;
  await assert.rejects(new RetryManager(3, 1).execute(async () => { n++; throw new Error('bad json'); }));
  assert.equal(n, 1);
});
