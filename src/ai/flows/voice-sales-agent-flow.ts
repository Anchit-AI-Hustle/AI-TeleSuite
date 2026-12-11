/**
 * @fileOverview Orchestrates an AI Voice Sales Agent conversation.
 * Optimized for low-latency live calls:
 * - START_CONVERSATION uses a lean opening + pitch-outline call instead of blocking on a 600-word essay.
 * - PROCESS_USER_RESPONSE classifies intent and generates the concise spoken reply in a single LLM roundtrip.
 */

import { ai } from '@/ai/genkit';
import {
  VoiceSalesAgentFlowInputSchema,
  VoiceSalesAgentFlowOutputSchema,
  ConversationTurn,
} from '@/types';
import type { VoiceSalesAgentFlowInput, VoiceSalesAgentFlowOutput, GeneratePitchOutput } from '@/types';
import { z } from 'zod';
import { AI_MODELS } from '@/ai/config/models';

const FastCallStartSchema = z.object({
  pitchTitle: z.string().describe('Short title for this sales call pitch.'),
  warmIntroduction: z.string().describe('Warm, concise 1-2 sentence spoken phone greeting (under 35 words) introducing agentName and brandName and stating the purpose of the call.'),
  personalizedHook: z.string().describe('One concise sentence tailored to the customer cohort.'),
  productExplanation: z.string().describe('One to two concise sentences explaining the core product value from the KB.'),
  keyBenefitsAndBundles: z.string().describe('Two to three key benefits from the KB in one short paragraph.'),
  discountOrDealExplanation: z.string().describe('One concise sentence on plans/offers from the KB (do not invent unverified pricing).'),
  objectionHandlingPreviews: z.string().describe('One concise sentence addressing a common customer concern from the KB.'),
  finalCallToAction: z.string().describe('One clear closing call-to-action sentence.'),
});

const UnifiedVoiceTurnSchema = z.object({
  action: z.enum([
    'CONTINUE_PITCH',
    'ANSWER_SALES_QUESTION',
    'HANDLE_SALES_OBJECTION',
    'ANSWER_SUPPORT_QUESTION',
    'CLOSING_STATEMENT',
    'ACKNOWLEDGE_AND_WAIT',
  ]).describe('The category of action chosen for this turn.'),
  spokenResponse: z.string().describe('Natural, spoken phone response under 55 words. Plain spoken text only, no markdown or stage directions.'),
});

const START_CALL_PROMPT = `You are an AI voice sales agent named "{{agentName}}" calling "{{userName}}" on behalf of "{{brandName}}" about "{{productDisplayName}}".
Customer cohort: {{customerCohort}}
Sales plan: {{salesPlan}}
Offer: {{offer}}

CRITICAL RULES:
- Base all product facts, benefits, and pricing strictly on the Knowledge Base Context below. Never invent prices, discounts, or features not present in the KB.
- Keep "warmIntroduction" natural, warm, and under 35 words so the live call opens immediately.
- Keep every section concise (1-2 sentences) and ready for natural voice delivery without markdown or stage directions.

Knowledge Base Context:
\`\`\`
{{{knowledgeBaseContext}}}
\`\`\`

Generate the concise call-opening and pitch outline JSON.`;

const UNIFIED_TURN_PROMPT = `You are "{{agentName}}", a live AI voice sales agent for "{{brandName}}" ({{productDisplayName}}) on a phone call with "{{userName}}" (cohort: {{customerCohort}}).

Your job: classify the customer's latest input AND write the immediate next spoken reply in ONE step.

Action guide:
- ANSWER_SUPPORT_QUESTION: login, OTP, error, password, help, bug, technical issue.
- ANSWER_SALES_QUESTION: price, plan, discount, offer, features, benefits, upgrade, payment, subscribe.
- HANDLE_SALES_OBJECTION: "too expensive", "no time", "not sure", "get it free", hesitation.
- CONTINUE_PITCH: positive/neutral continuation ("okay", "tell me more", "go on", "hmm") — advance to the next uncovered value point from the pitch outline/KB without repeating earlier AI turns.
- CLOSING_STATEMENT: clearly ending the call ("not interested", "goodbye", "have to go", "stop calling").
- ACKNOWLEDGE_AND_WAIT: very short/unclear filler where a brief friendly check-in fits best.

Rules for spokenResponse:
- Strictly grounded in the Knowledge Base Context below; never invent unverified facts or prices.
- Under 55 words, natural conversational phone speech, no markdown, bullets, or stage directions.
- End with a short question or clear next step (unless CLOSING_STATEMENT).

Pitch Outline:
{{{pitchSummary}}}

Knowledge Base Context:
\`\`\`
{{{knowledgeBaseContext}}}
\`\`\`

Recent Conversation:
{{{conversationHistory}}}

Customer just said: "{{{lastUserResponse}}}"`;

