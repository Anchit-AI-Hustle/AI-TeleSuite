/**
 * @fileOverview Resilient, rubric-based call scoring analysis flow.
 * This flow can generate transcripts when needed and uses robust retries.
 */

import { ai } from '@/ai/genkit';
import { withComputedScore } from '@/lib/call-score';
import { groundEvidence } from '@/lib/evidence';
import { formatTranscriptSegments } from '@/lib/transcript-utils';
import { z } from 'zod';
import type { ScoreCallInput, ScoreCallOutput, TranscriptionInput } from '@/types';
import { ScoreCallInputSchema, ScoreCallOutputSchema } from '@/types';
import { resolveGeminiAudioReference } from '@/ai/utils/media';
import { AI_MODELS } from '@/ai/config/models';
import { callScoringRetryManager } from '@/ai/utils/retry-manager';
import { METRIC_GROUPS, NARRATIVE_PROMPT } from '@/ai/prompts/call-scoring-rubric';
import { transcribeAudio } from './transcription-flow';

const InternalScoreCallInputSchema = ScoreCallInputSchema;
type InternalScoreCallInput = z.infer<typeof InternalScoreCallInputSchema>;

// Local definition to avoid circular dependencies
const ImprovementSituationSchema = z.object({
  timeInCall: z.string().optional().describe("The timestamp or time range from the transcript when this situation occurred (e.g., '[1 minute 5 seconds - 1 minute 20 seconds]')."),
  context: z.string().describe("A brief summary of the conversation topic at the moment of the identified improvement opportunity."),
  userDialogue: z.string().optional().describe("The specific dialogue from the 'USER:' that immediately preceded the agent's suboptimal response."),
  agentResponse: z.string().describe("The agent's actual response in that situation."),
  suggestedResponse: z.string().describe("The more suitable, improved response the agent could have used."),
});

// This is the schema the primary AI will be asked to generate.
const DeepAnalysisOutputSchema = ScoreCallOutputSchema.omit({
  transcript: true,
  transcriptAccuracy: true,
  timestamp: true,
}).extend({
  improvementSituations: z.array(ImprovementSituationSchema).optional().describe("An array of specific situations where the agent could have responded better."),
});

// The deep analysis is written by several requests at once: one for the
// narrative and one for each group of metrics. The totals are worked out here.
const NarrativeSchema = DeepAnalysisOutputSchema.omit({ metricScores: true, overallScore: true, callCategorisation: true });
const metricSchemas = METRIC_GROUPS.map(({ count }) =>
  // Asking for the full count makes a short answer go to the fallback model.
  z.object({ metricScores: z.array(ScoreCallOutputSchema.shape.metricScores.element).min(count) })
);

// This is the schema for the text-only fallback model. It's simpler.
const TextOnlyFallbackOutputSchema = ScoreCallOutputSchema.omit({
  transcript: true,
  transcriptAccuracy: true,
  timestamp: true,
  improvementSituations: true,
});

type PromptPart =
  | { text: string }
  | { media: { url: string; contentType?: string } };

const textOnlyFallbackPrompt = `You are a world-class telesales performance coach. Analyze the provided call transcript for **content and structure**. You cannot analyze audio tone. Your output must be a valid JSON object.

**TRANSCRIPT FORMAT NOTES:**
The transcript includes speaker labels: AGENT (company rep), USER (customer), and SYSTEM (IVR, ringing, hold, background noise).
- Focus your evaluation ONLY on AGENT and USER dialogues
- SYSTEM segments provide context but should NOT be scored
- Note IVR interactions, hold times, and call quality issues in your summary

**EVALUATION RUBRIC (TEXT-ONLY MODE):**
Base *only* on the transcript, provide a score (1-5) and detailed feedback for each metric listed below so that the downstream UI still receives dialogue profiling insights.

- **Introduction Quality:** How effective was the opening?
- **Pitch Adherence:** Did the agent follow the expected script structure?
- **Needs Discovery:** Did the agent ask good questions to understand the user's situation?
- **Value Communication:** How well was the product's value communicated in text?
- **Objection Handling:** How were objections handled based on the dialogue?
- **Closing Effectiveness:** Was the closing statement clear and effective?
- **Talk-Listen Ratio:** Estimate the overall balance of speaking time between the agent and user based purely on the transcript volume.
- **Talk Ratio (Agent vs User):** Provide a numerical score representing whether the agent dominated the conversation or allowed user airtime.
- **Engagement Duration % (User vs Agent):** Infer engagement by tracking how frequently the user responds and provide a score.
- **Active Listening Cues:** Did the agent acknowledge or mirror the user's statements?
- **Questioning Skills (Open vs Closed):** Evaluate the mix and effectiveness of questions asked.

**FINAL OUTPUT SECTIONS:**
- **overallScore:** Average of all metric scores.
- **callCategorisation:** Categorize the call based on the score.
- **callDisposition:** Select the most appropriate disposition from standard telecom categories: Interested, Not Interested, Callback Requested, Wrong Number, Voicemail, DNC - Do Not Call, Language Barrier, Busy, No Answer, Already Subscribed, Price Too High, Wants More Information, Switched Off, Invalid Number, Sale Completed, Follow-up Required.
- **suggestedDisposition**: Suggest a final call disposition (legacy field).
- **conversionReadiness**: Assess conversion readiness.
- **summary:** A concise paragraph summarizing the call's content.
- **strengths:** Top 2-3 strengths observed from the text.
- **areasForImprovement:** Top 2-3 areas for improvement based on the text.
- **redFlags:** Any critical issues evident from the text alone.
- **evidence:** Array of 5-10 evidence quotes from the transcript with timestamps, speakers, and explanations. Follow the same guidelines as the deep analysis mode.
- **metricScores:** An array of objects for EACH metric above with 'metric', 'score', and 'feedback'.

Your analysis is based only on the transcript. State this limitation in your summary.`;


