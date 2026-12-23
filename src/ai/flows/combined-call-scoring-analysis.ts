/**
 * @fileOverview Combined Call Scoring Analysis Flow.
 * This flow takes an array of individual call scoring reports and synthesizes them
 * into a single batch analysis report. It can also use these insights to generate
 * optimized sales pitches for all cohorts of a given product.
 */

import { ai } from '@/ai/genkit';
import { AI_MODELS } from '@/ai/config/models';
import { 
    CombinedCallAnalysisInputSchema, 
    CombinedCallAnalysisReportSchema, 
    OptimizedPitchGenerationInputSchema,
    OptimizedPitchGenerationOutputSchema
} from '@/types';
import type { 
    CombinedCallAnalysisInput, 
    CombinedCallAnalysisReportOutput, 
    ScoreCallOutput,
    OptimizedPitchGenerationInput,
    OptimizedPitchGenerationOutput,
    GeneratePitchOutput
} from '@/types';
import { applyBatchFacts } from '@/ai/utils/batch-facts';
import { describeAiError } from '@/lib/api/ai-error';
import { generatePitch } from './pitch-generator';

// Helper function to truncate transcript for prompt context
function truncate(text: string | undefined, maxLength: number): string {
  if (!text) return "(Transcript not available or was error)";
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength - 3) + "...";
}

const combinedCallAnalysisFlow = ai.defineFlow(
  {
    name: 'combinedCallScoringAnalysisFlow',
    inputSchema: CombinedCallAnalysisInputSchema,
    outputSchema: CombinedCallAnalysisReportSchema,
  },
  async (input: CombinedCallAnalysisInput): Promise<CombinedCallAnalysisReportOutput> => {
      const individualReportsSummary = input.callReports.map(report => {
        const scoreOutput = report.scoreOutput;
        return `
--- Call Report for: ${report.fileName} ---
Overall Score: ${scoreOutput.overallScore !== undefined ? scoreOutput.overallScore.toFixed(1) : 'N/A'}
Categorization: ${scoreOutput.callCategorisation || 'N/A'}
Summary: ${truncate(scoreOutput.summary, 200)}
Strengths: ${scoreOutput.strengths?.length > 0 ? scoreOutput.strengths.map(s => `- ${truncate(s,100)}`).join('\n') : 'None highlighted'}
Areas for Improvement: ${scoreOutput.areasForImprovement?.length > 0 ? scoreOutput.areasForImprovement.map(a => `- ${truncate(a,100)}`).join('\n') : 'None highlighted'}
Red Flags: ${scoreOutput.redFlags?.length > 0 ? scoreOutput.redFlags.map(r => `- ${truncate(r, 100)}`).join('\n') : 'None flagged'}
Metrics:
${scoreOutput.metricScores?.map(ms => `  - ${ms.metric}: ${ms.score?.toFixed(1) || 'N/A'}/5 (Feedback: ${truncate(ms.feedback, 100)})`).join('\n') || '  No detailed metrics.'}
Transcript (excerpt for context, if needed - do not reproduce full transcripts in your output):
${truncate(scoreOutput.transcript, 300)}
--- End of Report for ${report.fileName} ---`;
      }).join('\n\n');

      const promptText = `
You are an expert call quality supervisor and data analyst, with a laser focus on driving sales revenue and increasing subscription conversions. Your task is to analyze a batch of ${input.callReports.length} individual sales call scoring reports for the product: '${input.product}'.
${input.overallAnalysisGoal ? `The specific goal for this batch analysis is: "${input.overallAnalysisGoal}". Please focus your findings accordingly.` : ''}

Below are summaries of the individual call reports provided:
${individualReportsSummary}

Based on ALL the provided individual call reports, generate a single, comprehensive COMBINED ANALYSIS REPORT. Your primary goal is to provide **actionable insights** that directly answer:
1.  **What specific agent behaviors and script elements are successfully driving revenue and subscription conversions?**
2.  **What specific changes must be made to generate more subscriptions and increase revenue?**

Your report MUST strictly adhere to the 'CombinedCallAnalysisReportSchema' format provided.

Key instructions for your output:
1.  **reportTitle**: e.g., "Combined Call Analysis for ${input.product} - Batch of ${input.callReports.length} Calls".
2.  **productFocus**: This is '${input.product}'.
3.  **numberOfCallsAnalyzed**: This is ${input.callReports.length}.
4.  **averageOverallScore**: Leave out. The app calculates averages from the reports.
5.  **overallBatchCategorization**: A qualitative summary for the entire batch (e.g., 'Good overall performance with opportunities in X').
6.  **batchExecutiveSummary**: A concise (2-4 sentences) summary of critical findings. This MUST include a clear statement on **what is driving sales and what is preventing them**, based on the data.
7.  **commonStrengthsObserved**: List 2-4 SPECIFIC, **revenue-driving strengths** frequently observed. Explain *why* these behaviors are leading to conversions (e.g., "Effective use of scarcity in closing led to immediate sign-ups").
8.  **commonAreasForImprovement**: List 2-4 SPECIFIC, **actionable changes required to increase conversions and revenue**. For each point, clearly state what needs to change and *how* that change will lead to better sales outcomes (e.g., "Agents are failing to present bundle value, which needs to be a mandatory talking point to justify the price").
9.  **commonRedFlags**: Review all individual report summaries for 'Red Flags'. If any critical flaws appear more than once that are harming sales, list them here.
10. **keyThemesAndTrends**: Identify 3-5 significant themes. Focus on themes directly related to **sales outcomes** (e.g., 'High conversion when X benefit is mentioned', 'Sales drop-off after price discussion', 'Lack of urgency creation in closing').
11. **metricPerformanceSummary**: For key sales-focused metrics (e.g., Product Presentation, Objection Handling, Closing), summarize batch performance and provide specific observations on what is working or not working for **revenue generation**.
12. **individualCallHighlights (Optional)**: Briefly highlight a few individual calls that exemplify key findings (good or bad).

Be analytical, insightful, and ensure your output is structured JSON conforming to the CombinedCallAnalysisReportSchema. Your entire focus should be on providing clear, actionable insights to improve sales and revenue.
`;

      const { output } = await ai.generate({
        model: AI_MODELS.MULTIMODAL_PRIMARY,
        fallbackModel: AI_MODELS.MULTIMODAL_SECONDARY,
        prompt: promptText,
        output: { schema: CombinedCallAnalysisReportSchema, format: "json" },
        config: { temperature: 0.3, thinking: 'low' },
      });

      return applyBatchFacts(output, input);
  }
);

