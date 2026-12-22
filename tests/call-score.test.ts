import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withComputedScore } from '../src/lib/call-score.ts';

test('the overall score is the real average of the metrics, whatever the model claims', () => {
  const claim = { overallScore: 4.8, callCategorisation: 'Excellent', summary: 's' };
  const r = withComputedScore({ ...claim, metricScores: [{ score: 2 }, { score: 3 }, { score: 3 }] });
  assert.deepEqual([r.overallScore, r.callCategorisation, r.summary], [2.7, 'Average', 's']);
  assert.equal(withComputedScore({ ...claim, metricScores: [] }).overallScore, 4.8);
});