const getContextualPrompt = (input: InternalScoreCallInput, isTextOnly: boolean = false) => `
**[CALL CONTEXT]**
- **Product Name:** ${input.product}
- **Agent Name (if provided):** ${input.agentName || 'Not Provided'}
- **Official Product Website (for fallback knowledge):** ${input.brandUrl || 'Not Provided'}

**[PRODUCT CONTEXT - Your primary source for product knowledge]**
${input.productContext || 'No detailed product context was provided. Base your analysis on general knowledge of the product name and the transcript content.'}
**[END PRODUCT CONTEXT]**


**[DIARIZED TRANSCRIPT TO ANALYZE]**
The following is a comprehensive transcript of the call with detailed speaker labels and precise time allotments. Use this as the basis for your content analysis.

**SPEAKER LABELS EXPLAINED:**
- **AGENT (Name)**: Company representatives, sales agents, support staff
- **USER (Name)**: Customers, callers, prospects
- **SYSTEM**: Non-human audio events including:
  * IVR: Automated voice prompts, menus, confirmations
  * Call Ringing: Phone ringing before connection
  * Call on Hold: Hold music, announcements, silence during hold
  * Busy Signal: Line busy indication
  * Background Noise - [Type]: Ambient sounds, office noise, poor connection
  * DTMF Tone: Keypad button presses
  * Pre-Call - Agent [Name]: Internal agent discussions before customer connects

**ANALYSIS INSTRUCTIONS:**
- Focus your evaluation ONLY on AGENT and USER dialogues
- SYSTEM segments provide context (IVR navigation, hold times, pre-call prep) but should NOT be scored
- Note IVR interactions and hold times in your summary as they affect customer experience
- If call includes extensive hold time or IVR navigation, mention this as it impacts overall call quality
- Pre-call segments show agent preparation; consider this in your overall assessment
- Background noise segments indicate call quality issues; note if they affected communication

\`\`\`
${input.transcriptOverride}
\`\`\`
**[END TRANSCRIPT]**

${!isTextOnly ? `
**[AUDIO DATA]**
The audio for this call is provided as a separate input. You must analyze it for tone, sentiment, and pacing.` : `
**[ANALYSIS MODE]**
You are in text-only analysis mode. Do not attempt to analyze audio tonality. Base your entire report on the transcript content.`
}`;


/** Every part of the full report, written at the same time. */
async function deepAnalysis(input: InternalScoreCallInput, audio?: { url: string; contentType?: string }) {
  const context: PromptPart[] = [
    ...(audio ? [{ media: audio }] : []),
    { text: getContextualPrompt(input, !audio) },
  ];
  const shared = {
    model: AI_MODELS.MULTIMODAL_PRIMARY,
    fallbackModel: AI_MODELS.MULTIMODAL_SECONDARY,
    config: { temperature: 0.2, thinking: 'low' as const },
  };
  const [narrative, ...groups] = await Promise.all([
    ai.generate({ ...shared, prompt: [{ text: NARRATIVE_PROMPT }, ...context], output: { schema: NarrativeSchema, format: 'json' } }),
    ...METRIC_GROUPS.map((group, i) =>
      ai.generate({ ...shared, prompt: [{ text: group.prompt }, ...context], output: { schema: metricSchemas[i], format: 'json' } })
    ),
  ] as const);
  return withComputedScore({
    ...narrative.output,
    evidence: groundEvidence(narrative.output.evidence, input.transcriptOverride ?? ''),
    metricScores: groups.flatMap((g) => g.output.metricScores),
    overallScore: 0,
    callCategorisation: 'Poor' as const, // both replaced from the metrics
  });
}