const compactKbContext = (kb: string, maxChars: number): string => {
  if (!kb) return 'No specific knowledge base content found.';
  if (kb.length <= maxChars) return kb;
  return kb.slice(0, maxChars) + '\n... [truncated for voice latency]';
};

const serializeRecentHistory = (turns: ConversationTurn[], limit = 6): string => {
  if (!Array.isArray(turns) || turns.length === 0) return '(No prior turns)';
  const recent = turns.length > limit ? turns.slice(-limit) : turns;
  return recent
    .filter((t) => !t.isLive && t.text?.trim())
    .map((t) => `${t.speaker === 'AI' ? 'Agent' : 'Customer'}: ${t.text.trim()}`)
    .join('\n');
};

const summarizePitch = (pitch?: GeneratePitchOutput | null): string => {
  if (!pitch) return 'No pitch outline generated yet.';
  return [
    `Hook: ${pitch.personalizedHook}`,
    `Value: ${pitch.productExplanation}`,
    `Benefits: ${pitch.keyBenefitsAndBundles}`,
    `Deal: ${pitch.discountOrDealExplanation}`,
    `Objection Prep: ${pitch.objectionHandlingPreviews}`,
    `CTA: ${pitch.finalCallToAction}`,
  ]
    .filter(Boolean)
    .join('\n');
};

const getErrorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

async function generateWithFastFallback<T>(
  prompt: string,
  schema: z.ZodType<T>,
  temperature: number
): Promise<T> {
  try {
    const { output } = await ai.generate<T>({
      model: AI_MODELS.COST_EFFICIENT,
      prompt,
      output: { schema, format: 'json' },
      config: { temperature },
    });
    if (!output) throw new Error('Primary model returned empty output');
    return output;
  } catch (primaryError) {
    console.warn(`VoiceSales primary model (${AI_MODELS.COST_EFFICIENT}) failed, retrying with ${AI_MODELS.BASIC_TEXT}:`, getErrorMessage(primaryError));
    const { output } = await ai.generate<T>({
      model: AI_MODELS.BASIC_TEXT,
      prompt,
      output: { schema, format: 'json' },
      config: { temperature },
    });
    if (!output) throw new Error('Fallback model returned empty output');
    return output;
  }
}

