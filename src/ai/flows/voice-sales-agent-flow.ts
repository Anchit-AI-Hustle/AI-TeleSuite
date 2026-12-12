/** Orchestrates product-grounded responses for the voice sales agent. */

import { SchemaType, type ResponseSchema } from '@google/generative-ai';
import { ai } from '@/ai/genkit';
import { AI_MODELS } from '@/ai/config/models';
import { buildVoiceSalesOpening } from '@/lib/voice-sales-opening';
import { VoiceSalesAgentFlowInputSchema, VoiceSalesAgentFlowOutputSchema } from '@/types';
import type { ConversationTurn, GeneratePitchOutput, VoiceSalesAgentFlowInput, VoiceSalesAgentFlowOutput } from '@/types';
import { z } from 'zod';

<<<<<<< Updated upstream
const turnActions = [
  'CONTINUE_PITCH',
  'ANSWER_SALES_QUESTION',
  'HANDLE_SALES_OBJECTION',
  'ANSWER_SUPPORT_QUESTION',
  'CLOSING_STATEMENT',
  'ACKNOWLEDGE_AND_WAIT',
] as const;

const UnifiedVoiceTurnSchema = z.object({
  action: z.enum(turnActions),
  spokenResponse: z.string().trim().min(1).max(600),
});

const modelResponseSchema: ResponseSchema = {
  type: SchemaType.OBJECT,
  properties: {
    action: { type: SchemaType.STRING, format: 'enum', enum: [...turnActions] },
    spokenResponse: { type: SchemaType.STRING },
  },
  required: ['action', 'spokenResponse'],
};
=======
const asNonEmptyString = (fallback: string) =>
  z.preprocess((val) => {
    if (typeof val === 'string' && val.trim().length > 0) return val.trim();
    return fallback;
  }, z.string());

const FastCallStartSchema = z.preprocess(
  (raw) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
    const obj = raw as Record<string, unknown>;
    return {
      pitchTitle: obj.pitchTitle ?? obj.pitch_title ?? obj.title,
      warmIntroduction: obj.warmIntroduction ?? obj.warm_introduction ?? obj.introduction ?? obj.greeting ?? obj.opening,
      personalizedHook: obj.personalizedHook ?? obj.personalized_hook ?? obj.hook,
      productExplanation: obj.productExplanation ?? obj.product_explanation ?? obj.valueProposition ?? obj.value_proposition,
      keyBenefitsAndBundles: obj.keyBenefitsAndBundles ?? obj.key_benefits_and_bundles ?? obj.benefits ?? obj.keyBenefits,
      discountOrDealExplanation: obj.discountOrDealExplanation ?? obj.discount_or_deal_explanation ?? obj.offer ?? obj.pricing,
      objectionHandlingPreviews: obj.objectionHandlingPreviews ?? obj.objection_handling_previews ?? obj.objectionHandling ?? obj.objections,
      finalCallToAction: obj.finalCallToAction ?? obj.final_call_to_action ?? obj.callToAction ?? obj.cta,
    };
  },
  z.object({
    pitchTitle: asNonEmptyString('Voice Sales Call Pitch').describe('Short title for this sales call pitch.'),
    warmIntroduction: z.string().min(1).describe('Warm, concise 1-2 sentence spoken phone greeting (under 35 words) introducing agentName and brandName and stating the purpose of the call.'),
    personalizedHook: asNonEmptyString('').describe('One concise sentence tailored to the customer cohort.'),
    productExplanation: asNonEmptyString('').describe('One to two concise sentences explaining the core product value from the KB.'),
    keyBenefitsAndBundles: asNonEmptyString('').describe('Two to three key benefits from the KB in one short paragraph.'),
    discountOrDealExplanation: asNonEmptyString('').describe('One concise sentence on plans/offers from the KB (do not invent unverified pricing).'),
    objectionHandlingPreviews: asNonEmptyString('').describe('One concise sentence addressing a common customer concern from the KB.'),
    finalCallToAction: asNonEmptyString('').describe('One clear closing call-to-action sentence.'),
  })
);

const UnifiedVoiceTurnSchema = z.preprocess(
  (raw) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
    const obj = raw as Record<string, unknown>;
    return {
      action: obj.action ?? obj.intent ?? 'CONTINUE_PITCH',
      spokenResponse: obj.spokenResponse ?? obj.spoken_response ?? obj.response ?? obj.reply ?? obj.text,
    };
  },
  z.object({
    action: z.enum([
      'CONTINUE_PITCH',
      'ANSWER_SALES_QUESTION',
      'HANDLE_SALES_OBJECTION',
      'ANSWER_SUPPORT_QUESTION',
      'CLOSING_STATEMENT',
      'ACKNOWLEDGE_AND_WAIT',
    ]).catch('CONTINUE_PITCH').describe('The category of action chosen for this turn.'),
    spokenResponse: z.string().min(1).describe('Natural, spoken phone response under 55 words. Plain spoken text only, no markdown or stage directions.'),
  })
);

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

Return a single JSON object with EXACTLY these 8 string keys:
{
  "pitchTitle": "Short title for this pitch",
  "warmIntroduction": "1-2 sentence spoken greeting under 35 words",
  "personalizedHook": "1 concise sentence tailored to the customer cohort",
  "productExplanation": "1-2 concise sentences on core product value from the KB",
  "keyBenefitsAndBundles": "2-3 key benefits from the KB in one short paragraph",
  "discountOrDealExplanation": "1 concise sentence on plans/offers from the KB",
  "objectionHandlingPreviews": "1 concise sentence addressing a common concern",
  "finalCallToAction": "1 clear closing call-to-action sentence"
}`;
>>>>>>> Stashed changes

const UNIFIED_TURN_PROMPT = `You are "{{agentName}}", a live AI voice sales agent for "{{brandName}}" ({{productDisplayName}}) on a phone call with "{{userName}}" (cohort: {{customerCohort}}).

