/** Orchestrates product-grounded responses for the voice sales agent. */

import { SchemaType, type ResponseSchema } from '@google/generative-ai';
import { ai } from '@/ai/genkit';
import { AI_MODELS } from '@/ai/config/models';
import { withBackup } from '@/ai/utils/hedge';
import { renderTemplate } from '@/ai/utils/template';
import { romanizeToEnglishScript } from '@/lib/romanize';
import { selectRagContextFromString } from '@/lib/knowledge-base/rag';
import { getVoiceLanguage, getVoiceLanguageName } from '@/lib/voice-profile';
import { buildVoiceSalesOpeningPair } from '@/lib/voice-sales-opening';
import { VoiceSalesAgentFlowInputSchema, VoiceSalesAgentFlowOutputSchema } from '@/types';
import type { ConversationTurn, GeneratePitchOutput, VoiceSalesAgentFlowInput, VoiceSalesAgentFlowOutput } from '@/types';
import { z } from 'zod';

const turnActions = [
  'CONTINUE_PITCH',
  'ANSWER_SALES_QUESTION',
  'HANDLE_SALES_OBJECTION',
  'ANSWER_SUPPORT_QUESTION',
  'CLOSING_STATEMENT',
  'ACKNOWLEDGE_AND_WAIT',
] as const;

const UnifiedVoiceTurnSchema = z.preprocess(
  (raw) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
    const obj = raw as Record<string, unknown>;
    const spoken = obj.spokenResponse ?? obj.spoken_response ?? obj.response ?? obj.reply ?? obj.text;
    const romanized = obj.romanizedResponse ?? obj.romanized_response ?? obj.transcriptText ?? spoken;
    return {
      action: obj.action ?? obj.intent ?? 'CONTINUE_PITCH',
      spokenResponse: spoken,
      romanizedResponse: romanized,
    };
  },
  z.object({
    action: z.enum(turnActions),
    spokenResponse: z.string().trim().min(1).max(600),
    romanizedResponse: z.string().trim().min(1).max(600),
  })
);

/** English is already in Latin script, so writing the reply a second time only adds waiting. */
const turnResponseSchema = (romanized: boolean): ResponseSchema => ({
  type: SchemaType.OBJECT,
  properties: {
    action: { type: SchemaType.STRING, format: 'enum', enum: [...turnActions] },
    spokenResponse: { type: SchemaType.STRING },
    ...(romanized ? { romanizedResponse: { type: SchemaType.STRING } } : {}),
  },
  required: ['action', 'spokenResponse', ...(romanized ? ['romanizedResponse'] : [])],
});

const UNIFIED_TURN_PROMPT = `You are "{{agentName}}", a live AI voice sales agent for "{{brandName}}" ({{productDisplayName}}) on a phone call with "{{userName}}" (cohort: {{customerCohort}}).

Speak in {{language}}. The customer has already heard the introduction.
Selected plan: {{salesPlan}}
Selected configuration: {{specialPlan}}
Agent-provided offer context (use only if verified in the knowledge base): {{offer}}

Return one JSON object. Classify the customer's latest input AND write the immediate next reply in ONE step.

Action guide:
- ANSWER_SUPPORT_QUESTION: login, OTP, error, password, help, bug, technical issue.
- ANSWER_SALES_QUESTION: price, plan, discount, offer, features, benefits, upgrade, payment, subscribe.
- HANDLE_SALES_OBJECTION: "too expensive", "no time", "not sure", "get it free", hesitation.
- CONTINUE_PITCH: positive/neutral continuation ("okay", "tell me more", "go on", "hmm") — advance to the next uncovered value point from the pitch outline/KB without repeating earlier AI turns.
- CLOSING_STATEMENT: clearly ending the call ("not interested", "goodbye", "have to go", "stop calling").
- ACKNOWLEDGE_AND_WAIT: very short/unclear filler where a brief friendly check-in fits best.

Rules for the reply:
- Strictly grounded in the Knowledge Base Context below; never invent unverified facts or prices. State when the information needed to answer is unavailable.
- Under 55 words, natural conversational phone speech, no markdown, bullets, or stage directions.
- Write prices and other numbers as digits (for example ₹1,299), never as words, and copy them exactly from the Knowledge Base.
- End with a short question or clear next step (unless CLOSING_STATEMENT).
- "spokenResponse": Write in {{language}}'s natural native script so text-to-speech pronounces it accurately (for English, write normal English; for Hindi, write Devanagari; for Tamil, write Tamil script, etc.).
{{#if romanized}}
- "romanizedResponse": Write the exact same reply strictly in English Roman script (Latin alphabet A-Z only, e.g., Hinglish / Romanized Hindi / Romanized Tamil) so it is easy to read in the transcript. Never use Devanagari or other non-Latin characters in romanizedResponse.
{{/if}}

Pitch Outline:
{{{pitchSummary}}}

Knowledge Base Context:
\`\`\`
{{{knowledgeBaseContext}}}
\`\`\`

Recent Conversation:
{{{conversationHistory}}}

Customer just said: "{{{lastUserResponse}}}"

Return a single JSON object with exactly these keys:
{
  "action": "CONTINUE_PITCH | ANSWER_SALES_QUESTION | HANDLE_SALES_OBJECTION | ANSWER_SUPPORT_QUESTION | CLOSING_STATEMENT | ACKNOWLEDGE_AND_WAIT",
  "spokenResponse": "Natural spoken reply in {{language}} native script (under 55 words)"{{#if romanized}},
  "romanizedResponse": "Same reply written strictly in English Roman script (A-Z)"{{/if}}
}`;

