import type { CombinedCallAnalysisInput, CombinedCallAnalysisReportOutput } from '../../types';

const mean = (values: number[]): number | undefined =>
  values.length ? Math.round((values.reduce((sum, v) => sum + v, 0) / values.length) * 100) / 100 : undefined;

const isScore = (value: unknown): value is number => typeof value === 'number' && value > 0;
const key = (name: string) => name.trim().toLowerCase();

/** Counts and averages come from the call reports; the model only writes the narrative. */
export function applyBatchFacts(
  report: CombinedCallAnalysisReportOutput,
  input: CombinedCallAnalysisInput
): CombinedCallAnalysisReportOutput {
  const scored = input.callReports.filter((r) => r.scoreOutput?.callCategorisation !== 'Error');
  const scoreByFile = new Map(input.callReports.map((r) => [r.fileName, r.scoreOutput?.overallScore]));
  return {
    ...report,
    productFocus: input.product,
    numberOfCallsAnalyzed: input.callReports.length,
    averageOverallScore: mean(scored.map((r) => r.scoreOutput?.overallScore).filter(isScore)),
    metricPerformanceSummary: report.metricPerformanceSummary.map((metric) => ({
      ...metric,
      averageScore: mean(
        scored
          .flatMap((r) => r.scoreOutput?.metricScores ?? [])
          .filter((m) => key(m.metric) === key(metric.metricName))
          .map((m) => m.score)
          .filter(isScore)
      ),
    })),
    // A highlight for a file that is not in the batch would be made up.
    individualCallHighlights: report.individualCallHighlights
      ?.filter((h) => isScore(scoreByFile.get(h.fileName)))
      .map((h) => ({ ...h, overallScore: scoreByFile.get(h.fileName)! })),
  };
}