const scoreCallFlow = ai.defineFlow(
  {
    name: 'scoreCallFlowInternal',
    inputSchema: InternalScoreCallInputSchema,
    outputSchema: ScoreCallOutputSchema,
  },
  async (input: InternalScoreCallInput): Promise<ScoreCallOutput> => {
    console.log("Starting call scoring flow...");

    // Resolve the audio once: transcription, scoring and every retry share it.
    // A recording that cannot be read must fail with the reason when there is
    // no transcript, not come back scored from nothing.
    const audioSource = input.audioUrl || input.audioDataUri;
    let audioMediaReference: { url: string; contentType?: string } | undefined;
    if (audioSource) {
      try {
        audioMediaReference = await resolveGeminiAudioReference(audioSource, { displayName: 'call-scoring-audio' });
      } catch (prepError) {
        if (!input.transcriptOverride) throw prepError;
        console.error('Audio could not be prepared; scoring from the transcript.', prepError);
      }
    }

    // Generate transcript if not provided
    if (!input.transcriptOverride) {
      console.log("No transcript override provided. Generating transcript from audio...");
      if (!input.audioDataUri && !input.audioUrl) {
        console.error("Audio input is missing. Cannot generate transcript.");
        throw new Error("Either transcriptOverride or audio input must be provided for scoring.");
      }
      const transcriptionInput: TranscriptionInput = {
        audioUrl: audioMediaReference?.url.startsWith('data:') ? undefined : input.audioUrl,
        audioDataUri: audioMediaReference?.url.startsWith('data:') ? audioMediaReference.url : input.audioDataUri,
      };
      const transcriptionOutput = await transcribeAudio(transcriptionInput);
      console.log("Transcript generated successfully.");
      // Build the transcript string from segments
      input.transcriptOverride = formatTranscriptSegments(transcriptionOutput);
    } else {
      console.log("Using provided transcript override.");
    }

    // Use the robust retry manager that will keep trying until success
    return await callScoringRetryManager.execute(async (attempt: number) => {
      console.log(`Call Scoring Attempt #${attempt}`);
      try {
        return {
          ...(await deepAnalysis(input, audioMediaReference)),
          transcript: input.transcriptOverride!,
          transcriptAccuracy: "Not measured", // Not assessed here
        };
      } catch (deepError: unknown) {
        console.warn(`[Attempt ${attempt}] Deep analysis failed, scoring from the transcript only:`, deepError instanceof Error ? deepError.message.slice(0, 300) : deepError);
        const { output } = await ai.generate({
          model: AI_MODELS.TEXT_ONLY,
          prompt: [
            { text: textOnlyFallbackPrompt },
            { text: getContextualPrompt(input, true) }
          ],
          output: { schema: TextOnlyFallbackOutputSchema, format: 'json' },
          config: { temperature: 0.25, thinking: 'low' },
        });
        return {
          ...withComputedScore(output),
          evidence: groundEvidence(output.evidence, input.transcriptOverride!),
          improvementSituations: [],
          summary: `${output.summary || 'Analysis completed'} (Note: This analysis is based on the transcript only, as full audio analysis failed.)`,
          transcript: input.transcriptOverride!,
          transcriptAccuracy: "Not measured",
        };
      }
    }, 'call-scoring');
  }
);


export async function scoreCall(input: ScoreCallInput): Promise<ScoreCallOutput> {
  console.log("scoreCall function called. Validating input...");
  const parseResult = InternalScoreCallInputSchema.safeParse(input);
  if (!parseResult.success) {
    console.error("Invalid input for scoreCall:", parseResult.error.format());
    throw new Error(`Invalid input for scoreCall: ${JSON.stringify(parseResult.error.format())}`);
  }
  console.log("Input validated. Invoking scoreCallFlow...");
  try {
    const result = await scoreCallFlow(parseResult.data);
    console.log("scoreCallFlow completed successfully.");
    return result;
  } catch (error) {
    console.error("An error occurred during the call scoring process in scoreCall:", error);
    throw error;
  }
}