const compactKbContext = (kb: string, query: string, maxChars: number): string => {
  if (!kb) return 'No specific knowledge base content found.';
  if (kb.length <= maxChars) return kb;
  return selectRagContextFromString(kb, query, maxChars);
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

/** A normal reply takes one to three seconds; past this a second model is asked as well. */
const BACKUP_AFTER_MS = 4000;

async function generateVoiceTurn(prompt: string, romanized: boolean): Promise<z.infer<typeof UnifiedVoiceTurnSchema>> {
  const ask = async (model: string) => {
    try {
      const { output } = await ai.generate({
        model,
        prompt,
        output: { schema: UnifiedVoiceTurnSchema, format: 'json', responseSchema: turnResponseSchema(romanized) },
        config: { temperature: 0.25, timeoutMs: 12000, thinking: 'minimal' },
      });
      return output;
    } catch (error) {
      const status = error && typeof error === 'object' && 'status' in error ? error.status : undefined;
      console.warn('Voice sales turn generation failed', {
        model,
        status: typeof status === 'number' ? status : undefined,
        errorType: error instanceof Error ? error.name : 'UnknownError',
      });
      throw error;
    }
  };
  return withBackup(() => ask(AI_MODELS.COST_EFFICIENT), () => ask(AI_MODELS.BASIC_TEXT), BACKUP_AFTER_MS);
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
      currentAiSpokenText: undefined,
    };

    try {
      const { action, knowledgeBaseContext, currentUserInputText, inactivityCounter } = flowInput;
      const langCode = getVoiceLanguage(flowInput.language || 'en');
      const languageName = getVoiceLanguageName(langCode);

      if (action === 'START_CONVERSATION') {
        response.generatedPitch = null;
        const opening = buildVoiceSalesOpeningPair({ ...flowInput, language: langCode });
        response.currentAiResponseText = romanizeToEnglishScript(opening.text);
        response.currentAiSpokenText = opening.spokenText;
        return response;
      }

      if (action === 'PROCESS_USER_RESPONSE') {
        if (!currentUserInputText || !currentUserInputText.trim()) {
          const reminders = langCode === 'hi' ? [
            { text: 'Kya aap mujhe sun pa rahe hain?', spoken: 'क्या आप मुझे सुन पा रहे हैं?' },
            { text: 'Jab aap taiyaar hon, hum baat jaari rakh sakte hain.', spoken: 'जब आप तैयार हों, हम बात जारी रख सकते हैं।' },
            { text: 'Kya koi sawaal hai jiska jawaab main de sakoon?', spoken: 'क्या कोई सवाल है जिसका जवाब मैं दे सकूँ?' },
          ] : [
            { text: "Just checking if you're still there — I'm ready whenever you are.", spoken: "Just checking if you're still there — I'm ready whenever you are." },
            { text: "I'm here when you're ready to continue.", spoken: "I'm here when you're ready to continue." },
            { text: 'Is there anything specific I can clarify for you?', spoken: 'Is there anything specific I can clarify for you?' },
          ];
          const picked = reminders[(inactivityCounter ?? 0) % reminders.length];
          response.currentAiResponseText = picked.text;
          response.currentAiSpokenText = picked.spoken;
          response.nextExpectedAction = 'USER_RESPONSE';
          return response;
        }

        const customerText = currentUserInputText.trim();
        const romanized = langCode !== 'en';
        const prompt = renderTemplate(UNIFIED_TURN_PROMPT, {
          agentName: flowInput.agentName || 'Alex',
          brandName: flowInput.brandName || flowInput.productDisplayName,
          productDisplayName: flowInput.productDisplayName,
          userName: flowInput.userName || 'Customer',
          customerCohort: flowInput.customerCohort,
          language: languageName,
          romanized,
          salesPlan: flowInput.salesPlan || 'Unspecified',
          specialPlan: flowInput.specialPlanConfigurations || 'None selected',
          offer: flowInput.offer || 'None supplied',
          pitchSummary: summarizePitch(response.generatedPitch),
          knowledgeBaseContext: compactKbContext(knowledgeBaseContext, customerText, 8000),
          conversationHistory: serializeRecentHistory(response.conversationTurns, 6),
          lastUserResponse: customerText,
        });

        const turnOutput = await generateVoiceTurn(prompt, romanized);

        response.currentAiSpokenText = turnOutput.spokenResponse.trim();
        response.currentAiResponseText = romanizeToEnglishScript(turnOutput.romanizedResponse.trim());
        if (turnOutput.action === 'CLOSING_STATEMENT') {
          response.nextExpectedAction = 'INTERACTION_ENDED';
        }
        return response;
      }

      if (action === 'END_CALL') {
        const closing = `Thank you for your time, ${flowInput.userName || "sir/ma'am"}. Have a great day.`;
        response.currentAiResponseText = closing;
        response.currentAiSpokenText = closing;
        response.nextExpectedAction = 'INTERACTION_ENDED';
        return response;
      }

      throw new Error(`Invalid action received by the flow: ${String(action)}.`);
    } catch {
      response.errorMessage = 'The voice agent could not answer this turn. Please try again.';
      response.nextExpectedAction = 'USER_RESPONSE';

      return response;
    }
  }
);

export async function runVoiceSalesAgentTurn(flowInput: VoiceSalesAgentFlowInput): Promise<VoiceSalesAgentFlowOutput> {
  return runVoiceSalesAgentTurnFlow(flowInput);
}