export async function analyzeCallBatch(input: CombinedCallAnalysisInput): Promise<CombinedCallAnalysisReportOutput> {
  return combinedCallAnalysisFlow(input);
}

// --- New Flow for Optimized Pitch Generation ---

const generateOptimizedPitchesFlow = ai.defineFlow(
  {
    name: 'generateOptimizedPitchesFlow',
    inputSchema: OptimizedPitchGenerationInputSchema,
    outputSchema: OptimizedPitchGenerationOutputSchema,
  },
  async (input: OptimizedPitchGenerationInput): Promise<OptimizedPitchGenerationOutput> => {
    let lastError: unknown;
    const optimizedPitches: { cohort: string; pitch: GeneratePitchOutput }[] = [];

    const analysisSummary = `
      **Key Strengths to Emphasize:**
      ${input.analysisReport.commonStrengthsObserved.map((v) => `- ${v}`).join('\n')}

      **Key Weaknesses to Address/Improve:**
      ${input.analysisReport.commonAreasForImprovement.map((v) => `- ${v}`).join('\n')}

      **Key Sales-Driving Themes to Incorporate:**
      ${input.analysisReport.keyThemesAndTrends.map(t => `- ${t.theme}: ${t.description}`).join('\n')}
    `;

    for (const cohort of input.cohortsToOptimize) {
      try {
        const pitchInput = {
          product: input.product,
          customerCohort: cohort,
          knowledgeBaseContext: input.knowledgeBaseContext,
          // New field to guide the pitch generator with insights
          optimizationContext: analysisSummary, 
        };

        // We re-use the existing pitch generator, but provide it with the new optimization context.
        // The pitch generator prompt needs to be updated to use this.
        const generatedPitch = await generatePitch(pitchInput);
        
        optimizedPitches.push({ cohort, pitch: generatedPitch });
      } catch (error: unknown) {
        lastError = error;
        const errorMessage = describeAiError(error).message;
        console.error(`Failed to generate pitch for cohort ${cohort}:`, error);
        // Create a placeholder error pitch to return
        const errorPitch: GeneratePitchOutput = {
          pitchTitle: `Error: Failed to generate for ${cohort}`,
          warmIntroduction: errorMessage,
          fullPitchScript: `Could not generate pitch. Error: ${errorMessage}`,
          personalizedHook: "",
          productExplanation: "",
          keyBenefitsAndBundles: "",
          discountOrDealExplanation: "",
          objectionHandlingPreviews: "",
          finalCallToAction: "",
          estimatedDuration: "N/A",
        };
        optimizedPitches.push({ cohort, pitch: errorPitch });
      }
    }

    // One cohort failing keeps the others; all of them failing is a failure.
    if (optimizedPitches.every((p) => p.pitch.pitchTitle.startsWith('Error:'))) throw lastError;
    return { optimizedPitches };
  }
);


export async function generateOptimizedPitches(input: OptimizedPitchGenerationInput): Promise<OptimizedPitchGenerationOutput> {
  return await generateOptimizedPitchesFlow(input);
}
