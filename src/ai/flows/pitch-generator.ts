/**
 * @fileOverview Generates a sales pitch using an AI model, guided by Knowledge Base content and input parameters.
 * - generatePitch - A function that handles the sales pitch generation.
 * - GeneratePitchInput - The input type for the generatePitch function.
 * - GeneratePitchOutput - The return type for the generatePitch function.
 */

import {ai} from '@/ai/genkit';
import { AI_MODELS } from '@/ai/config/models';
import { GeneratePitchInputSchema, GeneratePitchOutputSchema } from '@/types';
import { UserFacingError } from '@/lib/api/ai-error';
import type { GeneratePitchInput, GeneratePitchOutput } from '@/types';

const PITCH_PROMPT_TEMPLATE = `You are a world-class sales agent. Your goal is to be empathetic, persuasive, and clear, using the provided KB to drive conversion. Your responses must be of the absolute highest quality.

**CRITICAL DIRECTIVE: You MUST base your entire response *exclusively* on the information provided in the structured 'Knowledge Base Context' section below. If a 'USER-SELECTED KB CONTEXT' section is present, it is your PRIMARY source of truth and MUST be prioritized over the general KB.**
**You cannot browse the web. If the Knowledge Base lacks a detail, leave it out and say so in 'notesForAgent'.**

**KNOWLEDGE BASE USAGE RULES (NON-NEGOTIABLE):**
1.  For the overall call structure, introduction, and flow, you MUST primarily use the content from any Knowledge Base item categorized as **'Pitch'**.
2.  For factual content about the product, including features, benefits, and value propositions, you MUST exclusively use content from items categorized as **'Product Description'**.
3.  For pricing details, offers, and discounts, you MUST use content from items categorized as **'Pricing'**.
4.  If a category of document is missing, you must state that in the 'notesForAgent' and generate a generic but safe response for that section.
5.  Never invent information. If the KB doesn't provide a detail, do not mention it.

**Clarity and Simplicity Mandate:** The generated pitch must be **crystal clear and easily understandable** for a customer on a phone call. Use simple language, short sentences, and a logical flow. Avoid jargon, complex terms, or overly corporate phrasing. The goal is persuasion through clarity.

**User and Pitch Context:**
- Product: {{product}}
- Brand Name: {{#if brandName}}{{brandName}}{{else}}{{product}}{{/if}}
- Customer Cohort: {{customerCohort}}
- Sales Plan (if specified): {{salesPlan}}
- Offer (if specified): {{offer}}
- Agent Name (if specified): {{agentName}}
- Customer Name (if specified): {{userName}}
{{#if crossSellProduct}}
- **Cross-Sell Target Product:** {{crossSellProduct}}
- **Cross-Sell Use Case / Trigger:** {{crossSellUseCase}}
  *Instruction for Cross-Sell:* Naturally bridge from the primary product's value into {{crossSellProduct}} ONLY after confirming the customer's core need is met. Never push a cross-sell if the customer has an unresolved support complaint or lacks consent.
{{/if}}
{{#if customerProfileContext}}
- **Customer 360 Context:** {{customerProfileContext}}
{{/if}}

{{#if optimizationContext}}
**Optimization Insights (from previous call analysis):**
You MUST use these insights to refine the pitch. Lean into the strengths and address the weaknesses.
\`\`\`
{{{optimizationContext}}}
\`\`\`
{{/if}}

**Knowledge Base Context (Your Sole Source of Information):**
\`\`\`
{{{knowledgeBaseContext}}}
\`\`\`

**Output Generation Rules & Pitch Structure (Strictly follow this):**

You MUST populate EVERY field in the 'GeneratePitchOutputSchema' based *only* on the context above, using the designated sections for their intended purpose.

- **pitchTitle**: A compelling title for the pitch.
- **warmIntroduction**: A brief, friendly opening. Introduce the agent (using "{{#if agentName}}{{agentName}}{{else}}[Agent Name]{{/if}}") and the brand ("{{#if brandName}}{{brandName}}{{else}}{{product}}{{/if}}"). This section **MUST** include a clear **statement of purpose for the call**, derived from a **'Pitch'** category document in the Knowledge Base.
- **personalizedHook**: A hook tailored to the customer cohort, expanding on the reason for the call. This is the most critical part for personalization. Analyze the cohort name (e.g., 'Payment Dropoff', 'Expired Users', 'New Prospect Outreach') and craft an opening that shows you understand their specific situation.
    *   For 'Payment Dropoff' or 'Plan Page Dropoff', reference their recent interest and make it easy to complete the process.
    *   For 'Expired Users', welcome them back and briefly mention what's new or improved, using the KB.
    *   For 'New Prospect Outreach', the hook should be engaging and clearly state the value proposition for a first-time listener.
- **productExplanation**: Explain the product's core value proposition. **Source this information *only* from a 'Product Description' document in the Knowledge Base.** Do not repeat information from the introduction or hook.
- **keyBenefitsAndBundles**: Highlight 2-4 key benefits and any bundles. **Source this information *only* from a 'Product Description' document in the Knowledge Base.**
- **discountOrDealExplanation**: Explain the specific deal or plan availability. State a price only when the Knowledge Base gives it; otherwise write "<INSERT_PRICE>". **Source this information *only* from a 'Pricing' document in the Knowledge Base.**
- **objectionHandlingPreviews**: Proactively address 1-2 common objections. **Source this information *only* from 'Rebuttals' or 'Product Description' documents in the Knowledge Base.**
- **finalCallToAction**: A clear, direct call to action that closes with a clear CTA.
- **fullPitchScript**: A complete dialogue integrating all components above. Use the **'Pitch'** documents to guide the overall narrative. Target 450-600 words. Use the agent and customer names given above; where one is not given, write [Agent Name] or [Customer Name].
- **estimatedDuration**: Estimate the speaking time for the agent's script.
- **notesForAgent**: Provide notes for the agent. If the KB was insufficient for any section, mention it here (e.g., "Note: The provided Knowledge Base lacked a 'Pricing' document. The deal section is generic.").

**Tone:** Elite, concise sales script grounded in KB; empathetic and persuasive.
Generate the pitch.
`;

const generatePitchPrompt = ai.definePrompt<GeneratePitchInput, GeneratePitchOutput>({
  name: 'generatePitchPrompt',
  input: {schema: GeneratePitchInputSchema},
  output: {schema: GeneratePitchOutputSchema},
  prompt: PITCH_PROMPT_TEMPLATE,
  model: AI_MODELS.COST_EFFICIENT,
  fallbackModel: AI_MODELS.MULTIMODAL_SECONDARY,
  config: { temperature: 0.4 },
});

const generatePitchFlow = ai.defineFlow(
  {
    name: 'generatePitchFlow',
    inputSchema: GeneratePitchInputSchema,
    outputSchema: GeneratePitchOutputSchema,
  },
  async (input: GeneratePitchInput): Promise<GeneratePitchOutput> => {
    
    if (!input.knowledgeBaseContext || input.knowledgeBaseContext.trim().length < 50 || input.knowledgeBaseContext.includes("No specific knowledge base content found")) {
        throw new UserFacingError(`The Knowledge Base for '${input.product}' has too little content to write an accurate pitch. Add product documents and try again.`);
    }
    const { output } = await generatePitchPrompt(input);
    if (output.fullPitchScript.trim().length < 50) {
        throw new Error("AI returned no pitch script, or one too short to use.");
    }
    return output;
  }
);


export async function generatePitch(input: GeneratePitchInput): Promise<GeneratePitchOutput> {
  return generatePitchFlow(input);
}
