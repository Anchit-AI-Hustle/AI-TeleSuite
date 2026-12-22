type Scored = { metricScores?: Array<{ score: number }>; overallScore: number; callCategorisation: string };

/** The same bands the results pages use for each metric. */
export function categoryForScore(score: number) {
  if (score >= 4.5) return 'Excellent' as const;
  if (score >= 3.5) return 'Good' as const;
  if (score >= 2.5) return 'Average' as const;
  if (score >= 1.5) return 'Needs Improvement' as const;
  return 'Poor' as const;
}

/**
 * The overall score is defined as the average of the metric scores. A language
 * model asked to average 75 numbers gets it wrong, so it is worked out here.
 */
export function withComputedScore<T extends Scored>(output: T): T {
  const scores = (output.metricScores ?? []).map((m) => m.score).filter(Number.isFinite);
  if (!scores.length) return output;
  const overallScore = Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10;
  return { ...output, overallScore, callCategorisation: categoryForScore(overallScore) };
}