const runVoiceSalesAgentTurnFlow = ai.defineFlow(
  {
    name: 'runVoiceSalesAgentTurn',
    inputSchema: VoiceSalesAgentFlowInputSchema,
    outputSchema: VoiceSalesAgentFlowOutputSchema,
  },
  async (flowInput): Promise<VoiceSalesAgentFlowOutput> => {
    const response: VoiceSalesAgentFlowOutput = {
      conversationTurns: Array.isArray(flowInput.conversationHistory) ? [...flowInput.conversationHistory] : [],
      generatedPitch: flowInput.currentPitchState,
      nextExpectedAction: 'USER_RESPONSE',
      errorMessage: undefined,
      currentAiResponseText: undefined,
    };

    try {
      const { action, knowledgeBaseContext, currentUserInputText, inactivityCounter } = flowInput;

      if (action === 'START_CONVERSATION') {
        const prompt = START_CALL_PROMPT
          .replace('{{agentName}}', flowInput.agentName || 'your advisor')
          .replace('{{userName}}', flowInput.userName || 'there')
          .replace('{{brandName}}', flowInput.brandName || flowInput.productDisplayName)
          .replace('{{productDisplayName}}', flowInput.productDisplayName)
          .replace('{{customerCohort}}', flowInput.customerCohort)
          .replace('{{salesPlan}}', flowInput.salesPlan || 'Standard')
          .replace('{{offer}}', flowInput.offer || 'Standard plan')
          .replace('{{{knowledgeBaseContext}}}', compactKbContext(knowledgeBaseContext, 6000));

        const fastStart = await generateWithFastFallback(prompt, FastCallStartSchema, 0.35);

        const compactPitch: GeneratePitchOutput = {
          pitchTitle: fastStart.pitchTitle,
          warmIntroduction: fastStart.warmIntroduction,
          personalizedHook: fastStart.personalizedHook,
          productExplanation: fastStart.productExplanation,
          keyBenefitsAndBundles: fastStart.keyBenefitsAndBundles,
          discountOrDealExplanation: fastStart.discountOrDealExplanation,
          objectionHandlingPreviews: fastStart.objectionHandlingPreviews,
          finalCallToAction: fastStart.finalCallToAction,
          fullPitchScript: [
            fastStart.warmIntroduction,
            fastStart.personalizedHook,
            fastStart.productExplanation,
            fastStart.keyBenefitsAndBundles,
            fastStart.discountOrDealExplanation,
            fastStart.finalCallToAction,
          ].join(' '),
          estimatedDuration: '2-3 minutes',
          notesForAgent: 'Lean call-start outline generated for low-latency voice conversation.',
        };

        response.generatedPitch = compactPitch;
        response.currentAiResponseText = fastStart.warmIntroduction;
        return response;
      }

      if (action === 'PROCESS_USER_RESPONSE') {
        if (!currentUserInputText || !currentUserInputText.trim()) {
          const reminders = [
            "Just checking if you're still there — I'm ready whenever you are.",
            "I'm here when you're ready to continue.",
            'Is there anything specific I can clarify for you?',
          ];
          response.currentAiResponseText = reminders[(inactivityCounter ?? 0) % reminders.length];
          response.nextExpectedAction = 'USER_RESPONSE';
          return response;
        }

        const prompt = UNIFIED_TURN_PROMPT
          .replace('{{agentName}}', flowInput.agentName || 'Alex')
          .replace('{{brandName}}', flowInput.brandName || flowInput.productDisplayName)
          .replace('{{productDisplayName}}', flowInput.productDisplayName)
          .replace('{{userName}}', flowInput.userName || 'Customer')
          .replace('{{customerCohort}}', flowInput.customerCohort)
          .replace('{{{pitchSummary}}}', summarizePitch(response.generatedPitch))
          .replace('{{{knowledgeBaseContext}}}', compactKbContext(knowledgeBaseContext, 8000))
          .replace('{{{conversationHistory}}}', serializeRecentHistory(response.conversationTurns, 6))
          .replace('{{{lastUserResponse}}}', currentUserInputText.trim());

        const turnOutput = await generateWithFastFallback(prompt, UnifiedVoiceTurnSchema, 0.25);

        response.currentAiResponseText = turnOutput.spokenResponse.trim();
        if (turnOutput.action === 'CLOSING_STATEMENT') {
          response.nextExpectedAction = 'INTERACTION_ENDED';
        }
        return response;
      }

      if (action === 'END_CALL') {
        response.currentAiResponseText = `Thank you for your time, ${flowInput.userName || "sir/ma'am"}. Have a great day.`;
        response.nextExpectedAction = 'INTERACTION_ENDED';
        return response;
      }

      throw new Error(`Invalid action received by the flow: ${action}.`);
    } catch (error: unknown) {
      const serializedError =
        error instanceof Error ? JSON.stringify(error, Object.getOwnPropertyNames(error), 2) : String(error);
      console.error('Critical Unhandled Error in runVoiceSalesAgentTurn:', serializedError);
      const errorMessage = getErrorMessage(error);
      const truncatedMessage = errorMessage.substring(0, 200);

      response.errorMessage = errorMessage;
      response.currentAiResponseText = `I'm sorry, a critical system error occurred. Details: ${truncatedMessage}...`;
      response.nextExpectedAction = 'END_CALL_NO_SCORE';

      return response;
    }
  }
);

export async function runVoiceSalesAgentTurn(flowInput: VoiceSalesAgentFlowInput): Promise<VoiceSalesAgentFlowOutput> {
  return runVoiceSalesAgentTurnFlow(flowInput);
}