Use {{language}}. The customer has already heard the introduction.
Selected plan: {{salesPlan}}
Selected configuration: {{specialPlan}}
Agent-provided offer context (use only if verified in the knowledge base): {{offer}}

Return a JSON object with exactly the keys "action" and "spokenResponse". Classify the customer's latest input AND write the immediate next spoken reply in ONE step.

Action guide:
- ANSWER_SUPPORT_QUESTION: login, OTP, error, password, help, bug, technical issue.
- ANSWER_SALES_QUESTION: price, plan, discount, offer, features, benefits, upgrade, payment, subscribe.
- HANDLE_SALES_OBJECTION: "too expensive", "no time", "not sure", "get it free", hesitation.
- CONTINUE_PITCH: positive/neutral continuation ("okay", "tell me more", "go on", "hmm") — advance to the next uncovered value point from the pitch outline/KB without repeating earlier AI turns.
- CLOSING_STATEMENT: clearly ending the call ("not interested", "goodbye", "have to go", "stop calling").
- ACKNOWLEDGE_AND_WAIT: very short/unclear filler where a brief friendly check-in fits best.

Rules for spokenResponse:
- Strictly grounded in the Knowledge Base Context below; never invent unverified facts or prices. State when the information needed to answer is unavailable.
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

Customer just said: "{{{lastUserResponse}}}"

Return a single JSON object with EXACTLY these 2 keys:
{
  "action": "CONTINUE_PITCH | ANSWER_SALES_QUESTION | HANDLE_SALES_OBJECTION | ANSWER_SUPPORT_QUESTION | CLOSING_STATEMENT | ACKNOWLEDGE_AND_WAIT",
  "spokenResponse": "Natural spoken phone response under 55 words"
}`;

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

<<<<<<< Updated upstream
async function generateVoiceTurn(prompt: string): Promise<z.infer<typeof UnifiedVoiceTurnSchema>> {
  for (const model of new Set([AI_MODELS.COST_EFFICIENT, AI_MODELS.BASIC_TEXT])) {
    try {
      const { output } = await ai.generate({
        model,
        prompt,
        output: { schema: UnifiedVoiceTurnSchema, format: 'json', responseSchema: modelResponseSchema },
        config: { temperature: 0.25, timeoutMs: 8500 },
      });
      return output;
    } catch (error) {
      const status = error && typeof error === 'object' && 'status' in error ? error.status : undefined;
      console.warn('Voice sales turn generation failed', {
        model,
        status: typeof status === 'number' ? status : undefined,
        errorType: error instanceof Error ? error.name : 'UnknownError',
      });
    }
=======
const getErrorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

async function generateWithFastFallback<T>(
  prompt: string,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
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
>>>>>>> Stashed changes
  }
  throw new Error('Voice sales models did not return a usable response');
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
        response.generatedPitch = null;
        response.currentAiResponseText = buildVoiceSalesOpening(flowInput);
        return response;
      }

      if (action === 'PROCESS_USER_RESPONSE') {
        if (!currentUserInputText || !currentUserInputText.trim()) {
          const reminders = flowInput.language === 'hi' ? [
            'क्या आप मुझे सुन पा रहे हैं?',
            'जब आप तैयार हों, हम बात जारी रख सकते हैं।',
            'क्या कोई सवाल है जिसका जवाब मैं दे सकूँ?',
          ] : [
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
          .replace('{{language}}', flowInput.language === 'hi' ? 'Hindi' : 'English')
          .replace('{{salesPlan}}', flowInput.salesPlan || 'Unspecified')
          .replace('{{specialPlan}}', flowInput.specialPlanConfigurations || 'None selected')
          .replace('{{offer}}', flowInput.offer || 'None supplied')
          .replace('{{{pitchSummary}}}', summarizePitch(response.generatedPitch))
          .replace('{{{knowledgeBaseContext}}}', compactKbContext(knowledgeBaseContext, 8000))
          .replace('{{{conversationHistory}}}', serializeRecentHistory(response.conversationTurns, 6))
          .replace('{{{lastUserResponse}}}', currentUserInputText.trim());

        const turnOutput = await generateVoiceTurn(prompt);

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

<<<<<<< Updated upstream
      throw new Error(`Invalid action received by the flow: ${action}.`);
    } catch {
      response.errorMessage = 'The voice agent could not answer this turn. Please try again.';
      response.nextExpectedAction = 'USER_RESPONSE';
=======
      throw new Error(`Invalid action received by the flow: ${String(action)}.`);
    } catch (error: unknown) {
      const serializedError =
        error instanceof Error ? JSON.stringify(error, Object.getOwnPropertyNames(error), 2) : String(error);
      console.error('Critical Unhandled Error in runVoiceSalesAgentTurn:', serializedError);
      const errorMessage = getErrorMessage(error);
      const truncatedMessage = errorMessage.substring(0, 200);

      response.errorMessage = errorMessage;
      response.currentAiResponseText = `I'm sorry, a critical system error occurred. Details: ${truncatedMessage}...`;
      response.nextExpectedAction = 'END_CALL_NO_SCORE';
>>>>>>> Stashed changes

      return response;
    }
  }
);

export async function runVoiceSalesAgentTurn(flowInput: VoiceSalesAgentFlowInput): Promise<VoiceSalesAgentFlowOutput> {
  return runVoiceSalesAgentTurnFlow(flowInput);
}
